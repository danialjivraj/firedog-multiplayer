import { Player } from '../../game/entities/player.js';
import { PlayerState } from '../../game/config/constants.js';
import { LOOP_HOLD_MS, PARTNER_VOLUME, PartnerSounds } from '../../game/multiplayer/partnerSounds.js';
import { RemoteFiredog } from '../../game/multiplayer/remoteFiredog.js';
import { SnapshotBuffer } from '../../game/multiplayer/net/snapshotBuffer.js';
import { X_INDEX, Y_INDEX, encodeFiredog } from '../../game/multiplayer/net/firedogSnapshot.js';
import { InputHandler } from '../../game/interface/input.js';

function fakeAudio(name, volume = 1) {
    const el = {
        name, volume, loop: false, paused: true, currentTime: 3, clones: [],
        play: jest.fn(() => { el.paused = false; return Promise.resolve(); }),
        pause: jest.fn(() => { el.paused = true; }),
        load: jest.fn(),
        cloneNode: jest.fn(() => {
            const copy = fakeAudio(name, el.volume);
            el.clones.push(copy);
            return copy;
        }),
    };
    return el;
}

const NAMES = [
    'rollingSFX', 'rollingUnderwaterSFX', 'divingSFX', 'stunnedSound', 'deathFall', 'gettingHit', 'dash1', 'dash2',
    'invisibleInSFX', 'invisibleOutSFX', 'frozenSound', 'fireballSFX', 'fireballRedPotionActiveSFX',
    'fireballUnderwaterSFX', 'fireballUnderwaterRedPotionSFX', 'barkSound',
];

function soundsGame() {
    const sounds = Object.fromEntries(NAMES.map((name) => [name, fakeAudio(name)]));
    return { audioHandler: { firedogSFX: { sounds, _state: {}, playSound: jest.fn() } } };
}

const copyOf = (game, name) => game.audioHandler.firedogSFX.sounds[name].clones[0];
const playsOf = (game, name) => game.audioHandler.firedogSFX.sounds[name].clones.reduce((n, copy) => n + copy.play.mock.calls.length, 0);
const heard = (game) => NAMES.filter((name) => playsOf(game, name) > 0);

const STATES = Object.keys(PlayerState).map((key) => ({ name: key }));
function shown(over = {}) {
    return {
        states: STATES, currentState: STATES[PlayerState.RUNNING], spawn: 1, lives: 5,
        isDashing: false, dashCharges: 2, isInvisible: false, isFrozen: false, isUnderwater: false,
        ground: true, onGround() { return this.ground; },
        ...over,
    };
}
const inState = (firedog, index) => { firedog.currentState = STATES[index]; };

