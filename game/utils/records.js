// Runs played alone and online are kept apart: game.records and game.coopRecords.

export const RECORD_MAPS = Object.freeze([
    'Map1', 'Map2', 'Map3', 'Map4', 'Map5', 'Map6', 'Map7',
    'BonusMap1', 'BonusMap2', 'BonusMap3',
]);

export function emptyRecords() {
    const records = {};
    for (const map of RECORD_MAPS) records[map] = { clearMs: null, bossMs: null };
    return records;
}

// The co-op ones if this run was played with the other player, even for a while.
export function recordsOf(game) {
    return game.coop?.sharedRun ? game.coopRecords : game.records;
}

export function newRecordText(game) {
    return game.coop?.sharedRun ? 'NEW CO-OP RECORD!' : 'NEW RECORD!';
}
