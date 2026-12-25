// Online co-op, from the host's Start until this player leaves: the shared map screen,
// the maps played together, and what happens when the other game stalls, drops or leaves.
// game.player is this machine's Firedog; the other player's is game.players[1], a RemoteFiredog.

import { RemoteFiredog } from './remoteFiredog.js';
import { GuestWorld, HostWorld, fitMessage, jsonLength } from './worldSync.js';
import { GuestFlow, HostFlow } from './coopFlow.js';
import { WaitingNotice } from './waitingNotice.js';
import { PARTNER_SPACING } from './partners.js';
import { encodeFiredog } from './net/firedogSnapshot.js';
import { frameNow } from './net/frameClock.js';
import { readLook } from './net/look.js';
import { DEFAULT_MAP_ID, MAP_IDS, PEER_MAX_EVENTS, PEER_SEND_HZ, Phase, isReportMessage, isWorldMessage } from './net/protocol.js';
import { ClosedReason } from './net/netSession.js';
import { ownMapNodes, sharedMapNodes } from '../menu/multiplayer/mapChoices.js';
import { setMultiplayerNotice } from '../menu/multiplayer/menuWidgets.js';
import { AnimatedToast } from '../interface/animatedToast.js';
import { GameState, TOAST_Y } from '../config/constants.js';

export const SEND_INTERVAL_MS = 1000 / PEER_SEND_HZ;
const HOST_LEADS_MS = 2500;
// Run numbers are spaced per map, so nothing sent about one map is taken for the next.
export const RUNS_PER_MAP = 1000;
const PICK_WAIT_MS = 3000;
// Nothing heard for STALL_MS: play stands still on both (nh tells the other game).
// SILENT_GIVE_UP_MS with both connections up: the other player is taken for gone.
export const STALL_MS = 1500;
export const SILENT_GIVE_UP_MS = 60000;
export const COUNTDOWN_AFTER_MS = 5000;
export const RUN_OVER_MS = 3000;
export const RUN_OVER_TEXT = 'The co-op run is over.';
// The server takes at most PEER_SEND_HZ * 3 messages a second.
export const RESENDS_PER_SEND = 2;

export const Hold = Object.freeze({
    RECONNECTING: 'reconnecting',
    AWAY: 'away', // the other player's connection dropped
    SILENT: 'silent',
    DEAF: 'deaf', // the other game hears nothing from this one
});

export class CoopSession {
    constructor(game, { now = frameNow } = {}) {
        this.game = game;
        this.now = now;

        this.active = false;
        this.playing = false;
        this.isHost = false;
        this.seat = 0; // 0 host, 1 guest
        this.myName = null;
        this.partner = null;
        this.world = null;
        this.flow = null;
        this.partnerId = null;
        this.partnerName = null;
        this.partnerLook = '';
        this.mapId = null;
        this.maps = 0;
        this.sharedRun = false;
        this.notices = [];

        this._me = null;
        this._spawns = 0;
        this._sendTimer = 0;
        this._lastFrameTime = null;
        this._net = null;
        this._stopListening = [];
        this._navUnder = [];
        this._navRoot = null;
        this._sentNode = null;
        this._sentNodes = null;
        this._shared = { mine: null, theirs: null, nodes: null };
        this._pickWait = 0;
        this._silentMs = 0;
        this._partnerDeaf = false;
        this._deafMs = 0;
        this._runOver = null;
        this._runOverNotice = null;
        this._wasHeld = false;
        this._waiting = null;
        this._hostLeads = null;
        this._following = null;
        this._followedEnd = false;
        this._lastCleared = false;
        this._look = null;
        this._lookText = null;
    }

    get net() {
        return this.game.net;
    }

    get ownsWorld() {
        return !this.active || this.isHost || !this.partner;
    }

    get mirrorsWorld() {
        return !this.ownsWorld && this.world instanceof GuestWorld;
    }

    get claimsItems() {
        return this.mirrorsWorld;
    }

