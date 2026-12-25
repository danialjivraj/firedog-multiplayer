import { HostWorld, GuestWorld, ANSWERS_KEPT, RESEND_AGAIN_MS, MAX_EFFECTS_PER_MESSAGE, ASK_AGAIN_AFTER, CLOCK_JUMP_MS, SIZE_MARGIN, fitMessage, jsonLength } from '../../game/multiplayer/worldSync.js';
import { WORLD_MAX_LENGTH, isReportMessage, isWorldMessage } from '../../game/multiplayer/net/protocol.js';
import { ClassRegistry } from '../../game/multiplayer/net/worldCodec.js';
import { TunnelVision } from '../../game/animations/tunnelVision.js';
import { BossManager } from '../../game/entities/enemies/bosses/bossManager.js';

class Mob {
  constructor(game, x, y = 100) {
    this.game = game;
    this.x = x;
    this.y = y;
    this.lives = 2;
    this.markedForDeletion = false;
    this.autoRemoveOnZeroLives = true;
    this.frameX = 0;
  }
  update() {
    Mob.updates++;
    if (this.lives <= 0) this.markedForDeletion = true;
  }
}
Mob.updates = 0;
class Item {
  constructor(game, x) {
    this.game = game;
    this.x = x;
    this.y = 300;
    this.markedForDeletion = false;
  }
}
class Blast {
  constructor(game, x, target = null) {
    this.game = game;
    this.x = x;
    this.target = target;
    this.frameX = 0;
  }
  update() {
    this.frameX++;
    for (const enemy of this.game.enemies) {
      enemy.markedForDeletion = true;
      this.game.coins += 1;
    }
  }
}
class Note {
  constructor(text) {
    this.text = text;
  }
}
class Chime {
  constructor(game) {
    this.game = game;
  }
  update() {
    this.game.audioHandler.collisionSFX.playSound('poofSound', false, true);
  }
}

class Puller {
  constructor(game, x) {
    this.game = game;
    this.x = x;
    this.y = 100;
    this.markedForDeletion = false;
  }
  update() {}
  influencePlayer(player, deltaTime) {
    if (this.x === 666) throw new Error('a broken pull');
    player.x += (this.x > player.x ? 1 : -1) * deltaTime / 16;
  }
}

class Fuse {
  constructor(game) {
    this.game = game;
    this.ticks = 0;
    this.lit = () => true;
  }
  update() {
    if (this.lit()) this.ticks++;
  }
  draw(context) {
    context.save();
    context.globalAlpha = 0.5;
    if (!this.lit) throw new Error('no fuse');
    context.restore();
  }
}
class Glitch extends Item {
  draw(context) {
    Glitch.draws++;
    context.save();
    context.translate(this.x, 0);
    if (!this.hostOnly) throw new Error('a broken draw');
    context.restore();
  }
}
Glitch.draws = 0;
function fakeCanvas() {
  return {
    state: { alpha: 1, x: 0 },
    stack: [],
    save() { this.stack.push({ ...this.state }); },
    restore() { if (this.stack.length) this.state = this.stack.pop(); },
    translate(x) { this.state.x += x; },
    get globalAlpha() { return this.state.alpha; },
    set globalAlpha(alpha) { this.state.alpha = alpha; },
  };
}

const registry = new ClassRegistry([['t', { Mob, Item, Blast, Note, Chime, TunnelVision, Puller, Fuse, Glitch }]]);

class FakeSounds {
  constructor(names) {
    this.soundsMapping = Object.fromEntries(names.map((name) => [name, name]));
    this.calls = [];
  }
  playSound(name) {
    this.calls.push(['play', name]);
  }
  stopSound(name) {
    this.calls.push(['stop', name]);
  }
}

function makeGame(name) {
  const game = {
    name,
    enemies: [],
    powerUps: [],
    powerDowns: [],
    collisions: [],
    floatingMessages: [],
    coins: 0,
    audioHandler: {
      enemySFX: new FakeSounds(['growl']),
      collisionSFX: new FakeSounds(['poofSound']),
      powerUpAndDownSFX: new FakeSounds(['coinSound']),
    },
  };
  game.player = { seat: name === 'host' ? 0 : 1, x: 0 };
  game.partner = { seat: name === 'host' ? 1 : 0, x: 0 };
  game.players = [game.player, game.partner];
  return game;
}

const wire = (message) => (message ? JSON.parse(JSON.stringify(message)) : message);

function link() {
  const hostGame = makeGame('host');
  const guestGame = makeGame('guest');
  const host = new HostWorld(hostGame, { registry });
  let playhead = null;
  const guest = new GuestWorld(guestGame, { registry, playhead: () => playhead });
  let t = 0;
  const api = {
    hostGame, guestGame, host, guest,
    send(at = t + 50) {
      t = at;
      const message = wire(host.message(t));
      guest.receive(message);
      return message;
    },
    show(at = t) {
      playhead = at;
      guest.update(16);
    },
    report() {
      const message = wire(guest.report());
      if (message) host.receive(message);
      return message;
    },
    hostFrame() {
      hostGame.enemies.forEach((e) => e.update());
      hostGame.enemies = hostGame.enemies.filter((e) => !e.markedForDeletion);
      hostGame.powerUps = hostGame.powerUps.filter((e) => !e.markedForDeletion);
      hostGame.powerDowns = hostGame.powerDowns.filter((e) => !e.markedForDeletion);
    },
  };
  return api;
}

