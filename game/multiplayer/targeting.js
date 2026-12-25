// With two Firedogs an enemy aims at the nearest, and sticks with it until the other is clearly
// closer, so one halfway between them does not flick its aim every frame.

export const TARGET_SWITCH_MARGIN = 120;

// A WeakMap, so enemies carry no reference to a Player of their own.
const currentTargets = new WeakMap();

export function playersOf(game) {
    return game.players ?? [game.player];
}

export function isPartner(game, player) {
    return player !== game.player && Array.isArray(game.players) && game.players.includes(player);
}

// Player 1's are the InputHandler's; a partner's are its own input's, so one never wipes the other's.
export function clearHeldKeys(game, player) {
    if (isPartner(game, player)) {
        player.localInput?.clear?.();
        return;
    }
    game.input.keys = [];
}

const centreDistance = (enemy, ex, ey, player) =>
    Math.hypot(player.x + player.width / 2 - ex, player.y + player.height / 2 - ey);

export function pickTarget(enemy, players) {
    const ex = enemy.x + (enemy.width || 0) / 2;
    const ey = enemy.y + (enemy.height || 0) / 2;

    if (!Number.isFinite(ex) || !Number.isFinite(ey)) {
        return players[Math.floor(Math.random() * players.length)];
    }

    let nearest = players[0];
    let nearestDistance = Infinity;
    for (const p of players) {
        const d = centreDistance(enemy, ex, ey, p);
        if (d < nearestDistance) {
            nearest = p;
            nearestDistance = d;
        }
    }

    const current = currentTargets.get(enemy);
    if (current && current !== nearest && players.includes(current) &&
        centreDistance(enemy, ex, ey, current) - nearestDistance < TARGET_SWITCH_MARGIN) {
        return current;
    }

    currentTargets.set(enemy, nearest);
    return nearest;
}
