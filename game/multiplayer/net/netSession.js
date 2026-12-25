// This machine's connection to the Firedog server (server/). Keeps `lobbies` (the live list) and
// `lobby` (the one this player is in) up to date for the menus, which never touch the SDK.
// Events: 'status', 'lobbies', 'lobby', 'start', 'play', 'mapScreen', 'closed' (closedReason),
// 'reconnecting', 'reconnected'. Once the game has started a dropped connection reconnects by
// itself (the server keeps the seat RECONNECT_SECONDS); before that the room just closes.
import { loadColyseus } from './colyseusSdk.js';
import {
    CLOSE_DROPPED,
    CLOSE_HOST_LEFT,
    CLOSE_HOST_LOST,
    CLOSE_KICKED,
    CLOSING_CODES,
    CLOSING_MESSAGE,
    CODE_MESSAGE,
    DEFAULT_MAP_ID,
    DEFAULT_NODES,
    DROP_MESSAGE,
    ERROR_TOO_MANY_CODES,
    ERROR_WRONG_CODE,
    ERROR_WRONG_VERSION,
    KICK_MESSAGE,
    LOBBY_ROOM_NAME,
    MAX_PLAYERS,
    PEER_MESSAGE,
    PING_MESSAGE,
    PLAYER_LOST_MESSAGE,
    PONG_MESSAGE,
    PROTOCOL_VERSION,
    Phase,
    RECONNECT_SECONDS,
    REPORT_MESSAGE,
    ROOM_NAME,
    RULES_MESSAGE,
    WORLD_MESSAGE,
    cleanBuild,
    cleanCode,
    cleanRules,
    isNode,
    isNodes,
    isPeerMessage,
    isReportMessage,
    isWorldMessage,
} from './protocol.js';

const PLAY_MESSAGES = Object.freeze({
    [PEER_MESSAGE]: isPeerMessage,
    [WORLD_MESSAGE]: isWorldMessage,
    [REPORT_MESSAGE]: isReportMessage,
});
// Heard in order with the play messages, so a map's last world comes before the map screen.
const TURN_EVENTS = Object.freeze({ play: 'playInfo', mapScreen: 'mapScreenInfo' });

export const NetStatus = Object.freeze({
    OFFLINE: 'offline',
    CONNECTING: 'connecting',
    ONLINE: 'online',
    FAILED: 'failed',
});

export const ClosedReason = Object.freeze({
    LEFT: 'left',
    HOST_LEFT: 'hostLeft',
    HOST_LOST: 'hostLost', // the host's connection dropped
    KICKED: 'kicked',
    DROPPED: 'dropped', // the host's game heard nothing from ours while playing
    LOST: 'lost', // our connection dropped
});

// A connection that died without a word never answers.
export const LEAVE_WAIT_MS = 1500;

// Nothing heard for QUIET_MS: ping; for DEAD_MS: the connection is taken for dropped. A reconnect
// try not open in ATTEMPT_MS is given up for the next; by RECONNECTING_GIVE_UP_MS the seat is gone.
export const QUIET_MS = 1000;
export const DEAD_MS = 4000;
export const ATTEMPT_MS = 4000;
export const RECONNECTING_GIVE_UP_MS = (RECONNECT_SECONDS + 5) * 1000;
// watch() not called this long (the window minimized): the quiet before it does not count.
const WATCH_GAP_MS = 1000;
// The SDK's CloseCode for reconnecting at once.
const MAY_TRY_RECONNECT = 4010;
const WS_CONNECTING = 0;

function leaveRoom(room, waitMs = LEAVE_WAIT_MS) {
    return new Promise((resolve) => {
        let done = false;
        let timer = null;
        const finish = (answered) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            if (!answered) {
                try {
                    room.connection?.close?.();
                } catch {
                }
            }
            resolve(answered);
        };
        timer = setTimeout(() => finish(false), waitMs);
        let leaving;
        try {
            leaving = Promise.resolve(room.leave());
        } catch (error) {
            leaving = Promise.reject(error);
        }
        leaving.then(() => finish(true), () => finish(true));
    });
}