describe('the guest shows the host\'s world', () => {
  it('as copies of the same classes, once playback reaches each message', () => {
    const { hostGame, guestGame, send, show } = link();
    hostGame.enemies.push(new Mob(hostGame, 500));
    hostGame.powerUps.push(new Item(hostGame, 700));
    send(1000);

    show(990);
    expect(guestGame.enemies).toEqual([]);
    show(1000);
    expect(guestGame.enemies).toHaveLength(1);
    expect(guestGame.enemies[0]).toBeInstanceOf(Mob);
    expect(guestGame.enemies[0]).not.toBe(hostGame.enemies[0]);
    expect(guestGame.enemies[0].x).toBe(500);
    expect(guestGame.enemies[0].game).toBe(guestGame);
    expect(guestGame.powerUps[0]).toBeInstanceOf(Item);
  });

  it('runs none of their logic', () => {
    const { hostGame, guestGame, send, show } = link();
    hostGame.enemies.push(new Mob(hostGame, 500));
    send(1000);
    Mob.updates = 0;
    show(1000);
    show(1010);
    expect(Mob.updates).toBe(0);
    expect(guestGame.enemies).toHaveLength(1);
  });

  it('slides positions between messages', () => {
    const { hostGame, guestGame, send, show } = link();
    const mob = new Mob(hostGame, 500, 100);
    hostGame.enemies.push(mob);
    send(1000);
    mob.x = 400;
    mob.y = 120;
    send(1050);

    show(1000);
    expect(guestGame.enemies[0].x).toBe(500);
    show(1025);
    expect(guestGame.enemies[0].x).toBeCloseTo(450);
    expect(guestGame.enemies[0].y).toBeCloseTo(110);
    show(1050);
    expect(guestGame.enemies[0].x).toBe(400);
  });

  it('slides towards a message holding everything too (the host resent it all)', () => {
    const { hostGame, guestGame, host, send, show } = link();
    const mob = new Mob(hostGame, 500, 100);
    hostGame.enemies.push(mob);
    send(1000);
    mob.x = 400;
    host.resync();
    expect(send(1050).k).toBe(1);

    show(1000);
    show(1025);
    expect(guestGame.enemies[0].x).toBeCloseTo(450);
    show(1050);
    expect(guestGame.enemies[0].x).toBe(400);
  });

  it('does not slide across a jump', () => {
    const { hostGame, guestGame, send, show } = link();
    const mob = new Mob(hostGame, 1500);
    hostGame.enemies.push(mob);
    send(1000);
    mob.x = 100;
    send(1050);
    show(1025);
    expect(guestGame.enemies[0].x).toBe(1500);
    show(1050);
    expect(guestGame.enemies[0].x).toBe(100);
  });

  it('one the next message takes away keeps going as it went until then, not standing still', () => {
    const { hostGame, guestGame, send, show } = link();
    const flying = new Mob(hostGame, 500, 100);
    const shot = new Mob(hostGame, 900, 100);
    const resting = new Mob(hostGame, 300, 100);
    hostGame.enemies.push(flying, shot, resting);
    send(1000);
    flying.x = 480; flying.y = 104;
    shot.x = 880;
    send(1050);
    hostGame.enemies = [shot, resting];
    shot.markedForDeletion = true;
    send(1100);

    show(1050);
    const [f, sh, r] = guestGame.enemies;
    show(1075);
    expect(f.x).toBeCloseTo(470);
    expect(f.y).toBeCloseTo(106);
    expect(sh.x).toBeCloseTo(870);
    expect(r.x).toBe(300);
    show(1100);
    expect(guestGame.enemies).toEqual([r]);
  });

  it('a copy taken away after a jump, or on its first message, stands still until it goes', () => {
    const { hostGame, guestGame, send, show } = link();
    const jumper = new Mob(hostGame, 1500);
    hostGame.enemies.push(jumper);
    send(1000);
    jumper.x = 100;
    send(1050);
    const fresh = new Mob(hostGame, 700);
    hostGame.enemies = [fresh];
    send(1100);
    hostGame.enemies = [];
    send(1150);

    show(1075);
    expect(guestGame.enemies[0].x).toBe(100);
    show(1125);
    expect(guestGame.enemies[0].x).toBe(700);
  });

  it('drops what the host drops, and keeps the host\'s order', () => {
    const { hostGame, guestGame, send, show } = link();
    const a = new Mob(hostGame, 1);
    const b = new Mob(hostGame, 2);
    const c = new Mob(hostGame, 3);
    hostGame.enemies.push(a, b, c);
    send(1000);
    hostGame.enemies = [c, a];
    send(1050);
    show(1050);
    expect(guestGame.enemies.map((e) => e.x)).toEqual([3, 1]);
  });

  it('shows the host\'s coins', () => {
    const { hostGame, guestGame, send, show } = link();
    hostGame.coins = 12;
    send(1000);
    show(1000);
    expect(guestGame.coins).toBe(12);
  });
});

describe('what the guest\'s Firedog does to the world', () => {
  it('a hit: the host\'s enemy loses the lives, and the guest\'s copy never flickers back', () => {
    const { hostGame, guestGame, send, show, report } = link();
    const mob = new Mob(hostGame, 500);
    hostGame.enemies.push(mob);
    send(1000);
    show(1000);

    guestGame.enemies[0].lives -= 1;
    show(1010);
    expect(guestGame.enemies[0].lives).toBe(1);

    send(1050);
    show(1050);
    expect(guestGame.enemies[0].lives).toBe(1);

    const sent = report();
    expect(sent.h).toEqual([[expect.any(Number), 1, 0]]);
    expect(mob.lives).toBe(1);

    send(1100);
    show(1100);
    expect(guestGame.enemies[0].lives).toBe(1);
    expect(report()).toBeNull();
  });

  it('through a message holding everything (the host resent it all), a hit the host has yet to hear of still shows, and is reported once', () => {
    const { hostGame, guestGame, host, send, show, report } = link();
    const mob = new Mob(hostGame, 500);
    hostGame.enemies.push(mob);
    send(1000);
    show(1000);

    guestGame.enemies[0].lives -= 1;
    show(1010);
    host.resync();
    const full = send(1050);
    expect(full.k).toBe(1);
    show(1050);
    show(1060);
    expect(guestGame.enemies[0].lives).toBe(1);

    expect(report().h).toEqual([[expect.any(Number), 1, 0]]);
    expect(mob.lives).toBe(1);
    send(1100);
    show(1100);
    expect(guestGame.enemies[0].lives).toBe(1);
    expect(report()).toBeNull();
    expect(mob.lives).toBe(1);
  });

  it('a kill: gone from the guest at once; the host\'s enemy dies', () => {
    const { hostGame, guestGame, send, show, report, hostFrame } = link();
    const mob = new Mob(hostGame, 500);
    hostGame.enemies.push(mob);
    send(1000);
    show(1000);

    guestGame.enemies[0].lives -= 3;
    show(1010);
    expect(guestGame.enemies).toEqual([]);

    send(1050);
    show(1050);
    expect(guestGame.enemies).toEqual([]);

    report();
    hostFrame();
    expect(hostGame.enemies).toEqual([]);
    send(1100);
    show(1100);
    expect(guestGame.enemies).toEqual([]);
  });

  it('an enemy removed outright (marked for deletion) is removed on the host', () => {
    const { hostGame, guestGame, send, show, report } = link();
    const mob = new Mob(hostGame, 500);
    mob.autoRemoveOnZeroLives = false;
    hostGame.enemies.push(mob);
    send(1000);
    show(1000);
    guestGame.enemies[0].markedForDeletion = true;
    show(1010);
    expect(guestGame.enemies).toEqual([]);
    expect(report().h).toEqual([[expect.any(Number), 0, 1]]);
    expect(mob.markedForDeletion).toBe(true);
  });

  it('a hit from both Firedogs at once counts both', () => {
    const { hostGame, guestGame, send, show, report } = link();
    const mob = new Mob(hostGame, 500);
    mob.lives = 5;
    hostGame.enemies.push(mob);
    send(1000);
    show(1000);
    guestGame.enemies[0].lives -= 1;
    show(1010);
    mob.lives -= 2;
    report();
    expect(mob.lives).toBe(2);
    send(1050);
    show(1050);
    expect(guestGame.enemies[0].lives).toBe(2);
  });

  it('coins: one pool, nothing counted twice', () => {
    const { hostGame, guestGame, send, show, report } = link();
    hostGame.coins = 10;
    send(1000);
    show(1000);
    expect(guestGame.coins).toBe(10);

    guestGame.coins += 3;
    show(1010);
    expect(guestGame.coins).toBe(13);

    hostGame.coins += 1;
    send(1050);
    show(1050);
    expect(guestGame.coins).toBe(14);

    expect(report().c).toBe(3);
    expect(hostGame.coins).toBe(14);
    send(1100);
    show(1100);
    expect(guestGame.coins).toBe(14);
    expect(report()).toBeNull();
  });
});

