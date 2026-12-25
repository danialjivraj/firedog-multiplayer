import { GuestFlow, HostFlow } from '../../game/multiplayer/coopFlow.js';

function makeGame() {
  const game = { gameOver: false, isPlayerInGame: true, cutsceneActive: false, currentMenu: null, menu: {} };
  const pause = {
    isPaused: false,
    pausedBy: null,
    togglePause: jest.fn(() => {
      pause.isPaused = !pause.isPaused;
      pause.pausedBy = null;
      game.currentMenu = pause.isPaused ? pause : null;
    }),
  };
  game.menu.pause = pause;
  return game;
}

const wire = (value) => JSON.parse(JSON.stringify(value));

function pair() {
  const hostGame = makeGame();
  const guestGame = makeGame();
  const restart = jest.fn(() => { guestGame.gameOver = false; });
  const host = new HostFlow(hostGame, { partnerName: () => 'Ember' });
  const guest = new GuestFlow(guestGame, { hostName: () => 'Dan', restart });
  return {
    hostGame, guestGame, host, guest, restart,
    toGuest: () => guest.follow(wire(host.state())),
    toHost: () => host.receive(wire(guest.asks())),
  };
}

describe('HostFlow', () => {
  it('says whether it is paused or over, which run it is in, and what it has dealt with', () => {
    const { hostGame, host } = pair();
    expect(host.state()).toEqual({ n: 0, p: 0, o: 0, pr: 0 });
    hostGame.menu.pause.isPaused = true;
    hostGame.gameOver = true;
    host.restarted();
    expect(host.state()).toEqual({ n: 1, p: 1, pb: 0, o: 1, pr: 0 });
  });

  it('says who paused: the host (pb 0) or the guest (pb 1)', () => {
    const { hostGame, host } = pair();
    hostGame.menu.pause.togglePause();
    expect(host.state().pb).toBe(0);
    hostGame.menu.pause.togglePause();
    host.receive({ n: 0, pa: [1, 1] });
    expect(host.state().pb).toBe(1);
  });

  it("does not resume for the guest a pause the host made: only the player who paused resumes", () => {
    const { hostGame, host } = pair();
    hostGame.menu.pause.togglePause();
    host.receive({ n: 0, pa: [1, 1] });
    host.receive({ n: 0, pa: [2, 0] });
    expect(hostGame.menu.pause.isPaused).toBe(true);
    expect(hostGame.menu.pause.pausedBy).toBeNull();
    expect(host.state()).toMatchObject({ p: 1, pb: 0, pr: 2 });
  });

  it("pauses and resumes for the guest, saying who paused", () => {
    const { hostGame, host } = pair();
    expect(host.receive({ n: 0, pa: [1, 1] })).toBe(true);
    expect(hostGame.menu.pause.isPaused).toBe(true);
    expect(hostGame.menu.pause.pausedBy).toBe('Ember');
    expect(host.state().pr).toBe(1);

    host.receive({ n: 0, pa: [2, 0] });
    expect(hostGame.menu.pause.isPaused).toBe(false);
    expect(host.state().pr).toBe(2);
  });

  it('deals with each pause request once, and never with an older one', () => {
    const { hostGame, host } = pair();
    host.receive({ n: 0, pa: [2, 1] });
    host.receive({ n: 0, pa: [2, 1] });
    host.receive({ n: 0, pa: [1, 0] });
    expect(hostGame.menu.pause.togglePause).toHaveBeenCalledTimes(1);
    expect(hostGame.menu.pause.isPaused).toBe(true);
  });

  it("stays paused while the host is in one of the pause screen's menus (Settings)", () => {
    const { hostGame, host } = pair();
    host.receive({ n: 0, pa: [1, 1] });
    hostGame.currentMenu = { name: 'settings' };
    host.receive({ n: 0, pa: [2, 0] });
    expect(hostGame.menu.pause.isPaused).toBe(true);
    expect(host.state().pr).toBe(2);
  });

  it('does not pause a game that is over, nor one not being played', () => {
    const { hostGame, host } = pair();
    hostGame.gameOver = true;
    host.receive({ n: 0, pa: [1, 1] });
    hostGame.gameOver = false;
    hostGame.isPlayerInGame = false;
    host.receive({ n: 0, pa: [2, 1] });
    expect(hostGame.menu.pause.togglePause).not.toHaveBeenCalled();
  });

  it("the guest's Firedog falling ends the game", () => {
    const { hostGame, host } = pair();
    host.receive({ n: 0, d: 1 });
    expect(hostGame.gameOver).toBe(true);
  });

  it('ignores reports about an earlier run, and ones that make no sense', () => {
    const { hostGame, host } = pair();
    host.restarted();
    expect(host.receive({ n: 0, d: 1, pa: [1, 1] })).toBe(false);
    expect(host.receive({ d: 1 })).toBe(false);
    expect(host.receive(null)).toBe(false);
    expect(host.receive({ n: 1, pa: 'pause', d: 'yes' })).toBe(true);
    expect(hostGame.gameOver).toBe(false);
    expect(hostGame.menu.pause.isPaused).toBe(false);
  });
});

