jest.mock('../../game/multiplayer/partners.js', () => ({
    createPartner: jest.fn((game, opts) => ({ ...opts, isPartner: true })),
}));

import {
    LocalKeyboardInput,
    P2_KEYS,
    P2_BARK_KEYS,
    keyClashes,
    addLocalPlayer2,
    removeLocalPlayer2,
    installDevConsole,
    isPackagedBuild,
} from '../../game/multiplayer/localPlayer2.js';
import { createPartner } from '../../game/multiplayer/partners.js';
import { actionToken } from '../../game/config/actionTokens.js';

const DEFAULT_BINDINGS = {
    jump: 'w', moveBackward: 'a', sit: 's', moveForward: 'd', rollAttack: 'Enter',
    diveAttack: 's', fireballAttack: 'q', invisibleDefense: 'e', dashAttack: 'Shift',
};

const makeGame = (bindings = DEFAULT_BINDINGS, extra = {}) => ({
    enterDuringBackgroundTransition: true,
    boss: { talkToBoss: false },
    isBossVisible: false,
    input: { keyForAction: (action) => bindings[action] ?? null, bark: jest.fn() },
    ...extra,
});

const T = actionToken;
const press = (target, code, extra = {}) => target.dispatchEvent(new KeyboardEvent('keydown', { code, ...extra }));
const release = (target, code) => target.dispatchEvent(new KeyboardEvent('keyup', { code }));

describe('LocalKeyboardInput (Player 2 on the same keyboard)', () => {
    let target;
    let game;
    let input;

    beforeEach(() => {
        target = new EventTarget();
        game = makeGame();
        input = new LocalKeyboardInput(game, P2_KEYS, target);
    });

    it('holds nothing until a key is pressed', () => {
        expect(input.keys()).toEqual([]);
    });

    it("sends P2's arrows as moves, not as Player 1's keys", () => {
        press(target, 'ArrowRight');
        expect(input.keys()).toEqual([T('moveForward')]);

        press(target, 'ArrowUp');
        expect(input.keys().sort()).toEqual([T('jump'), T('moveForward')]);
    });

    it('the down arrow is both sit and dive, as for Player 1', () => {
        press(target, 'ArrowDown');
        expect(input.keys()).toEqual([T('sit'), T('diveAttack')]);
    });

    it.each([
        ['Numpad0', 'rollAttack'],
        ['ControlRight', 'rollAttack'],
        ['Numpad1', 'fireballAttack'],
        ['Slash', 'fireballAttack'],
        ['Numpad2', 'invisibleDefense'],
        ['Period', 'invisibleDefense'],
        ['Numpad3', 'dashAttack'],
        ['Comma', 'dashAttack'],
    ])('sends %s as %s', (code, action) => {
        press(target, code);
        expect(input.keys()).toEqual([T(action)]);
    });

    it("does not depend on Player 1's bindings", () => {
        const rebound = { ...DEFAULT_BINDINGS, jump: ' ', moveForward: 'ArrowRight' };
        const other = new LocalKeyboardInput(makeGame(rebound), P2_KEYS, target);
        press(target, 'ArrowUp');
        expect(other.keys()).toEqual([T('jump')]);
    });

    it('is not confused when Player 1 is', () => {
        game.player = { isConfused: true, confusedActions: { moveForward: 'moveBackward' } };
        input.player = { isConfused: false, confusedActions: null };

        press(target, 'ArrowRight');

        expect(input.keys()).toEqual([T('moveForward')]);
    });

    it('scrambles its moves (not its attacks) while its own Firedog is confused', () => {
        input.player = {
            isConfused: true,
            confusedActions: { jump: 'sit', moveBackward: 'moveForward', sit: 'jump', moveForward: 'moveBackward' },
        };
        press(target, 'ArrowRight');
        press(target, 'Numpad1');
        expect(input.keys().sort()).toEqual([T('fireballAttack'), T('moveBackward')]);

        input.player.isConfused = false;
        expect(input.keys().sort()).toEqual([T('fireballAttack'), T('moveForward')]);
    });

    it("ignores keys that are not Player 2's", () => {
        press(target, 'KeyW');
        press(target, 'Enter');
        expect(input.keys()).toEqual([]);
    });

    it('lets go on keyup, and of everything when the window loses focus', () => {
        press(target, 'ArrowRight');
        press(target, 'ArrowUp');
        release(target, 'ArrowRight');
        expect(input.keys()).toEqual([T('jump')]);

        target.dispatchEvent(new Event('blur'));
        expect(input.keys()).toEqual([]);
    });

    it('clear() lets go of every key (as a freeze does for Player 1)', () => {
        press(target, 'ArrowRight');
        press(target, 'ArrowUp');
        input.clear();
        expect(input.keys()).toEqual([]);
    });

    it('sends nothing while the game is not taking keys (as for Player 1)', () => {
        press(target, 'ArrowRight');
        game.enterDuringBackgroundTransition = false;
        expect(input.keys()).toEqual([]);
    });

    it('walking up to a boss: any key runs forward until the boss is on screen, then keys do nothing', () => {
        game.boss.talkToBoss = true;
        press(target, 'ArrowUp');
        expect(input.keys()).toEqual([T('moveForward')]);

        game.isBossVisible = true;
        expect(input.keys()).toEqual([]);

        game.boss.talkToBoss = false;
        expect(input.keys()).toEqual([T('jump')]);
    });

    it.each(P2_BARK_KEYS)('%s makes its own Firedog bark, once per press', (code) => {
        const p2 = { id: 'p2' };
        input.player = p2;

        press(target, code);
        press(target, code, { repeat: true });

        expect(game.input.bark).toHaveBeenCalledTimes(1);
        expect(game.input.bark.mock.calls[0][0] === p2).toBe(true);
        expect(input.keys()).toEqual([]);
    });

    it('does not bark before it belongs to a Firedog', () => {
        press(target, 'Numpad5');
        expect(game.input.bark).not.toHaveBeenCalled();
    });

    it('stops listening once detached', () => {
        input.player = { id: 'p2' };
        input.detach();
        press(target, 'ArrowRight');
        press(target, 'Numpad5');
        expect(input.keys()).toEqual([]);
        expect(game.input.bark).not.toHaveBeenCalled();
    });
});