describe('items', () => {
  function reached() {
    const l = link();
    const potion = new Item(l.hostGame, 400);
    l.hostGame.powerUps.push(potion);
    l.send(1000);
    l.show(1000);
    const copy = l.guestGame.powerUps[0];
    const apply = jest.fn();
    copy.markedForDeletion = true;
    l.guest.claim(copy, apply);
    return { ...l, potion, copy, apply };
  }

  it('reached by the guest: gone at once, working once the host gives it', () => {
    const { guestGame, show, report, send, potion, apply } = reached();
    show(1010);
    expect(guestGame.powerUps).toEqual([]);
    expect(apply).not.toHaveBeenCalled();

    const sent = report();
    expect(sent.k).toHaveLength(1);
    expect(sent.h).toBeUndefined();
    expect(potion.markedForDeletion).toBe(true);

    send(1050);
    expect(apply).toHaveBeenCalledTimes(1);
    show(1050);
    expect(guestGame.powerUps).toEqual([]);
  });

  it('taken by the host\'s Firedog first: the guest gets nothing', () => {
    const { report, send, potion, apply, hostFrame } = reached();
    potion.markedForDeletion = true;
    hostFrame();
    report();
    send(1050);
    expect(apply).not.toHaveBeenCalled();
  });

  it('is asked for once, however many frames the Firedog stays on it', () => {
    const { guest, copy, report } = reached();
    guest.claim(copy, jest.fn());
    expect(report().k).toHaveLength(1);
  });
});

describe('the blue potion, which works on both Firedogs', () => {
  const drinkers = (l) => {
    l.hostGame.player.takeBluePotion = jest.fn();
    l.guestGame.player.takeBluePotion = jest.fn();
    return l;
  };

  it("the host's Firedog took one: the guest's gets it when the guest shows that moment, once", () => {
    const { host, guestGame, send, show } = drinkers(link());
    send(1000);
    show(1000);
    host.shareBluePotion();
    const message = send(1050);
    expect(message.bp).toBe(1);
    expect(guestGame.player.takeBluePotion).not.toHaveBeenCalled();
    show(1050);
    expect(guestGame.player.takeBluePotion).toHaveBeenCalledTimes(1);
    expect(send(1100).bp).toBeUndefined();
    show(1100);
    expect(guestGame.player.takeBluePotion).toHaveBeenCalledTimes(1);
  });

  it("the guest's Firedog took one: its report says so (even with nothing else to say), and the host's Firedog gets it", () => {
    const { guest, hostGame, send, show, report } = drinkers(link());
    send(1000);
    show(1000);
    expect(report()).toBeNull();
    guest.shareBluePotion();
    const sent = report();
    expect(sent.bp).toBe(1);
    expect(hostGame.player.takeBluePotion).toHaveBeenCalledTimes(1);
    expect(report()).toBeNull();
  });

  it('a message the guest cannot show (it lost track) still gives it', () => {
    const { host, guestGame, guest, send, show } = drinkers(link());
    send(1000);
    show(1000);
    host.message(1050);
    host.shareBluePotion();
    send(1100);
    expect(guest.queue).toHaveLength(0);
    expect(guestGame.player.takeBluePotion).toHaveBeenCalledTimes(1);
  });

  it('not once the game is over', () => {
    const { host, guest, hostGame, guestGame, send, show, report } = drinkers(link());
    send(1000);
    show(1000);
    hostGame.gameOver = true;
    guestGame.gameOver = true;
    host.shareBluePotion();
    send(1050);
    show(1050);
    guest.shareBluePotion();
    report();
    expect(guestGame.player.takeBluePotion).not.toHaveBeenCalled();
    expect(hostGame.player.takeBluePotion).not.toHaveBeenCalled();
  });
});