    get followsHost() {
        return this.mirrorsWorld;
    }

    get together() {
        return this.active && this.playing && !!this.partner;
    }

    get onMapScreen() {
        return this.active && !this.playing;
    }

    get runOver() {
        return this._runOver !== null;
    }

    get sharedNodes() {
        if (!this.active) return null;
        const partner = this.net?.lobby?.partner;
        if (!partner || partner.id !== this.partnerId) return null;
        const mine = ownMapNodes(this.game);
        const shared = this._shared;
        if (shared.mine !== mine || shared.theirs !== partner.nodes) {
            this._shared = { mine, theirs: partner.nodes, nodes: sharedMapNodes(mine, partner.nodes) };
        }
        return this._shared.nodes;
    }

    get partnerOnMap() {
        if (!this.onMapScreen) return null;
        const partner = this.net?.lobby?.partner;
        if (!partner || partner.id !== this.partnerId) return null;
        if (this._lookText !== partner.look) {
            this._lookText = partner.look;
            this._look = readLook(partner.look);
        }
        return { node: partner.node, name: partner.name, seat: 1 - this.seat, look: this._look };
    }

    get hostSpeed() {
        return this.mirrorsWorld ? (this.world.speed ?? 0) : null;
    }

    claimItem(item, apply) {
        if (this.mirrorsWorld) this.world.claim(item, apply);
        else apply();
    }

    shareBluePotion() {
        if (this.together) this.world?.shareBluePotion();
    }

    shareClockShift(ms) {
        if (this.together) this.world?.shareClockShift(ms);
    }

    updateWorld(deltaTime) {
        if (this.mirrorsWorld) this.world.update(deltaTime);
    }

    attach(net = this.game.net) {
        if (!net || this._net === net) return;
        this.detach();
        this._net = net;
        this._stopListening = [
            net.onChange((event) => this._onNetEvent(event)),
            net.onPeer((message) => {
                this._partnerDeaf = message?.nh === 1;
                this._heard();
                this.partner?.receive(message);
            }),
            net.onWorld((message) => {
                this._heard();
                this._receiveWorld(message);
            }),
            net.onReport((message) => {
                this._heard();
                this._receiveReport(message);
            }),
        ];
    }

    detach() {
        for (const stop of this._stopListening) stop();
        this._stopListening = [];
        this._net = null;
    }

    _onNetEvent(event) {
        if (event === 'start') {
            this.begin();
        } else if (event === 'play') {
            this.beginMap(this.net.playInfo?.mapId, this.net.playInfo?.round);
        } else if (event === 'mapScreen') {
            this._followToMapScreen(this.net.mapScreenInfo);
        } else if (event === 'reconnected') {
            this._afterReconnect();
        } else if (this.active && (event === 'lobby' || event === 'closed')) {
            this._checkPartner();
            if (event === 'lobby' && this._following === 'waiting') this._following = 'now';
        }
    }

    _afterReconnect() {
        if (!this.active) return;
        this._sentNode = null;
        this._sentNodes = null;
        this._following = 'waiting';
        this._followedEnd = false;
    }

    // After this game reconnects: the host's pick or its return to the map screen may have
    // been missed, so go where the server's phase and round say.
    _follow() {
        const lobby = this.net?.lobby;
        if (!this.active || !lobby || lobby.partner?.id !== this.partnerId) {
            this._following = null;
            return;
        }
        const playing = lobby.phase === Phase.PLAYING;
        const round = lobby.round;
        if (this.playing) {
            const over = lobby.phase === Phase.MAP || (playing && round > this.maps);
            if (!over || this.isHost || !this.together) {
                this._following = null;
                return;
            }
            if (!this._followedEnd) {
                this._followedEnd = true;
                const cleared = lobby.cleared && round === this.maps + (playing ? 1 : 0);
                this._followToMapScreen({ cleared });
            }
            return;
        }
        this._following = null;
        if (playing && round > this.maps) {
            this.beginMap(lobby.mapId, round);
        } else if (playing && round === this.maps && this.isHost) {
            this.net.backToMapScreen({ cleared: this._lastCleared });
        }
    }