describe('either player in Settings while paused (ms)', () => {
  const settings = { name: 'settings' };

  it("the host's state says so while the host is in Settings, and not on the pause screen or unpaused", () => {
    const { hostGame, host } = pair();
    expect(host.state().ms).toBeUndefined();
    hostGame.menu.pause.togglePause();
    expect(host.state().ms).toBeUndefined();
    hostGame.currentMenu = settings;
    expect(host.state().ms).toBe(1);
    hostGame.currentMenu = hostGame.menu.pause;
    expect(host.state().ms).toBeUndefined();
  });

  it("the guest following: its Resume waits while the host is in Settings", () => {
    const { hostGame, guestGame, toGuest } = pair();
    hostGame.menu.pause.togglePause();
    hostGame.currentMenu = settings;
    toGuest();
    expect(guestGame.menu.pause.otherBusy).toBe('Dan');
    hostGame.currentMenu = hostGame.menu.pause;
    toGuest();
    expect(guestGame.menu.pause.otherBusy).toBeNull();
  });

  it('the guest asks with ms while in Settings, and reports every time while paused', () => {
    const { guestGame, guest } = pair();
    expect(guest.mustReport).toBe(false);
    guestGame.menu.pause.togglePause();
    guest.watch();
    expect(guest.mustReport).toBe(true);
    expect(guest.asks().ms).toBeUndefined();
    guestGame.currentMenu = settings;
    expect(guest.asks().ms).toBe(1);
  });

  it("the host: its Resume waits while the guest says it is in Settings, and not once a report says otherwise", () => {
    const { hostGame, host } = pair();
    hostGame.menu.pause.togglePause();
    host.receive({ n: 0, ms: 1 });
    expect(host.partnerBusy).toBe(true);
    expect(hostGame.menu.pause.otherBusy).toBe('Ember');
    host.receive({ n: 0 });
    expect(host.partnerBusy).toBe(false);
    expect(hostGame.menu.pause.otherBusy).toBeNull();
  });

  it('a report about an earlier run says nothing of it; nor does one while not paused', () => {
    const { hostGame, host } = pair();
    host.receive({ n: 0, ms: 1 });
    expect(host.partnerBusy).toBe(false);
    hostGame.menu.pause.togglePause();
    host.restarted();
    host.receive({ n: 0, ms: 1 });
    expect(host.partnerBusy).toBe(false);
  });

  it('the host unpaused: what it knew of the guest in Settings goes', () => {
    const { hostGame, host } = pair();
    hostGame.menu.pause.togglePause();
    host.receive({ n: 0, ms: 1 });
    hostGame.menu.pause.togglePause();
    host.state();
    expect(host.partnerBusy).toBe(false);
  });
});