describe('effects', () => {
  it('the host\'s new effects play on the guest; the guest\'s on the host; neither comes back', () => {
    const { hostGame, guestGame, send, show, report } = link();
    send(1000);
    show(1000);

    hostGame.collisions.push(new Blast(hostGame, 300));
    hostGame.floatingMessages.push(new Note('+1'));
    send(1050);
    expect(guestGame.collisions).toEqual([]);
    show(1050);
    expect(guestGame.collisions).toHaveLength(1);
    expect(guestGame.collisions[0]).toBeInstanceOf(Blast);
    expect(guestGame.floatingMessages[0].text).toBe('+1');

    guestGame.floatingMessages.push(new Note('+3'));
    const sent = report();
    expect(sent.fx).toBeDefined();
    expect(hostGame.floatingMessages.map((n) => n.text)).toEqual(['+1', '+3']);

    expect(report()).toBeNull();
    const next = send(1100);
    expect(next.fx).toBeUndefined();
  });

  it('a copied effect plays but touches nothing: no enemies, no coins', () => {
    const { hostGame, guestGame, send, show } = link();
    hostGame.enemies.push(new Mob(hostGame, 500));
    hostGame.collisions.push(new Blast(hostGame, 300));
    send(1000);
    show(1000);
    const copy = guestGame.collisions[0];
    const coins = guestGame.coins;
    copy.update();
    expect(copy.frameX).toBe(1);
    expect(guestGame.enemies[0].markedForDeletion).toBe(false);
    expect(guestGame.coins).toBe(coins);
  });

  it('an effect that follows an enemy follows the same enemy on the other machine', () => {
    const { hostGame, guestGame, send, show, report } = link();
    const mob = new Mob(hostGame, 500);
    hostGame.enemies.push(mob);
    send(1000);
    show(1000);

    const copyOfMob = guestGame.enemies[0];
    guestGame.collisions.push(new Blast(guestGame, 1, copyOfMob));
    report();
    expect(hostGame.collisions[0].target).toBe(mob);

    hostGame.collisions.push(new Blast(hostGame, 2, mob));
    send(1050);
    show(1050);
    expect(guestGame.collisions.find((c) => c.x === 2).target).toBe(copyOfMob);
  });

  it('screen effects stay on their own screen, and nothing from before is sent', () => {
    const l = link();
    l.hostGame.collisions.push(new Blast(l.hostGame, 1));
    const fresh = new HostWorld(l.hostGame, { registry });
    l.hostGame.collisions.push(Object.create(TunnelVision.prototype));
    expect(fresh.message(1).fx).toBeUndefined();
  });

  it(`sends at most ${MAX_EFFECTS_PER_MESSAGE} at once`, () => {
    const { hostGame, host } = link();
    for (let i = 0; i < MAX_EFFECTS_PER_MESSAGE + 5; i++) hostGame.floatingMessages.push(new Note(String(i)));
    const message = host.message(1);
    expect(message.fx.l.f).toHaveLength(MAX_EFFECTS_PER_MESSAGE);
  });

  describe("a copy whose own code fails on this machine (a field it needs did not come)", () => {
    let errors;
    beforeEach(() => { errors = jest.spyOn(console, 'error').mockImplementation(() => {}); });
    afterEach(() => errors.mockRestore());

    it("an effect's copy is put aside, not the game: told once for its class, and the rest play on", () => {
      const { hostGame, guestGame, host, send, show } = link();
      hostGame.collisions.push(new Fuse(hostGame), new Blast(hostGame, 1), new Fuse(hostGame));
      send(1000);
      show(1000);
      expect(guestGame.collisions).toHaveLength(3);
      expect(host.functionFields).toEqual(new Set(['t.Fuse.lit']));

      expect(() => guestGame.collisions.forEach((c) => c.update(16))).not.toThrow();
      const [fuse, blast, fuse2] = guestGame.collisions;
      expect(fuse.markedForDeletion).toBe(true);
      expect(fuse2.markedForDeletion).toBe(true);
      expect(blast.frameX).toBe(1);
      expect(errors).toHaveBeenCalledTimes(1);
      expect(String(errors.mock.calls[0][0])).toMatch(/Fuse\.update/);
      expect(guestGame.collisions.map((c) => c.draw?.(fakeCanvas()))).toEqual([undefined, undefined, undefined]);
      expect(errors).toHaveBeenCalledTimes(1);
    });

    it("its draw leaves the canvas as it found it, though it failed half way (one save open)", () => {
      const { hostGame, guestGame, send, show } = link();
      hostGame.collisions.push(new Fuse(hostGame));
      send(1000);
      show(1000);
      const canvas = fakeCanvas();
      expect(() => guestGame.collisions[0].draw(canvas)).not.toThrow();
      expect(canvas.state).toEqual({ alpha: 1, x: 0 });
    });

    it("the host's own effects are as they were: their code runs unguarded", () => {
      const { hostGame, send } = link();
      const fuse = new Fuse(hostGame);
      hostGame.collisions.push(fuse);
      send(1000);
      fuse.update();
      expect(fuse.ticks).toBe(1);
      expect(Object.getOwnPropertyDescriptor(fuse, 'update')).toBeUndefined();
      expect(Object.getOwnPropertyDescriptor(fuse, 'draw')).toBeUndefined();
    });

    it("a world copy that fails to draw stays (for hits), is no longer drawn, and is not told gone to the host", () => {
      const { hostGame, guestGame, send, show, report } = link();
      const glitch = new Glitch(hostGame, 400);
      hostGame.enemies.push(glitch);
      send(1000);
      show(1000);
      const [copy] = guestGame.enemies;
      const canvas = fakeCanvas();
      Glitch.draws = 0;
      expect(() => copy.draw(canvas)).not.toThrow();
      expect(canvas.state).toEqual({ alpha: 1, x: 0 });
      expect(errors).toHaveBeenCalledTimes(1);
      copy.draw(canvas);
      expect(Glitch.draws).toBe(1);
      expect(errors).toHaveBeenCalledTimes(1);

      send(1050);
      show(1050);
      expect(guestGame.enemies).toEqual([copy]);
      expect(copy.markedForDeletion).toBe(false);
      const sent = report();
      expect(sent?.h ?? []).toEqual([]);
      expect(hostGame.enemies).toEqual([glitch]);
      expect(glitch.markedForDeletion).toBe(false);
    });

    it("a copy that draws fine leaves the canvas exactly as it was, the game's own saved states too", () => {
      const { hostGame, guestGame, send, show } = link();
      const fine = new Glitch(hostGame, 400);
      fine.hostOnly = true;
      hostGame.enemies.push(fine);
      send(1000);
      show(1000);
      const canvas = fakeCanvas();
      canvas.globalAlpha = 0.8;
      canvas.save();
      canvas.translate(5);
      guestGame.enemies[0].draw(canvas);
      expect(canvas.state).toEqual({ alpha: 0.8, x: 5 });
      expect(canvas.stack).toEqual([{ alpha: 0.8, x: 0 }]);
      expect(errors).not.toHaveBeenCalled();
    });

    it("a refill (a message holding everything) keeps the guard on the copies it keeps", () => {
      const { hostGame, guestGame, host, send, show } = link();
      hostGame.enemies.push(new Glitch(hostGame, 400));
      send(1000);
      show(1000);
      const [copy] = guestGame.enemies;
      host.resync();
      send(1050);
      show(1050);
      expect(guestGame.enemies).toEqual([copy]);
      expect(() => copy.draw(fakeCanvas())).not.toThrow();
    });
  });

  describe('and the size of a message (the server passes on none that is too big)', () => {
    const big = (letter) => new Note(letter.repeat(50 * 1024));
    const textsOf = (game) => game.floatingMessages.map((note) => note.text[0] + note.text.length);

    it("the host's: as many effects as fit, in the order they came; the world all goes", () => {
      const { hostGame, guestGame, host, send, show } = link();
      hostGame.enemies.push(new Mob(hostGame, 500));
      hostGame.floatingMessages.push(big('a'), big('b'), new Note('+1'));
      const message = send(1000);
      expect(isWorldMessage(message)).toBe(true);
      expect(jsonLength(message)).toBeLessThanOrEqual(WORLD_MAX_LENGTH - SIZE_MARGIN);
      show(1000);
      expect(guestGame.enemies).toHaveLength(1);
      expect(textsOf(guestGame)).toEqual([`a${50 * 1024}`, '+2']);
      expect(host.message(1050).fx).toBeUndefined();
    });

    it("an effect too big for any message stays on its own screen; the rest goes", () => {
      const { hostGame, host } = link();
      hostGame.enemies.push(new Mob(hostGame, 500));
      hostGame.floatingMessages.push(new Note('x'.repeat(WORLD_MAX_LENGTH)));
      const message = host.message(1);
      expect(message.fx).toBeUndefined();
      expect(message.n).toBeDefined();
      expect(isWorldMessage(message)).toBe(true);
    });

    it("the guest's report: likewise, and its hits all go", () => {
      const { guestGame, hostGame, send, show, report } = link();
      hostGame.enemies.push(new Mob(hostGame, 500));
      send(1000);
      show(1000);
      guestGame.enemies[0].lives -= 1;
      guestGame.floatingMessages.push(big('a'), big('b'));
      show(1000);
      const sent = report();
      expect(isReportMessage(sent)).toBe(true);
      expect(sent.h).toEqual([[expect.any(Number), 1, 0]]);
      expect(textsOf(hostGame)).toEqual([`a${50 * 1024}`]);
    });

    it('fitMessage takes out the effects, then the sounds, and says whether it fits then', () => {
      const fits = (message) => jsonLength(message) <= 100;
      const message = { t: 1, n: [1], fx: 'x'.repeat(200), s: [['play', 'growl']] };
      expect(fitMessage(message, fits)).toBe(true);
      expect(message).toEqual({ t: 1, n: [1], s: [['play', 'growl']] });

      const sounds = { t: 1, s: 'y'.repeat(200) };
      expect(fitMessage(sounds, fits)).toBe(true);
      expect(sounds).toEqual({ t: 1 });

      const world = { t: 1, n: 'z'.repeat(200), fx: 1 };
      expect(fitMessage(world, fits)).toBe(false);
      expect(world).toEqual({ t: 1, n: 'z'.repeat(200) });

      const small = { t: 1, fx: 1, s: 2 };
      expect(fitMessage(small, fits)).toBe(true);
      expect(small).toEqual({ t: 1, fx: 1, s: 2 });
    });
  });
});

