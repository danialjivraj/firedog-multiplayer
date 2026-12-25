import { MultiplayerMenu } from '../../../game/menu/multiplayer/multiplayerMenu.js';
import { PROTOCOL_VERSION } from '../../../game/multiplayer/net/protocol.js';
import { FakeRoom, listing, lobbyState } from '../../multiplayer/net/fakeColyseus.js';
import { SHINY_LOOK, click, closeMenus, current, key, makeGame, nameOf, render, settle, statusOf } from './multiplayerTestGame.js';
import { setMultiplayerNotice } from '../../../game/menu/multiplayer/menuWidgets.js';

const CLOSE_HOST_LEFT = 4201;
const CLOSE_KICKED = 4203;
const ERROR_WRONG_CODE = 4302;

let game;
let sdk;
afterEach(() => closeMenus(game));

async function openBrowser({ name = 'Guest', lobbies = [] } = {}) {
    ({ game, sdk } = makeGame());
    game.multiplayerName = name;
    game.openMenu(game.menu.playMode, 0);
    game.openMenu(game.menu.multiplayer, MultiplayerMenu.START_ROW);
    await settle();
    sdk.watch.serverSends('rooms', lobbies);
    game.openMenu(game.menu.lobbyBrowser, 0);
    return game.menu.lobbyBrowser;
}

async function hostLobby({ guest = null, unlocked = {} } = {}) {
    ({ game, sdk } = makeGame({ unlocked }));
    sdk.next = new FakeRoom('room1', 'host');
    game.multiplayerName = 'Dan';
    game.openMenu(game.menu.playMode, 0);
    game.openMenu(game.menu.multiplayer, MultiplayerMenu.START_ROW);
    await settle();
    game.menu.multiplayer.handleKeyDown(key('Enter'));
    await settle();
    const players = { host: { name: 'Dan', ready: true } };
    if (guest) players.guest = guest;
    sdk.next.serverState(lobbyState(players));
    return game.menu.lobby;
}

async function guestLobby({ ready = false } = {}) {
    const browser = await openBrowser({ name: 'Pyro', lobbies: [listing('room1')] });
    sdk.next = new FakeRoom('room1', 'guest');
    browser.handleKeyDown(key('Enter'));
    await settle();
    sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Pyro', ready } }));
    return game.menu.lobby;
}

const rowTexts = (menu) => [...render(menu).querySelectorAll('.mp-lobby')].map((row) => row.textContent);
const slotTexts = (menu) => [...render(menu).querySelectorAll('.mp-player')].map((slot) => slot.textContent);