// The lobby list's room has nothing to come back to.
function stopReconnecting(room) {
    if (room?.reconnection && typeof room.reconnection === 'object') room.reconnection.enabled = false;
}

// Nothing sent while it is down goes later: it would be stale.
function reconnectOnceStarted(room) {
    if (!room?.reconnection || typeof room.reconnection !== 'object') return;
    Object.assign(room.reconnection, {
        enabled: false,
        maxRetries: 1000,
        delay: 250,
        minDelay: 250,
        maxDelay: 2000,
        minUptime: 0,
        maxEnqueuedMessages: 0,
    });
}

const defaultNow = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

const CLOSE_CONSENTED = 4000;
const CLOSED_BY_CODE = Object.freeze({
    [CLOSE_HOST_LEFT]: ClosedReason.HOST_LEFT,
    [CLOSE_HOST_LOST]: ClosedReason.HOST_LOST,
    [CLOSE_KICKED]: ClosedReason.KICKED,
    [CLOSE_DROPPED]: ClosedReason.DROPPED,
    [CLOSE_CONSENTED]: ClosedReason.LEFT,
});

export function describeNetError(error, serverUrl) {
    const message = String(error?.message ?? error ?? '');
    if (error?.code === ERROR_WRONG_VERSION) return 'That lobby is for a different version of Firedog.';
    if (error?.code === ERROR_WRONG_CODE) return 'That is not the code for this lobby.';
    if (error?.code === ERROR_TOO_MANY_CODES) return 'Too many wrong codes for this lobby. Try again in a minute.';
    if (/locked/i.test(message)) return 'That lobby is full or has already started.';
    if (/not found/i.test(message)) return 'That lobby is no longer open.';
    if (error?.code === undefined || /fetch|network|ECONNREFUSED|websocket/i.test(message)) {
        return `Can't reach the server at ${serverUrl}.`;
    }
    return message || 'Something went wrong with the server.';
}

function toLobbyListing(entry, build) {
    const meta = entry?.metadata ?? {};
    if (meta.phase !== Phase.LOBBY || !meta.hostName) return null;
    if (entry.locked || entry.clients < 1 || entry.clients >= (entry.maxClients ?? MAX_PLAYERS)) return null;
    return {
        roomId: entry.roomId,
        hostName: String(meta.hostName),
        rules: cleanRules(meta.rules),
        compatible: meta.protocol === PROTOCOL_VERSION && cleanBuild(meta.build) === build,
        code: meta.code === true,
        players: entry.clients,
        maxPlayers: entry.maxClients ?? MAX_PLAYERS,
    };
}

export class NetSession {
    constructor({ loadSdk = loadColyseus, build = () => '', now = defaultNow } = {}) {
        this.loadSdk = loadSdk;
        this._build = build;
        this._now = now;
        this.status = NetStatus.OFFLINE;
        this.error = null;
        this.serverUrl = null;

        this.client = null;
        this.lobbyWatch = null;
        this._entries = new Map();
        this.lobbies = [];

        this.room = null;
        this.lobby = null;
        this.startInfo = null;
        this.playInfo = null;
        this.mapScreenInfo = null;
        this.closedReason = null;
        this.lostPlayers = new Set();
        this._pageHide = null;
        this.reconnecting = false;
        this.reconnects = 0;
        this._awaySince = null;
        this._closingCode = null;
        this._resetWatch();

        this.busy = false;
        this.listeners = new Set();
        this.playListeners = new Map(Object.keys(PLAY_MESSAGES).map((type) => [type, new Set()]));
        this.lag = null;
        this._held = [];
        this._heldTimer = null;
        this._connecting = null;
        this._connectingTo = null;
        this._attempt = 0;
    }