describe('when a message goes missing', () => {
  it('the guest asks for everything, and carries on from there', () => {
    const { hostGame, guestGame, host, guest, send, show, report } = link();
    const mob = new Mob(hostGame, 500);
    hostGame.enemies.push(mob);
    send(1000);
    show(1000);

    host.message(1050);
    mob.x = 300;
    send(1100);
    show(1100);
    const ask = report();
    expect(ask.rs).toBe(1);

    hostGame.enemies.push(new Mob(hostGame, 900));
    const full = send(1150);
    expect(full.k).toBe(1);
    show(1150);
    expect(guestGame.enemies.map((e) => e.x)).toEqual([300, 900]);
    expect(guest.waitingForAll).toBe(false);
  });

  it('the guest asks once, and again only if everything has not come after ASK_AGAIN_AFTER messages', () => {
    const { hostGame, host, guest, send } = link();
    hostGame.enemies.push(new Mob(hostGame, 500));
    send(1000);
    host.message(1050);
    send(1100);
    expect(wire(guest.report()).rs).toBe(1);
    for (let i = 1; i < ASK_AGAIN_AFTER; i++) {
      send();
      expect(guest.report()).toBeNull();
    }
    expect(guest.queue).toHaveLength(1);
    send();
    expect(wire(guest.report()).rs).toBe(1);
  });

  it('the guest does not ask once a message holding everything has come', () => {
    const { hostGame, host, guest, send, show } = link();
    hostGame.enemies.push(new Mob(hostGame, 500));
    send(1000);
    host.message(1050);
    send(1100);
    host.resync();
    expect(send(1150).k).toBe(1);
    expect(guest.report()).toBeNull();
    show(1150);
    expect(guest.waitingForAll).toBe(false);
    expect(guest.decoder.objects.size).toBe(1);
  });

  it('the first message must hold everything', () => {
    const { hostGame, host, guest } = link();
    hostGame.enemies.push(new Mob(hostGame, 500));
    host.message(1000);
    guest.receive(wire(host.message(1050)));
    expect(guest.queue).toEqual([]);
    expect(wire(guest.report()).rs).toBe(1);
  });
});

describe('the host', () => {
  it('ignores reports it cannot make sense of', () => {
    const { hostGame, host } = link();
    hostGame.enemies.push(new Mob(hostGame, 500));
    host.message(1);
    expect(() => {
      host.receive(null);
      host.receive({ q: 'x', h: 'no', k: 5, c: 'lots' });
      host.receive({ q: 1, h: [null, [999, 1, 1], ['a']], k: [999] });
    }).not.toThrow();
    expect(hostGame.enemies[0].lives).toBe(2);
    expect(hostGame.coins).toBe(0);
    expect(host.message(2).g).toEqual([[999, 0]]);
  });

  it('gives nobody an enemy: a claim is only for items', () => {
    const { hostGame, host } = link();
    const mob = new Mob(hostGame, 500);
    hostGame.enemies.push(mob);
    const first = host.message(1);
    const [id] = first.l.e;
    host.receive({ q: 1, k: [id] });
    expect(mob.markedForDeletion).toBe(false);
    expect(host.message(2).g).toEqual([[id, 0]]);
  });
});

describe("what the host's enemies do to the guest's Firedog", () => {
  it("pulls and pushes it as shown, every frame: its own Firedog, not the host's", () => {
    const { hostGame, guestGame, send, show } = link();
    hostGame.enemies.push(new Puller(hostGame, 500));
    send(1000);
    show(990);
    expect(guestGame.player.x).toBe(0);

    show(1000);
    show(1016);
    expect(guestGame.player.x).toBe(2);
    expect(guestGame.partner.x).toBe(0);
  });

  it('not once this Firedog has killed it', () => {
    const { hostGame, guestGame, send, show } = link();
    hostGame.enemies.push(new Puller(hostGame, 500));
    send(1000);
    show(1000);
    guestGame.enemies[0].markedForDeletion = true;
    show(1016);
    expect(guestGame.player.x).toBe(1);
  });

  it('one that breaks does not stop the others', () => {
    const { hostGame, guestGame, send, show } = link();
    hostGame.enemies.push(new Puller(hostGame, 666), new Puller(hostGame, 500));
    hostGame.powerDowns.push(new Puller(hostGame, 400));
    send(1000);
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      show(1000);
    } finally {
      error.mockRestore();
    }
    expect(guestGame.player.x).toBe(2);
  });
});

describe("the guest's Firedog and the boss", () => {
  class Boss {
    constructor(game) {
      this.game = game;
      this.x = 1200;
      this.y = 100;
      this.lives = 90;
      this.maxLives = 100;
      this.overhealPercent = 0.2;
      this.autoRemoveOnZeroLives = false;
      this.markedForDeletion = false;
    }
  }
  registry.add('b', { Boss });

  it("lives gained (at N'Tharax's healing barrier) heal the boss on the host, no further than he can heal", () => {
    const { hostGame, guestGame, send, show, report } = link();
    const boss = new Boss(hostGame);
    hostGame.enemies.push(boss);
    send(1000);
    show(1000);

    guestGame.enemies[0].lives += 6;
    show(1016);
    report();
    expect(boss.lives).toBe(96);

    guestGame.enemies[0].lives += 50;
    show(1032);
    report();
    expect(boss.lives).toBe(120);
  });

  it('a heal never takes lives away, even from a boss over his most', () => {
    const { hostGame, guestGame, send, show, report } = link();
    const boss = new Boss(hostGame);
    boss.lives = 130;
    boss.overhealPercent = undefined;
    hostGame.enemies.push(boss);
    send(1000);
    show(1000);
    guestGame.enemies[0].lives += 2;
    show(1016);
    report();
    expect(boss.lives).toBe(130);
  });

  it("the guest's Firedog hitting Elyvorg's electric wheel: the host's game reads it off its puppet, once", () => {
    const { hostGame, guestGame, show, report } = link();
    show(1000);
    guestGame.player.resetElectricWheelCounters = true;
    show(1016);
    expect(guestGame.player.resetElectricWheelCounters).toBe(false);
    expect(report().w).toBe(1);
    expect(hostGame.partner.resetElectricWheelCounters).toBe(true);
    expect(hostGame.player.resetElectricWheelCounters).toBeUndefined();

    hostGame.partner.resetElectricWheelCounters = false;
    show(1032);
    expect(report()).toBeNull();
    expect(hostGame.partner.resetElectricWheelCounters).toBe(false);
  });
});

