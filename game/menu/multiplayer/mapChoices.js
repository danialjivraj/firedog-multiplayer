import {
    DEFAULT_MAP_ID,
    DEFAULT_NODES,
    MAP_IDS,
    NODE_LOCKED,
    NODE_OPEN,
    NODE_SEALED,
    isNodes,
} from '../../multiplayer/net/protocol.js';

// Never sent: a map one player has and the other does not (faded, not played together).
export const NODE_PARTLY = '3';

export function ownMapNodes(game) {
    const forestMap = game.menu?.forestMap;
    if (!forestMap) return DEFAULT_NODES;
    return MAP_IDS.map((mapId, index) => {
        if (!forestMap.ownNodeUnlocked(index)) return NODE_LOCKED;
        if (mapId === 'BonusMap3' && forestMap.ownBonusMap3Sealed()) return NODE_SEALED;
        return NODE_OPEN;
    }).join('');
}

// Every map either has, open only if both have it open, sealed if sealed for either.
export function sharedMapNodes(mine, theirs) {
    if (!isNodes(mine) || !isNodes(theirs)) return isNodes(mine) ? mine : DEFAULT_NODES;
    let out = '';
    for (let index = 0; index < mine.length; index++) {
        const a = mine[index];
        const b = theirs[index];
        if (a === NODE_LOCKED && b === NODE_LOCKED) out += NODE_LOCKED;
        else if (a === NODE_LOCKED || b === NODE_LOCKED) out += NODE_PARTLY;
        else if (a === NODE_OPEN && b === NODE_OPEN) out += NODE_OPEN;
        else out += NODE_SEALED;
    }
    return out;
}

export function hostMapChoices(game) {
    const nodes = ownMapNodes(game);
    const choices = MAP_IDS.filter((_, index) => nodes[index] === NODE_OPEN);
    return choices.length ? choices : [DEFAULT_MAP_ID];
}

export function defaultHostMap(game) {
    const choices = hostMapChoices(game);
    return choices.includes(game.currentMap) ? game.currentMap : choices[0];
}
