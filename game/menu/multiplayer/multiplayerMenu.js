import { DomMenu } from '../dom/domMenu.js';
import { NAME_MAX_LENGTH } from '../../multiplayer/net/protocol.js';
import { NetStatus } from '../../multiplayer/net/netSession.js';
import { defaultHostMap, ownMapNodes } from './mapChoices.js';
import { normalizeServerUrl, playerName, serverUrl } from './multiplayerSettings.js';
import { lookOf } from '../../multiplayer/net/look.js';
import { countLobbies, createStatusLine, createTextField, takeMultiplayerNotice } from './menuWidgets.js';

const NAME_ROW = 0;
const SERVER_ROW = 1;
const FIRST_OPTION_ROW = 2;
const OPTIONS = ['Create Lobby', 'Join a Lobby', 'Go Back'];
const CREATE = 0;
const JOIN = 1;
const BACK = 2;
const ROW_COUNT = FIRST_OPTION_ROW + OPTIONS.length;

// Opening it connects to the server; Go Back disconnects.
export class MultiplayerMenu extends DomMenu {
    static START_ROW = FIRST_OPTION_ROW + CREATE;

    constructor(game) {
        super(game, [...OPTIONS], 'Multiplayer');
        this.cardModifier = 'menu-card--mp';
        this.focusedRow = FIRST_OPTION_ROW + CREATE;
        this.message = null;
        this.pending = false;
        this.visit = 0; // which opening of the menu an action belongs to
    }

    get net() {
        return this.game.net;
    }

    activateMenu(arg = 0) {
        const { selectedOption } = this.readActivation(arg);
        super.activateMenu(0);
        this.visit++;
        this.pending = false;
        this.focusedRow = clampRow(selectedOption ?? MultiplayerMenu.START_ROW);
        this.message = takeMultiplayerNotice(this.game);
        this.net?.connect(serverUrl(this.game)).catch(() => {});
    }

    getNavState() {
        return { selectedOption: this.focusedRow };
    }

    buildBody(body) {
        const fields = document.createElement('div');
        fields.className = 'mp-fields';

        this.nameField = createTextField({
            label: 'Your Name',
            maxLength: NAME_MAX_LENGTH,
            placeholder: 'Firedog',
            onFocus: () => this._focusRow(NAME_ROW, false),
            onCommit: (value) => this._commitName(value),
        });
        this.serverField = createTextField({
            label: 'Server',
            placeholder: serverUrl(this.game),
            onFocus: () => this._focusRow(SERVER_ROW, false),
            onCommit: (value) => this._commitServer(value),
        });
        this.bindHover(this.nameField.row, () => this._focusRow(NAME_ROW));
        this.bindHover(this.serverField.row, () => this._focusRow(SERVER_ROW));
        fields.append(this.nameField.row, this.serverField.row);
        body.appendChild(fields);

        this.status = createStatusLine(body);
        this.buildOptionList(body);
        this.dom.options.classList.add('mp-options');
    }

    focusOption(index) {
        this._focusRow(FIRST_OPTION_ROW + index);
    }

    getOptionModifier(index) {
        return index === BACK ? '' : 'mp-option--online';
    }

    syncContent() {
        this.nameField.show(this.game.multiplayerName ?? '');
        this.serverField.show(serverUrl(this.game));
        this.nameField.row.classList.toggle('is-focused', this.focusedRow === NAME_ROW);
        this.serverField.row.classList.toggle('is-focused', this.focusedRow === SERVER_ROW);

        this.syncOptionRows();
        const optionIndex = this.focusedRow - FIRST_OPTION_ROW;
        this.selectedOption = optionIndex;
        this.syncSelection();
        if (optionIndex < 0) {
            for (const row of this.dom.rows) row.classList.remove('is-focused');
            this.dom.marker.classList.remove('is-visible');
        }

        const waiting = this._waiting();
        this.dom.rows[CREATE]?.classList.toggle('is-disabled', waiting);
        this.dom.rows[JOIN]?.classList.toggle('is-disabled', waiting);

        const { text, tone } = this._statusText();
        this.status.show(text, tone);
    }

    _waiting() {
        return this.pending || this.net?.status === NetStatus.CONNECTING;
    }