describe('the boss', () => {
  it("comes with the world: the guest's game.boss is the host's, its boss the copy of the host's", () => {
    const { hostGame, guestGame, host, guest, send, show } = link();
    hostGame.bossManager = new BossManager(hostGame);
    guestGame.bossManager = new BossManager(guestGame);
    expect(send(1000).b).toBeUndefined();

    const boss = new Mob(hostGame, 1500);
    hostGame.enemies.push(boss);
    Object.assign(hostGame.bossManager.state, { id: 'glacikal', current: boss, spawned: true, isVisible: true, talkToBoss: true });
    const message = send(1050);
    expect([message.b[0], message.b[2]]).toEqual(['glacikal', host.encoder.sentIdOf(boss)]);
    expect(guestGame.bossManager.state.id).toBeNull();

    show(1050);
    const state = guestGame.bossManager.state;
    expect([state.id, state.spawned, state.isVisible, state.talkToBoss, state.inFight]).toEqual(['glacikal', true, true, true, false]);
    expect(state.current === guestGame.enemies[0]).toBe(true);
    expect(state.current instanceof Mob && state.current !== boss).toBe(true);

    guest.stop();
    expect(guestGame.bossManager.state.id).toBeNull();
  });
});

describe('when playing together is over (the map left, the run started over, the host gone)', () => {
  it('the host\'s world goes from the guest\'s game', () => {
    const { hostGame, guestGame, guest, send, show } = link();
    hostGame.enemies.push(new Mob(hostGame, 500));
    hostGame.powerDowns.push(new Item(hostGame, 5));
    send(1000);
    show(1000);
    guest.stop();
    expect([guestGame.enemies, guestGame.powerDowns]).toEqual([[], []]);
  });

  it("the coins are left as they are, a message not shown yet too (the reset's to set)", () => {
    const { hostGame, guestGame, guest, send, show } = link();
    hostGame.coins = 10;
    send(1000);
    show(1000);
    hostGame.coins = 4;
    send(1050);
    guestGame.coins = 0;
    guest.stop();
    expect(guestGame.coins).toBe(0);
  });
});

describe('sounds', () => {
  it("the guest hears the host's world when it shows that moment", () => {
    const { hostGame, guestGame, guest, send, show } = link();
    hostGame.audioHandler.enemySFX.playSound('growl');
    const message = send(1000);
    expect(message.s).toEqual([[0, 0, 'growl']]);

    show(990);
    expect(guestGame.audioHandler.enemySFX.calls).toEqual([]);
    show(1000);
    expect(guestGame.audioHandler.enemySFX.calls).toEqual([['play', 'growl']]);
    expect(guest.report()).toBeNull();
  });

  it("the host hears the guest's hits and pickups, and does not send them back", () => {
    const { hostGame, guestGame, report, send } = link();
    send(1000);
    guestGame.audioHandler.collisionSFX.playSound('poofSound');
    guestGame.audioHandler.powerUpAndDownSFX.playSound('coinSound');
    const message = report();
    expect(message.s).toEqual([[1, 0, 'poofSound'], [2, 0, 'coinSound']]);
    expect(hostGame.audioHandler.collisionSFX.calls).toEqual([['play', 'poofSound']]);
    expect(hostGame.audioHandler.powerUpAndDownSFX.calls).toEqual([['play', 'coinSound']]);
    expect(send().s).toBeUndefined();
  });

  it("copies of the other machine's effects make no sound of their own", () => {
    const { hostGame, guestGame, guest, send, show } = link();
    hostGame.collisions.push(new Chime(hostGame));
    send(1000);
    show(1000);
    expect(guestGame.collisions).toHaveLength(1);
    guestGame.collisions.forEach((effect) => effect.update());
    expect(guestGame.audioHandler.collisionSFX.calls).toEqual([]);
    expect(guest.report()).toBeNull();
  });

  it('the run over here (stopSharingSounds): the sound handlers are their own at once, the world shown as it was', () => {
    const { hostGame, guestGame, host, guest, send, show } = link();
    hostGame.enemies.push(new Mob(hostGame, 500));
    send(1000);
    show(1000);
    host.stopSharingSounds();
    guest.stopSharingSounds();
    for (const game of [hostGame, guestGame]) {
      expect(game.audioHandler.enemySFX.playSound).toBe(FakeSounds.prototype.playSound);
    }
    expect(guestGame.enemies).toHaveLength(1);
    hostGame.audioHandler.enemySFX.playSound('growl');
    expect(host.message(2000).s).toBeUndefined();
    guest.stop();
    expect(guestGame.enemies).toEqual([]);
  });

  it('when playing together ends, the sound handlers are their own again', () => {
    const { hostGame, guestGame, host, guest } = link();
    for (const game of [hostGame, guestGame]) {
      expect(Object.prototype.hasOwnProperty.call(game.audioHandler.enemySFX, 'playSound')).toBe(true);
    }
    host.stop();
    guest.stop();
    for (const game of [hostGame, guestGame]) {
      expect(game.audioHandler.enemySFX.playSound).toBe(FakeSounds.prototype.playSound);
    }
    hostGame.audioHandler.enemySFX.playSound('growl');
    expect(host.message(2000).s).toBeUndefined();
  });
});

describe('progress', () => {
  it("the host sends its world's speed, distance and clock with each message", () => {
    const { hostGame, send } = link();
    hostGame.speed = 6;
    hostGame.background = { totalDistanceTraveled: 12.5 };
    hostGame.time = 1234.6;
    expect(send(1000).p).toEqual([6, 12.5, 1235]);
  });

  it('the guest shows them from the moment being shown, distance and clock sliding between messages', () => {
    const { hostGame, guestGame, guest, send, show } = link();
    hostGame.background = { totalDistanceTraveled: 0 };
    guestGame.background = { totalDistanceTraveled: 0 };
    guestGame.time = 0;
    expect(guest.speed).toBeNull();

    Object.assign(hostGame, { speed: 6, time: 1000 });
    hostGame.background.totalDistanceTraveled = 10;
    send(1000);
    Object.assign(hostGame, { speed: 3, time: 1050 });
    hostGame.background.totalDistanceTraveled = 11;
    send(1050);

    show(990);
    expect(guest.speed).toBeNull();
    expect([guestGame.background.totalDistanceTraveled, guestGame.time]).toEqual([0, 0]);
    show(1000);
    expect([guest.speed, guestGame.background.totalDistanceTraveled, guestGame.time]).toEqual([6, 10, 1000]);
    show(1025);
    expect([guest.speed, guestGame.background.totalDistanceTraveled, guestGame.time]).toEqual([6, 10.5, 1025]);
    show(1050);
    expect([guest.speed, guestGame.background.totalDistanceTraveled, guestGame.time]).toEqual([3, 11, 1050]);
  });

  it('ignores progress that is not three numbers, and a game with no background', () => {
    const { guestGame, guest, show } = link();
    guestGame.time = 5;
    guest.receive({ t: 1000, q: 1, k: 1, p: [6, 'far', 1000] });
    show(1000);
    expect(guest.speed).toBeNull();
    expect(guestGame.time).toBe(5);
    guest.receive({ t: 1050, q: 2, p: [4, 2, 1050] });
    show(1050);
    expect(guest.speed).toBe(4);
    expect(guestGame.time).toBe(1050);
  });
});