    onChange(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    emit(event) {
        for (const listener of [...this.listeners]) {
            try { listener(event, this); } catch (error) { console.error(error); }
        }
    }

    get isOnline() {
        return this.status === NetStatus.ONLINE;
    }

    get build() {
        try {
            return cleanBuild(this._build());
        } catch (error) {
            console.error(error);
            return '';
        }
    }

    get inLobby() {
        return !!this.room;
    }

    connect(serverUrl) {
        if (this._connecting && this._connectingTo === serverUrl) return this._connecting;
        if (!this._connecting && this.isOnline && this.serverUrl === serverUrl) return Promise.resolve(true);

        const attempt = this._connect(serverUrl).finally(() => {
            if (this._connecting !== attempt) return;
            this._connecting = null;
            this._connectingTo = null;
        });
        this._connecting = attempt;
        this._connectingTo = serverUrl;
        return attempt;
    }

    async _connect(serverUrl) {
        const attempt = ++this._attempt;
        await this._close();
        if (attempt !== this._attempt) return false;
        this.serverUrl = serverUrl;
        this._setStatus(NetStatus.CONNECTING, null);

        try {
            const Colyseus = await this.loadSdk();
            const client = new Colyseus.Client(serverUrl);
            const watch = await client.joinOrCreate(LOBBY_ROOM_NAME, { filter: { name: ROOM_NAME } });
            stopReconnecting(watch);
            if (attempt !== this._attempt) {
                watch.leave().catch(() => {});
                return false;
            }

            this.client = client;
            this.lobbyWatch = watch;
            this._entries.clear();
            watch.onMessage('rooms', (entries) => {
                this._entries.clear();
                for (const entry of entries ?? []) this._entries.set(entry.roomId, entry);
                this._updateLobbies();
            });
            watch.onMessage('+', ([roomId, entry]) => { this._entries.set(roomId, entry); this._updateLobbies(); });
            watch.onMessage('-', (roomId) => { this._entries.delete(roomId); this._updateLobbies(); });
            watch.onLeave(() => {
                if (this.lobbyWatch !== watch) return;
                this.lobbyWatch = null;
                this.client = null;
                this._entries.clear();
                this._updateLobbies();
                this._setStatus(NetStatus.FAILED, `Lost the connection to the server at ${serverUrl}.`);
            });

            this._setStatus(NetStatus.ONLINE, null);
            return true;
        } catch (error) {
            if (attempt === this._attempt) this._setStatus(NetStatus.FAILED, describeNetError(error, serverUrl));
            return false;
        }
    }

    async disconnect() {
        this._attempt++;
        this._connecting = null;
        this._connectingTo = null;
        await this._close();
    }

    async _close() {
        await this.leaveLobby();
        const watch = this.lobbyWatch;
        this.lobbyWatch = null;
        this.client = null;
        this._entries.clear();
        if (this.lobbies.length) this._updateLobbies();
        if (watch) await leaveRoom(watch);
        if (this.status !== NetStatus.OFFLINE) this._setStatus(NetStatus.OFFLINE, null);
    }

    _setStatus(status, error) {
        this.status = status;
        this.error = error;
        this.emit('status');
    }

    _updateLobbies() {
        const ownId = this.room?.roomId;
        const build = this.build;
        this.lobbies = [...this._entries.values()]
            .map((entry) => toLobbyListing(entry, build))
            .filter((lobby) => lobby && lobby.roomId !== ownId);
        this.emit('lobbies');
    }

    createLobby({ name, mapId = DEFAULT_MAP_ID, look = '', nodes = DEFAULT_NODES, rules = null, code = false }) {
        const build = this.build;
        return this._enter(() => this.client.create(ROOM_NAME, {
            protocol: PROTOCOL_VERSION, build, name, mapId, look, nodes, rules: cleanRules(rules), code: code === true,
        }));
    }

    joinLobby(roomId, { name, look = '', nodes = DEFAULT_NODES, code = '' }) {
        const build = this.build;
        return this._enter(() => this.client.joinById(roomId, {
            protocol: PROTOCOL_VERSION, build, name, look, nodes, code: cleanCode(code),
        }));
    }

    async _enter(open) {
        if (!this.client || this.room || this.busy) return false;
        this.busy = true;
        this.error = null;
        this.startInfo = null;
        this.playInfo = null;
        this.mapScreenInfo = null;
        this.closedReason = null;
        this.lostPlayers = new Set();
        this.reconnecting = false;
        this.reconnects = 0;
        this._awaySince = null;
        this._resetWatch();
        try {
            this._attach(await open());
            return true;
        } catch (error) {
            this.error = describeNetError(error, this.serverUrl);
            this.emit('status');
            return false;
        } finally {
            this.busy = false;
        }
    }

    _attach(room) {
        this.room = room;
        this.lobby = null;
        this._closingCode = null;
        reconnectOnceStarted(room);
        this._leaveWithPage();
        const heard = () => {
            if (this.room === room) this._heardAt = this._now();
        };
        room.onMessage(PONG_MESSAGE, heard);
        room.onMessage(PLAYER_LOST_MESSAGE, (info) => {
            heard();
            if (this.room !== room || typeof info?.id !== 'string') return;
            this.lostPlayers.add(info.id);
        });
        // The close that follows may come as a dropped connection (a proxy on the way): it is not one.
        room.onMessage(CLOSING_MESSAGE, (info) => {
            heard();
            if (this.room !== room || !CLOSING_CODES.includes(info?.code)) return;
            this._closingCode = info.code;
            stopReconnecting(room);
            leaveRoom(room);
        });
        room.onStateChange((state) => {
            if (this.room !== room) return;
            heard();
            this.lobby = this._snapshot(room, state);
            // before the start the server keeps no seat, so a drop closes the room
            if (room.reconnection && typeof room.reconnection === 'object') {
                room.reconnection.enabled = this.lobby.phase !== Phase.LOBBY && this._closingCode === null;
            }
            if (!this.lobby.partner?.away) this._awaySince = null;
            else if (this._awaySince === null) this._awaySince = this._now();
            this.emit('lobby');
        });
        room.onMessage('start', (info) => {
            heard();
            if (this.room !== room) return;
            this.startInfo = info ?? {};
            this.emit('start');
        });
        for (const [type, isValid] of Object.entries(PLAY_MESSAGES)) {
            room.onMessage(type, (message) => {
                heard();
                if (this.room !== room || !isValid(message)) return;
                this._deliverPlay(room, type, message);
            });
        }
        for (const type of Object.keys(TURN_EVENTS)) {
            room.onMessage(type, (info) => {
                heard();
                if (this.room !== room) return;
                this._deliverPlay(room, type, info && typeof info === 'object' ? info : {});
            });
        }
        room.onDrop?.(() => {
            if (this.room !== room || this.reconnecting || !room.reconnection?.enabled) return;
            this.reconnecting = true;
            this._droppedAt = this._now();
            this._attemptWs = null;
            this.emit('reconnecting');
        });
        room.onReconnect?.(() => {
            if (this.room !== room) return;
            this.reconnecting = false;
            this.reconnects++;
            this._resetWatch();
            this.emit('reconnected');
        });
        room.onLeave((code) => {
            if (this.room !== room) return;
            this.room = null;
            this.lobby = null;
            this.reconnecting = false;
            this.closedReason = this._gaveUp ? ClosedReason.LOST
                : CLOSED_BY_CODE[this._closingCode ?? code] ?? ClosedReason.LOST;
            this._gaveUp = false;
            this._closingCode = null;
            this._updateLobbies();
            this.emit('closed');
        });
        this._updateLobbies();
    }

    _resetWatch() {
        this._heardAt = null;
        this._pingedAt = null;
        this._watchedAt = null;
        this._droppedAt = null;
        this._attemptWs = null;
        this._attemptAt = null;
        this._gaveUp = false;
    }

    watch(now = this._now()) {
        const room = this.room;
        const gap = this._watchedAt !== null && now - this._watchedAt > WATCH_GAP_MS;
        this._watchedAt = now;
        if (!room || !room.reconnection?.enabled) return;
        if (this.reconnecting) {
            this._watchReconnecting(room, now);
            return;
        }
        if (this._heardAt === null || gap) {
            this._heardAt = now;
            this._pingedAt = null;
        }
        const quiet = now - this._heardAt;
        if (quiet >= DEAD_MS) {
            this._drop(room);
        } else if (quiet >= QUIET_MS && (this._pingedAt === null || now - this._pingedAt >= QUIET_MS)) {
            this._pingedAt = now;
            room.send(PING_MESSAGE);
        }
    }

    _watchReconnecting(room, now) {
        if (now - this._droppedAt >= RECONNECTING_GIVE_UP_MS) {
            this._gaveUp = true;
            leaveRoom(room);
            return;
        }
        // only a try still opening: one that opened has reached the server and must be left to it
        const ws = room.connection?.transport?.ws ?? null;
        if (ws !== this._attemptWs) {
            this._attemptWs = ws;
            this._attemptAt = now;
        }
        if (ws && ws.readyState === WS_CONNECTING && now - this._attemptAt >= ATTEMPT_MS) {
            this._attemptWs = null;
            this._drop(room);
        }
    }

    _drop(room) {
        try {
            room.connection?.close?.(MAY_TRY_RECONNECT);
        } catch (error) {
            console.error(error);
        }
    }

    get partnerAway() {
        return !!this.lobby?.partner?.away;
    }

    reconnectMsLeft(now = this._now()) {
        if (!this.reconnecting || this._droppedAt === null) return null;
        return Math.max(0, RECONNECT_SECONDS * 1000 - (now - this._droppedAt));
    }

    partnerAwayMsLeft(now = this._now()) {
        if (!this.partnerAway || this._awaySince === null) return null;
        return Math.max(0, RECONNECT_SECONDS * 1000 - (now - this._awaySince));
    }

    wasLost(playerId) {
        return this.lostPlayers.has(playerId);
    }

    // So the other player is told this one left, not that the connection dropped.
    _leaveWithPage() {
        if (this._pageHide || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
        this._pageHide = () => {
            const room = this.room;
            if (!room) return;
            try {
                Promise.resolve(room.leave(true)).catch(() => {});
            } catch {
            }
        };
        window.addEventListener('pagehide', this._pageHide);
    }

    _snapshot(room, state) {
        const json = state?.toJSON ? state.toJSON() : (state ?? {});
        const players = Object.entries(json.players ?? {}).map(([id, player]) => ({
            id,
            name: player.name,
            ready: !!player.ready,
            look: typeof player.look === 'string' ? player.look : '',
            node: isNode(player.node) ? player.node : 0,
            nodes: isNodes(player.nodes) ? player.nodes : DEFAULT_NODES,
            away: player.away === true,
            isHost: id === json.hostId,
            isMe: id === room.sessionId,
        }));
        players.sort((a, b) => Number(b.isHost) - Number(a.isHost));

        const isHost = json.hostId === room.sessionId;
        const full = players.length === MAX_PLAYERS;
        return {
            roomId: room.roomId,
            phase: json.phase,
            mapId: json.mapId,
            rules: cleanRules(json),
            code: typeof json.code === 'string' ? json.code : '',
            cleared: json.cleared === true,
            round: Number.isInteger(json.round) && json.round > 0 ? json.round : 0,
            isHost,
            players,
            me: players.find((p) => p.isMe) ?? null,
            partner: players.find((p) => !p.isMe) ?? null,
            canStart: isHost && json.phase === Phase.LOBBY && full && players.every((p) => p.ready),
        };
    }

    setReady(ready) {
        this.room?.send('ready', ready === true);
    }

    setRules(rules) {
        const lobby = this.lobby;
        if (!lobby?.isHost || lobby.phase !== Phase.LOBBY) return false;
        this.room.send(RULES_MESSAGE, cleanRules(rules, lobby.rules));
        return true;
    }

    setCode(on) {
        const lobby = this.lobby;
        if (!lobby?.isHost || lobby.phase !== Phase.LOBBY) return false;
        this.room.send(CODE_MESSAGE, on === true);
        return true;
    }

    kick() {
        const lobby = this.lobby;
        if (!lobby?.isHost || lobby.phase !== Phase.LOBBY || !lobby.partner) return false;
        this.room.send(KICK_MESSAGE);
        return true;
    }

    drop() {
        const lobby = this.lobby;
        if (!lobby?.isHost || lobby.phase !== Phase.PLAYING || !lobby.partner) return false;
        this.room.send(DROP_MESSAGE);
        return true;
    }

    start() {
        if (this.lobby?.canStart) this.room.send('start');
    }

    pointAt(node) {
        if (isNode(node)) this.room?.send('node', node);
    }

    setNodes(nodes) {
        if (isNodes(nodes)) this.room?.send('nodes', nodes);
    }

    play(mapId) {
        this.room?.send('play', mapId);
    }

    backToMapScreen({ cleared = false } = {}) {
        this.room?.send('mapScreen', { cleared: cleared === true });
    }

    sendPeer(message) {
        return this._sendPlay(PEER_MESSAGE, message);
    }

    sendWorld(message) {
        return this._sendPlay(WORLD_MESSAGE, message);
    }

    sendReport(message) {
        return this._sendPlay(REPORT_MESSAGE, message);
    }

    _sendPlay(type, message) {
        if (!this.room || !this.startInfo) return false;
        this.room.send(type, message);
        return true;
    }

    onPeer(listener) {
        return this._listenPlay(PEER_MESSAGE, listener);
    }

    onWorld(listener) {
        return this._listenPlay(WORLD_MESSAGE, listener);
    }

    onReport(listener) {
        return this._listenPlay(REPORT_MESSAGE, listener);
    }

    _listenPlay(type, listener) {
        const listeners = this.playListeners.get(type);
        listeners.add(listener);
        return () => listeners.delete(listener);
    }

    // Testing only: delays incoming peer messages by delayMs plus up to jitterMs (spikeChance adds
    // spikeMs), keeping their order as the real connection does. setLag(null) turns it off.
    setLag(lag) {
        this.lag = lag && (lag.delayMs || lag.jitterMs || lag.spikeChance)
            ? { delayMs: 0, jitterMs: 0, spikeChance: 0, spikeMs: 0, random: Math.random, ...lag }
            : null;
    }

    _deliverPlay(room, type, message) {
        const lag = this.lag;
        if (!lag && !this._held.length) {
            this._hearPlay(type, message);
            return;
        }
        const now = Date.now();
        let hold = 0;
        if (lag) {
            hold = lag.delayMs + lag.random() * lag.jitterMs;
            if (lag.random() < lag.spikeChance) hold += lag.spikeMs;
        }
        const last = this._held[this._held.length - 1];
        this._held.push({ at: Math.max(now + hold, last ? last.at : 0), room, type, message });
        this._releaseHeld();
    }

    _releaseHeld() {
        clearTimeout(this._heldTimer);
        this._heldTimer = null;
        const now = Date.now();
        while (this._held.length && this._held[0].at <= now) {
            const { room, type, message } = this._held.shift();
            if (this.room === room) this._hearPlay(type, message);
        }
        if (this._held.length) {
            this._heldTimer = setTimeout(() => this._releaseHeld(), Math.ceil(this._held[0].at - now));
        }
    }

    _hearPlay(type, message) {
        const info = TURN_EVENTS[type];
        if (info) {
            this[info] = message;
            this.emit(type);
            return;
        }
        for (const listener of [...this.playListeners.get(type)]) {
            try { listener(message); } catch (error) { console.error(error); }
        }
    }

    async leaveLobby() {
        const room = this.room;
        if (!room) return;
        await leaveRoom(room);
        if (this.room === room) {
            this.room = null;
            this.lobby = null;
            this.closedReason = ClosedReason.LEFT;
            this._updateLobbies();
            this.emit('closed');
        }
    }
}
