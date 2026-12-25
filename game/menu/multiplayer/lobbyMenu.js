import { DomMenu } from '../dom/domMenu.js';
import { MAX_PLAYERS, Phase } from '../../multiplayer/net/protocol.js';
import { ClosedReason } from '../../multiplayer/net/netSession.js';
import { createStatusLine, setMultiplayerNotice, setOptionText, takeMultiplayerNotice } from './menuWidgets.js';
import { createRulesSummary, describeRules } from './lobbyRules.js';

const HOST_ROWS = ['kick', 'code', 'start', 'settings', 'leave'];
const GUEST_ROWS = ['ready', 'settings', 'leave'];
const CODE_OPTIONS = ['Off', 'On'];
const NOTICE_MS = 6000;
const RULES_CHANGED = { text: 'The host changed the difficulty. Choose Ready when you are.', tone: 'info' };

const CLOSED_NOTICES = {
    [ClosedReason.HOST_LEFT]: 'The host closed the lobby.',
    [ClosedReason.HOST_LOST]: 'Lost the connection to the host.',
    [ClosedReason.KICKED]: 'The host removed you from the lobby.',
    [ClosedReason.DROPPED]: 'Lost the connection to the host.',
    [ClosedReason.LOST]: 'Lost the connection to the lobby.',
};

// A lobby: the players, the host's rules (changed in Settings, locked for the guest), the join
// code and Remove for the host. A rules change unreadies the guest. If the lobby closes under
// the player, they go back where they came from, told why.
export class LobbyMenu extends DomMenu {
    constructor(game) {
        super(game, [], 'Lobby');
        this.cardModifier = 'menu-card--mp menu-card--mp-lobby';
        this.focusKey = null;
        this.leaving = false;
        this.notice = null;
        this.noticeMs = 0;
        this.rulesSeen = null;
        this.rulesNoticeMs = 0;
        this.hoverCode = null;
        this.settingsOpen = false;
    }

    get net() {
        return this.game.net;
    }

    get lobby() {
        return this.net?.lobby ?? null;
    }

    activateMenu(arg = 0) {
        const back = arg && typeof arg === 'object' ? arg.lobby ?? null : null;
        super.activateMenu(0);
        this.leaving = false;
        this.hoverCode = null;
        this.settingsOpen = false;
        const brought = takeMultiplayerNotice(this.game);
        if (back && !brought) {
            ({ focusKey: this.focusKey, notice: this.notice, noticeMs: this.noticeMs } = back);
            ({ rulesSeen: this.rulesSeen, rulesNoticeMs: this.rulesNoticeMs } = back);
            return;
        }
        this.focusKey = null;
        this.notice = brought;
        this.noticeMs = brought ? NOTICE_MS : 0;
        this.rulesSeen = null;
        this.rulesNoticeMs = 0;
    }

    getNavState() {
        const { focusKey, notice, noticeMs, rulesSeen, rulesNoticeMs } = this;
        return { selectedOption: 0, lobby: { focusKey, notice, noticeMs, rulesSeen, rulesNoticeMs } };
    }

    update(deltaTime) {
        super.update(deltaTime);
        if (this.noticeMs > 0) this.noticeMs = Math.max(0, this.noticeMs - deltaTime);
        if (this.rulesNoticeMs > 0) this.rulesNoticeMs = Math.max(0, this.rulesNoticeMs - deltaTime);
        this._watchRules();
        this.checkClosed();
    }

    _watchRules() {
        const lobby = this.lobby;
        if (!lobby?.rules) return;
        const seen = JSON.stringify(lobby.rules);
        if (this.rulesSeen !== null && seen !== this.rulesSeen && !lobby.isHost) this.rulesNoticeMs = NOTICE_MS;
        this.rulesSeen = seen;
    }

    checkClosed() {
        if (!this.menuActive || this.leaving || this.net?.inLobby) return;
        this.leaving = true;
        setMultiplayerNotice(this.game, CLOSED_NOTICES[this.net?.closedReason] ?? null);
        this.game.goBackMenu();
    }

    _openSettings() {
        this.playSelect();
        this.settingsOpen = true;
        this.game.openMenu(this.game.menu.difficulty, { lobby: true });
    }