describe('the clock: a tank taken on either machine', () => {
  function clockLink(time = 20000) {
    const api = link();
    for (const game of [api.hostGame, api.guestGame]) {
      game.background = { totalDistanceTraveled: 0 };
      game.time = 0;
      game.flashClock = jest.fn();
    }
    api.hostGame.time = time;
    api.send(1000);
    api.show(1000);
    return api;
  }

  it("the guest's tank shows on the guest's clock at once, and goes to the host in its report", () => {
    const { hostGame, guestGame, guest, show, report } = clockLink();
    expect(guestGame.time).toBe(20000);

    guest.shareClockShift(-10000);
    show(1000);
    expect(guestGame.time).toBe(10000);

    const sent = report();
    expect(sent.ck).toEqual([-10000]);
    expect(hostGame.time).toBe(10000);
    expect(hostGame.flashClock).toHaveBeenCalledTimes(1);
    expect(hostGame.flashClock).toHaveBeenCalledWith(-10000);
    expect(guestGame.flashClock).not.toHaveBeenCalled();
  });

  it('is counted once on the guest: before, while and after the host says it has it, the clock runs on smoothly', () => {
    const { hostGame, guestGame, guest, send, show, report } = clockLink();
    guest.shareClockShift(10000);
    report();
    expect(hostGame.time).toBe(30000);

    hostGame.time = 30050;
    expect(send(1050).a).toBe(1);
    const seen = [];
    for (const at of [1000, 1010, 1025, 1040, 1050]) {
      show(at);
      seen.push(guestGame.time);
    }
    expect(seen).toEqual([30000, 30010, 30025, 30040, 30050]);

    hostGame.time = 30100;
    send(1100);
    show(1075);
    expect(guestGame.time).toBe(30075);
  });

  it('stays on top while its report is on its way, through messages from before the host had it', () => {
    const { hostGame, guestGame, guest, host, send, show } = clockLink();
    guest.shareClockShift(-10000);
    const late = JSON.parse(JSON.stringify(guest.report()));

    hostGame.time = 20050;
    expect(send(1050).a).toBe(0);
    show(1025);
    expect(guestGame.time).toBe(10025);
    show(1050);
    expect(guestGame.time).toBe(10050);

    host.receive(late);
    expect(hostGame.time).toBe(10050);
    hostGame.time = 10100;
    send(1100);
    show(1075);
    expect(guestGame.time).toBe(10075);
    show(1100);
    expect(guestGame.time).toBe(10100);
  });

  it("the host's own tank: the guest's clock jumps (it does not slide) when it shows that moment, and its timer flashes then", () => {
    const { hostGame, guestGame, host, send, show } = clockLink();
    host.shareClockShift(10000);
    hostGame.time = 30050;
    expect(send(1050).ck).toEqual([10000]);

    show(1025);
    expect(guestGame.time).toBe(20000);
    expect(guestGame.flashClock).not.toHaveBeenCalled();
    show(1050);
    expect(guestGame.time).toBe(30050);
    expect(guestGame.flashClock).toHaveBeenCalledTimes(1);
    expect(guestGame.flashClock).toHaveBeenCalledWith(10000);

    hostGame.time = 30100;
    expect(send(1100).ck).toBeUndefined();
  });

  it('a clock that ran on as long as the messages were apart slides; one that did not (a pause) stays put', () => {
    const { hostGame, guestGame, send, show } = clockLink();
    hostGame.time = 20000 + 3000;
    send(4000);
    show(2500);
    expect(guestGame.time).toBe(21500);

    const paused = clockLink();
    paused.send(4000);
    paused.show(2500);
    expect(paused.guestGame.time).toBe(20000);
    expect(CLOCK_JUMP_MS).toBeLessThan(10000);
  });

  it('ignores shifts that are not numbers, or 0; takes at most a few from one message', () => {
    const { hostGame, guestGame, host, guest, show } = clockLink(100000);
    host.receive({ q: 1, ck: ['x', 0, null, 5000, {}] });
    expect(hostGame.time).toBe(105000);
    expect(hostGame.flashClock).toHaveBeenCalledTimes(1);

    host.receive({ q: 2, ck: 'many' });
    host.receive({ q: 3, ck: Array(50).fill(1) });
    expect(hostGame.time).toBe(105008);

    guest.receive({ t: 2000, q: 2, ck: ['x', 0] });
    show(2000);
    expect(guestGame.flashClock).not.toHaveBeenCalled();
  });

  it('once the game is over the clock stays, as in singleplayer (where no tank is taken then)', () => {
    const { hostGame, host, send } = clockLink();
    hostGame.gameOver = true;
    host.receive({ q: 1, ck: [10000] });
    expect(hostGame.time).toBe(20000);
    expect(hostGame.flashClock).not.toHaveBeenCalled();
    expect(send(1050).a).toBe(1);
  });

  it('goes once: a report that went is not sent again, and an empty one is not sent', () => {
    const { guest } = clockLink();
    guest.shareClockShift(-10000);
    expect(guest.report().ck).toEqual([-10000]);
    expect(guest.report()).toBeNull();
  });

  it('once playing together is over, the clock is the one this game showed last', () => {
    const { guestGame, guest, show } = clockLink();
    guest.shareClockShift(-10000);
    show(1000);
    guest.stop();
    expect(guestGame.time).toBe(10000);
  });
});