describe('GuestFlow', () => {
  it('asks for nothing but its run until there is something to ask', () => {
    const { guest } = pair();
    guest.watch();
    expect(guest.asking).toBe(false);
    expect(guest.asks()).toEqual({ n: 0 });
  });

  it('this player pausing pauses the host; resuming resumes it', () => {
    const { hostGame, guestGame, guest, toHost, toGuest } = pair();
    guestGame.menu.pause.togglePause();
    guest.watch();
    expect(guest.asking).toBe(true);
    expect(guest.asks()).toEqual({ n: 0, pa: [1, 1] });
    toHost();
    expect(hostGame.menu.pause.isPaused).toBe(true);
    toGuest();
    expect(guest.asking).toBe(false);
    expect(guest.asks()).toEqual({ n: 0 });
    expect(guestGame.menu.pause.isPaused).toBe(true);
    expect(guestGame.menu.pause.pausedBy).toBeNull();

    guestGame.menu.pause.togglePause();
    guest.watch();
    toHost();
    toGuest();
    expect([hostGame.menu.pause.isPaused, guestGame.menu.pause.isPaused]).toEqual([false, false]);
  });

  it("follows the host's pause, saying the host paused", () => {
    const { hostGame, guestGame, guest, toGuest } = pair();
    hostGame.menu.pause.togglePause();
    expect(toGuest()).toBe(true);
    expect(guestGame.menu.pause.isPaused).toBe(true);
    expect(guestGame.menu.pause.pausedBy).toBe('Dan');
    guest.watch();
    expect(guest.asking).toBe(false);

    hostGame.menu.pause.togglePause();
    toGuest();
    expect(guestGame.menu.pause.isPaused).toBe(false);
  });

  it('keeps its own pause until the host has dealt with it, then follows the host', () => {
    const { hostGame, guestGame, guest, toHost, toGuest } = pair();
    guestGame.menu.pause.togglePause();
    guest.watch();
    toGuest();
    expect(guestGame.menu.pause.isPaused).toBe(true);

    hostGame.currentMenu = { name: 'gameOver' };
    hostGame.gameOver = true;
    toHost();
    toGuest();
    expect(guestGame.menu.pause.isPaused).toBe(false);
  });

  it('a resume pressed just before a message from the host comes is not undone by it', () => {
    const { hostGame, guestGame, guest, toHost, toGuest } = pair();
    guestGame.menu.pause.togglePause();
    guest.watch();
    toHost();
    toGuest();
    guestGame.menu.pause.togglePause();
    toGuest();
    expect(guestGame.menu.pause.isPaused).toBe(false);
    expect(guest.asks().pa).toEqual([2, 0]);
    toHost();
    toGuest();
    expect([hostGame.menu.pause.isPaused, guestGame.menu.pause.isPaused]).toEqual([false, false]);
  });

  it("the host's pause is the host's to resume: a resume from here is put back by the host's word", () => {
    const { hostGame, guestGame, guest, toHost, toGuest } = pair();
    hostGame.menu.pause.togglePause();
    toGuest();
    expect(guestGame.menu.pause.pausedBy).toBe('Dan');
    guestGame.menu.pause.togglePause();
    guest.watch();
    toHost();
    toGuest();
    expect([hostGame.menu.pause.isPaused, guestGame.menu.pause.isPaused]).toEqual([true, true]);
    expect(guestGame.menu.pause.pausedBy).toBe('Dan');
  });

  it("both pausing at once: the host heard its own first, so the pause is the host's on both", () => {
    const { hostGame, guestGame, guest, toHost, toGuest } = pair();
    hostGame.menu.pause.togglePause();
    guestGame.menu.pause.togglePause();
    guest.watch();
    expect(guestGame.menu.pause.pausedBy).toBeNull();
    toHost();
    toGuest();
    expect([hostGame.menu.pause.pausedBy, guestGame.menu.pause.pausedBy]).toEqual([null, 'Dan']);
  });

  it("this player's pause is its own on both games", () => {
    const { hostGame, guestGame, guest, toHost, toGuest } = pair();
    guestGame.menu.pause.togglePause();
    guest.watch();
    toHost();
    toGuest();
    expect([hostGame.menu.pause.pausedBy, guestGame.menu.pause.pausedBy]).toEqual(['Ember', null]);
  });

  it("this Firedog falling: asks the host to end the game, until it has", () => {
    const { hostGame, guestGame, guest, toHost, toGuest } = pair();
    guestGame.gameOver = true;
    expect(guest.asking).toBe(true);
    expect(guest.asks().d).toBe(1);
    toHost();
    expect(hostGame.gameOver).toBe(true);
    toGuest();
    expect(guest.asking).toBe(false);
    expect(guest.asks().d).toBeUndefined();
  });

  it("the host's game over is this game's too", () => {
    const { hostGame, guestGame, toGuest } = pair();
    hostGame.gameOver = true;
    toGuest();
    expect(guestGame.gameOver).toBe(true);
  });

  it('starts again when the host does, once, and leaves the old run behind', () => {
    const { host, hostGame, guestGame, guest, restart, toGuest } = pair();
    hostGame.gameOver = true;
    toGuest();
    const old = wire(host.state());

    hostGame.gameOver = false;
    host.restarted();
    toGuest();
    toGuest();
    expect(restart).toHaveBeenCalledTimes(1);
    expect(guestGame.gameOver).toBe(false);
    expect(guest.asks()).toEqual({ n: 1 });

    expect(guest.follow(old)).toBe(false);
    expect(guestGame.gameOver).toBe(false);
    expect(restart).toHaveBeenCalledTimes(1);
  });

  it('ignores a state that makes no sense', () => {
    const { guest, guestGame } = pair();
    for (const state of [undefined, null, 'f', {}, { n: 'x' }, { n: 1.5 }]) expect(guest.follow(state)).toBe(false);
    expect(guest.follow({ n: 0, p: 'yes', o: 'yes', pr: 'x' })).toBe(true);
    expect(guestGame.gameOver).toBe(false);
    expect(guestGame.menu.pause.isPaused).toBe(false);
  });
});

function makeScene(lines = 4) {
  const scene = {
    dialogue: Array.from({ length: lines }, (_, i) => ({ dialogue: `Line ${i}... and the rest of it.` })),
    dialogueIndex: 0,
    textIndex: 0,
    finished: false,
    pause: false,
    continueDialogue: false,
    typedOutOnEnter: [],
    enterOrLeftClick: jest.fn(() => {
      scene.typedOutOnEnter.push(scene.textIndex === scene.dialogue[scene.dialogueIndex].dialogue.length);
      if (scene.dialogueIndex < scene.dialogue.length - 1) {
        scene.dialogueIndex++;
        scene.textIndex = 0;
      } else {
        scene.finished = true;
      }
    }),
    skip: jest.fn(() => { scene.finished = true; }),
    jumpToDialogue: jest.fn((index) => {
      scene.dialogueIndex = index;
      scene.textIndex = 0;
    }),
  };
  return scene;
}

function inCabin(game, scene = makeScene()) {
  game.cutsceneActive = true;
  game.isEndCutscene = true;
  game.currentCutscene = scene;
  game.isPlayerInGame = false;
  return scene;
}

function cabinPair() {
  const p = pair();
  p.guestGame.enterCabin = jest.fn(() => inCabin(p.guestGame));
  p.guestGame.restartActiveCutscene = jest.fn(() => inCabin(p.guestGame));
  return p;
}

