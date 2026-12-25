import { PROTOCOL_VERSION } from '../../../game/multiplayer/net/protocol.js';

export class FakeRoom {
    constructor(roomId = 'room1', sessionId = 'me') {
        this.roomId = roomId;
        this.sessionId = sessionId;
        this.sent = [];
        this.handlers = {};
        this.stateListeners = [];
        this.leaveListeners = [];
        this.dropListeners = [];
        this.reconnectListeners = [];
        this.reconnection = { enabled: true, maxRetries: 15 };
        this.leave = jest.fn(async () => { this.serverLeave(4000); return 4000; });
        this.connection = {
            transport: { ws: { readyState: 1 } },
            close: jest.fn((code) => this.serverDrops(code)),
        };
    }
    onMessage(type, cb) { (this.handlers[type] ||= []).push(cb); return () => {}; }
    onStateChange(cb) { this.stateListeners.push(cb); }
    onLeave(cb) { this.leaveListeners.push(cb); }
    onDrop(cb) { this.dropListeners.push(cb); }
    onReconnect(cb) { this.reconnectListeners.push(cb); }
    send(type, payload) { this.sent.push([type, payload]); }
    serverSends(type, payload) { for (const cb of this.handlers[type] ?? []) cb(payload); }
    serverState(json) { for (const cb of this.stateListeners) cb({ toJSON: () => json }); }
    serverLeave(code) { for (const cb of this.leaveListeners) cb(code); }
    serverDrops(code = 1006) {
        for (const cb of this.dropListeners) cb(code);
        if (this.reconnection.enabled) this.connection.transport.ws = { readyState: 0 };
        else this.serverLeave(code);
    }
    attemptOpens() { this.connection.transport.ws.readyState = 1; }
    serverReconnects() {
        this.connection.transport.ws = { readyState: 1 };
        for (const cb of this.reconnectListeners) cb();
    }
}

export function makeSdk() {
    const sdk = { watch: new FakeRoom('lobbyWatch', 'w'), next: new FakeRoom(), clients: [] };
    sdk.Client = jest.fn(function Client(url) {
        this.url = url;
        this.joinOrCreate = jest.fn(async () => sdk.watch);
        this.create = jest.fn(async () => sdk.next);
        this.joinById = jest.fn(async () => sdk.next);
        sdk.clients.push(this);
    });
    return sdk;
}

export const listing = (roomId, extra = {}, meta = {}) => ({
    roomId,
    clients: 1,
    maxClients: 2,
    locked: false,
    metadata: { protocol: PROTOCOL_VERSION, build: '', hostName: 'Dan', phase: 'lobby', rules: { livesIndex: 2, powerUpIndex: 2, powerDownIndex: 2 }, ...meta },
    ...extra,
});

export const lobbyState = (players, extra = {}) => ({
    phase: 'lobby', mapId: 'Map1', hostId: 'host', players, livesIndex: 2, powerUpIndex: 2, powerDownIndex: 2, ...extra,
});
