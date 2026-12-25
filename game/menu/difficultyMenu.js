import { DomMenu } from './dom/domMenu.js';
import {
    DEFAULT_LIVES_INDEX,
    DEFAULT_SPAWN_INDEX,
    LIVES_OPTIONS,
    SPAWN_MULTIPLIERS,
    SPAWN_OPTIONS,
    getConfiguredLivesFromIndex,
} from '../config/difficultySettings.js';
import { playersOf } from '../multiplayer/targeting.js';
import { Phase } from '../multiplayer/net/protocol.js';

const FOOTER_BUTTONS = ['Reset to Defaults', 'Go Back'];
const SESSION_NOTE = 'Set by the host in the lobby for this co-op game. Your own settings come back once it is over.';
const LOBBY_HOST_NOTE = 'For both players in this co-op game. Your own settings stay as they are.';
const LOBBY_GUEST_NOTE = 'Chosen by the host for this co-op game. Your own settings stay as they are.';
const RULE_FIELDS = ['livesIndex', 'powerUpIndex', 'powerDownIndex'];

const RESET_ROW = 3;
const BACK_ROW = 4;
const ROW_COUNT = 5;

export class DifficultyMenu extends DomMenu {
    constructor(game) {
        super(game, [], 'Difficulty Settings');

        this.menuInGame = false;

        this.livesIndex = DEFAULT_LIVES_INDEX;
        this.powerUpIndex = DEFAULT_SPAWN_INDEX;
        this.powerDownIndex = DEFAULT_SPAWN_INDEX;
        // Online co-op: the host's rules while the session lasts. This player's own settings stay as they are.
        this.sessionRules = null;
        // Opened from the lobby's Settings: shows the lobby's rules, which only the host changes.
        this.forLobby = false;

        this.focusedRow = 0;
        this._hoverRow = -1;
        this._hoverOptIdx = -1;
        this._hoverButton = -1;

        this._applySettings(false);
    }

    _getRows() {
        const { livesIndex, powerUpIndex, powerDownIndex } = this.shownRules;
        return [
            { label: 'Lives', options: LIVES_OPTIONS, index: livesIndex },
            { label: 'Power Up Rate', options: SPAWN_OPTIONS, index: powerUpIndex },
            { label: 'Power Down Rate', options: SPAWN_OPTIONS, index: powerDownIndex },
        ];
    }

    get rules() {
        return this.sessionRules ?? {
            livesIndex: this.livesIndex,
            powerUpIndex: this.powerUpIndex,
            powerDownIndex: this.powerDownIndex,
        };
    }

    get isSessionRules() {
        return this.sessionRules !== null;
    }

    get lobby() {
        return this.forLobby ? this.game.net?.lobby ?? null : null;
    }

    get shownRules() {
        return this.lobby?.rules ?? this.rules;
    }

    get locked() {
        if (this.forLobby) {
            const lobby = this.lobby;
            return !(lobby?.isHost && lobby.phase === Phase.LOBBY && lobby.rules);
        }
        return this.isSessionRules;
    }

    _setLobbyRules(rules) {
        const lobby = this.lobby;
        if (this.locked || !lobby) return false;
        if (RULE_FIELDS.every((field) => rules[field] === lobby.rules[field])) return false;
        return this.game.net.setRules(rules);
    }

    // They take hold when the map starts (Reset applies the difficulty).
    useSessionRules(rules) {
        const choice = (value, options, fallback) =>
            (Number.isInteger(value) && value >= 0 && value < options.length ? value : fallback);
        this.sessionRules = Object.freeze({
            livesIndex: choice(rules?.livesIndex, LIVES_OPTIONS, DEFAULT_LIVES_INDEX),
            powerUpIndex: choice(rules?.powerUpIndex, SPAWN_OPTIONS, DEFAULT_SPAWN_INDEX),
            powerDownIndex: choice(rules?.powerDownIndex, SPAWN_OPTIONS, DEFAULT_SPAWN_INDEX),
        });
    }

    clearSessionRules() {
        this.sessionRules = null;
    }