describe('PartnerSounds: the other Firedog, heard here', () => {
    let game;
    let sounds;
    beforeEach(() => {
        jest.useFakeTimers();
        game = soundsGame();
        sounds = new PartnerSounds(game);
    });
    afterEach(() => jest.useRealTimers());

    describe('playing', () => {
        it("plays from its own copy of the game's sound, from the start, never touching this player's own", () => {
            const original = game.audioHandler.firedogSFX.sounds.dash1;
            sounds.play('dash1');
            const copy = copyOf(game, 'dash1');
            expect(copy).toBeDefined();
            expect(copy.play).toHaveBeenCalledTimes(1);
            expect([copy.currentTime, copy.loop]).toEqual([0, false]);
            expect(original.play).not.toHaveBeenCalled();
            expect(original.pause).not.toHaveBeenCalled();
            expect(original.currentTime).toBe(3);
            expect(game.audioHandler.firedogSFX.playSound).not.toHaveBeenCalled();
        });

        it('makes one copy of each sound, played again from the start each time', () => {
            sounds.play('gettingHit');
            copyOf(game, 'gettingHit').currentTime = 0.4;
            sounds.play('gettingHit');
            expect(game.audioHandler.firedogSFX.sounds.gettingHit.cloneNode).toHaveBeenCalledTimes(1);
            expect(playsOf(game, 'gettingHit')).toBe(2);
            expect(copyOf(game, 'gettingHit').currentTime).toBe(0);
        });

        it("is quieter than this player's own, by what the Audio settings give the sound now (muted with it)", () => {
            const original = game.audioHandler.firedogSFX.sounds.barkSound;
            original.volume = 0.5;
            sounds.play('barkSound');
            expect(copyOf(game, 'barkSound').volume).toBeCloseTo(0.5 * PARTNER_VOLUME);
            original.volume = 1;
            sounds.play('barkSound');
            expect(copyOf(game, 'barkSound').volume).toBeCloseTo(PARTNER_VOLUME);
            original.volume = 0;
            sounds.play('barkSound');
            expect(copyOf(game, 'barkSound').volume).toBe(0);
            expect(PARTNER_VOLUME).toBeGreaterThan(0);
            expect(PARTNER_VOLUME).toBeLessThan(1);
        });

        it('a sound of its own game that is fading out: by the volume it had before the fade', () => {
            const handler = game.audioHandler.firedogSFX;
            handler.sounds.rollingSFX.volume = 0.1;
            handler._state.rollingSFX = { originalVolume: 0.8 };
            sounds.play('rollingSFX');
            expect(copyOf(game, 'rollingSFX').volume).toBeCloseTo(0.8 * PARTNER_VOLUME);
        });

        it('a sound the game has not got (or no sounds at all) is simply not heard', () => {
            expect(() => sounds.play('noSuchSound')).not.toThrow();
            for (const bare of [{}, { audioHandler: {} }, null]) {
                const quiet = new PartnerSounds(bare);
                expect(() => {
                    quiet.play('dash1');
                    quiet.keepLooping('rollingSFX');
                    quiet.hear(shown());
                    quiet.stopAll();
                }).not.toThrow();
            }
        });

        it('a play that fails is mended as the game mends its own (the source reloaded), unless stopped on purpose', async () => {
            const original = game.audioHandler.firedogSFX.sounds.dash2;
            sounds.play('dash2');
            const copy = copyOf(game, 'dash2');
            copy.play.mockImplementation(() => Promise.reject(new Error('broken')));
            sounds.play('dash2');
            await Promise.resolve();
            await Promise.resolve();
            expect(copy.load).toHaveBeenCalledTimes(1);

            sounds.play('dash2');
            sounds.stop('dash2');
            await Promise.resolve();
            await Promise.resolve();
            expect(copy.load).toHaveBeenCalledTimes(1);

            sounds.play('dash2');
            await Promise.resolve();
            await Promise.resolve();
            expect(copy.load).toHaveBeenCalledTimes(2);
            expect(original.load).not.toHaveBeenCalled();
        });

        it('a loop goes on while renewed, and stops by itself once it is not (paused, held, hidden, gone)', () => {
            sounds.keepLooping('rollingSFX');
            const copy = copyOf(game, 'rollingSFX');
            expect([copy.loop, copy.play.mock.calls.length]).toEqual([true, 1]);
            for (let i = 0; i < 10; i++) {
                jest.advanceTimersByTime(LOOP_HOLD_MS - 10);
                sounds.keepLooping('rollingSFX');
            }
            expect(copy.play).toHaveBeenCalledTimes(1);
            expect(copy.pause).not.toHaveBeenCalled();
            expect(sounds.isLooping('rollingSFX')).toBe(true);

            jest.advanceTimersByTime(LOOP_HOLD_MS);
            expect(copy.pause).toHaveBeenCalled();
            expect(copy.currentTime).toBe(0);
            expect(sounds.isLooping('rollingSFX')).toBe(false);
        });

        it('a loop whose copy stopped playing meanwhile (its source reloaded) starts again', () => {
            sounds.keepLooping('rollingSFX');
            const copy = copyOf(game, 'rollingSFX');
            copy.paused = true;
            sounds.keepLooping('rollingSFX');
            expect(copy.play).toHaveBeenCalledTimes(2);
        });

        it('stopAll: every copy quiet, and the next frame shown is a first one again', () => {
            sounds.keepLooping('rollingSFX');
            sounds.play('deathFall');
            const firedog = shown({ lives: 5 });
            sounds.hear(firedog);
            sounds.stopAll();
            expect(copyOf(game, 'rollingSFX').pause).toHaveBeenCalled();
            expect(copyOf(game, 'deathFall').pause).toHaveBeenCalled();
            expect(sounds.isLooping('rollingSFX')).toBe(false);
            firedog.lives = 4;
            sounds.hear(firedog);
            expect(playsOf(game, 'gettingHit')).toBe(0);
            jest.advanceTimersByTime(LOOP_HOLD_MS * 4);
            expect(() => sounds.stopAll()).not.toThrow();
        });
    });

    describe('what the Firedog shown did', () => {
        it('the first frame shown is only noted', () => {
            sounds.hear(shown({ lives: 1, isInvisible: true, isFrozen: true, isDashing: true, dashCharges: 0 }));
            expect(heard(game)).toEqual([]);
        });

        it('a hit (its lives down): gettingHit; lives up: nothing', () => {
            const firedog = shown({ lives: 5 });
            sounds.hear(firedog);
            firedog.lives = 4;
            sounds.hear(firedog);
            sounds.hear(firedog);
            firedog.lives = 6;
            sounds.hear(firedog);
            expect(heard(game)).toEqual(['gettingHit']);
            expect(playsOf(game, 'gettingHit')).toBe(1);
        });

        it('stunned: stunnedSound as it goes into the state (and its hit)', () => {
            const firedog = shown();
            sounds.hear(firedog);
            inState(firedog, PlayerState.STUNNED);
            firedog.lives = 4;
            sounds.hear(firedog);
            sounds.hear(firedog);
            expect(heard(game)).toEqual(['stunnedSound', 'gettingHit']);
            expect(playsOf(game, 'stunnedSound')).toBe(1);
        });

        it('dashes: the first dash1, the second dash2, also when the second comes straight after the first', () => {
            const firedog = shown();
            sounds.hear(firedog);
            Object.assign(firedog, { isDashing: true, dashCharges: 1 });
            sounds.hear(firedog);
            sounds.hear(firedog);
            expect([playsOf(game, 'dash1'), playsOf(game, 'dash2')]).toEqual([1, 0]);
            firedog.dashCharges = 0;
            sounds.hear(firedog);
            expect([playsOf(game, 'dash1'), playsOf(game, 'dash2')]).toEqual([1, 1]);
            const again = new PartnerSounds(game);
            const other = shown({ isDashing: true, dashCharges: 1 });
            again.hear(other);
            Object.assign(other, { isDashing: false });
            again.hear(other);
            Object.assign(other, { isDashing: true, dashCharges: 0 });
            again.hear(other);
            expect(playsOf(game, 'dash2')).toBe(2);
        });

        it('no dash when its charges change without one (the second chance passing, the charges coming back)', () => {
            const firedog = shown({ dashCharges: 1 });
            sounds.hear(firedog);
            firedog.dashCharges = 0;
            sounds.hear(firedog);
            firedog.dashCharges = 2;
            sounds.hear(firedog);
            expect(heard(game)).toEqual([]);
        });

        it('invisible: in, and out again', () => {
            const firedog = shown();
            sounds.hear(firedog);
            firedog.isInvisible = true;
            sounds.hear(firedog);
            sounds.hear(firedog);
            firedog.isInvisible = false;
            sounds.hear(firedog);
            expect([playsOf(game, 'invisibleInSFX'), playsOf(game, 'invisibleOutSFX')]).toEqual([1, 1]);
        });

        it('frozen: frozenSound as it freezes, once', () => {
            const firedog = shown();
            sounds.hear(firedog);
            firedog.isFrozen = true;
            sounds.hear(firedog);
            sounds.hear(firedog);
            firedog.isFrozen = false;
            sounds.hear(firedog);
            expect(heard(game)).toEqual(['frozenSound']);
            expect(playsOf(game, 'frozenSound')).toBe(1);
        });

        it('a dive: divingSFX as it lands, not as it starts nor when it ends in the air', () => {
            const firedog = shown({ ground: false });
            sounds.hear(firedog);
            inState(firedog, PlayerState.DIVING);
            sounds.hear(firedog);
            expect(playsOf(game, 'divingSFX')).toBe(0);
            firedog.ground = true;
            inState(firedog, PlayerState.RUNNING);
            sounds.hear(firedog);
            expect(playsOf(game, 'divingSFX')).toBe(1);

            firedog.ground = false;
            inState(firedog, PlayerState.DIVING);
            sounds.hear(firedog);
            inState(firedog, PlayerState.STUNNED);
            sounds.hear(firedog);
            expect(playsOf(game, 'divingSFX')).toBe(1);
        });

        it('its end: deathFall once it is down, once', () => {
            const firedog = shown({ ground: false });
            sounds.hear(firedog);
            inState(firedog, PlayerState.DYING);
            sounds.hear(firedog);
            expect(playsOf(game, 'deathFall')).toBe(0);
            firedog.ground = true;
            for (let i = 0; i < 5; i++) sounds.hear(firedog);
            expect(playsOf(game, 'deathFall')).toBe(1);
            const late = new PartnerSounds(game);
            late.hear(shown({ currentState: STATES[PlayerState.DYING] }));
            late.hear(shown({ currentState: STATES[PlayerState.DYING] }));
            expect(playsOf(game, 'deathFall')).toBe(1);
        });

        it('its end again, should its game not say it is a new Firedog: heard again', () => {
            const firedog = shown({ spawn: null });
            sounds.hear(firedog);
            inState(firedog, PlayerState.DYING);
            sounds.hear(firedog);
            inState(firedog, PlayerState.RUNNING);
            sounds.hear(firedog);
            inState(firedog, PlayerState.DYING);
            sounds.hear(firedog);
            expect(playsOf(game, 'deathFall')).toBe(2);
        });

        it('rolling (and diving): the roll loop while it lasts, underwater its own, stopped as it ends', () => {
            const firedog = shown();
            sounds.hear(firedog);
            inState(firedog, PlayerState.ROLLING);
            sounds.hear(firedog);
            expect(sounds.isLooping('rollingSFX')).toBe(true);
            inState(firedog, PlayerState.DIVING);
            jest.advanceTimersByTime(LOOP_HOLD_MS - 10);
            sounds.hear(firedog);
            jest.advanceTimersByTime(LOOP_HOLD_MS - 10);
            expect(sounds.isLooping('rollingSFX')).toBe(true);
            expect(copyOf(game, 'rollingSFX').play).toHaveBeenCalledTimes(1);

            firedog.isUnderwater = true;
            inState(firedog, PlayerState.ROLLING);
            sounds.hear(firedog);
            expect([sounds.isLooping('rollingSFX'), sounds.isLooping('rollingUnderwaterSFX')]).toEqual([false, true]);

            inState(firedog, PlayerState.RUNNING);
            sounds.hear(firedog);
            expect([sounds.isLooping('rollingSFX'), sounds.isLooping('rollingUnderwaterSFX')]).toEqual([false, false]);
            expect(copyOf(game, 'rollingUnderwaterSFX').pause).toHaveBeenCalled();
        });

        it('rolling seen in the first frame shown is heard (it is rolling)', () => {
            sounds.hear(shown({ currentState: STATES[PlayerState.ROLLING] }));
            expect(sounds.isLooping('rollingSFX')).toBe(true);
        });

        it("a new Firedog of the other game (a restart) is only noted: no hit, no 'out' of an invisibility it never had", () => {
            const firedog = shown({ spawn: 1, lives: 1, isInvisible: true });
            sounds.hear(firedog);
            Object.assign(firedog, { spawn: 2, lives: 0, isInvisible: false });
            sounds.hear(firedog);
            expect(heard(game)).toEqual([]);
            firedog.lives = -1;
            sounds.hear(firedog);
            expect(heard(game)).toEqual(['gettingHit']);
        });

        it('a fireball: the sound its own game chose (underwater, red potion)', () => {
            sounds.fireball({ isUnderwater: false }, false);
            sounds.fireball({ isUnderwater: false }, true);
            sounds.fireball({ isUnderwater: true }, false);
            sounds.fireball({ isUnderwater: true }, true);
            for (const name of ['fireballSFX', 'fireballRedPotionActiveSFX', 'fireballUnderwaterSFX', 'fireballUnderwaterRedPotionSFX']) {
                expect(playsOf(game, name)).toBe(1);
            }
        });

        it('a bark', () => {
            sounds.bark();
            expect(heard(game)).toEqual(['barkSound']);
        });
    });
});

