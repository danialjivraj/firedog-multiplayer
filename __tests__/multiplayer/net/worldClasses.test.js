import { worldClasses, WORLD_MODULES } from '../../../game/multiplayer/net/worldClasses.js';
import * as enemies from '../../../game/entities/enemies/enemies.js';
import * as items from '../../../game/entities/powerUpAndDown.js';
import * as spriteCollisions from '../../../game/animations/collisionAnimation/spriteCollisions.js';
import { FloatingMessage } from '../../../game/animations/floatingMessages.js';
import { Elyvorg } from '../../../game/entities/enemies/bosses/elyvorg/elyvorg.js';

const classesOf = (namespace) =>
  Object.entries(namespace).filter(([, value]) => typeof value === 'function' && value.prototype);

describe('worldClasses', () => {
  it('names every enemy, item and collision class, each under one name', () => {
    const registry = worldClasses();
    for (const [name, Class] of classesOf(enemies)) {
      expect(registry.keyOf(Object.create(Class.prototype))).toBe(`e.${name}`);
    }
    for (const [name, Class] of classesOf(items)) {
      expect(registry.keyOf(Object.create(Class.prototype))).toBe(`i.${name}`);
    }
    for (const [name, Class] of classesOf(spriteCollisions)) {
      expect(registry.keyOf(Object.create(Class.prototype))).toBe(`c.${name}`);
    }
    expect(registry.keyOf(Object.create(FloatingMessage.prototype))).toBe('f.FloatingMessage');
    expect(registry.keyOf(Object.create(Elyvorg.prototype))).toBe('ely.Elyvorg');
    expect(registry.unknown.size).toBe(0);
  });

  it('turns every name back into its class', () => {
    const registry = worldClasses();
    expect(registry.prototypeOf('e.Goblin')).toBe(enemies.Goblin.prototype);
    expect(registry.prototypeOf('i.RedPotion')).toBe(items.RedPotion.prototype);
  });

  it('has module tags that are all different', () => {
    const tags = WORLD_MODULES.map(([tag]) => tag);
    expect(new Set(tags).size).toBe(tags.length);
  });

  it('is built once', () => {
    expect(worldClasses()).toBe(worldClasses());
  });
});
