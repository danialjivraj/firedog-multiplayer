import { BUILD_MODULES, buildId, buildText, hashText } from '../../../game/multiplayer/net/build.js';
import { WORLD_MODULES } from '../../../game/multiplayer/net/worldClasses.js';
import { cleanBuild } from '../../../game/multiplayer/net/protocol.js';

const moduleOf = (exports) => Object.freeze({ ...exports });

describe("the build: a fingerprint of the code that runs the shared game", () => {
    it('is short text the server takes as a build (it would refuse anything else)', () => {
        const id = buildId();
        expect(id).not.toBe('');
        expect(cleanBuild(id)).toBe(id);
    });

    it('is worked out once, and is the same every time', () => {
        expect(buildId()).toBe(buildId());
        expect(hashText(buildText())).toBe(buildId());
    });

    it('covers every module whose objects go between the machines, and the Firedog and co-op code', () => {
        const names = BUILD_MODULES.map(([name]) => name);
        for (const [name] of WORLD_MODULES) expect(names).toContain(name);
        for (const name of ['protocol', 'worldCodec', 'player', 'playerCollision', 'enemyBase', 'bossManager',
            'difficultySettings', 'enemySpawnConfig', 'worldSync', 'fireballSync', 'remoteFiredog']) {
            expect(names).toContain(name);
        }
        expect(new Set(names).size).toBe(names.length);
    });

    it('changes when any function or class of them changes', () => {
        const before = buildText([['m', moduleOf({ speed: function speed() { return 1; } })]]);
        const after = buildText([['m', moduleOf({ speed: function speed() { return 2; } })]]);
        expect(after).not.toBe(before);
        expect(hashText(after)).not.toBe(hashText(before));

        class A { hit() { return 1; } }
        class B { hit() { return 1; } static range = 3; }
        expect(buildText([['m', moduleOf({ Enemy: A })]])).not.toBe(buildText([['m', moduleOf({ Enemy: B })]]));
    });

    it('changes when a plain value changes: a number, some text, an object that cannot change', () => {
        const text = (value) => buildText([['m', moduleOf({ value })]]);
        expect(text(10000)).not.toBe(text(9000));
        expect(text('a')).not.toBe(text('b'));
        expect(text(Object.freeze({ lives: 5 }))).not.toBe(text(Object.freeze({ lives: 3 })));
        expect(text(Object.freeze([1, 2]))).not.toBe(text(Object.freeze([1, 2, 3])));
        expect(text(1)).not.toBe(text('1'));
    });

    it('nesting counts: [[1], 2] and [[1, 2]] are not the same', () => {
        const text = (value) => buildText([['m', moduleOf({ value })]]);
        const nested = Object.freeze([Object.freeze([1]), 2]);
        const flat = Object.freeze([Object.freeze([1, 2])]);
        expect(text(nested)).not.toBe(text(flat));
    });

    it('leaves out objects the game may change as it runs (they would make every run different)', () => {
        const live = { count: 0 };
        const before = buildText([['m', moduleOf({ live })]]);
        live.count = 7;
        expect(buildText([['m', moduleOf({ live })]])).toBe(before);
        expect(before).toBe('');
    });

    it('is the same for a checkout with Windows line ends', () => {
        const unix = new Function('a', 'const b = a;\nreturn b;');
        const windows = new Function('a', 'const b = a;\r\nreturn b;');
        expect(buildText([['m', moduleOf({ f: windows })]])).toBe(buildText([['m', moduleOf({ f: unix })]]));
    });

    it('does not depend on the order a module lists its exports in', () => {
        const one = () => 1;
        const two = () => 2;
        expect(buildText([['m', { a: one, b: two }]])).toBe(buildText([['m', { b: two, a: one }]]));
    });

    it('which module a function is in counts too', () => {
        const f = () => 1;
        expect(buildText([['a', moduleOf({ f })]])).not.toBe(buildText([['b', moduleOf({ f })]]));
    });
});