describe('the list of lobbies', () => {
    it("shows each open lobby: whose it is, the host's rules for it and how full (not the host's map)", async () => {
        const menu = await openBrowser({ lobbies: [listing('a'), listing('b', {}, { hostName: 'Ana', rules: { livesIndex: 0, powerUpIndex: 3, powerDownIndex: 0 } })] });
        expect(rowTexts(menu)).toEqual([
            "Dan's lobby5 lives · Power ups: Normal · Power downs: Normal1/2",
            "Ana's lobby1 life · Power ups: High · Power downs: Off1/2",
        ]);
        expect(menu.dom.empty.hidden).toBe(true);
    });

    it('a lobby on another version of the game is listed as such, and is not joined', async () => {
        const menu = await openBrowser({ lobbies: [listing('old', {}, { build: 'other' })] });
        expect(rowTexts(menu)).toEqual(["Dan's lobbyA different version of Firedog1/2"]);
        expect(menu.dom.lobbyRows[0].classList.contains('is-incompatible')).toBe(true);

        menu.handleKeyDown(key('Enter'));
        await settle();
        expect(sdk.clients[0].joinById).not.toHaveBeenCalled();
        expect(statusOf(menu)).toEqual({ text: 'That lobby is for a different version of Firedog. Both players need the same version.', tone: 'failed' });
    });

    it('says so when there are none', async () => {
        const menu = await openBrowser();
        render(menu);
        expect(menu.dom.empty.hidden).toBe(false);
        expect(menu.dom.empty.textContent).toBe('No open lobbies yet.When a friend creates one, it shows up here.');
        expect(menu.focusKey).toBe('back');
    });

    it('follows the server as lobbies open and close', async () => {
        const menu = await openBrowser({ lobbies: [listing('a')] });
        sdk.watch.serverSends('+', ['b', listing('b', {}, { hostName: 'Ana' })]);
        expect(rowTexts(menu)).toHaveLength(2);

        sdk.watch.serverSends('-', 'a');
        expect(rowTexts(menu)).toEqual(["Ana's lobby5 lives · Power ups: Normal · Power downs: Normal1/2"]);
    });

    it("shows a host's change of the rules as it happens", async () => {
        const menu = await openBrowser({ lobbies: [listing('a')] });
        expect(rowTexts(menu)).toEqual(["Dan's lobby5 lives · Power ups: Normal · Power downs: Normal1/2"]);
        sdk.watch.serverSends('+', ['a', listing('a', {}, { rules: { livesIndex: 4, powerUpIndex: 0, powerDownIndex: 3 } })]);
        expect(rowTexts(menu)).toEqual(["Dan's lobby10 lives · Power ups: Off · Power downs: High1/2"]);
    });

    it('keeps the focus on the same lobby as others come and go', async () => {
        const menu = await openBrowser({ lobbies: [listing('a'), listing('b'), listing('c', {}, { hostName: 'Ana' })] });
        menu.handleKeyDown(key('ArrowDown'));
        menu.handleKeyDown(key('ArrowDown'));
        expect(menu.focusKey).toBe('c');

        sdk.watch.serverSends('-', 'a');
        sdk.watch.serverSends('+', ['d', listing('d')]);
        render(menu);
        expect(menu.focusKey).toBe('c');
        expect(menu.dom.lobbyRows.map((row) => row.classList.contains('is-focused'))).toEqual([false, true, false]);
    });

    it('when the focused lobby closes, the row now in its place takes the focus', async () => {
        const menu = await openBrowser({ lobbies: [listing('a'), listing('b'), listing('c')] });
        menu.handleKeyDown(key('ArrowDown'));
        render(menu);

        sdk.watch.serverSends('-', 'b');
        render(menu);
        expect(menu.focusKey).toBe('c');
    });

    it('with none open, the focus goes to the first lobby to open', async () => {
        const menu = await openBrowser();
        render(menu);
        expect(menu.focusKey).toBe('back');

        sdk.watch.serverSends('+', ['a', listing('a')]);
        render(menu);
        expect(menu.focusKey).toBe('a');
        expect(menu.dom.lobbyRows[0].classList.contains('is-focused')).toBe(true);
    });

    it('but not once the player has chosen Go Back', async () => {
        const menu = await openBrowser({ lobbies: [listing('a')] });
        menu.handleKeyDown(key('ArrowDown'));
        expect(menu.focusKey).toBe('back');
        sdk.watch.serverSends('-', 'a');
        render(menu);

        sdk.watch.serverSends('+', ['b', listing('b')]);
        render(menu);
        expect(menu.focusKey).toBe('back');
    });

    it('the arrows go through the lobbies and Go Back, going round', async () => {
        const menu = await openBrowser({ lobbies: [listing('a'), listing('b')] });
        expect(menu.focusKey).toBe('a');
        menu.handleKeyDown(key('ArrowUp'));
        expect(menu.focusKey).toBe('back');
        menu.handleKeyDown(key('ArrowUp'));
        expect(menu.focusKey).toBe('b');
    });

    it('choosing a lobby joins it with the player name, and opens it', async () => {
        const menu = await openBrowser({ name: 'Pyro', lobbies: [listing('a')] });
        menu.handleKeyDown(key('Enter'));
        expect(statusOf(menu)).toEqual({ text: "Joining Dan's lobby...", tone: 'connecting' });
        await settle();

        expect(sdk.clients[0].joinById).toHaveBeenCalledWith('a', { protocol: PROTOCOL_VERSION, build: '', name: 'Pyro', look: SHINY_LOOK, nodes: '1000000000', code: '' });
        expect(current(game)).toBe(nameOf(game, game.menu.lobby));
    });

    it('clicking a lobby joins it', async () => {
        const menu = await openBrowser({ lobbies: [listing('a'), listing('b')] });
        render(menu);
        menu.handleMouseClick(click(menu.dom.lobbyRows[1]));
        await settle();
        expect(sdk.clients[0].joinById).toHaveBeenCalledWith('b', expect.anything());
    });

    it('says why a lobby could not be joined', async () => {
        const menu = await openBrowser({ lobbies: [listing('a')] });
        sdk.clients[0].joinById.mockRejectedValueOnce(Object.assign(new Error('room "a" is locked'), { code: 522 }));
        menu.handleKeyDown(key('Enter'));
        await settle();

        expect(current(game)).toBe(nameOf(game, menu));
        expect(statusOf(menu)).toEqual({ text: 'That lobby is full or has already started.', tone: 'failed' });
    });

    it('says so when the connection to the server drops', async () => {
        const menu = await openBrowser({ lobbies: [listing('a')] });
        sdk.watch.serverLeave(1006);
        expect(statusOf(menu)).toEqual({ text: expect.stringMatching(/Lost the connection to the server/), tone: 'failed' });
        expect(rowTexts(menu)).toEqual([]);
    });

    it('Go Back returns to the multiplayer menu, still connected', async () => {
        const menu = await openBrowser({ lobbies: [listing('a')] });
        menu.handleKeyDown(key('ArrowDown'));
        menu.handleKeyDown(key('Enter'));
        expect(current(game)).toBe(nameOf(game, game.menu.multiplayer));
        expect(game.net.isOnline).toBe(true);
    });

    it('going back while joining leaves the lobby again', async () => {
        const menu = await openBrowser({ lobbies: [listing('a')] });
        let answer;
        sdk.clients[0].joinById.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
        menu.handleKeyDown(key('Enter'));
        await settle();
        menu.handleEscape();
        answer(sdk.next);
        await settle();

        expect(current(game)).toBe(nameOf(game, game.menu.multiplayer));
        expect(game.net.inLobby).toBe(false);
        expect(sdk.next.leave).toHaveBeenCalled();
    });
});

