import {
  ClassRegistry,
  WorldEncoder,
  WorldDecoder,
  roundNumber,
  roundFirstNumber,
  entryFields,
  PLAIN_OBJECT,
} from '../../../game/multiplayer/net/worldCodec.js';

const wire = (part) => JSON.parse(JSON.stringify(part));

class Walker {
  constructor(x) {
    this.x = x;
    this.frameX = 0;
    this.lives = 1;
  }
  stepsLeft() {
    return 10 - this.frameX;
  }
}
class Flyer extends Walker {
  fly() {
    return 'up';
  }
}
class Part {
  constructor(name) {
    this.name = name;
  }
}
class NotRegistered {
  constructor() {
    this.value = 3;
  }
}

const makeRegistry = () => new ClassRegistry([['t', { Walker, Flyer, Part, helper: () => 1, LIMIT: 4 }]]);

function pair(options = {}) {
  const registry = makeRegistry();
  const encoder = new WorldEncoder(registry, options.encoder);
  const decoder = new WorldDecoder(registry, options.decoder);
  const send = (lists) => {
    const part = wire(encoder.encode(lists));
    decoder.apply(part);
    return part;
  };
  return { registry, encoder, decoder, send };
}

describe('ClassRegistry', () => {
  it('names each exported class after its module tag and export name', () => {
    const registry = makeRegistry();
    expect(registry.keyOf(new Walker(1))).toBe('t.Walker');
    expect(registry.keyOf(new Flyer(1))).toBe('t.Flyer');
    expect(registry.prototypeOf('t.Flyer')).toBe(Flyer.prototype);
    expect(registry.size).toBe(3);
  });

  it('keeps the first name of a class two modules export', () => {
    const registry = new ClassRegistry([['a', { Walker }], ['b', { Walker, Part }]]);
    expect(registry.keyOf(new Walker(1))).toBe('a.Walker');
    expect(registry.has('b.Walker')).toBe(false);
    expect(registry.keyOf(new Part('p'))).toBe('b.Part');
  });

  it('gives the same names whatever order a module lists its exports in', () => {
    const a = new ClassRegistry([['t', { Walker, Flyer }]]);
    const b = new ClassRegistry([['t', { Flyer, Walker }]]);
    expect(a.keyOf(new Flyer(1))).toBe(b.keyOf(new Flyer(1)));
  });

  it('sends an unregistered class as a plain object, and remembers it was met', () => {
    const registry = makeRegistry();
    expect(registry.keyOf(new NotRegistered())).toBe(PLAIN_OBJECT);
    expect([...registry.unknown]).toEqual(['NotRegistered']);
    expect(registry.prototypeOf('t.Nope')).toBe(Object.prototype);
  });
});

describe('roundNumber', () => {
  it('keeps 2 decimals from 1 up, 3 significant digits below 1, integers as they are', () => {
    expect(roundNumber(123.456789)).toBe(123.46);
    expect(roundNumber(-7.005001)).toBe(-7.01);
    expect(roundNumber(0.000123456)).toBe(0.000123);
    expect(roundNumber(-0.98765)).toBe(-0.988);
    expect(roundNumber(42)).toBe(42);
  });
});

describe('roundFirstNumber (a first send)', () => {
  it('keeps 4 decimals from 1 up, 5 significant digits below 1, integers as they are', () => {
    expect(roundFirstNumber(209.2857142857143)).toBe(209.2857);
    expect(roundFirstNumber(-7.000049)).toBe(-7);
    expect(roundFirstNumber(0.000123456789)).toBe(0.00012346);
    expect(roundFirstNumber(Math.PI / 4)).toBe(0.7854);
    expect(roundFirstNumber(1e6 + 0.5)).toBe(1000000.5);
    expect(roundFirstNumber(42)).toBe(42);
  });
});