    watchFromAbove() {
        if (!this.settingsOpen || this.menuActive || this.net?.inLobby) return false;
        if (!this._backToLobby()) {
            this.settingsOpen = false;
            return false;
        }
        this.checkClosed();
        return true;
    }

    // The game is starting with its Settings open: the map screen comes over the lobby itself, and
    // the Settings are not kept for the way back. Whether they were open.
    dropSettings() {
        if (!this.settingsOpen || this.menuActive) return false;
        this.settingsOpen = false;
        return this.game.nav?.stack?.at(-1)?.menu === this;
    }

    _backToLobby() {
        const nav = this.game.nav;
        const at = nav?.stack?.findIndex((entry) => entry.menu === this) ?? -1;
        if (at < 0) return false;
        const { state } = nav.stack[at];
        nav.stack.length = at;
        nav.transient = null;
        this.activateFromNav(state);
        return true;
    }

    rows() {
        const lobby = this.lobby;
        if (!lobby?.isHost) return GUEST_ROWS;
        return this._canKick(lobby) ? HOST_ROWS : HOST_ROWS.filter((key) => key !== 'kick');
    }

    _canKick(lobby = this.lobby) {
        return !!lobby?.isHost && lobby.phase === Phase.LOBBY && !!lobby.partner;
    }

    focusedKey() {
        const rows = this.rows();
        if (!rows.includes(this.focusKey)) this.focusKey = this._primaryKey();
        return this.focusKey;
    }

    _focus(key, sound = true) {
        if (key === this.focusedKey()) return;
        this.focusKey = key;
        if (sound) this.playHover();
    }

    _move(delta) {
        const rows = this.rows();
        const index = rows.indexOf(this.focusedKey());
        this._focus(rows[(index + delta + rows.length) % rows.length]);
    }

    _setCode(on) {
        const lobby = this.lobby;
        if (!lobby?.isHost || lobby.phase !== Phase.LOBBY || on === !!lobby.code) return false;
        if (!this.net.setCode(on)) return false;
        if (this.game.multiplayerCode !== on) {
            this.game.multiplayerCode = on;
            this.game.saveGameState?.();
        }
        return true;
    }

    _kick() {
        const lobby = this.lobby;
        const partner = lobby?.partner;
        if (!this._canKick(lobby) || !this.net.kick()) return false;
        const hint = lobby.code ? '' : ' Turn on the join code to keep the lobby to friends.';
        this.notice = { text: `Removed ${partner.name} from the lobby.${hint}`, tone: 'info' };
        this.noticeMs = NOTICE_MS;
        return true;
    }

    buildBody(body) {
        const rules = createRulesSummary(body);

        const players = document.createElement('div');
        players.className = 'mp-players';
        const slots = [];
        for (let i = 0; i < MAX_PLAYERS; i++) {
            const slot = document.createElement('div');
            slot.className = 'mp-player';
            const name = document.createElement('span');
            name.className = 'mp-player__name';
            const tags = document.createElement('span');
            tags.className = 'mp-player__tags';
            const state = document.createElement('span');
            state.className = 'mp-player__state';
            const kick = document.createElement('span');
            kick.className = 'mp-player__kick';
            kick.textContent = 'Remove';
            slot.append(name, tags, state);
            players.appendChild(slot);
            slots.push({ slot, name, tags, state, kick, signature: null });
            this.bindHover(kick, () => { if (kick.isConnected) this._focus('kick'); });
        }

        body.append(players);

        const code = createCodeRow(body);
        this.bindHover(code.row, () => this._hoverCode(-1));
        code.segments.forEach((segment, index) => this.bindHover(segment, () => this._hoverCode(index)));
        this.status = createStatusLine(body);

        const [primary, settings, leave] = this.buildFooter(body, ['Start Game', 'Settings', 'Leave Lobby'], (i) => {
            this._focus([this._primaryKey(), 'settings', 'leave'][i]);
        });
        primary.dataset.action = 'primary';
        settings.dataset.action = 'settings';
        leave.dataset.action = 'leave';

        Object.assign(this.dom, { slots, primary, settings, leave, rules, code });
    }