    begin() {
        const net = this.net;
        if (this.active || !net?.inLobby) return false;

        const game = this.game;
        const lobby = net.lobby;
        this.isHost = !!lobby?.isHost;
        this.seat = this.isHost ? 0 : 1;
        this.myName = lobby?.me?.name ?? null;
        this._learnPartner(lobby);
        this.active = true;
        this.playing = false;
        this.maps = 0;
        this._sentNode = null;
        this._sentNodes = null;
        this._pickWait = 0;

        const current = game.currentMenu;
        const fromSettings = game.menu.lobby?.dropSettings?.() ?? false;
        this._navRoot = game.nav?.root ?? game.menu.main;
        this._navUnder = [...(game.nav?.stack ?? [])];
        if (!fromSettings && current && current !== game.menu.forestMap) {
            this._navUnder.push({ menu: current, state: current.getNavState?.() ?? {} });
        }

        game.menu.difficulty?.useSessionRules?.(lobby?.rules);

        this._openMapScreen();
        if (!this.isHost) {
            const hostNode = lobby?.partner?.node;
            if (game.menu.forestMap.isNodeUnlocked(hostNode)) game.menu.forestMap.selectedCircleIndex = hostNode;
        }
        this._keepCursorOnMap();
        this._publish();
        game.audioHandler?.menu?.playSound?.('mapOpening', false, true);
        return true;
    }

    _learnPartner(lobby) {
        this.partnerId = lobby?.partner?.id ?? null;
        this.partnerName = lobby?.partner?.name ?? null;
        this.partnerLook = lobby?.partner?.look ?? '';
    }

    _openMapScreen() {
        const game = this.game;
        const nav = game.nav;
        if (nav) {
            nav.root = this._navRoot ?? game.menu.main;
            nav.stack = this._navUnder.map((entry) => ({ ...entry }));
            nav.transient = null;
        }
        game.menu.forestMap.activateMenu(0);
        game.isPlayerInGame = false;
    }

    pickMap(mapId) {
        if (!this.onMapScreen || !this.isHost || this._pickWait > 0) return false;
        if (!MAP_IDS.includes(mapId) || this.cannotPick) return false;
        this._pickWait = PICK_WAIT_MS;
        this.net.play(mapId);
        return true;
    }

    _updateMapScreen(deltaTime) {
        const game = this.game;
        if (this._pickWait > 0) this._pickWait = Math.max(0, this._pickWait - deltaTime);
        const menu = game.currentMenu;
        if (menu !== game.menu.forestMap && menu !== game.menu.enemyLore && menu !== game.menu.leaveGame) {
            this.end();
            return;
        }
        this._keepCursorOnMap();
        this._publish();
        this._showWaiting(this.holdReason);
    }

    get cannotPick() {
        if (!this.onMapScreen) return null;
        const reason = this.holdReason;
        if (reason === Hold.RECONNECTING || this._following) return 'RECONNECTING...';
        if (reason === Hold.AWAY) return `WAITING FOR ${String(this.partnerName ?? 'the other player').toUpperCase()} TO RECONNECT`;
        return null;
    }

    _publish() {
        const net = this.net;
        if (!net?.inLobby) return;
        const nodes = ownMapNodes(this.game);
        if (nodes !== this._sentNodes) {
            this._sentNodes = nodes;
            net.setNodes(nodes);
        }
        if (this.playing) return;
        const node = this.game.menu.forestMap.selectedCircleIndex;
        if (node !== this._sentNode) {
            this._sentNode = node;
            net.pointAt(node);
        }
    }

    _keepCursorOnMap() {
        const forestMap = this.game.menu.forestMap;
        if (forestMap.isNodeUnlocked(forestMap.selectedCircleIndex)) return;
        const open = forestMap.circleOptions.map((_, index) => index).filter((index) => forestMap.isNodeUnlocked(index));
        const hostNode = this.isHost ? null : this.net?.lobby?.partner?.node;
        forestMap.selectedCircleIndex = open.includes(hostNode) ? hostNode : (open[0] ?? 0);
    }

