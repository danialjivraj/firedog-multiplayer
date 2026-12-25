jest.mock('../game/animations/fading.js', () => ({
  fadeIn: jest.fn((canvas, duration, cb) => {
    if (typeof cb === 'function') cb();
  }),
  fadeInAndOut: jest.fn((canvas, fadeOut, black, fadeIn, cb, onBlack) => {
    if (typeof onBlack === 'function') onBlack();
    if (typeof cb === 'function') cb();
  }),
}));

jest.mock('../game/interface/animatedToast.js', () => ({
  AnimatedToast: jest.fn().mockImplementation((game, text, opts) => ({
    game,
    text,
    opts,
    markedForDeletion: false,
    update: jest.fn(),
    draw: jest.fn(),
  })),
}));

jest.mock('../game/utils/formatTime.js', () => ({
  formatTimeMs: jest.fn((ms) => `07:30.95`),
}));

jest.mock('../game/cutscene/ingameCutscenes/elyvorgCutscenes.js', () => {
  class BaseMockCutscene {
    constructor(game) { this.game = game; }
    displayDialogue() { }
    draw() { }
    removeEventListeners() { }
    stopAllAudio() { }
  }

  return {
    Map7ElyvorgIngameCutsceneBeforeFight: class Map7ElyvorgIngameCutsceneBeforeFight extends BaseMockCutscene { },
    Map7ElyvorgIngameCutsceneAfterFight: class Map7ElyvorgIngameCutsceneAfterFight extends BaseMockCutscene { },
  };
});

jest.mock('../game/cutscene/storyCutscenes.js', () => {
  const actual = jest.requireActual('../game/cutscene/storyCutscenes.js');
  let real = false;
  class BaseMockCutscene {
    constructor(game) { this.game = game; }
    displayDialogue() { }
    draw() { }
    removeEventListeners() { }
    stopAllAudio() { }
  }
  const mocked = (Mock, name) => class extends Mock {
    constructor(game) {
      if (real) return new actual[name](game);
      super(game);
    }
  };

  return {
    useRealStoryCutscenes: (on) => { real = on; },
    Map1StartCutscene: mocked(class Map1StartCutscene extends BaseMockCutscene { }, 'Map1StartCutscene'),
    Map2StartCutscene: mocked(class Map2StartCutscene extends BaseMockCutscene { }, 'Map2StartCutscene'),
    Map3StartCutscene: mocked(class Map3StartCutscene extends BaseMockCutscene { }, 'Map3StartCutscene'),
    Map4StartCutscene: mocked(class Map4StartCutscene extends BaseMockCutscene { }, 'Map4StartCutscene'),
    Map5StartCutscene: mocked(class Map5StartCutscene extends BaseMockCutscene { }, 'Map5StartCutscene'),
    Map6StartCutscene: mocked(class Map6StartCutscene extends BaseMockCutscene { }, 'Map6StartCutscene'),
    Map7StartCutscene: mocked(class Map7StartCutscene extends BaseMockCutscene { }, 'Map7StartCutscene'),
    BonusMap1StartCutscene: mocked(class BonusMap1StartCutscene extends BaseMockCutscene { }, 'BonusMap1StartCutscene'),
    BonusMap2StartCutscene: mocked(class BonusMap2StartCutscene extends BaseMockCutscene { }, 'BonusMap2StartCutscene'),
    BonusMap3StartCutscene: mocked(class BonusMap3StartCutscene extends BaseMockCutscene { }, 'BonusMap3StartCutscene'),
    Map1EndCutscene: mocked(class Map1EndCutscene extends BaseMockCutscene { }, 'Map1EndCutscene'),
    Map2EndCutscene: mocked(class Map2EndCutscene extends BaseMockCutscene { }, 'Map2EndCutscene'),
    Map3EndCutscene: mocked(class Map3EndCutscene extends BaseMockCutscene { }, 'Map3EndCutscene'),
    Map4EndCutscene: mocked(class Map4EndCutscene extends BaseMockCutscene { }, 'Map4EndCutscene'),
    Map5EndCutscene: mocked(class Map5EndCutscene extends BaseMockCutscene { }, 'Map5EndCutscene'),
    Map6EndCutscene: mocked(class Map6EndCutscene extends BaseMockCutscene { }, 'Map6EndCutscene'),
    Map7EndCutscene: mocked(class Map7EndCutscene extends BaseMockCutscene { }, 'Map7EndCutscene'),
    BonusMap1EndCutscene: mocked(class BonusMap1EndCutscene extends BaseMockCutscene { }, 'BonusMap1EndCutscene'),
    BonusMap2EndCutscene: mocked(class BonusMap2EndCutscene extends BaseMockCutscene { }, 'BonusMap2EndCutscene'),
    BonusMap3EndCutscene: mocked(class BonusMap3EndCutscene extends BaseMockCutscene { }, 'BonusMap3EndCutscene'),
  };
});

import { getDefaultKeyBindings } from '../game/config/keyBindings.js';
import { Map7, Map3, BonusMap1 } from '../game/background/maps.js';
import {
  RedPotion,
  BluePotion,
  Hourglass,
  HealthLive,
  Coin,
  OxygenTank,
  IceDrink,
  IceCube,
  Cauldron,
  BlackHole,
  Confuse,
  DeadSkull,
  CarbonDioxideTank
} from '../game/entities/powerUpAndDown.js';
import { Goblin, ImmobileGroundEnemy, MeatSoldier } from '../game/entities/enemies/enemies.js';
import {
  Map1EndCutscene, Map2EndCutscene, Map3EndCutscene,
  Map4EndCutscene, Map5EndCutscene, Map6EndCutscene, Map7EndCutscene,
  Map3StartCutscene,
} from '../game/cutscene/storyCutscenes.js';
import {
  Map1PenguinIngameCutscene, Map2PenguinIngameCutscene,
  Map3PenguinIngameCutscene, Map4PenguinIngameCutscene,
  Map5PenguinIngameCutscene, Map7PenguinIngameCutscene
} from '../game/cutscene/ingameCutscenes/penguiniCutscenes.js';
import {
  Map7ElyvorgIngameCutsceneBeforeFight,
  Map7ElyvorgIngameCutsceneAfterFight
} from '../game/cutscene/ingameCutscenes/elyvorgCutscenes.js';
import {
  BonusMap1GlacikalIngameCutsceneBeforeFight,
  BonusMap1GlacikalIngameCutsceneAfterFight
} from '../game/cutscene/ingameCutscenes/glacikalCutscenes.js';
import { DistortionEffect } from '../game/animations/distortion.js';
import { SpinningChicks } from '../game/animations/particles.js';
import { AnimatedToast } from '../game/interface/animatedToast.js';
import { formatTimeMs } from '../game/utils/formatTime.js';
import { normalizeDelta, PlayerState, FULL_ENERGY, GameState, BOSS_MAP_MAX_DISTANCE } from '../game/config/constants.js';
import { Player } from '../game/entities/player.js';
import { addLocalPlayer2, removeLocalPlayer2 } from '../game/multiplayer/localPlayer2.js';
import { NetSession, RECONNECTING_GIVE_UP_MS } from '../game/multiplayer/net/netSession.js';
import { buildId } from '../game/multiplayer/net/build.js';
import { HostWorld } from '../game/multiplayer/worldSync.js';
import { CLOSE_DROPPED, DROP_MESSAGE, PEER_MAX_EVENTS, PEER_MESSAGE, PLAYER_LOST_MESSAGE, RECONNECT_SECONDS, REPORT_MAX_LENGTH, REPORT_MESSAGE, WORLD_MAX_LENGTH, WORLD_MESSAGE } from '../game/multiplayer/net/protocol.js';
import { encodeFiredog, SNAPSHOT_FIELDS } from '../game/multiplayer/net/firedogSnapshot.js';
import { COUNTDOWN_AFTER_MS, Hold, RESENDS_PER_SEND, RUNS_PER_MAP, RUN_OVER_MS, SEND_INTERVAL_MS, SILENT_GIVE_UP_MS, STALL_MS } from '../game/multiplayer/coopSession.js';
import { actionToken } from '../game/config/actionTokens.js';
import { FakeRoom, makeSdk, lobbyState } from './multiplayer/net/fakeColyseus.js';
import { AudioHandler } from '../game/audioHandler.js';
import { useRealStoryCutscenes } from '../game/cutscene/storyCutscenes.js';

beforeAll(() => {
  jest.spyOn(console, 'error').mockImplementation(() => { });
});

