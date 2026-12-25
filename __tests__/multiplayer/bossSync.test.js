import { BOSS_FLAGS, BossMirror, bossFlagsOf, bossStateOf, isBossState } from '../../game/multiplayer/bossSync.js';
import { BossManager } from '../../game/entities/enemies/bosses/bossManager.js';
import { FULL_ENERGY } from '../../game/config/constants.js';
import { BossCutscene } from '../../game/cutscene/ingameCutscenes/bossCutscene.js';

jest.mock('../../game/animations/fading.js', () => ({ fadeInAndOut: jest.fn() }));
import { fadeInAndOut } from '../../game/animations/fading.js';

function makeFiredog() {
  return {
    x: 900, y: 100, vx: 3, vy: -4, height: 91.6,
    energy: 10, lives: 2,
    isInvisible: true, invisibleTimer: 0, invisibleCooldown: 35000, invisibleActiveCooldownTimer: 0,
    isBlackHoleActive: true, blackHoleTimer: 200, blackHoleDuration: 900,
    setToStandingOnce: false,
    setState: jest.fn(),
    clearAllStatusEffects: jest.fn(),
    refreshSpeed: jest.fn(),
  };
}

function makeGame() {
  const game = {
    currentMap: 'Map7',
    maxDistance: 220,
    height: 1080,
    groundMargin: 80,
    canvas: {},
    enterDuringBackgroundTransition: true,
    input: { keys: ['d'] },
    collisions: ['spark'],
    behindPlayerParticles: ['dust'],
    shakeActive: false,
    shakeDuration: 0,
    distortionActive: false,
    distortionEffect: { reset: jest.fn() },
    audioHandler: { mapSoundtrack: { fadeOutAndStop: jest.fn() } },
    menu: { difficulty: { getConfiguredLives: () => 5 } },
    UI: { dismissTip: jest.fn() },
  };
  game.startShake = jest.fn((duration = 0) => {
    if (game.shakeActive && game.shakeDuration === 0) return;
    game.shakeActive = true;
    game.shakeDuration = duration;
  });
  game.stopShake = jest.fn(() => {
    game.shakeActive = false;
    game.shakeDuration = 0;
  });
  game.player = makeFiredog();
  game.partner = makeFiredog();
  game.players = [game.player, game.partner];
  game.bossManager = new BossManager(game);
  return game;
}

const wire = (value) => JSON.parse(JSON.stringify(value));
const flagsOf = (...names) => bossFlagsOf(Object.fromEntries(names.map((name) => [name, true])));

function pair() {
  const hostGame = makeGame();
  const guestGame = makeGame();
  const mirror = new BossMirror(guestGame);
  const boss = { name: 'the boss' };
  const copy = { name: 'its copy' };
  const host = hostGame.bossManager.state;
  host.id = 'elyvorg';
  host.map = 'Map7';
  host.current = boss;
  const ids = new Map([[boss, 7]]);
  return {
    hostGame, guestGame, mirror, host, boss, copy,
    guest: guestGame.bossManager.state,
    show: () => mirror.apply(wire(bossStateOf(hostGame, (o) => ids.get(o))), (id) => (id === 7 ? copy : null)),
    set: (...names) => { for (const name of names) host[name] = true; },
    clear: (...names) => { for (const name of names) host[name] = false; },
  };
}

describe("the host's boss encounter, as sent", () => {
  it('is nothing until a boss has come on the map', () => {
    const game = makeGame();
    expect(bossStateOf(game, () => 1)).toBeNull();
    expect(bossStateOf({}, () => 1)).toBeNull();
  });

  it('tells which boss, where its encounter stands, the boss in the world, the clock, the distance, the tint and the screen', () => {
    const { hostGame, host, boss } = pair();
    host.inFight = true;
    host.progressComplete = true;
    host.dialogueBeforeOnce = false;
    hostGame.bossManager.bossTime = 1234.6;
    hostGame.maxDistance = 225.123456;
    hostGame.bossManager.requestScreenEffect('elyvorg', { rgb: [10, 20, 30], fadeInSpeed: 0.002, colorLerpSpeed: 0.05 });
    hostGame.shakeActive = true;
    const b = bossStateOf(hostGame, (o) => (o === boss ? 7 : undefined));
    expect(b[0]).toBe('elyvorg');
    expect(b[1]).toBe(flagsOf('inFight', 'progressComplete'));
    expect(b.slice(2, 4)).toEqual([7, 1235]);
    expect(Math.abs(b[4] - 225.123456) < 0.01).toBe(true);
    expect(b[5]).toEqual([['elyvorg', 10, 20, 30, 0.002, 0.05]]);
    expect(b.slice(6)).toEqual([1, 0]);
    expect(isBossState(wire(b))).toBe(true);
  });

  it('no boss in the world (gone, or not yet sent): -1', () => {
    const { hostGame, host } = pair();
    expect(bossStateOf(hostGame, () => undefined)[2]).toBe(-1);
    host.current = null;
    expect(bossStateOf(hostGame, () => 7)[2]).toBe(-1);
  });

  it('one bit for each of the flags, all of them', () => {
    expect(BOSS_FLAGS.length).toBe(12);
    const all = Object.fromEntries(BOSS_FLAGS.map((name) => [name, true]));
    expect(bossFlagsOf(all)).toBe((1 << 12) - 1);
    expect(bossFlagsOf({ ...all, preFight: false }) & flagsOf('preFight')).toBe(0);
  });

  it('a state that makes no sense is not one', () => {
    const good = ['elyvorg', 3, 7, 0, 220, [], 0, 0];
    expect(isBossState(good)).toBe(true);
    for (const bad of [null, 'b', [], good.slice(0, 7), ['elyvorg', 1.5, 7, 0, 220, [], 0, 0],
      [1, 3, 7, 0, 220, [], 0, 0], ['elyvorg', 3, 7, 'x', 220, [], 0, 0], ['elyvorg', 3, 7, 0, 220, [['a', 1]], 0, 0],
      ['elyvorg', 3, 7, 0, 220, null, 0, 0]]) {
      expect(isBossState(bad)).toBe(false);
    }
  });
});