    leaveMapScreen() {
        if (!this.onMapScreen) return false;
        const game = this.game;
        this._closeQuestion();
        this._stop();
        this.net?.leaveLobby?.();
        if (game.nav?.stack?.at(-1)?.menu === game.menu.lobby) game.nav.stack.pop();
        game.goBackMenu();
        return true;
    }

    beginMap(mapId, round) {
        const net = this.net;
        if (!this.active || this.playing || !net?.inLobby) return false;

        const game = this.game;
        const lobby = net.lobby;
        this._learnPartner(lobby);
        this.mapId = MAP_IDS.includes(mapId) ? mapId : DEFAULT_MAP_ID;
        this._sendTimer = 0;
        this._me = null;
        this._pickWait = 0;

        try {
            this._enterMap(this.mapId);
        } catch (error) {
            console.error(error);
            this.active = false;
            game.isPlayerInGame = false;
            game.setMenuRoot?.(game.menu.main, 0);
            net.leaveLobby();
            return false;
        }

        const partner = new RemoteFiredog(game, {
            name: this.partnerName,
            seat: 1 - this.seat,
            look: this.partnerLook,
        });
        partner.x = spotFor(partner.seat, partner);
        partner.isUnderwater = !!game.player.isUnderwater;
        partner.isIce = !!game.player.isIce;
        partner.isSpace = !!game.player.isSpace;
        this.partner = partner;
        this.playing = true;
        this.maps = Number.isInteger(round) && round > 0 ? round : this.maps + 1;
        this.sharedRun = true;
        this._silentMs = 0;
        this._partnerDeaf = false;
        this._wasHeld = false;
        this._followedEnd = false;

        game.players = [game.player, partner];
        this._claimLocal();
        this.world = this._newWorld();
        const run = this.maps * RUNS_PER_MAP;
        this.flow = this.isHost
            ? new HostFlow(game, { partnerName: () => this.partnerName, run })
            : new GuestFlow(game, { hostName: () => this.partnerName, restart: () => this._restartWithHost(), run });
        // The host's Firedog and world come in separate messages: never show the Firedog ahead of its world.
        if (!this.isHost) partner.buffer.waitFor = () => (this.world instanceof GuestWorld ? this.world.newest : null);
        return true;
    }

    _newWorld() {
        return this.isHost
            ? new HostWorld(this.game)
            : new GuestWorld(this.game, { playhead: () => this.partner?.buffer?.playhead ?? null });
    }

    afterReset() {
        this.sharedRun = this.together;
        if (!this.active || !this.partner || !this.world) return;
        this.world.stop();
        if (this.flow instanceof HostFlow) this.flow.restarted();
        this.world = this._newWorld();
    }

    _restartWithHost() {
        const game = this.game;
        if (game.menu.pause.isPaused) game.menu.pause.togglePause();
        if (game.menu.gameOver.menuActive) game.menu.gameOver.closeMenu();
        game.reset();
    }

    _receiveWorld(message) {
        if (this._runOver || !(this.world instanceof GuestWorld) || !(this.flow instanceof GuestFlow)) return;
        if (!this.flow.follow(message?.f)) return;
        this.world?.receive(message);
    }

    _receiveReport(message) {
        if (this._runOver || !(this.world instanceof HostWorld) || !(this.flow instanceof HostFlow)) return;
        if (!this.flow.receive(message)) return;
        this.world.receive(message);
    }

    _enterMap(mapId) {
        const game = this.game;
        const forestMap = game.menu.forestMap;
        const options = forestMap.getMapOptions();
        const option = options.find((entry) => entry.Map.name === mapId) ?? options[0];

        game.nav?.clear?.();
        forestMap.closeAllMenus();
        forestMap.setMap(new option.Map(game));
        game.reset();
        forestMap.takeUnlockSnapshot?.();

        game.menu.pause.isPaused = false;
        game.enterDuringBackgroundTransition = true;
        game.currentMenu = null;
        game.isPlayerInGame = false;
        const story = new option.Cutscene(game);
        game.startCutscene(story);
        story.displayDialogue();
    }

