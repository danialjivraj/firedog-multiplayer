// Co-op balance: what a run asks of its Firedogs, scaled by how many there are, so it asks as much of
// each as of one alone: enemy spawns and caps, boss health, healing and barrier hits, and the coins
// for Penguini and a boss's gate. Items are not scaled. One Firedog scales by 1: singleplayer is unchanged.

export const MAX_FIREDOG_SCALE = 2;

export function firedogScale(game) {
    const players = game?.players;
    const count = Array.isArray(players) ? players.length : 1;
    return Math.min(MAX_FIREDOG_SCALE, Math.max(1, count));
}

export function scaledCoins(game, coins) {
    return Number.isFinite(coins) ? coins * firedogScale(game) : coins;
}

// What the boss has left keeps its share (rounded up), so the fight goes on from the same point of the bar.
export function scaleBossHealth(boss, scale) {
    if (!boss) return;
    const from = boss.healthScale ?? 1;
    if (from === scale) return;
    const ratio = scale / from;
    if (Number.isFinite(boss.maxLives)) boss.maxLives *= ratio;
    if (Number.isFinite(boss.lives) && boss.lives > 0) boss.lives = Math.ceil(boss.lives * ratio);
    boss.healthScale = scale;
    for (const barrier of barriersOf(boss)) barrier.setHitsPerStage?.(scale);
}

export function barriersOf(boss) {
    return [boss?.barrier, boss?.healingBarrier].filter((barrier) => barrier && !barrier.markedForDeletion);
}

export function scaledHeal(boss, amount) {
    return amount * (boss?.healthScale ?? 1);
}