describe('the lobby, as the host', () => {
    it('shows the host, with an empty seat (the map is picked on the map screen)', async () => {
        const menu = await hostLobby();
        render(menu);
        expect(menu.rows()).toEqual(['code', 'start', 'settings', 'leave']);
        expect(menu.focusedKey()).toBe('start');
        expect(menu.dom.mapText).toBeUndefined();
        expect(slotTexts(menu)).toEqual(['DanHostYouReady', 'Waiting for a second player...']);
        expect(statusOf(menu)).toEqual({ text: 'Waiting for a friend. They can find you under Join a Lobby.', tone: 'info' });
    });

    it('Start stays off until the guest is ready', async () => {
        const menu = await hostLobby({ guest: { name: 'Pyro', ready: false } });
        render(menu);
        expect(slotTexts(menu)).toEqual(['DanHostYouReady', 'PyroRemoveNot ready']);
        expect(menu.dom.primary.classList.contains('is-disabled')).toBe(true);
        expect(statusOf(menu)).toEqual({ text: 'Waiting for Pyro to get ready.', tone: 'info' });

        menu.focusKey = 'start';
        game.audioHandler.menu.playSound.mockClear();
        menu.handleKeyDown(key('Enter'));
        expect(sdk.next.sent).not.toContainEqual(['start', undefined]);
        expect(game.audioHandler.menu.playSound).not.toHaveBeenCalledWith('optionSelectedSound', false, true);

        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Pyro', ready: true } }));
        render(menu);
        expect(menu.dom.primary.classList.contains('is-disabled')).toBe(false);
        expect(statusOf(menu)).toEqual({ text: 'Everyone is ready. Start when you are!', tone: 'online' });

        menu.handleKeyDown(key('Enter'));
        expect(sdk.next.sent).toContainEqual(['start', undefined]);
    });

    it('once the game starts, says so (for the moment before the map screen opens)', async () => {
        const menu = await hostLobby({ guest: { name: 'Pyro', ready: true } });
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Pyro', ready: true } }, { phase: 'map' }));
        render(menu);
        expect(statusOf(menu)).toEqual({ text: 'Starting...', tone: 'online' });
    });

    it('back from the map screen because the guest left, says so for a while, then waits again', async () => {
        await hostLobby();
        setMultiplayerNotice(game, 'Pyro left the game.', 'info');
        game.openMenu(game.menu.lobby, 0);
        const menu = game.menu.lobby;
        render(menu);
        expect(statusOf(menu)).toEqual({ text: 'Pyro left the game.', tone: 'info' });

        menu.update(7000);
        render(menu);
        expect(statusOf(menu).text).toBe('Waiting for a friend. They can find you under Join a Lobby.');
    });

    it('Leave Lobby leaves and goes back to the multiplayer menu without a notice', async () => {
        const menu = await hostLobby();
        menu.focusKey = 'leave';
        menu.handleKeyDown(key('Enter'));
        await settle();

        expect(sdk.next.leave).toHaveBeenCalled();
        expect(current(game)).toBe(nameOf(game, game.menu.multiplayer));
        expect(game.net.isOnline).toBe(true);
        expect(statusOf(game.menu.multiplayer).tone).toBe('online');
    });

    it('Escape leaves too', async () => {
        const menu = await hostLobby();
        menu.handleEscape();
        await settle();
        expect(sdk.next.leave).toHaveBeenCalled();
        expect(current(game)).toBe(nameOf(game, game.menu.multiplayer));
    });
});