// jsdom has no canvas: the sprite caches fall back and log it.
beforeAll(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
afterAll(() => console.error.mockRestore());

function remoteGame() {
    const game = {
        ...soundsGame(),
        width: 1920, height: 689, groundMargin: 80, speed: 0, normalSpeed: 6, deltaTime: 16,
        hiddenTime: 0, gameOver: false, debug: false, isBossVisible: false, boss: { current: null },
        particles: [], behindPlayerParticles: [], collisions: [],
        cabin: { isFullyVisible: false },
        menu: { wardrobe: { currentSkinKey: 'defaultSkin', cosmeticVersion: 1, getCurrentCosmeticKey: () => 'none', getCurrentCosmeticsChromaState: () => ({}) } },
        input: { bark: jest.fn() },
    };
    game.player = new Player(game);
    return game;
}

function remoteOf(game) {
    const clock = { now: 0 };
    const buffer = new SnapshotBuffer({ lerpIndices: [X_INDEX, Y_INDEX], now: () => clock.now, frameNow: () => clock.now });
    const remote = new RemoteFiredog(game, { name: 'Ember', seat: 1, buffer });
    const show = (from, events) => {
        const message = { t: clock.now, s: encodeFiredog(from) };
        if (events) message.e = events;
        remote.receive(message);
        clock.now += 200;
        remote.update([], 16);
    };
    return { remote, show };
}

describe("the other player's Firedog, heard as it is shown", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('has its own sounds; nothing is heard until it is shown, and then what it does', () => {
        const game = remoteGame();
        const { remote, show } = remoteOf(game);
        expect(remote.partnerSounds).toBeInstanceOf(PartnerSounds);
        remote.update([], 16);
        expect(heard(game)).toEqual([]);

        const other = new Player(remoteGame());
        other.lives = 5;
        show(other);
        expect(heard(game)).toEqual([]);
        other.lives = 4;
        other.setState(PlayerState.ROLLING, 2);
        show(other);
        expect(heard(game)).toEqual(['rollingSFX', 'gettingHit']);
        expect(remote.partnerSounds.isLooping('rollingSFX')).toBe(true);
        expect(game.audioHandler.firedogSFX.playSound).not.toHaveBeenCalled();
        for (const name of NAMES) expect(game.audioHandler.firedogSFX.sounds[name].play).not.toHaveBeenCalled();
    });

    it('its fireballs are heard as they are shown, by the sound its game chose', () => {
        const game = remoteGame();
        const { show } = remoteOf(game);
        const other = new Player(remoteGame());
        show(other, [['fb', 400, 300, 1, 1, 7]]);
        expect(heard(game)).toEqual(['fireballRedPotionActiveSFX']);
    });

    it('when its game stops sending (held, paused, gone), its roll goes quiet by itself', () => {
        const game = remoteGame();
        const { remote, show } = remoteOf(game);
        const other = new Player(remoteGame());
        other.setState(PlayerState.ROLLING, 2);
        show(other);
        expect(remote.partnerSounds.isLooping('rollingSFX')).toBe(true);
        jest.advanceTimersByTime(LOOP_HOLD_MS);
        expect(remote.partnerSounds.isLooping('rollingSFX')).toBe(false);
        expect(copyOf(game, 'rollingSFX').pause).toHaveBeenCalled();
    });
});