describe('WorldEncoder / WorldDecoder', () => {
  it('rebuilds objects of the same class, so their methods work', () => {
    const { decoder, send } = pair();
    const flyer = new Flyer(100);
    flyer.frameX = 3;
    send({ enemies: [flyer] });

    const [copy] = decoder.lists.enemies;
    expect(copy).not.toBe(flyer);
    expect(copy).toBeInstanceOf(Flyer);
    expect(copy.fly()).toBe('up');
    expect(copy.stepsLeft()).toBe(7);
    expect(copy.x).toBe(100);
  });

  it('runs no constructor on the copy', () => {
    const constructed = jest.fn();
    class Counted {
      constructor() {
        constructed();
        this.a = 1;
      }
    }
    const registry = new ClassRegistry([['t', { Counted }]]);
    const encoder = new WorldEncoder(registry);
    const decoder = new WorldDecoder(registry);
    const original = new Counted();
    decoder.apply(wire(encoder.encode({ list: [original] })));
    expect(constructed).toHaveBeenCalledTimes(1);
    expect(decoder.lists.list[0].a).toBe(1);
  });

  it('keeps shared parts shared, and loops intact', () => {
    const { decoder, send } = pair();
    const part = new Part('wing');
    const a = new Walker(1);
    const b = new Walker(2);
    a.part = part;
    b.part = part;
    a.partner = b;
    b.partner = a;
    a.aliases = { run: part, idle: part };
    send({ enemies: [a, b] });

    const [ca, cb] = decoder.lists.enemies;
    expect(ca.part).toBe(cb.part);
    expect(ca.part).toBeInstanceOf(Part);
    expect(ca.partner).toBe(cb);
    expect(cb.partner).toBe(ca);
    expect(ca.aliases.run).toBe(ca.part);
    expect(ca.aliases.idle).toBe(ca.part);
  });

  it('sends shared objects as tokens, and images by their element id', () => {
    const game = { name: 'the game' };
    const otherGame = { name: 'this machine\'s game' };
    const img = document.createElement('img');
    img.id = 'codecTestImage';
    document.body.appendChild(img);
    const loose = document.createElement('canvas');

    const { decoder, send } = pair({
      encoder: { refOf: (v) => (v === game ? 'game' : undefined) },
      decoder: { resolveRef: (token) => (token === 'game' ? otherGame : null) },
    });
    const w = new Walker(1);
    w.game = game;
    w.image = img;
    w.cache = loose;
    send({ enemies: [w] });

    const [copy] = decoder.lists.enemies;
    expect(copy.game).toBe(otherGame);
    expect(copy.image).toBe(img);
    expect(copy.cache).toBeNull();
    img.remove();
  });

  describe('a first send: values, in shapes', () => {
    const fieldCount = (json, name) => json.split(`"${name}"`).length - 1;

    it('objects of one class with the same fields share one shape: each name goes once in the message', () => {
      const { decoder, send } = pair();
      const walkers = [new Walker(1), new Walker(2), new Walker(3)];
      walkers[2].frameX = 4;
      const part = send({ enemies: walkers });
      expect(part.sh).toEqual([['x', 'frameX', 'lives']]);
      expect(part.n).toEqual([[1, 't.Walker', [1, 0, 1], 0], [2, 't.Walker', [2, 0, 1], 0], [3, 't.Walker', [3, 4, 1], 0]]);
      const json = JSON.stringify(part);
      expect(fieldCount(json, 'frameX')).toBe(1);
      expect(decoder.lists.enemies.map((w) => [w.x, w.frameX, w.lives])).toEqual([[1, 0, 1], [2, 0, 1], [3, 4, 1]]);
      expect(decoder.lists.enemies[2]).toBeInstanceOf(Walker);
    });

    it('another class, or other fields, is another shape', () => {
      const { decoder, send } = pair();
      const odd = new Walker(2);
      odd.extra = 'yes';
      const part = send({ enemies: [new Walker(1), odd, new Flyer(3)] });
      expect(part.sh).toEqual([['x', 'frameX', 'lives'], ['x', 'frameX', 'lives', 'extra'], ['x', 'frameX', 'lives']]);
      expect(part.n.map((entry) => entry[3])).toEqual([0, 1, 2]);
      expect(decoder.lists.enemies[1].extra).toBe('yes');
      expect(decoder.lists.enemies[2]).toBeInstanceOf(Flyer);
    });

    it('a message with nothing new has no shapes; a message holding everything has them all again', () => {
      const { encoder, decoder, send } = pair();
      const w = new Walker(1);
      send({ enemies: [w] });
      w.x = 5;
      const change = send({ enemies: [w] });
      expect(change.sh).toBeUndefined();
      expect(change.n).toEqual([]);
      encoder.reset();
      w.x = 7;
      const full = wire({ ...encoder.encode({ enemies: [w] }), k: 1 });
      expect(full.sh).toEqual([['x', 'frameX', 'lives']]);
      decoder.apply(full);
      expect(decoder.lists.enemies[0].x).toBe(7);
    });

    it('an entry whose shape is not in its message is not made (the message went wrong): it counts as missing', () => {
      const { decoder } = pair();
      decoder.apply({ n: [[1, 't.Walker', [1, 0, 1], 0]], l: { enemies: [1] } });
      expect(decoder.objects.size).toBe(0);
      expect(decoder.missing).toBe(2);
      decoder.missing = 0;
      decoder.apply({ n: [[2, 't.Walker', [1, 0], 0]], sh: [['x', 'frameX', 'lives']] });
      expect(decoder.objects.size).toBe(0);
      expect(decoder.missing).toBe(1);
    });

    it('entryFields: an entry as its fields (one with no shape holds them)', () => {
      const part = { sh: [['x', 'lives', '__proto__']], n: [[1, 't.Walker', [3, 1, { $o: 9 }], 0], [2, 't.Walker', { x: 4 }]] };
      expect(entryFields(part, part.n[0])).toEqual({ x: 3, lives: 1 });
      expect(Object.getPrototypeOf(entryFields(part, part.n[0]))).toBe(Object.prototype);
      expect(entryFields(part, part.n[1])).toEqual({ x: 4 });
      expect(entryFields(part, 'nonsense')).toBeNull();
      expect(entryFields({}, part.n[0])).toBeNull();
    });

    it('a burst of objects of one class is a fraction of its size with every name in every object', () => {
      const { encoder } = pair();
      const burst = Array.from({ length: 200 }, (_, i) => Object.assign(new Part(`p${i}`), {
        x: i * 1.5, y: 300 - i, speedX: Math.cos(i), speedY: Math.sin(i), size: 4 + (i % 3), opacity: 1, angle: 0.5,
      }));
      const part = encoder.encode({ fx: burst });
      const withNames = JSON.stringify(part.n.map((entry) => [entry[0], entry[1], entryFields(part, entry)]));
      expect(JSON.stringify(part).length).toBeLessThan(withNames.length * 0.6);
    });
  });

  describe('a canvas drawn at runtime', () => {
    const PNG = 'data:image/png;base64,iVBORw0KGgo=';

    it('goes once as a PNG, and comes back as a canvas of the same size', () => {
      const { decoder, send } = pair();
      const snapshot = document.createElement('canvas');
      snapshot.width = 40;
      snapshot.height = 30;
      snapshot.toDataURL = jest.fn(() => PNG);
      const w = new Walker(1);
      w.image = snapshot;

      const part = send({ enemies: [w] });
      expect(entryFields(part, part.n[0]).image).toEqual({ $cv: [40, 30, PNG] });
      const copy = decoder.lists.enemies[0].image;
      expect(copy).toBeInstanceOf(HTMLCanvasElement);
      expect(copy).not.toBe(snapshot);
      expect([copy.width, copy.height]).toEqual([40, 30]);

      w.x = 2;
      send({ enemies: [w] });
      expect(snapshot.toDataURL).toHaveBeenCalledTimes(1);
      expect(decoder.lists.enemies[0].image).toBe(copy);
    });

    it('is left out when it cannot be read or is too big', () => {
      const { decoder, send } = pair();
      const unreadable = document.createElement('canvas');
      unreadable.toDataURL = () => { throw new Error('tainted'); };
      const huge = document.createElement('canvas');
      huge.toDataURL = () => PNG + 'A'.repeat(60 * 1024);
      const w = new Walker(1);
      w.a = unreadable;
      w.b = huge;
      send({ enemies: [w] });
      expect(decoder.lists.enemies[0].a).toBeNull();
      expect(decoder.lists.enemies[0].b).toBeNull();
    });

    it('only takes a PNG data URL back', () => {
      const decoder = new WorldDecoder(makeRegistry());
      decoder.apply({ n: [[1, 't.Walker', { image: { $cv: [10, 10, 'https://example.com/x.png'] } }]], l: { e: [1] } });
      expect(decoder.lists.e[0].image).toBeNull();
    });
  });

  it('carries the values JSON cannot', () => {
    const { decoder, send } = pair();
    const w = new Walker(1);
    w.nothing = undefined;
    w.far = Infinity;
    w.below = -Infinity;
    w.notANumber = NaN;
    w.map = new Map([['a', 1], ['b', new Part('p')]]);
    w.set = new Set([1, 2]);
    w.floats = new Float32Array([1.5, 2.25]);
    w.list = [1, 'two', null, [3, { deep: true }]];
    w.callback = () => 1;
    send({ enemies: [w] });

    const [copy] = decoder.lists.enemies;
    expect('nothing' in copy).toBe(true);
    expect(copy.nothing).toBeUndefined();
    expect(copy.far).toBe(Infinity);
    expect(copy.below).toBe(-Infinity);
    expect(copy.notANumber).toBeNaN();
    expect(copy.map.get('a')).toBe(1);
    expect(copy.map.get('b')).toBeInstanceOf(Part);
    expect([...copy.set]).toEqual([1, 2]);
    expect(copy.floats).toBeInstanceOf(Float32Array);
    expect([...copy.floats]).toEqual([1.5, 2.25]);
    expect(copy.list).toEqual([1, 'two', null, [3, { deep: true }]]);
    expect('callback' in copy).toBe(false);
  });

  it('sends a new object to 4 decimals (5 significant digits below 1), then its changes rounded more, and lives exactly', () => {
    const { decoder, send } = pair();
    const w = new Walker(123.456789);
    w.width = 300.0952380952381;
    w.lives = 1 / 3;
    w.speed = 0.000123456789;
    w.frameX = 7;
    w.list = [1.23456789];
    w.floats = new Float64Array([1.23456789]);
    w.map = new Map([['a', 1.23456789]]);
    send({ enemies: [w] });
    const [copy] = decoder.lists.enemies;
    expect(copy.x).toBe(123.4568);
    expect(copy.width).toBe(300.0952);
    expect(Math.abs(copy.width - w.width)).toBeLessThan(0.00005);
    expect(copy.speed).toBe(0.00012346);
    expect(copy.frameX).toBe(7);
    expect(copy.lives).toBe(1 / 3);
    expect(copy.list).toEqual([1.2346]);
    expect([...copy.floats]).toEqual([1.2346]);
    expect(copy.map.get('a')).toBe(1.2346);

    w.x = 200.123456;
    w.speed = 0.000654321;
    w.lives = 1 / 7;
    w.list = [9.87654];
    w.floats = new Float64Array([9.87654]);
    w.map = new Map([['a', 9.87654]]);
    send({ enemies: [w] });
    expect(copy.x).toBe(200.12);
    expect(copy.width).toBe(300.0952);
    expect(copy.speed).toBe(0.000654);
    expect(copy.lives).toBe(1 / 7);
    expect(copy.list).toEqual([9.88]);
    expect([...copy.floats]).toEqual([9.88]);
    expect(copy.map.get('a')).toBe(9.88);
  });

  it('keeps net ids as they are when rounding', () => {
    const { decoder, send } = pair();
    const w = new Walker(1);
    send({ enemies: [w] });
    w.part = new Part('p');
    w.parts = [new Part('q')];
    send({ enemies: [w] });
    const [copy] = decoder.lists.enemies;
    expect(copy.part).toBeInstanceOf(Part);
    expect(copy.part.name).toBe('p');
    expect(copy.parts[0].name).toBe('q');
  });

  it('can send numbers exactly', () => {
    const { decoder, send } = pair({ encoder: { round: false } });
    send({ enemies: [new Walker(123.456789)] });
    expect(decoder.lists.enemies[0].x).toBe(123.456789);
  });

  it('leaves out what only this machine needs', () => {
    const { decoder, send } = pair();
    const w = new Walker(1);
    w._lastDashHitId = 7;
    w._lastDashEffectId = 7;
    w._lastDashKameFxId = 7;
    w._netSeen = true;
    send({ enemies: [w] });
    const [copy] = decoder.lists.enemies;
    expect(copy._lastDashHitId).toBeUndefined();
    expect(copy._lastDashEffectId).toBeUndefined();
    expect(copy._lastDashKameFxId).toBeUndefined();
    expect(copy._netSeen).toBeUndefined();
  });

  it('leaves out a field that holds a function (the copy has none), and notes which', () => {
    const { encoder, decoder, send } = pair();
    const w = new Walker(1);
    w.stopWhen = () => true;
    w.stepsLeft = w.stepsLeft.bind(w);
    const plain = { onDone() {} };
    w.part = plain;
    send({ enemies: [w] });
    const [copy] = decoder.lists.enemies;
    expect('stopWhen' in copy).toBe(false);
    expect(copy.stepsLeft()).toBe(10);
    expect('onDone' in copy.part).toBe(false);
    expect([...encoder.functionFields].sort()).toEqual(['Object.onDone', 't.Walker.stepsLeft', 't.Walker.stopWhen']);
  });

  it('notes them in a set it is given, as once() does', () => {
    const registry = makeRegistry();
    const functionFields = new Set(['before']);
    const w = new Walker(1);
    w.when = () => 1;
    WorldEncoder.once(registry, { fx: [w] }, { functionFields });
    WorldEncoder.once(registry, { fx: [new Walker(2)] }, { functionFields });
    expect([...functionFields]).toEqual(['before', 't.Walker.when']);
  });

  describe('after the first send', () => {
    it('sends nothing when nothing changed', () => {
      const { send } = pair();
      const w = new Walker(1);
      w.part = new Part('p');
      send({ enemies: [w] });
      const part = send({ enemies: [w] });
      expect(part).toEqual({ n: [], u: [], r: [] });
    });

    it('sends only the fields that changed, of the objects that changed', () => {
      const { decoder, send } = pair();
      const a = new Walker(1);
      const b = new Walker(2);
      a.part = new Part('p');
      send({ enemies: [a, b] });

      a.x = 50;
      a.part.name = 'q';
      const part = send({ enemies: [a, b] });
      expect(part.n).toEqual([]);
      expect(part.u).toHaveLength(2);
      expect(part.u.map(([, fields]) => Object.keys(fields))).toEqual([['x'], ['name']]);
      expect(part.l).toBeUndefined();
      expect(decoder.lists.enemies[0].x).toBe(50);
      expect(decoder.lists.enemies[0].part.name).toBe('q');
    });

    it('does not resend a change smaller than the rounding', () => {
      const { send } = pair();
      const w = new Walker(10);
      send({ enemies: [w] });
      w.x = 10.001;
      expect(send({ enemies: [w] }).u).toEqual([]);
    });

    it('adds new objects and the new list', () => {
      const { decoder, send } = pair();
      const a = new Walker(1);
      send({ enemies: [a] });
      const b = new Flyer(2);
      const part = send({ enemies: [a, b] });
      expect(part.n).toHaveLength(1);
      expect(part.n[0][1]).toBe('t.Flyer');
      expect(decoder.lists.enemies).toHaveLength(2);
      expect(decoder.lists.enemies[1]).toBeInstanceOf(Flyer);
    });

    it('drops objects nothing reaches any more, and keeps the list order', () => {
      const { decoder, send } = pair();
      const a = new Walker(1);
      const b = new Walker(2);
      const c = new Walker(3);
      b.part = new Part('only b has it');
      send({ enemies: [a, b, c] });
      const copyOfC = decoder.lists.enemies[2];

      const part = send({ enemies: [c, a] });
      expect(part.r).toHaveLength(2);
      expect(decoder.objects.size).toBe(2);
      expect(decoder.lists.enemies.map((e) => e.x)).toEqual([3, 1]);
      expect(decoder.lists.enemies[0]).toBe(copyOfC);
    });

    it('follows a field that now points at another object', () => {
      const { decoder, send } = pair();
      const w = new Walker(1);
      w.part = new Part('old');
      send({ enemies: [w] });
      w.part = new Part('new');
      send({ enemies: [w] });
      expect(decoder.lists.enemies[0].part.name).toBe('new');
      expect(decoder.objects.size).toBe(2);
    });

    it('clears a field the object no longer has', () => {
      const { decoder, send } = pair();
      const w = new Walker(1);
      w.extra = 5;
      send({ enemies: [w] });
      delete w.extra;
      send({ enemies: [w] });
      expect(decoder.lists.enemies[0].extra).toBeUndefined();
    });

    it('sends everything again after reset()', () => {
      const { encoder, send } = pair();
      const w = new Walker(1);
      send({ enemies: [w] });
      encoder.reset();
      const fresh = new WorldDecoder(makeRegistry());
      fresh.apply(wire(encoder.encode({ enemies: [w] })));
      expect(fresh.lists.enemies[0]).toBeInstanceOf(Walker);
    });
  });

  it('takes a full resend (k), keeping the copies it has and dropping the rest', () => {
    const registry = makeRegistry();
    const encoder = new WorldEncoder(registry);
    const decoder = new WorldDecoder(registry);
    const a = new Walker(1);
    const b = new Walker(2);
    a.temporary = 1;
    decoder.apply(wire(encoder.encode({ enemies: [a, b] })));
    const [copyOfA] = decoder.lists.enemies;
    copyOfA._netShown = true;

    encoder.encode({ enemies: [a] });
    a.x = 50;
    delete a.temporary;
    encoder.reset();
    const result = decoder.apply({ ...wire(encoder.encode({ enemies: [a] })), k: 1 });

    expect(decoder.lists.enemies).toHaveLength(1);
    expect(decoder.lists.enemies[0]).toBe(copyOfA);
    expect(copyOfA.x).toBe(50);
    expect('temporary' in copyOfA).toBe(false);
    expect(copyOfA._netShown).toBe(true);
    expect(result.added).toEqual([]);
    expect(result.removed).toHaveLength(1);
    expect(decoder.objects.size).toBe(1);
  });

  it('shrugs off a malformed part', () => {
    const decoder = new WorldDecoder(makeRegistry());
    expect(() => decoder.apply({ n: [null, 5], u: [7, [1]], r: 'x', l: { e: 'y' } })).not.toThrow();
    expect(decoder.lists.e).toEqual([]);
  });

  it('counts updates for objects it never had (a message went missing)', () => {
    const registry = makeRegistry();
    const encoder = new WorldEncoder(registry);
    const decoder = new WorldDecoder(registry);
    const w = new Walker(1);
    encoder.encode({ enemies: [w] });
    w.x = 9;
    decoder.apply(wire(encoder.encode({ enemies: [w] })));
    expect(decoder.missing).toBeGreaterThan(0);
  });

  it('ignores a __proto__ field', () => {
    const decoder = new WorldDecoder(makeRegistry());
    decoder.apply(JSON.parse('{"n":[[1,"t.Walker",{"x":1,"__proto__":{"$o":1}}]],"l":{"e":[1]}}'));
    const copy = decoder.lists.e[0];
    expect(Object.getPrototypeOf(copy)).toBe(Walker.prototype);
    expect(copy.x).toBe(1);
  });

  it('gives a copy its own value where the class only has a getter', () => {
    class Shaped {
      get area() {
        return 1;
      }
    }
    const registry = new ClassRegistry([['t', { Shaped }]]);
    const decoder = new WorldDecoder(registry);
    decoder.apply({ n: [[1, 't.Shaped', { area: 5 }]], l: { e: [1] } });
    expect(decoder.lists.e[0].area).toBe(5);
  });

  it('once(): one object and what it reaches, for a fresh decoder', () => {
    const registry = makeRegistry();
    const w = new Walker(4);
    w.part = new Part('p');
    const message = wire(WorldEncoder.once(registry, { fx: [w] }));
    expect(Object.keys(message).sort()).toEqual(['l', 'n', 'sh']);
    const decoder = new WorldDecoder(registry);
    decoder.apply(message);
    expect(decoder.lists.fx[0].part.name).toBe('p');
  });
});
