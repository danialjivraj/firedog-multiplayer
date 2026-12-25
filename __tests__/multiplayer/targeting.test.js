import { pickTarget, playersOf, isPartner, clearHeldKeys, TARGET_SWITCH_MARGIN } from '../../game/multiplayer/targeting.js';

const firedog = (x, y = 300) => ({ x, y, width: 100, height: 90 });
const enemyAt = (x, y = 300) => ({ x, y, width: 100, height: 90 });

describe('playersOf', () => {
    it('returns game.players when the game has the list', () => {
        const players = [firedog(0), firedog(500)];
        expect(playersOf({ players, player: players[0] })).toBe(players);
    });

    it('falls back to game.player for games without the list', () => {
        const player = firedog(0);
        expect(playersOf({ player })).toEqual([player]);
    });
});

describe('pickTarget', () => {
    afterEach(() => jest.restoreAllMocks());

    it('picks the nearest Firedog, centre to centre', () => {
        const left = firedog(100);
        const right = firedog(900);
        expect(pickTarget(enemyAt(1200), [left, right])).toBe(right);
        expect(pickTarget(enemyAt(0), [left, right])).toBe(left);
    });

    it('measures in two dimensions', () => {
        const level = firedog(600, 300);
        const below = firedog(1000, 600);
        expect(pickTarget(enemyAt(1000, 0), [level, below])).toBe(level);
    });

    it('keeps its target until the other Firedog is clearly closer', () => {
        const a = firedog(0);
        const b = firedog(1000);
        const enemy = enemyAt(300);
        expect(pickTarget(enemy, [a, b])).toBe(a);

        enemy.x = 500 + TARGET_SWITCH_MARGIN / 2 - 1;
        expect(pickTarget(enemy, [a, b])).toBe(a);

        enemy.x = 500 + TARGET_SWITCH_MARGIN;
        expect(pickTarget(enemy, [a, b])).toBe(b);

        enemy.x = 500 - TARGET_SWITCH_MARGIN / 2 + 1;
        expect(pickTarget(enemy, [a, b])).toBe(b);
    });

    it('drops a remembered target that is no longer in play (e.g. after a reset)', () => {
        const old = firedog(0);
        const enemy = enemyAt(100);
        expect(pickTarget(enemy, [old, firedog(1500)])).toBe(old);

        const fresh = firedog(1500);
        const freshNear = firedog(200);
        expect(pickTarget(enemy, [fresh, freshNear])).toBe(freshNear);
    });

    it('picks a Firedog at random for an enemy with no position yet', () => {
        const a = firedog(0);
        const b = firedog(1000);
        const unplaced = { width: 100, height: 90 };

        jest.spyOn(Math, 'random').mockReturnValue(0.2);
        expect(pickTarget(unplaced, [a, b])).toBe(a);

        Math.random.mockReturnValue(0.7);
        expect(pickTarget(unplaced, [a, b])).toBe(b);
    });

    it('does not draw random numbers for a placed enemy', () => {
        const spy = jest.spyOn(Math, 'random');
        pickTarget(enemyAt(500), [firedog(0), firedog(1000)]);
        expect(spy).not.toHaveBeenCalled();
    });
});

describe('isPartner', () => {
    it('is true only for a Firedog in game.players other than Player 1', () => {
        const p1 = firedog(0);
        const p2 = firedog(500);
        const game = { player: p1, players: [p1, p2] };

        expect(isPartner(game, p2)).toBe(true);
        expect(isPartner(game, p1)).toBe(false);
        expect(isPartner(game, firedog(900))).toBe(false);
        expect(isPartner({ player: p1 }, p2)).toBe(false);
    });
});

describe('clearHeldKeys', () => {
    it("clears Player 1's keyboard keys for Player 1", () => {
        const p1 = firedog(0);
        const game = { player: p1, players: [p1], input: { keys: ['d', 'w'] } };

        clearHeldKeys(game, p1);

        expect(game.input.keys).toEqual([]);
    });

    it("clears only a partner's own input for a partner, never Player 1's keys", () => {
        const p1 = firedog(0);
        const p2 = { ...firedog(500), localInput: { clear: jest.fn() } };
        const game = { player: p1, players: [p1, p2], input: { keys: ['d'] } };

        clearHeldKeys(game, p2);

        expect(p2.localInput.clear).toHaveBeenCalledTimes(1);
        expect(game.input.keys).toEqual(['d']);
    });

    it('does nothing for a partner without an input of its own', () => {
        const p1 = firedog(0);
        const p2 = firedog(500);
        const game = { player: p1, players: [p1, p2], input: { keys: ['d'] } };

        clearHeldKeys(game, p2);

        expect(game.input.keys).toEqual(['d']);
    });

    it('treats a Firedog in a game without a players list as Player 1', () => {
        const game = { player: firedog(0), input: { keys: ['a'] } };
        clearHeldKeys(game, firedog(100));
        expect(game.input.keys).toEqual([]);
    });
});
