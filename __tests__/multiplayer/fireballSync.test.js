import {
    FIREBALL_GONE_EVENT,
    isLastingEvent,
    removeFireballCopies,
    tellGoneFireballs,
} from '../../game/multiplayer/fireballSync.js';
import { nextShotId, spawnFireballs } from '../../game/entities/player.js';

const makeGame = () => {
    const game = { width: 1920, behindPlayerParticles: [] };
    game.player = { isUnderwater: false, netEvents: [] };
    game.partner = { isUnderwater: false, isRemote: true };
    game.players = [game.player, game.partner];
    return game;
};
const balls = (game) => game.behindPlayerParticles;

describe('fireball throws are numbered', () => {
    it('each throw gets a number never used before on this game; each of its fireballs its place in it', () => {
        const game = makeGame();
        const first = nextShotId(game);
        const second = nextShotId(game);
        expect(second).toBe(first + 1);

        spawnFireballs(game, game.player, 100, 200, 'right', false, first);
        spawnFireballs(game, game.player, 100, 200, 'left', true, second);
        expect(balls(game).map((ball) => [ball.shot, ball.shotIndex])).toEqual([
            [first, 0], ...[0, 1, 2, 3, 4, 5, 6].map((i) => [second, i]),
        ]);
    });

    it('a throw with no number (a game with no partner, an old message) still throws', () => {
        const game = makeGame();
        spawnFireballs(game, game.player, 100, 200, 'right', false);
        expect(balls(game)).toHaveLength(1);
        expect(balls(game)[0].shot).toBeNull();
    });
});

describe('tellGoneFireballs: what the other screen must take away', () => {
    it("tells of this Firedog's fireballs that went on a hit, one event per throw", () => {
        const game = makeGame();
        spawnFireballs(game, game.player, 500, 200, 'right', false, 1);
        spawnFireballs(game, game.player, 500, 200, 'right', true, 2);
        balls(game)[0].markedForDeletion = true;
        balls(game)[1].markedForDeletion = true;
        balls(game)[7].markedForDeletion = true;

        tellGoneFireballs(game);
        expect(game.player.netEvents).toEqual([
            [FIREBALL_GONE_EVENT, 1, 0b1],
            [FIREBALL_GONE_EVENT, 2, 0b1000001],
        ]);
    });

    it('says nothing of the ones still flying, of those gone off the screen, or of the other Firedog\'s copies', () => {
        const game = makeGame();
        spawnFireballs(game, game.player, 500, 200, 'right', false, 1);
        spawnFireballs(game, game.player, 500, 200, 'right', false, 2);
        spawnFireballs(game, game.partner, 500, 200, 'right', false, 1);
        balls(game)[1].markedForDeletion = true;
        balls(game)[1].x = game.width + 5;
        balls(game)[2].markedForDeletion = true;

        tellGoneFireballs(game);
        expect(game.player.netEvents).toEqual([]);

        balls(game)[1].x = -balls(game)[1].size - 1;
        tellGoneFireballs(game);
        expect(game.player.netEvents).toEqual([]);
    });

    it('does nothing with no one to tell (singleplayer: no netEvents)', () => {
        const game = makeGame();
        game.player.netEvents = null;
        spawnFireballs(game, game.player, 500, 200, 'right', false, 1);
        balls(game)[0].markedForDeletion = true;
        expect(() => tellGoneFireballs(game)).not.toThrow();
        expect(() => tellGoneFireballs({ player: null, behindPlayerParticles: [] })).not.toThrow();
    });

    it('a fireball with no number is not told of', () => {
        const game = makeGame();
        spawnFireballs(game, game.player, 500, 200, 'right', false);
        balls(game)[0].markedForDeletion = true;
        tellGoneFireballs(game);
        expect(game.player.netEvents).toEqual([]);
    });
});

describe('removeFireballCopies', () => {
    it("takes away just the told copies of that Firedog's throw", () => {
        const game = makeGame();
        spawnFireballs(game, game.partner, 500, 200, 'right', true, 4);
        spawnFireballs(game, game.partner, 500, 200, 'right', false, 5);
        spawnFireballs(game, game.player, 500, 200, 'right', false, 4);

        removeFireballCopies(game, game.partner, 4, 0b0000110);
        expect(balls(game).map((ball) => !!ball.markedForDeletion)).toEqual([
            false, true, true, false, false, false, false, false, false,
        ]);
    });

    it('ignores what is not a number', () => {
        const game = makeGame();
        spawnFireballs(game, game.partner, 500, 200, 'right', false, 4);
        removeFireballCopies(game, game.partner, '4', 1);
        removeFireballCopies(game, game.partner, 4, null);
        expect(balls(game)[0].markedForDeletion).toBeFalsy();
    });

    it('only the going of a fireball must reach the other game however late', () => {
        expect(isLastingEvent([FIREBALL_GONE_EVENT, 1, 1])).toBe(true);
        expect(isLastingEvent(['fb', 1, 2, 1, 0, 1])).toBe(false);
        expect(isLastingEvent(['bark'])).toBe(false);
        expect(isLastingEvent('fbx')).toBe(false);
    });
});
