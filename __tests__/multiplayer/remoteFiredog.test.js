import { Player } from '../../game/entities/player.js';
import { PlayerState } from '../../game/config/constants.js';
import { RemoteFiredog } from '../../game/multiplayer/remoteFiredog.js';
import { SnapshotBuffer } from '../../game/multiplayer/net/snapshotBuffer.js';
import { X_INDEX, Y_INDEX, encodeFiredog } from '../../game/multiplayer/net/firedogSnapshot.js';
import { lookOf } from '../../game/multiplayer/net/look.js';
import { Fireball } from '../../game/animations/particles.js';

// jsdom has no canvas: the sprite caches fall back and log it.
beforeAll(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
afterAll(() => console.error.mockRestore());

beforeAll(() => {
    const ids = [
        'defaultSkin', 'shinySkin', 'tigerSkin', 'foxSkin', 'flowerOutfit', 'bowtieOutfit', 'frozenIce',
        'fireball', 'redPotionFireball', 'dust_black', 'bubble', 'ice_crystal', 'fire', 'bluefire',
    ];
    document.body.innerHTML = ids.map((id) => `<img id="${id}">`).join('');
});

const wardrobe = (skin = 'foxSkin', cosmetics = {}, chroma = {}) => ({
    currentSkinKey: skin,
    currentSkin: document.getElementById(skin),
    cosmeticVersion: 1,
    getCurrentCosmeticKey: (slot) => cosmetics[slot] ?? 'none',
    getCurrentCosmeticsChromaState: () => chroma,
});

function makeGame() {
    const game = {
        width: 1920, height: 689, groundMargin: 80, speed: 0, normalSpeed: 6, deltaTime: 16,
        hiddenTime: 0, gameOver: false, debug: false, isBossVisible: false, boss: { current: null },
        particles: [], behindPlayerParticles: [], collisions: [],
        cabin: { isFullyVisible: false },
        menu: { wardrobe: wardrobe() },
        input: { bark: jest.fn() },
    };
    game.player = new Player(game);
    return game;
}

function makeRemote(game, options = {}) {
    const clock = { now: 0 };
    const buffer = new SnapshotBuffer({ lerpIndices: [X_INDEX, Y_INDEX], now: () => clock.now, frameNow: () => clock.now });
    const remote = new RemoteFiredog(game, { name: 'Ember', seat: 1, buffer, ...options });
    const send = (from, events) => {
        const message = { t: clock.now, s: encodeFiredog(from) };
        if (events) message.e = events;
        remote.receive(message);
    };
    return { remote, clock, send };
}

function recorder() {
    const calls = [];
    const describe = (value) => {
        if (value && typeof value === 'object') return value.id ? `#${value.id}` : value.tagName ?? 'object';
        return typeof value === 'number' ? Math.round(value * 1000) / 1000 : value;
    };
    const target = {};
    return {
        calls,
        ctx: new Proxy(target, {
            get(_, name) {
                if (name in target) return target[name];
                if (name === 'canvas') return null;
                return (...args) => { calls.push([name, ...args.map(describe)]); };
            },
            set(_, name, value) {
                calls.push([`${String(name)}=`, describe(value)]);
                target[name] = value;
                return true;
            },
        }),
    };
}

function sender(game, setup) {
    const p = new Player(game);
    p.currentState = p.states[PlayerState.RUNNING];
    p.x = 300; p.y = 450; p.frameX = 3; p.frameY = 3;
    setup?.(p);
    return p;
}

describe('RemoteFiredog: playing back the other Firedog', () => {
    it('shows nothing until the other game has said where its Firedog is', () => {
        const game = makeGame();
        const { remote } = makeRemote(game);
        const { ctx, calls } = recorder();

        remote.update([], 16);
        remote.draw(ctx);
        expect(calls).toEqual([]);
    });

    it('follows the snapshots, sliding between them a moment behind', () => {
        const game = makeGame();
        const { remote, clock, send } = makeRemote(game);
        const other = sender(game);

        other.x = 100; clock.now = 0; send(other);
        other.x = 200; clock.now = 50; send(other);
        clock.now = 125;
        remote.update([], 16);
        expect(remote.x).toBeCloseTo(150);
        expect(remote.states.indexOf(remote.currentState)).toBe(PlayerState.RUNNING);
        expect(remote.hasSnapshot).toBe(true);
    });

    it("plays back on the frame's own time (the document timeline) by default", () => {
        const game = makeGame();
        const remote = new RemoteFiredog(game, { name: 'Ember' });
        const other = sender(game);
        const timeline = { currentTime: 0 };
        Object.defineProperty(document, 'timeline', { value: timeline, configurable: true });
        const now = jest.spyOn(performance, 'now');
        try {
            now.mockReturnValue(0);
            other.x = 100; remote.receive({ t: 0, s: encodeFiredog(other) });
            now.mockReturnValue(50);
            other.x = 200; remote.receive({ t: 50, s: encodeFiredog(other) });
            now.mockReturnValue(140);
            timeline.currentTime = 125;
            remote.update([], 16);
        } finally {
            delete document.timeline;
            now.mockRestore();
        }
        expect(remote.x).toBeCloseTo(150);
    });

    it('runs none of its own logic: no input, gravity or movement between snapshots', () => {
        const game = makeGame();
        const { remote, clock, send } = makeRemote(game);
        const other = sender(game, (p) => { p.y = 100; p.vy = 20; p.currentState = p.states[PlayerState.FALLING]; });
        send(other);

        for (let i = 0; i < 60; i++) {
            clock.now += 16;
            remote.update(['d', ' ', 'Enter'], 16);
        }
        expect([remote.x, remote.y]).toEqual([300, 100]);
        expect(remote.states.indexOf(remote.currentState)).toBe(PlayerState.FALLING);
    });

    it('is marked as played elsewhere, with its name and seat', () => {
        const { remote } = makeRemote(makeGame());
        expect(remote.isRemote).toBe(true);
        expect(remote.displayName).toBe('Ember');
        expect(remote.seat).toBe(1);
    });
});

describe("RemoteFiredog: what this game wrote on it does not show", () => {
    it('settles back to what the other game said (a boss top-up of every Firedog, say)', () => {
        const game = makeGame();
        const { remote, clock, send } = makeRemote(game);
        const other = sender(game, (p) => { p.lives = 2; p.energy = 40; });
        send(other);
        clock.now = 200;
        remote.update([], 16);
        expect([remote.lives, remote.energy]).toEqual([2, 40]);

        remote.lives = 5;
        remote.energy = 100;
        remote.settle();
        expect([remote.lives, remote.energy]).toEqual([2, 40]);
    });

    it('before any snapshot there is nothing to settle to', () => {
        const remote = new RemoteFiredog(makeGame());
        remote.lives = 4;
        expect(() => remote.settle()).not.toThrow();
        expect(remote.lives).toBe(4);
    });

    it('knows which Firedog of the other game it shows (spawn): a new number for a new one', () => {
        const game = makeGame();
        const { remote, clock } = makeRemote(game);
        const other = sender(game);
        remote.receive({ t: 0, s: encodeFiredog(other), i: 1 });
        clock.now = 200;
        remote.update([], 16);
        expect(remote.spawn).toBe(1);
        remote.receive({ t: 200, s: encodeFiredog(other), i: 2 });
        clock.now = 400;
        remote.update([], 16);
        expect(remote.spawn).toBe(2);
    });
});

describe('RemoteFiredog: its looks', () => {
    it('wears its own player\'s skin and cosmetics, not this machine\'s', () => {
        const game = makeGame();
        const look = lookOf(wardrobe('tigerSkin', { head: 'flowerOutfit', neck: 'bowtieOutfit' }, { head: { flowerOutfit: 'lightblue' } }));
        const { remote } = makeRemote(game, { look });

        expect(remote.getCurrentSkinKey()).toBe('tigerSkin');
        expect(remote.getCurrentSkinImage().id).toBe('tigerSkin');
        expect(remote.getCurrentCosmeticImagesInOrder().map((l) => [l.img.id, l.hueDeg])).toEqual([
            ['bowtieOutfit', 0],
            ['flowerOutfit', 220],
        ]);
        expect(game.player.getCurrentSkinKey()).toBe('foxSkin');
    });

    it('is the plain Firedog when the look is missing', () => {
        const { remote } = makeRemote(makeGame());
        expect(remote.getCurrentSkinImage().id).toBe('defaultSkin');
        expect(remote.getCurrentCosmeticImagesInOrder()).toEqual([]);
    });

    it.each([
        ['running', () => {}],
        ['invisible', (p) => { p.isInvisible = true; }],
        ['frozen', (p) => { p.isFrozen = true; p.frozenOpacity = 0.3; }],
        ['slowed', (p) => { p.isSlowed = true; }],
        ['poisoned', (p) => { p.isPoisonedActive = true; }],
        ['slowed and poisoned', (p) => { p.isSlowed = true; p.isPoisonedActive = true; }],
        ['blinking after a hit', (p) => { p.isInvincible = true; }],
        ['sitting, facing left', (p) => { p.currentState = p.states[PlayerState.SITTING]; p.frameX = 2; p.frameY = 5; p.facingRight = false; }],
    ])('draws exactly as its own game does: %s', (_, setup) => {
        const cosmetics = { head: 'flowerOutfit', neck: 'bowtieOutfit' };
        const chroma = { head: { flowerOutfit: 'lightblue' } };

        const home = makeGame();
        home.menu.wardrobe = wardrobe('tigerSkin', cosmetics, chroma);
        home.hiddenTime = 80;
        const original = sender(home, setup);
        const there = recorder();
        original.draw(there.ctx);

        const away = makeGame();
        away.hiddenTime = 80;
        const { remote, send } = makeRemote(away, { look: lookOf(home.menu.wardrobe) });
        send(original);
        remote.update([], 16);
        const here = recorder();
        remote.draw(here.ctx);

        expect(here.calls.length).toBeGreaterThan(0);
        expect(here.calls).toEqual(there.calls);
    });
});

describe('RemoteFiredog: what it does', () => {
    function playing(stateIndex, setup) {
        const game = makeGame();
        const { remote, clock, send } = makeRemote(game);
        const other = sender(game, (p) => { p.currentState = p.states[stateIndex]; setup?.(p); });
        const step = (ms = 16, events) => {
            clock.now += ms;
            game.deltaTime = ms;
            send(other, events);
            remote.update([], ms);
        };
        send(other);
        return { game, remote, other, step, send, clock };
    }

    it('throws the fireballs its player throws, as its own', () => {
        const { game, remote, step } = playing(PlayerState.STANDING);
        step(16, [['fb', 360, 495, 1, 0]]);
        step(200);

        expect(game.behindPlayerParticles).toHaveLength(1);
        const [ball] = game.behindPlayerParticles;
        expect(ball._isFireball).toBe(true);
        expect(ball.owner === remote).toBe(true);
        expect([ball.x, ball.y, ball.initialDirection]).toEqual([360, 495, 'right']);
    });

    it('throws the red potion\'s spread of seven, leftwards', () => {
        const { game, step } = playing(PlayerState.STANDING);
        step(16, [['fb', 360, 495, 0, 1]]);
        step(200);
        expect(game.behindPlayerParticles).toHaveLength(7);
        expect(game.behindPlayerParticles.every((b) => b.initialDirection === 'left')).toBe(true);
    });

    it("takes away the copies of a throw's fireballs that went on its player's screen (a hit), and no others", () => {
        const { game, remote, step } = playing(PlayerState.STANDING);
        step(16, [['fb', 360, 495, 1, 0, 41], ['fb', 360, 300, 0, 1, 42]]);
        step(200);
        expect(game.behindPlayerParticles).toHaveLength(8);
        const theirs = new Player(game);
        game.behindPlayerParticles.push(Object.assign(new Fireball(game, 0, 0, 'fireball', 'right', 0, theirs), { shot: 41, shotIndex: 0 }));

        step(16, [['fbx', 41, 1], ['fbx', 42, (1 << 0) | (1 << 6)]]);
        step(200);
        const gone = game.behindPlayerParticles.filter((ball) => ball.markedForDeletion);
        expect(gone.map((ball) => [ball.shot, ball.shotIndex])).toEqual([[41, 0], [42, 0], [42, 6]]);
        expect(gone.every((ball) => ball.owner === remote)).toBe(true);
    });

    it('numbers the copies of a throw as its player did; an old message with no number still throws', () => {
        const { game, step } = playing(PlayerState.STANDING);
        step(16, [['fb', 360, 495, 0, 1, 9], ['fb', 360, 495, 1, 0]]);
        step(200);
        expect(game.behindPlayerParticles.map((ball) => [ball.shot, ball.shotIndex])).toEqual([
            [9, 0], [9, 1], [9, 2], [9, 3], [9, 4], [9, 5], [9, 6], [null, 0],
        ]);
        step(16, [['fbx', 'x', 1], ['fbx', 9], ['fbx', null, 1]]);
        expect(() => step(200)).not.toThrow();
        expect(game.behindPlayerParticles.some((ball) => ball.markedForDeletion)).toBe(false);
    });

    it("its own buffer keeps a fireball's going however late it comes", () => {
        const remote = new RemoteFiredog(makeGame());
        expect(remote.buffer.keepEvent(['fbx', 1, 1])).toBe(true);
        expect(remote.buffer.keepEvent(['fb', 1, 2, 1, 0, 1])).toBe(false);
        expect(remote.buffer.keepEvent(['bark'])).toBe(false);
    });

    it('barks when its player barks', () => {
        const { game, remote, step } = playing(PlayerState.STANDING);
        step(16, [['bark']]);
        step(200);
        expect(game.input.bark).toHaveBeenCalledTimes(1);
        expect(game.input.bark.mock.calls[0][0] === remote).toBe(true);
    });

    it('ignores events it does not know', () => {
        const { game, step } = playing(PlayerState.STANDING);
        step(16, [['teleport', 1], ['fb', 'here', 'there'], 'bark']);
        expect(() => step(200)).not.toThrow();
        expect(game.behindPlayerParticles).toHaveLength(0);
        expect(game.input.bark).not.toHaveBeenCalled();
    });

    const kinds = (list) => list.map((p) => p.constructor.name);

    it('kicks up dust while running', () => {
        const { game, step } = playing(PlayerState.RUNNING);
        for (let i = 0; i < 20; i++) step();
        expect(kinds(game.particles)).toContain('Dust');
    });

    it('leaves ice crystals instead while slowed', () => {
        const { game, step } = playing(PlayerState.RUNNING, (p) => { p.isSlowed = true; });
        for (let i = 0; i < 20; i++) step();
        expect(kinds(game.particles)).toContain('IceCrystal');
        expect(kinds(game.particles)).not.toContain('Dust');
    });

    it('trails fire while rolling, but not once the cabin is reached', () => {
        const rolling = playing(PlayerState.ROLLING);
        for (let i = 0; i < 20; i++) rolling.step();
        expect(kinds(rolling.game.particles)).toContain('Fire');

        const atCabin = playing(PlayerState.ROLLING);
        atCabin.game.cabin.isFullyVisible = true;
        for (let i = 0; i < 20; i++) atCabin.step();
        expect(kinds(atCabin.game.particles)).not.toContain('Fire');
    });

    it('trails fire while diving, and splashes on landing', () => {
        const { game, other, step } = playing(PlayerState.DIVING, (p) => { p.y = 200; });
        for (let i = 0; i < 20; i++) step();
        expect(kinds(game.particles)).toContain('Fire');

        other.currentState = other.states[PlayerState.RUNNING];
        other.y = game.height - other.height - game.groundMargin;
        for (let i = 0; i < 20; i++) step();
        expect(kinds(game.particles).filter((k) => k === 'Splash')).toHaveLength(30);
    });

    it('blows bubbles while jumping underwater, and none on land', () => {
        const wet = playing(PlayerState.JUMPING, (p) => { p.isUnderwater = true; });
        for (let i = 0; i < 20; i++) wet.step();
        expect(kinds(wet.game.particles)).toContain('Bubble');

        const dry = playing(PlayerState.JUMPING);
        for (let i = 0; i < 20; i++) dry.step();
        expect(kinds(dry.game.particles)).not.toContain('Bubble');
    });

    it('leaves dash ghosts and fire arcs while dashing', () => {
        const { game, step } = playing(PlayerState.DASHING);
        for (let i = 0; i < 20; i++) step();
        expect(kinds(game.behindPlayerParticles)).toContain('DashGhost');
        expect(kinds(game.particles)).toContain('DashFireArc');
    });

    it('leaves nothing behind while sitting', () => {
        const { game, step } = playing(PlayerState.SITTING);
        for (let i = 0; i < 20; i++) step();
        expect(kinds(game.particles).filter((k) => k !== 'SpinningChicks')).toEqual([]);
        expect(game.behindPlayerParticles).toEqual([]);
    });

    it('bubbles with poison like the Firedog it copies', () => {
        const { game, remote, step } = playing(PlayerState.SITTING, (p) => { p.isPoisonedActive = true; });
        for (let i = 0; i < 60; i++) step();
        const bubbles = game.particles.filter((p) => p.constructor.name === 'PoisonBubbles');
        expect(bubbles.length).toBeGreaterThan(0);
        expect(bubbles.every((b) => b.owner === remote)).toBe(true);
    });
});
