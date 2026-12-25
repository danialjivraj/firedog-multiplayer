import { randomInt } from 'node:crypto';
import { ErrorCode, Room, ServerError } from '@colyseus/core';
import { LobbyPlayer, LobbyState } from './lobbyState.mjs';
import {
    CLOSE_DROPPED,
    CLOSE_HOST_LEFT,
    CLOSE_HOST_LOST,
    CLOSE_KICKED,
    CLOSING_MESSAGE,
    CODE_ALPHABET,
    CODE_LENGTH,
    CODE_MESSAGE,
    DEFAULT_MAP_ID,
    DEFAULT_NODES,
    DROP_MESSAGE,
    ERROR_TOO_MANY_CODES,
    ERROR_WRONG_CODE,
    ERROR_WRONG_VERSION,
    KICK_MESSAGE,
    MAP_IDS,
    MAX_PLAYERS,
    PEER_MESSAGE,
    PEER_SEND_HZ,
    PING_MESSAGE,
    PLAYER_LOST_MESSAGE,
    Phase,
    PONG_MESSAGE,
    PROTOCOL_VERSION,
    RECONNECT_SECONDS,
    REPORT_MESSAGE,
    RULES_MESSAGE,
    WORLD_MESSAGE,
    WRONG_CODES_PER_MINUTE,
    cleanBuild,
    cleanCode,
    cleanLook,
    cleanName,
    cleanRules,
    isNode,
    isNodes,
    isPeerMessage,
    isReportMessage,
    isLostCode,
    isWorldMessage,
    openToAll,
} from './protocol.mjs';

// Past this many 'p' messages a second (the same for 'w' and 'h'), the rest are dropped.
export const PEER_MESSAGES_PER_SECOND = PEER_SEND_HZ * 3;
export const NODE_MESSAGES_PER_SECOND = 30;
export const RULES_MESSAGES_PER_SECOND = 20;
export const PINGS_PER_SECOND = 5;
// A player told it is closed (CLOSING_MESSAGE) leaves by itself; this long after, it is closed anyway.
export const CLOSING_GRACE_MS = 2000;

// A Firedog lobby: the host and at most one guest, from waiting (lobby) to the map screen (map)
// to a map (playing), and back to the map screen after each.
//
// From players: 'ready' (the guest), 'rules' 'code' 'kick' (the host, in the lobby), 'start' (the
// host, once the guest is ready), 'node' 'nodes' (cursor, maps), 'play' (the host's pick),
// 'mapScreen' { cleared } (the host, a map over), 'drop' (the host gave up on a silent guest),
// 'p' 'w' 'h' (passed on), 'ping'.
// To players: 'start', 'play' { mapId, round }, 'mapScreen' { cleared }, 'p' 'w' 'h' unchanged,
// 'lost' { id } (to the host, before a dropped guest goes), 'closing' { code } (before the server
// closes a player), 'pong'.
// The host leaving closes the lobby; the guest leaving opens it again. Once the game has started a
// dropped player keeps their seat RECONNECT_SECONDS, and the state says what they missed.
export class FiredogRoom extends Room {
    maxClients = MAX_PLAYERS;
    // tests shorten them
    static reconnectSeconds = RECONNECT_SECONDS;
    static closingGraceMs = CLOSING_GRACE_MS;

    static async onAuth(_token, options) {
        if (options?.protocol !== PROTOCOL_VERSION) {
            throw new ServerError(ERROR_WRONG_VERSION, 'This lobby is for a different version of Firedog.');
        }
        return true;
    }

