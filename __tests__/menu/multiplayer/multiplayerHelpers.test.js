import { normalizeServerUrl, playerName, serverUrl } from '../../../game/menu/multiplayer/multiplayerSettings.js';
import { NODE_PARTLY, defaultHostMap, hostMapChoices, ownMapNodes, sharedMapNodes } from '../../../game/menu/multiplayer/mapChoices.js';
import {
    countLobbies,
    createStatusLine,
    createTextField,
    setMultiplayerNotice,
    setOptionText,
    takeMultiplayerNotice,
} from '../../../game/menu/multiplayer/menuWidgets.js';
import { DomMenu } from '../../../game/menu/dom/domMenu.js';
import { DEFAULT_SERVER_URL } from '../../../game/multiplayer/net/protocol.js';
import { makeGame } from './multiplayerTestGame.js';

describe('multiplayer settings', () => {
    it.each([
        ['', DEFAULT_SERVER_URL],
        ['   ', DEFAULT_SERVER_URL],
        ['localhost:2567', 'http://localhost:2567'],
        ['  192.168.1.20:2567  ', 'http://192.168.1.20:2567'],
        ['http://example.com/', 'http://example.com'],
        ['https://firedog.example.com', 'https://firedog.example.com'],
        ['wss://firedog.example.com:443/', 'wss://firedog.example.com'],
        ['HTTP://Example.COM:2567', 'http://example.com:2567'],
    ])('reads the server address %j as %j', (typed, url) => {
        expect(normalizeServerUrl(typed)).toBe(url);
    });

    it.each(['ftp://example.com', 'not a server', 'http://', 'file:///c:/x'])('refuses %j', (typed) => {
        expect(normalizeServerUrl(typed)).toBeNull();
    });

    it('goes by "Firedog" until the player picks a name, and cleans what they pick', () => {
        expect(playerName({ multiplayerName: '' })).toBe('Firedog');
        expect(playerName({})).toBe('Firedog');
        expect(playerName({ multiplayerName: '  Pyro   the  Dog ' })).toBe('Pyro the Dog');
    });

    it('uses the default server until the player saves another', () => {
        expect(serverUrl({})).toBe(DEFAULT_SERVER_URL);
        expect(serverUrl({ multiplayerServer: 'http://x.example' })).toBe('http://x.example');
    });
});

describe('the maps a host can pick', () => {
    it('are the maps unlocked on the map screen, in its order', () => {
        const { game } = makeGame({ unlocked: { map2Unlocked: true, map3Unlocked: true, bonusMap1Unlocked: true } });
        expect(hostMapChoices(game)).toEqual(['Map1', 'Map2', 'Map3', 'BonusMap1']);
    });

    it('leave out Bonus Map 3 until both bosses that seal it are beaten', () => {
        const { game } = makeGame({ unlocked: { bonusMap3Unlocked: true, glacikalDefeated: true } });
        expect(hostMapChoices(game)).not.toContain('BonusMap3');

        game.elyvorgDefeated = true;
        expect(hostMapChoices(game)).toContain('BonusMap3');
    });

    it('start on the last map played if the host can pick it', () => {
        const { game } = makeGame({ unlocked: { map2Unlocked: true } });
        game.currentMap = 'Map2';
        expect(defaultHostMap(game)).toBe('Map2');

        game.currentMap = 'Map5';
        expect(defaultHostMap(game)).toBe('Map1');
    });

    it('fall back to Map 1 without a map screen', () => {
        expect(hostMapChoices({ menu: {} })).toEqual(['Map1']);
        expect(ownMapNodes({ menu: {} })).toBe('1000000000');
    });

    it("are told to the other player's game from this player's own save: on it and open, or sealed", () => {
        const { game } = makeGame({ unlocked: { map2Unlocked: true, bonusMap1Unlocked: true, bonusMap3Unlocked: true } });
        expect(ownMapNodes(game)).toBe('1100000102');

        game.glacikalDefeated = true;
        game.elyvorgDefeated = true;
        expect(ownMapNodes(game)).toBe('1100000101');
    });
});

describe('the map screen two players share', () => {
    it('shows every map either has; open only where both have it open', () => {
        expect(NODE_PARTLY).toBe('3');
        expect(sharedMapNodes('1111111' + '102', '1100000' + '001')).toBe('1133333' + '302');
        expect(sharedMapNodes('1100000000', '1111000000')).toBe('1133000000');
        expect(sharedMapNodes('1111000000', '1100000000')).toBe('1133000000');
    });

    it('seals Bonus Map 3 when it is sealed for either player', () => {
        expect(sharedMapNodes('1111111112', '1111111111')).toBe('1111111112');
        expect(sharedMapNodes('1111111111', '1111111112')).toBe('1111111112');
        expect(sharedMapNodes('1111111111', '1111111111')).toBe('1111111111');
        expect(sharedMapNodes('1111111112', '1111111110')).toBe('1111111113');
    });

    it("keeps this player's own maps while the other's are not known", () => {
        expect(sharedMapNodes('1100000000', 'bad')).toBe('1100000000');
        expect(sharedMapNodes(null, null)).toBe('1000000000');
    });
});