describe("the lobby's rules (the host's difficulty for both players): summed up there, changed in its Settings (Difficulty Settings)", () => {
    const rulesSent = () => sdk.next.sent.filter(([type]) => type === 'rules').map(([, rules]) => rules);
    const DEFAULTS = { livesIndex: 2, powerUpIndex: 2, powerDownIndex: 2 };
    const RULES_CHANGED = { text: 'The host changed the difficulty. Choose Ready when you are.', tone: 'info' };
    const HOST_NOTE = 'For both players in this co-op game. Your own settings stay as they are.';
    const GUEST_NOTE = 'Chosen by the host for this co-op game. Your own settings stay as they are.';
    const stackNames = () => game.nav.stack.map((entry) => nameOf(game, entry.menu));
    const summaryOf = (menu) => {
        render(menu);
        const line = menu.dom.rules;
        return line.hidden ? null : line.textContent;
    };
    const openSettings = (menu) => {
        menu.focusKey = 'settings';
        menu.handleKeyDown(key('Enter'));
        return game.menu.difficulty;
    };
    const difficultyView = (menu) => {
        render(menu);
        return {
            chosen: menu.dom.settingRows.map((row) => row.querySelector('.segment.is-selected')?.textContent),
            locked: menu.dom.settingRows.every((row) => row.classList.contains('is-locked')),
            note: menu.dom.note.hidden ? null : menu.dom.note.textContent,
            resetOff: menu.dom.footerButtons[0].classList.contains('is-disabled'),
        };
    };

    it('the lobby sums them up on one line, nothing more, for both, only to see', async () => {
        const host = await hostLobby();
        expect(summaryOf(host)).toBe('5 lives · Power ups: Normal · Power downs: Normal');
        expect(render(host).textContent).not.toMatch(/Difficulty|for both players|chosen by the host/);
        expect(render(host).querySelectorAll('.mp-rules .segment')).toHaveLength(0);
        for (const focus of ['start', 'settings', 'leave']) {
            host.focusKey = focus;
            host.handleKeyDown(key('ArrowRight'));
            host.handleKeyDown(key('ArrowLeft'));
        }
        expect(rulesSent()).toEqual([]);
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { livesIndex: 0, powerUpIndex: 3, powerDownIndex: 0 }));
        expect(summaryOf(host)).toBe('1 life · Power ups: High · Power downs: Off');

        const guest = await guestLobby();
        expect(summaryOf(guest)).toBe('5 lives · Power ups: Normal · Power downs: Normal');
        expect(render(guest).textContent).not.toMatch(/Difficulty|for both players|chosen by the host/);
    });

    it('Settings opens Difficulty Settings for the lobby, straight over it (not the Settings menu)', async () => {
        const menu = await hostLobby();
        menu.handleKeyDown(key('ArrowDown'));
        expect(menu.focusedKey()).toBe('settings');
        menu.handleKeyDown(key('Enter'));
        expect(current(game)).toBe('difficulty');
        expect(game.menu.difficulty.forLobby).toBe(true);
        expect(stackNames().at(-1)).toBe('lobby');
        expect(stackNames()).not.toContain('settings');
        expect(game.net.inLobby).toBe(true);

        const guest = await guestLobby();
        openSettings(guest);
        expect(current(game)).toBe('difficulty');
        expect(game.menu.difficulty.forLobby).toBe(true);
        expect(stackNames().at(-1)).toBe('lobby');
    });

    it('a click on Settings opens it too; until the lobby is there, it is off', async () => {
        const menu = await hostLobby();
        render(menu);
        menu.handleMouseClick(click(menu.dom.settings));
        expect(current(game)).toBe('difficulty');
        expect(game.menu.difficulty.forLobby).toBe(true);

        ({ game, sdk } = makeGame());
        sdk.next = new FakeRoom('room1', 'host');
        game.multiplayerName = 'Dan';
        game.openMenu(game.menu.playMode, 0);
        game.openMenu(game.menu.multiplayer, MultiplayerMenu.START_ROW);
        await settle();
        game.menu.multiplayer.handleKeyDown(key('Enter'));
        await settle();
        const opening = game.menu.lobby;
        expect(current(game)).toBe('lobby');
        expect(game.net.lobby).toBeNull();
        render(opening);
        expect(opening.dom.settings.classList.contains('is-disabled')).toBe(true);
        expect(summaryOf(opening)).toBeNull();
        opening.focusKey = 'settings';
        opening.handleKeyDown(key('Enter'));
        expect(current(game)).toBe('lobby');
    });

    it("there the rules are the lobby's: the host changes them, for both, and not their own", async () => {
        const menu = await hostLobby();
        const own = game.menu.difficulty.getState();
        game.saveGameState.mockClear();
        const difficulty = openSettings(menu);
        expect(current(game)).toBe('difficulty');
        expect(difficultyView(difficulty)).toEqual({ chosen: ['5', 'Normal', 'Normal'], locked: false, note: HOST_NOTE, resetOff: false });

        difficulty.handleKeyDown(key('ArrowRight'));
        expect(rulesSent()).toEqual([{ ...DEFAULTS, livesIndex: 3 }]);
        expect(difficultyView(difficulty).chosen[0]).toBe('5');
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { livesIndex: 3 }));
        expect(difficultyView(difficulty).chosen[0]).toBe('7');

        difficulty.handleMouseClick(click(difficulty.dom.segments[2][0]));
        expect(rulesSent().at(-1)).toEqual({ ...DEFAULTS, livesIndex: 3, powerDownIndex: 0 });
        difficulty.handleMouseClick(click(difficulty.dom.segments[0][3]));
        expect(rulesSent()).toHaveLength(2);
        difficulty.handleMouseClick(click(difficulty.dom.footerButtons[0]));
        expect(rulesSent().at(-1)).toEqual(DEFAULTS);

        expect(game.menu.difficulty.getState()).toEqual(own);
        expect(game.saveGameState).not.toHaveBeenCalled();
        expect(game.menu.difficulty.isSessionRules).toBe(false);
    });

    it('the guest sees them there, chosen by the host, and cannot change them; a change by the host shows at once', async () => {
        const menu = await guestLobby();
        const difficulty = openSettings(menu);
        expect(difficultyView(difficulty)).toEqual({ chosen: ['5', 'Normal', 'Normal'], locked: true, note: GUEST_NOTE, resetOff: true });
        difficulty.handleKeyDown(key('ArrowRight'));
        difficulty.handleMouseClick(click(difficulty.dom.segments[0][0]));
        difficulty.handleMouseClick(click(difficulty.dom.footerButtons[0]));
        expect(rulesSent()).toEqual([]);

        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Pyro', ready: false } }, { powerUpIndex: 0 }));
        expect(difficultyView(difficulty).chosen).toEqual(['5', 'Off', 'Normal']);
    });

    it('once the game is starting, they stay as they are there too', async () => {
        const menu = await hostLobby({ guest: { name: 'Pyro', ready: true } });
        const difficulty = openSettings(menu);
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Pyro', ready: true } }, { phase: 'map' }));
        difficulty.handleKeyDown(key('ArrowRight'));
        expect(rulesSent()).toEqual([]);
        expect(difficultyView(difficulty).locked).toBe(true);
    });

    it('Go Back: the lobby as it was, on Settings, and the guest told of a change made meanwhile', async () => {
        const menu = await guestLobby({ ready: true });
        menu.update(16);
        const difficulty = openSettings(menu);
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Pyro', ready: false } }, { livesIndex: 0 }));

        difficulty.focusedRow = 4;
        difficulty.handleKeyDown(key('Enter'));
        expect(current(game)).toBe('lobby');
        expect(menu.focusedKey()).toBe('settings');
        menu.update(16);
        expect(statusOf(menu)).toEqual(RULES_CHANGED);
        expect(summaryOf(menu)).toBe('1 life · Power ups: Normal · Power downs: Normal');
    });

    it('the guest is told when the host changes them in the lobby (the server made the guest unready)', async () => {
        const menu = await guestLobby({ ready: true });
        menu.update(16);
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Pyro', ready: false } }, { livesIndex: 0 }));
        menu.update(16);
        expect(summaryOf(menu)).toBe('1 life · Power ups: Normal · Power downs: Normal');
        expect(statusOf(menu)).toEqual(RULES_CHANGED);

        menu.update(6000);
        expect(statusOf(menu).text).toBe('Choose Ready when you are.');
    });

    it('the lobby closing while its Settings show: out through the lobby, told why', async () => {
        for (const [code, text] of [[CLOSE_HOST_LEFT, 'The host closed the lobby.'], [CLOSE_KICKED, 'The host removed you from the lobby.']]) {
            const menu = await guestLobby();
            openSettings(menu);
            expect(menu.watchFromAbove()).toBe(false);
            sdk.next.serverLeave(code);
            expect(menu.watchFromAbove()).toBe(true);
            expect(current(game)).toBe('lobbyBrowser');
            expect(statusOf(game.menu.lobbyBrowser)).toEqual({ text, tone: 'failed' });
            expect(stackNames()).not.toContain('difficulty');
            expect(stackNames()).not.toContain('lobby');
            expect(menu.watchFromAbove()).toBe(false);
        }
    });

    it('the game starting while its Settings show: only the lobby stays on the way back (CoopSession.begin)', async () => {
        const menu = await guestLobby({ ready: true });
        openSettings(menu);
        expect(current(game)).toBe('difficulty');
        expect(stackNames().at(-1)).toBe('lobby');
        expect(menu.dropSettings()).toBe(true);
        expect(stackNames().at(-1)).toBe('lobby');
        expect(menu.dropSettings()).toBe(false);
    });

    it('from the lobby itself, nothing to drop or to watch for', async () => {
        const menu = await hostLobby();
        expect(menu.dropSettings()).toBe(false);
        sdk.next.serverLeave(1006);
        expect(menu.watchFromAbove()).toBe(false);
        expect(current(game)).toBe('lobby');
    });
});