    _hoverCode(index) {
        if (!this.lobby?.isHost) return;
        this.hoverCode = index >= 0 ? index : null;
        this._focus('code');
    }

    _primaryKey() {
        return this.lobby?.isHost ? 'start' : 'ready';
    }

    syncContent() {
        const lobby = this.lobby;
        const isHost = !!lobby?.isHost;
        const started = !!lobby && lobby.phase !== Phase.LOBBY;
        const focus = this.focusedKey();
        const { slots, primary, settings, leave } = this.dom;

        slots.forEach((view, i) => {
            this._syncSlot(view, lobby?.players?.[i] ?? null, lobby);
            view.kick.classList.toggle('is-focused', focus === 'kick');
        });
        this._syncRules(lobby);
        this._syncCode(lobby, focus);

        if (isHost) {
            setOptionText(primary, 'Start Game');
            primary.classList.toggle('is-disabled', !lobby?.canStart);
        } else {
            setOptionText(primary, lobby?.me?.ready ? 'Not Ready' : 'Ready');
            primary.classList.toggle('is-disabled', !lobby || started);
        }
        primary.classList.toggle('is-focused', focus === 'start' || focus === 'ready');
        settings.classList.toggle('is-focused', focus === 'settings');
        settings.classList.toggle('is-disabled', !lobby);
        leave.classList.toggle('is-focused', focus === 'leave');

        const { text, tone } = this._statusText(lobby);
        this.status.show(text, tone);
    }

    _syncRules(lobby) {
        const rules = this.dom.rules;
        rules.hidden = !lobby?.rules;
        if (rules.hidden) return;
        const text = describeRules(lobby.rules);
        if (rules.textContent !== text) rules.textContent = text;
    }

    _syncCode(lobby, focus) {
        const { block, row, group, segments, value } = this.dom.code;
        const canChange = !!lobby?.isHost && lobby.phase === Phase.LOBBY;
        const on = !!lobby?.code;
        block.hidden = !lobby || (!lobby.isHost && !on);
        block.classList.toggle('is-locked', !canChange);
        group.hidden = !lobby?.isHost;
        row.classList.toggle('is-focused', canChange && focus === 'code');
        segments.forEach((segment, index) => {
            segment.classList.toggle('is-selected', index === Number(on));
            segment.classList.toggle('is-hovered', canChange && this.hoverCode === index);
        });
        const text = on ? lobby.code : (lobby?.isHost ? 'Anyone can join' : '');
        if (value.textContent !== text) value.textContent = text;
        value.classList.toggle('is-on', on);
    }

    _syncSlot(view, player, lobby) {
        const kickable = !!player && !player.isMe && this._canKick(lobby);
        const signature = player
            ? `${player.name}|${player.isHost}|${player.isMe}|${player.ready}|${lobby.phase}|${kickable}`
            : 'empty';
        if (signature === view.signature) return;
        view.signature = signature;

        view.slot.classList.toggle('is-empty', !player);
        view.slot.classList.toggle('is-me', !!player?.isMe);
        view.tags.replaceChildren();

        if (!player) {
            view.name.textContent = 'Waiting for a second player...';
            view.state.textContent = '';
            view.state.className = 'mp-player__state';
            return;
        }

        view.name.textContent = player.name;
        if (player.isHost) view.tags.appendChild(badge('Host', 'host'));
        if (player.isMe) view.tags.appendChild(badge('You', 'me'));
        if (kickable) view.tags.appendChild(view.kick);
        view.state.textContent = player.ready ? 'Ready' : 'Not ready';
        view.state.className = `mp-player__state ${player.ready ? 'is-ready' : 'is-waiting'}`;
    }

