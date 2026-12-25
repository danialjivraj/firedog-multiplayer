import { BlackHole } from '../../game/entities/powerUpAndDown.js';
import { Nebulure } from '../../game/entities/enemies/maps/bonusMap3Enemies.js';
import { GravitationalAura } from '../../game/entities/enemies/bosses/elyvorg/elyvorgAbilities.js';
import { WindAttack } from '../../game/entities/enemies/core/projectiles.js';
import { NTharax } from '../../game/entities/enemies/bosses/ntharax/ntharax.js';
import { normalizeDelta } from '../../game/config/constants.js';

const copyOf = (Class, fields) => Object.assign(Object.create(Class.prototype), fields);

const DT = 16;

function makeGame() {
  return {
    width: 1920,
    height: 689,
    gameOver: false,
    bossInFight: true,
    boss: { talkToBoss: false, current: null },
  };
}

const firedog = (x, y = 500) => ({ x, y, width: 100, height: 91.6, isSlowed: false });

describe("what the host's enemies and items do to the guest's own Firedog", () => {
  it("a black hole on screen pulls it in, more weakly while it is slowed", () => {
    const game = makeGame();
    const hole = copyOf(BlackHole, { game, x: 1000, y: 500, width: 98.5, height: 100 });
    const player = firedog(400);
    hole.influencePlayer(player, DT);
    expect(player.x).toBeCloseTo(400 + 0.3 * DT, 6);

    const slowed = { ...firedog(400), isSlowed: true };
    hole.influencePlayer(slowed, DT);
    expect(slowed.x).toBeCloseTo(400 + 0.1 * DT, 6);
  });

  it('a black hole still coming onto the screen does not', () => {
    const game = makeGame();
    const hole = copyOf(BlackHole, { game, x: 1900, y: 500, width: 98.5, height: 100 });
    const player = firedog(400);
    hole.influencePlayer(player, DT);
    expect(player.x).toBe(400);
  });

  it('Nebulure drags it in from its left while on screen; not once the game is over, nor off screen', () => {
    const game = makeGame();
    const nebulure = copyOf(Nebulure, { game, x: 1200, y: 400, width: 95.75, height: 150 });
    const player = firedog(400);
    nebulure.influencePlayer(player, DT);
    const centre = 1200 + 95.75 / 2;
    expect(player.x).toBeCloseTo(400 + (centre - 400) * 0.008 * normalizeDelta(DT), 6);

    const right = firedog(1500);
    nebulure.influencePlayer(right, DT);
    expect(right.x).toBe(1500);

    game.gameOver = true;
    const over = firedog(400);
    nebulure.influencePlayer(over, DT);
    expect(over.x).toBe(400);

    game.gameOver = false;
    const offScreen = copyOf(Nebulure, { game, x: 2000, y: 400, width: 95.75, height: 150 });
    const far = firedog(400);
    offScreen.influencePlayer(far, DT);
    expect(far.x).toBe(400);
  });

  it("Elyvorg's aura draws it in, more weakly while it is slowed", () => {
    const game = makeGame();
    const aura = copyOf(GravitationalAura, { game, x: 800, y: 500 });
    const left = firedog(600);
    aura.influencePlayer(left, DT);
    expect(left.x).toBeCloseTo(600 + 50 * 0.12 * normalizeDelta(DT), 6);

    const right = { ...firedog(1000), isSlowed: true };
    aura.influencePlayer(right, DT);
    expect(right.x).toBeCloseTo(1000 - 50 * 0.08 * normalizeDelta(DT), 6);
  });

  it('a tornado draws in the Firedog it is after, and only that one', () => {
    const game = makeGame();
    const target = firedog(400, 500);
    const other = firedog(420, 500);
    const tornado = copyOf(WindAttack, { game, x: 800, y: 500, player: target });
    tornado.influencePlayer(target, DT);
    expect(target.x).toBeCloseTo(400 + 50 * 0.04 * normalizeDelta(DT), 6);
    tornado.influencePlayer(other, DT);
    expect(other.x).toBe(420);
  });

  it('the tornado, run on the host, draws in as it did', () => {
    const game = makeGame();
    const target = firedog(400, 500);
    const tornado = copyOf(WindAttack, { game, x: 800, y: 500, player: target, speedX: 2 });
    const dirX = (400 - 800) / Math.hypot(400 - 800, 0);
    expect(tornado.directionTo(target)).toBe(dirX);
    tornado.drawIn(target, dirX, 1);
    expect(target.x).toBeCloseTo(400 + 2, 6);
  });

  it("N'Tharax's blast as it transforms pushes it to the edge it faces", () => {
    const game = makeGame();
    const ntharax = copyOf(NTharax, { game, explodePush: { active: true, t: 0.1 }, shouldInvert: true, state: 'transform' });
    game.boss.current = ntharax;
    const player = firedog(400);
    for (let i = 0; i < 30; i++) ntharax.influencePlayer(player, DT);
    expect(player.x).toBe(1920 - 100);

    ntharax.shouldInvert = false;
    ntharax.influencePlayer(player, DT);
    expect(player.x).toBeCloseTo(1820 - 3400 * DT / 1000, 6);

    ntharax.explodePush.active = false;
    const still = firedog(400);
    ntharax.influencePlayer(still, DT);
    expect(still.x).toBe(400);
  });

  it("N'Tharax's wings blow it to the edge they face, while it fights", () => {
    const game = makeGame();
    const ntharax = copyOf(NTharax, {
      game, explodePush: { active: false }, state: 'wing', wingWindActive: true, wingWindDirection: -1, mode2: false,
    });
    game.boss.current = ntharax;
    const player = firedog(400);
    ntharax.influencePlayer(player, DT);
    expect(player.x).toBeCloseTo(400 - 40 * normalizeDelta(DT), 6);

    ntharax.mode2 = true;
    ntharax.wingWindDirection = 1;
    const right = firedog(1800);
    ntharax.influencePlayer(right, DT);
    expect(right.x).toBe(1820);
  });

  it("N'Tharax's wings do nothing while it talks, outside the fight, or once the gust is over", () => {
    const game = makeGame();
    const ntharax = copyOf(NTharax, {
      game, explodePush: { active: false }, state: 'wing', wingWindActive: true, wingWindDirection: -1, mode2: false,
    });
    const cases = [
      () => { game.boss.current = ntharax; game.boss.talkToBoss = true; },
      () => { game.boss.talkToBoss = false; game.bossInFight = false; },
      () => { game.bossInFight = true; game.boss.current = null; },
      () => { game.boss.current = ntharax; ntharax.wingWindActive = false; },
      () => { ntharax.wingWindActive = true; ntharax.state = 'idle'; },
    ];
    for (const set of cases) {
      set();
      const player = firedog(400);
      ntharax.influencePlayer(player, DT);
      expect(player.x).toBe(400);
    }
  });
});