describe("the lobby's join code", () => {
    const codeSent = () => sdk.next.sent.filter(([type]) => type === 'code').map(([, on]) => on);
    const codeView = (menu) => {
        const { block, group, segments, value } = menu.dom.code;
        render(menu);
        return {
            shown: !block.hidden,
            locked: block.classList.contains('is-locked'),
            chosen: segments.find((s) => s.classList.contains('is-selected'))?.textContent,
            switch: !group.hidden,
            text: value.textContent,
        };
    };
    const withCode = (code, extra = {}) => sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { code, ...extra }));

    it("the host sees it Off at first (anyone can join), and turns it on with Left or Right; the server's code is shown", async () => {
        const menu = await hostLobby();
        expect(codeView(menu)).toEqual({ shown: true, locked: false, chosen: 'Off', switch: true, text: 'Anyone can join' });
        menu.focusKey = 'code';
        menu.handleKeyDown(key('ArrowRight'));
        expect(codeSent()).toEqual([true]);
        withCode('K7QF');
        expect(codeView(menu)).toEqual({ shown: true, locked: false, chosen: 'On', switch: true, text: 'K7QF' });
        expect(statusOf(menu)).toEqual({ text: 'Waiting for a friend to join with the code.', tone: 'info' });
        menu.handleKeyDown(key('ArrowLeft'));
        expect(codeSent()).toEqual([true, false]);
    });

    it('the choice is kept for the next lobby (saved), once changed', async () => {
        const menu = await hostLobby();
        menu.focusKey = 'code';
        menu.handleKeyDown(key('Enter'));
        expect(codeSent()).toEqual([true]);
        expect(game.multiplayerCode).toBe(true);
        expect(game.saveGameState).toHaveBeenCalledTimes(1);
        withCode('K7QF');
        menu.handleKeyDown(key('Enter'));
        expect(game.multiplayerCode).toBe(false);
        expect(game.saveGameState).toHaveBeenCalledTimes(2);
    });

    it('a click on On or Off sets it; on the one already chosen, nothing', async () => {
        const menu = await hostLobby();
        render(menu);
        const [off, on] = menu.dom.code.segments;
        menu.handleMouseClick(click(off));
        expect(codeSent()).toEqual([]);
        menu.handleMouseClick(click(on));
        expect(codeSent()).toEqual([true]);
    });

    it('once the game is starting it stays as it is', async () => {
        const menu = await hostLobby();
        withCode('K7QF', { phase: 'map' });
        menu.focusKey = 'code';
        menu.handleKeyDown(key('ArrowLeft'));
        menu.handleMouseClick(click(menu.dom.code.segments[0]));
        expect(codeSent()).toEqual([]);
        expect(codeView(menu).locked).toBe(true);
    });

    it('the guest sees the code if there is one (and cannot change it: no Off / On), and nothing if not', async () => {
        const menu = await guestLobby();
        expect(codeView(menu).shown).toBe(false);
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Pyro', ready: false } }, { code: 'K7QF' }));
        expect(codeView(menu)).toEqual({ shown: true, locked: true, chosen: 'On', switch: false, text: 'K7QF' });
        menu.handleMouseClick(click(menu.dom.code.segments[0]));
        expect(menu.rows()).toEqual(['ready', 'settings', 'leave']);
        expect(codeSent()).toEqual([]);
    });
});