    onCreate(options = {}) {
        this.state = new LobbyState();
        this.state.phase = Phase.LOBBY;
        this.state.mapId = MAP_IDS.includes(options.mapId) ? options.mapId : DEFAULT_MAP_ID;
        this.state.hostId = '';
        Object.assign(this.state, cleanRules(options.rules));
        this.build = cleanBuild(options.build);
        this.state.code = options.code === true ? this.newCode() : '';
        this.state.cleared = false;
        this.state.round = 0;
        this.wrongCodes = [];
        this.kicked = new Set();
        this.closingCode = 0;

        this.onMessage('ready', (client, ready) => this.setReady(client, ready));
        this.onMessage(RULES_MESSAGE, (client, rules) => this.setRules(client, rules));
        this.onMessage(CODE_MESSAGE, (client, on) => this.setCode(client, on));
        this.onMessage(KICK_MESSAGE, (client) => this.kick(client));
        this.onMessage(DROP_MESSAGE, (client) => this.drop(client));
        this.onMessage('start', (client) => this.startGame(client));
        this.onMessage('node', (client, node) => this.pointAt(client, node));
        this.onMessage('nodes', (client, nodes) => this.setNodes(client, nodes));
        this.onMessage('play', (client, mapId) => this.playMap(client, mapId));
        this.onMessage('mapScreen', (client, info) => this.backToMapScreen(client, info));
        this.onMessage(PEER_MESSAGE, (client, message) => this.relayPeer(client, message));
        this.onMessage(WORLD_MESSAGE, (client, message) => this.relayWorld(client, message));
        this.onMessage(REPORT_MESSAGE, (client, message) => this.relayReport(client, message));
        this.onMessage(PING_MESSAGE, (client) => {
            if (this.withinRate(client, PING_MESSAGE, PINGS_PER_SECOND)) client.send(PONG_MESSAGE, 1);
        });

        this.updateListing();
    }

    onJoin(client, options = {}) {
        if (this.closingCode) throw new ServerError(ErrorCode.MATCHMAKE_INVALID_ROOM_ID, 'Lobby not found: its host has left.');
        const isHost = !this.state.hostId;
        if (!isHost && cleanBuild(options.build) !== this.build) {
            throw new ServerError(ERROR_WRONG_VERSION, 'This lobby is for a different version of Firedog.');
        }
        if (!isHost) this.checkCode(options.code);
        const player = new LobbyPlayer();
        player.name = this.uniqueName(cleanName(options.name));
        player.ready = isHost;
        player.look = cleanLook(options.look);
        player.node = MAP_IDS.indexOf(this.state.mapId);
        player.nodes = isNodes(options.nodes) ? options.nodes : DEFAULT_NODES;
        player.away = false;

        if (isHost) this.state.hostId = client.sessionId;
        this.state.players.set(client.sessionId, player);
        this.updateListing();
    }

    // Once the game has started the seat is kept a while; otherwise, or if it never comes back, onLeave follows.
    onDrop(client, code) {
        const player = this.state.players.get(client.sessionId);
        if (!player || this.state.phase === Phase.LOBBY || !isLostCode(code) || this.kicked.has(client.sessionId)) return;
        if (this.closingCode) return;
        player.away = true;
        this.allowReconnection(client, FiredogRoom.reconnectSeconds).catch(() => {});
    }

    onReconnect(client) {
        const player = this.state.players.get(client.sessionId);
        if (player) player.away = false;
        // away when the host left, so it missed being told
        if (this.closingCode) client.send(CLOSING_MESSAGE, { code: this.closingCode });
    }

    anyoneAway() {
        let away = false;
        this.state.players.forEach((player) => { if (player.away) away = true; });
        return away;
    }

    async onLeave(client, code) {
        if (!this.state.players.has(client.sessionId)) return;
        const kicked = this.kicked.delete(client.sessionId);
        const lost = isLostCode(code) && !kicked;
        // sent at once: it reaches the host before the change of players does
        if (lost && client.sessionId !== this.state.hostId) {
            this.broadcast(PLAYER_LOST_MESSAGE, { id: client.sessionId }, { except: client });
        }
        this.state.players.delete(client.sessionId);
        if (this.closingCode) return;

        if (client.sessionId === this.state.hostId) {
            this.state.hostId = '';
            this.closeLobby(lost ? CLOSE_HOST_LOST : CLOSE_HOST_LEFT);
            return;
        }

        if (this.state.phase !== Phase.LOBBY) {
            this.state.phase = Phase.LOBBY;
            await this.unlock();
        }
        this.updateListing();
    }