    _claimLocal() {
        const me = this.game.player;
        if (!me || me === this._me) return;
        this._me = me;
        me.displayName = this.myName;
        me.seat = this.seat;
        me.netSpawn = ++this._spawns;
        me.netEvents = this.partner ? [] : null;
        me.x = spotFor(this.seat, me);
    }

    toMapScreen({ cleared = false } = {}) {
        if (!this.together) return false;
        const tell = this.isHost;
        this._endMap();
        this._openMapScreen();
        this._keepCursorOnMap();
        if (tell) {
            this._lastCleared = cleared === true;
            this.net.backToMapScreen({ cleared });
        }
        this._publish();
        return true;
    }

    _endMap() {
        this._dropPartner();
        this.playing = false;
        this.sharedRun = false;
        this.mapId = null;
        this._sentNode = null;
    }

    backToMap() {
        if (!this.isHost || !this.together) return false;
        const game = this.game;
        const scene = game.isEndCutscene ? game.currentCutscene : null;
        if (scene) {
            if (game.menu.pause.isPaused) game.menu.pause.togglePause();
            if (!scene.finished) scene.skip?.();
            return true;
        }
        this._leaveMap();
        return true;
    }

    _followToMapScreen(info) {
        if (this.isHost || !this.together) return;
        const game = this.game;
        const scene = game.isEndCutscene ? game.currentCutscene : null;
        if (scene) {
            if (game.menu.pause.isPaused) game.menu.pause.togglePause();
            if (!scene.finished) scene.skip?.();
            return;
        }
        if (info?.cleared && game.enterCabin) {
            this._closeMapMenus();
            this._stopScene();
            game.clearCutsceneState?.();
            game.enterCabin();
            if (game.isEndCutscene && game.currentCutscene?.skip) {
                game.currentCutscene.skip();
                return;
            }
        }
        this._leaveMap();
    }

    _leaveMap() {
        const game = this.game;
        this._closeMapMenus();
        this._stopScene();
        game.fadingIn = false;
        game.waitForFadeInOpacity = false;
        game.enterDuringBackgroundTransition = true;
        game.isPlayerInGame = false;
        game.reset();
        this.toMapScreen({ cleared: false });
    }

    _closeMapMenus() {
        const game = this.game;
        if (game.menu.pause.isPaused) game.menu.pause.togglePause();
        if (game.menu.gameOver.menuActive) game.menu.gameOver.closeMenu();
    }

    _stopScene() {
        const scene = this.game.currentCutscene;
        if (!scene) return;
        scene.removeEventListeners?.();
        scene.stopAllAudio?.();
    }

    // Runs before the game's own update, so this Firedog is still where the last frame drew it.
    update(deltaTime) {
        const frameTime = this.now();
        const drawnAt = this._lastFrameTime ?? frameTime;
        this._lastFrameTime = frameTime;
        this._updateNotices(deltaTime);
        if (!this.active) {
            this.game.menu?.lobby?.watchFromAbove?.();
            return;
        }
        const game = this.game;
        this.net?.watch?.();
        if (this._runOver) {
            this._updateRunOver(deltaTime);
            return;
        }
        if (this._following === 'now') this._follow();

        if (!this.playing) {
            this._updateMapScreen(deltaTime);
            return;
        }

        // A menu just opened counts at once: Back to Main Menu resets first, which must not reach the other game as a restart.
        if ((!game.isPlayerInGame && !game.cutsceneActive) || game.gameState === GameState.MENU) {
            this.end();
            return;
        }

        this._claimLocal();
        this._publish();
        if (!this.partner) return;
        if (this.flow instanceof GuestFlow) this.flow.watch();
        if (!this._listen(deltaTime)) return;
        this._noteHold();
        if (this._connectionDown) return;

        this._sendTimer += deltaTime;
        if (this._sendTimer >= SEND_INTERVAL_MS) {
            this._sendTimer = Math.min(this._sendTimer - SEND_INTERVAL_MS, SEND_INTERVAL_MS);
            this.send(drawnAt);
        }
    }