describe('removing the guest', () => {
    const kicksSent = () => sdk.next.sent.filter(([type]) => type === 'kick');

    it('the host has Remove on the guest\'s seat, first in the rows: it takes the guest out, and says so once they are gone', async () => {
        const menu = await hostLobby({ guest: { name: 'Pyro', ready: false } });
        expect(menu.rows()).toEqual(['kick', 'code', 'start', 'settings', 'leave']);
        menu.focusKey = 'code';
        menu.handleKeyDown(key('ArrowUp'));
        expect(menu.focusedKey()).toBe('kick');
        render(menu);
        expect(menu.dom.slots[1].kick.classList.contains('is-focused')).toBe(true);
        menu.handleKeyDown(key('Enter'));
        expect(kicksSent()).toEqual([['kick', undefined]]);

        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true } }));
        render(menu);
        expect(statusOf(menu)).toEqual({ text: 'Removed Pyro from the lobby. Turn on the join code to keep the lobby to friends.', tone: 'info' });
        expect(menu.rows()[0]).toBe('code');
        expect(slotTexts(menu)[1]).toBe('Waiting for a second player...');
    });

    it('with the join code on, no hint to turn it on', async () => {
        const menu = await hostLobby();
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Pyro', ready: false } }, { code: 'K7QF' }));
        render(menu);
        menu.handleMouseClick(click(menu.dom.slots[1].kick));
        expect(kicksSent()).toHaveLength(1);
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { code: 'K7QF' }));
        expect(statusOf(menu).text).toBe('Removed Pyro from the lobby.');
    });

    it('not once the game is starting, and never for the guest', async () => {
        const menu = await hostLobby();
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Pyro', ready: true } }, { phase: 'map' }));
        render(menu);
        expect(menu.rows()).not.toContain('kick');
        expect(slotTexts(menu)[1]).not.toContain('Remove');
        menu.focusKey = 'kick';
        menu.handleKeyDown(key('Enter'));
        expect(kicksSent()).toEqual([]);

        const guest = await guestLobby();
        render(guest);
        expect(slotTexts(guest).join()).not.toContain('Remove');
    });

    it('the guest taken out goes back to the list and is told why', async () => {
        const menu = await guestLobby();
        sdk.next.serverLeave(CLOSE_KICKED);
        menu.update(16);
        expect(current(game)).toBe(nameOf(game, game.menu.lobbyBrowser));
        expect(statusOf(game.menu.lobbyBrowser)).toEqual({ text: 'The host removed you from the lobby.', tone: 'failed' });
    });
});