describe('the end cutscene (the host moves the story on)', () => {
  it('the host tells which end cutscene it shows, its line, how much is typed, and whether it ended', () => {
    const { hostGame, host } = cabinPair();
    expect(host.state().cs).toBeUndefined();

    const scene = inCabin(hostGame);
    scene.dialogueIndex = 2;
    scene.textIndex = 7.6;
    expect(host.state().cs).toEqual(['end', 1, 2, 7, 0, 0]);
    scene.finished = true;
    expect(host.state().cs).toEqual(['end', 1, 2, 7, 1, 0]);

    inCabin(hostGame);
    expect(host.state().cs).toEqual(['end', 2, 0, 0, 0, 0]);

    hostGame.isEndCutscene = false;
    hostGame.isPlayerInGame = true;
    hostGame.boss = { talkToBoss: true };
    hostGame.currentCutscene = makeScene();
    expect(host.state().cs).toEqual(['boss', 3, 0, 0, 0, 0]);
  });

  it('the guest goes into the cabin with the host, and starts again when the host does', () => {
    const { hostGame, guestGame, guest, toGuest } = cabinPair();
    inCabin(hostGame);
    toGuest();
    toGuest();
    expect(guestGame.enterCabin).toHaveBeenCalledTimes(1);
    expect(guest.scenes).toBe(1);
    const first = guestGame.currentCutscene;

    inCabin(hostGame);
    toGuest();
    expect(guestGame.restartActiveCutscene).toHaveBeenCalledTimes(1);
    expect(guestGame.currentCutscene === first).toBe(false);
    expect(guestGame.enterCabin).toHaveBeenCalledTimes(1);
  });

  it("follows the host's lines, running each Enter on a line typed out, as the host's was", () => {
    const { hostGame, guestGame, toGuest } = cabinPair();
    const hostScene = inCabin(hostGame);
    toGuest();
    const scene = guestGame.currentCutscene;

    hostScene.dialogueIndex = 3;
    toGuest();
    expect(scene.dialogueIndex).toBe(3);
    expect(scene.enterOrLeftClick).toHaveBeenCalledTimes(3);
    expect(scene.typedOutOnEnter).toEqual([true, true, true]);
    expect(scene.textIndex).toBe(0);
  });

  it("catches up with the host's typing, and never takes it back", () => {
    const { hostGame, guestGame, toGuest } = cabinPair();
    const hostScene = inCabin(hostGame);
    toGuest();
    const scene = guestGame.currentCutscene;
    scene.pause = true;

    hostScene.textIndex = 9;
    toGuest();
    expect([scene.textIndex, scene.pause]).toEqual([9, false]);

    scene.textIndex = 14;
    toGuest();
    expect(scene.textIndex).toBe(14);

    hostScene.textIndex = 999;
    toGuest();
    expect(scene.textIndex).toBe(scene.dialogue[0].dialogue.length);
  });

  it("ends as the host's did: with the last line's Enter, or skipped", () => {
    const enterGame = cabinPair();
    const hostScene = inCabin(enterGame.hostGame);
    enterGame.toGuest();
    hostScene.dialogueIndex = 3;
    hostScene.finished = true;
    enterGame.toGuest();
    const scene = enterGame.guestGame.currentCutscene;
    expect(scene.finished).toBe(true);
    expect(scene.enterOrLeftClick).toHaveBeenCalledTimes(4);
    expect(scene.skip).not.toHaveBeenCalled();

    const skipGame = cabinPair();
    const skipped = inCabin(skipGame.hostGame);
    skipGame.toGuest();
    skipped.dialogueIndex = 1;
    skipped.finished = true;
    skipGame.toGuest();
    const skippedHere = skipGame.guestGame.currentCutscene;
    expect(skippedHere.skip).toHaveBeenCalledTimes(1);
    expect(skippedHere.enterOrLeftClick).toHaveBeenCalledTimes(1);

    skipGame.toGuest();
    expect(skippedHere.skip).toHaveBeenCalledTimes(1);
  });

  it('steps into the cabin once another cutscene of its own is over, not over it', () => {
    const { hostGame, guestGame, toGuest } = cabinPair();
    inCabin(hostGame);
    guestGame.cutsceneActive = true;
    toGuest();
    expect(guestGame.enterCabin).not.toHaveBeenCalled();

    guestGame.cutsceneActive = false;
    toGuest();
    expect(guestGame.enterCabin).toHaveBeenCalledTimes(1);
  });

  it("a Firedog falling as the host's reaches the cabin: both go in all the same", () => {
    const { hostGame, guestGame, guest, toHost, toGuest } = cabinPair();
    const gameOverMenu = { menuActive: true, closeMenu: jest.fn(() => { gameOverMenu.menuActive = false; }) };
    guestGame.menu.gameOver = gameOverMenu;
    guestGame.gameOver = true;
    inCabin(hostGame);
    toHost();
    expect(hostGame.gameOver).toBe(false);

    toGuest();
    expect(guestGame.gameOver).toBe(false);
    expect(gameOverMenu.closeMenu).toHaveBeenCalledTimes(1);
    expect(guestGame.enterCabin).toHaveBeenCalledTimes(1);
    expect(guest.asking).toBe(false);
  });

  it('ignores a cutscene state that makes no sense', () => {
    const { guestGame, guest } = cabinPair();
    for (const cs of ['end', ['penguini', 2, 0, 0, 0], ['end', 2, null, 0, 0], ['end', 2, 0, 1.5, 0], ['end', '2', 0, 0, 0]]) {
      guest.follow({ n: 0, cs });
    }
    expect(guestGame.enterCabin).not.toHaveBeenCalled();
  });
});

