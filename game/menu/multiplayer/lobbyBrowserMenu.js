import { DomMenu } from '../dom/domMenu.js';
import { NetStatus } from '../../multiplayer/net/netSession.js';
import { CODE_LENGTH, cleanCode } from '../../multiplayer/net/protocol.js';
import { describeRules } from './lobbyRules.js';
import { playerName } from './multiplayerSettings.js';
import { lookOf } from '../../multiplayer/net/look.js';
import { createStatusLine, createTextField, takeMultiplayerNotice } from './menuWidgets.js';
import { ownMapNodes } from './mapChoices.js';

const BACK = 'back';

const OTHER_VERSION = 'That lobby is for a different version of Firedog. Both players need the same version.';
const TYPE_CODE = { text: 'Type the code the host gave you, then press Enter.', tone: 'info' };
const NOT_A_CODE = { text: `A join code is ${CODE_LENGTH} letters and digits.`, tone: 'failed' };
const GONE = { text: 'That lobby is no longer open.', tone: 'failed' };
// A join holds a seat, so the lobby may be listed as full a moment after the answer: it has not gone.
const GONE_AFTER_MS = 2000;
export class LobbyBrowserMenu extends DomMenu {
    constructor(game) {
        super(game, [], 'Join a Lobby');
        this.cardModifier = 'menu-card--mp menu-card--mp-browser';
        this.focusKey = BACK;
        this.focusMoved = false;
        this.lastIndex = 0;
        this.message = null;
        this.pending = false;
        this.visit = 0;
        this.asking = null;
        this.answeredAt = -Infinity;
        this._listSignature = null;
    }

    get net() {
        return this.game.net;
    }

    get lobbies() {
        return this.net?.lobbies ?? [];
    }

    activateMenu(arg = 0) {
        super.activateMenu(0);
        this.visit++;
        this.pending = false;
        this.message = takeMultiplayerNotice(this.game);
        this._closeCode();
        this.focusKey = this.lobbies[0]?.roomId ?? BACK;
        this.focusMoved = false;
        this.lastIndex = 0;
    }

    getNavState() {
        return { selectedOption: 0 };
    }

    _keys() {
        return [...this.lobbies.map((lobby) => lobby.roomId), BACK];
    }

    focusIndex() {
        if (!this.focusMoved && this.focusKey === BACK && this.lobbies.length > 0) {
            this.focusKey = this.lobbies[0].roomId;
        }
        const keys = this._keys();
        let index = keys.indexOf(this.focusKey);
        if (index === -1) {
            index = Math.min(this.lastIndex, keys.length - 1);
            this.focusKey = keys[index];
        }
        this.lastIndex = index;
        return index;
    }

    _focusKey(key, sound = true) {
        this.focusMoved = true;
        if (key === this.focusKey) return;
        this.focusKey = key;
        if (sound) this.playHover();
    }

    _move(delta) {
        const keys = this._keys();
        const index = this.focusIndex();
        this._focusKey(keys[(index + delta + keys.length) % keys.length]);
    }

    buildBody(body) {
        const list = document.createElement('div');
        list.className = 'mp-lobbies';

        const empty = document.createElement('div');
        empty.className = 'mp-lobbies__empty';
        const emptyTitle = document.createElement('div');
        emptyTitle.className = 'mp-lobbies__empty-title';
        emptyTitle.textContent = 'No open lobbies yet.';
        const emptyHint = document.createElement('div');
        emptyHint.className = 'mp-lobbies__empty-hint';
        emptyHint.textContent = 'When a friend creates one, it shows up here.';
        empty.append(emptyTitle, emptyHint);

        body.append(list, empty);
        this.dom.list = list;
        this.dom.empty = empty;
        this.dom.lobbyRows = [];

        this.status = createStatusLine(body);
        [this.dom.backButton] = this.buildFooter(body, ['Go Back'], () => this._focusKey(BACK));

        this.panel.appendChild(this._buildCodeBox());
    }