    _statusText() {
        if (this.message) return this.message;
        const net = this.net;
        const url = serverUrl(this.game);
        switch (net?.status) {
            case NetStatus.CONNECTING:
                return { text: `Connecting to ${url}...`, tone: 'connecting' };
            case NetStatus.ONLINE:
                return { text: `Connected. ${countLobbies(net.lobbies.length)}.`, tone: 'online' };
            case NetStatus.FAILED:
                return { text: net.error ?? `Can't reach the server at ${url}.`, tone: 'failed' };
            default:
                return { text: 'Not connected.', tone: 'info' };
        }
    }

    _focusRow(row, sound = true) {
        if (row === this.focusedRow) return;
        this.focusedRow = row;
        if (sound) this.playHover();
    }

    _activateRow() {
        if (this.focusedRow === NAME_ROW) {
            this.nameField.edit();
            return;
        }
        if (this.focusedRow === SERVER_ROW) {
            this.serverField.edit();
            return;
        }

        const option = this.focusedRow - FIRST_OPTION_ROW;
        if (option === BACK) {
            this.goBack();
            return;
        }
        if (this._waiting()) return;

        this.playSelect();
        if (option === CREATE) this._createLobby();
        else if (option === JOIN) this._openBrowser();
    }

    _stillHere(visit) {
        return this.menuActive && this.visit === visit;
    }

    async _createLobby() {
        const visit = this.visit;
        this.message = null;
        this.pending = true;
        try {
            if (!(await this.net.connect(serverUrl(this.game))) || !this._stillHere(visit)) return;
            this.message = { text: 'Creating a lobby...', tone: 'connecting' };
            const created = await this.net.createLobby({
                name: playerName(this.game),
                mapId: defaultHostMap(this.game),
                look: lookOf(this.game.menu.wardrobe),
                nodes: ownMapNodes(this.game),
                rules: this.game.menu.difficulty?.getState?.(),
                code: this.game.multiplayerCode === true,
            });
            if (!this._stillHere(visit)) {
                if (created) this.net.leaveLobby();
                return;
            }
            if (!created) {
                this.message = { text: this.net.error ?? 'Could not create a lobby.', tone: 'failed' };
                return;
            }
            this.message = null;
            this.game.openMenu(this.game.menu.lobby, 0);
        } finally {
            if (this.visit === visit) this.pending = false;
        }
    }

    async _openBrowser() {
        const visit = this.visit;
        this.message = null;
        this.pending = true;
        try {
            if (!(await this.net.connect(serverUrl(this.game))) || !this._stillHere(visit)) return;
            this.game.openMenu(this.game.menu.lobbyBrowser, 0);
        } finally {
            if (this.visit === visit) this.pending = false;
        }
    }

    goBack() {
        this.playSelect();
        this.pending = false;
        this.visit++;
        this.message = null;
        this.net?.disconnect();
        this.game.goBackMenu();
    }

    handleEscape() {
        this.goBack();
    }

    _commitName(value) {
        const name = value.trim() ? playerName({ multiplayerName: value }) : '';
        if (name === (this.game.multiplayerName ?? '')) return;
        this.game.multiplayerName = name;
        this.game.saveGameState?.();
    }

    _commitServer(value) {
        const url = normalizeServerUrl(value);
        if (!url) {
            this.message = { text: `"${value.trim()}" isn't a server address.`, tone: 'failed' };
            return;
        }
        this.message = null;
        if (url === serverUrl(this.game)) return;
        this.game.multiplayerServer = url;
        this.game.saveGameState?.();
        this.net?.connect(url).catch(() => {});
    }

    handleKeyDown(event) {
        if (!this._canInteract()) return;

        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            const delta = event.key === 'ArrowUp' ? -1 : 1;
            this._focusRow((this.focusedRow + delta + ROW_COUNT) % ROW_COUNT);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            event.stopImmediatePropagation();
            this._activateRow();
        }
    }

    handleMenuSelection() {
        this._activateRow();
    }

    handleMouseClick(event) {
        if (!this._canInteract()) return;
        if (this.hit(event, '.mp-field')) return;

        const option = this.hit(event, '.mp-options .menu-option');
        if (!option) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        this.focusedRow = FIRST_OPTION_ROW + Number(option.dataset.index);
        this._activateRow();
    }

    handleMouseWheel(event) {
        if (!this._canInteract()) return;
        this._focusRow((this.focusedRow + Math.sign(event.deltaY) + ROW_COUNT) % ROW_COUNT);
    }
}

function clampRow(row) {
    const value = Math.floor(Number(row));
    return Number.isFinite(value) ? Math.max(0, Math.min(ROW_COUNT - 1, value)) : FIRST_OPTION_ROW;
}