function penguiniHere(game) {
  game.talkToPenguin = true;
  game.talkToPenguinOneTimeOnly = true;
  game.enterToTalkToPenguin = false;
  game.coins = 0;
}

function talking(game, scene = makeScene(6)) {
  game.cutsceneActive = true;
  game.currentCutscene = scene;
  game.talkToPenguinOneTimeOnly = false;
  return scene;
}

function talkEnds(game) {
  game.currentCutscene.finished = true;
  game.cutsceneActive = false;
  game.currentCutscene = null;
  game.talkToPenguin = false;
}

function penguiniPair() {
  const p = pair();
  penguiniHere(p.hostGame);
  penguiniHere(p.guestGame);
  p.guestGame.talkToPenguini = jest.fn(() => {
    const scene = talking(p.guestGame);
    scene.playerCoins = p.guestGame.coins;
  });
  return p;
}

function inStory(game, scene = makeScene()) {
  game.cutsceneActive = true;
  game.isEndCutscene = false;
  game.isPlayerInGame = false;
  game.currentCutscene = scene;
  return scene;
}

function storyPair(options) {
  const p = pair(options);
  p.guestGame.restartActiveCutscene = jest.fn(() => inStory(p.guestGame));
  return p;
}

describe("the map's story (the host moves it on)", () => {
  it('the host tells of the story before the map, as of the end cutscene', () => {
    const { hostGame, host } = storyPair();
    const scene = inStory(hostGame);
    scene.dialogueIndex = 1;
    scene.textIndex = 3;
    expect(host.state().cs).toEqual(['start', 1, 1, 3, 0, 0]);

    scene.finished = true;
    hostGame.cutsceneActive = false;
    hostGame.isPlayerInGame = true;
    expect(host.state().cs).toEqual(['start', 1, 1, 3, 1, 0]);
  });

  it("the guest follows the story it began with the map, line by line, and its skip", () => {
    const { hostGame, guestGame, guest, toGuest } = storyPair();
    const hostScene = inStory(hostGame);
    const own = inStory(guestGame);

    toGuest();
    expect(guest.scenes).toBe(1);
    expect(guestGame.restartActiveCutscene).not.toHaveBeenCalled();

    hostScene.dialogueIndex = 2;
    toGuest();
    expect(own.dialogueIndex).toBe(2);
    expect(own.typedOutOnEnter).toEqual([true, true]);

    hostScene.finished = true;
    toGuest();
    expect(own.skip).toHaveBeenCalledTimes(1);
    expect(own.finished).toBe(true);
  });

  it('starts the story again when the host does (pause, Restart)', () => {
    const { hostGame, guestGame, guest, toGuest } = storyPair();
    const first = inStory(hostGame);
    inStory(guestGame);
    toGuest();
    first.dialogueIndex = 2;
    toGuest();

    inStory(hostGame);
    toGuest();
    expect(guestGame.restartActiveCutscene).toHaveBeenCalledTimes(1);
    expect(guest.scenes).toBe(2);
    expect(guestGame.currentCutscene.dialogueIndex).toBe(0);
  });

  it('a story is not taken for one once the map is being played (a boss talk is its own)', () => {
    const { hostGame, host } = storyPair();
    inStory(hostGame);
    hostGame.boss = { talkToBoss: true };
    expect(host.state().cs).toBeUndefined();
  });
});

describe('each map played together', () => {
  it("counts its runs from its own start, and leaves anything about an earlier map behind", () => {
    const hostGame = makeGame();
    const guestGame = makeGame();
    const restart = jest.fn();
    const host = new HostFlow(hostGame, { run: 2000 });
    const guest = new GuestFlow(guestGame, { restart, run: 2000 });

    expect(host.state().n).toBe(2000);
    expect(guest.follow(wire(host.state()))).toBe(true);
    expect(restart).not.toHaveBeenCalled();

    expect(guest.follow({ n: 1003, p: 1, o: 1, pr: 0 })).toBe(false);
    expect(guestGame.gameOver).toBe(false);
    expect(host.receive({ n: 1003, d: 1 })).toBe(false);
    expect(hostGame.gameOver).toBe(false);
    expect(guest.asks()).toEqual({ n: 2000 });
  });
});