describe('a bark of the other Firedog', () => {
    function inputGame() {
        const game = {
            ...soundsGame(),
            isPlayerInGame: true, gameOver: false, particles: [],
            menu: { pause: { isPaused: false } }, tutorial: { tutorialPause: false },
        };
        game.player = { x: 0, y: 0, width: 100, height: 90, states: [] };
        return game;
    }

    it("is heard through its own sounds, not this player's", () => {
        const game = inputGame();
        const input = new InputHandler(game);
        const partner = { x: 500, y: 100, width: 100, height: 90, facingRight: true, states: [], partnerSounds: new PartnerSounds(game) };
        input.bark(partner);
        expect(heard(game)).toEqual(['barkSound']);
        expect(game.audioHandler.firedogSFX.playSound).not.toHaveBeenCalled();
        expect(game.particles).toHaveLength(1);
    });

    it("this player's own bark (and Player 2's at the same keyboard) is this player's sound, as always", () => {
        const game = inputGame();
        const input = new InputHandler(game);
        input.bark(game.player);
        input.bark({ x: 500, y: 100, width: 100, height: 90, states: [] });
        expect(game.audioHandler.firedogSFX.playSound.mock.calls).toEqual([['barkSound'], ['barkSound']]);
        expect(heard(game)).toEqual([]);
    });
});
