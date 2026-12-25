import { MAX_FIREDOG_SCALE, barriersOf, firedogScale, scaleBossHealth, scaledCoins, scaledHeal } from '../../game/multiplayer/balance.js';

const barrier = (lives) => ({
    lives, hitsPerStage: 1, markedForDeletion: false,
    setHitsPerStage(hits) { this.lives = Math.ceil(this.lives * hits / this.hitsPerStage); this.hitsPerStage = hits; },
});

describe('balance: what a run asks of its Firedogs', () => {
    it('is scaled by the Firedogs in the run: 1 alone (singleplayer as it was), 2 together, never more', () => {
        expect(firedogScale({ players: [{}] })).toBe(1);
        expect(firedogScale({ players: [{}, {}] })).toBe(2);
        expect(firedogScale({ players: [{}, {}, {}] })).toBe(MAX_FIREDOG_SCALE);
        expect(MAX_FIREDOG_SCALE).toBe(2);
        for (const game of [{}, null, undefined, { players: null }, { players: [] }]) expect(firedogScale(game)).toBe(1);
    });

    it("coins asked for are the map's for each Firedog", () => {
        expect(scaledCoins({ players: [{}] }, 250)).toBe(250);
        expect(scaledCoins({ players: [{}, {}] }, 250)).toBe(500);
        expect(scaledCoins({ players: [{}, {}] }, 0)).toBe(0);
        expect(scaledCoins({ players: [{}, {}] }, undefined)).toBeUndefined();
    });

    describe("a boss's health", () => {
        it('for two Firedogs: twice the most and twice what it has, its barriers two hits a stage', () => {
            const boss = { maxLives: 125, lives: 125, barrier: barrier(3) };
            scaleBossHealth(boss, 2);
            expect([boss.maxLives, boss.lives, boss.healthScale]).toEqual([250, 250, 2]);
            expect([boss.barrier.lives, boss.barrier.hitsPerStage]).toEqual([6, 2]);
        });

        it("for one again (the dev tool's Player 2 gone mid-fight): the same share of the bar left, rounded up", () => {
            const boss = { maxLives: 125, lives: 125, healingBarrier: barrier(5) };
            scaleBossHealth(boss, 2);
            boss.lives = 101;
            boss.healingBarrier.lives = 7;
            scaleBossHealth(boss, 1);
            expect([boss.maxLives, boss.lives, boss.healthScale]).toEqual([125, 51, 1]);
            expect([boss.healingBarrier.lives, boss.healingBarrier.hitsPerStage]).toEqual([4, 1]);
        });

        it('at the scale it has already: nothing changes (it is kept in step every frame)', () => {
            const boss = { maxLives: 125, lives: 90 };
            scaleBossHealth(boss, 1);
            expect(boss).toEqual({ maxLives: 125, lives: 90 });
            scaleBossHealth(boss, 2);
            scaleBossHealth(boss, 2);
            expect([boss.maxLives, boss.lives]).toEqual([250, 180]);
        });

        it('beaten stays beaten, and a barrier gone is left alone', () => {
            const gone = barrier(2);
            gone.markedForDeletion = true;
            const boss = { maxLives: 125, lives: 0, barrier: gone };
            scaleBossHealth(boss, 2);
            expect([boss.maxLives, boss.lives]).toEqual([250, 0]);
            const overkilled = { maxLives: 250, lives: -3, healthScale: 2 };
            scaleBossHealth(overkilled, 1);
            expect([overkilled.maxLives, overkilled.lives]).toEqual([125, -3]);
            expect(gone.lives).toBe(2);
            expect(barriersOf(boss)).toEqual([]);
            expect(() => scaleBossHealth(null, 2)).not.toThrow();
        });

        it('heals as big a share of its health as alone', () => {
            expect(scaledHeal({}, 3)).toBe(3);
            expect(scaledHeal({ healthScale: 1 }, 3)).toBe(3);
            expect(scaledHeal({ healthScale: 2 }, 3)).toBe(6);
            expect(scaledHeal(null, 2)).toBe(2);
        });
    });
});