describe('the talk with Penguini (the host moves it on)', () => {
  it("the guest's Enter at Penguini asks the host's game to start the talk, until it has", () => {
    const { hostGame, guestGame, guest, toHost } = penguiniPair();
    expect(guest.asking).toBe(false);
    guestGame.enterToTalkToPenguin = true;
    expect(guest.asking).toBe(true);
    expect(guest.asks().tk).toBe(1);
    toHost();
    expect(hostGame.enterToTalkToPenguin).toBe(true);

    talking(guestGame);
    expect(guest.asking).toBe(false);
    expect(guest.asks().tk).toBeUndefined();
  });

  it('the host does not start a talk that is over, or over another cutscene', () => {
    const { hostGame, host } = penguiniPair();
    hostGame.talkToPenguinOneTimeOnly = false;
    host.receive({ n: 0, tk: 1 });
    expect(hostGame.enterToTalkToPenguin).toBe(false);
    hostGame.talkToPenguinOneTimeOnly = true;
    hostGame.cutsceneActive = true;
    host.receive({ n: 0, tk: 1 });
    expect(hostGame.enterToTalkToPenguin).toBe(false);
  });

  it("the host tells of the talk, the coins it began with, and its end until the next cutscene", () => {
    const { hostGame, host } = penguiniPair();
    const scene = talking(hostGame);
    scene.playerCoins = 42;
    scene.dialogueIndex = 3;
    expect(host.state().cs).toEqual(['penguini', 1, 3, 0, 0, 42]);
    talkEnds(hostGame);
    expect(host.state().cs).toEqual(['penguini', 1, 3, 0, 1, 42]);
    expect(host.state().cs).toEqual(['penguini', 1, 3, 0, 1, 42]);

    inCabin(hostGame);
    expect(host.state().cs.slice(0, 2)).toEqual(['end', 2]);
    host.restarted();
    hostGame.cutsceneActive = false;
    expect(host.state().cs).toBeUndefined();
  });

  it("the guest's talk is made from the host's coins, and its own coins are left as they were", () => {
    const { hostGame, guestGame, toGuest } = penguiniPair();
    hostGame.coins = 30;
    talking(hostGame).playerCoins = 30;
    guestGame.coins = 31;
    toGuest();
    expect(guestGame.talkToPenguini).toHaveBeenCalledTimes(1);
    expect(guestGame.currentCutscene.playerCoins).toBe(30);
    expect(guestGame.coins).toBe(31);
    toGuest();
    expect(guestGame.talkToPenguini).toHaveBeenCalledTimes(1);
  });

  it('the guest waits for Penguini to be at its cabin too before talking', () => {
    const { hostGame, guestGame, toGuest } = penguiniPair();
    talking(hostGame);
    guestGame.talkToPenguin = false;
    toGuest();
    expect(guestGame.talkToPenguini).not.toHaveBeenCalled();
    guestGame.talkToPenguin = true;
    toGuest();
    expect(guestGame.talkToPenguini).toHaveBeenCalledTimes(1);
  });

  it("follows the host line by line, jumps where the host skipped (Tab), and ends with the host's last Enter", () => {
    const { hostGame, guestGame, toGuest } = penguiniPair();
    const hostScene = talking(hostGame);
    toGuest();
    const scene = guestGame.currentCutscene;

    hostScene.dialogueIndex = 1;
    toGuest();
    expect(scene.enterOrLeftClick).toHaveBeenCalledTimes(1);
    expect(scene.typedOutOnEnter).toEqual([true]);

    hostScene.dialogueIndex = 4;
    toGuest();
    expect(scene.jumpToDialogue).toHaveBeenCalledWith(4);
    expect(scene.enterOrLeftClick).toHaveBeenCalledTimes(1);

    hostScene.dialogueIndex = 5;
    toGuest();
    talkEnds(hostGame);
    toGuest();
    expect(scene.enterOrLeftClick).toHaveBeenCalledTimes(3);
    expect(scene.finished).toBe(true);
    expect(scene.skip).not.toHaveBeenCalled();
  });

  it("the host's Tab plays the same fade here, and the talk goes on from the coins once it is black", () => {
    const { hostGame, guestGame, toGuest } = penguiniPair();
    const hostScene = talking(hostGame);
    toGuest();
    const scene = guestGame.currentCutscene;
    let toBlack = null;
    scene.getCoinCheckIndex = () => 4;
    scene.skipToCoinCheck = jest.fn(() => { toBlack = () => scene.jumpToDialogue(4); });

    hostScene.dialogueIndex = 4;
    toGuest();
    expect(scene.skipToCoinCheck).toHaveBeenCalledTimes(1);
    expect(scene.jumpToDialogue).not.toHaveBeenCalled();
    expect(scene.dialogueIndex).toBe(0);

    hostScene.dialogueIndex = 5;
    toGuest();
    expect(scene.skipToCoinCheck).toHaveBeenCalledTimes(1);
    expect(scene.enterOrLeftClick).not.toHaveBeenCalled();

    toBlack();
    toGuest();
    expect(scene.dialogueIndex).toBe(5);
    expect(scene.enterOrLeftClick).toHaveBeenCalledTimes(1);
  });
});

function bossScene(game, lines = 4) {
  const scene = makeScene(lines);
  scene.skipPreFightAndStartBattle = jest.fn(() => { scene.finished = true; });
  scene.enterOrLeftClick = jest.fn(() => {
    scene.typedOutOnEnter.push(scene.textIndex === scene.dialogue[scene.dialogueIndex].dialogue.length);
    if (scene.dialogueIndex < scene.dialogue.length - 1) {
      scene.dialogueIndex++;
      scene.textIndex = 0;
    } else if (game.boss.preFight || game.boss.postFight) {
      scene.endedWith = { preFight: game.boss.preFight, postFight: game.boss.postFight };
      scene.finished = true;
    }
  });
  return scene;
}

function bossTalk(game, scene, { after = false } = {}) {
  game.cutsceneActive = true;
  game.isEndCutscene = false;
  game.isPlayerInGame = true;
  game.currentCutscene = scene;
  game.boss.talkToBoss = true;
  game.boss.preFight = !after;
  game.boss.postFight = after;
  return scene;
}