    send(drawnAt = this.now()) {
        const me = this.game.player;
        if (!me || !this.partner) return false;
        const message = { t: drawnAt, s: encodeFiredog(me), i: me.netSpawn };
        if (this._silentMs >= STALL_MS) message.nh = 1;
        const events = me.netEvents?.splice(0, PEER_MAX_EVENTS) ?? [];
        if (events.length) message.e = events;
        const sent = this.net.sendPeer(message);

        if (this.world instanceof HostWorld) {
            const world = this.world.message(drawnAt);
            if (this.flow instanceof HostFlow) world.f = this.flow.state();
            // Too big even without effects and sounds: dropped, the next one holds everything.
            if (fitMessage(world, isWorldMessage)) this.net.sendWorld(world);
            else this._tooBig('world', world, () => this.world.resync());
        } else if (this.world instanceof GuestWorld) {
            const flow = this.flow instanceof GuestFlow ? this.flow : null;
            const again = this.world.nextResends(RESENDS_PER_SEND);
            if (again.length) {
                const asks = flow?.asks();
                for (const message of again) this.net.sendReport({ ...message, ...asks });
                return sent;
            }
            const report = this.world.report();
            if (report || flow?.mustReport) {
                const message = { ...report, ...flow?.asks() };
                if (!fitMessage(message, isReportMessage)) this._tooBig('report', message);
                this.net.sendReport(message);
            }
        }
        return sent;
    }

    _tooBig(what, message, then = () => {}) {
        if (!this._saidTooBig) console.warn(`Co-op: a ${what} message too big to send (${jsonLength(message)} characters).`);
        this._saidTooBig = true;
        then();
    }

    _checkPartner() {
        if (!this.playing) {
            this._checkPartnerOnMapScreen();
            return;
        }
        if (!this.partner) return;
        const why = this._whyGone();
        if (why) this._endRun(why);
    }

    _whyGone() {
        const net = this.net;
        if (!net?.inLobby) {
            const lost = [ClosedReason.LOST, ClosedReason.HOST_LOST, ClosedReason.DROPPED].includes(net?.closedReason);
            return lost ? this._lostText() : this._leftText();
        }
        const stillHere = net.lobby?.players?.some((player) => player.id === this.partnerId);
        return net.lobby && !stillHere ? this._goneText() : null;
    }

    _leftText() {
        return `${this.partnerName ?? 'The other player'} left the game.`;
    }

    _lostText() {
        return `Lost the connection to ${this.partnerName ?? 'the other player'}.`;
    }

    _goneText() {
        return this.net?.wasLost?.(this.partnerId) ? this._lostText() : this._leftText();
    }

    _endRun(text) {
        if (!this.playing || this._runOver) return;
        const game = this.game;
        this._runOver = { text, ms: RUN_OVER_MS };
        this._dropFiredog();
        this.world?.stopSharingSounds?.();
        game.stopShake?.();
        this._runOverNotice = new AnimatedToast(game, `${text}\n${RUN_OVER_TEXT}`,
            { y: TOAST_Y, durationMs: RUN_OVER_MS + 1000 });
        this.notices.push(this._runOverNotice);
    }

    _giveUp() {
        const net = this.net;
        this._endRun(this._lostText());
        if (this.isHost) {
            net?.drop?.();
        } else if (net?.inLobby) {
            if (this._runOver) this._runOver.leftLobby = true;
            net.leaveLobby();
        }
    }

