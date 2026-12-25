import { DifficultyMenu } from '../../game/menu/difficultyMenu.js';
import { BaseMenu } from '../../game/menu/baseMenu.js';

describe('DifficultyMenu', () => {
    let menu, mockGame;

    const mkKeyEvt = (key) => ({
        key,
        preventDefault: jest.fn(),
        stopImmediatePropagation: jest.fn(),
    });

    const mkMouseEvt = (extra = {}) => ({
        clientX: 0,
        clientY: 0,
        preventDefault: jest.fn(),
        stopImmediatePropagation: jest.fn(),
        ...extra,
    });

    const panel = () => menu.ensurePanel();
    const segmentAt = (row, option) => {
        panel();
        return menu.dom.segments[row][option];
    };
    const footerAt = (i) => {
        panel();
        return menu.dom.footerButtons[i];
    };
    const hover = (element) => element.dispatchEvent(new Event('pointerenter'));
    const clickOn = (element) => menu.handleMouseClick(mkMouseEvt({ target: element }));

    beforeAll(() => {
        document.body.innerHTML = `<img id="mainmenubackground" />`;
    });

    beforeEach(() => {
        mockGame = {
            width: 1920,
            height: 689,

            canSelect: true,
            canSelectForestMap: true,
            player: {
                lives: null,
                previousLives: null,
            },
            powerUpSpawnMultiplier: null,
            powerDownSpawnMultiplier: null,

            UI: { syncLivesState: jest.fn() },

            audioHandler: {
                menu: {
                    playSound: jest.fn(),
                    stopSound: jest.fn(),
                },
            },

            input: { handleEscapeKey: jest.fn() },
            saveGameState: jest.fn(),

            canvas: {
                width: 1920,
                height: 689,
                getBoundingClientRect: () => ({ left: 0, top: 0, width: 1920, height: 689 }),
            },

            gameOver: false,
            notEnoughCoins: false,

            menu: {
                main: { activateMenu: jest.fn(), menuActive: false },
                settings: { activateMenu: jest.fn(), menuActive: false },
                pause: { isPaused: false },
                gameOver: { menuActive: false },
            },

            currentMenu: null,
        };
        mockGame.goBackMenu = jest.fn(() => {
            mockGame.menu.settings.activateMenu(2);
            mockGame.currentMenu = mockGame.menu.settings;
        });

        menu = new DifficultyMenu(mockGame);
        menu.menuActive = true;
    });

    describe('initialization', () => {
        it('extends BaseMenu', () => {
            expect(menu).toBeInstanceOf(BaseMenu);
        });

        it('initializes with defaults: 5 lives, Normal spawn rates', () => {
            expect(menu.livesIndex).toBe(2);
            expect(menu.powerUpIndex).toBe(2);
            expect(menu.powerDownIndex).toBe(2);
            expect(mockGame.player.lives).toBe(5);
            expect(mockGame.powerUpSpawnMultiplier).toBe(1);
            expect(mockGame.powerDownSpawnMultiplier).toBe(1);
        });

        it('initializes focusedRow at 0', () => {
            expect(menu.focusedRow).toBe(0);
        });

        it('initializes menuInGame false and stars sticker visible', () => {
            expect(menu.menuInGame).toBe(false);
            expect(menu.showStarsSticker).toBe(true);
        });
    });

    describe('applyCurrentSettings()', () => {
        it('applies current settings to game state', () => {
            menu.livesIndex = 4;
            menu.powerUpIndex = 3;
            menu.powerDownIndex = 1;

            menu.applyCurrentSettings();

            expect(mockGame.player.lives).toBe(10);
            expect(mockGame.powerUpSpawnMultiplier).toBe(1.5);
            expect(mockGame.powerDownSpawnMultiplier).toBe(0.5);
            expect(mockGame.UI.syncLivesState).toHaveBeenCalledTimes(1);
        });

        it('in co-op gives every Firedog the configured lives', () => {
            const partner = { lives: 1, previousLives: 1 };
            mockGame.players = [mockGame.player, partner];
            menu.livesIndex = 4;

            menu.applyCurrentSettings();

            expect(mockGame.player.lives).toBe(10);
            expect(partner.lives).toBe(10);
            expect(partner.previousLives).toBe(10);
        });

        it("online co-op: the other player's Firedog keeps the lives its own game gives it", () => {
            const remote = { lives: 2, previousLives: 2, isRemote: true };
            mockGame.players = [mockGame.player, remote];
            menu.livesIndex = 4;

            menu.applyCurrentSettings();

            expect(mockGame.player.lives).toBe(10);
            expect(remote.lives).toBe(2);
            expect(remote.previousLives).toBe(2);
        });

        it('does not sync UI when triggerUISync=false', () => {
            mockGame.UI.syncLivesState.mockClear();

            menu.applyCurrentSettings(false);

            expect(mockGame.UI.syncLivesState).not.toHaveBeenCalled();
        });
    });

    describe("online co-op: the session's rules (the host's, from the lobby)", () => {
        const RULES = { livesIndex: 0, powerUpIndex: 3, powerDownIndex: 0 };
        beforeEach(() => {
            menu.setState({ livesIndex: 3, powerUpIndex: 1, powerDownIndex: 2 }, false);
            mockGame.saveGameState.mockClear();
        });

        it('are what the game plays by while they last: lives, both spawn rates, and the boss top-up', () => {
            menu.useSessionRules(RULES);
            expect(menu.isSessionRules).toBe(true);
            menu.applyCurrentSettings();
            expect(mockGame.player.lives).toBe(1);
            expect(mockGame.powerUpSpawnMultiplier).toBe(1.5);
            expect(mockGame.powerDownSpawnMultiplier).toBe(0);
            expect(menu.getConfiguredLives()).toBe(1);
        });

        it("leave this player's own settings as they were: those are what is saved, and count again after", () => {
            menu.useSessionRules(RULES);
            expect(menu.getState()).toEqual({ livesIndex: 3, powerUpIndex: 1, powerDownIndex: 2 });

            menu.clearSessionRules();
            expect(menu.isSessionRules).toBe(false);
            menu.applyCurrentSettings();
            expect(mockGame.player.lives).toBe(7);
            expect(mockGame.powerUpSpawnMultiplier).toBe(0.5);
            expect(menu.getConfiguredLives()).toBe(7);
            expect(mockGame.saveGameState).not.toHaveBeenCalled();
        });

        it('take hold when the map starts (Reset applies them), not at once', () => {
            mockGame.player.lives = 4;
            menu.useSessionRules(RULES);
            expect(mockGame.player.lives).toBe(4);
        });

        it('a rule that is not a choice there is counts as the default', () => {
            menu.useSessionRules({ livesIndex: 9, powerUpIndex: 'High' });
            expect(menu.rules).toEqual({ livesIndex: 2, powerUpIndex: 2, powerDownIndex: 2 });
            menu.useSessionRules(null);
            expect(menu.rules).toEqual({ livesIndex: 2, powerUpIndex: 2, powerDownIndex: 2 });
        });

        it('the menu shows them, says whose they are, and changes nothing (keys, clicks, Reset)', () => {
            menu.useSessionRules(RULES);
            panel();
            menu.syncContent();
            expect(segmentAt(0, 0).classList.contains('is-selected')).toBe(true);
            expect(segmentAt(1, 3).classList.contains('is-selected')).toBe(true);
            expect(menu.dom.note.hidden).toBe(false);
            expect(menu.dom.note.textContent).toMatch(/host/);
            expect(footerAt(0).classList.contains('is-disabled')).toBe(true);

            const hover = jest.spyOn(menu, 'playHover');
            menu.focusedRow = 0;
            menu.handleKeyDown(mkKeyEvt('ArrowRight'));
            expect(hover).not.toHaveBeenCalled();
            const select = jest.spyOn(menu, 'playSelect');
            clickOn(segmentAt(1, 0));
            clickOn(menu.dom.settingRows[1]);
            menu.focusedRow = 1;
            menu.handleKeyDown(mkKeyEvt('Enter'));
            expect(select).not.toHaveBeenCalled();
            menu.focusedRow = 3;
            menu.handleKeyDown(mkKeyEvt('Enter'));
            expect(menu.rules).toEqual(RULES);
            expect(menu.getState()).toEqual({ livesIndex: 3, powerUpIndex: 1, powerDownIndex: 2 });
            expect(mockGame.saveGameState).not.toHaveBeenCalled();

            menu.clearSessionRules();
            menu.syncContent();
            expect(menu.dom.note.hidden).toBe(true);
            expect(footerAt(0).classList.contains('is-disabled')).toBe(false);
            expect(segmentAt(0, 3).classList.contains('is-selected')).toBe(true);
        });
    });

    describe("online co-op: opened from the lobby's Settings (the lobby's rules, the host's to change)", () => {
        const OWN = { livesIndex: 3, powerUpIndex: 1, powerDownIndex: 2 };
        const LOBBY_RULES = { livesIndex: 0, powerUpIndex: 3, powerDownIndex: 0 };
        const HOST_NOTE = 'For both players in this co-op game. Your own settings stay as they are.';
        const GUEST_NOTE = 'Chosen by the host for this co-op game. Your own settings stay as they are.';
        let lobby;
        const chosen = () => menu.dom.segments.map((row) => row.findIndex((s) => s.classList.contains('is-selected')));
        beforeEach(() => {
            menu.setState(OWN, false);
            mockGame.saveGameState.mockClear();
            lobby = { isHost: true, phase: 'lobby', rules: { ...LOBBY_RULES } };
            mockGame.net = { lobby, setRules: jest.fn(() => true) };
            menu.activateMenu({ lobby: true });
            panel();
            menu.syncContent();
        });

        it("shows the lobby's rules, not this player's own (and the game does not play by them)", () => {
            expect(menu.forLobby).toBe(true);
            expect(chosen()).toEqual([0, 3, 0]);
            expect(menu.rules).toEqual(OWN);
            expect(menu.dom.note.hidden).toBe(false);
            expect(menu.dom.note.textContent).toBe(HOST_NOTE);
            expect(footerAt(0).classList.contains('is-disabled')).toBe(false);
        });

        it("the host's keys, clicks and Reset go to the server as the lobby's; nothing of their own changes or is saved", () => {
            menu.focusedRow = 0;
            menu.handleKeyDown(mkKeyEvt('ArrowLeft'));
            expect(mockGame.net.setRules).toHaveBeenLastCalledWith({ ...LOBBY_RULES, livesIndex: 4 });
            clickOn(segmentAt(1, 1));
            expect(mockGame.net.setRules).toHaveBeenLastCalledWith({ ...LOBBY_RULES, powerUpIndex: 1 });
            clickOn(footerAt(0));
            expect(mockGame.net.setRules).toHaveBeenLastCalledWith({ livesIndex: 2, powerUpIndex: 2, powerDownIndex: 2 });
            expect(mockGame.net.setRules).toHaveBeenCalledTimes(3);

            clickOn(segmentAt(2, 0));
            clickOn(menu.dom.settingRows[2]);
            expect(mockGame.net.setRules).toHaveBeenCalledTimes(3);
            expect(menu.getState()).toEqual(OWN);
            expect(mockGame.saveGameState).not.toHaveBeenCalled();
            expect(mockGame.powerUpSpawnMultiplier).toBe(0.5);
        });

        it('shows a change once the server has it', () => {
            lobby.rules = { ...LOBBY_RULES, livesIndex: 2 };
            menu.syncContent();
            expect(chosen()).toEqual([2, 3, 0]);
        });

        it('for the guest, or once the game is starting: shown, locked, Reset greyed out; nothing sent', () => {
            for (const change of [{ isHost: false }, { phase: 'map' }]) {
                Object.assign(lobby, { isHost: true, phase: 'lobby' }, change);
                menu.syncContent();
                expect(menu.locked).toBe(true);
                expect(footerAt(0).classList.contains('is-disabled')).toBe(true);
                expect(menu.dom.settingRows.every((row) => row.classList.contains('is-locked'))).toBe(true);
                menu.focusedRow = 0;
                menu.handleKeyDown(mkKeyEvt('ArrowRight'));
                clickOn(segmentAt(1, 0));
                clickOn(footerAt(0));
            }
            expect(mockGame.net.setRules).not.toHaveBeenCalled();
            Object.assign(lobby, { isHost: false, phase: 'lobby' });
            menu.syncContent();
            expect(menu.dom.note.textContent).toBe(GUEST_NOTE);
        });

        it("opened again as usual, it is this player's own again", () => {
            expect(menu.getNavState()).toEqual({ selectedOption: 0, inGame: false, lobby: true });
            menu.activateMenu(0);
            expect(menu.forLobby).toBe(false);
            expect(menu.getNavState()).toEqual({ selectedOption: 0, inGame: false });
            menu.syncContent();
            expect(chosen()).toEqual([3, 1, 2]);
            expect(menu.dom.note.hidden).toBe(true);
            menu.focusedRow = 0;
            menu.handleKeyDown(mkKeyEvt('ArrowRight'));
            expect(menu.getState().livesIndex).toBe(4);
            expect(mockGame.net.setRules).not.toHaveBeenCalled();
        });

        it("never in the game (the pause menu's)", () => {
            menu.activateMenu({ lobby: true, inGame: true });
            expect(menu.forLobby).toBe(false);
        });
    });

    describe('getConfiguredLives()', () => {
        it.each([
            [0, 1],
            [1, 3],
            [2, 5],
            [3, 7],
            [4, 10],
        ])('maps livesIndex %d to %d lives', (idx, lives) => {
            menu.livesIndex = idx;
            expect(menu.getConfiguredLives()).toBe(lives);
        });
    });

    describe('getState() / setState()', () => {
        it('getState returns current indices', () => {
            menu.livesIndex = 1;
            menu.powerUpIndex = 3;
            menu.powerDownIndex = 0;

            expect(menu.getState()).toEqual({
                livesIndex: 1,
                powerUpIndex: 3,
                powerDownIndex: 0,
            });
        });

        it('setState restores indices and applies settings', () => {
            menu.setState({ livesIndex: 3, powerUpIndex: 1, powerDownIndex: 0 });

            expect(menu.livesIndex).toBe(3);
            expect(menu.powerUpIndex).toBe(1);
            expect(menu.powerDownIndex).toBe(0);
            expect(mockGame.player.lives).toBe(7);
            expect(mockGame.powerUpSpawnMultiplier).toBe(0.5);
            expect(mockGame.powerDownSpawnMultiplier).toBe(0);
        });

        it('setState uses defaults for missing fields', () => {
            menu.setState({});

            expect(menu.livesIndex).toBe(2);
            expect(menu.powerUpIndex).toBe(2);
            expect(menu.powerDownIndex).toBe(2);
        });

        it('setState with triggerUISync=false does not call syncLivesState', () => {
            mockGame.UI.syncLivesState.mockClear();

            menu.setState({ livesIndex: 0, powerUpIndex: 0, powerDownIndex: 0 }, false);

            expect(mockGame.UI.syncLivesState).not.toHaveBeenCalled();
        });

        it('setState with triggerUISync=true calls syncLivesState', () => {
            mockGame.UI.syncLivesState.mockClear();

            menu.setState({ livesIndex: 0, powerUpIndex: 0, powerDownIndex: 0 }, true);

            expect(mockGame.UI.syncLivesState).toHaveBeenCalledTimes(1);
        });
    });

    describe('activateMenu()', () => {
        it('defaults focusedRow to 0 when called without args', () => {
            menu.focusedRow = 3;
            menu.activateMenu();

            expect(menu.focusedRow).toBe(0);
            expect(menu.menuInGame).toBe(false);
            expect(menu.showStarsSticker).toBe(true);
        });

        it('uses numeric arg as selected option', () => {
            menu.activateMenu(4);
            expect(menu.focusedRow).toBe(4);
        });

        it('uses object arg for selectedOption and inGame', () => {
            menu.activateMenu({ selectedOption: 2, inGame: true });

            expect(menu.focusedRow).toBe(2);
            expect(menu.menuInGame).toBe(true);
        });

        it('clamps focusedRow to valid range', () => {
            menu.activateMenu({ selectedOption: 99, inGame: false });
            expect(menu.focusedRow).toBe(4);

            menu.activateMenu({ selectedOption: -5, inGame: false });
            expect(menu.focusedRow).toBe(0);
        });
    });

    describe('activateFromNav() / getNavState()', () => {
        it('getNavState returns current nav state', () => {
            menu.focusedRow = 3;
            menu.menuInGame = true;

            expect(menu.getNavState()).toEqual({
                selectedOption: 3,
                inGame: true,
            });
        });

        it('activateFromNav restores the state getNavState captured', () => {
            menu.focusedRow = 4;
            menu.menuInGame = true;
            const state = menu.getNavState();

            menu.focusedRow = 0;
            menu.menuInGame = false;
            menu.activateFromNav(state);

            expect(menu.focusedRow).toBe(4);
            expect(menu.menuInGame).toBe(true);
        });
    });

    describe('_changeRowOption()', () => {
        beforeEach(() => {
            mockGame.saveGameState.mockClear();
            mockGame.UI.syncLivesState.mockClear();
        });

        it('increments livesIndex and wraps around', () => {
            menu.livesIndex = 4;
            menu._changeRowOption(0, 1);
            expect(menu.livesIndex).toBe(0);
        });

        it('decrements powerUpIndex and wraps around', () => {
            menu.powerUpIndex = 0;
            menu._changeRowOption(1, -1);
            expect(menu.powerUpIndex).toBe(3);
        });

        it('changes powerDownIndex', () => {
            menu._changeRowOption(2, 1);
            expect(menu.powerDownIndex).toBe(3);
        });

        it('applies settings and saves after change', () => {
            menu._changeRowOption(0, 1);

            expect(mockGame.saveGameState).toHaveBeenCalledTimes(1);
            expect(mockGame.UI.syncLivesState).toHaveBeenCalledTimes(1);
        });

        it('applies spawn multiplier changes immediately', () => {
            menu.powerUpIndex = 0;
            menu._changeRowOption(1, 1);
            expect(mockGame.powerUpSpawnMultiplier).toBe(0.5);
        });
    });

    describe('_onReset()', () => {
        it('resets all indices to defaults', () => {
            menu.livesIndex = 0;
            menu.powerUpIndex = 3;
            menu.powerDownIndex = 1;

            menu._onReset();

            expect(menu.livesIndex).toBe(2);
            expect(menu.powerUpIndex).toBe(2);
            expect(menu.powerDownIndex).toBe(2);
        });

        it('saves and plays sound', () => {
            mockGame.saveGameState.mockClear();

            menu._onReset();

            expect(mockGame.saveGameState).toHaveBeenCalledTimes(1);
            expect(mockGame.audioHandler.menu.playSound).toHaveBeenCalledWith('optionSelectedSound', false, true);
        });

        it('applies default settings to game', () => {
            menu.livesIndex = 0;
            menu.powerUpIndex = 0;
            menu.powerDownIndex = 0;

            menu._onReset();

            expect(mockGame.player.lives).toBe(5);
            expect(mockGame.powerUpSpawnMultiplier).toBe(1);
            expect(mockGame.powerDownSpawnMultiplier).toBe(1);
        });
    });

    describe('_onGoBack()', () => {
        it('calls goBackMenu and plays sound', () => {
            menu._onGoBack();

            expect(mockGame.goBackMenu).toHaveBeenCalledTimes(1);
            expect(mockGame.audioHandler.menu.playSound).toHaveBeenCalledWith('optionSelectedSound', false, true);
        });
    });

    describe('handleKeyDown()', () => {
        it('ArrowDown moves focus down, wraps at 5', () => {
            menu.focusedRow = 4;
            menu.handleKeyDown(mkKeyEvt('ArrowDown'));
            expect(menu.focusedRow).toBe(0);
        });

        it('ArrowUp moves focus up, wraps at 0', () => {
            menu.focusedRow = 0;
            menu.handleKeyDown(mkKeyEvt('ArrowUp'));
            expect(menu.focusedRow).toBe(4);
        });

        it('ArrowRight changes option for row 0 (Lives)', () => {
            menu.focusedRow = 0;
            const before = menu.livesIndex;

            menu.handleKeyDown(mkKeyEvt('ArrowRight'));

            expect(menu.livesIndex).toBe((before + 1) % 5);
        });

        it('ArrowLeft changes option for row 1 (Power Up)', () => {
            menu.focusedRow = 1;
            menu.powerUpIndex = 2;

            menu.handleKeyDown(mkKeyEvt('ArrowLeft'));

            expect(menu.powerUpIndex).toBe(1);
        });

        it('ArrowRight does nothing when focusedRow >= 3 (buttons)', () => {
            menu.focusedRow = 3;
            const prev = menu.livesIndex;

            menu.handleKeyDown(mkKeyEvt('ArrowRight'));

            expect(menu.livesIndex).toBe(prev);
        });

        it('Enter on focusedRow=3 triggers reset', () => {
            jest.spyOn(menu, '_onReset');
            menu.focusedRow = 3;

            menu.handleKeyDown(mkKeyEvt('Enter'));

            expect(menu._onReset).toHaveBeenCalledTimes(1);
        });

        it('Enter on focusedRow=4 triggers go back', () => {
            jest.spyOn(menu, '_onGoBack');
            menu.focusedRow = 4;

            menu.handleKeyDown(mkKeyEvt('Enter'));

            expect(menu._onGoBack).toHaveBeenCalledTimes(1);
        });

        it('Enter on an option row plays selected sound', () => {
            mockGame.audioHandler.menu.playSound.mockClear();
            menu.focusedRow = 1;

            menu.handleKeyDown(mkKeyEvt('Enter'));

            expect(mockGame.audioHandler.menu.playSound).toHaveBeenCalledWith('optionSelectedSound', false, true);
        });

        it('does nothing when menuActive is false', () => {
            menu.menuActive = false;
            const prev = menu.focusedRow;

            menu.handleKeyDown(mkKeyEvt('ArrowDown'));

            expect(menu.focusedRow).toBe(prev);
        });

        it('does nothing when canSelect is false', () => {
            mockGame.canSelect = false;
            const prev = menu.focusedRow;

            menu.handleKeyDown(mkKeyEvt('ArrowDown'));

            expect(menu.focusedRow).toBe(prev);
        });

        it('does nothing when canSelectForestMap is false', () => {
            mockGame.canSelectForestMap = false;
            const prev = menu.focusedRow;

            menu.handleKeyDown(mkKeyEvt('ArrowDown'));

            expect(menu.focusedRow).toBe(prev);
        });
    });

    describe('pointer hover', () => {
        it('hovers a lives option and updates focusedRow', () => {
            hover(segmentAt(0, 0));

            expect(menu._hoverRow).toBe(0);
            expect(menu._hoverOptIdx).toBe(0);
            expect(menu.focusedRow).toBe(0);
            expect(mockGame.audioHandler.menu.playSound).toHaveBeenCalledWith('optionHoveredSound', false, true);
        });

        it('hovers reset button and updates focusedRow to 3', () => {
            hover(footerAt(0));

            expect(menu._hoverButton).toBe(0);
            expect(menu.focusedRow).toBe(3);
        });

        it('hovers go back button and updates focusedRow to 4', () => {
            hover(footerAt(1));

            expect(menu._hoverButton).toBe(1);
            expect(menu.focusedRow).toBe(4);
        });

        it('does not play hover sound when hover target did not change', () => {
            const segment = segmentAt(0, 0);

            hover(segment);
            mockGame.audioHandler.menu.playSound.mockClear();
            hover(segment);

            expect(mockGame.audioHandler.menu.playSound).not.toHaveBeenCalled();
        });
    });

    describe('handleMouseClick()', () => {
        beforeEach(() => {
            mockGame.saveGameState.mockClear();
        });

        it('clicking a Lives pill updates livesIndex and saves', () => {
            clickOn(segmentAt(0, 0));

            expect(menu.livesIndex).toBe(0);
            expect(mockGame.player.lives).toBe(1);
            expect(mockGame.saveGameState).toHaveBeenCalledTimes(1);
        });

        it('clicking a Power Up pill updates powerUpIndex', () => {
            clickOn(segmentAt(1, 3));

            expect(menu.powerUpIndex).toBe(3);
            expect(mockGame.powerUpSpawnMultiplier).toBe(1.5);
        });

        it('clicking a Power Down pill updates powerDownIndex', () => {
            clickOn(segmentAt(2, 0));

            expect(menu.powerDownIndex).toBe(0);
            expect(mockGame.powerDownSpawnMultiplier).toBe(0);
        });

        it('clicking Reset button calls _onReset', () => {
            jest.spyOn(menu, '_onReset');

            clickOn(footerAt(0));

            expect(menu._onReset).toHaveBeenCalledTimes(1);
        });

        it('clicking Go Back button calls _onGoBack', () => {
            jest.spyOn(menu, '_onGoBack');

            clickOn(footerAt(1));

            expect(menu._onGoBack).toHaveBeenCalledTimes(1);
        });

        it('does nothing when menuActive is false', () => {
            const segment = segmentAt(0, 1);
            menu.menuActive = false;

            clickOn(segment);

            expect(mockGame.saveGameState).not.toHaveBeenCalled();
        });
    });

    describe('handleMouseWheel()', () => {
        it('moves focus down when wheel delta is positive', () => {
            menu.focusedRow = 1;

            menu.handleMouseWheel({ deltaY: 100 });

            expect(menu.focusedRow).toBe(2);
            expect(mockGame.audioHandler.menu.playSound).toHaveBeenCalledWith('optionHoveredSound', false, true);
        });

        it('moves focus up when wheel delta is negative', () => {
            menu.focusedRow = 0;

            menu.handleMouseWheel({ deltaY: -100 });

            expect(menu.focusedRow).toBe(4);
        });

        it('does nothing when menu is inactive', () => {
            menu.menuActive = false;
            menu.focusedRow = 2;

            menu.handleMouseWheel({ deltaY: 100 });

            expect(menu.focusedRow).toBe(2);
        });
    });

    describe('spawn multiplier mapping', () => {
        it.each([
            [0, 0],
            [1, 0.5],
            [2, 1],
            [3, 1.5],
        ])('powerUpIndex %d → multiplier %d', (idx, mult) => {
            menu.powerUpIndex = idx;
            menu._applySettings(false);
            expect(mockGame.powerUpSpawnMultiplier).toBe(mult);
        });

        it.each([
            [0, 0],
            [1, 0.5],
            [2, 1],
            [3, 1.5],
        ])('powerDownIndex %d → multiplier %d', (idx, mult) => {
            menu.powerDownIndex = idx;
            menu._applySettings(false);
            expect(mockGame.powerDownSpawnMultiplier).toBe(mult);
        });
    });
});
