import {
    isSharedScroll, computeSharedScrollSpeed, applyScrollDrift, sharedWorldSpeed, isHeldBackByPartner, mustRunToBoss,
} from '../../game/multiplayer/sharedScroll.js';

const SCREEN = 1920;
const firedog = (desiredSpeed, x, speed = 0) => ({ desiredSpeed, x, width: 100, speed });

describe('isSharedScroll', () => {
    it('is off without a game, without players, and with one Firedog', () => {
        expect(isSharedScroll(undefined)).toBe(false);
        expect(isSharedScroll({})).toBe(false);
        expect(isSharedScroll({ players: [firedog(6, 0)] })).toBe(false);
    });

    it('is on with two Firedogs', () => {
        expect(isSharedScroll({ players: [firedog(6, 0), firedog(0, 300)] })).toBe(true);
    });
});

describe('computeSharedScrollSpeed', () => {
    it('follows the fastest request when nobody is at the left edge', () => {
        expect(computeSharedScrollSpeed([firedog(6, 400), firedog(0, 300)])).toBe(6);
        expect(computeSharedScrollSpeed([firedog(6, 400), firedog(12, 300)])).toBe(12);
    });

    it('is 0 when everyone asks for 0', () => {
        expect(computeSharedScrollSpeed([firedog(0, 400), firedog(0, 300)])).toBe(0);
    });

    it('slows to the speed of a slower Firedog pinned at the left edge', () => {
        expect(computeSharedScrollSpeed([firedog(6, 400), firedog(0, 0)])).toBe(0);
        expect(computeSharedScrollSpeed([firedog(12, 400), firedog(6, 0)])).toBe(6);
    });

    it('ignores the leader being at the left edge', () => {
        expect(computeSharedScrollSpeed([firedog(12, 0), firedog(6, 400)])).toBe(12);
    });

    it('still holds the world for a slower Firedog a fraction of a pixel off the left edge (its wobble on ice)', () => {
        expect(computeSharedScrollSpeed([firedog(6, 400), firedog(0, 0.02)])).toBe(0);
        expect(computeSharedScrollSpeed([firedog(6, 400), firedog(0, 5)])).toBe(6);
    });
});

describe('applyScrollDrift', () => {
    it("leaves alone a Firedog played on the other player's machine (it drifts there)", () => {
        const remote = { ...firedog(0, 400), isRemote: true };
        const local = firedog(0, 400);
        applyScrollDrift([local, remote], 6, 2, SCREEN);
        expect([local.x, remote.x]).toEqual([388, 400]);
    });

    it('leaves a Firedog alone when it asks for the world speed', () => {
        const p = firedog(6, 400);
        applyScrollDrift([p], 6, 1, SCREEN);
        expect(p.x).toBe(400);
    });

    it('carries a slower Firedog back by the difference, scaled by dt', () => {
        const p = firedog(0, 400);
        applyScrollDrift([p], 6, 2, SCREEN);
        expect(p.x).toBe(388);
    });

    it('moves a faster Firedog ahead when the world is held back', () => {
        const p = firedog(12, 400);
        applyScrollDrift([p], 6, 1, SCREEN);
        expect(p.x).toBe(406);
    });

    it('does not carry a Firedog forward while it goes back by its own move', () => {
        const back = firedog(12, 400, -17);
        applyScrollDrift([back], 0, 1, SCREEN);
        expect(back.x).toBe(400);
    });

    it('still carries one going back, or forward, back when the world is faster than it asks for', () => {
        const back = firedog(0, 400, -13);
        const ahead = firedog(6, 400, 10);
        applyScrollDrift([back, ahead], 12, 1, SCREEN);
        expect([back.x, ahead.x]).toEqual([388, 394]);
    });

    it('still carries one forward when it goes forward, or stays (rolling where it is)', () => {
        const forward = firedog(12, 400, 10);
        const still = firedog(12, 400, 0);
        applyScrollDrift([forward, still], 0, 1, SCREEN);
        expect([forward.x, still.x]).toEqual([412, 412]);
    });

    it('does not carry a Firedog forward while it waits for its partner', () => {
        const waiting = { ...firedog(6, 400), waitingForPartner: true };
        applyScrollDrift([waiting], 0, 1, SCREEN);
        expect(waiting.x).toBe(400);
    });

    it('still carries a waiting Firedog back when the world goes faster than it asks for', () => {
        const waiting = { ...firedog(6, 400), waitingForPartner: true };
        applyScrollDrift([waiting], 12, 1, SCREEN);
        expect(waiting.x).toBe(394);
    });

    it('keeps the Firedog holding the world at the left edge, whatever it wobbles on ice', () => {
        const holder = firedog(0, 0.02, 0.0003);
        applyScrollDrift([holder, firedog(6, 400)], 0, 1, SCREEN);
        expect(holder.x).toBe(0);
    });

    it('lets a Firedog at the left edge go by its own move, or once it asks for the fastest speed', () => {
        const moving = firedog(0, 0.5, 3);
        applyScrollDrift([moving, firedog(6, 400)], 0, 1, SCREEN);
        expect(moving.x).toBe(0.5);

        const up = firedog(6, 0.5);
        applyScrollDrift([up, firedog(6, 400)], 6, 1, SCREEN);
        expect(up.x).toBe(0.5);
    });

    it('keeps every Firedog on screen', () => {
        const behind = firedog(0, 3);
        const ahead = firedog(12, SCREEN - 102);
        applyScrollDrift([behind, ahead], 6, 1, SCREEN);
        expect(behind.x).toBe(0);
        expect(ahead.x).toBe(SCREEN - 100);
    });
});