describe("the guest's game, mirroring it", () => {
  beforeEach(() => fadeInAndOut.mockClear());

  it("takes the host's flags, its boss's copy, its clock and distance", () => {
    const { mirror, guestGame, guest, hostGame, copy, set, show } = pair();
    set('spawned', 'isVisible', 'talkToBoss');
    hostGame.bossManager.bossTime = 50;
    hostGame.maxDistance = 230;
    show();
    expect(guest.id).toBe('elyvorg');
    expect(guest.map).toBe('Map7');
    expect([guest.spawned, guest.isVisible, guest.talkToBoss, guest.inFight, guest.dialogueBeforeOnce])
      .toEqual([true, true, true, false, true]);
    expect(guest.current === copy).toBe(true);
    expect([guestGame.bossManager.bossTime, guestGame.maxDistance]).toEqual([50, 230]);
    expect(mirror.flags).toBe(flagsOf('spawned', 'isVisible', 'talkToBoss', 'dialogueBeforeOnce'));
  });

  it('no copy of the boss (yet): none', () => {
    const { guest, host, show } = pair();
    host.current = { name: 'a boss not sent' };
    show();
    expect(guest.current).toBeNull();
  });

  it('ignores a state that makes no sense, and a game with no boss manager', () => {
    const { mirror, guest, guestGame } = pair();
    mirror.apply(['elyvorg', 'x'], () => null);
    expect(guest.id).toBeNull();
    delete guestGame.bossManager;
    expect(() => mirror.apply(['elyvorg', 3, 7, 0, 220, [], 0, 0], () => null)).not.toThrow();
  });

  it('as the talk before the fight begins: readies every Firedog here, once', () => {
    const { guestGame, set, show } = pair();
    show();
    set('preFight', 'talkToBoss');
    show();
    show();
    expect(guestGame.player.energy).toBe(FULL_ENERGY);
    expect(guestGame.player.lives).toBe(5);
    expect(guestGame.player.clearAllStatusEffects).toHaveBeenCalledTimes(1);
    expect(guestGame.UI.dismissTip).toHaveBeenCalledTimes(1);
  });

  it('as the talk after the fight begins: its Firedog gets its energy back', () => {
    const { guestGame, set, show } = pair();
    show();
    set('postFight');
    show();
    expect(guestGame.player.energy).toBe(FULL_ENERGY);
  });

  it('as the boss falls: the theme fades, the screen fades through black, keys and shake go', () => {
    const { guestGame, set, clear, show } = pair();
    set('inFight', 'progressComplete');
    show();
    guestGame.startShake(0);
    clear('inFight');
    show();
    expect(guestGame.audioHandler.mapSoundtrack.fadeOutAndStop).toHaveBeenCalledWith('elyvorgBattleTheme');
    expect(fadeInAndOut).toHaveBeenCalledTimes(1);
    expect(guestGame.enterDuringBackgroundTransition).toBe(false);
    fadeInAndOut.mock.calls[0][4]();
    expect(guestGame.enterDuringBackgroundTransition).toBe(true);
    expect(guestGame.input.keys).toEqual([]);
    expect(guestGame.shakeActive).toBe(false);
  });

  it("N'Tharax falling takes the distortion with it", () => {
    const { guestGame, host, set, clear, show } = pair();
    host.id = 'ntharax';
    set('inFight', 'progressComplete');
    show();
    clear('inFight');
    show();
    expect(guestGame.audioHandler.mapSoundtrack.fadeOutAndStop).toHaveBeenCalledWith('ntharaxBattleTheme');
    expect(guestGame.distortionEffect.reset).toHaveBeenCalledTimes(1);
    expect(guestGame.distortionActive).toBe(false);
  });

  it('the fight ending some other way (not won) is not the boss falling', () => {
    const { guestGame, set, clear, show } = pair();
    set('inFight');
    show();
    clear('inFight');
    show();
    expect(fadeInAndOut).not.toHaveBeenCalled();
    expect(guestGame.audioHandler.mapSoundtrack.fadeOutAndStop).not.toHaveBeenCalled();
  });

  it('a moment later: its Firedog sits at the left edge for the talk, as the host\'s do', () => {
    const { guestGame, set, show } = pair();
    show();
    set('dialogueAfterOnce', 'talkToBoss');
    show();
    const player = guestGame.player;
    expect(player.setState).toHaveBeenCalledWith(8, 0);
    expect([player.x, player.y, player.vx, player.vy]).toEqual([1, 1080 - 91.6 - 80, 0, 0]);
    expect([player.isInvisible, player.invisibleTimer, player.invisibleActiveCooldownTimer]).toEqual([false, 35000, 5000]);
    expect([player.isBlackHoleActive, player.blackHoleTimer, player.blackHoleDuration]).toEqual([false, 0, 0]);
    expect(player.setToStandingOnce).toBe(true);
    expect([guestGame.input.keys, guestGame.collisions, guestGame.behindPlayerParticles]).toEqual([[], [], []]);
    expect(guestGame.partner.setState).not.toHaveBeenCalled();
  });

  it('once the boss has run off the screen: its speed back', () => {
    const { guestGame, set, clear, show } = pair();
    set('isVisible', 'runAway');
    show();
    clear('isVisible', 'runAway');
    show();
    expect(guestGame.player.refreshSpeed).toHaveBeenCalledTimes(1);
  });

  it('a boss gone from view without running away is not that', () => {
    const { guestGame, set, clear, show } = pair();
    set('isVisible');
    show();
    clear('isVisible');
    show();
    expect(guestGame.player.refreshSpeed).not.toHaveBeenCalled();
  });

  it("once a barrier of the boss's breaks on the host: its Firedog may hit the boss at once", () => {
    const { guestGame, copy, show } = pair();
    copy.barrierBreaks = 2;
    guestGame.player.bossCollisionTimer = 0;
    show();
    expect(guestGame.player.bossCollisionTimer).toBe(0);

    copy.barrierBreaks = 3;
    show();
    expect(guestGame.player.bossCollisionTimer).toBe(1000);

    guestGame.player.bossCollisionTimer = 0;
    show();
    expect(guestGame.player.bossCollisionTimer).toBe(0);
  });

  it('a boss before any barrier broke counts none', () => {
    const { guestGame, copy, show } = pair();
    guestGame.player.bossCollisionTimer = 0;
    show();
    copy.barrierBreaks = 1;
    show();
    expect(guestGame.player.bossCollisionTimer).toBe(1000);
  });

  it("the tint: the host's layers, each as the host's game asked for it", () => {
    const { hostGame, guestGame, show } = pair();
    const host = hostGame.bossManager;
    const stackOf = (game) => game.bossManager.state.screenEffect.stack.map((layer) => [layer.id, ...layer.rgb]);

    host.requestScreenEffect('elyvorg', { rgb: [0, 50, 0] });
    show();
    host.requestScreenEffect('purpleBeam', { rgb: [80, 0, 80], fadeInSpeed: 0.004 });
    show();
    expect(stackOf(guestGame)).toEqual([['elyvorg', 0, 50, 0], ['purpleBeam', 80, 0, 80]]);
    expect(guestGame.bossManager.state.screenEffect.currentId).toBe('purpleBeam');
    expect(guestGame.bossManager.state.screenEffect.fadeInSpeed).toBe(0.004);

    host.requestScreenEffect('elyvorg', { rgb: [0, 90, 0] });
    host.releaseScreenEffect('purpleBeam');
    show();
    expect(stackOf(guestGame)).toEqual([['elyvorg', 0, 90, 0]]);
    expect(guestGame.bossManager.state.screenEffect.currentId).toBe('elyvorg');

    host.releaseScreenEffect('elyvorg');
    show();
    expect(stackOf(guestGame)).toEqual([]);
    expect(guestGame.bossManager.state.screenEffect.active).toBe(false);
  });

  it('asks for a layer again only when it has changed (its colour blends from where it is)', () => {
    const { hostGame, guestGame, show } = pair();
    hostGame.bossManager.requestScreenEffect('elyvorg', { rgb: [0, 50, 0] });
    show();
    const request = jest.spyOn(guestGame.bossManager, 'requestScreenEffect');
    show();
    show();
    expect(request).not.toHaveBeenCalled();
  });

  it("shakes with the host's screen, and stops the shake it started, never one of this game's own", () => {
    const { hostGame, guestGame, show } = pair();
    hostGame.shakeActive = true;
    show();
    expect(guestGame.shakeActive).toBe(true);
    expect(guestGame.shakeDuration).toBe(0);
    hostGame.shakeActive = false;
    show();
    expect(guestGame.shakeActive).toBe(false);

    guestGame.startShake(300);
    hostGame.shakeActive = true;
    show();
    hostGame.shakeActive = false;
    show();
    expect(guestGame.stopShake).toHaveBeenCalledTimes(1);
    expect(guestGame.shakeActive).toBe(true);

    guestGame.stopShake();
    guestGame.startShake(0);
    show();
    show();
    expect(guestGame.stopShake).toHaveBeenCalledTimes(2);
    expect(guestGame.shakeActive).toBe(true);
  });

  it("is distorted while the host's screen is", () => {
    const { hostGame, guestGame, show } = pair();
    hostGame.distortionActive = true;
    show();
    expect(guestGame.distortionActive).toBe(true);
    hostGame.distortionActive = false;
    show();
    expect(guestGame.distortionActive).toBe(false);
  });

  it('once playing together is over: no encounter shown, no theme, no shake or distortion of its making', () => {
    const { mirror, hostGame, guestGame, guest, set, show } = pair();
    set('inFight', 'progressComplete');
    hostGame.shakeActive = true;
    hostGame.distortionActive = true;
    show();
    mirror.stop();
    expect(guestGame.audioHandler.mapSoundtrack.fadeOutAndStop).toHaveBeenCalledWith('elyvorgBattleTheme');
    expect(guestGame.shakeActive).toBe(false);
    expect(guestGame.distortionActive).toBe(false);
    expect(guestGame.bossManager.state.id).toBeNull();
    expect(guestGame.bossManager.state.inFight).toBe(false);
    expect(guestGame.bossManager.state === guest).toBe(false);
    expect(mirror.flags).toBeNull();
  });

  it('stopping a mirror that never showed an encounter does nothing', () => {
    const { mirror, guestGame } = pair();
    guestGame.distortionActive = true;
    mirror.stop();
    expect(guestGame.distortionActive).toBe(true);
    expect(guestGame.audioHandler.mapSoundtrack.fadeOutAndStop).not.toHaveBeenCalled();
  });
});