    // Locked at once: nobody joins it meanwhile, and the lobby list no longer shows it.
    closeLobby(code) {
        this.closingCode = code;
        this.lock().catch(() => {});
        this.broadcast(CLOSING_MESSAGE, { code });
        this.clock.setTimeout(() => this.disconnect(code), FiredogRoom.closingGraceMs);
    }

    closePlayer(client, code) {
        client.send(CLOSING_MESSAGE, { code });
        this.clock.setTimeout(() => client.leave(code), FiredogRoom.closingGraceMs);
    }

    isHost(client) {
        return client.sessionId === this.state.hostId;
    }

    setReady(client, ready) {
        if (this.state.phase !== Phase.LOBBY || this.isHost(client)) return;
        const player = this.state.players.get(client.sessionId);
        if (player) player.ready = ready === true;
    }

    setRules(client, raw) {
        if (this.state.phase !== Phase.LOBBY || !this.isHost(client)) return;
        if (!this.withinRate(client, RULES_MESSAGE, RULES_MESSAGES_PER_SECOND)) return;
        const rules = cleanRules(raw, this.rules());
        const now = this.rules();
        if (Object.keys(rules).every((key) => rules[key] === now[key])) return;
        Object.assign(this.state, rules);
        this.state.players.forEach((player, id) => { if (id !== this.state.hostId) player.ready = false; });
        this.updateListing();
    }

    rules() {
        const { livesIndex, powerUpIndex, powerDownIndex } = this.state;
        return { livesIndex, powerUpIndex, powerDownIndex };
    }

    newCode() {
        let code = '';
        for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
        return code;
    }

    setCode(client, on) {
        if (this.state.phase !== Phase.LOBBY || !this.isHost(client) || typeof on !== 'boolean') return;
        if (!this.withinRate(client, CODE_MESSAGE, RULES_MESSAGES_PER_SECOND)) return;
        if (on === !!this.state.code) return;
        this.state.code = on ? this.newCode() : '';
        this.updateListing();
    }

    checkCode(raw, now = Date.now()) {
        if (!this.state.code) return;
        this.wrongCodes = this.wrongCodes.filter((at) => now - at < 60 * 1000);
        if (this.wrongCodes.length >= WRONG_CODES_PER_MINUTE) {
            throw new ServerError(ERROR_TOO_MANY_CODES, 'Too many wrong codes for this lobby. Try again in a minute.');
        }
        if (cleanCode(raw) === this.state.code) return;
        this.wrongCodes.push(now);
        throw new ServerError(ERROR_WRONG_CODE, 'That is not the code for this lobby.');
    }

    kick(client) {
        if (this.state.phase !== Phase.LOBBY || !this.isHost(client)) return;
        if (!this.withinRate(client, KICK_MESSAGE, RULES_MESSAGES_PER_SECOND)) return;
        const guest = this.clients.find((other) => other.sessionId !== this.state.hostId);
        if (!guest || this.kicked.has(guest.sessionId)) return;
        this.kicked.add(guest.sessionId);
        this.closePlayer(guest, CLOSE_KICKED);
    }

    drop(client) {
        if (this.state.phase !== Phase.PLAYING || !this.isHost(client)) return;
        if (!this.withinRate(client, DROP_MESSAGE, RULES_MESSAGES_PER_SECOND)) return;
        const guest = this.clients.find((other) => other.sessionId !== this.state.hostId);
        if (!guest || this.kicked.has(guest.sessionId)) return;
        this.kicked.add(guest.sessionId);
        this.closePlayer(guest, CLOSE_DROPPED);
    }

    canStart() {
        if (this.state.phase !== Phase.LOBBY || this.state.players.size !== MAX_PLAYERS || this.kicked.size) return false;
        let everyoneReady = true;
        this.state.players.forEach((player) => { if (!player.ready) everyoneReady = false; });
        return everyoneReady;
    }