    _statusText(lobby) {
        if (!lobby) return { text: 'Opening the lobby...', tone: 'connecting' };

        const partner = lobby.partner;
        if (lobby.phase !== Phase.LOBBY) {
            return { text: 'Starting...', tone: 'online' };
        }
        if (this.notice && this.noticeMs > 0 && !partner) return this.notice;
        if (!lobby.isHost && this.rulesNoticeMs > 0 && !lobby.me?.ready) return RULES_CHANGED;
        if (lobby.isHost) {
            if (!partner && lobby.code) return { text: 'Waiting for a friend to join with the code.', tone: 'info' };
            if (!partner) return { text: 'Waiting for a friend. They can find you under Join a Lobby.', tone: 'info' };
            if (!partner.ready) return { text: `Waiting for ${partner.name} to get ready.`, tone: 'info' };
            return { text: 'Everyone is ready. Start when you are!', tone: 'online' };
        }
        if (!lobby.me?.ready) return { text: 'Choose Ready when you are.', tone: 'info' };
        return { text: `Waiting for ${partner?.name ?? 'the host'} to start the game.`, tone: 'online' };
    }

    _activate() {
        const lobby = this.lobby;
        switch (this.focusedKey()) {
            case 'kick':
                if (this._kick()) this.playSelect();
                break;
            case 'code':
                if (this._setCode(!lobby?.code)) this.playSelect();
                break;
            case 'start':
                if (!lobby?.canStart) return;
                this.playSelect();
                this.net.start();
                break;
            case 'ready':
                if (!lobby || lobby.phase !== Phase.LOBBY) return;
                this.playSelect();
                this.net.setReady(!lobby.me?.ready);
                break;
            case 'settings':
                if (!lobby) return;
                this._openSettings();
                break;
            case 'leave':
                this.leave();
                break;
        }
    }

    leave() {
        if (this.leaving) return;
        this.leaving = true;
        this.playSelect();
        this.net?.leaveLobby();
        this.game.goBackMenu();
    }

    handleEscape() {
        this.leave();
    }

    handleKeyDown(event) {
        if (!this._canInteract()) return;

        switch (event.key) {
            case 'ArrowUp':
            case 'ArrowDown':
                event.preventDefault();
                this._move(event.key === 'ArrowUp' ? -1 : 1);
                break;
            case 'ArrowLeft':
            case 'ArrowRight':
                if (this.focusedKey() !== 'code') break;
                event.preventDefault();
                if (this._setCode(!this.lobby?.code)) this.playHover();
                break;
            case 'Enter':
                event.preventDefault();
                event.stopImmediatePropagation();
                this._activate();
                break;
        }
    }

    handleMenuSelection() {
        this._activate();
    }

    handleMouseClick(event) {
        if (!this._canInteract()) return;

        const segment = this.hit(event, '.mp-code__row .segment');
        if (segment) {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (this._setCode(Number(segment.dataset.index) === 1)) this.playSelect();
            return;
        }

        const kick = this.hit(event, '.mp-player__kick');
        if (kick) {
            event.preventDefault();
            event.stopImmediatePropagation();
            this.focusKey = 'kick';
            this._activate();
            return;
        }

        const button = this.hit(event, '.menu-options--footer .menu-option');
        if (!button) return;
        event.preventDefault();
        event.stopImmediatePropagation();

        const action = button.dataset.action;
        this.focusKey = action === 'leave' || action === 'settings' ? action : this._primaryKey();
        this._activate();
    }

    handleMouseWheel(event) {
        if (!this._canInteract()) return;
        this._move(Math.sign(event.deltaY));
    }
}

function createCodeRow(parent) {
    const block = document.createElement('div');
    block.className = 'mp-code';

    const row = document.createElement('div');
    row.className = 'mp-rule mp-code__row';
    row.dataset.rule = 'code';
    const label = document.createElement('span');
    label.className = 'mp-rule__label';
    label.textContent = 'Join Code';
    const value = document.createElement('span');
    value.className = 'mp-code__code';
    const group = document.createElement('div');
    group.className = 'segmented mp-rule__options';
    const segments = CODE_OPTIONS.map((text, index) => {
        const segment = document.createElement('span');
        segment.className = 'segment';
        segment.textContent = text;
        segment.dataset.index = String(index);
        group.appendChild(segment);
        return segment;
    });
    row.append(label, value, group);

    block.append(row);
    parent.appendChild(block);
    return { block, row, group, segments, value };
}

function badge(text, kind) {
    const element = document.createElement('span');
    element.className = `mp-badge mp-badge--${kind}`;
    element.textContent = text;
    return element;
}
