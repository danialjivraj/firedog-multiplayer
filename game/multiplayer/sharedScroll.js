// One scroll speed for every Firedog on screen: the world goes as fast as the fastest request, a
// slower Firedog drifts back, and once it reaches the left edge the world slows to its speed.
// A Firedog going back, or waiting for its partner, is not carried forward. With one Firedog none of this runs.

export function isSharedScroll(game) {
    return Array.isArray(game?.players) && game.players.length > 1;
}

// On ice a Firedog left alone wobbles by a fraction of a pixel; off the edge by that, it still holds the world.
const LEFT_EDGE_SLACK = 1;

export function computeSharedScrollSpeed(players) {
    let speed = 0;
    for (const p of players) {
        if (p.desiredSpeed > speed) speed = p.desiredSpeed;
    }
    for (const p of players) {
        if (p.x <= LEFT_EDGE_SLACK && p.desiredSpeed < speed) speed = p.desiredSpeed;
    }
    return speed;
}

// Alone, every Firedog asks for 0 while a boss is in full view; a partner's late request must not move it.
export function sharedWorldSpeed(game) {
    return game.isBossVisible ? 0 : computeSharedScrollSpeed(game.players);
}

// The world stands still for a partner at the left edge, while this Firedog would run on.
export function isHeldBackByPartner(game, player) {
    if (!isSharedScroll(game) || game.speed !== 0 || !(player.desiredSpeed > 0)) return false;
    if (game.isBossVisible || game.cabin?.isFullyVisible) return false;
    return game.players.some((p) => p !== player && p.x <= LEFT_EDGE_SLACK && p.desiredSpeed < player.desiredSpeed);
}

// A seated Firedog would hold the world still, and the boss could not walk in.
export function mustRunToBoss(game) {
    const boss = game.boss;
    return isSharedScroll(game) && !!boss?.talkToBoss && !!boss.dialogueBeforeOnce && !game.isBossVisible;
}

// A Firedog played on another machine already drifts there, so it is left alone.
export function applyScrollDrift(players, worldSpeed, dt, screenWidth) {
    let fastest = 0;
    for (const p of players) if (p.desiredSpeed > fastest) fastest = p.desiredSpeed;
    for (const p of players) {
        if (p.isRemote) continue;
        // the one holding the world keeps its place at the edge, whatever it wobbles on ice
        if (p.x <= LEFT_EDGE_SLACK && p.desiredSpeed < fastest && Math.abs(p.speed) < 1) {
            p.x = 0;
            continue;
        }
        let drift = (p.desiredSpeed - worldSpeed) * dt;
        if (drift > 0 && (p.speed < 0 || p.waitingForPartner)) drift = 0;
        if (drift === 0) continue;
        p.x = Math.min(Math.max(p.x + drift, 0), screenWidth - p.width);
    }
}