    _buildCodeBox() {
        this.codeField = createTextField({
            label: 'Join Code',
            maxLength: CODE_LENGTH * 2,
            placeholder: 'ABCD'.slice(0, CODE_LENGTH),
            commitOnBlur: false,
            onCommit: (value) => this._commitCode(value),
            onCancel: () => this._cancelCode(),
        });
        const codeEntry = document.createElement('div');
        codeEntry.className = 'mp-code-entry';
        codeEntry.hidden = true;
        const box = this.buildFrame('mp-code-entry__box');
        box.appendChild(this.codeField.row);
        this.codeStatus = createStatusLine(box);
        const hint = document.createElement('div');
        hint.className = 'mp-code-entry__hint';
        hint.textContent = '(Esc to cancel)';
        box.appendChild(hint);
        codeEntry.appendChild(box);
        this.dom.codeEntry = codeEntry;
        return codeEntry;
    }

    _buildLobbyRows() {
        const signature = this.lobbies
            .map((lobby) => `${lobby.roomId}|${lobby.hostName}|${JSON.stringify(lobby.rules)}|${lobby.compatible}|${lobby.code}|${lobby.players}`)
            .join('\n');
        if (signature === this._listSignature) return;
        this._listSignature = signature;

        for (const row of this.dom.lobbyRows) row.remove();
        this.dom.lobbyRows = this.lobbies.map((lobby) => {
            const row = document.createElement('div');
            row.className = 'mp-lobby';
            row.classList.toggle('is-incompatible', !lobby.compatible);
            row.dataset.roomId = lobby.roomId;

            const about = document.createElement('div');
            about.className = 'mp-lobby__about';
            const host = document.createElement('span');
            host.className = 'mp-lobby__host';
            host.textContent = `${lobby.hostName}'s lobby`;
            if (lobby.code) {
                const tag = document.createElement('span');
                tag.className = 'mp-lobby__code';
                tag.textContent = 'Code';
                host.appendChild(tag);
            }
            const rules = document.createElement('span');
            rules.className = 'mp-lobby__rules';
            rules.textContent = lobby.compatible ? describeRules(lobby.rules) : 'A different version of Firedog';
            about.append(host, rules);

            const count = document.createElement('span');
            count.className = 'mp-lobby__count';
            count.textContent = `${lobby.players}/${lobby.maxPlayers}`;

            row.append(about, count);
            this.bindHover(row, () => this._focusKey(lobby.roomId));
            this.dom.list.appendChild(row);
            return row;
        });
    }

    syncContent() {
        this._buildLobbyRows();
        const asked = this.asking !== null && this.lobbies.some((lobby) => lobby.roomId === this.asking);
        if (asked && (this.pending || this.codeField.editing)) this.focusKey = this.asking;
        this.focusIndex();

        const { list, empty, lobbyRows, backButton } = this.dom;
        empty.hidden = lobbyRows.length > 0;
        list.hidden = lobbyRows.length === 0;

        let focusedRow = null;
        for (const row of lobbyRows) {
            const focused = row.dataset.roomId === this.focusKey;
            row.classList.toggle('is-focused', focused);
            row.classList.toggle('is-disabled', this.pending);
            if (focused) focusedRow = row;
        }
        backButton.classList.toggle('is-focused', this.focusKey === BACK);
        if (focusedRow) keepInView(list, focusedRow);

        if (this.asking !== null && !this.pending && !this.codeField.editing && this.focusKey !== this.asking) this._closeCode();
        if (this.asking !== null && !asked && !this.pending && performance.now() - this.answeredAt > GONE_AFTER_MS) {
            this._closeCode();
            this.message = GONE;
        }
        const inBox = this.asking !== null;
        this.dom.codeEntry.hidden = !inBox;

        const { text, tone } = this._statusText(inBox);
        this.status.show(text, tone);
        if (inBox) {
            const { text: boxText, tone: boxTone } = this.message ?? TYPE_CODE;
            this.codeStatus.show(boxText, boxTone);
        }
    }

    _statusText(inBox = false) {
        if (this.message && !inBox) return this.message;
        const net = this.net;
        if (net?.status === NetStatus.FAILED) return { text: net.error, tone: 'failed' };
        if (net?.status === NetStatus.CONNECTING) return { text: 'Connecting...', tone: 'connecting' };
        if (net?.status !== NetStatus.ONLINE) return { text: 'Not connected.', tone: 'info' };
        return { text: '', tone: 'info' };
    }

