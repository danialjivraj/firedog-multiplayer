import { MultiplayerMenu } from '../../../game/menu/multiplayer/multiplayerMenu.js';
import { NetStatus } from '../../../game/multiplayer/net/netSession.js';
import { PROTOCOL_VERSION } from '../../../game/multiplayer/net/protocol.js';
import { listing } from '../../multiplayer/net/fakeColyseus.js';
import { SERVER, SHINY_LOOK, click, closeMenus, current, key, makeGame, nameOf, render, settle, statusOf } from './multiplayerTestGame.js';

const OPTION_ROW = { create: 2, join: 3, back: 4 };

describe('the play menu', () => {
    let game;
    afterEach(() => closeMenus(game));

    it('offers Singleplayer, Multiplayer and Go Back', () => {
        ({ game } = makeGame());
        expect(game.menu.playMode.menuOptions).toEqual(['Singleplayer', 'Multiplayer', 'Go Back']);
    });

    it('Singleplayer opens the map screen with its sound, as Play used to', () => {
        ({ game } = makeGame());
        game.openMenu(game.menu.playMode, 0);
        game.menu.playMode.selectedOption = 0;
        game.menu.playMode.handleMenuSelection();

        expect(current(game)).toBe(nameOf(game, game.menu.forestMap));
        expect(game.audioHandler.menu.playSound).toHaveBeenCalledWith('mapOpening', false, true);
    });

    it('Multiplayer opens the multiplayer menu on Create Lobby', async () => {
        ({ game } = makeGame());
        game.openMenu(game.menu.playMode, 0);
        game.menu.playMode.selectedOption = 1;
        game.menu.playMode.handleMenuSelection();

        expect(current(game)).toBe(nameOf(game, game.menu.multiplayer));
        expect(game.menu.multiplayer.focusedRow).toBe(MultiplayerMenu.START_ROW);
        expect(game.audioHandler.menu.playSound).not.toHaveBeenCalledWith('mapOpening', false, true);
        await settle();
    });

    it('Go Back returns to the main menu', () => {
        ({ game } = makeGame());
        game.openMenu(game.menu.playMode, 0);
        game.menu.playMode.selectedOption = 2;
        game.menu.playMode.handleMenuSelection();
        expect(current(game)).toBe(nameOf(game, game.menu.main));
    });
});