describe('sharedWorldSpeed', () => {
    it('is the camera rule while no boss is in full view', () => {
        expect(sharedWorldSpeed({ isBossVisible: false, players: [firedog(6, 400), firedog(0, 300)] })).toBe(6);
        expect(sharedWorldSpeed({ isBossVisible: false, players: [firedog(6, 400), firedog(0, 0)] })).toBe(0);
    });

    it('is 0 while a boss is in full view, whatever a Firedog asks for', () => {
        expect(sharedWorldSpeed({ isBossVisible: true, players: [firedog(6, 400), firedog(12, 300)] })).toBe(0);
    });
});

describe('isHeldBackByPartner', () => {
    const held = (overrides = {}) => {
        const runner = firedog(6, 400);
        const sitter = firedog(0, 0);
        const game = { speed: 0, isBossVisible: false, cabin: { isFullyVisible: false }, players: [runner, sitter], ...overrides };
        return { game, runner, sitter };
    };

    it('is on for a Firedog that would run while the world waits for a partner at the left edge', () => {
        const { game, runner, sitter } = held();
        expect(isHeldBackByPartner(game, runner)).toBe(true);
        expect(isHeldBackByPartner(game, sitter)).toBe(false);
    });

    it('is on for a partner a fraction of a pixel off the left edge (its wobble on ice)', () => {
        const { game, runner, sitter } = held();
        sitter.x = 0.02;
        expect(isHeldBackByPartner(game, runner)).toBe(true);
    });

    it('is off while the world moves, or with nobody at the left edge asking for less', () => {
        const moving = held({ speed: 6 });
        expect(isHeldBackByPartner(moving.game, moving.runner)).toBe(false);

        const ahead = held();
        ahead.sitter.x = 300;
        expect(isHeldBackByPartner(ahead.game, ahead.runner)).toBe(false);

        const same = held();
        same.sitter.desiredSpeed = 6;
        expect(isHeldBackByPartner(same.game, same.runner)).toBe(false);
    });

    it('is off for a Firedog asking for nothing itself', () => {
        const { game, runner } = held();
        runner.desiredSpeed = 0;
        expect(isHeldBackByPartner(game, runner)).toBe(false);
    });

    it('is off with the cabin or a boss in full view (the world stands still there anyway)', () => {
        const cabin = held({ cabin: { isFullyVisible: true } });
        expect(isHeldBackByPartner(cabin.game, cabin.runner)).toBe(false);
        const boss = held({ isBossVisible: true });
        expect(isHeldBackByPartner(boss.game, boss.runner)).toBe(false);
    });

    it('is off with one Firedog', () => {
        const { game, runner } = held();
        game.players = [runner];
        expect(isHeldBackByPartner(game, runner)).toBe(false);
    });
});

describe('mustRunToBoss', () => {
    const approach = (boss = {}, overrides = {}) => ({
        players: [firedog(0, 0), firedog(6, 400)],
        isBossVisible: false,
        boss: { talkToBoss: true, dialogueBeforeOnce: true, ...boss },
        ...overrides,
    });

    it('is on while the boss walks in, before its first talk', () => {
        expect(mustRunToBoss(approach())).toBe(true);
    });

    it('is off once the boss is in full view, after the talk before the fight, or with no boss on its way', () => {
        expect(mustRunToBoss(approach({}, { isBossVisible: true }))).toBe(false);
        expect(mustRunToBoss(approach({ dialogueBeforeOnce: false }))).toBe(false);
        expect(mustRunToBoss(approach({ talkToBoss: false }))).toBe(false);
        expect(mustRunToBoss({ players: [firedog(0, 0), firedog(6, 400)] })).toBe(false);
    });

    it('is off with one Firedog (singleplayer waits for a key, as it always has)', () => {
        expect(mustRunToBoss(approach({}, { players: [firedog(0, 0)] }))).toBe(false);
    });
});

describe('camera rule over time', () => {
    const frame = (players) => {
        const speed = computeSharedScrollSpeed(players);
        applyScrollDrift(players, speed, 1, SCREEN);
        return speed;
    };

    it('a sitting partner drifts to the left edge, then the screen waits while the runner moves ahead', () => {
        const runner = firedog(6, 400);
        const sitter = firedog(0, 300);

        for (let i = 0; i < 50; i++) expect(frame([runner, sitter])).toBe(6);
        expect(sitter.x).toBe(0);
        expect(runner.x).toBe(400);

        for (let i = 0; i < 400; i++) expect(frame([runner, sitter])).toBe(0);
        expect(sitter.x).toBe(0);
        expect(runner.x).toBe(SCREEN - 100);
    });

    it('on ice, a seated Firedog wobbling at the left edge never starts the world', () => {
        const runner = firedog(6, 400);
        const sitter = firedog(0, 0);
        for (let i = 0; i < 200; i++) {
            sitter.speed = 0.0004;
            sitter.x += sitter.speed;
            expect(frame([runner, sitter])).toBe(0);
            expect(sitter.x).toBe(0);
        }
    });

    it('both keep the world speed once they ask for the same speed again', () => {
        const a = firedog(6, 900);
        const b = firedog(6, 0);
        for (let i = 0; i < 10; i++) expect(frame([a, b])).toBe(6);
        expect(a.x).toBe(900);
        expect(b.x).toBe(0);
    });
});