    async startGame(client) {
        if (!this.isHost(client) || !this.canStart()) return;

        this.state.phase = Phase.MAP;
        await this.lock();
        this.updateListing();
        this.broadcast('start', {});
    }

    pointAt(client, node) {
        if (this.state.phase === Phase.LOBBY || !isNode(node)) return;
        if (!this.withinRate(client, 'node', NODE_MESSAGES_PER_SECOND)) return;
        const player = this.state.players.get(client.sessionId);
        if (!player) return;
        player.node = node;
        if (this.isHost(client) && this.state.mapId !== MAP_IDS[node]) {
            this.state.mapId = MAP_IDS[node];
            this.updateListing();
        }
    }

    setNodes(client, nodes) {
        const player = this.state.players.get(client.sessionId);
        if (player && isNodes(nodes)) player.nodes = nodes;
    }

    playMap(client, mapId) {
        if (!this.isHost(client) || this.state.phase !== Phase.MAP) return;
        if (this.state.players.size !== MAX_PLAYERS || this.anyoneAway() || this.kicked.size) return;
        const nodesList = [];
        this.state.players.forEach((player) => nodesList.push(player.nodes));
        if (!openToAll(nodesList, MAP_IDS.indexOf(mapId))) return;

        this.state.phase = Phase.PLAYING;
        this.state.mapId = mapId;
        this.state.round++;
        this.updateListing();
        this.broadcast('play', { mapId, round: this.state.round });
    }

    backToMapScreen(client, info) {
        if (!this.isHost(client) || this.state.phase !== Phase.PLAYING) return;
        this.state.phase = Phase.MAP;
        this.state.cleared = info?.cleared === true;
        this.updateListing();
        this.broadcast('mapScreen', { cleared: this.state.cleared });
    }

    relayPeer(client, message) {
        if (this.state.phase !== Phase.PLAYING || !this.state.players.has(client.sessionId)) return;
        if (!isPeerMessage(message) || !this.withinPeerRate(client)) return;
        this.broadcast(PEER_MESSAGE, message, { except: client });
    }

    relayWorld(client, message) {
        if (this.state.phase !== Phase.PLAYING || !this.isHost(client)) return;
        if (!isWorldMessage(message) || !this.withinPeerRate(client, WORLD_MESSAGE)) return;
        this.broadcast(WORLD_MESSAGE, message, { except: client });
    }

    relayReport(client, message) {
        if (this.state.phase !== Phase.PLAYING || this.isHost(client)) return;
        if (!this.state.players.has(client.sessionId)) return;
        if (!isReportMessage(message) || !this.withinPeerRate(client, REPORT_MESSAGE)) return;
        this.broadcast(REPORT_MESSAGE, message, { except: client });
    }

    withinPeerRate(client, kind = PEER_MESSAGE, now = Date.now()) {
        return this.withinRate(client, kind, PEER_MESSAGES_PER_SECOND, now);
    }

    withinRate(client, kind, perSecond, now = Date.now()) {
        const rates = client.userData?.peerRates ?? {};
        const rate = rates[kind] ?? { since: now, count: 0 };
        if (now - rate.since >= 1000) {
            rate.since = now;
            rate.count = 0;
        }
        rate.count++;
        client.userData = { ...client.userData, peerRates: { ...rates, [kind]: rate } };
        return rate.count <= perSecond;
    }

    uniqueName(name) {
        let taken = false;
        this.state.players.forEach((player) => {
            if (player.name.toLowerCase() === name.toLowerCase()) taken = true;
        });
        return taken ? `${name} 2` : name;
    }

    updateListing() {
        const host = this.state.players.get(this.state.hostId);
        this.setMetadata({
            protocol: PROTOCOL_VERSION,
            build: this.build,
            hostName: host ? host.name : '',
            phase: this.state.phase,
            rules: this.rules(),
            code: !!this.state.code, // never the code itself
        });
    }
}