describe('the multiplayer menu', () => {
    let game;
    let sdk;
    let menu;

    async function open() {
        ({ game, sdk } = makeGame());
        menu = game.menu.multiplayer;
        game.openMenu(game.menu.playMode, 0);
        game.openMenu(menu, MultiplayerMenu.START_ROW);
        await settle();
    }

    afterEach(() => closeMenus(game));

    describe('connecting', () => {
        it('connects to the saved server when it opens', async () => {
            await open();
            expect(sdk.Client).toHaveBeenCalledWith(SERVER);
            expect(game.net.status).toBe(NetStatus.ONLINE);
            expect(statusOf(menu)).toEqual({ text: 'Connected. 0 open lobbies.', tone: 'online' });
        });

        it('counts the open lobbies', async () => {
            await open();
            sdk.watch.serverSends('rooms', [listing('a'), listing('b')]);
            expect(statusOf(menu).text).toBe('Connected. 2 open lobbies.');
        });

        it('says so while connecting, and keeps Create and Join from being used', async () => {
            ({ game, sdk } = makeGame());
            let answer;
            sdk.Client = jest.fn(function Client() {
                this.joinOrCreate = jest.fn(() => new Promise((resolve) => { answer = resolve; }));
            });
            menu = game.menu.multiplayer;
            game.openMenu(menu, MultiplayerMenu.START_ROW);
            await settle();

            expect(statusOf(menu)).toEqual({ text: `Connecting to ${SERVER}...`, tone: 'connecting' });
            expect(menu.dom.rows[0].classList.contains('is-disabled')).toBe(true);
            expect(menu.dom.rows[1].classList.contains('is-disabled')).toBe(true);

            menu.handleKeyDown(key('Enter'));
            expect(current(game)).toBe(nameOf(game, menu));

            answer(sdk.watch);
            await settle();
            expect(statusOf(menu).tone).toBe('online');
            expect(menu.dom.rows[0].classList.contains('is-disabled')).toBe(false);
        });

        it('says when the server cannot be reached', async () => {
            ({ game, sdk } = makeGame());
            sdk.Client = jest.fn(function Client() {
                this.joinOrCreate = jest.fn(async () => { throw new TypeError('Failed to fetch'); });
            });
            menu = game.menu.multiplayer;
            game.openMenu(menu, MultiplayerMenu.START_ROW);
            await settle();

            expect(statusOf(menu)).toEqual({ text: `Can't reach the server at ${SERVER}.`, tone: 'failed' });
        });
    });

    describe('creating a lobby', () => {
        it('creates one with the player name and the map, and opens it', async () => {
            await open();
            game.multiplayerName = 'Pyro';
            game.map2Unlocked = true;
            game.currentMap = 'Map2';

            menu.handleKeyDown(key('Enter'));
            await settle();

            expect(sdk.clients[0].create).toHaveBeenCalledWith('firedog', {
                protocol: PROTOCOL_VERSION,
                build: '',
                name: 'Pyro',
                mapId: 'Map2',
                look: SHINY_LOOK,
                nodes: '1100000000',
                rules: { livesIndex: 2, powerUpIndex: 2, powerDownIndex: 2 },
                code: false,
            });
            expect(game.net.inLobby).toBe(true);
            expect(current(game)).toBe(nameOf(game, game.menu.lobby));
        });

        it('creates it with a join code if the host had one last time', async () => {
            await open();
            game.multiplayerCode = true;
            menu.handleKeyDown(key('Enter'));
            await settle();
            expect(sdk.clients[0].create.mock.calls[0][1].code).toBe(true);
        });

        it("starts the lobby's rules from the host's own difficulty", async () => {
            await open();
            game.menu.difficulty = { getState: () => ({ livesIndex: 4, powerUpIndex: 0, powerDownIndex: 1 }) };
            menu.handleKeyDown(key('Enter'));
            await settle();
            expect(sdk.clients[0].create.mock.calls[0][1].rules).toEqual({ livesIndex: 4, powerUpIndex: 0, powerDownIndex: 1 });
        });

        it('says why when the server refuses', async () => {
            await open();
            sdk.clients[0].create.mockRejectedValueOnce(Object.assign(new Error('Something odd'), { code: 526 }));

            menu.handleKeyDown(key('Enter'));
            await settle();

            expect(current(game)).toBe(nameOf(game, menu));
            expect(statusOf(menu)).toEqual({ text: 'Something odd', tone: 'failed' });
        });

        it('tries the server again first if it could not be reached before', async () => {
            ({ game, sdk } = makeGame());
            let up = false;
            const watch = sdk.watch;
            sdk.Client = jest.fn(function Client() {
                this.joinOrCreate = jest.fn(async () => {
                    if (!up) throw new TypeError('Failed to fetch');
                    return watch;
                });
                this.create = jest.fn(async () => sdk.next);
                sdk.clients.push(this);
            });
            menu = game.menu.multiplayer;
            game.openMenu(menu, MultiplayerMenu.START_ROW);
            await settle();
            expect(game.net.status).toBe(NetStatus.FAILED);

            up = true;
            menu.handleKeyDown(key('Enter'));
            await settle();

            expect(game.net.status).toBe(NetStatus.ONLINE);
            expect(current(game)).toBe(nameOf(game, game.menu.lobby));
        });

        it('going back while it is being created leaves the new lobby again', async () => {
            await open();
            let answer;
            sdk.clients[0].create.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));

            menu.handleKeyDown(key('Enter'));
            await settle();
            menu.handleEscape();
            answer(sdk.next);
            await settle();

            expect(current(game)).toBe(nameOf(game, game.menu.playMode));
            expect(game.net.inLobby).toBe(false);
            expect(sdk.next.leave).toHaveBeenCalled();
        });
    });

    describe('going back', () => {
        it('Join a Lobby opens the list of lobbies', async () => {
            await open();
            menu.handleKeyDown(key('ArrowDown'));
            menu.handleKeyDown(key('Enter'));
            await settle();
            expect(current(game)).toBe(nameOf(game, game.menu.lobbyBrowser));
            expect(game.net.isOnline).toBe(true);
        });

        it('Go Back leaves the server and returns to the play menu', async () => {
            await open();
            menu.focusedRow = OPTION_ROW.back;
            menu.handleKeyDown(key('Enter'));
            await settle();

            expect(current(game)).toBe(nameOf(game, game.menu.playMode));
            expect(game.net.status).toBe(NetStatus.OFFLINE);
            expect(sdk.watch.leave).toHaveBeenCalled();
        });

        it('Escape does the same', async () => {
            await open();
            menu.handleEscape();
            await settle();
            expect(current(game)).toBe(nameOf(game, game.menu.playMode));
            expect(game.net.status).toBe(NetStatus.OFFLINE);
        });

        it('going back while still connecting calls the connection off', async () => {
            ({ game, sdk } = makeGame());
            let answer;
            const watch = sdk.watch;
            sdk.Client = jest.fn(function Client() {
                this.joinOrCreate = jest.fn(() => new Promise((resolve) => { answer = resolve; }));
            });
            menu = game.menu.multiplayer;
            game.openMenu(game.menu.playMode, 0);
            game.openMenu(menu, MultiplayerMenu.START_ROW);
            await settle();

            menu.handleEscape();
            answer(watch);
            await settle();

            expect(current(game)).toBe(nameOf(game, game.menu.playMode));
            expect(game.net.status).toBe(NetStatus.OFFLINE);
            expect(watch.leave).toHaveBeenCalled();
        });
    });

    describe('the name and server boxes', () => {
        it('the arrows move through the boxes and the options, going round', async () => {
            await open();
            expect(menu.focusedRow).toBe(OPTION_ROW.create);
            menu.handleKeyDown(key('ArrowUp'));
            expect(menu.focusedRow).toBe(1);
            menu.handleKeyDown(key('ArrowUp'));
            expect(menu.focusedRow).toBe(0);
            menu.handleKeyDown(key('ArrowUp'));
            expect(menu.focusedRow).toBe(OPTION_ROW.back);

            render(menu);
            expect(menu.nameField.row.classList.contains('is-focused')).toBe(false);
            expect(menu.dom.rows[2].classList.contains('is-focused')).toBe(true);
        });

        it('Enter on a box starts typing in it', async () => {
            await open();
            menu.focusedRow = 0;
            menu.handleKeyDown(key('Enter'));
            expect(document.activeElement).toBe(menu.nameField.input);
            menu.nameField.input.blur();
        });

        it('a new name is cleaned and saved', async () => {
            await open();
            menu.nameField.edit();
            menu.nameField.input.value = '  Pyro   Dog ';
            menu.nameField.input.blur();

            expect(game.multiplayerName).toBe('Pyro Dog');
            expect(game.saveGameState).toHaveBeenCalled();
        });

        it('an emptied name goes back to the default', async () => {
            await open();
            game.multiplayerName = 'Pyro';
            render(menu);
            menu.nameField.edit();
            menu.nameField.input.value = '   ';
            menu.nameField.input.blur();

            expect(game.multiplayerName).toBe('');
            render(menu);
            expect(menu.nameField.input.placeholder).toBe('Firedog');
        });

        it('a new server is saved and connected to', async () => {
            await open();
            menu.serverField.edit();
            menu.serverField.input.value = '192.168.1.20:2567';
            menu.serverField.input.blur();
            await settle();

            expect(game.multiplayerServer).toBe('http://192.168.1.20:2567');
            expect(game.saveGameState).toHaveBeenCalled();
            expect(sdk.Client).toHaveBeenLastCalledWith('http://192.168.1.20:2567');
            expect(game.net.serverUrl).toBe('http://192.168.1.20:2567');
        });

        it('something that is not a server address is refused and the old one kept', async () => {
            await open();
            menu.serverField.edit();
            menu.serverField.input.value = 'not a server';
            menu.serverField.input.blur();

            expect(game.multiplayerServer).toBe(SERVER);
            expect(statusOf(menu)).toEqual({ text: '"not a server" isn\'t a server address.', tone: 'failed' });
            expect(menu.serverField.input.value).toBe(SERVER);
        });

        it('a click in a box is left to the box', async () => {
            await open();
            render(menu);
            const event = click(menu.nameField.input);
            menu.handleMouseClick(event);
            expect(event.preventDefault).not.toHaveBeenCalled();
            expect(current(game)).toBe(nameOf(game, menu));
        });

        it('a click on an option does it', async () => {
            await open();
            render(menu);
            menu.handleMouseClick(click(menu.dom.rows[1]));
            await settle();
            expect(current(game)).toBe(nameOf(game, game.menu.lobbyBrowser));
        });
    });

    it('shows a notice left by the lobby it came back from', async () => {
        await open();
        game.openMenu(game.menu.lobby, 0);
        game.multiplayerNotice = { text: 'Lost the connection to the lobby.', tone: 'failed' };
        game.goBackMenu();
        await settle();

        expect(statusOf(menu)).toEqual({ text: 'Lost the connection to the lobby.', tone: 'failed' });
        expect(game.multiplayerNotice).toBeNull();
    });
});