    _activate() {
        if (this.focusKey === BACK) {
            this.goBack();
            return;
        }
        const lobby = this.lobbies.find((entry) => entry.roomId === this.focusKey);
        if (lobby) this._join(lobby);
    }

    async _join(lobby, code = null) {
        if (this.pending) return;
        this.playSelect();
        if (!lobby.compatible) {
            this.message = { text: OTHER_VERSION, tone: 'failed' };
            return;
        }
        if (lobby.code && code === null) {
            this._askCode(lobby);
            return;
        }
        const visit = this.visit;
        this.pending = true;
        this.message = { text: `Joining ${lobby.hostName}'s lobby...`, tone: 'connecting' };
        try {
            const joined = await this.net.joinLobby(lobby.roomId, {
                name: playerName(this.game),
                look: lookOf(this.game.menu.wardrobe),
                nodes: ownMapNodes(this.game),
                ...(code !== null ? { code } : {}),
            });
            this.answeredAt = performance.now();
            if (!(this.menuActive && this.visit === visit)) {
                if (joined) this.net.leaveLobby();
                return;
            }
            if (!joined) {
                this.message = { text: this.net.error ?? 'Could not join that lobby.', tone: 'failed' };
                if (code !== null && this.asking === lobby.roomId) this.codeField.edit();
                return;
            }
            this.message = null;
            this._closeCode();
            this.game.openMenu(this.game.menu.lobby, 0);
        } finally {
            if (this.visit === visit) this.pending = false;
        }
    }

    _askCode(lobby) {
        this.asking = lobby.roomId;
        this.focusKey = lobby.roomId;
        this.codeField.caption.textContent = `Join Code for ${lobby.hostName}'s lobby`;
        this.codeField.input.value = '';
        this.dom.codeEntry.hidden = false;
        this.message = TYPE_CODE;
        this.codeField.edit();
    }

    _commitCode(value) {
        const lobby = this.lobbies.find((entry) => entry.roomId === this.asking);
        if (!lobby) {
            this._closeCode();
            this.message = GONE;
            return;
        }
        const code = cleanCode(value);
        if (!code) {
            this.message = value.trim() ? NOT_A_CODE : TYPE_CODE;
            this.codeField.edit();
            return;
        }
        this._join(lobby, code);
    }

    _cancelCode() {
        this._closeCode();
        this.message = null;
    }

    _closeCode() {
        this.asking = null;
        if (this.codeField) {
            this.codeField.input.value = '';
            if (this.codeField.editing) this.codeField.input.blur();
        }
        if (this.dom?.codeEntry) this.dom.codeEntry.hidden = true;
    }

    goBack() {
        this.playSelect();
        this.visit++;
        this.pending = false;
        this.message = null;
        this._closeCode();
        this.game.goBackMenu();
    }

    handleEscape() {
        if (this.asking !== null) {
            this._leaveCodeBox();
            return;
        }
        this.goBack();
    }

    _leaveCodeBox() {
        this.playSelect();
        if (this.pending) {
            this.visit++; // a join that gets in now is left: see _join
            this.pending = false;
        }
        this._cancelCode();
    }

    handleKeyDown(event) {
        if (!this._canInteract()) return;

        if (this.asking !== null) {
            if (event.key === 'Enter') {
                event.preventDefault();
                event.stopImmediatePropagation();
                if (!this.pending) this.codeField.edit();
            }
            return;
        }

        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            this._move(event.key === 'ArrowUp' ? -1 : 1);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            event.stopImmediatePropagation();
            this._activate();
        }
    }

    handleMenuSelection() {
        this._activate();
    }

    handleMouseClick(event) {
        if (!this._canInteract()) return;

        if (this.asking !== null) {
            if (this.hit(event, '.mp-code-entry__box')) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            this._leaveCodeBox();
            return;
        }
        const row = this.hit(event, '.mp-lobby');
        const back = this.hit(event, '.menu-options--footer .menu-option');
        if (!row && !back) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        this.focusKey = row ? row.dataset.roomId : BACK;
        this._activate();
    }

    handleMouseWheel(event) {
        if (!this._canInteract() || this.asking !== null) return;
        this._move(Math.sign(event.deltaY));
    }
}

function keepInView(list, row) {
    const top = row.offsetTop;
    const bottom = top + row.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
}