describe('Game class (game-main.js)', () => {
  let canvas, ctx;
  let Game;

  const VALID_AUDIO_STATE = {
    tabData: {
      MENU: {
        volumeLevels: [50, 50, 50, 50, null],
        muted: [false, false, false, false, null],
      },
      CUTSCENE: {
        volumeLevels: [50, 50, 50, 50, null],
        muted: [false, false, false, false, null],
      },
      INGAME: {
        volumeLevels: [50, 50, 50, 50, 50, 50, null],
        muted: [false, false, false, false, false, false, null],
      },
    },
  };

  beforeAll(async () => {
    ({ Game } = await import('../game/game-main.js'));
  });

  beforeAll(() => {
    document.body.innerHTML = `
      <canvas id="canvas1"></canvas>

      <!-- skins -->
      <img id="defaultSkin"><img id="hatSkin"><img id="choloSkin">
      <img id="tigerSkin"><img id="shinySkin">
      <img id="skinStage">

      <!-- Map1 -->
      <img id="map1Background">
      <img id="map1Trees7">
      <img id="map1Trees1">
      <img id="map1Trees2">
      <img id="map1Trees5">
      <img id="map1Trees3">
      <img id="map1Trees4">
      <img id="map1Rocks">
      <img id="map1Bush">
      <img id="map1Trees6">
      <img id="map1Ground">

      <!-- Map2 -->
      <img id="map2Background">
      <img id="map2Trees">
      <img id="map2Ground">

      <!-- Map3 -->
      <img id="map3Background">
      <img id="map3BackgroundRocks">
      <img id="map3seaPlants3">
      <img id="map3seaPlants1">
      <img id="map3seaPlants2">
      <img id="map3seaPlants4">
      <img id="map3seaPlants6">
      <img id="map3seaPlants5">
      <img id="map3seaPlants7">
      <img id="map3Ground">
      <img id="map3Zabby1">
      <img id="map3Zabby2">
      <img id="map3Zabby3">
      <img id="map3Zabby4">
      <img id="map3Zabby5">

      <!-- Map4 -->
      <img id="map4Background">
      <img id="map4BottomVines">
      <img id="map4Trees3">
      <img id="map4Trees4">
      <img id="map4Trees2">
      <img id="map4Trees1">
      <img id="map4TopVines1">
      <img id="map4Ground">

      <!-- Map5 -->
      <img id="map5Background">
      <img id="map5Trees2">
      <img id="map5Trees4">
      <img id="map5Trees3">
      <img id="map5Trees1">
      <img id="map5Bush2">
      <img id="map5Bush1">
      <img id="map5Flowers2">
      <img id="map5Flowers1">
      <img id="map5Ground">

      <!-- Map6 -->
      <img id="map6Background">
      <img id="map6Trees1"><img id="map6Trees2"><img id="map6Trees3"><img id="map6Trees4">
      <img id="map6BigMushrooms">
      <img id="map6Rocks1"><img id="map6Rocks2">
      <img id="map6DeadBranches1"><img id="map6DeadBranches2">
      <img id="map6SmallMushrooms1"><img id="map6SmallMushrooms2">
      <img id="map6GreenMist">
      <img id="map6Ground">

      <!-- Map7 -->
      <img id="map7Background">
      <img id="map7VolcanoLayer1">
      <img id="map7VolcanoLayer2">
      <img id="map7VolcanoLayer3">
      <img id="map7VolcanoLayer4">
      <img id="map7VolcanoLayer5">
      <img id="map7rocks4">
      <img id="map7rocks3">
      <img id="map7rocks2">
      <img id="map7rocks1">
      <img id="map7cactus">
      <img id="map7spikeStones">
      <img id="map7Ground">
      <img id="map7Zabby1">
      <img id="map7Zabby2">
      <img id="map7Zabby3">
      <img id="map7Zabby4">
      <img id="map7Zabby5">

      <!-- BonusMap1 -->
      <img id="bonusMap1Background">
      <img id="bonusMap1IceRings">
      <img id="bonusMap1BigIceCrystal">
      <img id="bonusMap1IceRocks1">
      <img id="bonusMap1IceRocks2">
      <img id="bonusMap1TopIcicles">
      <img id="bonusMap1IceSpikes">
      <img id="bonusMap1Ground">
      <img id="bonusMap1Zabby1">
      <img id="bonusMap1Zabby2">
      <img id="bonusMap1Zabby3">
      <img id="bonusMap1Zabby4">

      <!-- BonusMap2 -->
      <img id="bonusMap2Background">
      <img id="bonusMap2RockLayer1">
      <img id="bonusMap2RockLayer2">
      <img id="bonusMap2RockLayer3">
      <img id="bonusMap2RockLayer4">
      <img id="bonusMap2RockLayer5">
      <img id="bonusMap2RedMist">
      <img id="bonusMap2CrypticRocks1">
      <img id="bonusMap2CrypticRocks2">
      <img id="bonusMap2DeadTrees">
      <img id="bonusMap2SpikeRocks">
      <img id="bonusMap2Ground">

      <!-- BonusMap3 -->
      <img id="bonusMap3Background">
      <img id="bonusMap3Stars">
      <img id="bonusMap3Planets1">
      <img id="bonusMap3Nebula">
      <img id="bonusMap3PurpleSpiral">
      <img id="bonusMap3Ground">
    `;

    canvas = document.getElementById('canvas1');
    canvas.width = 1920;
    canvas.height = 689;

    ctx = {
      clearRect: jest.fn(),
      fillRect: jest.fn(),

      save: jest.fn(),
      restore: jest.fn(),
      setTransform: jest.fn(),
      translate: jest.fn(),
      rotate: jest.fn(),
      scale: jest.fn(),

      fillStyle: '',
      globalAlpha: 1,

      getContext: () => ctx,
    };

    jest.spyOn(canvas, 'getContext').mockReturnValue(ctx);
  });

  const makeUpdateSafeGame = () => {
    const game = new Game(canvas, canvas.width, canvas.height);
    game.menu.pause.isPaused = false;
    game.tutorial.tutorialPause = false;
    game.background = { update: jest.fn(), totalDistanceTraveled: 0, constructor: { name: 'Map1' } };
    game.currentMap = 'Map1';
    game.cabin = { isFullyVisible: false, x: 999999, width: 0 };
    game.player = { update: jest.fn(), isUnderwater: false, x: 0, width: 0 };
    return game;
  };

  describe('online co-op menus', () => {
    it('registers the play and multiplayer menus, and Play leads to the choice', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      expect(game.menu.playMode).toBeDefined();
      expect(game.menu.multiplayer).toBeDefined();
      expect(game.menu.lobbyBrowser).toBeDefined();
      expect(game.menu.lobby).toBeDefined();

      game.menu.main.selectedOption = 0;
      game.menu.main.handleMenuSelection();
      expect(game.currentMenu === game.menu.playMode).toBe(true);
    });

    it("its connection says which build of the game this is (a lobby takes only the host's)", () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      expect(game.net.build).toBe(buildId());
      expect(game.net.build).not.toBe('');
    });

    it('has a connection that stays offline (no SDK loaded) until Multiplayer is opened', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      expect(game.net.status).toBe('offline');
      expect(game.net.client).toBeNull();
      expect(globalThis.Colyseus).toBeUndefined();
    });

    it('saves the multiplayer name and server with the rest', () => {
      localStorage.clear();
      const game = new Game(canvas, canvas.width, canvas.height);
      game.multiplayerName = 'Pyro';
      game.multiplayerServer = 'http://192.168.1.20:2567';
      game.saveGameState();

      const saved = JSON.parse(localStorage.getItem('gameState'));
      expect(saved.multiplayerName).toBe('Pyro');
      expect(saved.multiplayerServer).toBe('http://192.168.1.20:2567');

      const again = new Game(canvas, canvas.width, canvas.height);
      expect(again.multiplayerName).toBe('Pyro');
      expect(again.multiplayerServer).toBe('http://192.168.1.20:2567');
      localStorage.clear();
    });
  });

  describe('online co-op game', () => {
    const LOOKS = {
      host: '{"skin":"tigerSkin","cosmetics":{},"chroma":{}}',
      guest: '{"skin":"shinySkin","cosmetics":{},"chroma":{}}',
    };
    const bothReady = (extra = {}) => lobbyState({
      host: { name: 'Dan', ready: true, look: LOOKS.host },
      guest: { name: 'Ember', ready: true, look: LOOKS.guest },
    }, extra);

    const netTime = { t: 0 };
    async function inLobby({ asHost = true, mapId = 'Map1', tutorial = false, rules = {} } = {}) {
      localStorage.clear();
      netTime.t = 0;
      const game = new Game(canvas, canvas.width, canvas.height);
      game.isTutorialActive = tutorial;
      game.saveGameState = jest.fn();
      const sdk = makeSdk();
      game.net = new NetSession({ loadSdk: async () => sdk, now: () => netTime.t });
      game.coop.attach(game.net);
      await game.net.connect('http://localhost:2567');
      const room = new FakeRoom('room1', asHost ? 'host' : 'guest');
      sdk.next = room;
      if (asHost) await game.net.createLobby({ name: 'Dan', mapId });
      else await game.net.joinLobby('room1', { name: 'Ember' });
      room.serverState(bothReady({ mapId, ...rules }));
      return { game, room, sdk };
    }

    async function onMapScreen(options = {}) {
      const setup = await inLobby(options);
      setup.room.serverSends('start', {});
      return setup;
    }
    const play = (room, mapId = 'Map1') => room.serverSends('play', { mapId });
    const pastStory = (game) => {
      game.currentCutscene?.removeEventListeners?.();
      game.endCutscene();
      game.isPlayerInGame = true;
    };
    async function started(options = {}) {
      const setup = await onMapScreen(options);
      play(setup.room, options.mapId ?? 'Map1');
      if (setup.game.coop.playing) pastStory(setup.game);
      return setup;
    }

    const peerSent = (room) => room.sent.filter(([type]) => type === PEER_MESSAGE).map(([, message]) => message);

    const runOverText = (text) => `${text}\nThe co-op run is over.`;
    const guestGone = (room) => room.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { phase: 'lobby' }));
    const run = (game, ms, step = 100) => {
      for (let t = 0; t < ms; t += step) {
        game.coop.update(step);
        if (game.gameState === GameState.GAMEPLAY) game.update(step);
      }
    };
    async function startedFromMenus(options = {}) {
      const setup = await inLobby(options);
      const { game } = setup;
      const under = [game.menu.main, game.menu.multiplayer];
      if (options.asHost === false) under.push(game.menu.lobbyBrowser);
      game.nav.setRoot(game.menu.main, 0);
      game.nav.stack = under.map((menu) => ({ menu, state: menu.getNavState() }));
      game.menu.lobby.activateMenu(0);
      setup.room.serverSends('start', {});
      play(setup.room, options.mapId ?? 'Map1');
      if (game.coop.playing) pastStory(game);
      return setup;
    }

    beforeAll(() => {
      for (let n = 1; n <= 5; n++) {
        if (!document.getElementById(`map1Zabby${n}`)) document.body.insertAdjacentHTML('beforeend', `<img id="map1Zabby${n}">`);
      }
    });
    afterEach(() => {
      localStorage.clear();
      AnimatedToast.mockClear();
    });

    it('a singleplayer game has no co-op: one Firedog, its own world, the tutorial as set', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.isTutorialActive = true;
      expect(game.coop.active).toBe(false);
      expect(game.coop.ownsWorld).toBe(true);
      expect(game.isTutorialActive).toBe(true);
      game.coop.update(16);
      expect(game.players).toHaveLength(1);
      expect(game.coop.held).toBe(false);
      expect(game.coop.holdReason).toBeNull();
    });

    it("once the host's pick and the map's story are past, both games play its map", async () => {
      const { game } = await started({ mapId: 'Map7' });

      expect(game.coop.active).toBe(true);
      expect(game.currentMap).toBe('Map7');
      expect(game.isPlayerInGame).toBe(true);
      expect(game.cutsceneActive).toBe(false);
      expect(game.currentMenu).toBeNull();
      expect(game.gameState).toBe('GAMEPLAY');
    });

    it("the host's game: its own Firedog first, on the left, and the guest's after it", async () => {
      const { game } = await started({ asHost: true });
      const [me, partner] = game.players;

      expect(game.players).toHaveLength(2);
      expect(me === game.player && me === game.localPlayer).toBe(true);
      expect([me.displayName, me.seat, me.x, !!me.isRemote]).toEqual(['Dan', 0, 0, false]);
      expect([partner.displayName, partner.seat, partner.isRemote]).toEqual(['Ember', 1, true]);
      expect(partner.x).toBe(me.width + 20);
      expect(partner.getCurrentSkinKey()).toBe('shinySkin');
    });

    it("the guest's game: its own Firedog is game.player, on the guest's spot; the host's is the other", async () => {
      const { game } = await started({ asHost: false });
      const [me, partner] = game.players;

      expect([me.displayName, me.seat, !!me.isRemote]).toEqual(['Ember', 1, false]);
      expect(me.x).toBe(me.width + 20);
      expect([partner.displayName, partner.seat, partner.isRemote, partner.x]).toEqual(['Dan', 0, true, 0]);
      expect(partner.getCurrentSkinKey()).toBe('tigerSkin');
    });

    it("takes the map from the host's pick", async () => {
      const { game, room } = await onMapScreen({ mapId: 'Map3' });
      play(room, 'BonusMap1');
      expect(game.currentMap).toBe('BonusMap1');
    });

    it('if the map cannot be opened, goes back to the main menu and leaves the lobby', async () => {
      const { game } = await started({ mapId: 'Map2' });

      expect(game.coop.active).toBe(false);
      expect(game.isPlayerInGame).toBe(false);
      expect(game.currentMenu === game.menu.main).toBe(true);
      expect(game.players).toHaveLength(1);
      expect(game.net.inLobby).toBe(false);
    });

    it('gives every Firedog the map environment', async () => {
      const { game } = await started({ mapId: 'Map3' });
      expect(game.players.map((p) => p.isUnderwater)).toEqual([true, true]);
    });

    it('shows no Map 1 tutorial, and keeps the Tutorial setting for later', async () => {
      const { game } = await started({ mapId: 'Map1', tutorial: true });

      expect(game.isTutorialActive).toBe(false);
      expect(game.tutorialSetting).toBe(true);

      game.saveGameState = Game.prototype.saveGameState;
      game.saveGameState();
      expect(JSON.parse(localStorage.getItem('gameState')).isTutorialActive).toBe(true);

      game.coop.end();
      expect(game.isTutorialActive).toBe(true);
    });

    it("only the host's game spawns enemies and items; the guest's waits for the host's world", async () => {
      for (const asHost of [true, false]) {
        const { game } = await started({ asHost });
        const addEnemy = jest.spyOn(game, 'addEnemy').mockImplementation(() => { });
        const addPowerUp = jest.spyOn(game, 'addPowerUp').mockImplementation(() => { });
        const addPowerDown = jest.spyOn(game, 'addPowerDown').mockImplementation(() => { });
        game.enemyTimer = game.enemyInterval * 2;
        game.nonEnemyTimer = game.nonEnemyInterval * 2;

        game._updateSpawnTimers(16, false);

        const calls = [addEnemy, addPowerUp, addPowerDown].map((spy) => spy.mock.calls.length);
        expect([asHost, calls]).toEqual([asHost, asHost ? [1, 1, 1] : [0, 0, 0]]);
      }
    });

    it(`sends its own Firedog ${1000 / SEND_INTERVAL_MS} times a second`, async () => {
      const { game, room } = await started();
      game.player.x = 77;

      for (let ms = 0; ms < 1000; ms += 1000 / 60) game.coop.update(1000 / 60);

      const sent = peerSent(room);
      expect(sent.length).toBeGreaterThanOrEqual(19);
      expect(sent.length).toBeLessThanOrEqual(20);
      expect(sent.at(-1).s).toEqual(encodeFiredog(game.player));
      expect(sent.every((m, i) => i === 0 || m.t >= sent[i - 1].t)).toBe(true);
    });

    it('stamps each snapshot with the time of the frame that drew it', async () => {
      const { game, room } = await started();
      let frame = 1000;
      game.coop.now = () => frame;

      game.coop.update(10);
      frame = 1050;
      game.coop.update(SEND_INTERVAL_MS);

      const [message] = peerSent(room);
      expect(message.t).toBe(1000);
    });

    it("in a browser that time is the frame's own (the document timeline)", async () => {
      const { game, room } = await started();
      const timeline = { currentTime: 4000 };
      Object.defineProperty(document, 'timeline', { value: timeline, configurable: true });
      try {
        game.coop.update(10);
        timeline.currentTime = 4016;
        game.coop.update(SEND_INTERVAL_MS);
      } finally {
        delete document.timeline;
      }
      expect(peerSent(room)[0].t).toBe(4000);
    });

    it('sends its fireballs and barks with the next snapshot, once', async () => {
      const { game, room } = await started();
      game.tutorial.tutorialPause = false;
      game.input.bark(game.player);
      game.player.netEvents.push(['fb', 1, 2, 1, 0]);

      game.coop.update(SEND_INTERVAL_MS);
      game.coop.update(SEND_INTERVAL_MS);

      const [first, second] = peerSent(room);
      expect(first.e).toEqual([['bark'], ['fb', 1, 2, 1, 0]]);
      expect(second.e).toBeUndefined();
    });

    it('a fireball this Firedog throws is queued for the other game, with where and which way', async () => {
      const { game } = await started();
      const me = game.player;
      me.currentState = me.states[PlayerState.STANDING];
      me.x = 100; me.y = 400; me.facingRight = false;
      me.fireballTimer = me.fireballCooldown;
      me.isRedPotionActive = true; me.redPotionTimer = 5000;

      me.fireballAbility([actionToken('fireballAttack')], 16);

      expect(game.behindPlayerParticles).toHaveLength(7);
      const shot = game.behindPlayerParticles[0].shot;
      expect(me.netEvents).toEqual([['fb', 100 + 10 + me.width * 0.5, 400 + me.height * 0.5, 0, 1, shot]]);
      expect(game.behindPlayerParticles.map((ball) => [ball.shot, ball.shotIndex])).toEqual([0, 1, 2, 3, 4, 5, 6].map((i) => [shot, i]));

      me.fireballTimer = me.fireballCooldown;
      me.fireballAbility([actionToken('fireballAttack')], 16);
      expect(me.netEvents[1][5]).toBe(shot + 1);
    });

    it(`sends at most ${PEER_MAX_EVENTS} events with one snapshot; the rest go with the next, none lost`, async () => {
      const { game, room } = await started();
      game.tutorial.tutorialPause = false;
      const events = Array.from({ length: PEER_MAX_EVENTS + 4 }, (_, i) => ['fbx', i + 1, 1]);
      game.player.netEvents.push(...events);

      game.coop.update(SEND_INTERVAL_MS);
      game.coop.update(SEND_INTERVAL_MS);
      game.coop.update(SEND_INTERVAL_MS);

      const [first, second, third] = peerSent(room);
      expect(first.e).toEqual(events.slice(0, PEER_MAX_EVENTS));
      expect(second.e).toEqual(events.slice(PEER_MAX_EVENTS));
      expect(third.e).toBeUndefined();
    });

    it("each snapshot says which of this game's Firedogs it is: a new number once a restart makes a new one", async () => {
      const { game, room } = await started();
      game.coop.update(SEND_INTERVAL_MS);
      game.coop.update(SEND_INTERVAL_MS);
      const [a, b] = peerSent(room);
      expect(Number.isInteger(a.i)).toBe(true);
      expect(b.i).toBe(a.i);

      game.reset();
      game.isPlayerInGame = true;
      room.sent.length = 0;
      game.coop.update(SEND_INTERVAL_MS);
      expect(peerSent(room)[0].i).toBe(a.i + 1);
    });

    describe("the other player's lives: their game's, animated only when they change there", () => {
      const quietContext = () => new Proxy({}, {
        get: (target, name) => (name in target ? target[name] : () => ({ width: 10, addColorStop() {} })),
        set: (target, name, value) => { target[name] = value; return true; },
      });
      async function withPartner(lives = 2) {
        const setup = await started({ asHost: true });
        const { game, room } = setup;
        const partner = game.players[1];
        const clock = { now: 0, t: 9000 };
        partner.buffer.now = () => clock.now;
        partner.buffer.frameNow = () => clock.now;
        const theirs = (fields) => {
          const firedog = Object.assign(new Player(game), fields);
          clock.t += 200;
          clock.now += 200;
          room.serverSends(PEER_MESSAGE, { t: clock.t, s: encodeFiredog(firedog), i: fields.spawn ?? 1 });
          clock.now += 200;
          game._updatePartners(16);
        };
        theirs({ lives, spawn: 1 });
        const draw = () => game.UI._partnerHud.draw(quietContext());
        draw();
        const hud = () => game.UI._partnerHud.huds.get(partner);
        const animating = () => hud().lifeGainEndTimes.size > 0 || hud().lifeBlinkIndex >= 0;
        return { ...setup, partner, theirs, draw, hud, animating };
      }

      it("this game's restart does not touch them: no animation in their panel", async () => {
        const { game, partner, draw, animating } = await withPartner(2);
        expect(partner.lives).toBe(2);
        expect(animating()).toBe(false);

        game.reset();
        expect(game.player.lives).toBe(5);
        expect(partner.lives).toBe(2);
        draw();
        expect(animating()).toBe(false);
      });

      it('their restart (a new Firedog, back to full lives) shows at once, without an animation', async () => {
        const { theirs, draw, partner, animating } = await withPartner(2);
        theirs({ lives: 5, spawn: 2 });
        expect(partner.lives).toBe(5);
        draw();
        expect(animating()).toBe(false);
      });

      it('a life they lose or gain in play is animated, as for Player 1', async () => {
        const { theirs, draw, animating, hud } = await withPartner(3);
        theirs({ lives: 2, spawn: 1 });
        draw();
        expect(hud().lifeBlinkIndex).toBe(2);
        expect(animating()).toBe(true);
      });

      it("a boss fight's top-up of every Firedog on this game is not drawn on theirs: it shows what their game says", async () => {
        const { game, partner } = await withPartner(1);
        game.bossManager.preparePlayerForBossFight();
        expect(game.player.lives).toBe(5);
        game._settlePartners();
        expect(partner.lives).toBe(1);
        expect(partner.energy).toBe(new Player(game).energy);
      });

      it('nothing of their panel is drawn before their game has said how their Firedog is (a new map)', async () => {
        const { game } = await started({ asHost: true });
        game.UI._partnerHud.draw(quietContext());
        expect(game.UI._partnerHud.huds.size).toBe(0);
      });
    });

    it("plays back the other player's Firedog from what their game sends", async () => {
      const { game, room } = await started();
      const partner = game.players[1];
      const clock = { now: 0 };
      partner.buffer.now = () => clock.now;
      partner.buffer.frameNow = () => clock.now;

      const theirs = new Player(game);
      theirs.currentState = theirs.states[PlayerState.RUNNING];
      theirs.x = 400; theirs.lives = 2;
      room.serverSends(PEER_MESSAGE, { t: 9000, s: encodeFiredog(theirs) });
      theirs.x = 500;
      clock.now = 50;
      room.serverSends(PEER_MESSAGE, { t: 9050, s: encodeFiredog(theirs) });

      clock.now = 125;
      game._updatePartners(16);

      expect(partner.x).toBeCloseTo(450);
      expect(partner.lives).toBe(2);
      expect(partner.states.indexOf(partner.currentState)).toBe(PlayerState.RUNNING);
    });

    it("the camera follows both, but only moves this machine's Firedog", async () => {
      const { game } = await started();
      const [me, partner] = game.players;
      me.x = 600; me.desiredSpeed = 0;
      partner.x = 900; partner.desiredSpeed = 12; partner.hasSnapshot = true;

      game._updateSharedScroll(16);

      expect(game.speed).toBe(12);
      expect(partner.x).toBe(900);
      expect(me.x).toBeLessThan(600);
    });

    it('with the cabin in full view, the world stands still: a Firedog standing there does not drift back', async () => {
      const { game } = await started();
      const [me, partner] = game.players;
      game.cabin.isFullyVisible = true;
      me.x = 1100; me.desiredSpeed = 0;
      partner.x = 1150; partner.desiredSpeed = 6; partner.hasSnapshot = true;

      game._updateSharedScroll(16);

      expect(me.x).toBe(1100);
    });

    it("Retry starts this machine's Firedog afresh on its spot, and keeps the other one", async () => {
      const { game } = await started({ asHost: false });
      const partner = game.players[1];
      game.player.x = 1234;

      game.reset();
      game.coop.update(16);

      expect(game.players[1] === partner).toBe(true);
      expect([game.player.displayName, game.player.seat, game.player.x]).toEqual(['Ember', 1, game.player.width + 20]);
      expect(Array.isArray(game.player.netEvents)).toBe(true);
    });

    it("when the guest leaves, the run is over for the host too: the guest's Firedog goes, play stands still, and it is told why", async () => {
      const { game, room } = await started({ asHost: true });
      const quiet = jest.spyOn(game.players[1].partnerSounds, 'stopAll');
      guestGone(room);

      expect(game.players).toHaveLength(1);
      expect(quiet).toHaveBeenCalled();
      expect(game.coop.partner).toBeNull();
      expect([game.coop.runOver, game.coop.held]).toEqual([true, true]);
      expect([game.isPlayerInGame, game.gameState]).toEqual([true, GameState.GAMEPLAY]);
      expect(game.coop.notices.map((t) => t.text)).toEqual([runOverText('Ember left the game.')]);
      expect(game.player.netEvents).toBeNull();

      const before = peerSent(room).length;
      const time = game.time;
      run(game, 500);
      expect(peerSent(room).length).toBe(before);
      expect(game.time).toBe(time);
      expect(game.coop.runOver).toBe(true);
    });

    it('when the host leaves, the run is over for the guest too, and nothing goes to the host any more', async () => {
      const { game, room } = await started({ asHost: false });
      const quiet = jest.spyOn(game.players[1].partnerSounds, 'stopAll');
      room.serverLeave(4201);

      expect(game.players).toHaveLength(1);
      expect(quiet).toHaveBeenCalled();
      expect([game.coop.runOver, game.coop.held, game.isPlayerInGame]).toEqual([true, true, true]);
      expect(game.coop.notices.map((t) => t.text)).toEqual([runOverText('Dan left the game.')]);
      room.sent.length = 0;
      run(game, 500);
      expect(room.sent).toEqual([]);
    });

    it('says so when the connection drops', async () => {
      const { game, room } = await started({ asHost: false });
      room.serverLeave(1006);
      expect(game.coop.notices.map((t) => t.text)).toEqual([runOverText('Lost the connection to Dan.')]);
    });

    it("says the same when the host's game took this one out, having heard nothing from it a long while (its window minimized, say)", async () => {
      const { game, room } = await started({ asHost: false });
      room.serverLeave(CLOSE_DROPPED);
      expect(game.coop.notices.map((t) => t.text)).toEqual([runOverText('Lost the connection to Dan.')]);
    });

    it('the screen stops shaking at once (nothing moves meanwhile)', async () => {
      const { game, room } = await started({ asHost: true });
      game.startShake(0);
      expect(game.shakeActive).toBe(true);
      guestGone(room);
      expect(game.shakeActive).toBe(false);
    });

    describe(`the run over: after ${RUN_OVER_MS} ms, back to the lobby`, () => {
      it('the host: back in its lobby, which waits for someone else, told why', async () => {
        const { game, room } = await startedFromMenus({ asHost: true });
        guestGone(room);
        run(game, RUN_OVER_MS - 100);
        expect([game.coop.runOver, game.isPlayerInGame]).toEqual([true, true]);

        run(game, 200);
        expect([game.coop.runOver, game.coop.active, game.coop.playing]).toEqual([false, false, false]);
        expect([game.isPlayerInGame, game.cutsceneActive, game.gameState]).toEqual([false, false, GameState.MENU]);
        expect(game.currentMenu === game.menu.lobby).toBe(true);
        expect(game.nav.stack.map((entry) => entry.menu)).toEqual([game.menu.main, game.menu.multiplayer]);
        expect(game.net.inLobby).toBe(true);
        expect(room.leave).not.toHaveBeenCalled();
        expect(game.menu.lobby.notice).toEqual({ text: 'Ember left the game.', tone: 'info' });
        expect(game.coop.notices).toEqual([]);
        expect(game.players).toHaveLength(1);
        expect(game.coop.world).toBeNull();
      });

      it('the guest: past the closed lobby to the list of lobbies, told why', async () => {
        const { game, room } = await startedFromMenus({ asHost: false });
        room.serverLeave(4201);
        run(game, RUN_OVER_MS);
        expect([game.coop.runOver, game.coop.active, game.isPlayerInGame]).toEqual([false, false, false]);
        expect(game.currentMenu === game.menu.lobbyBrowser).toBe(true);
        expect(game.menu.lobbyBrowser.message).toEqual({ text: 'Dan left the game.', tone: 'info' });
        expect(game.net.inLobby).toBe(false);
      });

      it("the host's own connection lost for good: past its lobby (gone with it) to Multiplayer, told so", async () => {
        const { game, room } = await startedFromMenus({ asHost: true });
        room.serverDrops(1006);
        netTime.t += RECONNECTING_GIVE_UP_MS;
        game.coop.update(16);
        expect(game.coop.notices.map((t) => t.text)).toEqual([runOverText('Lost the connection to Ember.')]);
        run(game, RUN_OVER_MS);
        expect(game.coop.active).toBe(false);
        expect(game.currentMenu === game.menu.multiplayer).toBe(true);
        expect(game.menu.multiplayer.message).toEqual({ text: 'Lost the connection to Ember.', tone: 'info' });
      });

      it("the guest's game giving up on a silent host: to the list of lobbies, even before the server's word that it left", async () => {
        const { game, room } = await startedFromMenus({ asHost: false });
        room.leave = jest.fn(async () => 4000);
        for (let t = 0; t <= SILENT_GIVE_UP_MS; t += 100) game.coop.update(100);
        expect(room.leave).toHaveBeenCalled();
        expect(game.net.inLobby).toBe(true);
        expect(game.coop.notices.map((n) => n.text)).toEqual([runOverText('Lost the connection to Dan.')]);
        run(game, RUN_OVER_MS);
        expect(game.currentMenu === game.menu.lobbyBrowser).toBe(true);
        expect(game.menu.lobbyBrowser.message).toEqual({ text: 'Lost the connection to Dan.', tone: 'info' });
      });

      it('the pause menu up meanwhile: nothing in it starts the run again, and it goes with the map', async () => {
        const { game, room } = await startedFromMenus({ asHost: true });
        guestGone(room);
        game.menu.pause.togglePause();
        expect(game.menu.pause.isPaused).toBe(true);
        expect(game.menu.pause.menuOptions).toEqual(['Resume', 'Settings', 'Back to Main Menu']);
        run(game, RUN_OVER_MS);
        expect(game.menu.pause.isPaused).toBe(false);
        expect(game.currentMenu === game.menu.lobby).toBe(true);

        game.coop.end();
        expect(game.menu.pause.refreshOptions() ?? game.menu.pause.menuOptions).toEqual(['Resume', 'Restart', 'Settings', 'Back to Main Menu']);
      });

      it("Back to Main Menu meanwhile leaves the shared game at once, as ever, with no word of the lobby", async () => {
        const { game, room } = await startedFromMenus({ asHost: true });
        guestGone(room);
        game.menu.pause.togglePause();
        game.menu.pause.selectedOption = game.menu.pause.menuOptions.indexOf('Back to Main Menu');
        game.menu.pause.handleMenuSelection();
        game.coop.update(16);

        expect([game.coop.active, game.coop.runOver]).toEqual([false, false]);
        expect(game.currentMenu === game.menu.main).toBe(true);
        expect(game.net.inLobby).toBe(false);
        expect(game.coop.notices).toEqual([]);
        expect(game.multiplayerNotice ?? null).toBeNull();
        run(game, RUN_OVER_MS);
        expect(game.currentMenu === game.menu.main).toBe(true);
      });
    });

    it('going back to the main menu ends the shared game and leaves the server', async () => {
      const { game } = await started();
      game.menu.pause.togglePause();
      game.menu.pause.selectedOption = game.menu.pause.menuOptions.indexOf('Back to Main Menu');
      game.menu.pause.handleMenuSelection();

      game.coop.update(16);

      expect(game.coop.active).toBe(false);
      expect(game.players).toHaveLength(1);
      expect(game.net.inLobby).toBe(false);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(game.net.status).toBe('offline');
    });

    describe("the lobby's Settings (Difficulty Settings: the lobby's rules)", () => {
      const menuName = (game, menu) => Object.keys(game.menu).find((name) => game.menu[name] === menu) ?? null;
      const currentName = (game) => menuName(game, game.currentMenu);
      const stackNames = (game) => game.nav.stack.map((entry) => menuName(game, entry.menu));
      const press = (menu, key) => menu.handleKeyDown({ key, preventDefault: jest.fn(), stopImmediatePropagation: jest.fn() });
      async function inSettings({ asHost = true } = {}) {
        const setup = await inLobby({ asHost });
        const { game } = setup;
        game.nav.setRoot(game.menu.main, 0);
        game.openMenu(game.menu.lobby, 0);
        game.menu.lobby.focusKey = 'settings';
        press(game.menu.lobby, 'Enter');
        return setup;
      }

      it("the host's change there goes to the server as the lobby's; their own difficulty stays, unsaved", async () => {
        const { game, room } = await inSettings({ asHost: true });
        expect(currentName(game)).toBe('difficulty');
        expect(stackNames(game)).toEqual(['main', 'lobby']);
        const own = game.menu.difficulty.getState();
        game.menu.difficulty.focusedRow = 1;
        press(game.menu.difficulty, 'ArrowRight');
        expect(room.sent.filter(([type]) => type === 'rules').map(([, rules]) => rules)).toEqual([{ livesIndex: 2, powerUpIndex: 3, powerDownIndex: 2 }]);
        expect(game.menu.difficulty.getState()).toEqual(own);
        expect(game.menu.difficulty.isSessionRules).toBe(false);
        expect(game.saveGameState).not.toHaveBeenCalled();
      });

      it("the host's Start with a player in them: the map screen over the lobby itself; leaving it goes back past the lobby", async () => {
        for (const asHost of [true, false]) {
          const { game, room } = await inSettings({ asHost });
          expect(currentName(game)).toBe('difficulty');
          expect(stackNames(game)).toEqual(['main', 'lobby']);

          room.serverSends('start', {});
          expect([game.coop.onMapScreen, currentName(game)]).toEqual([true, 'forestMap']);
          expect(stackNames(game)).toEqual(['main', 'lobby']);
          expect(game.menu.difficulty.menuActive).toBe(false);
          expect(game.menu.difficulty.isSessionRules).toBe(true);
          game.coop.update(16);
          expect(currentName(game)).toBe('forestMap');

          expect(game.coop.leaveMapScreen()).toBe(true);
          expect(currentName(game)).toBe('main');
        }
      });

      it('the lobby closing while the guest is in them: out through the lobby at the next frame, told why', async () => {
        const { game, room } = await inSettings({ asHost: false });
        expect(currentName(game)).toBe('difficulty');
        room.serverLeave(4201);
        expect(currentName(game)).toBe('difficulty');
        game.coop.update(16);
        expect(currentName(game)).toBe('main');
        expect(game.multiplayerNotice).toEqual({ text: 'The host closed the lobby.', tone: 'failed' });
        expect(stackNames(game)).toEqual([]);
      });
    });

    describe('the map screen together', () => {
      const sentOfType = (room, type) => room.sent.filter(([kind]) => kind === type).map(([, message]) => message);
      const mapScreenState = ({ nodes = '1000000000', guestNodes = nodes, hostNode = 0, guestNode = 0 } = {}) => lobbyState({
        host: { name: 'Dan', ready: true, look: LOOKS.host, node: hostNode, nodes },
        guest: { name: 'Ember', ready: true, look: LOOKS.guest, node: guestNode, nodes: guestNodes },
      }, { phase: 'map' });
      async function fromLobby(options = {}) {
        const setup = await inLobby(options);
        setup.game.nav.setRoot(setup.game.menu.main, 0);
        setup.game.openMenu(setup.game.menu.lobby, 0);
        setup.room.serverSends('start', {});
        return setup;
      }

      it("the host's Start takes both to the map screen, over the lobby, as part of the shared game", async () => {
        for (const asHost of [true, false]) {
          const { game } = await fromLobby({ asHost });
          expect([asHost, game.coop.onMapScreen, game.gameState]).toEqual([asHost, true, GameState.MENU]);
          expect(game.currentMenu === game.menu.forestMap).toBe(true);
          expect(game.nav.stack.at(-1).menu === game.menu.lobby).toBe(true);
          expect(game.players).toHaveLength(1);

          game.coop.update(16);
          expect([game.coop.active, game.net.inLobby]).toEqual([true, true]);
        }
      });

      it("each game tells its own maps (from its own save) and its cursor", async () => {
        for (const asHost of [true, false]) {
          const { game, room } = await fromLobby({ asHost });
          game.coop.update(16);
          expect(sentOfType(room, 'nodes')).toEqual(['1000000000']);
          game.map2Unlocked = true;
          game.bonusMap1Unlocked = true;
          game.menu.forestMap.selectedCircleIndex = 1;
          game.coop.update(16);
          game.coop.update(16);
          expect(sentOfType(room, 'nodes')).toEqual(['1000000000', '1100000100']);
          expect(sentOfType(room, 'node')).toEqual([0, 1]);
        }
      });

      it("both map screens show every map either player has, open only where both have it, and the other's cursor", async () => {
        for (const asHost of [true, false]) {
          const { game, room } = await fromLobby({ asHost });
          game.map2Unlocked = true;
          const theirs = '1110000102';
          room.serverState(asHost
            ? mapScreenState({ nodes: '1100000000', guestNodes: theirs, guestNode: 2 })
            : mapScreenState({ nodes: theirs, guestNodes: '1100000000', hostNode: 2 }));
          const forestMap = game.menu.forestMap;

          expect(game.coop.sharedNodes).toBe('1130000303');
          expect([0, 1, 2, 3, 7, 9].map((i) => forestMap.isNodeUnlocked(i))).toEqual([true, true, true, false, true, true]);
          expect([0, 1, 2, 7, 9].map((i) => forestMap.isNodePartly(i))).toEqual([false, false, true, true, true]);
          expect([forestMap.isBonusMap3Sealed(), forestMap.canEnterBonusMap3()]).toEqual([false, false]);
          expect([game.map3Unlocked, game.bonusMap1Unlocked]).toEqual([false, false]);
          expect(game.coop.partnerOnMap).toMatchObject({ node: 2, name: asHost ? 'Ember' : 'Dan', seat: asHost ? 1 : 0 });

          game.coop.end();
          expect([forestMap.isNodeUnlocked(2), forestMap.isNodeUnlocked(1)]).toEqual([false, true]);
        }
      });

      it("only a map both have open can be picked; the host's Enter on another says who has not unlocked it", async () => {
        const { game, room } = await fromLobby({ asHost: true });
        game.map2Unlocked = true;
        room.serverState(mapScreenState({ nodes: '1100000000', guestNodes: '1000000000' }));
        const forestMap = game.menu.forestMap;
        forestMap.selectedCircleIndex = 1;
        forestMap.handleMenuSelection();
        expect(sentOfType(room, 'play')).toEqual([]);
        expect(forestMap.lockedNoticeText).toBe("EMBER HASN'T UNLOCKED THIS MAP");

        room.serverState(mapScreenState({ nodes: '1100000000', guestNodes: '1100000000' }));
        forestMap.handleMenuSelection();
        expect(sentOfType(room, 'play')).toEqual(['Map2']);
      });

      it("the host's sees the guest's cursor; in singleplayer there is none", async () => {
        const { game, room } = await fromLobby({ asHost: true });
        room.serverState(mapScreenState({ guestNode: 0 }));
        expect(game.coop.partnerOnMap).toMatchObject({ node: 0, name: 'Ember', seat: 1 });
        expect(game.coop.partnerOnMap.look.skinKey).toBe('shinySkin');
        expect(new Game(canvas, canvas.width, canvas.height).coop.partnerOnMap).toBeNull();
      });

      it("the guest starts on the host's map, and its cursor stays on a map its screen shows", async () => {
        const { game, room } = await inLobby({ asHost: false });
        room.serverState(mapScreenState({ nodes: '1100000000', guestNodes: '1000000000', hostNode: 1 }));
        room.serverSends('start', {});
        expect(game.menu.forestMap.selectedCircleIndex).toBe(1);

        room.serverState(mapScreenState({ nodes: '1000000000', hostNode: 0 }));
        game.coop.update(16);
        expect(game.menu.forestMap.selectedCircleIndex).toBe(0);
      });

      it("only the host's Enter picks the map, for both, once; the guest's says who picks", async () => {
        const host = await fromLobby({ asHost: true });
        host.game.map2Unlocked = true;
        host.room.serverState(mapScreenState({ nodes: '1100000000' }));
        host.game.menu.forestMap.selectedCircleIndex = 1;
        host.game.menu.forestMap.handleMenuSelection();
        host.game.menu.forestMap.handleMenuSelection();
        expect(sentOfType(host.room, 'play')).toEqual(['Map2']);
        expect(host.game.cutsceneActive).toBe(false);
        expect(host.game.currentMenu === host.game.menu.forestMap).toBe(true);

        const guest = await fromLobby({ asHost: false });
        guest.game.menu.forestMap.handleMenuSelection();
        expect(sentOfType(guest.room, 'play')).toEqual([]);
        expect(guest.game.menu.forestMap.lockedNoticeText).toBe('DAN CHOOSES THE MAP');
        expect(guest.game.cutsceneActive).toBe(false);
      });

      it('a sealed Bonus Map 3 stays sealed, for the host as well, whichever player it is sealed for', async () => {
        const { game, room } = await fromLobby({ asHost: true });
        game.bonusMap3Unlocked = true;
        room.serverState(mapScreenState({ nodes: '1000000002', guestNodes: '1000000001' }));
        game.menu.forestMap.selectedCircleIndex = 9;
        game.menu.forestMap.handleMenuSelection();
        expect(sentOfType(room, 'play')).toEqual([]);
        expect(game.menu.forestMap.lockedNoticeText).toBe('UNAVAILABLE!');

        game.glacikalDefeated = true;
        game.elyvorgDefeated = true;
        room.serverState(mapScreenState({ nodes: '1000000001', guestNodes: '1000000002' }));
        game.menu.forestMap.handleMenuSelection();
        expect(sentOfType(room, 'play')).toEqual([]);
        expect(game.menu.forestMap.lockedNoticeText).toBe('UNAVAILABLE FOR EMBER');
      });

      it("the host's pick takes both into the map with its story first (no tutorial); the host moves it on", async () => {
        for (const asHost of [true, false]) {
          const { game, room } = await fromLobby({ asHost, tutorial: true });
          play(room, 'Map3');

          expect([asHost, game.coop.playing, game.currentMap, game.gameState]).toEqual([asHost, true, 'Map3', GameState.CUTSCENE]);
          expect(game.currentCutscene instanceof Map3StartCutscene).toBe(true);
          expect(game.isPlayerInGame).toBe(false);
          expect(game.players).toHaveLength(2);
          expect(game.isTutorialActive).toBe(false);
          expect(game.coop.followsHost).toBe(!asHost);

          pastStory(game);
          expect(game.gameState).toBe(GameState.GAMEPLAY);
        }
      });

      it('after the end cutscene both go back to the map screen together (after Map 7 too), with the saving', async () => {
        for (const mapId of ['Map1', 'Map7']) {
          const { game, room } = await started({ asHost: true, mapId });
          game.enterCabin();
          game.endCutscene();

          expect([mapId, game.coop.onMapScreen]).toEqual([mapId, true]);
          expect(game.currentMenu === game.menu.forestMap).toBe(true);
          expect([game.menu.forestMap.showSavingSprite, game.canSelectForestMap]).toEqual([true, false]);
          expect(game.players).toHaveLength(1);
          expect(sentOfType(room, 'mapScreen')).toEqual([{ cleared: true }]);

          game.coop.update(SEND_INTERVAL_MS);
          expect([game.coop.active, game.net.inLobby]).toEqual([true, true]);
          expect(sentOfType(room, WORLD_MESSAGE).length).toBe(0);
        }
      });

      it("in singleplayer Map 7's end still goes to the main menu, and the others to the map screen over it", () => {
        for (const [mapId, menu] of [['Map7', 'main'], ['Map1', 'forestMap']]) {
          const game = new Game(canvas, canvas.width, canvas.height);
          game.saveGameState = jest.fn();
          const option = game.menu.forestMap.getMapOptions().find((entry) => entry.Map.name === mapId);
          game.menu.forestMap.setMap(new option.Map(game));
          game.enterCabin();
          game.endCutscene();
          expect([mapId, game.currentMenu === game.menu[menu]]).toEqual([mapId, true]);
          expect(game.nav.stack.map((entry) => entry.menu === game.menu.main)).toEqual(mapId === 'Map7' ? [] : [true]);
        }
      });

      it("the host's Back to Map, from the pause menu or game over, takes both back to the map screen", async () => {
        const { game, room } = await started({ asHost: true });
        const pause = game.menu.pause;
        pause.togglePause();
        pause.selectedOption = pause.menuOptions.indexOf('Back to Map');
        pause.handleMenuSelection();
        expect([game.coop.onMapScreen, pause.isPaused, game.isPlayerInGame]).toEqual([true, false, false]);
        expect(game.currentMenu === game.menu.forestMap).toBe(true);
        expect(sentOfType(room, 'mapScreen')).toEqual([{ cleared: false }]);

        play(room, 'Map1');
        pastStory(game);
        game.gameOver = true;
        game.menu.gameOver.activateMenu();
        game.player.currentState.deathAnimation = true;
        const over = game.menu.gameOver;
        over.selectedOption = over.menuOptions.indexOf('Back to Map');
        over.handleMenuSelection();
        expect([game.coop.onMapScreen, over.menuActive, game.gameOver]).toEqual([true, false, false]);
        expect(sentOfType(room, 'mapScreen')).toEqual([{ cleared: false }, { cleared: false }]);
      });

      it("the guest follows the host's game back to the map screen from wherever it is", async () => {
        const { game, room } = await started({ asHost: false });
        game.menu.pause.togglePause();
        room.serverSends('mapScreen', { cleared: false });

        expect([game.coop.onMapScreen, game.menu.pause.isPaused, game.isPlayerInGame]).toEqual([true, false, false]);
        expect(game.currentMenu === game.menu.forestMap).toBe(true);
        expect(game.players).toHaveLength(1);
        expect(sentOfType(room, 'mapScreen')).toEqual([]);
      });

      it("the host's game cleared the map while the guest's was elsewhere: the guest still gets the cabin's rewards", async () => {
        const { game, room } = await started({ asHost: false });
        game.coins = 40;
        const before = game.creditCoins;
        room.serverSends('mapScreen', { cleared: true });

        expect(game.creditCoins).toBe(before + 40);
        expect(game.coop.onMapScreen).toBe(true);
      });

      it('plays another map after one, its runs numbered past the last', async () => {
        const { game, room } = await started({ asHost: true });
        game.enterCabin();
        game.endCutscene();
        play(room, 'Map3');
        pastStory(game);

        expect([game.coop.maps, game.coop.flow.run, game.currentMap]).toEqual([2, 2 * RUNS_PER_MAP, 'Map3']);
        game.coop.update(SEND_INTERVAL_MS);
        expect(sentOfType(room, WORLD_MESSAGE).at(-1).f.n).toBe(2 * RUNS_PER_MAP);
      });

      const enterKey = () => ({ key: 'Enter', preventDefault: jest.fn(), stopImmediatePropagation: jest.fn() });

      it('Escape there asks first; No (chosen at first), or Escape again, stays', async () => {
        for (const asHost of [true, false]) {
          const { game, room } = await fromLobby({ asHost });
          game.input.handleEscapeKey();
          expect(game.currentMenu === game.menu.leaveGame).toBe(true);
          expect(game.menu.leaveGame.selectedOption).toBe(1);
          game.coop.update(16);
          expect([game.coop.active, game.coop.onMapScreen, game.net.inLobby]).toEqual([true, true, true]);

          game.menu.leaveGame.handleKeyDown(enterKey());
          expect(game.currentMenu === game.menu.forestMap).toBe(true);
          expect(room.leave).not.toHaveBeenCalled();

          game.input.handleEscapeKey();
          game.input.handleEscapeKey();
          expect(game.currentMenu === game.menu.forestMap).toBe(true);
          game.coop.update(16);
          expect([game.coop.active, game.net.inLobby]).toEqual([true, true]);
        }
      });

      it('Yes leaves the lobby too, and goes back past it', async () => {
        for (const asHost of [true, false]) {
          const { game, room } = await fromLobby({ asHost });
          game.input.handleEscapeKey();
          game.menu.leaveGame.selectedOption = 0;
          game.menu.leaveGame.handleKeyDown(enterKey());
          await new Promise((resolve) => setTimeout(resolve, 0));
          expect([asHost, game.coop.active, game.net.inLobby]).toEqual([asHost, false, false]);
          expect(room.leave).toHaveBeenCalled();
          expect(game.currentMenu === game.menu.main).toBe(true);
          expect(game.net.isOnline).toBe(true);
        }
      });

      it('the question says what leaving does, for each player, over the map screen', async () => {
        const host = await fromLobby({ asHost: true });
        expect(host.game.menu.leaveGame.questionText()).toBe('Your lobby closes, and Ember goes back to the list of lobbies.');
        const guest = await fromLobby({ asHost: false });
        expect(guest.game.menu.leaveGame.questionText()).toBe("You leave Dan's lobby, and Dan waits there for someone else.");

        guest.game.input.handleEscapeKey();
        const forestMap = guest.game.menu.forestMap;
        let activeWhileDrawn = null;
        jest.spyOn(forestMap, 'draw').mockImplementation(() => { activeWhileDrawn = forestMap.menuActive; });
        const context = { save: jest.fn(), restore: jest.fn(), fillRect: jest.fn(), fillStyle: '' };
        guest.game.menu.leaveGame.draw(context);
        expect(activeWhileDrawn).toBe(true);
        expect(forestMap.menuActive).toBe(false);
        expect(context.fillRect).toHaveBeenCalledWith(0, 0, guest.game.width, guest.game.height);
        expect(guest.game.menu.leaveGame.dom.question.textContent).toBe("You leave Dan's lobby, and Dan waits there for someone else.");
      });

      it('the other player leaving while the question is up goes back as it would from the map screen', async () => {
        const host = await fromLobby({ asHost: true });
        host.game.input.handleEscapeKey();
        host.room.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { phase: 'lobby' }));
        expect(host.game.currentMenu === host.game.menu.lobby).toBe(true);
        expect(host.game.coop.active).toBe(false);

        const guest = await fromLobby({ asHost: false });
        guest.game.input.handleEscapeKey();
        guest.room.serverLeave(4201);
        expect(guest.game.currentMenu === guest.game.menu.main).toBe(true);
        expect(guest.game.coop.active).toBe(false);
        expect(guest.game.multiplayerNotice).toEqual({ text: 'Dan left the game.', tone: 'info' });
      });

      it("the host's pick while the guest's question is up takes the guest into the map all the same", async () => {
        const { game, room } = await fromLobby({ asHost: false });
        game.input.handleEscapeKey();
        play(room, 'Map1');
        expect([game.coop.playing, game.gameState]).toEqual([true, GameState.CUTSCENE]);
        expect(game.menu.leaveGame.menuActive).toBe(false);
      });

      it('in singleplayer Escape on the map screen goes back as before', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.nav.setRoot(game.menu.main, 0);
        game.openMenu(game.menu.forestMap, 0);
        game.input.handleEscapeKey();
        expect(game.currentMenu === game.menu.main).toBe(true);
      });

      it('when the guest leaves the map screen, the host goes back to the lobby to wait, told why', async () => {
        const { game, room } = await fromLobby({ asHost: true });
        room.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { phase: 'lobby' }));

        expect(game.coop.active).toBe(false);
        expect(game.currentMenu === game.menu.lobby).toBe(true);
        expect(game.net.inLobby).toBe(true);
        expect(game.menu.lobby.notice).toEqual({ text: 'Ember left the game.', tone: 'info' });
      });

      it("when the guest's connection drops on the map screen, the host goes back to the lobby, told so", async () => {
        const { game, room } = await fromLobby({ asHost: true });
        room.serverSends(PLAYER_LOST_MESSAGE, { id: 'guest' });
        room.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { phase: 'lobby' }));

        expect(game.coop.active).toBe(false);
        expect(game.currentMenu === game.menu.lobby).toBe(true);
        expect(game.menu.lobby.notice).toEqual({ text: 'Lost the connection to Ember.', tone: 'info' });
      });

      it("when the host's connection drops on the map screen, the guest goes back the way it came, past the closed lobby, told so", async () => {
        const { game, room } = await fromLobby({ asHost: false });
        room.serverLeave(4202);
        expect(game.coop.active).toBe(false);
        expect(game.currentMenu === game.menu.main).toBe(true);
        expect(game.multiplayerNotice).toEqual({ text: 'Lost the connection to Dan.', tone: 'info' });
      });

      it('when the host leaves the map screen, the guest goes back the way it came, past the closed lobby, told why', async () => {
        const { game, room } = await fromLobby({ asHost: false });
        room.serverLeave(4201);
        expect(game.coop.active).toBe(false);
        expect(game.currentMenu === game.menu.main).toBe(true);
        expect(game.multiplayerNotice).toEqual({ text: 'Dan left the game.', tone: 'info' });
      });

      it('the guest, come from the list of lobbies: back there, told why', async () => {
        const { game, room } = await inLobby({ asHost: false });
        game.nav.setRoot(game.menu.main, 0);
        game.nav.stack = [game.menu.main, game.menu.multiplayer, game.menu.lobbyBrowser].map((menu) => ({ menu, state: menu.getNavState() }));
        game.menu.lobby.activateMenu(0);
        room.serverSends('start', {});
        room.serverLeave(4201);
        expect(game.currentMenu === game.menu.lobbyBrowser).toBe(true);
        expect(game.menu.lobbyBrowser.message).toEqual({ text: 'Dan left the game.', tone: 'info' });
      });
    });

    describe('two Firedogs, as hard as one alone', () => {
      const alone = (mapId) => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();
        const option = game.menu.forestMap.getMapOptions().find((entry) => entry.Map.name === mapId);
        game.menu.forestMap.setMap(new option.Map(game));
        game.reset();
        return game;
      };
      const mostOfAKind = (game) => {
        const count = new Map();
        for (const enemy of game.enemies) count.set(enemy.constructor, (count.get(enemy.constructor) ?? 0) + 1);
        return Math.max(0, ...count.values());
      };
      const spawnEvery = (game, n) => {
        const random = jest.spyOn(Math, 'random').mockImplementation(() => 0.001);
        try {
          for (let i = 0; i < n; i++) {
            game.background.totalDistanceTraveled = 160;
            game.addEnemy();
          }
        } finally {
          random.mockRestore();
        }
      };

      it('enemies: alone one of each kind at a time and the most alive as ever; together two of each, twice the most', async () => {
        const solo = alone('Map1');
        spawnEvery(solo, 4);
        expect(mostOfAKind(solo)).toBe(1);
        const kinds = solo.enemies.length;
        expect(kinds).toBeGreaterThan(solo.maxEnemies);

        const { game: duo } = await started({ asHost: true });
        expect(duo.players).toHaveLength(2);
        spawnEvery(duo, 4);
        expect(mostOfAKind(duo)).toBe(2);
        expect(duo.enemies.length).toBeGreaterThan(kinds);

        for (const [game, most] of [[solo, solo.maxEnemies], [duo, duo.maxEnemies * 2]]) {
          game.enemies = game.enemies.slice(0, most);
          spawnEvery(game, 1);
          expect(game.enemies.length).toBe(most);
          game.enemies = game.enemies.slice(0, most - 1);
          spawnEvery(game, 1);
          expect(game.enemies.length).toBeGreaterThan(most - 1);
        }
      });

      it('enemies: a chance to spawn as often for each Firedog (twice as many with two)', async () => {
        const solo = alone('Map1');
        const { game: duo } = await started({ asHost: true });
        const calls = [];
        for (const game of [solo, duo]) {
          game.addEnemy = jest.fn();
          game.enemyTimer = 0;
          for (let t = 0; t < 10000; t += 16) game._updateSpawnTimers(16, false);
          calls.push(game.addEnemy.mock.calls.length);
        }
        expect(calls[0]).toBeGreaterThanOrEqual(8);
        expect(Math.abs(calls[1] - 2 * calls[0])).toBeLessThanOrEqual(1);
      });

      it("Penguini asks for the map's coins for each Firedog, on both games", async () => {
        expect(alone('Map1').winningCoins).toBe(250);
        const host = await started({ asHost: true });
        const guest = await started({ asHost: false });
        expect([host.game.winningCoins, guest.game.winningCoins]).toEqual([500, 500]);
        expect(host.game.hasMetWinningCoins()).toBe(false);
        host.game.coins = 499;
        expect(host.game.hasMetWinningCoins()).toBe(false);
        host.game.coins = 500;
        expect(host.game.hasMetWinningCoins()).toBe(true);
      });

      it("a boss: its gate, its health and its barrier's hits for each Firedog; their number changing mid-fight (the dev tool's Player 2), the fight goes on from the same share", async () => {
        const solo = alone('Map7');
        const host = await started({ asHost: true, mapId: 'Map7' });
        const bosses = [];
        for (const game of [solo, host.game]) {
          const gate = game.bossManager.getGateForCurrentMap();
          game.coins = gate.minCoins;
          game.background.totalDistanceTraveled = gate.minDistance;
          game.enemies = [];
          game.powerUps = [];
          game.powerDowns = [];
          expect(game.bossManager.spawnBossIfNeeded()).toBe(true);
          const boss = game.boss.current;
          boss.oneBarrier = true;
          boss.barrierLogic(16);
          bosses.push([gate.minCoins, boss.maxLives, boss.lives, boss.barrier.lives, boss.barrier.stage]);
        }
        expect(bosses).toEqual([[240, 125, 125, 3, 3], [480, 250, 250, 6, 3]]);
        expect(solo.boss.current.healthScale ?? 1).toBe(1);

        const boss = solo.boss.current;
        addLocalPlayer2(solo, new EventTarget());
        solo._updateBossTimers(16);
        expect([boss.maxLives, boss.lives, boss.barrier.lives, boss.barrier.stage]).toEqual([250, 250, 6, 3]);
        boss.lives = 101;
        boss.barrier.lives = 5;
        removeLocalPlayer2(solo);
        solo._updateBossTimers(16);
        expect([boss.maxLives, boss.lives, boss.barrier.lives, boss.barrier.stage]).toEqual([125, 51, 3, 3]);
        expect(solo.bossManager.getGateForCurrentMap().minCoins).toBe(240);
      });
    });

    describe('sharing the world', () => {
      const sentOf = (room, type) => room.sent.filter(([kind]) => kind === type).map(([, message]) => message);
      const pass = (from, to, type) => {
        for (const message of sentOf(from.room, type)) to.room.serverSends(type, JSON.parse(JSON.stringify(message)));
        from.room.sent.length = 0;
      };
      const soldier = (game, x) => {
        const enemy = new MeatSoldier(game);
        enemy.x = x;
        enemy.lives = 3;
        return enemy;
      };

      it('the host sends its world with each snapshot of its Firedog, stamped the same', async () => {
        const { game, room } = await started({ asHost: true });
        game.enemies.push(soldier(game, 900));

        game.coop.update(SEND_INTERVAL_MS);
        game.coop.update(SEND_INTERVAL_MS);

        const [world] = sentOf(room, WORLD_MESSAGE);
        const [firedog] = peerSent(room);
        expect(world.t).toBe(firedog.t);
        expect(world.k).toBe(1);
        expect(world.n.some(([, name]) => name === 'e.MeatSoldier')).toBe(true);
        expect(sentOf(room, REPORT_MESSAGE)).toEqual([]);
      });

      it("the guest's game shows that world in place of running its own, and its hits reach the host", async () => {
        const host = await started({ asHost: true });
        const guest = await started({ asHost: false });
        const real = soldier(host.game, 900);
        host.game.enemies.push(real);
        host.game.coins = 7;
        const update = jest.spyOn(MeatSoldier.prototype, 'update');

        host.game.coop.update(SEND_INTERVAL_MS);
        pass(host, guest, WORLD_MESSAGE);
        guest.game.coop.world.playhead = () => Infinity;
        guest.game.update(16);

        expect(guest.game.enemies).toHaveLength(1);
        const copy = guest.game.enemies[0];
        expect(copy).toBeInstanceOf(MeatSoldier);
        expect(copy === real).toBe(false);
        expect(copy.x).toBe(900);
        expect(guest.game.coins).toBe(7);
        expect(update).not.toHaveBeenCalled();
        update.mockRestore();

        copy.lives -= 1;
        guest.game.update(16);
        guest.game.coop.update(SEND_INTERVAL_MS);
        pass(guest, host, REPORT_MESSAGE);
        expect(real.lives).toBe(2);
      });

      describe('the blue potion works on both Firedogs', () => {
        const potionOn = (game, firedog) => {
          const potion = new BluePotion(game);
          potion.x = firedog.x;
          potion.y = firedog.y;
          return potion;
        };
        const blue = (firedog) => firedog.isBluePotionActive === true && firedog.blueFireTimer > 0;

        it("the host's Firedog takes one: the guest's game gives it to the guest's Firedog too", async () => {
          const host = await started({ asHost: true });
          const guest = await started({ asHost: false });
          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
          guest.game.coop.world.playhead = () => Infinity;
          guest.game.update(16);

          host.game.powerUps.push(potionOn(host.game, host.game.player));
          host.game.player.collisionLogic.handlePowerCollisions();
          expect(blue(host.game.player)).toBe(true);
          expect(host.game.coop.partner.isBluePotionActive).toBe(false);
          expect(blue(guest.game.player)).toBe(false);

          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
          guest.game.update(16);
          expect(blue(guest.game.player)).toBe(true);
        });

        it("the guest's Firedog takes one of the host's: once the host gives it, the host's Firedog gets it too", async () => {
          const host = await started({ asHost: true });
          const guest = await started({ asHost: false });
          const me = guest.game.player;
          host.game.powerUps.push(potionOn(host.game, me));
          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
          guest.game.coop.world.playhead = () => Infinity;
          guest.game.update(16);
          guest.game.update(16);
          expect(guest.game.powerUps).toEqual([]);
          expect(blue(me)).toBe(false);

          guest.game.coop.update(SEND_INTERVAL_MS);
          pass(guest, host, REPORT_MESSAGE);
          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
          expect(blue(me)).toBe(true);
          expect(blue(host.game.player)).toBe(false);

          guest.game.coop.update(SEND_INTERVAL_MS);
          pass(guest, host, REPORT_MESSAGE);
          expect(blue(host.game.player)).toBe(true);
        });
      });

      describe("Map 3's tanks move the one clock, whichever Firedog takes them", () => {
        const tankOn = (Tank, game, firedog) => {
          const tank = new Tank(game);
          tank.x = firedog.x;
          tank.y = firedog.y;
          return tank;
        };
        async function underwater() {
          const host = await started({ asHost: true, mapId: 'Map3' });
          const guest = await started({ asHost: false, mapId: 'Map3' });
          host.game.time = 60000;
          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
          guest.game.coop.world.playhead = () => Infinity;
          guest.game.update(16);
          for (const { game } of [host, guest]) jest.spyOn(game.UI, 'triggerTimerFlash');
          return { host, guest };
        }

        it("the guest's Firedog takes an oxygen tank: 10 s back on its clock at once, and on the host's once it hears", async () => {
          const { host, guest } = await underwater();
          expect(guest.game.time).toBe(60000);

          host.game.powerUps.push(tankOn(OxygenTank, host.game, guest.game.player));
          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
          guest.game.update(16);
          guest.game.update(16);
          guest.game.coop.update(SEND_INTERVAL_MS);
          pass(guest, host, REPORT_MESSAGE);
          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
          expect(guest.game.time).toBe(50000);
          expect(guest.game.UI.triggerTimerFlash).toHaveBeenCalledWith('yellow');
          expect(host.game.time).toBe(60000);
          guest.game.update(16);
          expect(guest.game.time).toBe(50000);

          guest.game.coop.update(SEND_INTERVAL_MS);
          pass(guest, host, REPORT_MESSAGE);
          expect(host.game.time).toBe(50000);
          expect(host.game.UI.triggerTimerFlash).toHaveBeenCalledTimes(1);
          expect(host.game.UI.triggerTimerFlash).toHaveBeenCalledWith('yellow');

          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
          guest.game.update(16);
          expect(guest.game.time).toBe(50000);
          expect(guest.game.UI.triggerTimerFlash).toHaveBeenCalledTimes(1);
        });

        it("the host's Firedog takes a CO2 tank: 10 s on, and the guest's timer shows it with the same red flash", async () => {
          const { host, guest } = await underwater();
          host.game.powerDowns.push(tankOn(CarbonDioxideTank, host.game, host.game.player));
          host.game.player.collisionLogic.handlePowerCollisions();
          expect(host.game.time).toBe(70000);
          expect(host.game.UI.triggerTimerFlash).toHaveBeenCalledWith('red');

          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
          guest.game.update(16);
          expect(guest.game.time).toBe(70000);
          expect(guest.game.UI.triggerTimerFlash).toHaveBeenCalledTimes(1);
          expect(guest.game.UI.triggerTimerFlash).toHaveBeenCalledWith('red');
          expect(sentOf(guest.room, REPORT_MESSAGE).some((report) => report.ck)).toBe(false);
        });

        it('in singleplayer a tank moves the clock and nothing more', () => {
          const game = new Game(canvas, canvas.width, canvas.height);
          jest.spyOn(game.UI, 'triggerTimerFlash');
          game.time = 30000;
          game.shiftClock(-10000);
          expect(game.time).toBe(20000);
          game.shiftClock(10000);
          expect(game.time).toBe(30000);
          expect(game.UI.triggerTimerFlash.mock.calls).toEqual([['yellow'], ['red']]);
          game.shiftClock(0);
          game.shiftClock(NaN);
          expect(game.time).toBe(30000);
          expect(game.UI.triggerTimerFlash).toHaveBeenCalledTimes(2);
        });
      });

      describe('a fireball that goes on a hit goes from both screens, at the same moment of its flight', () => {
        const playback = (setup) => {
          const puppet = setup.game.coop.partner;
          const clock = { now: 0 };
          puppet.buffer.now = () => clock.now;
          puppet.buffer.frameNow = () => clock.now;
          return { puppet, clock };
        };
        const throwFrom = (game, x) => {
          const me = game.player;
          me.currentState = me.states[PlayerState.STANDING];
          me.x = x; me.facingRight = true;
          me.fireballTimer = me.fireballCooldown;
          me.fireballAbility([actionToken('fireballAttack')], 16);
          return game.behindPlayerParticles.at(-1);
        };
        const copiesOf = (game, puppet) => game.behindPlayerParticles.filter((ball) => ball.owner === puppet);

        it("the host's fireball hits one of its enemies: the guest's copy of it goes too", async () => {
          const host = await started({ asHost: true });
          const guest = await started({ asHost: false });
          const { puppet, clock } = playback(guest);
          const ball = throwFrom(host.game, 300);
          host.game.coop.send(1000);
          pass(host, guest, PEER_MESSAGE);

          clock.now = 100;
          guest.game._updatePartners(16);
          expect(copiesOf(guest.game, puppet)).toHaveLength(1);

          const enemy = soldier(host.game, ball.x);
          host.game.player.collisionLogic.handleSpecificFireballCollisions(ball, enemy, new Set());
          expect(ball.markedForDeletion).toBe(true);
          host.game._cleanupEntities();
          host.game.coop.send(1050);
          pass(host, guest, PEER_MESSAGE);

          clock.now = 125;
          guest.game._updatePartners(16);
          guest.game._cleanupEntities();
          expect(copiesOf(guest.game, puppet)).toHaveLength(1);
          clock.now = 150;
          guest.game._updatePartners(16);
          guest.game._cleanupEntities();
          expect(copiesOf(guest.game, puppet)).toHaveLength(0);
        });

        it("the guest's fireball hits a copy of the host's enemies: the host's copy of it goes too", async () => {
          const host = await started({ asHost: true });
          const guest = await started({ asHost: false });
          const { puppet, clock } = playback(host);
          const ball = throwFrom(guest.game, 500);
          guest.game.coop.send(2000);
          pass(guest, host, PEER_MESSAGE);
          clock.now = 100;
          host.game._updatePartners(16);
          expect(copiesOf(host.game, puppet)).toHaveLength(1);

          const enemy = soldier(guest.game, ball.x);
          guest.game.player.collisionLogic.handleSpecificFireballCollisions(ball, enemy, new Set());
          guest.game._cleanupEntities();
          guest.game.coop.send(2050);
          pass(guest, host, PEER_MESSAGE);
          clock.now = 150;
          host.game._updatePartners(16);
          host.game._cleanupEntities();
          expect(copiesOf(host.game, puppet)).toHaveLength(0);
        });

        it("a red potion's fireballs fly through enemies: their copies fly on too", async () => {
          const host = await started({ asHost: true });
          const guest = await started({ asHost: false });
          const { puppet, clock } = playback(guest);
          host.game.player.isRedPotionActive = true;
          host.game.player.redPotionTimer = 5000;
          const ball = throwFrom(host.game, 300);
          host.game.coop.send(1000);
          pass(host, guest, PEER_MESSAGE);
          clock.now = 100;
          guest.game._updatePartners(16);
          expect(copiesOf(guest.game, puppet)).toHaveLength(7);

          host.game.player.collisionLogic.handleSpecificFireballCollisions(ball, soldier(host.game, ball.x), new Set());
          expect(ball.markedForDeletion).toBe(false);
          host.game._cleanupEntities();
          host.game.coop.send(1050);
          pass(host, guest, PEER_MESSAGE);
          clock.now = 150;
          guest.game._updatePartners(16);
          guest.game._cleanupEntities();
          expect(copiesOf(guest.game, puppet)).toHaveLength(7);
        });

        it('one that flies off the screen goes from both by itself: nothing is sent for it', async () => {
          const host = await started({ asHost: true });
          const ball = throwFrom(host.game, 300);
          host.game.player.netEvents.length = 0;
          ball.x = host.game.width + 1;
          ball.markedForDeletion = true;
          host.game._cleanupEntities();
          expect(host.game.player.netEvents).toEqual([]);
        });
      });

      it("the guest's world plays back from the same moment as the host's Firedog", async () => {
        const { game } = await started({ asHost: false });
        game.coop.partner.buffer.playhead = 1234;
        expect(game.coop.world.playhead()).toBe(1234);
      });

      it("the host's own game still runs its enemies", async () => {
        const { game } = await started({ asHost: true });
        const enemy = soldier(game, 900);
        game.enemies.push(enemy);
        const update = jest.spyOn(enemy, 'update');
        game.update(16);
        expect(update).toHaveBeenCalled();
        expect(game.coop.mirrorsWorld).toBe(false);
      });

      it("the guest's items wait for the host's word", async () => {
        const { game } = await started({ asHost: false });
        expect(game.coop.claimsItems).toBe(true);
        const apply = jest.fn();
        game.coop.claimItem({}, apply);
        expect(apply).toHaveBeenCalled();
      });

      it("when the host leaves, its world stays on the guest's screen as last shown, standing still, until the game leaves the map", async () => {
        const host = await started({ asHost: true });
        const guest = await started({ asHost: false });
        host.game.enemies.push(soldier(host.game, 900));
        host.game.coop.update(SEND_INTERVAL_MS);
        pass(host, guest, WORLD_MESSAGE);
        guest.game.coop.world.playhead = () => Infinity;
        guest.game.update(16);
        expect(guest.game.enemies).toHaveLength(1);
        const [enemy] = guest.game.enemies;
        const x = enemy.x;

        guest.room.serverLeave(4201);
        run(guest.game, 500);
        expect(guest.game.enemies).toEqual([enemy]);
        expect(enemy.x).toBe(x);

        run(guest.game, RUN_OVER_MS);
        expect(guest.game.coop.active).toBe(false);
        expect(guest.game.coop.world).toBeNull();
        expect(guest.game.enemies).toEqual([]);
      });

      it("the guest's world moves at the host's speed, and shows the host's distance and clock", async () => {
        const host = await started({ asHost: true });
        const guest = await started({ asHost: false });
        expect(host.game.coop.hostSpeed).toBeNull();
        expect(guest.game.coop.hostSpeed).toBe(0);

        host.game.speed = 6;
        host.game.background.totalDistanceTraveled = 42;
        host.game.time = 9000;
        host.game.coop.update(SEND_INTERVAL_MS);
        host.game.coop.update(SEND_INTERVAL_MS);
        pass(host, guest, WORLD_MESSAGE);
        guest.game.coop.world.playhead = () => Infinity;
        guest.game.update(16);
        expect(guest.game.coop.hostSpeed).toBe(6);
        expect(guest.game.background.totalDistanceTraveled).toBe(42);
        expect(guest.game.time).toBe(9000);

        const me = guest.game.player;
        expect([me.desiredSpeed, guest.game.coop.partner.desiredSpeed]).toEqual([0, 0]);
        const x = me.x;
        guest.game.update(16);
        expect(guest.game.speed).toBe(6);
        expect(me.x).toBeCloseTo(x - 6 * normalizeDelta(16), 5);

        host.game.update(16);
        expect(host.game.speed).toBe(0);
      });

      it("the host's Firedog is never shown ahead of its world, which comes in its own message", async () => {
        const host = await started({ asHost: true });
        const guest = await started({ asHost: false });
        const buffer = guest.game.coop.partner.buffer;
        expect(buffer.waitFor()).toBeNull();
        expect(host.game.coop.partner.buffer.waitFor).toBeNull();

        host.game.coop.update(SEND_INTERVAL_MS);
        host.game.coop.update(SEND_INTERVAL_MS);
        const [snapshot] = sentOf(host.room, PEER_MESSAGE);
        const [world] = sentOf(host.room, WORLD_MESSAGE);
        expect(world.t).toBe(snapshot.t);

        guest.room.serverSends(PEER_MESSAGE, JSON.parse(JSON.stringify(snapshot)));
        expect(buffer.waitFor()).toBeNull();
        guest.room.serverSends(WORLD_MESSAGE, JSON.parse(JSON.stringify(world)));
        expect(buffer.waitFor()).toBe(world.t);
      });

      describe('pause, game over and starting again (the host decides)', () => {
        const hostToGuest = (host, guest) => {
          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
        };
        const guestToHost = (host, guest) => {
          guest.game.coop.update(SEND_INTERVAL_MS);
          pass(guest, host, REPORT_MESSAGE);
        };
        async function both() {
          const host = await started({ asHost: true });
          const guest = await started({ asHost: false });
          hostToGuest(host, guest);
          return { host, guest };
        }
        const falls = (side) => {
          side.game.player.lives = 0;
          side.game.update(16);
          side.game.update(16);
        };

        it('either player pausing pauses both; only the player who paused can resume', async () => {
          const { host, guest } = await both();
          const [hostPause, guestPause] = [host.game.menu.pause, guest.game.menu.pause];

          const greyed = (pause) => pause.menuOptions.filter((_option, i) => pause.isOptionDisabled(i));
          const shownGreyed = (pause) => {
            pause.ensurePanel();
            pause.syncContent();
            return pause.dom.rows.filter((row) => row.classList.contains('is-disabled')).map((row) => row.textContent.trim());
          };
          guestPause.playerToggle();
          guestToHost(host, guest);
          expect(hostPause.isPaused).toBe(true);
          expect(hostPause.getPanelNote()).toBe('Ember paused the game. Only they can resume.');
          expect(hostPause.menuOptions).toEqual(['Resume', 'Restart', 'Settings', 'Back to Map', 'Back to Main Menu']);
          expect([greyed(hostPause), shownGreyed(hostPause)]).toEqual([['Resume'], ['Resume']]);
          expect(hostPause.menuOptions[hostPause.selectedOption]).toBe('Settings');
          hostToGuest(host, guest);
          expect(guestPause.isPaused).toBe(true);
          expect(guestPause.getPanelNote()).toBe('');
          expect(guestPause.menuOptions).toEqual(['Resume', 'Settings', 'Back to Main Menu']);
          expect([greyed(guestPause), shownGreyed(guestPause)]).toEqual([[], []]);

          expect(hostPause.playerToggle()).toBe(false);
          hostPause.canEscape = true;
          host.game.input.handleEscapeKey();
          hostPause.selectedOption = 0;
          hostPause.handleMenuSelection();
          expect(host.game.currentMenu).toBe(hostPause);
          expect(hostPause.menuActive).toBe(true);
          hostToGuest(host, guest);
          expect([hostPause.isPaused, guestPause.isPaused]).toEqual([true, true]);

          guestPause.selectedOption = 0;
          guestPause.handleMenuSelection();
          guestToHost(host, guest);
          hostToGuest(host, guest);
          expect([hostPause.isPaused, guestPause.isPaused]).toEqual([false, false]);

          hostPause.playerToggle();
          hostToGuest(host, guest);
          expect(guestPause.isPaused).toBe(true);
          expect(guestPause.getPanelNote()).toBe('Dan paused the game. Only they can resume.');
          expect(guestPause.menuOptions).toEqual(['Resume', 'Settings', 'Back to Main Menu']);
          expect([greyed(guestPause), shownGreyed(guestPause)]).toEqual([['Resume'], ['Resume']]);
          expect(guestPause.menuOptions[guestPause.selectedOption]).toBe('Settings');
          expect([hostPause.menuOptions[0], greyed(hostPause)]).toEqual(['Resume', []]);

          expect(guestPause.playerToggle()).toBe(false);
          guestToHost(host, guest);
          hostToGuest(host, guest);
          expect([hostPause.isPaused, guestPause.isPaused]).toEqual([true, true]);

          hostPause.playerToggle();
          hostToGuest(host, guest);
          expect([hostPause.isPaused, guestPause.isPaused]).toEqual([false, false]);
        });

        describe("while the other player is in Settings, the one who paused cannot resume until they are back", () => {
          const intoSettings = (side) => {
            const pause = side.game.menu.pause;
            pause.selectedOption = pause.menuOptions.indexOf('Settings');
            pause.handleMenuSelection();
            expect(side.game.currentMenu).toBe(side.game.menu.settings);
          };
          const tryToResume = (pause, game) => {
            expect(pause.playerToggle()).toBe(false);
            pause.canEscape = true;
            game.input.handleEscapeKey();
            pause.selectedOption = 0;
            pause.handleMenuSelection();
            expect(game.currentMenu).toBe(pause);
          };

          it('the guest paused, the host in Settings: the guest waits, and does not pause again after resuming', async () => {
            const { host, guest } = await both();
            const [hostPause, guestPause] = [host.game.menu.pause, guest.game.menu.pause];
            guestPause.playerToggle();
            guestToHost(host, guest);
            hostToGuest(host, guest);
            intoSettings(host);
            hostToGuest(host, guest);
            expect(guestPause.isOptionDisabled(0)).toBe(true);
            expect(guestPause.getPanelNote()).toBe('Dan is in Settings. You can resume once they are back.');
            guestPause.ensurePanel();
            guestPause.syncContent();
            expect(guestPause.dom.rows[0].classList.contains('is-disabled')).toBe(true);

            tryToResume(guestPause, guest.game);
            guestToHost(host, guest);
            hostToGuest(host, guest);
            expect([hostPause.isPaused, guestPause.isPaused]).toEqual([true, true]);

            host.game.goBackMenu();
            expect(host.game.currentMenu).toBe(hostPause);
            hostToGuest(host, guest);
            expect(guestPause.isOptionDisabled(0)).toBe(false);
            expect(guestPause.getPanelNote()).toBe('');

            guestPause.selectedOption = 0;
            guestPause.handleMenuSelection();
            guestToHost(host, guest);
            hostToGuest(host, guest);
            hostToGuest(host, guest);
            expect([hostPause.isPaused, guestPause.isPaused]).toEqual([false, false]);
          });

          it('the host paused, the guest in Settings: the host waits, and its game does not run on under the guest', async () => {
            const { host, guest } = await both();
            const [hostPause, guestPause] = [host.game.menu.pause, guest.game.menu.pause];
            hostPause.playerToggle();
            hostToGuest(host, guest);
            intoSettings(guest);
            guestToHost(host, guest);
            expect(host.game.coop.flow.partnerBusy).toBe(true);
            expect(hostPause.isOptionDisabled(0)).toBe(true);
            expect(hostPause.getPanelNote()).toBe('Ember is in Settings. You can resume once they are back.');

            tryToResume(hostPause, host.game);
            hostToGuest(host, guest);
            expect([hostPause.isPaused, guestPause.isPaused]).toEqual([true, true]);
            guestToHost(host, guest);
            expect(hostPause.isOptionDisabled(0)).toBe(true);

            guest.game.goBackMenu();
            guestToHost(host, guest);
            expect(hostPause.isOptionDisabled(0)).toBe(false);
            expect(hostPause.playerToggle()).toBe(true);
            hostToGuest(host, guest);
            expect([hostPause.isPaused, guestPause.isPaused]).toEqual([false, false]);
          });

          it('the other player gone from Settings and the game: Resume is this player\'s again', async () => {
            const { host, guest } = await both();
            host.game.menu.pause.playerToggle();
            hostToGuest(host, guest);
            intoSettings(guest);
            guestToHost(host, guest);
            expect(host.game.menu.pause.isOptionDisabled(0)).toBe(true);
            host.room.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { phase: 'playing' }));
            expect(host.game.menu.pause.isOptionDisabled(0)).toBe(false);
            expect(host.game.menu.pause.getPanelNote()).toBe('');
          });
        });

        it("the host can still start again, or go back to the map, while the guest's pause is on", async () => {
          const { host, guest } = await both();
          guest.game.menu.pause.playerToggle();
          guestToHost(host, guest);
          const hostPause = host.game.menu.pause;
          hostPause.selectedOption = hostPause.menuOptions.indexOf('Restart');
          hostPause.handleMenuSelection();
          hostToGuest(host, guest);
          expect([hostPause.isPaused, guest.game.menu.pause.isPaused]).toEqual([false, false]);
        });

        it('a host paused by the guest gets Resume back when the guest leaves (nothing that starts the run again: it is over)', async () => {
          const { host, guest } = await both();
          guest.game.menu.pause.playerToggle();
          guestToHost(host, guest);
          guestGone(host.room);
          expect(host.game.menu.pause.menuOptions).toEqual(['Resume', 'Settings', 'Back to Main Menu']);
          expect(host.game.menu.pause.getPanelNote()).toBe('');
          expect(host.game.menu.pause.playerToggle()).toBe(true);
        });

        it('a guest paused by the host gets Resume back when the host leaves (it paused to leave), and stays paused until then', async () => {
          const { host, guest } = await both();
          host.game.menu.pause.playerToggle();
          hostToGuest(host, guest);
          const guestPause = guest.game.menu.pause;
          expect(guestPause.menuOptions).toEqual(['Resume', 'Settings', 'Back to Main Menu']);
          expect(guestPause.isOptionDisabled(0)).toBe(true);
          guest.room.serverLeave(4201);
          guest.game.coop.update(16);
          expect(guestPause.isPaused).toBe(true);
          expect(guestPause.menuOptions).toEqual(['Resume', 'Settings', 'Back to Main Menu']);
          expect(guestPause.isOptionDisabled(0)).toBe(false);
          expect(guestPause.menuOptions[guestPause.selectedOption]).toBe('Resume');
          expect(guestPause.getPanelNote()).toBe('');
          expect(guestPause.playerToggle()).toBe(true);
          expect(guestPause.isPaused).toBe(false);
        });

        it("the guest's Firedog falling ends the game for both; only the host chooses what comes next", async () => {
          const { host, guest } = await both();
          falls(guest);
          expect(guest.game.gameOver).toBe(true);
          guestToHost(host, guest);
          expect(host.game.gameOver).toBe(true);
          host.game.update(16);
          host.game.update(16);
          expect(host.game.menu.gameOver.menuActive).toBe(true);
          expect(host.game.menu.gameOver.menuOptions).toEqual(['Retry', 'Back to Map', 'Settings', 'Back to Main Menu']);
          expect(guest.game.menu.gameOver.menuActive).toBe(true);
          expect(guest.game.menu.gameOver.menuOptions).toEqual(['Settings', 'Back to Main Menu']);
          expect(guest.game.menu.gameOver.getPanelNote()).toBe('Dan chooses what happens next.');
          expect(host.game.menu.gameOver.getPanelNote()).toBe('');

          hostToGuest(host, guest);
          expect(guest.game.coop.flow.asking).toBe(false);
        });

        it("the host's Firedog falling ends the guest's game too", async () => {
          const { host, guest } = await both();
          falls(host);
          hostToGuest(host, guest);
          expect(guest.game.gameOver).toBe(true);
          guest.game.update(16);
          guest.game.update(16);
          expect(guest.game.menu.gameOver.menuActive).toBe(true);
          expect(guest.game.player.currentState.state).toBe('DYING');
        });

        it("the host's Retry starts both games again, and nothing of the old run carries over", async () => {
          const { host, guest } = await both();
          falls(host);
          hostToGuest(host, guest);
          guest.game.update(16);
          guest.game.update(16);
          const oldGuestFiredog = guest.game.player;
          host.game.player.currentState.deathAnimation = true;

          host.game.menu.gameOver.selectedOption = 0;
          host.game.menu.gameOver.handleMenuSelection();
          expect(host.game.gameOver).toBe(false);
          expect(host.game.coop.flow.run).toBe(RUNS_PER_MAP + 1);

          host.room.serverSends(REPORT_MESSAGE, { n: RUNS_PER_MAP, q: 1, c: 5, d: 1 });
          expect([host.game.coins, host.game.gameOver]).toEqual([0, false]);

          hostToGuest(host, guest);
          guest.game.coop.update(16);
          expect(guest.game.gameOver).toBe(false);
          expect(guest.game.menu.gameOver.menuActive).toBe(false);
          expect(guest.game.currentMenu).toBeNull();
          expect(guest.game.player === oldGuestFiredog).toBe(false);
          expect(guest.game.player.x).toBe(guest.game.player.width + 20);
          guest.game.coop.partner.desiredSpeed = 6;
          guest.game.coop.world.progress = null;
          guest.game.update(16);
          expect(guest.game.speed).toBe(0);
          expect(guest.game.player.x).toBe(guest.game.player.width + 20);
          expect(guest.game.coop.flow.run).toBe(RUNS_PER_MAP + 1);
          expect(guest.game.coop.world.waitingForAll).toBe(false);

          guestToHost(host, guest);
          guest.room.sent.length = 0;
          host.room.serverSends(REPORT_MESSAGE, { n: RUNS_PER_MAP + 1, q: 1, c: 5 });
          expect(host.game.coins).toBe(5);
        });

        it("the host's Restart from the pause menu starts both again", async () => {
          const { host, guest } = await both();
          host.game.menu.pause.togglePause();
          hostToGuest(host, guest);
          const oldGuestFiredog = guest.game.player;
          host.game.menu.pause.selectedOption = host.game.menu.pause.menuOptions.indexOf('Restart');
          host.game.menu.pause.handleMenuSelection();
          hostToGuest(host, guest);
          expect([host.game.menu.pause.isPaused, guest.game.menu.pause.isPaused]).toEqual([false, false]);
          expect(guest.game.player === oldGuestFiredog).toBe(false);
          expect(guest.game.coop.flow.run).toBe(RUNS_PER_MAP + 1);
        });

        it("the host going back to the main menu from game over leaves at once, without starting the guest again", async () => {
          const { host, guest } = await both();
          falls(host);
          hostToGuest(host, guest);
          host.game.player.currentState.deathAnimation = true;
          const over = host.game.menu.gameOver;
          over.selectedOption = over.menuOptions.indexOf('Back to Main Menu');
          over.handleMenuSelection();

          host.game.coop.update(SEND_INTERVAL_MS);
          expect(host.game.coop.active).toBe(false);
          expect(sentOf(host.room, WORLD_MESSAGE)).toEqual([]);
        });

        it('when the host leaves, the guest no longer waits for its choice, and nothing starts the run again: the game over goes with the map', async () => {
          const { host, guest } = await both();
          falls(host);
          hostToGuest(host, guest);
          guest.game.update(16);
          guest.game.update(16);
          const over = guest.game.menu.gameOver;
          expect(over.getPanelNote()).toBe('Dan chooses what happens next.');

          guest.room.serverLeave(4201);
          expect(over.menuOptions).toEqual(['Settings', 'Back to Main Menu']);
          expect(over.getPanelNote()).toBe('');
          run(guest.game, RUN_OVER_MS);
          expect([over.menuActive, guest.game.gameOver, guest.game.coop.active]).toEqual([false, false, false]);
        });

        it('a guest paused by the host gets its own pause back when the host leaves, with nothing that starts the run again', async () => {
          const { host, guest } = await both();
          host.game.menu.pause.togglePause();
          hostToGuest(host, guest);
          guest.room.serverLeave(4201);
          expect(guest.game.menu.pause.menuOptions).toEqual(['Resume', 'Settings', 'Back to Main Menu']);
          expect(guest.game.menu.pause.getPanelNote()).toBe('');
          expect(guest.game.menu.pause.isOptionDisabled(0)).toBe(false);
        });
      });

      describe('into the cabin together (the host moves the story on)', () => {
        beforeEach(() => useRealStoryCutscenes(true));
        afterEach(() => useRealStoryCutscenes(false));
        const hostToGuest = (host, guest) => {
          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
        };
        async function both() {
          const host = await started({ asHost: true });
          const guest = await started({ asHost: false });
          hostToGuest(host, guest);
          return { host, guest };
        }
        const atCabin = (game, firedog) => {
          game.cabin.isFullyVisible = true;
          game.cabin.x = 1000;
          firedog.x = 1000 + 300;
        };
        const typeOut = (scene) => { scene.textIndex = scene.dialogue[scene.dialogueIndex].dialogue.length; };

        it("the guest's Firedog at the door takes both games in, with the cabin's rewards on both", async () => {
          const { host, guest } = await both();
          host.game.coins = 12;
          hostToGuest(host, guest);
          guest.game.coop.world.playhead = () => Infinity;
          guest.game.update(16);
          expect(guest.game.coins).toBe(12);
          const credit = [host.game.creditCoins, guest.game.creditCoins];

          atCabin(guest.game, guest.game.player);
          guest.game.update(16);
          expect(guest.game.cutsceneActive).toBe(false);

          atCabin(host.game, host.game.coop.partner);
          host.game.update(16);
          expect(host.game.isEndCutscene).toBe(true);
          hostToGuest(host, guest);
          expect(guest.game.cutsceneActive).toBe(true);
          expect(guest.game.isEndCutscene).toBe(true);
          expect(guest.game.currentCutscene.constructor.name).toBe(host.game.currentCutscene.constructor.name);
          expect(host.game.creditCoins - credit[0]).toBe(12);
          expect(guest.game.creditCoins - credit[1]).toBe(12);
          expect(guest.game.map2Unlocked).toBe(true);
          expect(guest.game.saveGameState).toHaveBeenCalled();
          guest.game.coop.update(16);
          expect(guest.game.coop.active).toBe(true);
        });

        it('only the host moves the story on: the guest shows the same line, and ends with it', async () => {
          const { host, guest } = await both();
          atCabin(host.game, host.game.player);
          host.game.update(16);
          hostToGuest(host, guest);
          const hs = host.game.currentCutscene;
          const gs = guest.game.currentCutscene;

          guest.game.fadingIn = false;
          gs.handleKeyDown({ key: 'Enter' });
          gs.handleLeftClick({ button: 0 });
          gs.handleKeyDown({ key: 'Tab' });
          expect([gs.dialogueIndex, !!gs.finished]).toEqual([0, false]);

          hs.textIndex = 7;
          hostToGuest(host, guest);
          expect(gs.textIndex).toBe(7);

          const enters = jest.spyOn(gs, 'enterOrLeftClick');
          for (let i = 0; i < 3; i++) {
            typeOut(hs);
            hs.enterOrLeftClick();
            hostToGuest(host, guest);
          }
          expect([hs.dialogueIndex, gs.dialogueIndex]).toEqual([3, 3]);
          expect(enters).toHaveBeenCalledTimes(3);

          hs.skip();
          hostToGuest(host, guest);
          expect(gs.finished).toBe(true);
          await new Promise((resolve) => setTimeout(resolve, 600));
          expect([host.game.cutsceneActive, guest.game.cutsceneActive]).toEqual([false, false]);
          expect([host.game.gameState, guest.game.gameState]).toEqual([GameState.MENU, GameState.MENU]);
          expect(host.game.currentMenu === host.game.menu.forestMap).toBe(true);
          expect(guest.game.currentMenu === guest.game.menu.forestMap).toBe(true);
        });

        it("the guest's own Enter, click or Tab says that only the host moves the story on: one notice however often, none on the host's game, gone at the map screen", async () => {
          const { host, guest } = await both();
          atCabin(host.game, host.game.player);
          host.game.update(16);
          hostToGuest(host, guest);
          const hs = host.game.currentCutscene;
          const gs = guest.game.currentCutscene;
          const noticesOf = (game) => game.coop.notices.map((n) => n.text);
          const SAID = 'Only Dan can continue or skip the cutscene.';
          guest.game.fadingIn = false;

          gs.handleKeyDown({ key: 'ArrowRight' });
          expect(noticesOf(guest.game)).toEqual([]);
          gs.handleKeyDown({ key: 'Enter' });
          expect(noticesOf(guest.game)).toEqual([SAID]);
          gs.handleKeyDown({ key: 'Enter' });
          gs.handleLeftClick({ button: 0 });
          gs.handleKeyDown({ key: 'Tab' });
          expect(noticesOf(guest.game)).toEqual([SAID]);
          expect([gs.dialogueIndex, !!gs.finished]).toEqual([0, false]);

          Object.assign(host.game, { fadingIn: false, enterDuringBackgroundTransition: true, waitForFadeInOpacity: false });
          typeOut(hs);
          hs.handleKeyDown({ key: 'Enter' });
          expect(hs.dialogueIndex).toBe(1);
          expect(noticesOf(host.game)).toEqual([]);

          guest.game.coop.notices[0].markedForDeletion = true;
          guest.game.coop.update(16);
          expect(noticesOf(guest.game)).toEqual([]);
          gs.handleLeftClick({ button: 0 });
          expect(noticesOf(guest.game)).toEqual([SAID]);

          hs.skip();
          hostToGuest(host, guest);
          await new Promise((resolve) => setTimeout(resolve, 600));
          expect(guest.game.currentMenu === guest.game.menu.forestMap).toBe(true);
          expect(noticesOf(guest.game)).toEqual([]);
        });

        it("the host's last Enter ends the guest's cutscene the same way", async () => {
          const { host, guest } = await both();
          atCabin(host.game, host.game.player);
          host.game.update(16);
          hostToGuest(host, guest);
          const hs = host.game.currentCutscene;
          const gs = guest.game.currentCutscene;
          hs.jumpToDialogue(hs.dialogue.length - 1);
          hostToGuest(host, guest);
          expect(gs.dialogueIndex).toBe(gs.dialogue.length - 1);
          typeOut(hs);
          hs.enterOrLeftClick();
          const skip = jest.spyOn(gs, 'skip');
          hostToGuest(host, guest);
          expect(gs.finished).toBe(true);
          expect(skip).not.toHaveBeenCalled();
        });

        it("the guest's Firedog falling just as the host's reaches the cabin: both go in all the same", async () => {
          const { host, guest } = await both();
          guest.game.player.lives = 0;
          guest.game.update(16);
          guest.game.update(16);
          expect(guest.game.menu.gameOver.menuActive).toBe(true);
          atCabin(host.game, host.game.player);
          host.game.update(16);

          guest.game.coop.update(SEND_INTERVAL_MS);
          pass(guest, host, REPORT_MESSAGE);
          expect(host.game.gameOver).toBe(false);

          hostToGuest(host, guest);
          expect(guest.game.gameOver).toBe(false);
          expect(guest.game.menu.gameOver.menuActive).toBe(false);
          expect([guest.game.cutsceneActive, guest.game.isEndCutscene]).toEqual([true, true]);
          expect(guest.game.gameState).toBe(GameState.CUTSCENE);
        });

        it("the host starting the cutscene again (pause, Restart) starts the guest's again", async () => {
          const { host, guest } = await both();
          atCabin(host.game, host.game.player);
          host.game.update(16);
          hostToGuest(host, guest);
          const first = guest.game.currentCutscene;

          host.game.menu.pause.togglePause();
          hostToGuest(host, guest);
          expect(guest.game.menu.pause.isPaused).toBe(true);
          const pause = host.game.menu.pause;
          pause.selectedOption = pause.menuOptions.indexOf('Restart');
          pause.handleMenuSelection();
          hostToGuest(host, guest);
          expect(guest.game.currentCutscene === first).toBe(false);
          expect(guest.game.currentCutscene.constructor.name).toBe(first.constructor.name);
          expect(guest.game.menu.pause.isPaused).toBe(false);
          expect(guest.game.cutsceneActive).toBe(true);
        });
      });

      describe('the records of a map played together', () => {
        const hostToGuest = (host, guest) => {
          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
        };
        async function both() {
          const host = await started({ asHost: true });
          const guest = await started({ asHost: false });
          hostToGuest(host, guest);
          return { host, guest };
        }

        it("the host's clear time goes in both players' co-op records, the same to the ms, in neither's solo ones", async () => {
          const { host, guest } = await both();
          host.game.coins = Number(host.game.winningCoins) || 0;
          hostToGuest(host, guest);
          guest.game.coop.world.playhead = () => Infinity;
          guest.game.update(16);

          for (const game of [host.game, guest.game]) {
            game.cabin.isFullyVisible = true;
            game.cabin.x = 1000;
          }
          host.game.time = 65432.6;
          host.game.update(16);
          guest.game.update(16);
          expect(host.game.coopRecords.Map1.clearMs).toBe(65432);
          expect(guest.game.coopRecords.Map1.clearMs).toBeNull();

          hostToGuest(host, guest);
          hostToGuest(host, guest);
          expect(guest.game.coopRecords.Map1.clearMs).toBe(65432);
          expect([host.game.records.Map1.clearMs, guest.game.records.Map1.clearMs]).toEqual([null, null]);
          for (const game of [host.game, guest.game]) {
            expect(game._pendingClearToast[0]).toEqual([{ text: 'NEW CO-OP RECORD!', fill: 'yellow' }]);
          }
          expect(guest.game.saveGameState).toHaveBeenCalled();
        });

        it("the host's boss time too, once the boss falls; the guest's game takes none of its own", async () => {
          const { host, guest } = await both();
          host.game.coins = Number(host.game.winningCoins) || 0;
          host.game.bossManager.bossTime = 4321.9;
          host.game.bossManager.onBossDefeated('elyvorg');
          guest.game.bossManager.bossTime = 5000;
          guest.game.bossManager.onBossDefeated('elyvorg');
          expect(guest.game.coopRecords.Map1.bossMs).toBeNull();

          hostToGuest(host, guest);
          expect(host.game.coopRecords.Map1.bossMs).toBe(4321);
          expect(guest.game.coopRecords.Map1.bossMs).toBe(4321);
          expect([host.game.records.Map1.bossMs, guest.game.records.Map1.bossMs]).toEqual([null, null]);
        });

        it('a slower time leaves the co-op record on both', async () => {
          const { host, guest } = await both();
          host.game.coopRecords.Map1.clearMs = 50000;
          guest.game.coopRecords.Map1.clearMs = 50000;
          host.game.coins = Number(host.game.winningCoins) || 0;
          host.game.cabin.isFullyVisible = true;
          host.game.cabin.x = 1000;
          host.game.time = 60000;
          host.game.update(16);
          hostToGuest(host, guest);
          expect([host.game.coopRecords.Map1.clearMs, guest.game.coopRecords.Map1.clearMs]).toEqual([50000, 50000]);
          expect(guest.game._pendingClearToast).toBeNull();
        });
      });

      describe('talking to Penguini together (the host moves the talk on)', () => {
        const hostToGuest = (host, guest) => {
          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
        };
        const guestToHost = (host, guest) => {
          guest.game.coop.update(SEND_INTERVAL_MS);
          pass(guest, host, REPORT_MESSAGE);
        };
        async function atPenguini(coins) {
          const host = await started({ asHost: true });
          const guest = await started({ asHost: false });
          host.game.coins = coins;
          hostToGuest(host, guest);
          guest.game.coop.world.playhead = () => Infinity;
          guest.game.update(16);
          for (const game of [host.game, guest.game]) {
            game.penguinAppeared = true;
            game.talkToPenguin = true;
            game.penguini.x = 1200;
            game.player.x = game.penguini.x + 10 - game.player.width;
          }
          return { host, guest };
        }
        const typeOut = (scene) => { scene.textIndex = scene.dialogue[scene.dialogueIndex].dialogue.length; };
        const hostTalksTo = (host, guest, says) => {
          const hs = host.game.currentCutscene;
          while (!hs.dialogue[hs.dialogueIndex].dialogue.includes(says)) {
            typeOut(hs);
            hs.enterOrLeftClick();
            hostToGuest(host, guest);
          }
        };

        it("the guest's Enter at Penguini starts the talk for both, with the same words; the guest's own keys do nothing", async () => {
          const { host, guest } = await atPenguini(50);
          guest.game.enterToTalkToPenguin = true;
          guest.game.update(16);
          expect(guest.game.cutsceneActive).toBe(false);

          guestToHost(host, guest);
          host.game.update(16);
          expect(host.game.cutsceneActive).toBe(true);
          hostToGuest(host, guest);
          const [hs, gs] = [host.game.currentCutscene, guest.game.currentCutscene];
          expect(guest.game.cutsceneActive).toBe(true);
          expect(gs.constructor.name).toBe(hs.constructor.name);
          expect(gs.dialogue.map((d) => d.dialogue)).toEqual(hs.dialogue.map((d) => d.dialogue));
          expect(guest.game.gameState).toBe(GameState.GAMEPLAY);

          gs.handleKeyDown({ key: 'Enter' });
          gs.handleKeyDown({ key: 'Tab' });
          gs.handleLeftClick();
          expect([gs.dialogueIndex, gs.textIndex]).toEqual([0, 0]);

          typeOut(hs);
          hs.enterOrLeftClick();
          hostToGuest(host, guest);
          expect(gs.dialogueIndex).toBe(1);
        });

        it("the coins go once, from the host's game, and both show what is left", async () => {
          const host0 = await started({ asHost: true });
          const winning = host0.game.winningCoins;
          const { host, guest } = await atPenguini(winning + 7);
          host.game.enterToTalkToPenguin = true;
          host.game.update(16);
          hostToGuest(host, guest);
          expect(guest.game.currentCutscene.playerCoins).toBe(winning + 7);

          hostTalksTo(host, guest, "That's good enough, give me that!");
          const hs = host.game.currentCutscene;
          typeOut(hs);
          hs.enterOrLeftClick();
          expect(host.game.coins).toBe(7);
          const minus = (game) => game.floatingMessages.filter((m) => m.value === `-${winning}`).length;
          expect(minus(host.game)).toBe(1);
          hostToGuest(host, guest);
          guest.game.update(16);
          expect(guest.game.coins).toBe(7);
          expect(minus(guest.game)).toBe(1);
          guestToHost(host, guest);
          host.game.update(16);
          expect(host.game.coins).toBe(7);
        });

        it("the host's Tab skips both to Penguini's look in the pockets", async () => {
          const { host, guest } = await atPenguini(50);
          host.game.enterToTalkToPenguin = true;
          host.game.update(16);
          hostToGuest(host, guest);
          const [hs, gs] = [host.game.currentCutscene, guest.game.currentCutscene];
          const hostFade = jest.spyOn(hs, 'transitionWithBg');
          const guestFade = jest.spyOn(gs, 'transitionWithBg');
          hs.handleKeyDown({ key: 'Tab' });
          expect(hs.dialogueIndex).toBeGreaterThan(1);
          hostToGuest(host, guest);
          expect(gs.dialogueIndex).toBe(hs.dialogueIndex);
          hostToGuest(host, guest);
          expect([hostFade.mock.calls.length, guestFade.mock.calls.length]).toEqual([1, 1]);
          expect(guestFade.mock.calls[0][0]).toMatchObject({ fadeIn: 200, blackDuration: 300, fadeOut: 200 });
        });

        it("too few coins: the talk ends in game over on both, and the host's Retry starts both again", async () => {
          const { host, guest } = await atPenguini(3);
          host.game.enterToTalkToPenguin = true;
          host.game.update(16);
          hostToGuest(host, guest);
          const hs = host.game.currentCutscene;
          while (hs.dialogueIndex < hs.dialogue.length - 1) {
            typeOut(hs);
            hs.enterOrLeftClick();
            hostToGuest(host, guest);
          }
          typeOut(hs);
          hs.enterOrLeftClick();
          hostToGuest(host, guest);
          expect([host.game.cutsceneActive, guest.game.cutsceneActive]).toEqual([false, false]);
          expect([host.game.talkToPenguin, guest.game.talkToPenguin]).toEqual([false, false]);
          await new Promise((resolve) => setTimeout(resolve, 40));
          expect(host.game.menu.gameOver.menuActive).toBe(true);
          expect(guest.game.menu.gameOver.menuActive).toBe(true);
          expect(guest.game.menu.gameOver.menuOptions).toEqual(['Settings', 'Back to Main Menu']);
          expect(guest.game.menu.gameOver.title).toBe("You don't have enough coins!");

          const over = host.game.menu.gameOver;
          over.selectedOption = over.menuOptions.indexOf('Retry');
          over.handleMenuSelection();
          hostToGuest(host, guest);
          expect([host.game.menu.gameOver.menuActive, guest.game.menu.gameOver.menuActive]).toEqual([false, false]);
          expect(guest.game.coop.flow.run).toBe(RUNS_PER_MAP + 1);
          expect([host.game.talkToPenguinOneTimeOnly, guest.game.talkToPenguinOneTimeOnly]).toEqual([true, true]);
          expect(guest.game.coins).toBe(host.game.coins);
        });
      });

      describe('the other player gone, at any moment: the run is over for both', () => {
        const hostToGuest = (host, guest) => {
          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
        };
        const guestToHost = (host, guest) => {
          guest.game.coop.update(SEND_INTERVAL_MS);
          pass(guest, host, REPORT_MESSAGE);
        };
        const firedogs = (host, guest) => {
          host.game.coop.update(SEND_INTERVAL_MS);
          guest.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, PEER_MESSAGE);
          pass(guest, host, PEER_MESSAGE);
        };
        async function both() {
          const host = await started({ asHost: true });
          const guest = await started({ asHost: false });
          hostToGuest(host, guest);
          return { host, guest };
        }
        const typeOut = (scene) => { scene.textIndex = scene.dialogue[scene.dialogueIndex].dialogue.length; };
        const noticesOf = (game) => game.coop.notices.map((n) => n.text);
        const HOST_LEADS = 'Only Dan can continue or skip the cutscene.';
        const hostLeaves = (guest) => guest.room.serverLeave(4201);
        const guestLeaves = (host) => guestGone(host.room);
        const presses = (scene) => {
          expect(typeof scene._wrappedKeyDown).toBe('function');
          scene._wrappedKeyDown({ key: 'Enter', preventDefault: jest.fn() });
          scene._wrappedKeyDown({ key: 'Tab', preventDefault: jest.fn() });
          scene._wrappedLeftClick({ button: 0 });
        };

        it("the guest's connection drops: the host is told it was lost; its lobby stays open for someone else", async () => {
          const { host } = await both();
          host.room.serverSends(PLAYER_LOST_MESSAGE, { id: 'guest' });
          guestLeaves(host);

          expect(noticesOf(host.game)).toEqual([runOverText('Lost the connection to Ember.')]);
          expect(host.game.players).toHaveLength(1);
          expect(host.game.coop.runOver).toBe(true);
          run(host.game, RUN_OVER_MS);
          expect(host.game.coop.active).toBe(false);
          expect(host.room.leave).not.toHaveBeenCalled();
          expect(host.game.net.inLobby).toBe(true);
          expect(host.game.multiplayerNotice).toEqual({ text: 'Lost the connection to Ember.', tone: 'info' });
        });

        it("the host's connection drops: the guest is told it was lost", async () => {
          const { guest } = await both();
          guest.room.serverLeave(4202);
          expect(noticesOf(guest.game)).toEqual([runOverText('Lost the connection to Dan.')]);
          run(guest.game, RUN_OVER_MS);
          expect(guest.game.coop.active).toBe(false);
          expect(guest.game.multiplayerNotice).toEqual({ text: 'Lost the connection to Dan.', tone: 'info' });
        });

        it("nothing from the other game for a moment: this one says it is waiting, until it hears from it", async () => {
          const { host, guest } = await both();
          firedogs(host, guest);
          host.game.coop.update(STALL_MS - 1);
          expect(host.game.coop.waitingFor).toBeNull();
          host.game.coop.update(2);
          expect(host.game.coop.waitingFor).toBe('Ember');
          expect(noticesOf(host.game)).toEqual(['Waiting for Ember']);
          expect(host.game.players).toHaveLength(2);

          guest.game.coop.update(SEND_INTERVAL_MS);
          pass(guest, host, PEER_MESSAGE);
          expect(host.game.coop.waitingFor).toBeNull();
          host.game.coop.update(300);
          expect(noticesOf(host.game)).toEqual([]);

          guest.game.coop.update(STALL_MS);
          expect(guest.game.coop.waitingFor).toBe('Dan');
          hostToGuest(host, guest);
          expect(guest.game.coop.waitingFor).toBeNull();
        });

        it("nothing for SILENT_GIVE_UP_MS (both connections up): the other player is taken for lost and the run is over; the host's game takes the guest out of its lobby, the guest's leaves it", async () => {
          const { host, guest } = await both();
          host.room.serverState(bothReady({ phase: 'playing' }));
          firedogs(host, guest);
          for (let t = 0; t < SILENT_GIVE_UP_MS - 100; t += 100) host.game.coop.update(100);
          expect(host.game.players).toHaveLength(2);
          host.room.sent.length = 0;

          host.game.coop.update(200);
          expect(host.game.players).toHaveLength(1);
          expect(host.game.coop.waitingFor).toBeNull();
          expect(noticesOf(host.game)).toEqual([runOverText('Lost the connection to Ember.')]);
          expect(host.room.sent.filter(([type]) => type === DROP_MESSAGE)).toHaveLength(1);
          expect(host.room.leave).not.toHaveBeenCalled();
          run(host.game, RUN_OVER_MS);
          expect(host.game.coop.active).toBe(false);
          expect(host.game.net.inLobby).toBe(true);

          for (let t = 0; t <= SILENT_GIVE_UP_MS; t += 100) guest.game.coop.update(100);
          expect(noticesOf(guest.game)).toEqual([runOverText('Lost the connection to Dan.')]);
          expect(guest.room.leave).toHaveBeenCalled();
          run(guest.game, RUN_OVER_MS);
          expect(guest.game.coop.active).toBe(false);
          expect(guest.game.multiplayerNotice).toEqual({ text: 'Lost the connection to Dan.', tone: 'info' });
        });

        it("once the run is over here, nothing late from the other game counts (each gave up on the other, the server yet to say so): the world stays as it was shown", async () => {
          const { host, guest } = await both();
          host.room.serverState(bothReady({ phase: 'playing' }));
          const real = soldier(host.game, 900);
          host.game.enemies.push(real);
          hostToGuest(host, guest);
          guest.game.coop.world.playhead = () => Infinity;
          guest.game.update(16);
          const copy = guest.game.enemies.find((enemy) => enemy instanceof MeatSoldier);
          expect(copy.x).toBe(900);
          copy.lives -= 1;
          guest.game.update(16);
          guest.game.coop.update(SEND_INTERVAL_MS);
          const reports = sentOf(guest.room, REPORT_MESSAGE);
          expect(reports.length).toBeGreaterThan(0);
          real.x = 1200;
          host.game.coins = 9;
          host.game.coop.update(SEND_INTERVAL_MS);
          const worlds = sentOf(host.room, WORLD_MESSAGE);
          expect(worlds.length).toBeGreaterThan(0);

          guest.room.leave = jest.fn(async () => 4000);
          for (let t = 0; t <= SILENT_GIVE_UP_MS; t += 100) {
            host.game.coop.update(100);
            guest.game.coop.update(100);
          }
          expect([host.game.coop.runOver, guest.game.coop.runOver]).toEqual([true, true]);
          const coins = guest.game.coins;
          const hostWorld = jest.spyOn(host.game.coop.world, 'receive');
          const guestWorld = jest.spyOn(guest.game.coop.world, 'receive');
          for (const message of reports) host.room.serverSends(REPORT_MESSAGE, JSON.parse(JSON.stringify(message)));
          for (const message of worlds) guest.room.serverSends(WORLD_MESSAGE, JSON.parse(JSON.stringify(message)));
          guest.game.coop.update(16);
          expect(hostWorld).not.toHaveBeenCalled();
          expect(guestWorld).not.toHaveBeenCalled();
          expect(real.lives).toBe(3);
          expect([copy.x, guest.game.coins]).toEqual([900, coins]);
        });

        it('a game that is itself paused or in a cutscene still hears the other, and is not given up on', async () => {
          const { host, guest } = await both();
          host.game.menu.pause.togglePause();
          for (let t = 0; t < SILENT_GIVE_UP_MS * 2; t += 100) {
            host.game.coop.update(100);
            if (t % 500 === 0) firedogs(host, guest);
          }
          expect(host.game.players).toHaveLength(2);
          expect(host.game.coop.waitingFor).toBeNull();
        });

        it("the game over the guest's fall made, and the guest gone: nothing starts the run again, and the game over goes with the map", async () => {
          const { host, guest } = await both();
          guest.game.player.lives = 0;
          guest.game.update(16);
          guest.game.update(16);
          guestToHost(host, guest);
          expect(host.game.gameOver).toBe(true);
          host.game.update(16);
          host.game.update(16);
          const over = host.game.menu.gameOver;
          expect(over.menuActive).toBe(true);

          guestLeaves(host);
          expect(over.menuOptions).toEqual(['Settings', 'Back to Main Menu']);
          run(host.game, RUN_OVER_MS);
          expect([over.menuActive, host.game.gameOver, host.game.coop.active]).toEqual([false, false, false]);
        });

        describe('in the middle of a cutscene', () => {
          beforeEach(() => useRealStoryCutscenes(true));
          afterEach(() => useRealStoryCutscenes(false));

          it("the map's story, the host gone: it stands still under the notice (nothing moves it on, no \"Tab to skip\"), and goes with the map", async () => {
            const host = await onMapScreen({ asHost: true });
            const guest = await onMapScreen({ asHost: false });
            play(host.room);
            play(guest.room);
            const gs = guest.game.currentCutscene;
            guest.game.fadingIn = false;
            typeOut(gs);
            presses(gs);
            expect(noticesOf(guest.game)).toEqual([HOST_LEADS]);

            hostLeaves(guest);
            expect(noticesOf(guest.game)).toEqual([runOverText('Dan left the game.')]);
            expect(guest.game.coop.followsHost).toBe(false);
            gs.isEnterPressed = false;
            presses(gs);
            expect([gs.dialogueIndex, !!gs.finished]).toEqual([0, false]);
            expect(noticesOf(guest.game)).toEqual([runOverText('Dan left the game.')]);
            gs.reminderImageStartTime = performance.now();
            const context = { drawImage: jest.fn() };
            gs.drawReminder(context);
            expect(context.drawImage).not.toHaveBeenCalled();

            run(guest.game, RUN_OVER_MS);
            expect([guest.game.cutsceneActive, guest.game.currentCutscene, guest.game.coop.active]).toEqual([false, null, false]);
            expect(guest.game.multiplayerNotice).toEqual({ text: 'Dan left the game.', tone: 'info' });
          });

          it("the map's story: the guest's own Enter, click or Tab says that only the host moves it on (its fading out with the story: hostLeads.test.js)", async () => {
            const host = await onMapScreen({ asHost: true });
            const guest = await onMapScreen({ asHost: false });
            play(host.room);
            play(guest.room);
            hostToGuest(host, guest);
            const [hs, gs] = [host.game.currentCutscene, guest.game.currentCutscene];
            guest.game.fadingIn = false;

            gs.handleKeyDown({ key: 'Tab' });
            gs.handleKeyDown({ key: 'Enter' });
            gs.handleLeftClick({ button: 0 });
            expect(noticesOf(guest.game)).toEqual([HOST_LEADS]);
            expect([gs.dialogueIndex, !!gs.finished]).toEqual([0, false]);
            expect(noticesOf(host.game)).toEqual([]);

            hs.skip();
            hostToGuest(host, guest);
            for (let i = 0; i < 40 && guest.game.cutsceneActive; i++) await new Promise((resolve) => setTimeout(resolve, 50));
            expect([host.game.cutsceneActive, guest.game.cutsceneActive]).toEqual([false, false]);
            expect(noticesOf(guest.game)).toEqual([HOST_LEADS]);
          });

          it("the host gone while the guest is told so: that notice makes way for the one saying the run is over", async () => {
            const guest = await onMapScreen({ asHost: false });
            play(guest.room);
            const gs = guest.game.currentCutscene;
            guest.game.fadingIn = false;
            gs.handleKeyDown({ key: 'Enter' });
            expect(noticesOf(guest.game)).toEqual([HOST_LEADS]);

            hostLeaves(guest);
            expect(noticesOf(guest.game)).toEqual([runOverText('Dan left the game.')]);
          });

          it("while the guest's game waits for the host, the waiting notice says why nothing moves: it takes the other's place, and presses add none", async () => {
            const host = await onMapScreen({ asHost: true });
            const guest = await onMapScreen({ asHost: false });
            play(host.room);
            play(guest.room);
            hostToGuest(host, guest);
            const gs = guest.game.currentCutscene;
            guest.game.fadingIn = false;
            gs.handleKeyDown({ key: 'Enter' });
            expect(noticesOf(guest.game)).toEqual([HOST_LEADS]);

            guest.game.coop.update(STALL_MS);
            expect(noticesOf(guest.game)).toEqual(['Waiting for Dan']);
            gs.handleKeyDown({ key: 'Enter' });
            gs.handleKeyDown({ key: 'Tab' });
            gs.handleLeftClick({ button: 0 });
            expect(noticesOf(guest.game)).toEqual(['Waiting for Dan']);
          });

          it("the end cutscene, the host gone: the map was won, so its rewards stay; the story stands still, and the game goes back with them announced", async () => {
            const { host, guest } = await both();
            host.game.cabin.isFullyVisible = true;
            host.game.cabin.x = 1000;
            host.game.player.x = 1300;
            host.game.update(16);
            hostToGuest(host, guest);
            const gs = guest.game.currentCutscene;
            expect(guest.game.isEndCutscene).toBe(true);
            const announce = jest.spyOn(guest.game, 'announceEndCutsceneRewards');

            hostLeaves(guest);
            guest.game.fadingIn = false;
            typeOut(gs);
            presses(gs);
            expect(gs.dialogueIndex).toBe(0);

            run(guest.game, RUN_OVER_MS);
            expect([guest.game.cutsceneActive, guest.game.isEndCutscene, guest.game.coop.active]).toEqual([false, false, false]);
            expect(announce).toHaveBeenCalledWith({ delayMs: 450 });
            expect(guest.game.currentMenu === guest.game.menu.forestMap).toBe(false);
            expect(guest.game.multiplayerNotice).toEqual({ text: 'Dan left the game.', tone: 'info' });
          });

          it("the end cutscene ending in that moment (the host's Tab from just before): back at once, its rewards announced, the lobby kept", async () => {
            const { host } = await both();
            host.game.cabin.isFullyVisible = true;
            host.game.cabin.x = 1000;
            host.game.player.x = 1300;
            host.game.update(16);
            const hs = host.game.currentCutscene;
            expect(host.game.isEndCutscene).toBe(true);
            const announce = jest.spyOn(host.game, 'announceEndCutsceneRewards');

            hs.skip();
            guestLeaves(host);
            expect(host.game.coop.runOver).toBe(true);
            await new Promise((resolve) => setTimeout(resolve, 600));
            expect([host.game.coop.runOver, host.game.coop.active, host.game.cutsceneActive]).toEqual([false, false, false]);
            expect(announce).toHaveBeenCalledTimes(1);
            expect(host.game.currentMenu === host.game.menu.forestMap).toBe(false);
            expect(host.game.net.inLobby).toBe(true);
            expect(host.game.multiplayerNotice).toEqual({ text: 'Ember left the game.', tone: 'info' });
          });
        });

        describe('with a boss (Glacikal, Bonus Map 1: its talks are the real ones in this file)', () => {
          async function atTheBoss() {
            const host = await started({ asHost: true, mapId: 'BonusMap1' });
            const guest = await started({ asHost: false, mapId: 'BonusMap1' });
            const hg = host.game;
            hg.coins = 999;
            hg.background.totalDistanceTraveled = 999;
            hg.enemies.length = 0;
            hg.powerUps.length = 0;
            hg.powerDowns.length = 0;
            expect(hg.bossManager.spawnBossIfNeeded()).toBe(true);
            hg.boss.isVisible = true;
            hostToGuest(host, guest);
            guest.game.coop.world.playhead = () => Infinity;
            guest.game.update(16);
            return { host, guest };
          }
          const talkBegins = (host, guest) => {
            for (const p of host.game.players) p.x = 0;
            host.game._checkBossCutscenes();
            expect(host.game.cutsceneActive).toBe(true);
            hostToGuest(host, guest);
            guest.game.update(16);
            hostToGuest(host, guest);
            expect(guest.game.cutsceneActive).toBe(true);
            expect(guest.game.boss.talkToBoss).toBe(true);
          };

          it("the guest's own Enter, click or Tab in the talk says that only the host moves it on (nothing else happens)", async () => {
            const { host, guest } = await atTheBoss();
            talkBegins(host, guest);
            const talk = guest.game.currentCutscene;
            talk.handleKeyDown({ key: 'Tab', preventDefault: jest.fn() });
            talk.handleKeyDown({ key: 'Enter' });
            talk.handleLeftClick();
            expect(noticesOf(guest.game)).toEqual([HOST_LEADS]);
            expect([talk.dialogueIndex, !!talk.finished, guest.game.boss.inFight]).toEqual([0, false, false]);
            expect(noticesOf(host.game)).toEqual([]);
          });

          it("the host gone mid-talk: the talk stands still under the notice, nothing moves it on, and it goes with the map", async () => {
            const { host, guest } = await atTheBoss();
            talkBegins(host, guest);
            const talk = guest.game.currentCutscene;

            hostLeaves(guest);
            expect(noticesOf(guest.game)).toEqual([runOverText('Dan left the game.')]);
            expect([guest.game.cutsceneActive, !!talk.finished]).toEqual([true, false]);
            typeOut(talk);
            presses(talk);
            expect([talk.dialogueIndex, !!talk.finished, guest.game.boss.inFight]).toEqual([0, false, false]);

            run(guest.game, RUN_OVER_MS);
            expect([guest.game.cutsceneActive, guest.game.coop.active]).toEqual([false, false]);
            expect(guest.game.boss).toMatchObject({ id: null, spawned: false, talkToBoss: false, inFight: false });
            expect(guest.game.enemies).toEqual([]);
          });

          it("the host gone just as the fight was to begin (its fade): no fight begins on the guest's game", async () => {
            jest.useFakeTimers();
            try {
              const { host, guest } = await atTheBoss();
              talkBegins(host, guest);
              const talk = guest.game.currentCutscene;
              talk.startBossFight(guest.game.boss);
              hostLeaves(guest);
              const theme = jest.spyOn(guest.game.audioHandler.mapSoundtrack, 'playSound');
              jest.advanceTimersByTime(3500);
              expect(guest.game.boss.inFight).toBe(false);
              expect(theme).not.toHaveBeenCalledWith('glacikalBattleTheme', true);
            } finally {
              jest.useRealTimers();
            }
          });

          it("the guest gone mid-talk: the host's talk stands still too, and no fight begins", async () => {
            const { host, guest } = await atTheBoss();
            talkBegins(host, guest);
            guestLeaves(host);
            const talk = host.game.currentCutscene;
            expect([host.game.cutsceneActive, host.game.coop.runOver]).toEqual([true, true]);
            talk.jumpToDialogue(talk.dialogue.length - 1);
            typeOut(talk);
            jest.useFakeTimers();
            try {
              presses(talk);
              jest.advanceTimersByTime(3500);
            } finally {
              jest.useRealTimers();
            }
            expect(host.game.boss.inFight).toBe(false);
            run(host.game, RUN_OVER_MS);
            expect([host.game.cutsceneActive, host.game.coop.active, host.game.boss.inFight]).toEqual([false, false, false]);
          });
        });

        it("Penguini's talk, the host gone: it stands still under the notice, nothing moves it on, no coins go, and it goes with the map", async () => {
          const host0 = await started({ asHost: true });
          const winning = host0.game.winningCoins;
          const host = await started({ asHost: true });
          const guest = await started({ asHost: false });
          host.game.coins = winning + 7;
          hostToGuest(host, guest);
          guest.game.coop.world.playhead = () => Infinity;
          guest.game.update(16);
          for (const game of [host.game, guest.game]) {
            game.penguinAppeared = true;
            game.talkToPenguin = true;
            game.penguini.x = 1200;
            game.player.x = game.penguini.x + 10 - game.player.width;
          }
          host.game.enterToTalkToPenguin = true;
          host.game.update(16);
          hostToGuest(host, guest);
          const gs = guest.game.currentCutscene;
          expect(guest.game.talkToPenguin && guest.game.cutsceneActive).toBe(true);

          hostLeaves(guest);
          expect(noticesOf(guest.game)).toEqual([runOverText('Dan left the game.')]);
          typeOut(gs);
          presses(gs);
          expect([gs.dialogueIndex, guest.game.coins]).toEqual([0, winning + 7]);

          run(guest.game, RUN_OVER_MS);
          expect([guest.game.cutsceneActive, guest.game.talkToPenguin, guest.game.coop.active]).toEqual([false, false, false]);
        });

        it("Penguini's talk: the guest's own Enter, click or Tab says that only the host moves it on (nothing else happens)", async () => {
          const host = await started({ asHost: true });
          const guest = await started({ asHost: false });
          hostToGuest(host, guest);
          guest.game.coop.world.playhead = () => Infinity;
          guest.game.update(16);
          for (const game of [host.game, guest.game]) {
            game.penguinAppeared = true;
            game.talkToPenguin = true;
            game.penguini.x = 1200;
            game.player.x = game.penguini.x + 10 - game.player.width;
          }
          host.game.enterToTalkToPenguin = true;
          host.game.update(16);
          hostToGuest(host, guest);
          const gs = guest.game.currentCutscene;
          expect(guest.game.talkToPenguin && guest.game.cutsceneActive).toBe(true);

          gs.handleKeyDown({ key: 'Tab' });
          gs.handleKeyDown({ key: 'Enter' });
          gs.handleLeftClick({ button: 0 });
          expect(noticesOf(guest.game)).toEqual([HOST_LEADS]);
          expect([gs.dialogueIndex, !!gs.finished]).toEqual([0, false]);
          expect(noticesOf(host.game)).toEqual([]);
        });
      });

      describe('a connection that drops, and comes back', () => {
        const hostToGuest = (host, guest) => {
          host.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, WORLD_MESSAGE);
        };
        const firedogs = (host, guest) => {
          host.game.coop.update(SEND_INTERVAL_MS);
          guest.game.coop.update(SEND_INTERVAL_MS);
          pass(host, guest, PEER_MESSAGE);
          pass(guest, host, PEER_MESSAGE);
        };
        const noticesOf = (game) => game.coop.notices.map((n) => n.text);
        const plays = (game) => {
          const update = jest.spyOn(game.player, 'update');
          game.update(16);
          const played = update.mock.calls.length > 0;
          update.mockRestore();
          return played;
        };
        const stateNow = ({ phase = 'playing', round = 1, mapId = 'Map1', cleared = false, away = null } = {}) => lobbyState({
          host: { name: 'Dan', ready: true, look: LOOKS.host, away: away === 'host' },
          guest: { name: 'Ember', ready: true, look: LOOKS.guest, away: away === 'guest' },
        }, { phase, round, mapId, cleared });
        const tell = (setups, state) => { for (const { room } of setups) room.serverState(state); };
        async function both() {
          const host = await started({ asHost: true });
          const guest = await started({ asHost: false });
          tell([host, guest], stateNow());
          hostToGuest(host, guest);
          firedogs(host, guest);
          return { host, guest };
        }
        async function bothOnMapScreen() {
          const host = await onMapScreen({ asHost: true });
          const guest = await onMapScreen({ asHost: false });
          tell([host, guest], stateNow({ phase: 'map', round: 0 }));
          return { host, guest };
        }
        const drops = (setup) => setup.room.serverDrops(1006);
        const back = (setup, state = stateNow()) => {
          setup.room.serverReconnects();
          setup.room.serverState(state);
        };

        it('nothing from the other game for a moment: play stands still on both (its messages say so), and goes on once each hears the other, the host sending everything again', async () => {
          const { host, guest } = await both();
          expect([plays(host.game), plays(guest.game)]).toEqual([true, true]);

          host.game.coop.update(STALL_MS);
          expect(host.game.coop.holdReason).toBe(Hold.SILENT);
          expect(plays(host.game)).toBe(false);
          expect(noticesOf(host.game)).toEqual(['Waiting for Ember']);
          host.game.coop.update(SEND_INTERVAL_MS);
          expect(peerSent(host.room).at(-1).nh).toBe(1);
          pass(host, guest, PEER_MESSAGE);
          expect(guest.game.coop.holdReason).toBe(Hold.DEAF);
          expect(plays(guest.game)).toBe(false);
          guest.game.coop.update(16);
          expect(noticesOf(guest.game)).toEqual(['Waiting for Dan']);

          guest.game.coop.update(SEND_INTERVAL_MS);
          pass(guest, host, PEER_MESSAGE);
          expect(host.game.coop.held).toBe(false);
          host.game.coop.update(SEND_INTERVAL_MS);
          expect(sentOf(host.room, WORLD_MESSAGE).at(-1).k).toBe(1);
          expect(peerSent(host.room).at(-1).nh).toBeUndefined();
          pass(host, guest, PEER_MESSAGE);
          expect(guest.game.coop.held).toBe(false);
          expect([plays(host.game), plays(guest.game)]).toEqual([true, true]);
        });

        it("this game's connection drops: play stands still and nothing goes until it is back, however long (NetSession decides); then it waits to hear the other game", async () => {
          const { host, guest } = await both();
          drops(host);
          expect(host.game.coop.holdReason).toBe(Hold.RECONNECTING);
          host.room.sent.length = 0;
          for (let t = 0; t < SILENT_GIVE_UP_MS * 2; t += 100) host.game.coop.update(100);
          expect(host.room.sent).toEqual([]);
          expect(host.game.players).toHaveLength(2);
          expect(plays(host.game)).toBe(false);
          expect(noticesOf(host.game).at(-1)).toBe('Reconnecting');

          back(host);
          host.game.coop.update(16);
          expect(host.game.coop.holdReason).toBe(Hold.SILENT);
          expect(noticesOf(host.game).at(-1)).toBe('Waiting for Ember');
          firedogs(host, guest);
          expect(host.game.coop.held).toBe(false);
          host.game.coop.update(SEND_INTERVAL_MS);
          expect(sentOf(host.room, WORLD_MESSAGE).at(-1).k).toBe(1);
          pass(host, guest, PEER_MESSAGE);
          expect([plays(host.game), plays(guest.game)]).toEqual([true, true]);
        });

        it("the guest's connection drops: back, it sends again what the host never had, before anything new, and the host takes it once", async () => {
          const { host, guest } = await both();
          const time = host.game.time;
          guest.game.shiftClock(5000);
          guest.game.coop.update(SEND_INTERVAL_MS);
          expect(sentOf(guest.room, REPORT_MESSAGE).at(-1).ck).toEqual([5000]);
          guest.room.sent.length = 0;
          drops(guest);
          for (let i = 0; i < 5; i++) guest.game.coop.update(SEND_INTERVAL_MS);
          expect(guest.room.sent).toEqual([]);

          back(guest);
          hostToGuest(host, guest);
          guest.game.coop.update(SEND_INTERVAL_MS);
          const [again] = sentOf(guest.room, REPORT_MESSAGE);
          expect(again).toMatchObject({ ck: [5000], n: guest.game.coop.flow.run });
          pass(guest, host, REPORT_MESSAGE);
          expect(host.game.time).toBe(time + 5000);
          host.room.serverSends(REPORT_MESSAGE, JSON.parse(JSON.stringify(again)));
          expect(host.game.time).toBe(time + 5000);
        });

        it(`reports that went missing (the host says so): they go again, ${RESENDS_PER_SEND} with each send, oldest first, nothing new before them`, async () => {
          const { host, guest } = await both();
          const time = host.game.time;
          for (let ms = 1000; ms <= 5000; ms += 1000) {
            guest.game.shiftClock(ms);
            guest.game.coop.update(SEND_INTERVAL_MS);
          }
          const reports = sentOf(guest.room, REPORT_MESSAGE);
          const first = reports[0].q;
          expect(reports.map((r) => r.q - first)).toEqual([0, 1, 2, 3, 4]);
          guest.room.sent.length = 0;
          for (const report of [reports[0], reports[4]]) host.room.serverSends(REPORT_MESSAGE, JSON.parse(JSON.stringify(report)));
          expect(host.game.time).toBe(time + 1000);
          hostToGuest(host, guest);
          guest.game.shiftClock(6000);
          const sends = [];
          for (let i = 0; i < 3; i++) {
            guest.game.coop.update(SEND_INTERVAL_MS);
            const sent = sentOf(guest.room, REPORT_MESSAGE);
            expect(sent.every((r) => r.n === guest.game.coop.flow.run)).toBe(true);
            sends.push(sent.map((r) => r.q - first));
            pass(guest, host, REPORT_MESSAGE);
          }
          expect(sends).toEqual([[1, 2], [3, 4], [5]]);
          expect(host.game.time).toBe(time + 21000);
        });

        it("the other player's connection drops: the server waits for them, and so does this game, however long; back, play goes on", async () => {
          const { host, guest } = await both();
          host.room.serverState(stateNow({ away: 'guest' }));
          expect(host.game.coop.holdReason).toBe(Hold.AWAY);
          host.room.sent.length = 0;
          for (let t = 0; t < SILENT_GIVE_UP_MS * 2; t += 100) host.game.coop.update(100);
          expect(host.room.sent).toEqual([]);
          expect(host.game.players).toHaveLength(2);
          expect(plays(host.game)).toBe(false);
          expect(noticesOf(host.game).at(-1)).toBe('Waiting for Ember to reconnect');

          host.room.serverState(stateNow());
          host.game.coop.update(16);
          expect(host.game.coop.holdReason).toBe(Hold.SILENT);
          firedogs(host, guest);
          expect(host.game.coop.held).toBe(false);
          for (let t = 0; t < SILENT_GIVE_UP_MS; t += 100) host.game.coop.update(100);
          expect(host.game.players).toHaveLength(1);
        });

        it('this game never gets back (NetSession gives up): the other player is taken for lost, and the run is over', async () => {
          const { host } = await both();
          drops(host);
          netTime.t += RECONNECTING_GIVE_UP_MS;
          host.game.coop.update(16);
          expect(host.game.net.inLobby).toBe(false);
          expect(noticesOf(host.game)).toEqual([runOverText('Lost the connection to Ember.')]);
          expect(host.game.players).toHaveLength(1);
          expect([host.game.coop.runOver, host.game.coop.held]).toEqual([true, true]);
          expect(plays(host.game)).toBe(false);
          run(host.game, RUN_OVER_MS);
          expect(host.game.coop.active).toBe(false);
          expect(host.game.multiplayerNotice).toEqual({ text: 'Lost the connection to Ember.', tone: 'info' });
        });

        it(`the waiting notice says how long is left: a connection down at once (the server keeps a seat ${RECONNECT_SECONDS} s), a silence once it has lasted ${COUNTDOWN_AFTER_MS} ms`, async () => {
          const { host, guest } = await both();
          const waiting = (game) => game.coop.notices.find((n) => typeof n.left !== 'undefined') ?? null;

          host.room.serverState(stateNow({ away: 'guest' }));
          host.game.coop.update(16);
          expect(waiting(host.game).text).toBe('Waiting for Ember to reconnect');
          expect(waiting(host.game).left).toBe(RECONNECT_SECONDS * 1000);
          netTime.t += 18000;
          host.game.coop.update(16);
          expect(waiting(host.game).left).toBe((RECONNECT_SECONDS - 18) * 1000);

          drops(guest);
          guest.game.coop.update(16);
          expect(waiting(guest.game).text).toBe('Reconnecting');
          expect(waiting(guest.game).left).toBe(RECONNECT_SECONDS * 1000);
          netTime.t += 30000;
          guest.game.coop.update(16);
          expect(waiting(guest.game).left).toBe((RECONNECT_SECONDS - 30) * 1000);
        });

        it('...and for a silence, both connections up: none at first, then the time before it is given up on', async () => {
          const { host } = await both();
          host.game.coop.update(STALL_MS);
          const notice = host.game.coop.notices.at(-1);
          expect([notice.text, notice.left]).toEqual(['Waiting for Ember', null]);
          host.game.coop.update(COUNTDOWN_AFTER_MS - STALL_MS);
          expect(notice.left).toBe(SILENT_GIVE_UP_MS - COUNTDOWN_AFTER_MS);
          host.game.coop.update(10000);
          expect(notice.left).toBe(SILENT_GIVE_UP_MS - COUNTDOWN_AFTER_MS - 10000);
        });

        it("the guest's game missed the host's way back to the map screen: back, it follows, as the server's state says", async () => {
          const { host, guest } = await both();
          drops(guest);
          host.game.coop.backToMap();
          expect(host.game.coop.onMapScreen).toBe(true);
          back(guest, stateNow({ phase: 'map' }));
          expect(guest.game.coop.playing).toBe(true);
          guest.game.coop.update(16);
          expect(guest.game.coop.onMapScreen).toBe(true);
          expect(guest.game.currentMenu).toBe(guest.game.menu.forestMap);
        });

        it('...with how that map ended, as the server last heard (once, however many frames until it is out)', async () => {
          const cases = [
            [stateNow({ phase: 'map', round: 1, cleared: true }), true],
            [stateNow({ phase: 'map', round: 1, cleared: false }), false],
            [stateNow({ phase: 'playing', round: 2, mapId: 'Map3', cleared: true }), true],
            [stateNow({ phase: 'playing', round: 3, mapId: 'Map3', cleared: true }), false],
          ];
          for (const [state, cleared] of cases) {
            const { guest } = await both();
            const follow = jest.spyOn(guest.game.coop, '_followToMapScreen').mockImplementation(() => {});
            drops(guest);
            back(guest, state);
            guest.game.coop.update(16);
            guest.game.coop.update(16);
            expect(follow.mock.calls).toEqual([[{ cleared }]]);
          }
        });

        it("the guest's game missed the host's way back and its pick of the next map: back, it leaves its map for that one, its runs numbered as the host's", async () => {
          const { host, guest } = await both();
          drops(guest);
          host.game.coop.backToMap();
          host.room.serverSends('play', { mapId: 'Map3', round: 2 });
          expect([host.game.coop.mapId, host.game.coop.maps]).toEqual(['Map3', 2]);
          back(guest, stateNow({ phase: 'playing', round: 2, mapId: 'Map3' }));
          guest.game.coop.update(16);
          expect(guest.game.coop.onMapScreen).toBe(true);
          guest.game.coop.update(16);
          expect([guest.game.coop.playing, guest.game.coop.mapId, guest.game.coop.maps]).toEqual([true, 'Map3', 2]);
          expect(guest.game.coop.flow.run).toBe(host.game.coop.flow.run);
          guest.game.coop.update(16);
          expect(guest.game.coop.mapId).toBe('Map3');
        });

        it("the guest's game, on the map screen, missed the host's pick: back, it goes into that map", async () => {
          const { guest } = await bothOnMapScreen();
          drops(guest);
          back(guest, stateNow({ phase: 'playing', round: 1, mapId: 'Map3' }));
          guest.game.coop.update(16);
          expect([guest.game.coop.playing, guest.game.coop.mapId, guest.game.coop.maps]).toEqual([true, 'Map3', 1]);
        });

        it("the host's game: its word that the map was over never reached the server: back, it says it again, once (not when the server had it)", async () => {
          const mapScreens = (room) => room.sent.filter(([type]) => type === 'mapScreen');
          const { host } = await both();
          drops(host);
          host.game.coop.toMapScreen({ cleared: true });
          host.room.sent.length = 0;
          back(host, stateNow({ phase: 'playing', round: 1 }));
          host.game.coop.update(16);
          host.game.coop.update(16);
          expect(mapScreens(host.room)).toEqual([['mapScreen', { cleared: true }]]);

          const other = await both();
          drops(other.host);
          other.host.game.coop.backToMap();
          other.host.room.sent.length = 0;
          back(other.host, stateNow({ phase: 'map', round: 1 }));
          other.host.game.coop.update(16);
          expect(mapScreens(other.host.room)).toEqual([]);
        });

        it("the host's pick reached the server, but the word back did not: back, it goes into that map", async () => {
          const { host } = await bothOnMapScreen();
          expect(host.game.coop.pickMap('Map3')).toBe(true);
          drops(host);
          back(host, stateNow({ phase: 'playing', round: 1, mapId: 'Map3' }));
          host.game.coop.update(16);
          expect([host.game.coop.playing, host.game.coop.mapId, host.game.coop.maps]).toEqual([true, 'Map3', 1]);
        });

        it('no map is picked while a connection is down, nor until this game has followed what it missed; the map screen says why', async () => {
          const { host } = await bothOnMapScreen();
          const forestMap = host.game.menu.forestMap;
          const picks = () => host.room.sent.filter(([type]) => type === 'play');
          drops(host);
          host.game.coop.update(16);
          expect(host.game.coop.cannotPick).toBe('RECONNECTING...');
          expect(noticesOf(host.game)).toEqual(['Reconnecting']);
          forestMap.selectedCircleIndex = 0;
          forestMap.handleMenuSelection();
          expect(forestMap.lockedNoticeText).toBe('RECONNECTING...');
          expect(picks()).toEqual([]);

          host.room.serverReconnects();
          expect(host.game.coop.pickMap('Map1')).toBe(false);
          host.room.serverState(stateNow({ phase: 'map', round: 0, away: 'guest' }));
          host.game.coop.update(16);
          expect(host.game.coop.cannotPick).toBe('WAITING FOR EMBER TO RECONNECT');
          expect(host.game.coop.pickMap('Map1')).toBe(false);
          expect(noticesOf(host.game).at(-1)).toBe('Waiting for Ember to reconnect');

          host.room.serverState(stateNow({ phase: 'map', round: 0 }));
          host.game.coop.update(16);
          expect(host.game.coop.cannotPick).toBeNull();
          expect(host.game.coop.waitingFor).toBeNull();
          expect(host.game.coop.pickMap('Map1')).toBe(true);
          expect(picks()).toEqual([['play', 'Map1']]);
        });

        it("a guest who joined after maps were played in the lobby numbers its runs as the host's game: by the server's count", async () => {
          const { host, guest } = await bothOnMapScreen();
          for (const { room } of [host, guest]) room.serverSends('play', { mapId: 'Map3', round: 3 });
          expect([host.game.coop.maps, guest.game.coop.maps]).toEqual([3, 3]);
          expect([host.game.coop.flow.run, guest.game.coop.flow.run]).toEqual([3 * RUNS_PER_MAP, 3 * RUNS_PER_MAP]);
        });

        it('the other player never comes back to the map screen: the notice goes with the session', async () => {
          const { host } = await bothOnMapScreen();
          host.room.serverState(stateNow({ phase: 'map', round: 0, away: 'guest' }));
          host.game.coop.update(16);
          expect(noticesOf(host.game)).toEqual(['Waiting for Ember to reconnect']);
          host.room.serverSends(PLAYER_LOST_MESSAGE, { id: 'guest' });
          host.room.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { phase: 'lobby' }));
          expect(host.game.coop.active).toBe(false);
          expect(noticesOf(host.game)).toEqual([]);
        });

        it("back on the map screen, this game's cursor and maps go again (what it sent meanwhile went nowhere)", async () => {
          const { host } = await bothOnMapScreen();
          host.game.coop.update(16);
          drops(host);
          host.game.coop.update(16);
          host.room.sent.length = 0;
          back(host, stateNow({ phase: 'map', round: 0 }));
          host.game.coop.update(16);
          const sent = host.room.sent.map(([type]) => type);
          expect(sent).toContain('node');
          expect(sent).toContain('nodes');
        });
      });

      it("each game hears the other's world sounds; once apart, each game's sounds are its own", async () => {
        const played = [];
        const play = jest.spyOn(AudioHandler.prototype, 'playSound').mockImplementation(function (name) {
          played.push([this, name]);
          return null;
        });
        const host = await started({ asHost: true });
        const guest = await started({ asHost: false });
        const world = (game) => [game.audioHandler.enemySFX, game.audioHandler.collisionSFX, game.audioHandler.powerUpAndDownSFX];
        const heard = (game) => played.filter(([handler]) => world(game).includes(handler)).map(([, name]) => name);

        played.length = 0;
        host.game.audioHandler.enemySFX.playSound('meatSoldierSound');
        host.game.coop.update(SEND_INTERVAL_MS);
        host.game.coop.update(SEND_INTERVAL_MS);
        pass(host, guest, WORLD_MESSAGE);
        guest.game.coop.world.playhead = () => Infinity;
        guest.game.update(16);
        expect(heard(guest.game)).toEqual(['meatSoldierSound']);

        played.length = 0;
        guest.game.audioHandler.collisionSFX.playSound('poofSound', false, true);
        guest.game.coop.update(SEND_INTERVAL_MS);
        pass(guest, host, REPORT_MESSAGE);
        expect(heard(host.game)).toEqual(['poofSound']);

        guestGone(host.room);
        guest.room.serverLeave(4201);
        for (const { game } of [host, guest]) {
          expect(Object.prototype.hasOwnProperty.call(game.audioHandler.enemySFX, 'playSound')).toBe(false);
          expect(game.audioHandler.collisionSFX.playSound).toBe(AudioHandler.prototype.playSound);
        }
        play.mockRestore();
      });
    });

    describe("the host's difficulty (the lobby's rules), on both games", () => {
      const RULES = { livesIndex: 0, powerUpIndex: 3, powerDownIndex: 0 };
      const OWN = { livesIndex: 4, powerUpIndex: 1, powerDownIndex: 1 };
      const savedDifficulty = (game) => {
        Game.prototype.saveGameState.call(game);
        return JSON.parse(localStorage.getItem('gameState')).difficultyState;
      };

      for (const asHost of [true, false]) {
        const seat = asHost ? 'the host' : 'the guest';

        it(`${seat}'s game plays by them; its own settings stay as they were, and are what is saved`, async () => {
          const { game, room } = await inLobby({ asHost, rules: RULES });
          game.menu.difficulty.setState(OWN, false);
          room.serverSends('start', {});
          play(room, 'Map1');
          pastStory(game);

          expect(game.menu.difficulty.isSessionRules).toBe(true);
          expect(game.player.lives).toBe(1);
          expect(game.powerUpSpawnMultiplier).toBe(1.5);
          expect(game.powerDownSpawnMultiplier).toBe(0);
          expect(game.menu.difficulty.getConfiguredLives()).toBe(1);
          expect(game.players[1].isRemote).toBe(true);

          expect(game.menu.difficulty.getState()).toEqual(OWN);
          expect(savedDifficulty(game)).toEqual(OWN);
        });

        it(`${seat}'s game: a restart keeps to them; once the session is over its own count again`, async () => {
          const { game, room } = await inLobby({ asHost, rules: RULES });
          game.menu.difficulty.setState(OWN, false);
          room.serverSends('start', {});
          play(room, 'Map1');
          pastStory(game);

          game.player.lives = 0;
          game.reset();
          expect(game.player.lives).toBe(1);

          game.coop.end();
          expect(game.menu.difficulty.isSessionRules).toBe(false);
          expect(game.menu.difficulty.getConfiguredLives()).toBe(10);
          expect(savedDifficulty(game)).toEqual(OWN);
        });
      }

      it("a game that never had the lobby's rules (nothing came) plays by the defaults, not its own", async () => {
        const { game, room } = await inLobby({ asHost: false, rules: { livesIndex: undefined, powerUpIndex: undefined, powerDownIndex: undefined } });
        game.menu.difficulty.setState(OWN, false);
        room.serverSends('start', {});
        expect(game.menu.difficulty.rules).toEqual({ livesIndex: 2, powerUpIndex: 2, powerDownIndex: 2 });
      });
    });

    describe('a message too big for the server (which passes on none)', () => {
      const sentOf = (room, type) => room.sent.filter(([sent]) => sent === type).map(([, message]) => message);
      let warn;
      beforeEach(() => { warn = jest.spyOn(console, 'warn').mockImplementation(() => { }); });
      afterEach(() => warn.mockRestore());

      it("the host's world goes without what is only for show (effects, sounds)", async () => {
        const { game, room } = await started({ asHost: true });
        const world = game.coop.world;
        const real = world.message.bind(world);
        world.message = (t) => ({ ...real(t), fx: { n: ['x'.repeat(WORLD_MAX_LENGTH)] }, s: [['play', 'growl']] });
        room.sent.length = 0;
        game.coop.send(1000);
        const [sent] = sentOf(room, WORLD_MESSAGE);
        expect(sent.fx).toBeUndefined();
        expect(sent.s).toEqual([['play', 'growl']]);
        expect(sent.f).toBeDefined();
        expect(warn).not.toHaveBeenCalled();
      });

      it("a world too big even so is not sent, and the next holds everything (said once)", async () => {
        const { game, room } = await started({ asHost: true });
        const world = game.coop.world;
        game.coop.send(950);
        world.message = (t) => ({ ...HostWorld.prototype.message.call(world, t), n: ['x'.repeat(WORLD_MAX_LENGTH)] });
        room.sent.length = 0;
        game.coop.send(1000);
        game.coop.send(1050);
        expect(sentOf(room, WORLD_MESSAGE)).toEqual([]);
        expect(warn).toHaveBeenCalledTimes(1);

        delete world.message;
        game.coop.send(1100);
        expect(sentOf(room, WORLD_MESSAGE).map((message) => message.k)).toEqual([1]);
      });

      it("the guest's report goes without its effects, its hits all there", async () => {
        const { game, room } = await started({ asHost: false });
        game.coop.world.report = () => ({ q: 1, h: [[7, 1, 0]], fx: { n: ['x'.repeat(REPORT_MAX_LENGTH)] } });
        room.sent.length = 0;
        game.coop.send(1000);
        const [sent] = sentOf(room, REPORT_MESSAGE);
        expect(sent.h).toEqual([[7, 1, 0]]);
        expect(sent.fx).toBeUndefined();
      });
    });

    it('a start that comes while not in a lobby changes nothing', async () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      expect(game.coop.begin()).toBe(false);
      expect(game.coop.active).toBe(false);
      expect(game.players).toHaveLength(1);
    });

    it('sends every field of the Firedog (a fixed list both games share)', () => {
      expect(SNAPSHOT_FIELDS).toContain('x');
      expect(SNAPSHOT_FIELDS).toContain('lives');
    });
  });

  describe('co-op shared scroll', () => {
    const dt = 16;
    const frames = normalizeDelta(dt);

    it('starts with game.player as the only Firedog', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      expect(game.players).toEqual([game.player]);
    });

    it('in singleplayer every enemy targets game.player, wherever it is', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      expect(game.getTargetFor({ x: 5000, y: 5000, width: 10, height: 10 })).toBe(game.player);
      expect(game.getTargetFor({})).toBe(game.player);
    });

    it('in co-op an enemy targets the nearest Firedog', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      const near = { x: 1500, y: 300, width: 100, height: 90 };
      game.player.x = 0;
      game.players = [game.player, near];

      expect(game.getTargetFor({ x: 1600, y: 300, width: 50, height: 50 })).toBe(near);
      expect(game.getTargetFor({ x: 10, y: game.player.y, width: 50, height: 50 })).toBe(game.player);
    });

    it('never runs the shared scroll step in singleplayer', () => {
      const game = makeUpdateSafeGame();
      const spy = jest.spyOn(game, '_updateSharedScroll');

      game.update(dt);

      expect(spy).not.toHaveBeenCalled();
    });

    it('with two Firedogs, update applies the camera rule after the players move', () => {
      const game = makeUpdateSafeGame();
      const runner = Object.assign(game.player, { desiredSpeed: 6, x: 400, width: 100 });
      const sitter = { desiredSpeed: 0, x: 300, width: 100, update: jest.fn() };
      game.players = [runner, sitter];

      game.update(dt);

      expect(game.speed).toBe(6);
      expect(runner.x).toBe(400);
      expect(sitter.x).toBeCloseTo(300 - 6 * frames, 6);
    });

    it('with two Firedogs, game over keeps the world stopped', () => {
      const game = makeUpdateSafeGame();
      const runner = Object.assign(game.player, { desiredSpeed: 6, x: 400, width: 100 });
      const sitter = { desiredSpeed: 0, x: 300, width: 100, update: jest.fn() };
      game.players = [runner, sitter];
      game.gameOver = true;

      game.update(dt);

      expect(game.speed).toBe(0);
      expect(sitter.x).toBe(300);
    });
  });

  describe('co-op rules', () => {
    const coopGame = () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      const partner = new Player(game);
      partner.currentState = partner.states[PlayerState.SITTING];
      game.players = [game.player, partner];
      return { game, partner };
    };

    it('players[0] follows game.player when game.player is replaced, and the others stay', () => {
      const { game, partner } = coopGame();
      const replacement = new Player(game);

      game.player = replacement;

      expect(game.players).toHaveLength(2);
      expect(game.players.indexOf(replacement)).toBe(0);
      expect(game.players.indexOf(partner)).toBe(1);
    });

    it('setting players makes its first Firedog game.player', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      const a = { x: 0 };
      const b = { x: 1 };

      game.players = [a, b];

      expect(game.player).toBe(a);
      expect(game.players).toEqual([a, b]);
    });

    it.each([
      ['the second Firedog', (game, partner) => partner],
      ['Player 1', (game) => game.player],
    ])('when %s runs out of lives the game is over for both', (_who, pickDead) => {
      const { game, partner } = coopGame();
      const dead = pickDead(game, partner);
      dead.lives = 0;

      dead.checkIfFiredogIsDead();
      expect(game.gameOver).toBe(true);

      game.player.currentState.handleInput([], 16);
      partner.currentState.handleInput([], 16);

      expect(game.player.currentState.state).toBe('DYING');
      expect(partner.currentState.state).toBe('DYING');
      expect(game.menu.gameOver.menuActive).toBe(true);
    });

    it('a Firedog with lives left does not end the game', () => {
      const { game, partner } = coopGame();
      partner.lives = 1;

      partner.checkIfFiredogIsDead();
      game.player.checkIfFiredogIsDead();

      expect(game.gameOver).toBe(false);
    });

    it('the underwater time limit ends the game if any Firedog is underwater', () => {
      const game = makeUpdateSafeGame();
      Object.assign(game.player, { isUnderwater: false, desiredSpeed: 0 });
      const partner = { update: jest.fn(), isUnderwater: true, x: 0, width: 0, desiredSpeed: 0 };
      game.players = [game.player, partner];
      game.time = game.maxTimeUnderwater + 1;

      game.update(10);

      expect(game.gameOver).toBe(true);
    });

    it('update moves each partner with the keys from its own localInput', () => {
      const game = makeUpdateSafeGame();
      Object.assign(game.player, { desiredSpeed: 0 });
      const keyed = { update: jest.fn(), desiredSpeed: 0, x: 300, width: 100, localInput: { keys: () => ['d'] } };
      const idle = { update: jest.fn(), desiredSpeed: 0, x: 500, width: 100 };
      game.players = [game.player, keyed, idle];

      game.update(16);

      expect(game.player.update).toHaveBeenCalledTimes(1);
      expect(keyed.update).toHaveBeenCalledWith(['d'], 16);
      expect(idle.update).toHaveBeenCalledWith([], 16);
    });

    it('a local Player 2 runs on its own keys while Player 1 stays put', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.isTutorialActive = false;
      game.background = { update: jest.fn(), totalDistanceTraveled: 0, constructor: { name: 'Map1' } };
      game.currentMap = 'Map1';
      game.cabin = { isFullyVisible: false, x: 999999, width: 0 };
      game.enterDuringBackgroundTransition = true;
      const keyboard = new EventTarget();

      const p2 = addLocalPlayer2(game, keyboard);
      const p1StartX = game.player.x;
      const p2StartX = p2.x;
      keyboard.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
      for (let i = 0; i < 20; i++) game.update(16);

      expect(game.players).toHaveLength(2);
      expect(p2.currentState.state).toBe('RUNNING');
      expect(p2.x).toBeGreaterThan(p2StartX);
      expect(game.player.currentState.state).toBe('SITTING');
      expect(game.player.x).toBe(p1StartX);

      removeLocalPlayer2(game);
      expect(game.players).toHaveLength(1);
      expect(p2.localInput.down.size).toBe(0);
    });

    it("a restart gives a local Player 2 the difficulty's lives without animating its panel", () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      const p2 = addLocalPlayer2(game, new EventTarget());
      p2.lives = 1;
      const quiet = new Proxy({}, {
        get: (target, name) => (name in target ? target[name] : () => ({ width: 10, addColorStop() {} })),
        set: (target, name, value) => { target[name] = value; return true; },
      });
      game.UI._partnerHud.draw(quiet);
      const hud = game.UI._partnerHud.huds.get(p2);
      expect(hud.prevLives).toBe(1);

      game.menu.difficulty.applyCurrentSettings();
      expect(p2.lives).toBe(5);
      game.UI._partnerHud.draw(quiet);
      expect(hud.lifeGainEndTimes.size).toBe(0);
      removeLocalPlayer2(game);
    });

    describe('rolling while the other Firedog holds the world still (sitting at the left edge)', () => {
      const rollingP2 = (direction) => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.menu.pause.isPaused = false;
        game.tutorial.tutorialPause = false;
        game.isTutorialActive = false;
        game.background = { update: jest.fn(), totalDistanceTraveled: 0, constructor: { name: 'Map1' } };
        game.currentMap = 'Map1';
        game.cabin = { isFullyVisible: false, x: 999999, width: 0 };
        game.enterDuringBackgroundTransition = true;
        const keyboard = new EventTarget();
        const p2 = addLocalPlayer2(game, keyboard);
        game.player.x = 0;
        p2.x = 900;
        keyboard.dispatchEvent(new KeyboardEvent('keydown', { code: 'Numpad0' }));
        keyboard.dispatchEvent(new KeyboardEvent('keydown', { code: direction }));
        for (let i = 0; i < 5; i++) game.update(16);
        return { game, p2 };
      };
      const pace = (game, p2) => {
        const x0 = p2.x;
        for (let i = 0; i < 10; i++) game.update(16);
        return (p2.x - x0) / 10;
      };

      it('going back, it is as quick as rolling back alone (not carried forward by the world it asks for)', () => {
        const { game, p2 } = rollingP2('ArrowLeft');
        expect(p2.currentState.state).toBe('ROLLING');
        expect(p2.desiredSpeed).toBe(12);
        expect(game.speed).toBe(0);
        expect(pace(game, p2)).toBeCloseTo(-1.7 * p2.maxSpeed * normalizeDelta(16), 5);
        expect(game.player.x).toBe(0);
        removeLocalPlayer2(game);
      });

      it('going forward, it still moves ahead by the world speed it asks for', () => {
        const { game, p2 } = rollingP2('ArrowRight');
        expect(p2.currentState.state).toBe('ROLLING');
        expect(game.speed).toBe(0);
        expect(pace(game, p2)).toBeCloseTo((p2.maxSpeed + 12) * normalizeDelta(16), 5);
        removeLocalPlayer2(game);
      });
    });

    describe('a Firedog whose player presses nothing, while the world waits for the other sitting at the left edge', () => {
      const waitingP2 = () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.menu.pause.isPaused = false;
        game.tutorial.tutorialPause = false;
        game.isTutorialActive = false;
        game.background = { update: jest.fn(), totalDistanceTraveled: 0, constructor: { name: 'Map1' } };
        game.currentMap = 'Map1';
        game.cabin = { isFullyVisible: false, x: 999999, width: 0 };
        game.enterDuringBackgroundTransition = true;
        const keyboard = new EventTarget();
        const p2 = addLocalPlayer2(game, keyboard);
        const key = (type, code) => keyboard.dispatchEvent(new KeyboardEvent(type, { code }));
        const tap = (code) => { key('keydown', code); game.update(16); key('keyup', code); };
        game.player.x = 0;
        p2.x = 600;
        tap('ArrowRight');
        for (let i = 0; i < 3; i++) game.update(16);
        return { game, p2, tap, key };
      };
      const frames = (game, n, each = () => { }) => { for (let i = 0; i < n; i++) { game.update(16); each(); } };

      it('stands where it is, still asking to run, and the world stays still', () => {
        const { game, p2 } = waitingP2();
        const x0 = p2.x;
        frames(game, 60);
        expect(game.player.currentState.state).toBe('SITTING');
        expect(p2.currentState.state).toBe('STANDING');
        expect([p2.x, game.speed, p2.desiredSpeed]).toEqual([x0, 0, 6]);
        removeLocalPlayer2(game);
      });

      it('runs on by itself once the other gets up, and the world moves', () => {
        const { game, p2 } = waitingP2();
        const x0 = p2.x;
        game.input.keys = ['d'];
        game.update(16);
        game.input.keys = [];
        frames(game, 10);
        expect(game.player.currentState.state).toBe('RUNNING');
        expect(p2.currentState.state).toBe('RUNNING');
        expect(game.speed).toBe(6);
        expect(p2.x).toBe(x0);
        removeLocalPlayer2(game);
      });

      it('a jump while it waits comes down where it went up, and it waits again', () => {
        const { game, p2, tap } = waitingP2();
        const x0 = p2.x;
        const xs = [];
        tap('ArrowUp');
        expect(p2.currentState.state).toBe('JUMPING');
        frames(game, 120, () => xs.push(p2.x));
        expect(Math.max(...xs.map((x) => Math.abs(x - x0)))).toBe(0);
        expect(p2.currentState.state).toBe('STANDING');
        expect(game.speed).toBe(0);
        removeLocalPlayer2(game);
      });

      it('the other getting up mid-jump: it lands running, where it went up', () => {
        const { game, p2, tap } = waitingP2();
        const x0 = p2.x;
        tap('ArrowUp');
        frames(game, 5);
        game.input.keys = ['d'];
        game.update(16);
        game.input.keys = [];
        frames(game, 120);
        expect(p2.currentState.state).toBe('RUNNING');
        expect(game.speed).toBe(6);
        expect(p2.x).toBe(x0);
        removeLocalPlayer2(game);
      });

      it('its own forward still takes it ahead (by the world speed it asks for too), and a roll rolls', () => {
        const { game, p2, key, tap } = waitingP2();
        key('keydown', 'ArrowRight');
        frames(game, 3);
        const x0 = p2.x;
        frames(game, 10);
        key('keyup', 'ArrowRight');
        expect((p2.x - x0) / 10).toBeCloseTo((p2.maxSpeed + 6) * normalizeDelta(16), 5);
        frames(game, 3);
        expect(p2.currentState.state).toBe('STANDING');
        tap('Numpad0');
        expect(p2.currentState.state).toBe('ROLLING');
        removeLocalPlayer2(game);
      });
    });

    describe('a boss walking in, with two Firedogs', () => {
      const approach = () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.menu.pause.isPaused = false;
        game.tutorial.tutorialPause = false;
        game.isTutorialActive = false;
        game.background = new Map7(game);
        game.currentMap = 'Map7';
        game.cabin = { isFullyVisible: false, x: 999999, width: 0 };
        game.maxDistance = BOSS_MAP_MAX_DISTANCE;
        game.enterDuringBackgroundTransition = true;
        game.addPowerUp = () => { };
        game.addPowerDown = () => { };
        jest.spyOn(game, 'launchCutscene').mockImplementation(() => { });
        const keyboard = new EventTarget();
        const p2 = addLocalPlayer2(game, keyboard);
        game.player.x = 0;
        p2.x = 600;
        keyboard.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
        game.update(16);
        keyboard.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight' }));
        for (let i = 0; i < 3; i++) game.update(16);
        const gate = game.bossManager.getGateForCurrentMap();
        game.coins = gate.minCoins;
        game.background.totalDistanceTraveled = gate.minDistance;
        return { game, p2 };
      };
      const untilVisible = (game, most = 600) => {
        for (let i = 0; i < most && !game.isBossVisible; i++) game.update(16);
        return game.isBossVisible;
      };

      it('the Firedog sitting at the left edge gets up and runs, so the boss walks in with nobody running ahead', () => {
        const { game, p2 } = approach();
        expect(game.player.currentState.state).toBe('SITTING');
        expect(game.bossManager.spawnBossIfNeeded()).toBe(true);
        const p2Start = p2.x;

        game.update(16);
        expect(game.player.currentState.state).toBe('RUNNING');
        expect(untilVisible(game)).toBe(true);
        expect(p2.x).toBe(p2Start);
        removeLocalPlayer2(game);
      });

      it('in full view the boss stays at the right edge, and the talk begins once both are at the left edge', () => {
        const { game } = approach();
        game.bossManager.spawnBossIfNeeded();
        expect(untilVisible(game)).toBe(true);
        const boss = game.boss.current;
        const gaps = [];
        for (let i = 0; i < 400 && !game.launchCutscene.mock.calls.length; i++) {
          game.update(16);
          gaps.push(game.width - boss.width - boss.x);
        }
        expect(Math.max(...gaps.map(Math.abs))).toBe(0);
        expect(game.launchCutscene).toHaveBeenCalledTimes(1);
        removeLocalPlayer2(game);
      });

      it("a partner's request that comes late (online, the other game's) does not move a boss in full view", () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.menu.pause.isPaused = false;
        game.tutorial.tutorialPause = false;
        game.isTutorialActive = false;
        game.background = new Map7(game);
        game.currentMap = 'Map7';
        game.cabin = { isFullyVisible: false, x: 999999, width: 0 };
        game.maxDistance = BOSS_MAP_MAX_DISTANCE;
        game.enterDuringBackgroundTransition = true;
        jest.spyOn(game, 'launchCutscene').mockImplementation(() => { });
        const late = { isRemote: true, desiredSpeed: 6, x: 400, width: 100, update: jest.fn() };
        game.players = [game.player, late];
        game.coins = 999;
        game.background.totalDistanceTraveled = 999;
        game.bossManager.spawnBossIfNeeded();
        const boss = game.boss.current;
        boss.x = game.width - boss.width;
        game.boss.isVisible = true;

        for (let i = 0; i < 30; i++) game.update(16);

        expect(game.speed).toBe(0);
        expect(boss.x).toBe(game.width - boss.width);
      });

      it('alone, a Firedog sitting as the boss walks in stays seated until a key, as it always has', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.menu.pause.isPaused = false;
        game.tutorial.tutorialPause = false;
        game.isTutorialActive = false;
        game.background = new Map7(game);
        game.currentMap = 'Map7';
        game.cabin = { isFullyVisible: false, x: 999999, width: 0 };
        game.maxDistance = BOSS_MAP_MAX_DISTANCE;
        game.enterDuringBackgroundTransition = true;
        game.coins = 999;
        game.background.totalDistanceTraveled = 999;
        game.bossManager.spawnBossIfNeeded();

        for (let i = 0; i < 30; i++) game.update(16);

        expect(game.player.currentState.state).toBe('SITTING');
        expect([game.speed, game.isBossVisible]).toEqual([0, false]);
      });
    });

    it("Player 1's confusion does not change what Player 2's keys do; Player 2's own does", () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.isTutorialActive = false;
      game.background = { update: jest.fn(), totalDistanceTraveled: 0, constructor: { name: 'Map1' } };
      game.currentMap = 'Map1';
      game.cabin = { isFullyVisible: false, x: 999999, width: 0 };
      game.enterDuringBackgroundTransition = true;
      const keyboard = new EventTarget();
      const p2 = addLocalPlayer2(game, keyboard);

      game.player.isConfused = true;
      game.player.confuseTimer = 1e9;
      game.player.confusedKeyBindings = { ...game.getEffectiveKeyBindings(), moveForward: 'a', moveBackward: 'd' };
      keyboard.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
      const x0 = p2.x;
      for (let i = 0; i < 15; i++) game.update(16);
      expect(p2.x).toBeGreaterThan(x0);

      game.player.isConfused = false;
      game.player.confusedKeyBindings = null;
      p2.isConfused = true;
      p2.confuseTimer = 1e9;
      p2.confusedActions = { jump: 'jump', sit: 'sit', moveForward: 'moveBackward', moveBackward: 'moveForward' };
      const x1 = p2.x;
      for (let i = 0; i < 15; i++) game.update(16);
      expect(p2.x).toBeLessThan(x1);

      removeLocalPlayer2(game);
    });

    it('the invisibility tint shows while any Firedog is invisible', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      const partner = { isInvisible: true };
      game.players = [game.player, partner];
      game.player.isInvisible = false;
      game.invisibleColourOpacity = 0;

      game._updateScreenEffects(16);
      expect(game.invisibleColourOpacity).toBeGreaterThan(0);

      partner.isInvisible = false;
      const before = game.invisibleColourOpacity;
      game._updateScreenEffects(16);
      expect(game.invisibleColourOpacity).toBeLessThan(before);
    });

    describe('the cabin, for either Firedog', () => {
      const makeCabinGame = () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();
        game.menu.wardrobe.currentSkin = { id: 'defaultSkin' };
        game.menu.audioSettings.getState = () => ({});
        jest.spyOn(game.audioHandler.cutsceneSFX, 'playSound');
        game.background = { constructor: { name: 'Map4' }, update: () => { } };
        game.currentMap = 'Map4';
        game.cabin = { isFullyVisible: true, x: 100, width: 1000 };
        game.player = { update: () => { }, x: 0, width: 10 };
        return game;
      };

      it('Player 2 reaching the door takes both into the end cutscene', () => {
        const game = makeCabinGame();
        game.players = [game.player, { x: 100 + 290, width: 10 }];

        game._checkCabinEntrance();

        expect(game.audioHandler.cutsceneSFX.playSound).toHaveBeenCalledWith('doorOpening');
        expect(game.isEndCutscene).toBe(true);
        expect(game.isPlayerInGame).toBe(false);
      });

      it('nothing happens while neither Firedog is at the door', () => {
        const game = makeCabinGame();
        game.players = [game.player, { x: 100, width: 10 }];

        game._checkCabinEntrance();

        expect(game.audioHandler.cutsceneSFX.playSound).not.toHaveBeenCalled();
        expect(game.isEndCutscene).toBeFalsy();
      });

      it('after the end cutscene, Player 2 at the cabin sends the game back to the map', () => {
        jest.useFakeTimers();
        try {
          const game = new Game(canvas, canvas.width, canvas.height);
          game.player.x = 0;
          game.player.width = 50;
          game.players = [game.player, { x: 300, width: 50 }];
          game.cabin = { x: 100, width: 200 };
          game.background = { constructor: { name: 'NotMap7' }, totalDistanceTraveled: game.maxDistance };
          game.resetInstance = { reset: jest.fn() };

          game.endCutscene();

          expect(game.resetInstance.reset).toHaveBeenCalled();
          expect(game.isPlayerInGame).toBe(false);
        } finally {
          jest.clearAllTimers();
          jest.useRealTimers();
        }
      });
    });

    describe('boss talks wait for every Firedog', () => {
      const makeBossGame = () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        jest.spyOn(game, 'launchCutscene').mockImplementation(() => { });
        game.bossManager.preparePlayerForBossFight = jest.fn();
        game.background = new Map7(game);
        game.currentMap = 'Map7';
        Object.assign(game.bossManager.state, {
          current: {}, id: 'elyvorg', map: 'Map7', isVisible: true,
          dialogueBeforeOnce: true, dialogueAfterOnce: false, startAfterDialogueWhenAnimEnds: false,
        });
        game.player.x = 0;
        game.player.width = 100;
        const partner = { x: 400, width: 100, energy: 10 };
        game.players = [game.player, partner];
        return { game, partner };
      };

      it("the talk before the fight starts only once Player 2 is on Player 1's spot too", () => {
        const { game, partner } = makeBossGame();

        game._checkBossCutscenes();
        expect(game.launchCutscene).not.toHaveBeenCalled();

        partner.x = 100 + 20;
        game._checkBossCutscenes();
        expect(game.launchCutscene).not.toHaveBeenCalled();

        partner.x = 0;
        game._checkBossCutscenes();
        expect(game.launchCutscene).toHaveBeenCalledTimes(1);
      });

      it('the talk after the fight refills every Firedog', () => {
        const { game, partner } = makeBossGame();
        Object.assign(game.bossManager.state, {
          dialogueBeforeOnce: false, dialogueAfterOnce: true, startAfterDialogueWhenAnimEnds: true,
        });
        partner.x = 0;
        game.player.energy = 10;

        game._checkBossCutscenes();

        expect(game.launchCutscene).toHaveBeenCalledTimes(1);
        expect(game.player.energy).toBe(FULL_ENERGY);
        expect(partner.energy).toBe(FULL_ENERGY);
      });

      it("online, on the guest's game: no talk of its own (it begins the host's, coopFlow.js)", () => {
        const { game, partner } = makeBossGame();
        partner.x = 0;
        game.coop = { followsHost: true };

        game._checkBossCutscenes();

        expect(game.launchCutscene).not.toHaveBeenCalled();
        expect(game.bossManager.preparePlayerForBossFight).not.toHaveBeenCalled();
        expect(game.boss.dialogueBeforeOnce).toBe(true);
      });

      it("launchBossTalk begins this map's talk with its boss, before the fight or after it", () => {
        const { game } = makeBossGame();
        game.launchCutscene.mockImplementation((CutsceneClass) => ({ CutsceneClass }));

        expect(game.launchBossTalk(false).CutsceneClass === Map7ElyvorgIngameCutsceneBeforeFight).toBe(true);
        expect(game.launchBossTalk(true).CutsceneClass === Map7ElyvorgIngameCutsceneAfterFight).toBe(true);
        expect(game.boss.dialogueBeforeOnce).toBe(true);
        expect(game.bossManager.preparePlayerForBossFight).not.toHaveBeenCalled();

        game.boss.id = 'glacikal';
        expect(game.launchBossTalk(false)).toBeNull();
      });
    });

    it('the underwater time limit does nothing when no Firedog is underwater', () => {
      const game = makeUpdateSafeGame();
      Object.assign(game.player, { isUnderwater: false, desiredSpeed: 0 });
      const partner = { update: jest.fn(), isUnderwater: false, x: 0, width: 0, desiredSpeed: 0 };
      game.players = [game.player, partner];
      game.time = game.maxTimeUnderwater + 1;

      game.update(10);

      expect(game.gameOver).toBe(false);
    });
  });

  it('constructor sets up initial state', () => {
    const game = new Game(canvas, canvas.width, canvas.height);
    expect(game.width).toBe(1920);
    expect(game.height).toBe(689);
    expect(game.coins).toBe(0);
    expect(game.player.lives).toBe(5);
    expect(game.player.maxLives).toBe(10);
    expect(game.powerUpSpawnMultiplier).toBe(1);
    expect(game.powerDownSpawnMultiplier).toBe(1);
    expect(game.menu.main).toBeDefined();
  });

  it('constructor initializes shake and distortion state', () => {
    const game = new Game(canvas, canvas.width, canvas.height);

    expect(game.shakeActive).toBe(false);
    expect(game.shakeTimer).toBe(0);
    expect(game.shakeDuration).toBe(0);

    expect(game.distortionActive).toBe(false);
    expect(game.distortionEffect).toBeInstanceOf(DistortionEffect);
  });

  it('constructor initializes records storage and full-clear guard', () => {
    const game = new Game(canvas, canvas.width, canvas.height);

    expect(game.records).toBeDefined();
    expect(game.records.Map1).toEqual({ clearMs: null, bossMs: null });
    expect(game.records.BonusMap3).toEqual({ clearMs: null, bossMs: null });

    expect(game._fullClearRecorded).toBe(false);
  });

  describe('shake lifecycle', () => {
    it('startShake() enables shake and clamps negative durations to 0', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.startShake(-100);
      expect(game.shakeActive).toBe(true);
      expect(game.shakeTimer).toBe(0);
      expect(game.shakeDuration).toBe(0);
    });

    it('startShake() sets duration and update() stops shake after duration elapses', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.cabin = { isFullyVisible: false };
      game.player = { update: jest.fn(), isUnderwater: false, x: 0, width: 0 };
      game.background = { update: jest.fn(), totalDistanceTraveled: 0 };

      game.startShake(100);
      expect(game.shakeActive).toBe(true);

      game.update(60);
      expect(game.shakeActive).toBe(true);
      expect(game.shakeTimer).toBe(60);

      game.update(50);
      expect(game.shakeActive).toBe(false);
      expect(game.shakeTimer).toBe(0);
      expect(game.shakeDuration).toBe(0);
    });

    it('stopShake() resets shake flags and timers', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.shakeActive = true;
      game.shakeTimer = 123;
      game.shakeDuration = 456;

      game.stopShake();
      expect(game.shakeActive).toBe(false);
      expect(game.shakeTimer).toBe(0);
      expect(game.shakeDuration).toBe(0);
    });

    it('startShake({ ifNotActive: true }) does not restart an active shake', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.startShake(500);
      game.shakeTimer = 123;

      game.startShake(1000, { ifNotActive: true });

      expect(game.shakeActive).toBe(true);
      expect(game.shakeDuration).toBe(500);
      expect(game.shakeTimer).toBe(123);
    });

    it('does not restart shake when already active with zero duration', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.shakeActive = true;
      game.shakeDuration = 0;
      game.shakeTimer = 999;

      game.startShake(300);

      expect(game.shakeActive).toBe(true);
      expect(game.shakeDuration).toBe(0);
      expect(game.shakeTimer).toBe(999);
    });

    it('restarts shake when already active but duration > 0', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.startShake(500);
      game.shakeTimer = 200;

      game.startShake(1000);

      expect(game.shakeActive).toBe(true);
      expect(game.shakeTimer).toBe(0);
      expect(game.shakeDuration).toBe(1000);
    });
  });

  // ------------------------------------------------------------
  // Save/Load State
  // ------------------------------------------------------------
  describe('saveGameState() / loadGameState()', () => {
    let game;

    beforeEach(() => {
      localStorage.clear();
      game = new Game(canvas, canvas.width, canvas.height);
      game.coins = 42;
      game.map3Unlocked = true;
      game.glacikalDefeated = true;
      game.elyvorgDefeated = true;
      game.ntharaxDefeated = false;
      game.menu.difficulty.setState({ livesIndex: 1, powerUpIndex: 2, powerDownIndex: 3 }, false);
      game.menu.wardrobe.getCurrentSkinId = () => 'tiger';

      game.menu.audioSettings.getState = () => VALID_AUDIO_STATE;
    });

    it('saveGameState() writes the expected shape into localStorage', () => {
      game.saveGameState();
      const item = localStorage.getItem('gameState');
      expect(item).not.toBeNull();
      const snapshot = JSON.parse(item);

      expect(snapshot.map3Unlocked).toBe(true);
      expect(snapshot.currentSkinId).toBe('tiger');
      expect(snapshot.difficultyState).toEqual({
        livesIndex: 1,
        powerUpIndex: 2,
        powerDownIndex: 3,
      });

      expect(snapshot.audioSettingsState).toEqual(VALID_AUDIO_STATE);

      expect(snapshot.glacikalDefeated).toBe(true);
      expect(snapshot.elyvorgDefeated).toBe(true);
      expect(snapshot.ntharaxDefeated).toBe(false);
      expect(snapshot.keyBindings).toBeDefined();
    });

    it('loadGameState() restores persisted state from localStorage', () => {
      const seed = {
        isTutorialActive: false,
        map2Unlocked: true,
        difficultyState: {
          livesIndex: 3,
          powerUpIndex: 1,
          powerDownIndex: 0,
        },
        currentMap: 'Map2',
        glacikalDefeated: false,
        elyvorgDefeated: true,
        ntharaxDefeated: false,
      };
      localStorage.setItem('gameState', JSON.stringify(seed));

      const g2 = new Game(canvas, canvas.width, canvas.height);
      expect(g2.coins).toBe(0);
      expect(g2.isTutorialActive).toBe(false);
      expect(g2.map2Unlocked).toBe(true);
      expect(g2.menu.difficulty.getState()).toEqual({
        livesIndex: 3,
        powerUpIndex: 1,
        powerDownIndex: 0,
      });
      expect(g2.player.lives).toBe(7);
      expect(g2.powerUpSpawnMultiplier).toBe(0.5);
      expect(g2.powerDownSpawnMultiplier).toBe(0);
      expect(g2.glacikalDefeated).toBe(false);
      expect(g2.elyvorgDefeated).toBe(true);
      expect(g2.ntharaxDefeated).toBe(false);
    });

    it('loadGameState() calls menu.setState / skins.setCurrentSkinById / difficulty.setState', () => {
      const fake = {
        audioSettingsState: VALID_AUDIO_STATE,
        currentSkinId: 'tiger',
        difficultyState: {
          livesIndex: 4,
          powerUpIndex: 0,
          powerDownIndex: 1,
        },
      };

      localStorage.setItem('gameState', JSON.stringify(fake));

      const g3 = new Game(canvas, canvas.width, canvas.height);
      g3.menu.audioSettings.setState = jest.fn();
      g3.menu.wardrobe.setCurrentSkinById = jest.fn();
      g3.menu.difficulty.setState = jest.fn();
      g3.loadGameState();

      expect(g3.menu.audioSettings.setState).toHaveBeenCalledWith(VALID_AUDIO_STATE);
      expect(g3.menu.wardrobe.setCurrentSkinById).toHaveBeenCalledWith('tiger');
      expect(g3.menu.difficulty.setState).toHaveBeenCalledWith(
        {
          livesIndex: 4,
          powerUpIndex: 0,
          powerDownIndex: 1,
        },
        false
      );
    });

    it('constructor + loadGameState() applies partial state and keeps default flags for omitted ones', () => {
      const partial = { map5Unlocked: true };
      localStorage.setItem('gameState', JSON.stringify(partial));
      const g4 = new Game(canvas, canvas.width, canvas.height);
      expect(g4.map5Unlocked).toBe(true);
      expect(g4.map4Unlocked).toBe(false);
    });
  });

  // ------------------------------------------------------------
  // Keybindings persistence & override
  // ------------------------------------------------------------
  describe('keyBindings persistence', () => {
    beforeEach(() => localStorage.clear());

    it('saveGameState() includes keyBindings; loadGameState() merges them over defaults', () => {
      const g1 = new Game(canvas, canvas.width, canvas.height);

      g1.menu.wardrobe.currentSkin = { id: 'defaultSkin' };

      g1.menu.audioSettings.getState = () => VALID_AUDIO_STATE;

      const defaults = getDefaultKeyBindings();

      g1.keyBindings = { ...defaults, dashAttack: 'ShiftRight', jump: 'KeyZ' };

      g1.saveGameState();

      const g2 = new Game(canvas, canvas.width, canvas.height);

      expect(g2.keyBindings).toEqual({ ...defaults, dashAttack: 'ShiftRight', jump: 'KeyZ' });
    });

    it('clearSavedData() resets keyBindings back to defaults', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      const defaults = getDefaultKeyBindings();

      game.keyBindings = { ...defaults, Attack: 'KeyX' };
      game.clearSavedData();
      expect(game.keyBindings).toEqual(defaults);
    });
  });

  describe('currentMap tracking & keybinding override', () => {
    it('update() sets currentMap based on background.constructor.name', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.background = { constructor: { name: 'Map4' }, update: () => { }, totalDistanceTraveled: 0 };
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.player = { update: () => { }, isUnderwater: false, x: 0, width: 0 };
      game.cabin = { isFullyVisible: false };

      game.update(0);
      expect(game.currentMap).toBe('Map4');
    });

    it('getEffectiveKeyBindings() uses defaults on Map1 tutorial and custom otherwise', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      const defaults = getDefaultKeyBindings();

      game.keyBindings = { ...defaults, Jump: 'KeyJ' };

      game.isTutorialActive = true;
      game.currentMap = 'Map1';
      expect(game.getEffectiveKeyBindings()).toEqual(defaults);

      game.isTutorialActive = false;
      game.currentMap = 'Map1';
      expect(game.getEffectiveKeyBindings()).toEqual({ ...defaults, Jump: 'KeyJ' });

      game.isTutorialActive = true;
      game.currentMap = 'Map2';
      expect(game.getEffectiveKeyBindings()).toEqual({ ...defaults, Jump: 'KeyJ' });
    });

    it('getEffectiveKeyBindings() returns confused keybindings when player is confused', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      const defaults = getDefaultKeyBindings();
      const confusedBindings = { ...defaults, MoveLeft: 'KeyJ' };

      game.keyBindings = { ...defaults, MoveLeft: 'KeyA' };
      game.isTutorialActive = false;
      game.currentMap = 'Map2';

      game.player.isConfused = true;
      game.player.confusedKeyBindings = confusedBindings;

      expect(game.getEffectiveKeyBindings()).toBe(confusedBindings);
    });
  });

  // ------------------------------------------------------------
  // Records & timing
  // ------------------------------------------------------------
  describe('records logic', () => {
    describe('hasMetWinningCoins()', () => {
      it('returns true when coins >= winningCoins (number or numeric string)', () => {
        const game = new Game(canvas, canvas.width, canvas.height);

        game.winningCoins = 100;
        game.coins = 100;
        expect(game.hasMetWinningCoins()).toBe(true);

        game.winningCoins = '150';
        game.coins = 149;
        expect(game.hasMetWinningCoins()).toBe(false);

        game.coins = 150;
        expect(game.hasMetWinningCoins()).toBe(true);
      });

      it('treats non-numeric winningCoins as 0 (current behavior)', () => {
        const game = new Game(canvas, canvas.width, canvas.height);

        game.winningCoins = 'not-a-number';
        game.coins = 0;
        expect(game.hasMetWinningCoins()).toBe(true);

        game.coins = -1;
        expect(game.hasMetWinningCoins()).toBe(false);
      });
    });

    describe('resetBossTimer()', () => {
      it('clears bossTime and boss-fight tracking flags', () => {
        const game = new Game(canvas, canvas.width, canvas.height);

        game.bossTime = 123.45;
        game.bossManager._bossFightWasActive = true;
        game.bossManager._bossDefeatRecorded = true;

        game.resetBossTimer();

        expect(game.bossTime).toBe(0);
        expect(game.bossManager._bossFightWasActive).toBe(false);
        expect(game.bossManager._bossDefeatRecorded).toBe(false);
      });
    });

    describe('onBossDefeated()', () => {
      it('records a new best bossMs when eligible and persists via saveGameState()', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();

        game.winningCoins = 100;
        game.coins = 100;

        game.currentMap = 'Map1';
        game.bossTime = 1234.9; // floors
        game.records.Map1.bossMs = null;

        game.bossManager._bossDefeatRecorded = false;

        game.onBossDefeated('any');

        expect(game.bossManager._bossDefeatRecorded).toBe(true);
        expect(game.records.Map1.bossMs).toBe(1234);
        expect(game.saveGameState).toHaveBeenCalledTimes(1);
      });

      it('does not overwrite an existing bossMs with a slower time', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();

        game.winningCoins = 100;
        game.coins = 100;

        game.currentMap = 'Map1';
        game.records.Map1.bossMs = 500;
        game.bossTime = 999;

        game.bossManager._bossDefeatRecorded = false;

        game.onBossDefeated('any');

        expect(game.records.Map1.bossMs).toBe(500);
        expect(game.saveGameState).not.toHaveBeenCalled();
      });

      it('guards against duplicate calls in the same fight via _bossDefeatRecorded', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();

        game.winningCoins = 100;
        game.coins = 100;
        game.currentMap = 'Map1';
        game.records.Map1.bossMs = null;
        game.bossTime = 100;

        game.bossManager._bossDefeatRecorded = true; // already recorded

        game.onBossDefeated('any');

        expect(game.records.Map1.bossMs).toBeNull();
        expect(game.saveGameState).not.toHaveBeenCalled();
      });

      it('does nothing when winning coins requirement is not met', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();

        game.winningCoins = 100;
        game.coins = 99;

        game.currentMap = 'Map1';
        game.records.Map1.bossMs = null;
        game.bossTime = 100;

        game.bossManager._bossDefeatRecorded = false;

        game.onBossDefeated('any');

        expect(game.bossManager._bossDefeatRecorded).toBe(true); // still set before eligibility checks
        expect(game.records.Map1.bossMs).toBeNull();
        expect(game.saveGameState).not.toHaveBeenCalled();
      });

      it('does nothing when currentMap/records entry is missing', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();

        game.winningCoins = 0;
        game.coins = 0;

        game.currentMap = null;
        game.bossTime = 100;

        game.bossManager._bossDefeatRecorded = false;
        expect(() => game.onBossDefeated('any')).not.toThrow();
        expect(game.saveGameState).not.toHaveBeenCalled();

        game.currentMap = 'NotARealMap';
        expect(() => game.onBossDefeated('any')).not.toThrow();
        expect(game.saveGameState).not.toHaveBeenCalled();
      });

      it('clamps negative bossTime to 0', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();

        game.winningCoins = 0;
        game.coins = 0;

        game.currentMap = 'Map1';
        game.records.Map1.bossMs = null;
        game.bossTime = -50;

        game.bossManager._bossDefeatRecorded = false;

        game.onBossDefeated('any');

        expect(game.records.Map1.bossMs).toBe(0);
        expect(game.saveGameState).toHaveBeenCalledTimes(1);
      });
    });

    describe('updateBestFullClearRecord()', () => {
      it('records a new best clearMs when eligible and persists via saveGameState()', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();

        game.winningCoins = 100;
        game.coins = 100;

        game.currentMap = 'Map2';
        game.time = 5000.7;
        game.records.Map2.clearMs = null;

        game.updateBestFullClearRecord();

        expect(game.records.Map2.clearMs).toBe(5000);
        expect(game.saveGameState).toHaveBeenCalledTimes(1);
      });

      it('does not overwrite an existing clearMs with a slower time', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();

        game.winningCoins = 100;
        game.coins = 100;

        game.currentMap = 'Map2';
        game.records.Map2.clearMs = 1000;
        game.time = 2000;

        game.updateBestFullClearRecord();

        expect(game.records.Map2.clearMs).toBe(1000);
        expect(game.saveGameState).not.toHaveBeenCalled();
      });

      it('does nothing when winning coins requirement is not met', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();

        game.winningCoins = 100;
        game.coins = 0;

        game.currentMap = 'Map2';
        game.records.Map2.clearMs = null;
        game.time = 999;

        game.updateBestFullClearRecord();

        expect(game.records.Map2.clearMs).toBeNull();
        expect(game.saveGameState).not.toHaveBeenCalled();
      });

      it('does nothing when currentMap/records entry is missing', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();

        game.winningCoins = 0;
        game.coins = 0;

        game.currentMap = null;
        game.time = 100;
        expect(() => game.updateBestFullClearRecord()).not.toThrow();
        expect(game.saveGameState).not.toHaveBeenCalled();

        game.currentMap = 'NotARealMap';
        expect(() => game.updateBestFullClearRecord()).not.toThrow();
        expect(game.saveGameState).not.toHaveBeenCalled();
      });

      it('clamps negative time to 0', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();

        game.winningCoins = 0;
        game.coins = 0;

        game.currentMap = 'Map1';
        game.records.Map1.clearMs = null;
        game.time = -10;

        game.updateBestFullClearRecord();

        expect(game.records.Map1.clearMs).toBe(0);
        expect(game.saveGameState).toHaveBeenCalledTimes(1);
      });

      it('played online with the other player: goes in the co-op records, with a co-op toast', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();
        game.coop.sharedRun = true;

        game.winningCoins = 0;
        game.currentMap = 'Map2';
        game.records.Map2.clearMs = 9999;
        game.time = 5000.7;

        game.updateBestFullClearRecord();

        expect(game.coopRecords.Map2.clearMs).toBe(5000);
        expect(game.records.Map2.clearMs).toBe(9999);
        expect(game._clearMs).toBe(5000);
        expect(game._pendingClearToast[0]).toEqual([{ text: 'NEW CO-OP RECORD!', fill: 'yellow' }]);
      });

      it("given the host's time (the guest's game), keeps that, the coins already seen by the host", () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = jest.fn();
        game.coop.sharedRun = true;

        game.winningCoins = 100;
        game.coins = 0;
        game.currentMap = 'Map2';
        game.time = 123;

        game.updateBestFullClearRecord(65432.4);

        expect(game.coopRecords.Map2.clearMs).toBe(65432);
        expect(game.saveGameState).toHaveBeenCalledTimes(1);
      });
    });

    describe('update() integration points', () => {
      it('increments bossTime only while boss fight is active and game is not over', () => {
        const game = new Game(canvas, canvas.width, canvas.height);

        game.menu.pause.isPaused = false;
        game.tutorial.tutorialPause = false;
        game.cabin = { isFullyVisible: false };
        game.background = { update: jest.fn(), totalDistanceTraveled: 0, constructor: { name: 'Map1' } };
        game.player = { update: jest.fn(), isUnderwater: false, x: 0, width: 0 };

        const fightSpy = jest.spyOn(game.bossManager, 'bossInFight', 'get').mockReturnValue(true);

        game.gameOver = false;
        game.bossTime = 0;

        game.update(10);
        expect(game.bossTime).toBe(10);

        game.update(5);
        expect(game.bossTime).toBe(15);

        fightSpy.mockRestore();
      });


      it('resets bossTime and defeat guard when a boss fight begins (transition to active)', () => {
        const game = makeUpdateSafeGame();

        const fightSpy = jest
          .spyOn(game.bossManager, 'bossInFight', 'get')
          .mockReturnValue(true);

        game.bossTime = 999;
        game.bossManager._bossDefeatRecorded = true;
        game.bossManager._bossFightWasActive = false;
        game.gameOver = false;

        game.update(1);

        expect(game.bossManager._bossFightWasActive).toBe(true);
        expect(game.bossManager._bossDefeatRecorded).toBe(false);

        expect(game.bossTime).toBe(1);

        fightSpy.mockRestore();
      });

      it('clears _bossFightWasActive when a boss fight ends', () => {
        const game = makeUpdateSafeGame();

        const fightSpy = jest
          .spyOn(game.bossManager, 'bossInFight', 'get')
          .mockReturnValue(false);

        game.bossManager._bossFightWasActive = true;

        game.update(1);

        expect(game.bossManager._bossFightWasActive).toBe(false);

        fightSpy.mockRestore();
      });

      it('records full-clear time once when cabin becomes fully visible and winning coins are met', () => {
        const game = makeUpdateSafeGame();

        game.cabin = { isFullyVisible: true, x: 999999, width: 0 };
        game.winningCoins = 100;
        game.coins = 100;

        game._fullClearRecorded = false;

        const spy = jest.spyOn(game, 'updateBestFullClearRecord').mockImplementation(() => { });

        game.update(16);
        expect(game._fullClearRecorded).toBe(true);
        expect(spy).toHaveBeenCalledTimes(1);

        // still visible, should not double-record
        game.update(16);
        expect(spy).toHaveBeenCalledTimes(1);

        spy.mockRestore();
      });

      it("on the guest's game the cabin in view takes no time of its own: the host's comes instead", () => {
        const game = makeUpdateSafeGame();

        game.cabin = { isFullyVisible: true, x: 999999, width: 0 };
        game.winningCoins = 0;
        jest.spyOn(game.coop, 'followsHost', 'get').mockReturnValue(true);
        const spy = jest.spyOn(game, 'updateBestFullClearRecord').mockImplementation(() => { });

        game.update(16);

        expect(spy).not.toHaveBeenCalled();
        expect(game._fullClearRecorded).toBe(false);
        spy.mockRestore();
      });

      it('does not mark full-clear recorded when cabin is visible but winning coins are NOT met', () => {
        const game = makeUpdateSafeGame();

        game.cabin = { isFullyVisible: true, x: 999999, width: 0 };
        game.winningCoins = 100;
        game.coins = 0;

        const spy = jest.spyOn(game, 'updateBestFullClearRecord').mockImplementation(() => { });

        game.update(16);

        expect(game._fullClearRecorded).toBe(false);
        expect(spy).not.toHaveBeenCalled();

        spy.mockRestore();
      });
    });
  });

  describe('record toast (showAnimatedToast)', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('schedules a AnimatedToast after the delay and plays the new record sound', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.animatedToasts = [];
      jest.spyOn(game.audioHandler.mapSoundtrack, 'playSound').mockImplementation(() => { });

      game.showAnimatedToast('HELLO', 200);

      expect(game.animatedToasts).toHaveLength(0);

      jest.advanceTimersByTime(199);
      expect(game.animatedToasts).toHaveLength(0);

      jest.advanceTimersByTime(1);

      expect(AnimatedToast).toHaveBeenCalledTimes(1);
      expect(AnimatedToast).toHaveBeenCalledWith(game, 'HELLO', { y: 100 });

      expect(game.animatedToasts).toHaveLength(1);

      expect(game.audioHandler.mapSoundtrack.playSound).toHaveBeenCalledWith(
        'newRecordSound',
        false,
        true
      );
    });

    it('clears a previous pending toast when called again (only latest one shows)', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.animatedToasts = [];
      jest.spyOn(game.audioHandler.mapSoundtrack, 'playSound').mockImplementation(() => { });
      AnimatedToast.mockClear();

      game.showAnimatedToast('A', 500);
      game.showAnimatedToast('B', 200);

      jest.advanceTimersByTime(200);

      expect(AnimatedToast).toHaveBeenCalledTimes(1);
      expect(AnimatedToast).toHaveBeenLastCalledWith(game, 'B', { y: 100 });
      expect(game.animatedToasts).toHaveLength(1);

      jest.advanceTimersByTime(500);
      expect(AnimatedToast).toHaveBeenCalledTimes(1);
      expect(game.animatedToasts).toHaveLength(1);
    });

    it('clamps negative delay to 0 (fires immediately on next tick)', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.animatedToasts = [];
      jest.spyOn(game.audioHandler.mapSoundtrack, 'playSound').mockImplementation(() => { });
      AnimatedToast.mockClear();

      game.showAnimatedToast('NOW', -999);

      expect(game.animatedToasts).toHaveLength(0);

      jest.advanceTimersByTime(0);

      expect(AnimatedToast).toHaveBeenCalledTimes(1);
      expect(game.animatedToasts).toHaveLength(1);
    });
  });

  // ------------------------------------------------------------
  // Meta toast
  // ------------------------------------------------------------
  describe('meta toast (showMetaToast)', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('schedules a AnimatedToast into metaToasts and plays the new record sound', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.metaToasts = [];
      jest.spyOn(game.audioHandler.mapSoundtrack, 'playSound').mockImplementation(() => { });
      AnimatedToast.mockClear();

      game.showMetaToast('HELLO META', 200);

      expect(game.metaToasts).toHaveLength(0);

      jest.advanceTimersByTime(199);
      expect(game.metaToasts).toHaveLength(0);

      jest.advanceTimersByTime(1);

      expect(AnimatedToast).toHaveBeenCalledTimes(1);
      expect(AnimatedToast).toHaveBeenCalledWith(game, 'HELLO META', { y: 100 });
      expect(game.metaToasts).toHaveLength(1);

      expect(game.audioHandler.mapSoundtrack.playSound).toHaveBeenCalledWith(
        'newRecordSound',
        false,
        true
      );
    });

    it('clamps negative delay to 0', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.metaToasts = [];
      jest.spyOn(game.audioHandler.mapSoundtrack, 'playSound').mockImplementation(() => { });
      AnimatedToast.mockClear();

      game.showMetaToast('NOW', -500);

      expect(game.metaToasts).toHaveLength(0);
      jest.advanceTimersByTime(0);

      expect(AnimatedToast).toHaveBeenCalledTimes(1);
      expect(game.metaToasts).toHaveLength(1);
    });
  });

  describe('announceGiftSkins()', () => {
    it('returns false and does nothing when no announcement is pending', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.pendingGiftAnnouncement = null;

      const toastSpy = jest.spyOn(game, 'showMetaToast').mockImplementation(() => { });

      const out = game.announceGiftSkins({ delayMs: 123 });

      expect(out).toBe(false);
      expect(toastSpy).not.toHaveBeenCalled();
    });

    it('announces the pending skin, clears the pending field, and only fires once', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.pendingGiftAnnouncement = 'iceBreakerSkin';

      const toastSpy = jest.spyOn(game, 'showMetaToast').mockImplementation(() => { });

      const out1 = game.announceGiftSkins({ delayMs: 450 });

      expect(out1).toBe(true);
      expect(game.pendingGiftAnnouncement).toBe(null);
      expect(toastSpy).toHaveBeenCalledTimes(1);

      const [payload, delay] = toastSpy.mock.calls[0];
      expect(delay).toBe(450);

      expect(Array.isArray(payload)).toBe(true);
      expect(payload.length).toBe(2);
      expect(payload[0][0].text).toBe('NEW SKIN UNLOCKED!');
      expect(payload[0][0].fill).toBe('yellow');

      const line2 = payload[1] || [];
      const hasCyanSegment = line2.some(seg => seg && seg.fill === 'cyan');
      expect(hasCyanSegment).toBe(true);

      toastSpy.mockClear();

      const out2 = game.announceGiftSkins({ delayMs: 450 });
      expect(out2).toBe(false);
      expect(toastSpy).not.toHaveBeenCalled();
    });

    it('uses the correct label fill color for each gift skin', () => {
      const cases = [
        { key: 'iceBreakerSkin', expectedFill: 'cyan' },
        { key: 'infernalSkin',   expectedFill: 'orangered' },
        { key: 'galaxySkin',     expectedFill: 'violet' },
      ];

      for (const { key, expectedFill } of cases) {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.pendingGiftAnnouncement = key;

        const toastSpy = jest.spyOn(game, 'showMetaToast').mockImplementation(() => { });

        const out = game.announceGiftSkins({ delayMs: 1 });

        expect(out).toBe(true);
        expect(toastSpy).toHaveBeenCalledTimes(1);

        const payload = toastSpy.mock.calls[0][0];
        const line2 = payload[1] || [];
        const hasFill = line2.some(seg => seg && seg.fill === expectedFill);
        expect(hasFill).toBe(true);
      }
    });
  });

  describe('record toast integration (records methods)', () => {
    it('onBossDefeated() triggers a toast with the expected text and 1000ms delay for a new record', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.saveGameState = jest.fn();
      jest.spyOn(game, 'showAnimatedToast').mockImplementation(() => { });
      formatTimeMs.mockClear();

      game.winningCoins = 100;
      game.coins = 100;
      game.currentMap = 'Map1';
      game.records.Map1.bossMs = null;
      game.bossTime = 1234.9;
      game.bossManager._bossDefeatRecorded = false;

      game.onBossDefeated('any');

      expect(formatTimeMs).toHaveBeenCalledWith(1234, 2);
      expect(game.showAnimatedToast).toHaveBeenCalledWith(
        [
          [{ text: 'NEW RECORD!', fill: 'yellow' }],
          [{ text: 'FINAL BOSS BEATEN IN ', fill: 'yellow' }, { text: '07:30.95', fill: 'orange' }],
        ],
        1000
      );
    });

    it('updateBestFullClearRecord() stores a pending toast with the expected text (default delay)', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.saveGameState = jest.fn();
      formatTimeMs.mockClear();

      game.winningCoins = 100;
      game.coins = 100;
      game.currentMap = 'Map2';
      game.records.Map2.clearMs = null;
      game.time = 5000.7;

      game.updateBestFullClearRecord();

      expect(formatTimeMs).toHaveBeenCalledWith(5000, 2);
      expect(game._pendingClearToast).toEqual(
        [
          [{ text: 'NEW RECORD!', fill: 'yellow' }],
          [{ text: 'MAP CLEARED IN ', fill: 'yellow' }, { text: '07:30.95', fill: 'orange' }],
        ]
      );
    });
  });

  // ------------------------------------------------------------
  // Clear Saved Data
  // ------------------------------------------------------------
  describe('clearSavedData()', () => {
    it('resets saved data, unlock flags, skins, audio settings, and keybindings to defaults', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.menu.forestMap.resetSelectedCircleIndex = jest.fn();
      game.menu.difficulty.setState = jest.fn();
      game.menu.wardrobe.setCurrentSkinById = jest.fn();
      game.menu.audioSettings.setState = jest.fn();

      localStorage.setItem('gameState', '{"foo":123}');
      game.clearSavedData();

      const raw = localStorage.getItem('gameState');
      expect(raw).not.toBeNull();

      const saved = JSON.parse(raw);

      expect(saved).toMatchObject({
        currentMap: null,
        isTutorialActive: true,
        map1Unlocked: true,
        map2Unlocked: false,
        map3Unlocked: false,
        map4Unlocked: false,
        map5Unlocked: false,
        map6Unlocked: false,
        map7Unlocked: false,
        bonusMap1Unlocked: false,
        bonusMap2Unlocked: false,
        bonusMap3Unlocked: false,
        glacikalDefeated: false,
        elyvorgDefeated: false,
        ntharaxDefeated: false,

        audioSettingsState: {
          tabData: {
            CUTSCENE: {
              volumeLevels: [50, 50, 50, 50, null],
            },
            INGAME: {
              volumeLevels: [50, 50, 50, 50, 50, 50, null],
            },
            MENU: {
              volumeLevels: [50, 50, 50, 50, 50, null],
            },
          },
        },

        currentSkinId: 'defaultSkin',
        difficultyState: {
          livesIndex: 2,
          powerUpIndex: 2,
          powerDownIndex: 2,
        },
      });

      expect(game.isTutorialActive).toBe(true);
      expect(game.map1Unlocked).toBe(true);
      expect(game.map2Unlocked).toBe(false);
      expect(game.map3Unlocked).toBe(false);
      expect(game.map4Unlocked).toBe(false);
      expect(game.map5Unlocked).toBe(false);
      expect(game.map6Unlocked).toBe(false);
      expect(game.map7Unlocked).toBe(false);
      expect(game.glacikalDefeated).toBe(false);
      expect(game.elyvorgDefeated).toBe(false);
      expect(game.ntharaxDefeated).toBe(false);

      expect(game.menu.forestMap.resetSelectedCircleIndex).toHaveBeenCalled();
      expect(game.menu.enemyLore.currentPage).toBe(0);
      expect(game.menu.difficulty.setState).toHaveBeenCalledWith(
        { livesIndex: 2, powerUpIndex: 2, powerDownIndex: 2 },
        false
      );
      expect(game.menu.wardrobe.getCurrentSkinId()).toBe('defaultSkin');
      expect(game.menu.wardrobe.setCurrentSkinById).toHaveBeenCalledWith('defaultSkin');

      expect(game.menu.audioSettings.setState).toHaveBeenCalledWith({
        tabData: {
          MENU: {
            volumeLevels: [50, 50, 50, 50, 50, null],
            muted: [false, false, false, false, false, null],
          },
          CUTSCENE: {
            volumeLevels: [50, 50, 50, 50, null],
            muted: [false, false, false, false, null],
          },
          INGAME: {
            volumeLevels: [50, 50, 50, 50, 50, 50, null],
            muted: [false, false, false, false, false, false, null],
          },
        },
      });

      expect(game.keyBindings).toEqual(getDefaultKeyBindings());
    });
  });

  // ------------------------------------------------------------
  // Cutscene start/end
  // ------------------------------------------------------------
  describe('startCutscene()', () => {
    it('marks cutscene as active, sets fadingIn, and stores currentCutscene', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      const fakeCutscene = {};
      game.fadingIn = false;
      game.cutsceneActive = false;
      game.currentCutscene = null;

      game.startCutscene(fakeCutscene);

      expect(game.fadingIn).toBe(true);
      expect(game.cutsceneActive).toBe(true);
      expect(game.currentCutscene).toBe(fakeCutscene);
    });
  });

  describe('endCutscene()', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('clears cutscene state and does not change menu when player not in cabin', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.player.x = 0;
      game.player.width = 10;
      game.cabin = { x: 100, width: 50 };
      game.currentMenu = { foo: 'bar' };
      game.cutsceneActive = true;
      game.currentCutscene = {};

      game.endCutscene();

      expect(game.cutsceneActive).toBe(false);
      expect(game.currentCutscene).toBeNull();
      expect(game.currentMenu).toBeNull();
    });

    it('when player in cabin & not Map7, resets and shows forestMap, then re-enables after 4s', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.player.x = 300;
      game.player.width = 50;
      game.cabin = { x: 100, width: 200 };
      game.background = { constructor: { name: 'NotMap7' }, totalDistanceTraveled: game.maxDistance };
      game.resetInstance = { reset: jest.fn() };
      game.menu.forestMap.showSavingSprite = false;
      game.canSelectForestMap = true;
      game.menu.forestMap.selectedCircleIndex = 0;

      game.endCutscene();

      expect(game.resetInstance.reset).toHaveBeenCalled();
      expect(game.isPlayerInGame).toBe(false);
      expect(game.canSelectForestMap).toBe(false);
      expect(game.menu.forestMap.showSavingSprite).toBe(true);
      expect(game.currentMenu).toBe(game.menu.forestMap);

      jest.advanceTimersByTime(4000);
      expect(game.canSelectForestMap).toBe(true);
      expect(game.menu.forestMap.showSavingSprite).toBe(false);
      expect(game.menu.forestMap.selectedCircleIndex).toBe(0);
    });

    it('when player in cabin & background is Map7, resets and shows main menu, then re-enables', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.player.x = 300;
      game.player.width = 50;
      game.cabin = { x: 100, width: 200 };
      game.background = new Map7(game);
      game.currentMap = 'Map7';
      game.resetInstance = { reset: jest.fn() };
      game.menu.main.showSavingSprite = false;
      game.canSelect = true;

      game.endCutscene();

      expect(game.resetInstance.reset).toHaveBeenCalled();
      expect(game.menu.main.showSavingSprite).toBe(true);
      expect(game.canSelect).toBe(false);
      expect(game.currentMenu).toBe(game.menu.main);

      jest.advanceTimersByTime(4000);
      expect(game.menu.main.showSavingSprite).toBe(false);
      expect(game.canSelect).toBe(true);
    });

    it('calls announceGiftSkins({ delayMs: 450 }) when ending an end-cutscene and player is in cabin', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.isEndCutscene = true;
      game.player.x = 300;
      game.player.width = 50;
      game.cabin = { x: 100, width: 200 };
      game.background = { constructor: { name: 'NotMap7' }, totalDistanceTraveled: game.maxDistance };
      game.resetInstance = { reset: jest.fn() };

      const giftSpy = jest.spyOn(game, 'announceGiftSkins').mockReturnValue(false);

      game.endCutscene();

      expect(giftSpy).toHaveBeenCalledWith({ delayMs: 450 });
    });

    it('does not call announceGiftSkins when not ending an end-cutscene', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.isEndCutscene = false;
      game.player.x = 300;
      game.player.width = 50;
      game.cabin = { x: 100, width: 200 };
      game.background = { constructor: { name: 'NotMap7' }, totalDistanceTraveled: game.maxDistance };
      game.resetInstance = { reset: jest.fn() };

      const giftSpy = jest.spyOn(game, 'announceGiftSkins').mockReturnValue(false);

      game.endCutscene();

      expect(giftSpy).not.toHaveBeenCalled();
    });
  });

  describe('endCutscene() behavior with map selection', () => {
    let game, forestMapMenu;

    beforeEach(() => {
      jest.useFakeTimers();

      game = new Game(canvas, canvas.width, canvas.height);
      forestMapMenu = game.menu.forestMap;

      game.cabin = { x: 100, width: 200 };

      game.player.x = 300;
      game.player.width = 50;

      game.resetInstance = { reset: jest.fn() };

      jest.spyOn(game.audioHandler.menu, 'playSound');

      forestMapMenu.selectedCircleIndex = 0;
      game.isPlayerInGame = true;
      game.cabinAppeared = true;

      game.map1Unlocked = true;
      game.map2Unlocked = true;
      game.map3Unlocked = true;
      game.map4Unlocked = true;
      game.map5Unlocked = true;
      game.map6Unlocked = true;
      game.map7Unlocked = true;
      game.bonusMap1Unlocked = true;
      game.bonusMap2Unlocked = true;
      game.bonusMap3Unlocked = true;
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it.each([
      ['Map1',      0, 1],
      ['Map2',      1, 2],
      ['Map3',      2, 3],
      ['Map4',      3, 4],
      ['Map5',      4, 5],
      ['Map6',      5, 6],
      ['BonusMap1', 6, 1],
      ['BonusMap2', 7, 9],
      ['BonusMap3', 4, 3],
    ])('moves to correct map selection after %s end cutscene (index %i → %i)', (mapName, startIdx, expectedIdx) => {
      game.background = {
        constructor: { name: mapName },
        totalDistanceTraveled: game.maxDistance
      };
      game.currentMap = mapName;
      forestMapMenu.selectedCircleIndex = startIdx;

      game.endCutscene();
      jest.advanceTimersByTime(4000);

      expect(forestMapMenu.selectedCircleIndex).toBe(expectedIdx);
      expect(game.audioHandler.menu.playSound).toHaveBeenCalledWith('optionHoveredSound', false, true);
    });
  });

  describe('new cutscene/menu helpers', () => {
    describe('restartActiveCutscene()', () => {
      it('re-instantiates the active cutscene, cleans up listeners/audio, starts it, and calls displayDialogue', () => {
        const game = new Game(canvas, canvas.width, canvas.height);

        const nowSpy = jest.spyOn(performance, 'now').mockReturnValue(1000);

        class FakeCutscene {
          constructor(g) {
            this.game = g;
            this.displayDialogue = jest.fn();
            this.removeEventListeners = jest.fn();
            this.stopAllAudio = jest.fn();
          }
        }

        const existing = new FakeCutscene(game);
        game.currentCutscene = existing;

        const startSpy = jest.spyOn(game, 'startCutscene');

        game.restartActiveCutscene();

        expect(existing.removeEventListeners).toHaveBeenCalledTimes(1);
        expect(existing.stopAllAudio).toHaveBeenCalledTimes(1);

        expect(startSpy).toHaveBeenCalledTimes(1);
        const fresh = startSpy.mock.calls[0][0];
        expect(fresh).toBeInstanceOf(FakeCutscene);

        expect(fresh.displayDialogue).toHaveBeenCalledTimes(1);

        expect(game.ignoreCutsceneInputUntil).toBe(1250);

        nowSpy.mockRestore();
      });

      it('does nothing if there is no currentCutscene', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.currentCutscene = null;

        expect(() => game.restartActiveCutscene()).not.toThrow();
      });
    });

    describe('exitCutsceneToMainMenu()', () => {
      it('cleans up cutscene and resets flags, unpauses, and sends player to main menu', () => {
        const game = new Game(canvas, canvas.width, canvas.height);

        const cs = {
          removeEventListeners: jest.fn(),
          stopAllAudio: jest.fn(),
        };

        game.cutsceneActive = true;
        game.currentCutscene = cs;
        game.fadingIn = true;
        game.waitForFadeInOpacity = true;
        game.enterDuringBackgroundTransition = false;
        game.isEndCutscene = true;
        game.isPlayerInGame = true;
        game.menu.pause.isPaused = true;
        game.pauseContext = 'cutscene';
        game.currentMenu = game.menu.pause;

        game.exitCutsceneToMainMenu();

        expect(cs.removeEventListeners).toHaveBeenCalledTimes(1);
        expect(cs.stopAllAudio).toHaveBeenCalledTimes(1);

        expect(game.cutsceneActive).toBe(false);
        expect(game.currentCutscene).toBeNull();
        expect(game.fadingIn).toBe(false);
        expect(game.waitForFadeInOpacity).toBe(false);
        expect(game.enterDuringBackgroundTransition).toBe(true);
        expect(game.isEndCutscene).toBe(false);
        expect(game.isPlayerInGame).toBe(false);

        expect(game.menu.pause.isPaused).toBe(false);
        expect(game.pauseContext).toBe('gameplay');
        expect(game.currentMenu).toBe(game.menu.main);
      });

      it('handles missing currentCutscene safely', () => {
        const game = new Game(canvas, canvas.width, canvas.height);
        game.currentCutscene = null;

        expect(() => game.exitCutsceneToMainMenu()).not.toThrow();
        expect(game.currentMenu).toBe(game.menu.main);
      });
    });

    describe('goToMainMenuWithSavingAnimation()', () => {
      beforeEach(() => jest.useFakeTimers());
      afterEach(() => jest.useRealTimers());

      it('shows saving sprite, disables selection, calls fadeIn callback, and re-enables after duration', () => {
        const game = new Game(canvas, canvas.width, canvas.height);

        game.input = { keys: ['KeyA', 'KeyB'] };

        game.menu.main.showSavingSprite = false;
        game.canSelect = true;
        game.canSelectForestMap = true;
        game.enterDuringBackgroundTransition = true;

        game.goToMainMenuWithSavingAnimation(4000);

        expect(game.input.keys).toEqual([]);
        expect(game.currentMenu).toBe(game.menu.main);
        expect(game.menu.main.showSavingSprite).toBe(true);
        expect(game.canSelect).toBe(false);
        expect(game.canSelectForestMap).toBe(false);

        expect(game.enterDuringBackgroundTransition).toBe(true);

        jest.advanceTimersByTime(4000);
        expect(game.menu.main.showSavingSprite).toBe(false);
        expect(game.canSelect).toBe(true);
        expect(game.canSelectForestMap).toBe(true);
      });

      it('uses default duration (4000ms) when not provided', () => {
        const game = new Game(canvas, canvas.width, canvas.height);

        game.goToMainMenuWithSavingAnimation();

        expect(game.menu.main.showSavingSprite).toBe(true);

        jest.advanceTimersByTime(3999);
        expect(game.menu.main.showSavingSprite).toBe(true);

        jest.advanceTimersByTime(1);
        expect(game.menu.main.showSavingSprite).toBe(false);
        expect(game.canSelect).toBe(true);
        expect(game.canSelectForestMap).toBe(true);
      });
    });
  });

  // ------------------------------------------------------------
  // Reset delegator
  // ------------------------------------------------------------
  describe('reset()', () => {
    it('delegates to resetInstance.reset()', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.resetInstance = { reset: jest.fn() };
      game.reset({ preserveTime: true });
      expect(game.resetInstance.reset).toHaveBeenCalledWith({ preserveTime: true });
    });
  });

  // ------------------------------------------------------------
  // Cabin & Penguin spawning
  // ------------------------------------------------------------
  describe('cabin and penguin activation (via _updateSpawnTimers)', () => {
    let game;

    beforeEach(() => {
      game = new Game(canvas, canvas.width, canvas.height);
      game.cabin = { width: 50, isFullyVisible: false };
      game.penguini = { width: 40 };
      game.background = { totalDistanceTraveled: game.maxDistance };
      game.cabinAppeared = false;
      game.penguinAppeared = false;
      game.nonEnemyTimer = game.nonEnemyInterval * 2;
      game.enemyTimer = 0;
      jest.spyOn(game, 'addEnemy').mockImplementation(() => {});
      jest.spyOn(game, 'addPowerUp').mockImplementation(() => {});
      jest.spyOn(game, 'addPowerDown').mockImplementation(() => {});
    });

    it('activates cabin and sets fixedCabinX on first timer fire', () => {
      game._updateSpawnTimers(16, false);
      expect(game.cabinAppeared).toBe(true);
      expect(game.fixedCabinX).toBe(game.width - game.cabin.width);
    });

    it('does not re-activate cabin on subsequent timer fires', () => {
      game._updateSpawnTimers(16, false);
      game.cabin.width = 999;
      game.nonEnemyTimer = game.nonEnemyInterval * 2;
      game._updateSpawnTimers(16, false);
      expect(game.fixedCabinX).toBe(game.width - 50);
    });

    it('activates penguin, sets fixedPenguinX and talkToPenguin on first timer fire', () => {
      game._updateSpawnTimers(16, false);
      expect(game.penguinAppeared).toBe(true);
      expect(game.fixedPenguinX).toBe(game.width - game.cabin.width - 100);
      expect(game.talkToPenguin).toBe(true);
    });

    it('does not activate if background distance is below maxDistance', () => {
      game.background.totalDistanceTraveled = game.maxDistance - 1;
      game._updateSpawnTimers(16, false);
      expect(game.cabinAppeared).toBe(false);
      expect(game.penguinAppeared).toBe(false);
    });
  });

  // ------------------------------------------------------------
  // PowerUps
  // ------------------------------------------------------------
  describe('addPowerUp()', () => {
    let game;

    beforeEach(() => {
      jest.spyOn(Math, 'random').mockReturnValue(0);
      game = new Game(canvas, canvas.width, canvas.height);
      game.background = { constructor: { name: 'NotMap7' }, totalDistanceTraveled: 0 };
      game.player.isBluePotionActive = false;
      game.player.isUnderwater = true;
      game.powerUps = [];
    });

    afterEach(() => {
      Math.random.mockRestore();
    });

    it('spawns all power-up types when random < thresholds', () => {
      game.speed = 10;
      game.addPowerUp();
      expect(game.powerUps.some(p => p instanceof RedPotion)).toBe(true);
      expect(game.powerUps.some(p => p instanceof Hourglass)).toBe(true);
      expect(game.powerUps.some(p => p instanceof BluePotion)).toBe(true);
      expect(game.powerUps.some(p => p instanceof HealthLive)).toBe(true);
      expect(game.powerUps.some(p => p instanceof Coin)).toBe(true);
      expect(game.powerUps.some(p => p instanceof OxygenTank)).toBe(true);
    });

    it('spawns no power-ups when speed is zero', () => {
      game.speed = 0;
      game.addPowerUp();
      expect(game.powerUps).toHaveLength(0);
    });

    it('spawns no power-ups when too close to maxDistance', () => {
      game.speed = 10;
      game.background.totalDistanceTraveled = game.maxDistance - 2;
      game.addPowerUp();
      expect(game.powerUps).toHaveLength(0);
    });
  });

  describe('addPowerUp() edge-cases', () => {
    let game;

    beforeEach(() => {
      jest.spyOn(Math, 'random').mockReturnValue(0);
      game = new Game(canvas, canvas.width, canvas.height);
      game.background = { constructor: { name: 'NotMap7' }, totalDistanceTraveled: 0 };
      game.speed = 10;
    });

    afterEach(() => Math.random.mockRestore());

    it('does not spawn OxygenTank when player.isUnderwater is false', () => {
      game.player.isBluePotionActive = false;
      game.player.isUnderwater = false;
      game.powerUps = [];
      game.addPowerUp();
      expect(game.powerUps.some(p => p instanceof OxygenTank)).toBe(false);
    });
  });

  // ------------------------------------------------------------
  // PowerDowns
  // ------------------------------------------------------------
  describe('addPowerDown()', () => {
    let game;

    beforeEach(() => {
      jest.spyOn(Math, 'random').mockReturnValue(0);
      game = new Game(canvas, canvas.width, canvas.height);
      game.background = { constructor: { name: 'NotMap7' }, totalDistanceTraveled: 0 };
      game.speed = 10;
      game.player.isBlackHoleActive = false;
      game.player.isUnderwater = true;
      game.powerDowns = [];
    });

    afterEach(() => {
      Math.random.mockRestore();
    });

    it('spawns all power-down types when random < thresholds', () => {
      game.addPowerDown();
      expect(game.powerDowns.some(p => p instanceof IceDrink)).toBe(true);
      expect(game.powerDowns.some(p => p instanceof IceCube)).toBe(true);
      expect(game.powerDowns.some(p => p instanceof Cauldron)).toBe(true);
      expect(game.powerDowns.some(p => p instanceof BlackHole)).toBe(true);
      expect(game.powerDowns.some(p => p instanceof Confuse)).toBe(true);
      expect(game.powerDowns.some(p => p instanceof DeadSkull)).toBe(true);
      expect(game.powerDowns.some(p => p instanceof CarbonDioxideTank)).toBe(true);
    });


    it('spawns no power-downs when speed is zero', () => {
      game.speed = 0;
      game.addPowerDown();
      expect(game.powerDowns).toHaveLength(0);
    });

    it('spawns no power-downs when too close to maxDistance', () => {
      game.speed = 10;
      game.background.totalDistanceTraveled = game.maxDistance - 2;
      game.addPowerDown();
      expect(game.powerDowns).toHaveLength(0);
    });
  });

  describe('addPowerDown() edge-cases', () => {
    let game;

    beforeEach(() => {
      jest.spyOn(Math, 'random').mockReturnValue(0);
      game = new Game(canvas, canvas.width, canvas.height);
      game.background = { constructor: { name: 'NotMap7' }, totalDistanceTraveled: 0 };
      game.speed = 10;
    });

    afterEach(() => Math.random.mockRestore());

    it('does not spawn CarbonDioxideTank when player.isUnderwater is false', () => {
      game.player.isBlackHoleActive = false;
      game.player.isUnderwater = false;
      game.powerDowns = [];
      game.addPowerDown();
      expect(game.powerDowns.some(p => p instanceof CarbonDioxideTank)).toBe(false);
    });
  });

  describe('addPowerUp() boss gating', () => {
    let game;

    beforeEach(() => {
      jest.spyOn(Math, 'random').mockReturnValue(0);
      game = new Game(canvas, canvas.width, canvas.height);
      game.speed = 10;
      game.player.isUnderwater = true;
      game.background = { constructor: { name: 'Map7' }, totalDistanceTraveled: 0 }; // boss map
      game.currentMap = 'Map7';
      game.powerUps = [];
    });

    afterEach(() => Math.random.mockRestore());

    it('does not spawn powerUps when boss gate is reached', () => {
      jest.spyOn(game.bossManager, 'hasBossConfiguredForCurrentMap').mockReturnValue(true);
      jest.spyOn(game.bossManager, 'bossGateReached').mockReturnValue(true);
      jest.spyOn(game.bossManager, 'bossIsEngaged').mockReturnValue(false);

      game.addPowerUp();
      expect(game.powerUps).toHaveLength(0);
    });

    it('does not spawn powerUps when boss is engaged', () => {
      jest.spyOn(game.bossManager, 'hasBossConfiguredForCurrentMap').mockReturnValue(true);
      jest.spyOn(game.bossManager, 'bossIsEngaged').mockReturnValue(true);
      jest.spyOn(game.bossManager, 'bossGateReached').mockReturnValue(false);

      game.addPowerUp();
      expect(game.powerUps).toHaveLength(0);
    });
  });

  describe('addPowerDown() boss gating', () => {
    let game;

    beforeEach(() => {
      jest.spyOn(Math, 'random').mockReturnValue(0);
      game = new Game(canvas, canvas.width, canvas.height);
      game.speed = 10;
      game.player.isUnderwater = true;
      game.background = { constructor: { name: 'Map7' }, totalDistanceTraveled: 0 };
      game.currentMap = 'Map7';
      game.powerDowns = [];
    });

    afterEach(() => Math.random.mockRestore());

    it('does not spawn powerDowns when boss gate is reached', () => {
      jest.spyOn(game.bossManager, 'hasBossConfiguredForCurrentMap').mockReturnValue(true);
      jest.spyOn(game.bossManager, 'bossGateReached').mockReturnValue(true);
      jest.spyOn(game.bossManager, 'bossIsEngaged').mockReturnValue(false);

      game.addPowerDown();
      expect(game.powerDowns).toHaveLength(0);
    });

    it('does not spawn powerDowns when boss is engaged', () => {
      jest.spyOn(game.bossManager, 'hasBossConfiguredForCurrentMap').mockReturnValue(true);
      jest.spyOn(game.bossManager, 'bossIsEngaged').mockReturnValue(true);
      jest.spyOn(game.bossManager, 'bossGateReached').mockReturnValue(false);

      game.addPowerDown();
      expect(game.powerDowns).toHaveLength(0);
    });
  });

  // ------------------------------------------------------------
  // Enemies
  // ------------------------------------------------------------
  describe('addEnemy()', () => {
    let game;

    beforeEach(() => {
      jest.spyOn(Math, 'random').mockReturnValue(0);
      game = new Game(canvas, canvas.width, canvas.height);
      game.enemies = [];
      game.maxEnemies = 5;
    });

    afterEach(() => {
      Math.random.mockRestore();
    });

    it('spawns no enemies when gameOver is true', () => {
      game.gameOver = true;
      game.background = { totalDistanceTraveled: 0, constructor: { name: 'Map1' } };
      game.currentMap = 'Map1';
      game.addEnemy();
      expect(game.enemies).toHaveLength(0);
    });

    it('spawns no enemies when background distance >= maxDistance', () => {
      game.gameOver = false;
      game.background = { totalDistanceTraveled: game.maxDistance, constructor: { name: 'Map1' } };
      game.currentMap = 'Map1';
      game.addEnemy();
      expect(game.enemies).toHaveLength(0);
    });

    it('delegates boss spawning to bossManager and skips normal enemies when a boss is spawned', () => {
      game.gameOver = false;
      game.background = { totalDistanceTraveled: 0, constructor: { name: 'Map7' } };
      game.currentMap = 'Map7';

      const boss = { isBoss: true };
      const spawnBossSpy = jest.spyOn(game.bossManager, 'spawnBossIfNeeded')
        .mockImplementation(() => {
          game.enemies.push(boss);
          return true;
        });
      const canSpawnNormalEnemiesSpy = jest.spyOn(game.bossManager, 'canSpawnNormalEnemies');

      game.addEnemy();

      expect(spawnBossSpy).toHaveBeenCalled();
      expect(canSpawnNormalEnemiesSpy).not.toHaveBeenCalled();
      expect(game.enemies).toHaveLength(1);
      expect(game.enemies[0]).toBe(boss);
    });

    it('spawns a Goblin when random < probability on Map1 (when bossManager allows normal enemies)', () => {
      game.gameOver = false;
      game.background = { totalDistanceTraveled: 0, constructor: { name: 'Map1' } };
      game.currentMap = 'Map1';

      jest.spyOn(game.bossManager, 'spawnBossIfNeeded').mockReturnValue(false);
      jest.spyOn(game.bossManager, 'canSpawnNormalEnemies').mockReturnValue(true);

      game.addEnemy();
      expect(game.enemies.length).toBeGreaterThan(0);
      expect(game.enemies[0]).toBeInstanceOf(Goblin);
    });

    it('does not spawn normal enemies when bossManager.canSpawnNormalEnemies() returns false', () => {
      game.gameOver = false;
      game.background = { totalDistanceTraveled: 0, constructor: { name: 'Map1' } };
      game.currentMap = 'Map1';

      jest.spyOn(game.bossManager, 'spawnBossIfNeeded').mockReturnValue(false);
      jest.spyOn(game.bossManager, 'canSpawnNormalEnemies').mockReturnValue(false);

      game.addEnemy();
      expect(game.enemies).toHaveLength(0);
    });

    it('can spawn normal enemies on Map7 via enemy table when bossManager allows it', () => {
      game.gameOver = false;
      game.background = new Map7(game);
      game.currentMap = 'Map7';
      game.enemies = [];

      jest.spyOn(game.bossManager, 'spawnBossIfNeeded').mockReturnValue(false);
      jest.spyOn(game.bossManager, 'canSpawnNormalEnemies').mockReturnValue(true);

      game.addEnemy();

      expect(game.enemies.some(e => e instanceof Goblin)).toBe(true);
    });

    it('does not add a second ImmobileGroundEnemy instance too close to an existing one', () => {
      const fake = new ImmobileGroundEnemy(game);
      fake.x = 100; fake.y = 100; fake.width = 50; fake.height = 50;
      game.enemies = [fake];
      jest.spyOn(Math, 'random').mockReturnValue(0);
      game.background = { totalDistanceTraveled: 0, constructor: { name: 'Map1' } };
      game.currentMap = 'Map1';
      game.maxEnemies = 2;
      game.addEnemy();
      const igCount = game.enemies.filter(e => e instanceof ImmobileGroundEnemy).length;
      expect(igCount).toBe(1);
    });

    it('spawns no enemies when maxEnemies is zero', () => {
      game.maxEnemies = 0;
      game.background = { totalDistanceTraveled: 0, constructor: { name: 'Map1' } };
      game.currentMap = 'Map1';
      game.addEnemy();
      expect(game.enemies).toHaveLength(0);
    });
  });

  // ------------------------------------------------------------
  // Update loop: tutorial, timing, filtering
  // ------------------------------------------------------------
  describe('update() tutorial & timeout behavior', () => {
    it('calls tutorial.update when tutorial is active on Map1 and sets noDamageDuringTutorial', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.isTutorialActive = true;
      game.currentMap = 'Map1';
      game.tutorial.update = jest.fn();
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.background = {
        update: () => { }, totalDistanceTraveled: 0, constructor: { name: 'Map1' },
      };
      game.cabin = { isFullyVisible: false };
      game.player = { update: () => { }, isUnderwater: false };
      game.update(16);
      expect(game.tutorial.update).toHaveBeenCalledWith(16);
      expect(game.noDamageDuringTutorial).toBe(true);
    });

    it('does not call tutorial.update when tutorial is inactive and clears noDamageDuringTutorial', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.isTutorialActive = false;
      game.currentMap = 'Map1';
      game.tutorial.update = jest.fn();
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.background = { update: () => { }, totalDistanceTraveled: 0 };
      game.cabin = { isFullyVisible: false };
      game.player = { update: () => { }, isUnderwater: false };
      game.noDamageDuringTutorial = true;
      game.update(16);
      expect(game.tutorial.update).not.toHaveBeenCalled();
      expect(game.noDamageDuringTutorial).toBe(false);
    });

    it('sets gameOver when time > maxTimeUnderwater while underwater', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.cabin = { isFullyVisible: false };
      game.player = { update: () => { }, isUnderwater: true, x: 0, width: 0 };
      game.background = { update: () => { }, totalDistanceTraveled: 0 };
      game.time = game.maxTimeUnderwater + 1;
      game.update(10);
      expect(game.gameOver).toBe(true);
    });

    it('filters out entities markedForDeletion after update', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.cabin = { isFullyVisible: false };
      game.player = { update: () => { }, isUnderwater: false, x: 0, width: 0 };
      game.background = { update: () => { }, totalDistanceTraveled: 0 };
      game.enemies = [
        { markedForDeletion: true, update: () => { } },
        { markedForDeletion: false, update: () => { } }
      ];
      game.powerUps = [{ markedForDeletion: true, update: () => { } }];
      game.powerDowns = [
        { markedForDeletion: false, update: () => { } },
        { markedForDeletion: true, update: () => { } }
      ];
      game.behindPlayerParticles = [{ markedForDeletion: true, update: () => { } }];
      game.particles = [{ markedForDeletion: true, update: () => { } }];
      game.collisions = [
        { markedForDeletion: true, update: () => { } },
        { markedForDeletion: false, update: () => { } }
      ];
      game.floatingMessages = [{ markedForDeletion: true, update: () => { } }];

      game.update(0);

      expect(game.enemies).toHaveLength(1);
      expect(game.powerUps).toHaveLength(0);
      expect(game.powerDowns).toHaveLength(1);
      expect(game.behindPlayerParticles).toHaveLength(0);
      expect(game.particles).toHaveLength(0);
      expect(game.collisions).toHaveLength(1);
      expect(game.floatingMessages).toHaveLength(0);
    });
  });

  describe('tutorial gating of spawns on Map1', () => {
    it('does not add enemies/powerups/powerdowns when tutorial is active on Map1; still activates cabin/penguin', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.enemyTimer = game.enemyInterval * 2;
      game.nonEnemyTimer = game.nonEnemyInterval * 2;

      game.isTutorialActive = true;
      game.currentMap = 'Map1';

      const addEnemy = jest.spyOn(game, 'addEnemy').mockImplementation(() => { });
      const addPowerUp = jest.spyOn(game, 'addPowerUp').mockImplementation(() => { });
      const addPowerDown = jest.spyOn(game, 'addPowerDown').mockImplementation(() => { });

      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.background = { update: () => { }, totalDistanceTraveled: game.maxDistance, constructor: { name: 'Map1' } };
      game.player = { update: () => { }, isUnderwater: false, x: 0, width: 0 };
      game.cabin = { width: 50, isFullyVisible: false, update: jest.fn() };
      game.penguini = { width: 40, update: jest.fn() };
      game.cabinAppeared = false;
      game.penguinAppeared = false;

      game.update(16);

      expect(addEnemy).not.toHaveBeenCalled();
      expect(addPowerUp).not.toHaveBeenCalled();
      expect(addPowerDown).not.toHaveBeenCalled();
      expect(game.cabinAppeared).toBe(true);
      expect(game.penguinAppeared).toBe(true);
    });
  });

  // ------------------------------------------------------------
  // Cutscene triggering during update()
  // ------------------------------------------------------------
  describe('update() cutscene triggering', () => {
    it.each([
      ['Map1', Map1PenguinIngameCutscene],
      ['Map2', Map2PenguinIngameCutscene],
      ['Map3', Map3PenguinIngameCutscene],
      ['Map4', Map4PenguinIngameCutscene],
      ['Map5', Map5PenguinIngameCutscene],
      ['Map7', Map7PenguinIngameCutscene],
    ])('triggers in-game penguin cutscene on %s when flags are set', (mapName, CutsceneCls) => {
      const game = new Game(canvas, canvas.width, canvas.height);
      jest.spyOn(game, 'startCutscene');
      game.talkToPenguin = true;
      game.talkToPenguinOneTimeOnly = true;
      game.enterToTalkToPenguin = true;
      game.background = { constructor: { name: mapName }, update: () => { } };
      game.currentMap = mapName;
      game.player = { update: () => { } };
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.cabin = { isFullyVisible: false };
      game.update(0);
      expect(game.startCutscene).toHaveBeenCalled();
      expect(game.cutscenes.some(c => c instanceof CutsceneCls)).toBe(true);
      expect(game.enterToTalkToPenguin).toBe(false);
    });

    it('triggers Elyvorg pre-fight cutscene on Map7 via bossManager state', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      jest.spyOn(game, 'startCutscene');

      game.background = new Map7(game);
      game.currentMap = 'Map7';

      game.player = {
        update: () => { },
        clearAllStatusEffects: jest.fn(),
        x: 0,
        width: 0,
        energy: 0,
        isInvisible: true,
        invisibleTimer: 0,
        invisibleCooldown: 1000,
        invisibleActiveCooldownTimer: 0,
      };

      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.cabin = { isFullyVisible: false };
      game.background.update = () => { };

      const bossState = game.bossManager.state;
      Object.assign(bossState, {
        current: {},
        id: 'elyvorg',
        map: 'Map7',
        isVisible: true,
        talkToBoss: false,
        preFight: false,
        inFight: false,
        postFight: false,
        runAway: false,
        dialogueBeforeOnce: true,
        dialogueAfterOnce: false,
        dialogueAfterLeaving: false,
        startAfterDialogueWhenAnimEnds: false,
        poisonScreen: false,
        poisonColourOpacity: 0,
      });
      game.menu.difficulty.setDifficulty = jest.fn();

      game.update(0);

      expect(game.startCutscene).toHaveBeenCalled();
      expect(game.cutscenes.some(c => c instanceof Map7ElyvorgIngameCutsceneBeforeFight)).toBe(true);
      expect(game.boss.dialogueBeforeOnce).toBe(false);
      expect(game.boss.preFight).toBe(true);
      expect(game.boss.postFight).toBe(false);
    });

    it('triggers Elyvorg post-fight cutscene on Map7 via bossManager state', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      jest.spyOn(game, 'startCutscene');

      game.background = new Map7(game);
      game.currentMap = 'Map7';

      game.player = {
        update: () => { },
        clearAllStatusEffects: jest.fn(),
        x: 0,
        width: 0,
        energy: 100,
        isInvisible: false,
        invisibleTimer: 0,
        invisibleCooldown: 1000,
        invisibleActiveCooldownTimer: 0,
      };

      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.cabin = { isFullyVisible: false };
      game.background.update = () => { };

      const bossState = game.bossManager.state;
      Object.assign(bossState, {
        current: {},
        id: 'elyvorg',
        map: 'Map7',
        isVisible: true,
        talkToBoss: false,
        preFight: true,
        inFight: false,
        postFight: false,
        runAway: false,
        dialogueBeforeOnce: false,
        dialogueAfterOnce: true,
        dialogueAfterLeaving: false,
        startAfterDialogueWhenAnimEnds: true,
        poisonScreen: false,
        poisonColourOpacity: 0,
      });

      game.update(0);

      expect(game.startCutscene).toHaveBeenCalled();
      expect(game.cutscenes.some(c => c instanceof Map7ElyvorgIngameCutsceneAfterFight)).toBe(true);
      expect(game.boss.dialogueAfterOnce).toBe(false);
      expect(game.boss.dialogueAfterLeaving).toBe(true);
      expect(game.boss.postFight).toBe(true);
    });

    it('triggers Glacikal pre-fight cutscene on BonusMap1 via bossManager state', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      jest.spyOn(game, 'startCutscene');

      game.background = new BonusMap1(game);
      game.currentMap = 'BonusMap1';

      game.player = {
        update: () => { },
        clearAllStatusEffects: jest.fn(),
        x: 0,
        width: 0,
        energy: 0,
        isInvisible: true,
        invisibleTimer: 0,
        invisibleCooldown: 1000,
        invisibleActiveCooldownTimer: 0,
      };

      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.cabin = { isFullyVisible: false };
      game.background.update = () => { };

      const bossState = game.bossManager.state;
      Object.assign(bossState, {
        current: {},
        id: 'glacikal',
        map: 'BonusMap1',
        isVisible: true,
        talkToBoss: false,
        preFight: false,
        inFight: false,
        postFight: false,
        runAway: false,
        dialogueBeforeOnce: true,
        dialogueAfterOnce: false,
        dialogueAfterLeaving: false,
        startAfterDialogueWhenAnimEnds: false,
        poisonScreen: false,
        poisonColourOpacity: 0,
      });
      game.menu.difficulty.setDifficulty = jest.fn();

      game.update(0);

      expect(game.startCutscene).toHaveBeenCalled();
      expect(game.cutscenes.some(c => c instanceof BonusMap1GlacikalIngameCutsceneBeforeFight)).toBe(true);
      expect(game.boss.dialogueBeforeOnce).toBe(false);
      expect(game.boss.preFight).toBe(true);
      expect(game.boss.postFight).toBe(false);
    });

    it('triggers Glacikal post-fight cutscene on BonusMap1 via bossManager state', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      jest.spyOn(game, 'startCutscene');

      game.background = new BonusMap1(game);
      game.currentMap = 'BonusMap1';

      game.player = {
        update: () => { },
        x: 0,
        width: 0,
        energy: 100,
        isInvisible: false,
        invisibleTimer: 0,
        invisibleCooldown: 1000,
        invisibleActiveCooldownTimer: 0,
      };

      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.cabin = { isFullyVisible: false };
      game.background.update = () => { };

      const bossState = game.bossManager.state;
      Object.assign(bossState, {
        current: {},
        id: 'glacikal',
        map: 'BonusMap1',
        isVisible: true,
        talkToBoss: false,
        preFight: true,
        inFight: false,
        postFight: false,
        runAway: false,
        dialogueBeforeOnce: false,
        dialogueAfterOnce: true,
        dialogueAfterLeaving: false,
        startAfterDialogueWhenAnimEnds: true,
        poisonScreen: false,
        poisonColourOpacity: 0,
      });

      game.update(0);

      expect(game.startCutscene).toHaveBeenCalled();
      expect(game.cutscenes.some(c => c instanceof BonusMap1GlacikalIngameCutsceneAfterFight)).toBe(true);
      expect(game.boss.dialogueAfterOnce).toBe(false);
      expect(game.boss.dialogueAfterLeaving).toBe(true);
      expect(game.boss.postFight).toBe(true);
    });

    it('uses default enterCabin=290 and sets openDoor="submarineDoorOpening" for Map3 (and plays it)', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.saveGameState = jest.fn();
      game.menu.wardrobe.currentSkin = { id: 'defaultSkin' };
      game.menu.audioSettings.getState = () => ({});

      const playSpy = jest.spyOn(game.audioHandler.cutsceneSFX, 'playSound');

      game.background = new Map3(game);
      game.currentMap = 'Map3';
      game.cabin = { isFullyVisible: true, x: 100, width: 1000 };
      game.player = { update: () => { }, x: 100 + 290, width: 10 };
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.background.update = () => { };

      game.update(0);

      expect(playSpy).toHaveBeenCalledWith('submarineDoorOpening');
    });

    [
      { name: 'Map1', cls: Map1EndCutscene },
      { name: 'Map2', cls: Map2EndCutscene },
      { name: 'Map3', cls: Map3EndCutscene },
      { name: 'Map4', cls: Map4EndCutscene },
      { name: 'Map5', cls: Map5EndCutscene },
      { name: 'Map6', cls: Map6EndCutscene },
      { name: 'Map7', cls: Map7EndCutscene },
    ].forEach(({ name, cls }) => {
      it(`triggers end-of-map cutscene for ${name} when player enters cabin`, () => {
        const game = new Game(canvas, canvas.width, canvas.height);

        game.saveGameState = jest.fn();
        game.menu.wardrobe.currentSkin = { id: 'defaultSkin' };
        game.menu.audioSettings.getState = () => ({});
        jest.spyOn(game, 'startCutscene');
        game.background = { constructor: { name }, update: () => { } };
        game.currentMap = name;
        game.cabin = { isFullyVisible: true, x: 100, width: 1000 };
        game.player = { update: () => { }, x: 660, width: 10 };
        game.menu.pause.isPaused = false;
        game.tutorial.tutorialPause = false;
        game.update(0);
        expect(game.startCutscene).toHaveBeenCalled();
        expect(game.currentCutscene).toBeInstanceOf(cls);
        expect(game.isEndCutscene).toBe(true);
        expect(game.isPlayerInGame).toBe(false);
      });
    });

    it('converts coins to creditCoins on cabin entry (floors coins) and saves', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.saveGameState = jest.fn();
      game.menu.wardrobe.currentSkin = { id: 'defaultSkin' };
      game.menu.audioSettings.getState = () => ({});

      game.creditCoins = 10;
      game.coins = 5.9;

      game.background = { constructor: { name: 'Map1' }, update: () => { } };
      game.currentMap = 'Map1';
      game.cabin = { isFullyVisible: true, x: 100, width: 1000 };
      game.player = { update: () => { }, x: 500, width: 10 };
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;

      game.update(0);

      expect(game.creditCoins).toBe(15);
      expect(game.saveGameState).toHaveBeenCalled();
    });

    it('caps creditCoins at 999 on cabin entry', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.saveGameState = jest.fn();
      game.menu.wardrobe.currentSkin = { id: 'defaultSkin' };
      game.menu.audioSettings.getState = () => ({});

      game.creditCoins = 998;
      game.coins = 10;

      game.background = { constructor: { name: 'Map1' }, update: () => { } };
      game.currentMap = 'Map1';
      game.cabin = { isFullyVisible: true, x: 100, width: 1000 };
      game.player = { update: () => { }, x: 500, width: 10 };
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;

      game.update(0);

      expect(game.creditCoins).toBe(999);
      expect(game.saveGameState).toHaveBeenCalled();
    });

    it('does not save or change creditCoins when coins are <= 0 on cabin entry', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.saveGameState = jest.fn();
      game.menu.wardrobe.currentSkin = { id: 'defaultSkin' };
      game.menu.audioSettings.getState = () => ({});

      game.creditCoins = 123;
      game.coins = -5;

      game.background = { constructor: { name: 'Map1' }, update: () => { } };
      game.currentMap = 'Map1';
      game.cabin = { isFullyVisible: true, x: 100, width: 1000 };
      game.player = { update: () => { }, x: 500, width: 10 };
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;

      game.update(0);

      expect(game.creditCoins).toBe(123);
      expect(game.saveGameState).not.toHaveBeenCalled();
    });
  });

  // ------------------------------------------------------------
  // Draw
  // ------------------------------------------------------------
  describe('draw()', () => {
    let game;

    beforeEach(() => {
      game = new Game(canvas, canvas.width, canvas.height);
      game.background = { draw: jest.fn() };
      game.cabinAppeared = true;
      game.cabin = { draw: jest.fn() };
      game.penguinAppeared = true;
      game.penguini = { draw: jest.fn() };
      game.powerUps = [{ draw: jest.fn() }];
      game.powerDowns = [{ draw: jest.fn() }];
      game.behindPlayerParticles = [{ draw: jest.fn() }];
      game.player = { draw: jest.fn(), isUnderwater: false, isInvisible: false };
      game.enemies = [{ draw: jest.fn() }];
      game.particles = [{ draw: jest.fn() }];
      game.collisions = [{ draw: jest.fn() }];
      game.floatingMessages = [{ draw: jest.fn() }];
      game.cutscenes = [{ draw: jest.fn() }];
      game.animatedToasts = [];
      game.tutorial = { draw: jest.fn() };
      game.UI = { draw: jest.fn() };
      ctx.clearRect.mockClear();
      ctx.fillRect.mockClear();
    });

    it('in co-op draws every Firedog, Player 1 last (in front), with name tags', () => {
      const order = [];
      game.player.draw.mockImplementation(() => order.push('P1'));
      Object.assign(game.player, { x: 0, y: 200, width: 100, height: 90 });
      const partner = { draw: jest.fn(() => order.push('P2')), x: 300, y: 200, width: 100, height: 90, displayName: 'P2' };
      game.players = [game.player, partner];
      ctx.fillText = jest.fn();
      ctx.strokeText = jest.fn();

      game.draw(ctx);

      expect(order).toEqual(['P2', 'P1']);
      expect(game.localPlayer === game.player).toBe(true);
      expect(ctx.fillText).toHaveBeenCalledWith('P1', 50, 196);
      expect(ctx.fillText).toHaveBeenCalledWith('P2', 350, 196);
    });

    it("on the game of the player who plays Player 2, Player 2 is drawn last (in front), name tag too", () => {
      const order = [];
      game.player.draw.mockImplementation(() => order.push('P1'));
      Object.assign(game.player, { x: 0, y: 200, width: 100, height: 90 });
      const partner = { draw: jest.fn(() => order.push('P2')), x: 0, y: 200, width: 100, height: 90, displayName: 'P2' };
      game.players = [game.player, partner];
      game.localPlayerIndex = 1;
      ctx.fillText = jest.fn();
      ctx.strokeText = jest.fn();

      game.draw(ctx);

      expect(order).toEqual(['P1', 'P2']);
      expect(game.localPlayer === partner).toBe(true);
      const tags = ctx.fillText.mock.calls.filter(c => c[0] === 'P1' || c[0] === 'P2');
      expect(tags.map(c => c[0])).toEqual(['P1', 'P2']);
      expect(tags[1]).toEqual(['P2', 50, 196]);
      expect(tags[0][2]).toBeLessThan(196);
    });

    it('localPlayer falls back to Player 1 when its index has no Firedog', () => {
      game.localPlayerIndex = 3;
      expect(game.localPlayer === game.player).toBe(true);
    });

    it('in singleplayer draws no name tags', () => {
      ctx.fillText = jest.fn();
      ctx.strokeText = jest.fn();

      game.draw(ctx);

      expect(ctx.fillText).not.toHaveBeenCalledWith('P1', expect.anything(), expect.anything());
    });

    it('clears canvas and calls draw on all visible entities and UI', () => {
      game.draw(ctx);
      expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, game.width, game.height);
      expect(game.background.draw).toHaveBeenCalledWith(ctx);
      [
        game.cabin, game.penguini, game.powerUps[0], game.powerDowns[0],
        game.behindPlayerParticles[0], game.player, game.enemies[0],
        game.particles[0], game.collisions[0], game.floatingMessages[0],
        game.cutscenes[0]
      ].forEach(entity => {
        expect(entity.draw).toHaveBeenCalledWith(ctx);
      });
      expect(game.UI.draw).not.toHaveBeenCalled();
    });

    it('draws underwater overlay when player.isUnderwater is true', () => {
      game.player.isUnderwater = true;
      game.player.isInvisible = false;
      game.draw(ctx);
      expect(ctx.fillRect).toHaveBeenCalledTimes(1);
    });

    it('draws poison overlay when boss fight poison screen effect is active', () => {
      game.player.isUnderwater = false;
      game.player.isInvisible = false;

      const bossState = game.bossManager.state;
      Object.assign(bossState, {
        inFight: true,
        screenEffect: {
          active: true,
          opacity: 0.5,
          rgb: [0, 255, 0],
          fadeInSpeed: 1,
        },
      });

      jest.spyOn(game, 'bossInFight', 'get').mockReturnValue(true);

      game.draw(ctx);

      expect(ctx.fillRect).toHaveBeenCalledTimes(1);
    });

    it('draws invisible overlay when player.isInvisible is true', () => {
      game.player.isUnderwater = false;
      game.player.isInvisible = true;
      game.invisibleColourOpacity = 0.5;
      game.draw(ctx);
      expect(ctx.fillRect).toHaveBeenCalledTimes(1);
    });
  });

  describe('enterCabin & door sound branches', () => {
    it('sets enterCabin=570 and openDoor="walkingCutsceneSound" for Map7 and plays sound', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.saveGameState = jest.fn();
      game.menu.wardrobe.currentSkin = { id: 'defaultSkin' };
      game.menu.audioSettings.getState = () => ({});

      jest.spyOn(game.audioHandler.cutsceneSFX, 'playSound');

      game.background = new Map7(game);
      game.currentMap = 'Map7';
      game.cabin = { isFullyVisible: true, x: 100, width: 1000 };
      game.player = { update: () => { }, x: 100 + 570, width: 10 };
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.background.update = () => { };

      game.update(0);

      expect(game.audioHandler.cutsceneSFX.playSound)
        .toHaveBeenCalledWith('walkingCutsceneSound');
    });

    it('sets enterCabin=290 and openDoor="doorOpening" for non-Map3/Map7 maps and plays sound', () => {
      const game = new Game(canvas, canvas.width, canvas.height);

      game.saveGameState = jest.fn();
      game.menu.wardrobe.currentSkin = { id: 'defaultSkin' };
      game.menu.audioSettings.getState = () => ({});

      jest.spyOn(game.audioHandler.cutsceneSFX, 'playSound');

      game.background = { constructor: { name: 'Map4' }, update: () => { } };
      game.currentMap = 'Map4';
      game.cabin = { isFullyVisible: true, x: 100, width: 1000 };
      game.player = { update: () => { }, x: 100 + 290, width: 10 };
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;

      game.update(0);

      expect(game.audioHandler.cutsceneSFX.playSound)
        .toHaveBeenCalledWith('doorOpening');
    });
  });

  describe('tutorial overlay drawing', () => {
    it('draws tutorial overlay when isTutorialActive && currentMap === "Map1"', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.background = { draw: () => { } };
      game.tutorial = { draw: jest.fn(), update: () => { }, tutorialPause: false };
      game.UI = { draw: () => { } };
      game.player = { draw: () => { }, isUnderwater: false, isInvisible: false };
      game.isTutorialActive = true;
      game.currentMap = 'Map1';

      game.draw(ctx);
      expect(game.tutorial.draw).toHaveBeenCalledWith(ctx);
    });

    it('does not draw tutorial overlay when on other maps or tutorial is inactive', () => {
      const game = new Game(canvas, canvas.width, canvas.height);
      game.background = { draw: () => { } };
      game.tutorial = { draw: jest.fn(), update: () => { }, tutorialPause: false };
      game.UI = { draw: () => { } };
      game.player = { draw: () => { }, isUnderwater: false, isInvisible: false };

      game.isTutorialActive = true;
      game.currentMap = 'Map2';
      game.draw(ctx);
      expect(game.tutorial.draw).not.toHaveBeenCalled();

      game.isTutorialActive = false;
      game.currentMap = 'Map1';
      game.draw(ctx);
      expect(game.tutorial.draw).not.toHaveBeenCalled();
    });
  });

  // ------------------------------------------------------------
  // Update loop – pause, gameOver, cabin & particles
  // ------------------------------------------------------------
  describe('update() – pause, gameOver, cabin & particles', () => {
    let game;

    beforeEach(() => {
      game = new Game(canvas, canvas.width, canvas.height);
      game.background = { update: jest.fn(), totalDistanceTraveled: 0 };
      game.player = { update: jest.fn(), isUnderwater: false, x: 0, width: 0 };
      game.cabin = { isFullyVisible: false };
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
    });

    it('does nothing when game is paused', () => {
      game.menu.pause.isPaused = true;
      game.time = 123;
      game.update(50);
      expect(game.background.update).not.toHaveBeenCalled();
      expect(game.player.update).not.toHaveBeenCalled();
      expect(game.time).toBe(123);
    });

    it('sets speed to zero when gameOver is true', () => {
      game.gameOver = true;
      game.speed = 7;
      game.update(16);
      expect(game.speed).toBe(0);
    });

    it('does not increase time when cabin.isFullyVisible is true', () => {
      game.cabin.isFullyVisible = true;
      game.time = 500;
      game.update(20);
      expect(game.time).toBe(500);
    });

    it('trims particles array to maxParticles', () => {
      game.maxParticles = 3;
      game.particles = Array(5).fill().map(() => ({ update: () => { }, markedForDeletion: false }));
      game.update(0);
      expect(game.particles).toHaveLength(3);
    });

    it('keeps SpinningChicks particles when trimming (prioritized keep set)', () => {
      game.maxParticles = 3;

      const chick1 = Object.create(SpinningChicks.prototype);
      chick1.update = jest.fn();
      chick1.markedForDeletion = false;
      chick1._isSpinningChicks = true;

      const chick2 = Object.create(SpinningChicks.prototype);
      chick2.update = jest.fn();
      chick2.markedForDeletion = false;
      chick2._isSpinningChicks = true;

      const evictable = Array(5).fill().map(() => ({ update: () => { }, markedForDeletion: false }));

      game.particles = [chick1, evictable[0], chick2, evictable[1], evictable[2], evictable[3], evictable[4]];

      game.update(0);

      expect(game.particles).toHaveLength(3);
      expect(game.particles.filter(p => p instanceof SpinningChicks)).toHaveLength(2);
    });
  });

  // ------------------------------------------------------------
  // Audio mapping checks
  // ------------------------------------------------------------
  describe('update() – audio mapping behavior', () => {
    let game;

    beforeEach(() => {
      game = new Game(canvas, canvas.width, canvas.height);
      game.background = { update: () => { }, totalDistanceTraveled: 0 };
      game.player = { update: () => { }, isUnderwater: false, x: 0, width: 0 };
      game.cabin = { isFullyVisible: false };
      game.menu.pause.isPaused = false;
      game.tutorial.tutorialPause = false;
      game.enemies = [];
    });

    it('fades out "elyvorg_meteor_falling_sound" when the last MeteorAttack is removed', () => {
      game.audioHandler.enemySFX.isPlaying = jest.fn(name => name === 'elyvorg_meteor_falling_sound');
      game.audioHandler.enemySFX.fadeOutAndStop = jest.fn();
      game.audioHandler.enemySFX.stopSound = jest.fn();

      game.enemies = [{
        markedForDeletion: true,
        loopingSoundId: 'elyvorg_meteor_falling_sound',
        loopingSoundFadeOut: true,
        update: jest.fn(),
        draw: jest.fn(),
      }];

      game.update(1);

      expect(game.audioHandler.enemySFX.fadeOutAndStop)
        .toHaveBeenCalledWith('elyvorg_meteor_falling_sound', 2000);
    });

    it('stops goblinRunSound when the last Goblin is removed', () => {
      game.audioHandler.enemySFX.isPlaying = jest.fn(() => true);
      game.audioHandler.enemySFX.stopSound = jest.fn();
      game.audioHandler.enemySFX.fadeOutAndStop = jest.fn();

      game.enemies = [{
        markedForDeletion: true,
        loopingSoundId: 'goblinRunSound',
        loopingSoundFadeOut: false,
        update: jest.fn(),
        draw: jest.fn(),
      }];

      game.update(1);

      expect(game.audioHandler.enemySFX.stopSound)
        .toHaveBeenCalledWith('goblinRunSound');
    });
  });
});