    // settings
    _applySettings(triggerUISync = true) {
        // Online, the other player's Firedog gets its lives from its own game.
        const lives = this.getConfiguredLives();
        for (const player of playersOf(this.game)) {
            if (!player || player.isRemote) continue;
            player.lives = lives;
            player.previousLives = lives;
        }
        const { powerUpIndex, powerDownIndex } = this.rules;
        this.game.powerUpSpawnMultiplier = SPAWN_MULTIPLIERS[SPAWN_OPTIONS[powerUpIndex]];
        this.game.powerDownSpawnMultiplier = SPAWN_MULTIPLIERS[SPAWN_OPTIONS[powerDownIndex]];

        if (triggerUISync) {
            this.game.UI?.syncLivesState?.();
        }
    }

    applyCurrentSettings(triggerUISync = true) {
        this._applySettings(triggerUISync);
    }

    getConfiguredLives() {
        return getConfiguredLivesFromIndex(this.rules.livesIndex);
    }

    getState() {
        return {
            livesIndex: this.livesIndex,
            powerUpIndex: this.powerUpIndex,
            powerDownIndex: this.powerDownIndex,
        };
    }

    setState(state, triggerUISync = true) {
        this.livesIndex = state.livesIndex ?? DEFAULT_LIVES_INDEX;
        this.powerUpIndex = state.powerUpIndex ?? DEFAULT_SPAWN_INDEX;
        this.powerDownIndex = state.powerDownIndex ?? DEFAULT_SPAWN_INDEX;
        this._applySettings(triggerUISync);
    }

    _setRowOption(rowIdx, optIdx) {
        if (this.forLobby) {
            this._setLobbyRules({ ...this.lobby?.rules, [RULE_FIELDS[rowIdx]]: optIdx });
            return;
        }
        if (this.isSessionRules) return;
        if (rowIdx === 0) this.livesIndex = optIdx;
        else if (rowIdx === 1) this.powerUpIndex = optIdx;
        else if (rowIdx === 2) this.powerDownIndex = optIdx;

        this._applySettings();
        this.game.saveGameState?.();
    }

    _changeRowOption(rowIdx, delta) {
        const { options, index } = this._getRows()[rowIdx];
        this._setRowOption(rowIdx, (index + delta + options.length) % options.length);
    }

    _onReset() {
        if (this.locked) return;
        if (this.forLobby) {
            this._setLobbyRules({ livesIndex: DEFAULT_LIVES_INDEX, powerUpIndex: DEFAULT_SPAWN_INDEX, powerDownIndex: DEFAULT_SPAWN_INDEX });
            this.playSelect();
            return;
        }
        this.livesIndex = DEFAULT_LIVES_INDEX;
        this.powerUpIndex = DEFAULT_SPAWN_INDEX;
        this.powerDownIndex = DEFAULT_SPAWN_INDEX;

        this._applySettings();
        this.game.saveGameState?.();
        this.playSelect();
    }

    _onGoBack() {
        this.playSelect();
        this.game.goBackMenu();
    }

    // lifecycle
    activateMenu(arg = 0) {
        const { selectedOption = 0, inGame = false, lobby = false } = this.readActivation(arg);

        this.menuInGame = !!inGame;
        this.forLobby = !this.menuInGame && !!lobby;
        super.activateMenu(selectedOption);
        this.focusedRow = Math.max(0, Math.min(selectedOption, BACK_ROW));
    }

    getNavState() {
        const state = { selectedOption: this.focusedRow, inGame: this.menuInGame };
        if (this.forLobby) state.lobby = true;
        return state;
    }

    // dom
    buildBody(body) {
        const list = document.createElement('div');
        list.className = 'difficulty-rows';

        this.dom.settingRows = [];
        this.dom.segments = [];

        this._getRows().forEach((row, rowIdx) => {
            const rowEl = document.createElement('div');
            rowEl.className = 'difficulty-row';

            const label = document.createElement('span');
            label.className = 'difficulty-row__label';
            label.textContent = row.label;

            const group = document.createElement('div');
            group.className = 'segmented';

            const segments = row.options.map((opt, optIdx) => {
                const seg = document.createElement('span');
                seg.className = 'segment';
                seg.textContent = opt;
                seg.dataset.index = String(optIdx);
                this.bindHover(seg, () => this._hoverSegment(rowIdx, optIdx));
                group.appendChild(seg);
                return seg;
            });

            this.bindHover(label, () => this._hoverSegment(rowIdx, -1));

            rowEl.append(label, group);
            rowEl.dataset.index = String(rowIdx);
            list.appendChild(rowEl);

            this.dom.settingRows.push(rowEl);
            this.dom.segments.push(segments);
        });

        const note = document.createElement('div');
        note.className = 'difficulty-note';
        note.textContent = SESSION_NOTE;

        body.append(list, note);
        this.dom.note = note;
        this.dom.footerButtons = this.buildFooter(body, FOOTER_BUTTONS, (i) => this._hoverFooter(i));
    }

