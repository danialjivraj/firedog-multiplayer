import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as server from '../src/protocol.mjs';

const gameFile = new URL('../../game/multiplayer/net/protocol.js', import.meta.url);
const game = await import(`data:text/javascript,${encodeURIComponent(await readFile(gameFile, 'utf8'))}`);

describe('the game and the server agree', () => {
    for (const name of Object.keys(server)) {
        it(`on ${name}`, () => {
            assert.ok(name in game, `${name} is missing from game/multiplayer/net/protocol.js`);
            if (typeof server[name] === 'function') return;
            assert.deepEqual(game[name], server[name]);
        });
    }

    it('on which close codes are a dropped connection, not a player leaving', () => {
        for (const code of [4000, 1000, 1001, 1005, undefined, null, 'x']) {
            assert.equal(server.isLostCode(code), false, String(code));
            assert.equal(game.isLostCode(code), false, String(code));
        }
        for (const code of [1006, 1011, 4002, 4999]) {
            assert.equal(server.isLostCode(code), true, String(code));
            assert.equal(game.isLostCode(code), true, String(code));
        }
    });

    it("on how a lobby's rules and a game's build are cleaned", () => {
        const rules = [undefined, null, 'x', [], {}, { livesIndex: 4, powerUpIndex: 0, powerDownIndex: 3 },
            { livesIndex: 5, powerUpIndex: 4, powerDownIndex: -1 }, { livesIndex: 1.5 }, { livesIndex: '1' }, { powerDownIndex: 1 }];
        const fallback = { livesIndex: 0, powerUpIndex: 1, powerDownIndex: 2 };
        for (const raw of rules) {
            assert.deepEqual(game.cleanRules(raw), server.cleanRules(raw), JSON.stringify(raw));
            assert.deepEqual(game.cleanRules(raw, fallback), server.cleanRules(raw, fallback), JSON.stringify(raw));
        }
        assert.deepEqual(server.cleanRules({ livesIndex: 4, powerUpIndex: 0, powerDownIndex: 3 }), { livesIndex: 4, powerUpIndex: 0, powerDownIndex: 3 });
        assert.deepEqual(server.cleanRules({ livesIndex: 5 }, fallback), fallback);
        for (const raw of ['abc123', '', 'ABC', 'a b', 'x'.repeat(25), 'x'.repeat(24), 5, null, undefined]) {
            assert.equal(game.cleanBuild(raw), server.cleanBuild(raw), JSON.stringify(raw));
        }
        assert.equal(server.cleanBuild('abc123'), 'abc123');
        assert.equal(server.cleanBuild('ABC'), '');
    });

    it('on how a join code is cleaned', () => {
        const samples = ['K7QF', 'k7qf', ' k7 qf ', 'K7-QF', 'K7Q', 'K7QFX', 'K0QF', 'KOQF', 'K1QF', 'KIQF', '', null, 1234, 'é7QF', 'K7QF'.repeat(5)];
        for (const raw of samples) assert.equal(game.cleanCode(raw), server.cleanCode(raw), JSON.stringify(raw));
        assert.equal(server.cleanCode(' k7 qf '), 'K7QF');
        assert.equal(server.cleanCode('K0QF'), '');
    });

    it('on how names are cleaned', () => {
        for (const raw of ['Dan', '  Ember\n\t Fox ', '', null, 'A very long name for a Firedog player', 'tab\u0007bell', '🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥']) {
            assert.equal(game.cleanName(raw), server.cleanName(raw), JSON.stringify(raw));
        }
        assert.equal(server.cleanName('🔥'.repeat(20)), '🔥'.repeat(16));
    });

    it('on which Firedog messages and looks are let through', () => {
        const samples = [
            null, 1, 'x', [], {}, { t: 1, s: [] }, { t: 1, s: [1, true, null, 'ab'] },
            { t: 1, s: [Infinity] }, { t: 1, s: [{}] }, { t: 1, s: [], e: [['bark']] },
            { t: 1, s: [], e: [[3]] }, { t: 1, s: new Array(97).fill(0) }, { t: NaN, s: [] },
        ];
        for (const sample of samples) {
            assert.equal(game.isPeerMessage(sample), server.isPeerMessage(sample), JSON.stringify(sample));
        }
        const worlds = [null, 1, [], {}, { t: 1 }, { t: '1' }, { t: NaN }, { t: 1, n: [[1, 'e.Goblin', {}]] },
            { t: 1, pad: 'x'.repeat(server.WORLD_MAX_LENGTH) }, { q: 1 }, { q: 1, pad: 'x'.repeat(server.REPORT_MAX_LENGTH) }];
        for (const sample of worlds) {
            assert.equal(game.isWorldMessage(sample), server.isWorldMessage(sample), JSON.stringify(sample).slice(0, 40));
            assert.equal(game.isReportMessage(sample), server.isReportMessage(sample), JSON.stringify(sample).slice(0, 40));
        }
        for (const look of ['', '{}', 'x'.repeat(401), 5, null, { skin: 'x' }]) {
            assert.equal(game.cleanLook(look), server.cleanLook(look), JSON.stringify(look));
        }
    });

    it('on what the map screen takes', () => {
        for (const nodes of ['1000000000', '1111111112', '111', '11111111113', '1111111113', 1111111111, null, '']) {
            assert.equal(game.isNodes(nodes), server.isNodes(nodes), JSON.stringify(nodes));
        }
        for (const node of [0, 9, -1, 10, 2.5, '3', null, NaN]) {
            assert.equal(game.isNode(node), server.isNode(node), String(node));
        }
        const lists = [[], ['1100000000'], ['1100000000', '1110000002'], ['1100000000', 'bad'], ['1111111112', '1111111111']];
        for (const list of lists) {
            for (const index of [0, 1, 2, 9, -1, 10]) {
                assert.equal(game.openToAll(list, index), server.openToAll(list, index), `${list} ${index}`);
            }
        }
    });

    it('a map is open to all only when every player has it open', () => {
        assert.equal(server.openToAll(['1100000000', '1110000002'], 1), true);
        assert.equal(server.openToAll(['1100000000', '1110000002'], 2), false);
        assert.equal(server.openToAll(['1111111112', '1111111111'], 9), false);
        assert.equal(server.openToAll(['1111111111', '1111111111'], 9), true);
        assert.equal(server.openToAll([], 0), false);
        assert.equal(server.openToAll(['1100000000', 'bad'], 0), false);
        assert.equal(server.openToAll(['1100000000'], 10), false);
    });
});
