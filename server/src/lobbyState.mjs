import { schema, t } from '@colyseus/schema';

export const LobbyPlayer = schema({
    name: t.string(),
    ready: t.boolean(),
    look: t.string(),
    node: t.int8(),
    nodes: t.string(),
    away: t.boolean(), // connection dropped: the seat is kept RECONNECT_SECONDS
}, 'LobbyPlayer');

export const LobbyState = schema({
    phase: t.string(),
    mapId: t.string(),
    hostId: t.string(),
    players: t.map(LobbyPlayer),
    livesIndex: t.int8(),
    powerUpIndex: t.int8(),
    powerDownIndex: t.int8(),
    code: t.string(),
    // how the last map ended, for a player who was away when 'mapScreen' came
    cleared: t.boolean(),
    // the maps begun in this lobby, the one played now included
    round: t.uint16(),
}, 'LobbyState');