function bossPair() {
  const p = pair();
  p.hostGame.boss = { id: 'elyvorg', talkToBoss: true };
  p.guestGame.boss = { id: 'elyvorg', talkToBoss: true };
  p.guestGame.launchBossTalk = jest.fn((after) => {
    const scene = bossScene(p.guestGame);
    p.guestGame.cutsceneActive = true;
    p.guestGame.currentCutscene = scene;
    scene.launchedAfter = after;
    return scene;
  });
  return p;
}

describe('the talks with a boss (the host moves them on)', () => {
  it('the host tells of each talk, and which it is: before the fight or after it', () => {
    const { hostGame, host } = bossPair();
    const before = bossTalk(hostGame, bossScene(hostGame));
    before.dialogueIndex = 1;
    expect(host.state().cs).toEqual(['boss', 1, 1, 0, 0, 0]);
    before.finished = true;
    hostGame.cutsceneActive = false;
    expect(host.state().cs).toEqual(['boss', 1, 1, 0, 1, 0]);

    bossTalk(hostGame, bossScene(hostGame), { after: true });
    expect(host.state().cs).toEqual(['boss', 2, 0, 0, 0, 1]);
  });

  it("is not told while the host's boss has not stopped to talk (a story then)", () => {
    const { hostGame, host } = bossPair();
    bossTalk(hostGame, bossScene(hostGame));
    hostGame.boss.talkToBoss = false;
    expect(host.state().cs).toBeUndefined();
  });

  it('the guest begins the same talk once its world shows the boss waiting to talk, once', () => {
    const { hostGame, guestGame, guest, toGuest } = bossPair();
    bossTalk(hostGame, bossScene(hostGame), { after: true });
    guestGame.boss.talkToBoss = false;
    toGuest();
    expect(guestGame.launchBossTalk).not.toHaveBeenCalled();

    guestGame.boss.talkToBoss = true;
    toGuest();
    toGuest();
    expect(guestGame.launchBossTalk).toHaveBeenCalledTimes(1);
    expect(guestGame.currentCutscene.launchedAfter).toBe(true);
    expect(guest.scenes).toBe(1);
  });

  it('nor before the boss has come with the world, nor over a cutscene of its own', () => {
    const { hostGame, guestGame, toGuest } = bossPair();
    bossTalk(hostGame, bossScene(hostGame));
    guestGame.boss = { talkToBoss: false };
    toGuest();
    guestGame.boss = { id: 'elyvorg', talkToBoss: true };
    guestGame.cutsceneActive = true;
    toGuest();
    expect(guestGame.launchBossTalk).not.toHaveBeenCalled();

    guestGame.cutsceneActive = false;
    toGuest();
    expect(guestGame.launchBossTalk).toHaveBeenCalledWith(false);
  });

  it('tries again while its game finds no talk for this boss here', () => {
    const { hostGame, guestGame, guest, toGuest } = bossPair();
    bossTalk(hostGame, bossScene(hostGame));
    const launch = guestGame.launchBossTalk;
    guestGame.launchBossTalk = jest.fn(() => null);
    toGuest();
    expect(guest.scenes).toBe(0);
    guestGame.launchBossTalk = launch;
    toGuest();
    expect(guest.scenes).toBe(1);
  });

  it("follows the host's lines, Enter by Enter, and jumps where the host's Tab skipped", () => {
    const { hostGame, guestGame, toGuest } = bossPair();
    const hostScene = bossTalk(hostGame, bossScene(hostGame, 8), { after: true });
    toGuest();
    const scene = bossTalk(guestGame, guestGame.currentCutscene, { after: true });

    hostScene.dialogueIndex = 1;
    toGuest();
    expect(scene.enterOrLeftClick).toHaveBeenCalledTimes(1);
    expect(scene.typedOutOnEnter).toEqual([true]);

    hostScene.dialogueIndex = 3;
    toGuest();
    expect(scene.jumpToDialogue).toHaveBeenCalledWith(3);
    expect(scene.enterOrLeftClick).toHaveBeenCalledTimes(1);
  });

  it("before the fight: the host's last Enter starts it here too, with that Enter", () => {
    const { hostGame, guestGame, toGuest } = bossPair();
    const hostScene = bossTalk(hostGame, bossScene(hostGame));
    toGuest();
    const scene = guestGame.currentCutscene;
    hostScene.dialogueIndex = 3;
    hostScene.finished = true;
    toGuest();
    expect(scene.finished).toBe(true);
    expect(scene.endedWith).toEqual({ preFight: true, postFight: false });
    expect(scene.skipPreFightAndStartBattle).not.toHaveBeenCalled();
  });

  it("before the fight: the host's Tab skips the talk and starts the fight here too", () => {
    const { hostGame, guestGame, toGuest } = bossPair();
    const hostScene = bossTalk(hostGame, bossScene(hostGame));
    toGuest();
    const scene = guestGame.currentCutscene;
    hostScene.dialogueIndex = 1;
    hostScene.finished = true;
    toGuest();
    expect(scene.skipPreFightAndStartBattle).toHaveBeenCalledTimes(1);
    expect(scene.skipPreFightAndStartBattle).toHaveBeenCalledWith(guestGame.boss);
    toGuest();
    expect(scene.skipPreFightAndStartBattle).toHaveBeenCalledTimes(1);
  });

  it("after the fight: the host's Tab to the last line fades there here too, and the talk waits for it", () => {
    const { hostGame, guestGame, guest, toGuest } = bossPair();
    const hostScene = bossTalk(hostGame, bossScene(hostGame), { after: true });
    toGuest();
    const scene = bossTalk(guestGame, guestGame.currentCutscene, { after: true });
    let landed = null;
    scene.skipPostFightToLastDialogue = jest.fn(() => { landed = () => scene.jumpToDialogue(3); });

    hostScene.dialogueIndex = 3;
    toGuest();
    toGuest();
    expect(scene.skipPostFightToLastDialogue).toHaveBeenCalledTimes(1);
    expect(scene.jumpToDialogue).not.toHaveBeenCalled();
    expect(scene.enterOrLeftClick).not.toHaveBeenCalled();

    hostScene.finished = true;
    toGuest();
    expect(scene.finished).toBe(false);

    landed();
    toGuest();
    expect(scene.finished).toBe(true);
    expect(scene.endedWith).toEqual({ preFight: false, postFight: true });
    expect(scene.enterOrLeftClick).toHaveBeenCalledTimes(1);
    expect(guest.scenes).toBe(1);
  });

  it('a jump of a line or two that is not to the last line is no Tab', () => {
    const { hostGame, guestGame, toGuest } = bossPair();
    const hostScene = bossTalk(hostGame, bossScene(hostGame, 6), { after: true });
    toGuest();
    const scene = bossTalk(guestGame, bossScene(guestGame, 6), { after: true });
    guestGame.currentCutscene = scene;
    scene.skipPostFightToLastDialogue = jest.fn();
    hostScene.dialogueIndex = 3;
    toGuest();
    expect(scene.skipPostFightToLastDialogue).not.toHaveBeenCalled();
    expect(scene.jumpToDialogue).toHaveBeenCalledWith(3);
  });

  it("after the fight: ends with the host's last Enter, even before this game's boss shows that turn", () => {
    const { hostGame, guestGame, toGuest } = bossPair();
    const hostScene = bossTalk(hostGame, bossScene(hostGame), { after: true });
    toGuest();
    const scene = guestGame.currentCutscene;
    guestGame.boss.preFight = true;
    guestGame.boss.postFight = false;
    hostScene.dialogueIndex = 3;
    hostScene.finished = true;
    toGuest();
    expect(scene.finished).toBe(true);
    expect(scene.endedWith).toEqual({ preFight: false, postFight: true });
    expect(scene.skipPreFightAndStartBattle).not.toHaveBeenCalled();
  });
});

