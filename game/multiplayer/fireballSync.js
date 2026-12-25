// A Firedog's fireballs are its own game's: the other game shows copies, thrown when playback reaches
// the snapshot they were thrown in. One that goes on a hit is sent as [FIREBALL_GONE_EVENT, shot, mask]
// (shot: player.js nextShotId; mask bit i: the throw's fireball i), and its copies go at the same moment.

export const FIREBALL_THROWN_EVENT = 'fb';
export const FIREBALL_GONE_EVENT = 'fbx';

export function isLastingEvent(event) {
    return Array.isArray(event) && event[0] === FIREBALL_GONE_EVENT;
}

const offScreen = (game, fireball) => fireball.x > game.width || fireball.x + fireball.size < 0;

// Once this frame's hits are done, before the gone are taken away. One that flew off needs no word.
export function tellGoneFireballs(game) {
    const me = game.player;
    const particles = game.behindPlayerParticles;
    if (!Array.isArray(me?.netEvents) || !Array.isArray(particles)) return;
    let masks = null;
    for (const fireball of particles) {
        if (!fireball?._isFireball || !fireball.markedForDeletion || fireball.owner !== me) continue;
        if (!Number.isInteger(fireball.shot) || !Number.isInteger(fireball.shotIndex)) continue;
        if (offScreen(game, fireball)) continue;
        masks ??= new Map();
        masks.set(fireball.shot, (masks.get(fireball.shot) ?? 0) | (1 << fireball.shotIndex));
    }
    if (!masks) return;
    for (const [shot, mask] of masks) me.netEvents.push([FIREBALL_GONE_EVENT, shot, mask]);
}

export function removeFireballCopies(game, owner, shot, mask) {
    if (!Number.isInteger(shot) || !Number.isInteger(mask)) return;
    for (const fireball of game.behindPlayerParticles ?? []) {
        if (!fireball?._isFireball || fireball.owner !== owner || fireball.shot !== shot) continue;
        if (Number.isInteger(fireball.shotIndex) && (mask >> fireball.shotIndex) & 1) fireball.markedForDeletion = true;
    }
}