describe('stopping the mirror (the map left, the run started over, or the host gone: the run is over)', () => {
  const talkOn = (game) => {
    const scene = Object.create(BossCutscene.prototype);
    scene.removeEventListeners = jest.fn();
    scene.stopAllAudio = jest.fn();
    Object.assign(game, { cutsceneActive: true, currentCutscene: scene, cutscenes: [scene], pauseContext: 'inGameCutscene' });
    return scene;
  };

  it("any encounter starts afresh, beaten or not, and a talk on the screen is the reset's to end", () => {
    const { mirror, guestGame, guest, set, show } = pair();
    set('spawned', 'postFight', 'talkToBoss', 'progressComplete');
    show();
    const scene = talkOn(guestGame);
    mirror.stop();
    expect(guestGame.bossManager.state === guest).toBe(false);
    expect(guestGame.bossManager.state).toMatchObject({ id: null, spawned: false, talkToBoss: false, postFight: false, progressComplete: false });
    expect(scene.removeEventListeners).not.toHaveBeenCalled();
    expect(guestGame.currentCutscene).toBe(scene);
    expect(guestGame.cutsceneActive).toBe(true);
    expect(mirror.flags).toBeNull();
  });

  it('a boss talked to before the fight: afresh too, the talk left as it is', () => {
    const { mirror, guestGame, guest, set, show } = pair();
    set('spawned', 'isVisible', 'talkToBoss', 'preFight');
    show();
    const scene = talkOn(guestGame);
    mirror.stop();
    expect(guestGame.bossManager.state === guest).toBe(false);
    expect(guestGame.bossManager.state).toMatchObject({ id: null, spawned: false, talkToBoss: false, preFight: false });
    expect(scene.removeEventListeners).not.toHaveBeenCalled();
  });

  it('stopping again does nothing more', () => {
    const { mirror, guestGame, set, show } = pair();
    set('inFight', 'progressComplete');
    show();
    mirror.stop();
    const fresh = guestGame.bossManager.state;
    mirror.stop();
    expect(guestGame.bossManager.state).toBe(fresh);
    expect(guestGame.audioHandler.mapSoundtrack.fadeOutAndStop).toHaveBeenCalledTimes(1);
  });
});