describe("the map's times (the host's game takes them, both keep them)", () => {
  const timed = () => {
    const p = pair();
    p.hostGame.bossManager = { defeatMs: null };
    p.guestGame._fullClearRecorded = false;
    p.guestGame.updateBestFullClearRecord = jest.fn();
    const manager = { _bossDefeatRecorded: false };
    manager.onBossDefeated = jest.fn(() => { manager._bossDefeatRecorded = true; });
    p.guestGame.bossManager = manager;
    p.guestGame.boss = { id: 'elyvorg' };
    return p;
  };

  it('says nothing of them until the host has them', () => {
    const { host } = timed();
    expect(host.state()).not.toHaveProperty('ct');
    expect(host.state()).not.toHaveProperty('bt');
  });

  it("sends the host's clear and boss times, and the guest's game keeps those, once", () => {
    const { hostGame, guestGame, host, toGuest } = timed();
    hostGame._clearMs = 65432;
    hostGame.bossManager.defeatMs = 4321;
    expect(host.state()).toMatchObject({ ct: 65432, bt: 4321 });

    toGuest();
    toGuest();
    expect(guestGame._fullClearRecorded).toBe(true);
    expect(guestGame.updateBestFullClearRecord.mock.calls).toEqual([[65432]]);
    expect(guestGame.bossManager.onBossDefeated.mock.calls).toEqual([['elyvorg', 4321]]);
  });

  it('a time already taken by this run is not taken again', () => {
    const { guestGame, guest } = timed();
    guestGame._fullClearRecorded = true;
    guestGame.bossManager._bossDefeatRecorded = true;
    guest.follow({ n: 0, p: 0, o: 0, pr: 0, ct: 100, bt: 50 });
    expect(guestGame.updateBestFullClearRecord).not.toHaveBeenCalled();
    expect(guestGame.bossManager.onBossDefeated).not.toHaveBeenCalled();
  });

  it('takes nothing that is not a whole, non-negative number of ms', () => {
    const { guestGame, guest } = timed();
    guest.follow({ n: 0, p: 0, o: 0, pr: 0, ct: '100', bt: -5 });
    guest.follow({ n: 0, p: 0, o: 0, pr: 0, ct: 1.5, bt: null });
    expect(guestGame.updateBestFullClearRecord).not.toHaveBeenCalled();
    expect(guestGame.bossManager.onBossDefeated).not.toHaveBeenCalled();
  });
});