describe('the text box', () => {
    let field;
    let commits;
    let documentKeys;
    const onDocumentKey = (event) => documentKeys.push(event.key);

    beforeEach(() => {
        commits = [];
        documentKeys = [];
        field = createTextField({ label: 'Your Name', maxLength: 16, onCommit: (value) => commits.push(value) });
        document.body.appendChild(field.row);
        document.addEventListener('keydown', onDocumentKey);
    });

    afterEach(() => {
        document.removeEventListener('keydown', onDocumentKey);
        field.row.remove();
    });

    const press = (name) => field.input.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));

    it('shows a value unless the player is typing in it', () => {
        field.show('Dan');
        expect(field.input.value).toBe('Dan');

        field.edit();
        field.input.value = 'Da';
        field.show('Dan');
        expect(field.input.value).toBe('Da');
    });

    it('Enter keeps the text and leaves the box', () => {
        field.edit();
        expect(field.editing).toBe(true);
        field.input.value = 'Pyro';
        press('Enter');

        expect(field.editing).toBe(false);
        expect(commits).toEqual(['Pyro']);
    });

    it('Escape puts back what was there', () => {
        field.show('Dan');
        field.edit();
        field.input.value = 'Pyro';
        press('Escape');

        expect(field.editing).toBe(false);
        expect(field.input.value).toBe('Dan');
        expect(commits).toEqual([]);
    });

    it('Enter keeps the text even when no blur event comes (a window without focus)', () => {
        field.edit();
        field.input.blur = jest.fn();
        field.input.value = 'Pyro';
        press('Enter');

        expect(field.input.blur).toHaveBeenCalled();
        expect(commits).toEqual(['Pyro']);
    });

    it('leaving with a change but no blur event keeps the text too', () => {
        field.edit();
        field.input.value = 'Pyro';
        field.input.dispatchEvent(new Event('change'));
        expect(commits).toEqual(['Pyro']);
    });

    it('the same text is handed over once, and nothing when it did not change', () => {
        field.show('Dan');
        field.edit();
        press('Enter');
        expect(commits).toEqual([]);

        field.edit();
        field.input.value = 'Pyro';
        field.input.dispatchEvent(new Event('change'));
        field.input.blur();
        expect(commits).toEqual(['Pyro']);
    });

    it('Escape puts the text back even when no blur event comes', () => {
        field.show('Dan');
        field.edit();
        field.input.blur = jest.fn();
        field.input.value = 'Pyro';
        press('Escape');
        expect(field.input.value).toBe('Dan');
        expect(commits).toEqual([]);
    });

    it('clicking away keeps the text', () => {
        field.edit();
        field.input.value = 'Pyro';
        field.input.blur();
        expect(commits).toEqual(['Pyro']);
    });

    it('keys typed in it reach no menu or game shortcut', () => {
        field.edit();
        for (const name of ['a', 'd', 'Enter', 'Escape', 'ArrowUp', 'Tab']) {
            field.edit();
            press(name);
        }
        expect(documentKeys).toEqual([]);
    });

    it('limits the length', () => {
        expect(field.input.maxLength).toBe(16);
    });
});

describe('the status line', () => {
    it('shows a message with its tone, and hides when there is none', () => {
        const host = document.createElement('div');
        const status = createStatusLine(host);

        status.show('Connected.', 'online');
        expect(status.line.hidden).toBe(false);
        expect(status.line.classList.contains('mp-status--online')).toBe(true);
        expect(status.line.textContent).toBe('Connected.');

        status.show('', 'info');
        expect(status.line.hidden).toBe(true);
    });
});

describe('small pieces', () => {
    it('setOptionText changes the words and keeps the warning badge', () => {
        const menu = Object.create(DomMenu.prototype);
        menu.bindHover = () => {};
        const option = DomMenu.prototype.buildOption.call(menu, 'Ready');

        setOptionText(option, 'Not Ready');

        expect(option.querySelector('.menu-option__label').firstChild.nodeValue).toBe('Not Ready');
        expect(option.querySelector('.menu-option__badge')).not.toBeNull();
    });

    it('a notice is handed over once', () => {
        const game = {};
        setMultiplayerNotice(game, 'The host closed the lobby.');
        expect(takeMultiplayerNotice(game)).toEqual({ text: 'The host closed the lobby.', tone: 'failed' });
        expect(takeMultiplayerNotice(game)).toBeNull();
    });

    it('counts lobbies', () => {
        expect(countLobbies(0)).toBe('0 open lobbies');
        expect(countLobbies(1)).toBe('1 open lobby');
        expect(countLobbies(3)).toBe('3 open lobbies');
    });
});