    _updateRunOver(deltaTime) {
        const game = this.game;
        if ((!game.isPlayerInGame && !game.cutsceneActive) || game.gameState === GameState.MENU) {
            this._dropRunOver();
            this.end();
            return;
        }
        this._runOver.ms -= Math.max(0, deltaTime || 0);
        if (this._runOver.ms <= 0) this.finishRun();
    }

    finishRun() {
        const over = this._runOver;
        if (!over) return false;
        const game = this.game;
        const won = !!game.isEndCutscene;
        this._dropRunOver();
        this._closeMapMenus();
        this._stopScene();
        game.fadingIn = false;
        game.waitForFadeInOpacity = false;
        game.enterDuringBackgroundTransition = true;
        game.isPlayerInGame = false;
        this._stop();
        game.reset();
        if (won) game.announceEndCutsceneRewards?.({ delayMs: 450 });
        this._backToLobby(over.text, { inLobby: !over.leftLobby && !!this.net?.inLobby });
        return true;
    }

    _dropRunOver() {
        if (this._runOverNotice) {
            this._runOverNotice.markedForDeletion = true;
            this.notices = this.notices.filter((n) => n !== this._runOverNotice);
        }
        this._runOverNotice = null;
        this._runOver = null;
    }

    _backToLobby(text, { inLobby = !!this.net?.inLobby } = {}) {
        const game = this.game;
        const nav = game.nav;
        setMultiplayerNotice(game, text, 'info');
        if (!nav) return;
        nav.root = this._navRoot ?? game.menu.main;
        nav.stack = this._navUnder.map((entry) => ({ ...entry }));
        nav.transient = null;
        if (!inLobby && nav.stack.at(-1)?.menu === game.menu.lobby) nav.stack.pop();
        const back = nav.stack.pop();
        if (back) back.menu.activateFromNav(back.state);
        else nav.resetToRoot();
    }

    _heard() {
        if (!this.partner) return;
        this._silentMs = 0;
        if (!this.holdReason) this._showWaiting(null);
    }

    _listen(deltaTime) {
        const dt = Math.max(0, deltaTime || 0);
        this._silentMs += dt;
        this._deafMs = this._partnerDeaf ? this._deafMs + dt : 0;
        if (this._connectionDown) {
            // the give-up silence only counts once both connections are up again
            this._silentMs = Math.min(this._silentMs, STALL_MS);
        } else if (this._silentMs >= SILENT_GIVE_UP_MS) {
            this._giveUp();
            return false;
        }
        return true;
    }

    get _connectionDown() {
        return !!(this.net?.reconnecting || this.net?.partnerAway);
    }

    get holdReason() {
        if (!this.active) return null;
        if (this.net?.reconnecting) return Hold.RECONNECTING;
        if (this.net?.partnerAway) return Hold.AWAY;
        if (!this.partner) return null;
        if (this._silentMs >= STALL_MS) return Hold.SILENT;
        if (this._partnerDeaf) return Hold.DEAF;
        return null;
    }

    get held() {
        return this._runOver !== null || (this.together && this.holdReason !== null);
    }

    _noteHold() {
        const reason = this.holdReason;
        this._showWaiting(reason);
        const held = reason !== null;
        if (held === this._wasHeld) return;
        this._wasHeld = held;
        if (!held) this._afterSilence();
    }

    // What either game sent while play stood still may be lost: the host's next world
    // message holds everything, and the guest re-sends what the host has not applied.
    _afterSilence() {
        if (this.world instanceof HostWorld) this.world.resync();
        else if (this.world instanceof GuestWorld) this.world.resendFrom(this.world.acked);
    }

    get waitingFor() {
        return this.holdReason ? (this.partnerName ?? 'the other player') : null;
    }

    _showWaiting(reason) {
        if (!reason) {
            if (this._waiting) this._waiting.finish();
            this._waiting = null;
            return;
        }
        const name = this.partnerName ?? 'the other player';
        const text = reason === Hold.RECONNECTING ? 'Reconnecting'
            : reason === Hold.AWAY ? `Waiting for ${name} to reconnect`
                : `Waiting for ${name}`;
        if (!this._waiting) {
            this._dropHostLeads();
            this._waiting = new WaitingNotice(this.game, text);
            this.notices.push(this._waiting);
        }
        this._waiting.text = text;
        this._waiting.left = this._timeLeft(reason);
    }