describe('joining a lobby with a join code', () => {
    const typeIn = (field, text, keyName = 'Enter') => {
        field.input.value = text;
        field.input.dispatchEvent(new KeyboardEvent('keydown', { key: keyName, bubbles: true }));
    };
    const entryShown = (menu) => !render(menu).querySelector('.mp-code-entry').hidden;
    const boxStatusOf = (menu) => {
        render(menu);
        const line = menu.dom.codeEntry.querySelector('.mp-status');
        return { text: line.hidden ? '' : line.querySelector('.mp-status__text').textContent, tone: line.className.replace(/.*mp-status--/, '') };
    };
    const TYPE_CODE = { text: 'Type the code the host gave you, then press Enter.', tone: 'info' };

    it('is listed as needing one', async () => {
        const menu = await openBrowser({ lobbies: [listing('a', {}, { code: true }), listing('b')] });
        expect(rowTexts(menu)).toEqual([
            "Dan's lobbyCode5 lives · Power ups: Normal · Power downs: Normal1/2",
            "Dan's lobby5 lives · Power ups: Normal · Power downs: Normal1/2",
        ]);
    });

    it('choosing it opens a box for the code instead of joining; Enter there joins with it', async () => {
        const menu = await openBrowser({ name: 'Pyro', lobbies: [listing('a', {}, { code: true, hostName: 'Ana' })] });
        expect(entryShown(menu)).toBe(false);
        menu.handleKeyDown(key('Enter'));
        await settle();
        expect(sdk.clients[0].joinById).not.toHaveBeenCalled();
        expect(entryShown(menu)).toBe(true);
        expect(menu.codeField.editing).toBe(true);
        expect(menu.codeField.caption.textContent).toBe("Join Code for Ana's lobby");
        expect(boxStatusOf(menu)).toEqual(TYPE_CODE);

        typeIn(menu.codeField, ' k7qf');
        await settle();
        expect(sdk.clients[0].joinById).toHaveBeenCalledWith('a', expect.objectContaining({ name: 'Pyro', code: 'K7QF' }));
        expect(current(game)).toBe(nameOf(game, game.menu.lobby));
        expect(entryShown(menu)).toBe(false);
    });

    it('something that cannot be a code is not sent; the box stays for another go', async () => {
        const menu = await openBrowser({ lobbies: [listing('a', {}, { code: true })] });
        menu.handleKeyDown(key('Enter'));
        typeIn(menu.codeField, 'K0');
        await settle();
        expect(sdk.clients[0].joinById).not.toHaveBeenCalled();
        expect(boxStatusOf(menu)).toEqual({ text: 'A join code is 4 letters and digits.', tone: 'failed' });
        expect(menu.codeField.editing).toBe(true);
    });

    it('a wrong code says so, and the box stays to type it again', async () => {
        const menu = await openBrowser({ lobbies: [listing('a', {}, { code: true })] });
        sdk.clients[0].joinById = jest.fn(async () => { throw Object.assign(new Error('x'), { code: ERROR_WRONG_CODE }); });
        menu.handleKeyDown(key('Enter'));
        typeIn(menu.codeField, 'ZZZZ');
        await settle();
        expect(sdk.clients[0].joinById).toHaveBeenCalledTimes(1);
        expect(boxStatusOf(menu)).toEqual({ text: 'That is not the code for this lobby.', tone: 'failed' });
        expect(entryShown(menu)).toBe(true);
        expect(menu.codeField.editing).toBe(true);
    });

    it('Escape closes the box and joins nothing', async () => {
        const menu = await openBrowser({ lobbies: [listing('a', {}, { code: true })] });
        menu.handleKeyDown(key('Enter'));
        typeIn(menu.codeField, 'K7', 'Escape');
        await settle();
        expect(entryShown(menu)).toBe(false);
        expect(sdk.clients[0].joinById).not.toHaveBeenCalled();
        expect(current(game)).toBe(nameOf(game, game.menu.lobbyBrowser));
        expect(statusOf(menu).text).toBe('');
    });

    it('the box is over the menu, not in it: the menu under it stays as it was, its own line too', async () => {
        const menu = await openBrowser({ lobbies: [listing('a', {}, { code: true })] });
        const card = render(menu).querySelector('.menu-card');
        const before = card.innerHTML;
        menu.handleKeyDown(key('Enter'));
        await settle();
        expect(entryShown(menu)).toBe(true);
        expect(menu.dom.codeEntry.parentElement).toBe(menu.panel);
        expect(card.contains(menu.dom.codeEntry)).toBe(false);
        expect(statusOf(menu).text).toBe('');
        expect(card.innerHTML).toBe(before);

        let answer;
        sdk.clients[0].joinById = jest.fn(() => new Promise((_, reject) => { answer = reject; }));
        typeIn(menu.codeField, 'ZZZZ');
        expect(boxStatusOf(menu)).toEqual({ text: "Joining Dan's lobby...", tone: 'connecting' });
        expect(statusOf(menu).text).toBe('');
        answer(Object.assign(new Error('x'), { code: ERROR_WRONG_CODE }));
        await settle();
        expect(boxStatusOf(menu).text).toBe('That is not the code for this lobby.');
        expect(statusOf(menu).text).toBe('');
    });

    it('with the box open, nothing behind it moves; Enter goes back to typing, the text kept', async () => {
        const menu = await openBrowser({ lobbies: [listing('a', {}, { code: true }), listing('b')] });
        menu.handleKeyDown(key('Enter'));
        menu.codeField.input.value = 'K7';
        menu.codeField.input.blur();
        expect(menu.codeField.editing).toBe(false);
        menu.handleKeyDown(key('ArrowDown'));
        menu.handleMouseWheel({ deltaY: 100 });
        render(menu);
        expect(menu.focusKey).toBe('a');
        expect(entryShown(menu)).toBe(true);

        menu.handleKeyDown(key('Enter'));
        expect(menu.codeField.editing).toBe(true);
        expect(menu.codeField.input.value).toBe('K7');
        expect(sdk.clients[0].joinById).not.toHaveBeenCalled();
        expect(boxStatusOf(menu)).toEqual(TYPE_CODE);
    });

    it('Escape out of the field closes the box, and stays in Join a Lobby', async () => {
        const menu = await openBrowser({ lobbies: [listing('a', {}, { code: true })] });
        menu.handleKeyDown(key('Enter'));
        menu.codeField.input.blur();
        menu.handleEscape();
        expect(entryShown(menu)).toBe(false);
        expect(current(game)).toBe('lobbyBrowser');
        expect(sdk.clients[0].joinById).not.toHaveBeenCalled();
        menu.handleEscape();
        expect(current(game)).toBe('multiplayer');
    });

    it('a click outside the box closes it; one in it does not', async () => {
        const menu = await openBrowser({ lobbies: [listing('a', {}, { code: true })] });
        menu.handleKeyDown(key('Enter'));
        render(menu);
        menu.handleMouseClick(click(menu.dom.codeEntry.querySelector('.mp-code-entry__box')));
        menu.handleMouseClick(click(menu.codeField.input));
        expect(entryShown(menu)).toBe(true);
        const outside = click(menu.dom.codeEntry);
        menu.handleMouseClick(outside);
        expect(outside.stopImmediatePropagation).toHaveBeenCalled();
        expect(entryShown(menu)).toBe(false);
        expect(current(game)).toBe('lobbyBrowser');
        expect(sdk.clients[0].joinById).not.toHaveBeenCalled();
    });

    it('Escape while the join is on its way: the box closes, and a join that gets in is left', async () => {
        const menu = await openBrowser({ lobbies: [listing('a', {}, { code: true })] });
        let answer;
        sdk.clients[0].joinById.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
        menu.handleKeyDown(key('Enter'));
        typeIn(menu.codeField, 'K7QF');
        expect(menu.pending).toBe(true);
        menu.handleEscape();
        expect(entryShown(menu)).toBe(false);
        answer(sdk.next);
        await settle();
        expect(current(game)).toBe('lobbyBrowser');
        expect(game.net.inLobby).toBe(false);
        expect(sdk.next.leave).toHaveBeenCalled();
        render(menu);
        expect(menu.pending).toBe(false);
    });

    it('the box closes if the lobby closes meanwhile, saying so', async () => {
        const menu = await openBrowser({ lobbies: [listing('a', {}, { code: true })] });
        menu.handleKeyDown(key('Enter'));
        sdk.watch.serverSends('-', 'a');
        expect(entryShown(menu)).toBe(false);
        expect(statusOf(menu)).toEqual({ text: 'That lobby is no longer open.', tone: 'failed' });
    });

    describe('while the join holds a seat in the lobby', () => {
        let now;
        beforeEach(() => {
            now = 1000;
            jest.spyOn(performance, 'now').mockImplementation(() => now);
        });
        afterEach(() => jest.restoreAllMocks());

        async function wrongCodeWhileFull() {
            const menu = await openBrowser({ lobbies: [listing('a', {}, { code: true }), listing('b')] });
            let answer;
            sdk.clients[0].joinById = jest.fn(() => new Promise((_, reject) => { answer = reject; }));
            menu.handleKeyDown(key('Enter'));
            typeIn(menu.codeField, 'ZZZZ');
            sdk.watch.serverSends('+', ['a', listing('a', { clients: 2 }, { code: true })]);
            render(menu);
            expect(entryShown(menu)).toBe(true);
            answer(Object.assign(new Error('x'), { code: ERROR_WRONG_CODE }));
            await settle();
            render(menu);
            return menu;
        }

        it('a wrong code answered then: the box stays to type it again, and the lobby keeps the focus when it is back', async () => {
            const menu = await wrongCodeWhileFull();
            expect(entryShown(menu)).toBe(true);
            expect(menu.codeField.editing).toBe(true);
            expect(boxStatusOf(menu)).toEqual({ text: 'That is not the code for this lobby.', tone: 'failed' });
            now += 1500;
            sdk.watch.serverSends('+', ['a', listing('a', {}, { code: true })]);
            render(menu);
            expect(entryShown(menu)).toBe(true);
            expect(menu.focusKey).toBe('a');
            expect(boxStatusOf(menu).text).toBe('That is not the code for this lobby.');
        });

        it('a lobby still out of the list a while after the answer has gone: the box closes, saying so', async () => {
            const menu = await wrongCodeWhileFull();
            now += 2500;
            render(menu);
            expect(entryShown(menu)).toBe(false);
            expect(statusOf(menu)).toEqual({ text: 'That lobby is no longer open.', tone: 'failed' });
        });
    });
});

