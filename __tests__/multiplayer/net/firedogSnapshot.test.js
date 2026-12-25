import { Player } from '../../../game/entities/player.js';
import { PlayerState } from '../../../game/config/constants.js';
import {
    SNAPSHOT_FIELDS,
    STATE_INDEX,
    X_INDEX,
    Y_INDEX,
    applyFiredog,
    encodeFiredog,
} from '../../../game/multiplayer/net/firedogSnapshot.js';
import { PEER_MAX_VALUES, isPeerMessage } from '../../../game/multiplayer/net/protocol.js';

const makeGame = () => ({
    width: 1920, height: 689, groundMargin: 80, speed: 0, normalSpeed: 6,
    particles: [], behindPlayerParticles: [], collisions: [], menu: {}, input: {}, cabin: {},
});

function busyFiredog(game) {
    const p = new Player(game);
    p.currentState = p.states[PlayerState.DASHING];
    SNAPSHOT_FIELDS.forEach((field, i) => {
        p[field] = typeof p[field] === 'boolean' ? !p[field] : 1000 + i + 0.25;
    });
    return p;
}

describe('a Firedog as values', () => {
    it('sends only fields every Firedog has, each a number or a flag', () => {
        const p = new Player(makeGame());
        for (const field of SNAPSHOT_FIELDS) {
            expect([field, typeof p[field]]).toEqual([field, expect.stringMatching(/^(number|boolean)$/)]);
        }
        expect(new Set(SNAPSHOT_FIELDS).size).toBe(SNAPSHOT_FIELDS.length);
    });

    it('starts with the state, and knows where x and y are', () => {
        const p = new Player(makeGame());
        p.currentState = p.states[PlayerState.ROLLING];
        p.x = 321; p.y = 456;
        const values = encodeFiredog(p);
        expect(values[STATE_INDEX]).toBe(PlayerState.ROLLING);
        expect(values[X_INDEX]).toBe(321);
        expect(values[Y_INDEX]).toBe(456);
    });

    it('fits in a message the server passes on', () => {
        const values = encodeFiredog(busyFiredog(makeGame()));
        expect(values.length).toBeLessThanOrEqual(PEER_MAX_VALUES);
        expect(isPeerMessage({ t: 1, s: values })).toBe(true);
    });

    it('puts every field and the state on another Firedog', () => {
        const game = makeGame();
        const sender = busyFiredog(game);
        const receiver = new Player(game);

        applyFiredog(receiver, encodeFiredog(sender));

        expect(receiver.states.indexOf(receiver.currentState)).toBe(PlayerState.DASHING);
        for (const field of SNAPSHOT_FIELDS) expect([field, receiver[field]]).toEqual([field, sender[field]]);
    });

    it('rounds numbers to two decimals', () => {
        const p = new Player(makeGame());
        p.x = 10.123456;
        p.energy = 77.777;
        const values = encodeFiredog(p);
        expect(values[X_INDEX]).toBe(10.12);
        expect(values[1 + SNAPSHOT_FIELDS.indexOf('energy')]).toBe(77.78);
    });

    it('skips values of the wrong kind, and an unknown state', () => {
        const game = makeGame();
        const receiver = new Player(game);
        receiver.currentState = receiver.states[PlayerState.RUNNING];
        const values = encodeFiredog(receiver);
        values[STATE_INDEX] = 99;
        values[X_INDEX] = 'far away';
        values[1 + SNAPSHOT_FIELDS.indexOf('isInvisible')] = 1;
        values[1 + SNAPSHOT_FIELDS.indexOf('lives')] = null;
        receiver.x = 50;
        receiver.lives = 3;

        applyFiredog(receiver, values);

        expect(receiver.states.indexOf(receiver.currentState)).toBe(PlayerState.RUNNING);
        expect(receiver.x).toBe(50);
        expect(receiver.isInvisible).toBe(false);
        expect(receiver.lives).toBe(3);
    });

    it('takes a shorter list (an older sender) without harm', () => {
        const receiver = new Player(makeGame());
        applyFiredog(receiver, [PlayerState.JUMPING, 99]);
        expect(receiver.x).toBe(99);
        expect(receiver.states.indexOf(receiver.currentState)).toBe(PlayerState.JUMPING);
        expect(() => applyFiredog(receiver, 'nonsense')).not.toThrow();
    });
});
