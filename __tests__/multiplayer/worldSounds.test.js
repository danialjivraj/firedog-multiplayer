import { SoundTap, SILENT_AUDIO, MAX_SOUNDS_PER_MESSAGE } from '../../game/multiplayer/worldSounds.js';

class FakeHandler {
  constructor(names) {
    this.soundsMapping = Object.fromEntries(names.map((name) => [name, name]));
    this.calls = [];
  }
  playSound(name, loop = false, currentTimeZero = false, opts = {}) {
    this.calls.push(['play', name, loop, currentTimeZero, opts]);
  }
  stopSound(name) {
    this.calls.push(['stop', name]);
  }
  fadeOutAndStop(name, duration = 1000) {
    this.calls.push(['fade', name, duration]);
  }
  stopAllSounds() {
    for (const name in this.soundsMapping) this.stopSound(name);
  }
}

function makeAudio() {
  return {
    enemySFX: new FakeHandler(['growl', 'walk']),
    collisionSFX: new FakeHandler(['poofSound']),
    powerUpAndDownSFX: new FakeHandler(['coinSound']),
    firedogSFX: new FakeHandler(['bark']),
  };
}

const wire = (value) => JSON.parse(JSON.stringify(value));

describe('SoundTap', () => {
  it('notes what the world sound handlers are told, and still does it', () => {
    const audio = makeAudio();
    const tap = new SoundTap(audio);
    audio.enemySFX.playSound('growl');
    audio.collisionSFX.playSound('poofSound', false, true);
    audio.enemySFX.fadeOutAndStop('walk', 300);
    audio.powerUpAndDownSFX.stopSound('coinSound');

    expect(tap.take()).toEqual([
      [0, 0, 'growl'],
      [1, 0, 'poofSound', false, true],
      [0, 2, 'walk', 300],
      [2, 1, 'coinSound'],
    ]);
    expect(audio.enemySFX.calls).toEqual([['play', 'growl', false, false, {}], ['fade', 'walk', 300]]);
    expect(audio.collisionSFX.calls).toEqual([['play', 'poofSound', false, true, {}]]);
    expect(audio.powerUpAndDownSFX.calls).toEqual([['stop', 'coinSound']]);
    expect(tap.take()).toBeNull();
  });

  it('sends nothing for a sound asked for by no name (an enemy without one)', () => {
    const audio = makeAudio();
    const tap = new SoundTap(audio);
    audio.enemySFX.playSound(undefined);
    audio.enemySFX.stopSound(undefined);
    audio.enemySFX.fadeOutAndStop(null);
    expect(tap.take()).toBeNull();
    expect(audio.enemySFX.calls).toHaveLength(3);
  });

  it("leaves the Firedog's own sounds alone", () => {
    const audio = makeAudio();
    const tap = new SoundTap(audio);
    audio.firedogSFX.playSound('bark');
    expect(tap.take()).toBeNull();
    expect(audio.firedogSFX.calls).toHaveLength(1);
  });

  it('sends a sound asked for every frame once, and keeps play-then-stop in order', () => {
    const audio = makeAudio();
    const tap = new SoundTap(audio);
    const enemy = audio.enemySFX;
    enemy.playSound('walk');
    enemy.playSound('growl');
    enemy.playSound('walk');
    enemy.stopSound('walk');
    enemy.playSound('walk');
    expect(tap.take()).toEqual([[0, 0, 'growl'], [0, 1, 'walk'], [0, 0, 'walk']]);
  });

  it('notes stopping everything once, not once per sound', () => {
    const audio = makeAudio();
    const tap = new SoundTap(audio);
    audio.enemySFX.stopAllSounds();
    expect(tap.take()).toEqual([[0, 3]]);
    expect(audio.enemySFX.calls).toEqual([['stop', 'growl'], ['stop', 'walk']]);
  });

  it('keeps only what can travel of the arguments', () => {
    const audio = makeAudio();
    const tap = new SoundTap(audio);
    audio.enemySFX.playSound('walk', true, false, { playbackRate: 1.5, onEnd: () => {} });
    audio.enemySFX.fadeOutAndStop('growl', Infinity);
    expect(tap.take()).toEqual([[0, 0, 'walk', true, false, { playbackRate: 1.5 }], [0, 2, 'growl']]);
  });

  it('sends at most MAX_SOUNDS_PER_MESSAGE, the latest', () => {
    const names = Array.from({ length: MAX_SOUNDS_PER_MESSAGE + 5 }, (_, i) => `s${i}`);
    const audio = { enemySFX: new FakeHandler(names) };
    const tap = new SoundTap(audio);
    names.forEach((name) => audio.enemySFX.playSound(name));
    const notes = tap.take();
    expect(notes).toHaveLength(MAX_SOUNDS_PER_MESSAGE);
    expect(notes[notes.length - 1]).toEqual([0, 0, names[names.length - 1]]);
    expect(notes[0]).toEqual([0, 0, 's5']);
  });

  describe('on the other machine', () => {
    it('does the same, without noting it again (no echo)', () => {
      const here = makeAudio();
      const there = makeAudio();
      const tapHere = new SoundTap(here);
      const tapThere = new SoundTap(there);
      here.enemySFX.playSound('walk', true, false, { playbackRate: 1.5 });
      here.collisionSFX.playSound('poofSound', false, true);
      here.enemySFX.fadeOutAndStop('growl', 250);
      here.enemySFX.stopAllSounds();

      tapThere.play(wire(tapHere.take()));
      expect(there.enemySFX.calls).toEqual([
        ['play', 'walk', true, false, { playbackRate: 1.5 }],
        ['fade', 'growl', 250],
        ['stop', 'growl'],
        ['stop', 'walk'],
      ]);
      expect(there.collisionSFX.calls).toEqual([['play', 'poofSound', false, true, {}]]);
      expect(tapThere.take()).toBeNull();

      there.collisionSFX.playSound('poofSound');
      expect(tapThere.take()).toEqual([[1, 0, 'poofSound']]);
    });

    it('ignores notes that make no sense here', () => {
      const audio = makeAudio();
      const tap = new SoundTap(audio);
      tap.play([
        [0, 0, 'notASound'],
        [0, 0, 'toString'],
        [3, 0, 'bark'],
        [0, 9, 'growl'],
        ['0', 0, 'growl'],
        [0, 1],
        'growl',
        null,
      ]);
      tap.play('growl');
      tap.play(null);
      expect(audio.enemySFX.calls).toEqual([]);
      expect(audio.firedogSFX.calls).toEqual([]);
    });

    it('keeps fades and speeds within bounds', () => {
      const audio = makeAudio();
      const tap = new SoundTap(audio);
      tap.play([
        [0, 2, 'walk', 1e9],
        [0, 2, 'growl', -5],
        [0, 0, 'walk', 'yes', 1, { playbackRate: 100 }],
      ]);
      expect(audio.enemySFX.calls).toEqual([
        ['fade', 'walk', 10000],
        ['fade', 'growl', 0],
        ['play', 'walk', false, false, { playbackRate: 4 }],
      ]);
    });

    it('a sound that throws does not stop the rest', () => {
      const audio = makeAudio();
      audio.enemySFX.stopSound = () => { throw new Error('broken element'); };
      const tap = new SoundTap(audio);
      const error = jest.spyOn(console, 'error').mockImplementation(() => {});
      tap.play([[0, 1, 'walk'], [0, 0, 'growl']]);
      expect(error).toHaveBeenCalledTimes(1);
      expect(audio.enemySFX.calls).toEqual([['play', 'growl', false, false, {}]]);
      error.mockRestore();
    });
  });

  describe('stop', () => {
    it('puts the handlers back as they were', () => {
      const audio = makeAudio();
      const own = jest.fn();
      audio.collisionSFX.playSound = own;
      const tap = new SoundTap(audio);
      expect(Object.prototype.hasOwnProperty.call(audio.enemySFX, 'playSound')).toBe(true);
      tap.stop();
      expect(Object.prototype.hasOwnProperty.call(audio.enemySFX, 'playSound')).toBe(false);
      expect(audio.enemySFX.playSound).toBe(FakeHandler.prototype.playSound);
      expect(audio.collisionSFX.playSound).toBe(own);
      audio.enemySFX.playSound('growl');
      expect(tap.take()).toBeNull();
    });

    it('a tap wrapped over by another passes calls on and notes nothing once stopped', () => {
      const audio = makeAudio();
      const first = new SoundTap(audio);
      const second = new SoundTap(audio);
      first.stop();
      audio.enemySFX.playSound('growl');
      expect(first.take()).toBeNull();
      expect(second.take()).toEqual([[0, 0, 'growl']]);
      expect(audio.enemySFX.calls).toEqual([['play', 'growl', false, false, {}]]);
      second.stop();
      expect(Object.prototype.hasOwnProperty.call(audio.enemySFX, 'playSound')).toBe(true);
      audio.enemySFX.playSound('walk');
      expect(audio.enemySFX.calls).toHaveLength(2);
    });
  });

  it('works without a game sound system (tests, a game without audio)', () => {
    const tap = new SoundTap(undefined);
    expect(tap.take()).toBeNull();
    expect(() => tap.play([[0, 0, 'growl']])).not.toThrow();
    expect(() => tap.stop()).not.toThrow();
  });
});

describe('SILENT_AUDIO', () => {
  it('answers every handler and call with silence', () => {
    expect(SILENT_AUDIO.collisionSFX.playSound('poofSound', false, true)).toBeNull();
    expect(SILENT_AUDIO.enemySFX.isPlaying('walk')).toBeNull();
    expect(SILENT_AUDIO.anything.stopAllSounds()).toBeNull();
    expect(SILENT_AUDIO.enemySFX.soundsMapping).toEqual({});
  });
});