describe('after a silence: what was sent meanwhile never arrived', () => {
  function timed() {
    const l = link();
    for (const game of [l.hostGame, l.guestGame]) {
      game.background = { totalDistanceTraveled: 0 };
      game.time = 0;
      game.flashClock = jest.fn();
      game.player.takeBluePotion = jest.fn();
    }
    l.send(1000);
    l.show(1000);
    return l;
  }

  it('a report heard twice is applied once, and an older one late not at all (by its count)', () => {
    const { host, hostGame, guest } = timed();
    guest.shareClockShift(5000);
    const sent = wire(guest.report());
    host.receive(sent);
    host.receive(sent);
    expect(hostGame.time).toBe(5000);

    guest.shareClockShift(1000);
    host.receive(wire(guest.report()));
    expect(hostGame.time).toBe(6000);
    host.receive(sent);
    expect(hostGame.time).toBe(6000);
  });

  it("the guest's reports the host never had go again, oldest first, without their effects, sounds or asking: the host takes each once", () => {
    const { host, hostGame, guest, guestGame, send, report } = timed();
    guest.shareClockShift(1000);
    report();

    guest.shareClockShift(2000);
    guest.shareBluePotion();
    guestGame.floatingMessages.push(new Note('+3'));
    guestGame.audioHandler.collisionSFX.playSound('poofSound');
    const first = wire(guest.report());
    expect(first.fx).toBeDefined();
    expect(first.s).toBeDefined();
    host.message(1050);
    expect(send(1100).a).toBe(1);
    guest.shareClockShift(3000);
    expect(wire(guest.report()).rs).toBe(1);

    guest.resendFrom(guest.acked);
    const again = guest.nextResends(10).map(wire);
    expect(again).toEqual([{ q: 2, ck: [2000], bp: 1 }, { q: 3, ck: [3000] }]);
    again.forEach((message) => host.receive(message));
    expect(hostGame.time).toBe(6000);
    expect(hostGame.player.takeBluePotion).toHaveBeenCalledTimes(1);
    expect(hostGame.floatingMessages).toEqual([]);
    again.forEach((message) => host.receive(message));
    expect(hostGame.time).toBe(6000);
    expect(hostGame.player.takeBluePotion).toHaveBeenCalledTimes(1);

    expect(send(1150).a).toBe(3);
    guest.resendFrom(guest.acked);
    expect(guest.nextResends(10)).toEqual([]);
  });

  it('a report of effects and sounds alone goes again as its count alone (they would come too late; the count keeps the order)', () => {
    const { guest, guestGame } = timed();
    guestGame.audioHandler.collisionSFX.playSound('poofSound');
    expect(wire(guest.report()).s).toBeDefined();
    guest.shareClockShift(1000);
    guest.report();
    guest.resendFrom(0);
    expect(guest.nextResends(10)).toEqual([{ q: 1 }, { q: 2, ck: [1000] }]);
  });

  it('the host takes reports in order: one after a report that never came waits for it, the host saying so (rr) until it has come', () => {
    const { host, hostGame, guest } = timed();
    const reports = [1000, 2000, 3000].map((ms) => { guest.shareClockShift(ms); return wire(guest.report()); });
    host.receive(reports[0]);
    host.receive(reports[2]);
    expect(hostGame.time).toBe(1000);
    expect(host.message(1050)).toMatchObject({ a: 1, rr: 1 });
    expect(host.message(1100).rr).toBe(1);

    host.receive(reports[1]);
    expect(host.message(1150).rr).toBeUndefined();
    host.receive(reports[2]);
    expect(hostGame.time).toBe(6000);
    expect(host.message(1200)).toMatchObject({ a: 3 });
  });

  it("the host's word that a report went missing: every report since goes again, a few at a time, once (again only if it still says so a while after)", () => {
    const { host, hostGame, guest, send } = timed();
    const reports = [1000, 2000, 3000, 4000].map((ms) => { guest.shareClockShift(ms); return wire(guest.report()); });
    host.receive(reports[0]);
    host.receive(reports[3]);
    expect(guest.resending).toBe(false);
    expect(send(1050).rr).toBe(1);
    expect(guest.resending).toBe(true);
    expect(guest.nextResends(2)).toEqual([{ q: 2, ck: [2000] }, { q: 3, ck: [3000] }]);
    send(1100);
    expect(guest.nextResends(2)).toEqual([{ q: 4, ck: [4000] }]);
    expect(guest.resending).toBe(false);
    send(1150 + RESEND_AGAIN_MS - 100);
    expect(guest.resending).toBe(false);

    send(1150 + RESEND_AGAIN_MS);
    const again = guest.nextResends(10).map(wire);
    expect(again.map((message) => message.q)).toEqual([2, 3, 4]);
    again.forEach((message) => host.receive(message));
    expect(hostGame.time).toBe(10000);
    expect(send(1200 + RESEND_AGAIN_MS)).toMatchObject({ a: 4 });
    expect(send(1250 + RESEND_AGAIN_MS).rr).toBeUndefined();
  });

  it('reports still going again are not started over, however long the host says one is missing meanwhile', () => {
    const { host, guest, send } = timed();
    const reports = [1000, 2000, 3000, 4000].map((ms) => { guest.shareClockShift(ms); return wire(guest.report()); });
    host.receive(reports[0]);
    host.receive(reports[3]);
    send(1050);
    expect(guest.nextResends(1)).toEqual([{ q: 2, ck: [2000] }]);
    send(1100 + RESEND_AGAIN_MS * 2);
    expect(guest.nextResends(5).map((message) => message.q)).toEqual([3, 4]);
  });

  it("a message holding everything holds the host's answers about items: one the guest never had is had all the same, and used once", () => {
    const { hostGame, guestGame, host, guest, send, show, report } = timed();
    hostGame.powerUps.push(new Item(hostGame, 400));
    send(1050);
    show(1050);
    const apply = jest.fn();
    guestGame.powerUps[0].markedForDeletion = true;
    guest.claim(guestGame.powerUps[0], apply);
    report();

    const lost = host.message(1100);
    expect(lost.g).toEqual([[lost.g[0][0], 1]]);
    expect(send(1150).g).toBeUndefined();
    expect(apply).not.toHaveBeenCalled();

    host.resync();
    const full = send(1200);
    expect(full.k).toBe(1);
    expect(full.g).toEqual(lost.g);
    expect(apply).toHaveBeenCalledTimes(1);
    host.resync();
    send(1250);
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('an answer a message holding everything gave is not told again in the next', () => {
    const { host } = link();
    host.message(1);
    host.receive({ q: 1, k: [10001] });
    host.resync();
    expect(host.message(2).g).toEqual([[10001, 0]]);
    expect(host.message(3).g).toBeUndefined();
  });

  it(`the answers it holds are the latest ${ANSWERS_KEPT}`, () => {
    const { host } = link();
    const extra = 50;
    for (let q = 1; q <= ANSWERS_KEPT + extra; q++) host.receive({ q, k: [10000 + q] });
    host.receive({ q: ANSWERS_KEPT + extra + 1, k: [10000 + extra + 1] });
    host.resync();
    const answers = host.message(1).g;
    expect(answers).toHaveLength(ANSWERS_KEPT);
    expect(answers[0]).toEqual([10000 + extra + 2, 0]);
    expect(answers.at(-1)).toEqual([10000 + extra + 1, 0]);
  });

  it("the host's blue potion in a message the guest never had: drunk with the next message holding everything, once", () => {
    const { host, guestGame, send, show } = timed();
    host.shareBluePotion();
    expect(host.message(1050).bp).toBe(1);
    send(1100);
    show(1100);
    expect(guestGame.player.takeBluePotion).not.toHaveBeenCalled();

    host.resync();
    expect(send(1150).pn).toBe(1);
    expect(guestGame.player.takeBluePotion).toHaveBeenCalledTimes(1);
    show(1150);
    host.resync();
    send(1200);
    show(1200);
    expect(guestGame.player.takeBluePotion).toHaveBeenCalledTimes(1);
  });

  it("one the guest had is not drunk again, nor one told in the message holding everything itself", () => {
    const { host, guestGame, send, show } = timed();
    host.shareBluePotion();
    send(1050);
    show(1050);
    expect(guestGame.player.takeBluePotion).toHaveBeenCalledTimes(1);

    host.resync();
    expect(send(1100).pn).toBe(1);
    show(1100);
    expect(guestGame.player.takeBluePotion).toHaveBeenCalledTimes(1);

    host.shareBluePotion();
    host.resync();
    const full = send(1150);
    expect([full.bp, full.pn]).toEqual([1, 2]);
    expect(guestGame.player.takeBluePotion).toHaveBeenCalledTimes(1);
    show(1150);
    expect(guestGame.player.takeBluePotion).toHaveBeenCalledTimes(2);
  });
});