    _timeLeft(reason) {
        if (reason === Hold.RECONNECTING) return this.net?.reconnectMsLeft?.() ?? null;
        if (reason === Hold.AWAY) return this.net?.partnerAwayMsLeft?.() ?? null;
        const silent = reason === Hold.SILENT ? this._silentMs
            : reason === Hold.DEAF ? STALL_MS + this._deafMs : 0;
        return silent >= COUNTDOWN_AFTER_MS ? Math.max(0, SILENT_GIVE_UP_MS - silent) : null;
    }

    _dropWaiting() {
        if (!this._waiting) return;
        this._waiting.markedForDeletion = true;
        this.notices = this.notices.filter((n) => n !== this._waiting);
        this._waiting = null;
    }

    _updateNotices(deltaTime) {
        if (!this.notices.length) return;
        const hostLeads = this._hostLeads;
        if (hostLeads && !this.game.cutsceneActive) hostLeads.age = Math.max(hostLeads.age, hostLeads.durationMs - hostLeads.outMs);
        for (const notice of this.notices) notice.update?.(deltaTime);
        this.notices = this.notices.filter((notice) => !notice.markedForDeletion);
        if (hostLeads?.markedForDeletion) this._hostLeads = null;
    }

    _checkPartnerOnMapScreen() {
        const why = this._whyGone();
        if (!why) return;
        this._closeQuestion();
        this._stop();
        this._backToLobby(why);
    }

    _closeQuestion() {
        const game = this.game;
        if (game.menu.leaveGame && game.currentMenu === game.menu.leaveGame) game.goBackMenu();
    }

    _dropPartner() {
        this._dropFiredog();
        this.world?.stop();
        this.world = null;
        this.flow = null;
    }

    _dropFiredog() {
        const partner = this.partner;
        if (!partner) return;
        const game = this.game;
        this.partner = null;
        partner.partnerSounds?.stopAll?.();
        this._silentMs = 0;
        this._partnerDeaf = false;
        this._deafMs = 0;
        this._wasHeld = false;
        this._dropWaiting();
        this._dropHostLeads();

        game.players = game.players.filter((player) => player !== partner);
        if (game.player) {
            game.player.netEvents = null;
            game.player.requestScrollSpeed?.(game.player.desiredSpeed);
        }
        game.menu?.pause?.refreshOptions?.();
        game.menu?.gameOver?.refreshOptions?.();
    }

    tellHostLeads() {
        if (!this.followsHost || !this.game.cutsceneActive || this._waiting) return;
        if (this._hostLeads && this.notices.includes(this._hostLeads)) return;
        const text = `Only ${this.partnerName ?? 'the host'} can continue or skip the cutscene.`;
        this._hostLeads = new AnimatedToast(this.game, text, { y: TOAST_Y, durationMs: HOST_LEADS_MS });
        this.notices.push(this._hostLeads);
    }

    _dropHostLeads() {
        if (!this._hostLeads) return;
        this._hostLeads.markedForDeletion = true;
        this.notices = this.notices.filter((n) => n !== this._hostLeads);
        this._hostLeads = null;
    }

    _stop() {
        this._dropRunOver();
        this._dropPartner();
        this.game.menu?.difficulty?.clearSessionRules?.();
        this.active = false;
        this.playing = false;
        this.sharedRun = false;
        this.mapId = null;
        this._pickWait = 0;
        this._following = null;
        this._dropWaiting();
        this._dropHostLeads();
        if (this._me) {
            this._me.netEvents = null;
            this._me = null;
        }
    }

    end() {
        if (!this.active) return;
        this._stop();
        this.net?.disconnect?.();
    }
}

function spotFor(seat, player) {
    return seat * (player.width + PARTNER_SPACING);
}
