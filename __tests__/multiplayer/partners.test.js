jest.mock('../../game/entities/player.js', () => ({
    Player: jest.fn().mockImplementation((game) => ({
        game,
        x: 0,
        width: 100,
        states: Array.from({ length: 11 }, () => ({ enter: jest.fn() })),
        currentState: null,
        isUnderwater: false,
        isIce: false,
        isSpace: false,
    })),
}));

import { Player } from '../../game/entities/player.js';
import { createPartner, respawnPartners, PARTNER_SPACING } from '../../game/multiplayer/partners.js';
import { PlayerState } from '../../game/config/constants.js';

const makeP1 = (extra = {}) => ({ x: 40, width: 100, isUnderwater: false, isIce: false, isSpace: false, ...extra });

describe('createPartner', () => {
    beforeEach(() => Player.mockClear());

    it('builds a new Player sitting, entered into its first state', () => {
        const game = { player: makeP1() };

        const partner = createPartner(game);

        expect(Player).toHaveBeenCalledWith(game);
        expect(partner.currentState === partner.states[PlayerState.SITTING]).toBe(true);
        expect(partner.states[PlayerState.SITTING].enter).toHaveBeenCalledTimes(1);
    });

    it('stands just ahead of Player 1', () => {
        const game = { player: makeP1({ x: 40, width: 100 }) };
        expect(createPartner(game).x).toBe(40 + 100 + PARTNER_SPACING);
        expect(createPartner(game, { index: 2 }).x).toBe(40 + 2 * (100 + PARTNER_SPACING));
    });

    it.each([
        [{ isUnderwater: true }, { isUnderwater: true, isIce: false, isSpace: false }],
        [{ isIce: true }, { isUnderwater: false, isIce: true, isSpace: false }],
        [{ isSpace: true }, { isUnderwater: false, isIce: false, isSpace: true }],
    ])('takes the map environment from Player 1 (%o)', (p1Env, expected) => {
        const partner = createPartner({ player: makeP1(p1Env) });
        expect({ isUnderwater: partner.isUnderwater, isIce: partner.isIce, isSpace: partner.isSpace }).toEqual(expected);
    });

    it('keeps its controls and name', () => {
        const input = { keys: () => [] };
        const partner = createPartner({ player: makeP1() }, { input, name: 'P2' });
        expect(partner.localInput).toBe(input);
        expect(partner.displayName).toBe('P2');
    });

    it('binds its input to itself, so the input knows which Firedog it moves', () => {
        const input = { keys: () => [] };
        const partner = createPartner({ player: makeP1() }, { input });
        expect(input.player === partner).toBe(true);
    });
});

describe('respawnPartners', () => {
    beforeEach(() => Player.mockClear());

    it('does nothing for a game without a players list', () => {
        const game = { player: makeP1() };
        respawnPartners(game);
        expect(game.players).toBeUndefined();
        expect(Player).not.toHaveBeenCalled();
    });

    it('in singleplayer just puts the new game.player first', () => {
        const fresh = makeP1();
        const game = { player: fresh, players: [makeP1()] };

        respawnPartners(game);

        expect(game.players).toHaveLength(1);
        expect(game.players[0]).toBe(fresh);
        expect(Player).not.toHaveBeenCalled();
    });

    it("keeps the other player's Firedog in online co-op as it is (its own game resets it)", () => {
        const remote = { isRemote: true, displayName: 'Ember', x: 640 };
        const p1 = makeP1({ x: 0 });
        const game = { player: p1, players: [makeP1(), remote] };

        respawnPartners(game);

        expect(game.players[1] === remote).toBe(true);
        expect(remote.x).toBe(640);
        expect(Player).not.toHaveBeenCalled();
    });

    it('gives every partner a fresh Player that keeps its controls and name', () => {
        const input = { keys: () => [] };
        const old = { localInput: input, displayName: 'P2', lives: 0, x: 999 };
        const p1 = makeP1({ x: 0 });
        const game = { player: p1, players: [makeP1(), old] };

        respawnPartners(game);

        expect(game.players).toHaveLength(2);
        expect(game.players[0]).toBe(p1);
        const fresh = game.players[1];
        expect(fresh).not.toBe(old);
        expect(fresh.localInput).toBe(input);
        expect(fresh.displayName).toBe('P2');
        expect(fresh.x).toBe(0 + 100 + PARTNER_SPACING);
    });
});