describe('keyClashes', () => {
    it("finds none with Player 1's default bindings", () => {
        expect(keyClashes(makeGame())).toEqual([]);
    });

    it('reports P2 keys that Player 1 has bound too, the bark keys included', () => {
        const game = makeGame({ ...DEFAULT_BINDINGS, jump: 'ArrowUp', fireballAttack: '1', dashAttack: '5' });
        expect(keyClashes(game).sort()).toEqual(['ArrowUp', 'Numpad1', 'Numpad5']);
    });
});

describe('adding and removing the local Player 2', () => {
    const makeCoopGame = () => {
        const p1 = { desiredSpeed: 6, requestScrollSpeed: jest.fn() };
        const game = makeGame(DEFAULT_BINDINGS, { player: p1, players: [p1] });
        return game;
    };

    beforeEach(() => createPartner.mockClear());

    it('adds one partner named P2 with its own keyboard input', () => {
        const game = makeCoopGame();
        const target = new EventTarget();

        const p2 = addLocalPlayer2(game, target);

        expect(game.players).toHaveLength(2);
        expect(game.players[1]).toBe(p2);
        expect(p2.name).toBe('P2');
        expect(p2.input).toBeInstanceOf(LocalKeyboardInput);
        expect(p2.input.target).toBe(target);
    });

    it('does not add a second partner when one is already there', () => {
        const game = makeCoopGame();
        const p2 = addLocalPlayer2(game, new EventTarget());

        expect(addLocalPlayer2(game, new EventTarget())).toBe(p2);
        expect(createPartner).toHaveBeenCalledTimes(1);
        expect(game.players).toHaveLength(2);
    });

    it('removing goes back to singleplayer: input detached, Player 1 sets the speed again', () => {
        const game = makeCoopGame();
        const detach = jest.fn();
        game.players = [game.player, { localInput: { detach } }];

        removeLocalPlayer2(game);

        expect(detach).toHaveBeenCalledTimes(1);
        expect(game.players).toEqual([game.player]);
        expect(game.player.requestScrollSpeed).toHaveBeenCalledWith(6);
    });

    it('installs firedogDev.addPlayer2 / removePlayer2 on the given window', () => {
        const game = makeCoopGame();
        const target = new EventTarget();

        installDevConsole(game, target);
        const added = target.firedogDev.addPlayer2();

        expect(game.players).toHaveLength(2);
        expect(added).toMatch(/Player 2 added/);
        expect(added).toMatch(/bark/);
        expect(added).not.toMatch(/Warning/);

        expect(target.firedogDev.removePlayer2()).toBe('Player 2 removed.');
        expect(game.players).toHaveLength(1);
    });

    it('firedogDev.netLag slows what this game receives in online co-op, and 0 turns it off', () => {
        const game = makeCoopGame();
        game.net = { setLag: jest.fn() };
        const target = new EventTarget();
        installDevConsole(game, target);

        expect(target.firedogDev.netLag(200, 50)).toMatch(/200 to 250 ms/);
        expect(game.net.setLag).toHaveBeenLastCalledWith({ delayMs: 200, jitterMs: 50 });
        expect(target.firedogDev.netLag()).toMatch(/150 to 190 ms/);
        expect(game.net.setLag).toHaveBeenLastCalledWith({ delayMs: 150, jitterMs: 40 });
        expect(target.firedogDev.netLag(0)).toBe('Network lag off.');
        expect(game.net.setLag).toHaveBeenLastCalledWith(null);
        target.firedogDev.netLag('junk');
        expect(game.net.setLag).toHaveBeenLastCalledWith(null);
    });

    it('is not installed in a packaged build (the game runs from app.asar)', () => {
        const game = makeCoopGame();
        const target = new EventTarget();
        target.location = { pathname: '/C:/Program%20Files/Firedog/resources/app.asar/game/index.html' };

        installDevConsole(game, target);

        expect(target.firedogDev).toBeUndefined();
    });

    it.each([
        ['/C:/Program%20Files/Firedog/resources/app.asar/game/index.html', true],
        ['/opt/Firedog/resources/app.asar/game/index.html', true],
        ['/C:/Users/me/Projects/firedog/game/index.html', false],
        ['/C:/Users/me/app.asarx/game/index.html', false],
    ])('isPackagedBuild(%s) is %s', (pathname, expected) => {
        expect(isPackagedBuild({ pathname })).toBe(expected);
    });

    it('warns in the console message when Player 1 uses one of the P2 keys', () => {
        const game = makeCoopGame();
        game.input = { keyForAction: (a) => ({ ...DEFAULT_BINDINGS, jump: 'ArrowUp' })[a] };
        const target = new EventTarget();

        installDevConsole(game, target);

        expect(target.firedogDev.addPlayer2()).toMatch(/Warning: Player 1 also uses ArrowUp/);
    });
});
