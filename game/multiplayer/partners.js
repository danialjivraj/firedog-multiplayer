// The Firedogs alongside game.player ("partners"). game.players[0] is always game.player; a partner
// is a normal Player, with `localInput` when its keys are on this machine.

import { Player } from '../entities/player.js';
import { PlayerState } from '../config/constants.js';
export const PARTNER_SPACING = 20;

export function createPartner(game, { input = null, name = null, index = 1 } = {}) {
    const p1 = game.player;
    const partner = new Player(game);
    partner.currentState = partner.states[PlayerState.SITTING];
    partner.currentState.enter();

    partner.localInput = input;
    if (input) input.player = partner;
    partner.displayName = name;

    partner.isUnderwater = !!p1?.isUnderwater;
    partner.isIce = !!p1?.isIce;
    partner.isSpace = !!p1?.isSpace;

    if (p1) partner.x = p1.x + index * (p1.width + PARTNER_SPACING);
    return partner;
}

// Call right after game.player has been replaced. The other player's Firedog online (isRemote) is
// kept as it is: its own game resets it.
export function respawnPartners(game) {
    if (!Array.isArray(game.players)) return;
    const partners = game.players.slice(1);
    game.players = [
        game.player,
        ...partners.map((old, i) => old.isRemote
            ? old
            : createPartner(game, { input: old.localInput ?? null, name: old.displayName ?? null, index: i + 1 })),
    ];
}
