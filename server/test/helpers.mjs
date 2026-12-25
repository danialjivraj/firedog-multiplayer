import { Client } from '@colyseus/sdk';
import { createFiredogServer } from '../src/app.mjs';
import { PROTOCOL_VERSION, ROOM_NAME } from '../src/protocol.mjs';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function waitFor(check, what, timeoutMs = 3000) {
    const end = Date.now() + timeoutMs;
    for (;;) {
        const value = check();
        if (value) return value;
        if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
        await sleep(10);
    }
}

export async function startTestServer() {
    const server = createFiredogServer({ gracefullyShutdown: false });
    await server.listen(0);
    const url = `http://localhost:${server.transport.server.address().port}`;
    const rooms = [];

    const track = (room) => {
        rooms.push(room);
        room.received = [];
        room.left = null;
        room.onMessage('*', (type, payload) => room.received.push({ type, payload }));
        room.onLeave((code) => { room.left = code; });
        return room;
    };

    return {
        url,
        client: () => new Client(url),
        host: async (options = {}) => track(await new Client(url).create(ROOM_NAME, { protocol: PROTOCOL_VERSION, name: 'Host', ...options })),
        guest: async (roomId, options = {}) => track(await new Client(url).joinById(roomId, { protocol: PROTOCOL_VERSION, name: 'Guest', ...options })),
        track,
        async cleanUp() {
            for (const room of rooms.splice(0)) {
                if (room.left === null) {
                    try { await room.leave(); } catch { }
                }
            }
        },
        async stop() {
            await server.gracefullyShutdown(false);
        },
    };
}

export const stateOf = (room) => room.state.toJSON();