describe('the lobby, as the guest', () => {
    it('shows the host first', async () => {
        const menu = await guestLobby();
        render(menu);
        expect(slotTexts(menu)).toEqual(['DanHostReady', 'PyroYouNot ready']);
        expect(menu.rows()).toEqual(['ready', 'settings', 'leave']);
    });

    it('Ready says so to the server, and becomes Not Ready', async () => {
        const menu = await guestLobby();
        render(menu);
        expect(menu.dom.primary.textContent.trim()).toBe('Ready');
        expect(statusOf(menu).text).toBe('Choose Ready when you are.');

        menu.handleKeyDown(key('Enter'));
        expect(sdk.next.sent).toContainEqual(['ready', true]);

        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Pyro', ready: true } }));
        render(menu);
        expect(menu.dom.primary.textContent.trim()).toBe('Not Ready');
        expect(statusOf(menu).text).toBe('Waiting for Dan to start the game.');

        menu.handleKeyDown(key('Enter'));
        expect(sdk.next.sent.at(-1)).toEqual(['ready', false]);
    });

    it('when the host leaves, goes back to the list and says why', async () => {
        const menu = await guestLobby();
        sdk.next.serverLeave(CLOSE_HOST_LEFT);
        menu.update(16);

        expect(current(game)).toBe(nameOf(game, game.menu.lobbyBrowser));
        expect(statusOf(game.menu.lobbyBrowser)).toEqual({ text: 'The host closed the lobby.', tone: 'failed' });
    });

    it("when the host's connection drops, goes back and says so", async () => {
        const menu = await guestLobby();
        sdk.next.serverLeave(4202);
        menu.update(16);

        expect(current(game)).toBe(nameOf(game, game.menu.lobbyBrowser));
        expect(statusOf(game.menu.lobbyBrowser)).toEqual({ text: 'Lost the connection to the host.', tone: 'failed' });
    });

    it("taken out by the host's game, which heard nothing from this one (DROPPED): goes back and says the connection was lost", async () => {
        const menu = await guestLobby();
        sdk.next.serverLeave(4204);
        menu.update(16);

        expect(current(game)).toBe(nameOf(game, game.menu.lobbyBrowser));
        expect(statusOf(game.menu.lobbyBrowser)).toEqual({ text: 'Lost the connection to the host.', tone: 'failed' });
    });

    it('when the connection drops, goes back and says so', async () => {
        const menu = await guestLobby();
        sdk.next.serverLeave(1006);
        menu.update(16);

        expect(current(game)).toBe(nameOf(game, game.menu.lobbyBrowser));
        expect(statusOf(game.menu.lobbyBrowser).text).toBe('Lost the connection to the lobby.');
    });

    it('the notice is gone after the next visit', async () => {
        const menu = await guestLobby();
        sdk.next.serverLeave(CLOSE_HOST_LEFT);
        menu.update(16);

        game.goBackMenu();
        game.openMenu(game.menu.lobbyBrowser, 0);
        expect(statusOf(game.menu.lobbyBrowser).text).toBe('');
    });
});