    _hoverSegment(rowIdx, optIdx) {
        const changed = this._hoverRow !== rowIdx || this._hoverOptIdx !== optIdx || this._hoverButton !== -1;
        this._hoverRow = rowIdx;
        this._hoverOptIdx = optIdx;
        this._hoverButton = -1;
        this.focusedRow = rowIdx;
        if (changed) this.playHover();
    }

    _hoverFooter(buttonIdx) {
        const changed = this._hoverButton !== buttonIdx || this._hoverRow !== -1;
        this._hoverRow = -1;
        this._hoverOptIdx = -1;
        this._hoverButton = buttonIdx;
        this.focusedRow = RESET_ROW + buttonIdx;
        if (changed) this.playHover();
    }

    syncContent() {
        const locked = this.locked;
        this._getRows().forEach((row, rowIdx) => {
            this.dom.settingRows[rowIdx].classList.toggle('is-focused', this.focusedRow === rowIdx);
            this.dom.settingRows[rowIdx].classList.toggle('is-locked', locked);

            this.dom.segments[rowIdx].forEach((seg, optIdx) => {
                seg.classList.toggle('is-selected', optIdx === row.index);
                seg.classList.toggle('is-hovered', !locked && this._hoverRow === rowIdx && this._hoverOptIdx === optIdx);
            });
        });
        const note = this.forLobby ? (locked ? LOBBY_GUEST_NOTE : LOBBY_HOST_NOTE) : (locked ? SESSION_NOTE : '');
        if (this.dom.note.textContent !== note) this.dom.note.textContent = note;
        this.dom.note.hidden = !note;

        this.dom.footerButtons.forEach((btn, i) => {
            btn.classList.toggle('is-focused', this.focusedRow === RESET_ROW + i);
            if (i === 0) btn.classList.toggle('is-disabled', locked);
        });
    }

    // input
    handleKeyDown(event) {
        if (!this._canInteract()) return;

        switch (event.key) {
            case 'ArrowUp':
            case 'ArrowDown': {
                event.preventDefault();
                const delta = event.key === 'ArrowUp' ? -1 : 1;
                this.focusedRow = (this.focusedRow + delta + ROW_COUNT) % ROW_COUNT;
                this.playHover();
                break;
            }

            case 'ArrowLeft':
            case 'ArrowRight':
                if (this.focusedRow >= RESET_ROW || this.locked) break;
                event.preventDefault();
                this._changeRowOption(this.focusedRow, event.key === 'ArrowLeft' ? -1 : 1);
                this.playHover();
                break;

            case 'Enter':
                event.preventDefault();
                event.stopImmediatePropagation();

                if (this.focusedRow === RESET_ROW) this._onReset();
                else if (this.focusedRow === BACK_ROW) this._onGoBack();
                else if (!this.locked) this.playSelect();
                break;
        }
    }

    handleMouseClick(event) {
        if (!this._canInteract()) return;
        event.preventDefault();
        event.stopImmediatePropagation();

        const row = this.hit(event, '.difficulty-row');
        const segment = this.hit(event, '.segment');

        if (row && segment) {
            this.focusedRow = Number(row.dataset.index);
            if (this.locked) return;
            this._setRowOption(this.focusedRow, Number(segment.dataset.index));
            this.playSelect();
            return;
        }

        const button = this.hit(event, '.menu-options--footer .menu-option');
        if (button) this.focusedRow = RESET_ROW + this.dom.footerButtons.indexOf(button);

        if (this.focusedRow === RESET_ROW) this._onReset();
        else if (this.focusedRow === BACK_ROW) this._onGoBack();
        else if (!this.locked && !this.forLobby) {
            this._applySettings();
            this.playSelect();
            this.game.saveGameState?.();
        }
    }

    handleMouseWheel(event) {
        if (!this._canInteract()) return;
        this.focusedRow = (this.focusedRow + Math.sign(event.deltaY) + ROW_COUNT) % ROW_COUNT;
        this.playHover();
    }
}
