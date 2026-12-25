import { LobbyRoom, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { FiredogRoom } from './firedogRoom.mjs';
import { LOBBY_ROOM_NAME, MAX_MESSAGE_BYTES, ROOM_NAME } from './protocol.mjs';

// 'lobby' lists the open lobbies live (Colyseus's LobbyRoom); 'firedog' is one lobby for two players.
export function createFiredogServer({ greet = false, gracefullyShutdown = true } = {}) {
    const server = new Server({
        // The host's world is bigger than the WebSocket's default 4 KB.
        transport: new WebSocketTransport({ maxPayload: MAX_MESSAGE_BYTES }),
        greet,
        gracefullyShutdown,
    });

    server.define(LOBBY_ROOM_NAME, LobbyRoom);
    server.define(ROOM_NAME, FiredogRoom).enableRealtimeListing();

    return server;
}
