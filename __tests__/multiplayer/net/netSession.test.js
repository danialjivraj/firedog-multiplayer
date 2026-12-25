import {
    NetSession, NetStatus, ClosedReason, LEAVE_WAIT_MS, describeNetError,
    ATTEMPT_MS, DEAD_MS, QUIET_MS, RECONNECTING_GIVE_UP_MS,
} from '../../../game/multiplayer/net/netSession.js';
import { loadColyseus } from '../../../game/multiplayer/net/colyseusSdk.js';
import {
    CLOSE_DROPPED,
    CLOSE_HOST_LEFT,
    CLOSE_HOST_LOST,
    CLOSE_KICKED,
    CLOSING_MESSAGE,
    CODE_MESSAGE,
    DROP_MESSAGE,
    ERROR_TOO_MANY_CODES,
    ERROR_WRONG_CODE,
    ERROR_WRONG_VERSION,
    KICK_MESSAGE,
    LOBBY_ROOM_NAME,
    PEER_MESSAGE,
    PING_MESSAGE,
    PLAYER_LOST_MESSAGE,
    PONG_MESSAGE,
    RECONNECT_SECONDS,
    REPORT_MESSAGE,
    WORLD_MESSAGE,
    PROTOCOL_VERSION,
    ROOM_NAME,
    RULES_MESSAGE,
    DEFAULT_RULES,
} from '../../../game/multiplayer/net/protocol.js';

import { FakeRoom, makeSdk, listing, lobbyState } from './fakeColyseus.js';

const URL_ = 'http://localhost:2567';

async function connected({ build, now } = {}) {
    const sdk = makeSdk();
    const session = new NetSession({ loadSdk: async () => sdk, ...(build ? { build } : {}), ...(now ? { now } : {}) });
    const events = [];
    session.onChange((event) => events.push(event));
    await session.connect(URL_);
    return { sdk, session, events };
}

describe('NetSession: connecting', () => {
    it("loads the SDK and follows the server's Firedog lobbies (of every version: see the list)", async () => {
        const { sdk, session, events } = await connected();

        expect(sdk.Client).toHaveBeenCalledWith(URL_);
        expect(sdk.clients[0].joinOrCreate).toHaveBeenCalledWith(LOBBY_ROOM_NAME, { filter: { name: ROOM_NAME } });
        expect(session.status).toBe(NetStatus.ONLINE);
        expect(session.isOnline).toBe(true);
        expect(session.error).toBeNull();
        expect(events).toContain('status');
    });

    it('connecting again to the same server reuses the connection', async () => {
        const { sdk, session } = await connected();
        await session.connect(URL_);
        expect(sdk.Client).toHaveBeenCalledTimes(1);
    });

    it('two connects at once make one connection', async () => {
        const sdk = makeSdk();
        const session = new NetSession({ loadSdk: async () => sdk });
        await Promise.all([session.connect(URL_), session.connect(URL_)]);
        expect(sdk.Client).toHaveBeenCalledTimes(1);
    });

    it('says when the server cannot be reached', async () => {
        const sdk = makeSdk();
        sdk.Client = jest.fn(function Client() { this.joinOrCreate = jest.fn(async () => { throw new TypeError('Failed to fetch'); }); });
        const session = new NetSession({ loadSdk: async () => sdk });

        expect(await session.connect(URL_)).toBe(false);

        expect(session.status).toBe(NetStatus.FAILED);
        expect(session.error).toBe(`Can't reach the server at ${URL_}.`);
    });

    it('says so when the SDK itself fails to load', async () => {
        const session = new NetSession({ loadSdk: async () => { throw new Error('The Colyseus SDK did not load.'); } });
        expect(await session.connect(URL_)).toBe(false);
        expect(session.status).toBe(NetStatus.FAILED);
    });

    it('notices when the server goes away', async () => {
        const { sdk, session } = await connected();
        sdk.watch.serverSends('rooms', [listing('a')]);

        sdk.watch.serverLeave(1006);

        expect(session.status).toBe(NetStatus.FAILED);
        expect(session.error).toMatch(/Lost the connection/);
        expect(session.lobbies).toEqual([]);
    });

    it("turns off the SDK's own reconnecting of the lobby list: a drop is told at once", async () => {
        const { sdk } = await connected();
        expect(sdk.watch.reconnection.enabled).toBe(false);
    });

    it('disconnecting while still connecting calls the attempt off', async () => {
        const sdk = makeSdk();
        let answer;
        sdk.Client = jest.fn(function Client() {
            this.joinOrCreate = jest.fn(() => new Promise((resolve) => { answer = resolve; }));
        });
        const session = new NetSession({ loadSdk: async () => sdk });

        const attempt = session.connect(URL_);
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(session.status).toBe(NetStatus.CONNECTING);

        await session.disconnect();
        answer(sdk.watch);

        expect(await attempt).toBe(false);
        expect(sdk.watch.leave).toHaveBeenCalled();
        expect(session.status).toBe(NetStatus.OFFLINE);
        expect(session.client).toBeNull();
        expect(session.lobbyWatch).toBeNull();
    });

    it('connecting after a called-off attempt starts a fresh one', async () => {
        const sdk = makeSdk();
        const session = new NetSession({ loadSdk: async () => sdk });

        const first = session.connect(URL_);
        await session.disconnect();
        const second = session.connect(URL_);

        expect(second).not.toBe(first);
        expect(await first).toBe(false);
        expect(await second).toBe(true);
        expect(session.status).toBe(NetStatus.ONLINE);
    });

    it('a newer connect to another server wins over an older one still on its way', async () => {
        const sdk = makeSdk();
        const watches = { a: new FakeRoom('watchA', 'w'), b: new FakeRoom('watchB', 'w') };
        const answers = {};
        sdk.Client = jest.fn(function Client(url) {
            const key = url.includes('a.example') ? 'a' : 'b';
            this.joinOrCreate = jest.fn(() => new Promise((resolve) => { answers[key] = () => resolve(watches[key]); }));
        });
        const session = new NetSession({ loadSdk: async () => sdk });

        const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
        const toA = session.connect('http://a.example');
        await tick();
        const toB = session.connect('http://b.example');
        await tick();
        answers.b();
        await toB;
        answers.a();

        expect(await toA).toBe(false);
        expect(await toB).toBe(true);
        expect(session.serverUrl).toBe('http://b.example');
        expect(session.lobbyWatch).toBe(watches.b);
        expect(watches.a.leave).toHaveBeenCalled();
    });

    it('disconnect leaves the lobby and the server', async () => {
        const { sdk, session } = await connected();
        await session.createLobby({ name: 'Dan' });

        await session.disconnect();

        expect(sdk.next.leave).toHaveBeenCalled();
        expect(sdk.watch.leave).toHaveBeenCalled();
        expect(session.status).toBe(NetStatus.OFFLINE);
        expect(session.inLobby).toBe(false);
    });
});

describe('NetSession: the list of lobbies', () => {
    it("lists the open lobbies that have room, with the host's rules; one on another version is listed as such", async () => {
        const { sdk, session } = await connected({ build: () => 'b7' });
        const rules = { livesIndex: 0, powerUpIndex: 3, powerDownIndex: 1 };

        sdk.watch.serverSends('rooms', [
            listing('open', {}, { build: 'b7', rules }),
            listing('otherVersion', {}, { build: 'b7', protocol: PROTOCOL_VERSION + 1 }),
            listing('otherBuild', {}, { build: 'b8' }),
            listing('noRules', {}, { build: 'b7', rules: undefined }),
            listing('started', {}, { build: 'b7', phase: 'playing' }),
            listing('full', { clients: 2 }, { build: 'b7' }),
            listing('locked', { locked: true }, { build: 'b7' }),
            listing('empty', { clients: 0 }, { build: 'b7' }),
            listing('nameless', {}, { build: 'b7', hostName: '' }),
            listing('withCode', {}, { build: 'b7', code: true }),
            listing('oddCode', {}, { build: 'b7', code: 'K7QF' }),
        ]);

        expect(session.lobbies).toEqual([
            { roomId: 'open', hostName: 'Dan', rules, compatible: true, code: false, players: 1, maxPlayers: 2 },
            { roomId: 'otherVersion', hostName: 'Dan', rules: DEFAULT_RULES, compatible: false, code: false, players: 1, maxPlayers: 2 },
            { roomId: 'otherBuild', hostName: 'Dan', rules: DEFAULT_RULES, compatible: false, code: false, players: 1, maxPlayers: 2 },
            { roomId: 'noRules', hostName: 'Dan', rules: DEFAULT_RULES, compatible: true, code: false, players: 1, maxPlayers: 2 },
            { roomId: 'withCode', hostName: 'Dan', rules: DEFAULT_RULES, compatible: true, code: true, players: 1, maxPlayers: 2 },
            { roomId: 'oddCode', hostName: 'Dan', rules: DEFAULT_RULES, compatible: true, code: false, players: 1, maxPlayers: 2 },
        ]);
    });

    it('follows lobbies opening, changing and closing', async () => {
        const { sdk, session, events } = await connected();
        sdk.watch.serverSends('rooms', []);

        sdk.watch.serverSends('+', ['a', listing('a')]);
        sdk.watch.serverSends('+', ['b', listing('b', {}, { hostName: 'Ember' })]);
        expect(session.lobbies.map((l) => l.roomId)).toEqual(['a', 'b']);

        sdk.watch.serverSends('+', ['a', listing('a', {}, { rules: { livesIndex: 4, powerUpIndex: 2, powerDownIndex: 2 } })]);
        expect(session.lobbies[0].rules.livesIndex).toBe(4);

        sdk.watch.serverSends('+', ['b', listing('b', { clients: 2 })]);
        sdk.watch.serverSends('-', 'a');
        expect(session.lobbies).toEqual([]);
        expect(events).toContain('lobbies');
    });

    it("leaves out this player's own lobby", async () => {
        const { sdk, session } = await connected();
        await session.createLobby({ name: 'Dan' });

        sdk.watch.serverSends('rooms', [listing('room1'), listing('other')]);

        expect(session.lobbies.map((l) => l.roomId)).toEqual(['other']);
    });
});

describe('NetSession: being in a lobby', () => {
    it('creating a lobby asks for it on this version and build, with the name, map, look, maps and rules', async () => {
        const { sdk, session } = await connected({ build: () => 'b7' });
        const rules = { livesIndex: 4, powerUpIndex: 0, powerDownIndex: 3 };

        expect(await session.createLobby({ name: 'Dan', mapId: 'Map4', look: '{"skin":"shinySkin"}', nodes: '1111000000', rules })).toBe(true);

        expect(sdk.clients[0].create).toHaveBeenCalledWith(ROOM_NAME, {
            protocol: PROTOCOL_VERSION, build: 'b7', name: 'Dan', mapId: 'Map4', look: '{"skin":"shinySkin"}', nodes: '1111000000', rules, code: false,
        });
        expect(session.inLobby).toBe(true);
    });

    it('a lobby can be created with a join code from the start (only for true)', async () => {
        const { sdk, session } = await connected();
        await session.createLobby({ name: 'Dan', code: true });
        expect(sdk.clients[0].create.mock.calls[0][1].code).toBe(true);
        const other = await connected();
        await other.session.createLobby({ name: 'Dan', code: 'yes' });
        expect(other.sdk.clients[0].create.mock.calls[0][1].code).toBe(false);
    });

    it('a lobby created without rules has the default ones', async () => {
        const { sdk, session } = await connected();
        await session.createLobby({ name: 'Dan' });
        expect(sdk.clients[0].create.mock.calls[0][1].rules).toEqual(DEFAULT_RULES);
    });

    it('joining asks for that lobby on this version and build, with the name, look and maps (Map 1 alone if none)', async () => {
        const { sdk, session } = await connected({ build: () => 'b7' });

        expect(await session.joinLobby('abc', { name: 'Ember' })).toBe(true);

        expect(sdk.clients[0].joinById).toHaveBeenCalledWith('abc', { protocol: PROTOCOL_VERSION, build: 'b7', name: 'Ember', look: '', nodes: '1000000000', code: '' });
    });

    it('joining a lobby with a code sends it as the server takes it (capitals, no spaces), or none if it cannot be one', async () => {
        const { sdk, session } = await connected();
        await session.joinLobby('abc', { name: 'Ember', code: ' k7 qf ' });
        expect(sdk.clients[0].joinById.mock.calls[0][1].code).toBe('K7QF');
        const other = await connected();
        await other.session.joinLobby('abc', { name: 'Ember', code: 'K0QF' });
        expect(other.sdk.clients[0].joinById.mock.calls[0][1].code).toBe('');
    });

    it("this game's build is sent as the server takes it, or none if it cannot be made", async () => {
        expect((await connected({ build: () => 'NOT ok' })).session.build).toBe('');
        expect((await connected({ build: () => { throw new Error('no'); } })).session.build).toBe('');
        expect((await connected()).session.build).toBe('');
    });

    it('shows the lobby host first, with who is who and who is ready', async () => {
        const { sdk, session, events } = await connected();
        sdk.next = new FakeRoom('room1', 'guest');
        await session.joinLobby('room1', { name: 'Ember' });

        sdk.next.serverState(lobbyState({
            guest: { name: 'Ember', ready: false },
            host: { name: 'Dan', ready: true, look: '{"skin":"shinySkin"}' },
        }, { mapId: 'Map3' }));

        expect(session.lobby).toEqual({
            roomId: 'room1',
            phase: 'lobby',
            mapId: 'Map3',
            rules: DEFAULT_RULES,
            code: '',
            isHost: false,
            cleared: false,
            round: 0,
            players: [
                { id: 'host', name: 'Dan', ready: true, look: '{"skin":"shinySkin"}', node: 0, nodes: '1000000000', away: false, isHost: true, isMe: false },
                { id: 'guest', name: 'Ember', ready: false, look: '', node: 0, nodes: '1000000000', away: false, isHost: false, isMe: true },
            ],
            me: { id: 'guest', name: 'Ember', ready: false, look: '', node: 0, nodes: '1000000000', away: false, isHost: false, isMe: true },
            partner: { id: 'host', name: 'Dan', ready: true, look: '{"skin":"shinySkin"}', node: 0, nodes: '1000000000', away: false, isHost: true, isMe: false },
            canStart: false,
        });
        expect(events).toContain('lobby');
    });

    it("shows the lobby's rules as the server has them", async () => {
        const { sdk, session } = await connected();
        sdk.next = new FakeRoom('room1', 'guest');
        await session.joinLobby('room1', { name: 'Ember' });
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { livesIndex: 4, powerUpIndex: 0, powerDownIndex: 9 }));
        expect(session.lobby.rules).toEqual({ livesIndex: 4, powerUpIndex: 0, powerDownIndex: 2 });
    });

    it('the host changes the rules in the lobby (whole and cleaned); the guest cannot, nor anyone once started', async () => {
        const { sdk, session } = await connected();
        const room = new FakeRoom('room1', 'host');
        sdk.next = room;
        await session.createLobby({ name: 'Dan' });
        room.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { livesIndex: 1, powerUpIndex: 1, powerDownIndex: 1 }));

        expect(session.setRules({ livesIndex: 3, powerUpIndex: 7 })).toBe(true);
        expect(room.sent.filter(([type]) => type === RULES_MESSAGE)).toEqual([
            [RULES_MESSAGE, { livesIndex: 3, powerUpIndex: 1, powerDownIndex: 1 }],
        ]);

        room.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { phase: 'map' }));
        expect(session.setRules({ livesIndex: 0 })).toBe(false);

        const guest = await connected();
        guest.sdk.next = new FakeRoom('room1', 'guest');
        await guest.session.joinLobby('room1', { name: 'Ember' });
        guest.sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Ember', ready: false } }));
        expect(guest.session.setRules({ livesIndex: 0 })).toBe(false);
        expect(guest.sdk.next.sent.filter(([type]) => type === RULES_MESSAGE)).toEqual([]);
    });

    it("shows the lobby's join code as the server has it ('' for none)", async () => {
        const { sdk, session } = await connected();
        sdk.next = new FakeRoom('room1', 'guest');
        await session.joinLobby('room1', { name: 'Ember', code: 'K7QF' });
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { code: 'K7QF' }));
        expect(session.lobby.code).toBe('K7QF');
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { code: 7 }));
        expect(session.lobby.code).toBe('');
    });

    it('the host turns the join code on and off, in the lobby only; the guest cannot', async () => {
        const { sdk, session } = await connected();
        const room = new FakeRoom('room1', 'host');
        sdk.next = room;
        await session.createLobby({ name: 'Dan' });
        expect(session.setCode(true)).toBe(false);
        room.serverState(lobbyState({ host: { name: 'Dan', ready: true } }));
        expect(session.setCode(true)).toBe(true);
        expect(session.setCode(false)).toBe(true);
        expect(session.setCode('yes')).toBe(true);
        expect(room.sent.filter(([type]) => type === CODE_MESSAGE)).toEqual([[CODE_MESSAGE, true], [CODE_MESSAGE, false], [CODE_MESSAGE, false]]);
        room.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { phase: 'map' }));
        expect(session.setCode(true)).toBe(false);

        const guest = await connected();
        guest.sdk.next = new FakeRoom('room1', 'guest');
        await guest.session.joinLobby('room1', { name: 'Ember' });
        guest.sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Ember', ready: false } }));
        expect(guest.session.setCode(true)).toBe(false);
        expect(guest.sdk.next.sent.filter(([type]) => type === CODE_MESSAGE)).toEqual([]);
    });

    it('the host takes the guest out, in the lobby, once there is one; the guest cannot', async () => {
        const { sdk, session } = await connected();
        const room = new FakeRoom('room1', 'host');
        sdk.next = room;
        await session.createLobby({ name: 'Dan' });
        room.serverState(lobbyState({ host: { name: 'Dan', ready: true } }));
        expect(session.kick()).toBe(false);
        room.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Ember', ready: false } }));
        expect(session.kick()).toBe(true);
        expect(room.sent.filter(([type]) => type === KICK_MESSAGE)).toEqual([[KICK_MESSAGE, undefined]]);
        room.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Ember', ready: true } }, { phase: 'map' }));
        expect(session.kick()).toBe(false);

        const guest = await connected();
        guest.sdk.next = new FakeRoom('room1', 'guest');
        await guest.session.joinLobby('room1', { name: 'Ember' });
        guest.sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Ember', ready: false } }));
        expect(guest.session.kick()).toBe(false);
        expect(guest.sdk.next.sent.filter(([type]) => type === KICK_MESSAGE)).toEqual([]);
    });

    it("the host's game takes a guest it no longer hears from out (drop): only while a map is played, only with a guest, only the host", async () => {
        const { sdk, session } = await connected();
        const room = new FakeRoom('room1', 'host');
        sdk.next = room;
        await session.createLobby({ name: 'Dan' });
        const both = (phase) => lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Ember', ready: true } }, { phase });
        room.serverState(both('map'));
        expect(session.drop()).toBe(false);
        room.serverState(lobbyState({ host: { name: 'Dan', ready: true } }, { phase: 'playing' }));
        expect(session.drop()).toBe(false);
        room.serverState(both('playing'));
        expect(session.drop()).toBe(true);
        expect(room.sent.filter(([type]) => type === DROP_MESSAGE)).toEqual([[DROP_MESSAGE, undefined]]);

        const guest = await connected();
        guest.sdk.next = new FakeRoom('room1', 'guest');
        await guest.session.joinLobby('room1', { name: 'Ember' });
        guest.sdk.next.serverState(both('playing'));
        expect(guest.session.drop()).toBe(false);
        expect(guest.sdk.next.sent.filter(([type]) => type === DROP_MESSAGE)).toEqual([]);
    });

    it('only the host can start, once the guest is in and ready', async () => {
        const { sdk, session } = await connected();
        sdk.next = new FakeRoom('room1', 'host');
        await session.createLobby({ name: 'Dan' });

        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true } }));
        expect(session.lobby.canStart).toBe(false);

        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Ember', ready: false } }));
        expect(session.lobby.canStart).toBe(false);
        session.start();
        expect(sdk.next.sent).toEqual([]);

        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Ember', ready: true } }));
        expect(session.lobby.canStart).toBe(true);
        session.start();
        expect(sdk.next.sent).toEqual([['start', undefined]]);

        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Ember', ready: true } }, { phase: 'playing' }));
        expect(session.lobby.canStart).toBe(false);
    });

    it('a guest never can start', async () => {
        const { sdk, session } = await connected();
        sdk.next = new FakeRoom('room1', 'guest');
        await session.joinLobby('room1', { name: 'Ember' });
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true }, guest: { name: 'Ember', ready: true } }));

        expect(session.lobby.canStart).toBe(false);
    });

    it('sends ready (true only for true)', async () => {
        const { sdk, session } = await connected();
        await session.createLobby({ name: 'Dan' });

        session.setReady(true);
        session.setReady('yes');

        expect(sdk.next.sent).toEqual([['ready', true], ['ready', false]]);
    });

    it('passes on the start of the game (both to the map screen)', async () => {
        const { sdk, session, events } = await connected();
        await session.createLobby({ name: 'Dan' });

        sdk.next.serverSends('start', {});

        expect(session.startInfo).toEqual({});
        expect(events).toContain('start');
    });

    it("on the map screen: sends this player's cursor, their maps, the host's pick and the way back", async () => {
        const { sdk, session } = await connected();
        await session.createLobby({ name: 'Dan' });

        session.pointAt(4);
        session.pointAt(12);
        session.pointAt('4');
        session.setNodes('1100000002');
        session.setNodes('11');
        session.play('Map2');
        session.backToMapScreen({ cleared: true });
        session.backToMapScreen();

        expect(sdk.next.sent).toEqual([
            ['node', 4], ['nodes', '1100000002'], ['play', 'Map2'],
            ['mapScreen', { cleared: true }], ['mapScreen', { cleared: false }],
        ]);
    });

    it("shows each player's cursor and maps (Map 1 alone if not well formed)", async () => {
        const { sdk, session } = await connected();
        sdk.next = new FakeRoom('room1', 'host');
        await session.createLobby({ name: 'Dan' });
        sdk.next.serverState(lobbyState({
            host: { name: 'Dan', ready: true, node: 3, nodes: '1111000000' },
            guest: { name: 'Ember', ready: true, node: 'x', nodes: 'junk' },
        }, { phase: 'map' }));
        expect([session.lobby.me.node, session.lobby.partner.node]).toEqual([3, 0]);
        expect([session.lobby.me.nodes, session.lobby.partner.nodes]).toEqual(['1111000000', '1000000000']);
    });

    it("passes on the host's pick and the way back to the map screen", async () => {
        const { sdk, session, events } = await connected();
        await session.createLobby({ name: 'Dan' });
        sdk.next.serverSends('start', {});

        sdk.next.serverSends('play', { mapId: 'Map4', round: 3 });
        expect(session.playInfo).toEqual({ mapId: 'Map4', round: 3 });
        sdk.next.serverSends('mapScreen', { cleared: true });
        expect(session.mapScreenInfo).toEqual({ cleared: true });
        sdk.next.serverSends('mapScreen', null);
        expect(session.mapScreenInfo).toEqual({});
        expect(events.filter((e) => e === 'play' || e === 'mapScreen')).toEqual(['play', 'mapScreen', 'mapScreen']);
    });

    it.each([
        [CLOSE_HOST_LEFT, ClosedReason.HOST_LEFT],
        [CLOSE_HOST_LOST, ClosedReason.HOST_LOST],
        [CLOSE_KICKED, ClosedReason.KICKED],
        [CLOSE_DROPPED, ClosedReason.DROPPED],
        [4000, ClosedReason.LEFT],
        [1006, ClosedReason.LOST],
        [4003, ClosedReason.LOST],
    ])('leaving with code %s is reported as %s', async (code, reason) => {
        const { sdk, session, events } = await connected();
        await session.createLobby({ name: 'Dan' });
        sdk.next.serverState(lobbyState({ host: { name: 'Dan', ready: true } }));

        sdk.next.serverLeave(code);

        expect(session.closedReason).toBe(reason);
        expect(session.inLobby).toBe(false);
        expect(session.lobby).toBeNull();
        expect(events).toContain('closed');
    });

    it("turns off the SDK's own reconnecting of a lobby, created or joined, until the game starts: the server keeps no seat before", async () => {
        const { sdk, session } = await connected();
        const created = sdk.next;
        await session.createLobby({ name: 'Dan' });
        expect(created.reconnection.enabled).toBe(false);
        await session.leaveLobby();

        const joined = new FakeRoom('room2', 'guest');
        sdk.next = joined;
        await session.joinLobby('room2', { name: 'Ember' });
        expect(joined.reconnection.enabled).toBe(false);
    });

    it("hears from the server which players' connections dropped, for this lobby only", async () => {
        const { sdk, session } = await connected();
        const first = sdk.next;
        await session.createLobby({ name: 'Dan' });
        expect(session.wasLost('guest')).toBe(false);

        first.serverSends(PLAYER_LOST_MESSAGE, { id: 'guest' });
        first.serverSends(PLAYER_LOST_MESSAGE, { id: 7 });
        first.serverSends(PLAYER_LOST_MESSAGE, null);
        expect(session.wasLost('guest')).toBe(true);
        expect([...session.lostPlayers]).toEqual(['guest']);

        await session.leaveLobby();
        first.serverSends(PLAYER_LOST_MESSAGE, { id: 'late' });
        const second = new FakeRoom('room2', 'host');
        sdk.next = second;
        await session.createLobby({ name: 'Dan' });
        expect(session.wasLost('guest')).toBe(false);
        expect(session.wasLost('late')).toBe(false);
    });

    it('the window closing leaves the lobby as Leave does (so the other player is told this one left)', async () => {
        const { sdk, session } = await connected();
        await session.createLobby({ name: 'Dan' });

        window.dispatchEvent(new Event('pagehide'));

        expect(sdk.next.leave).toHaveBeenCalledWith(true);
        expect(session.inLobby).toBe(false);
        window.dispatchEvent(new Event('pagehide'));
        expect(sdk.next.leave).toHaveBeenCalledTimes(1);
    });

    it('leaving a lobby whose connection died (no answer ever comes) lets go of it after a moment, closing it from this side', async () => {
        jest.useFakeTimers();
        try {
            const { sdk, session } = await connected();
            const room = sdk.next;
            room.leave = jest.fn(() => new Promise(() => {}));
            room.connection = { close: jest.fn() };
            await session.createLobby({ name: 'Dan' });

            let done = false;
            const leaving = session.leaveLobby().then(() => { done = true; });
            await jest.advanceTimersByTimeAsync(LEAVE_WAIT_MS - 1);
            expect(done).toBe(false);
            await jest.advanceTimersByTimeAsync(1);
            await leaving;
            expect(session.inLobby).toBe(false);
            expect(session.closedReason).toBe(ClosedReason.LEFT);
            expect(room.connection.close).toHaveBeenCalled();
        } finally {
            jest.useRealTimers();
        }
    });

    it('disconnecting with a dead connection (lobby and list alike) finishes too, offline', async () => {
        jest.useFakeTimers();
        try {
            const { sdk, session } = await connected();
            await session.createLobby({ name: 'Dan' });
            for (const room of [sdk.next, sdk.watch]) {
                room.leave = jest.fn(() => new Promise(() => {}));
                room.connection = { close: jest.fn() };
            }
            const disconnecting = session.disconnect();
            await jest.advanceTimersByTimeAsync(LEAVE_WAIT_MS * 2);
            await disconnecting;
            expect(session.status).toBe(NetStatus.OFFLINE);
            expect(session.inLobby).toBe(false);
            expect(sdk.watch.connection.close).toHaveBeenCalled();
        } finally {
            jest.useRealTimers();
        }
    });

    it('a server that answers in time: its connection is left to the SDK to close', async () => {
        const { sdk, session } = await connected();
        const room = sdk.next;
        room.connection = { close: jest.fn() };
        await session.createLobby({ name: 'Dan' });
        await session.leaveLobby();
        expect(room.leave).toHaveBeenCalled();
        expect(room.connection.close).not.toHaveBeenCalled();
    });

    it('leaveLobby leaves the room', async () => {
        const { sdk, session } = await connected();
        await session.createLobby({ name: 'Dan' });

        await session.leaveLobby();

        expect(sdk.next.leave).toHaveBeenCalledTimes(1);
        expect(session.closedReason).toBe(ClosedReason.LEFT);
        expect(session.inLobby).toBe(false);
    });

    it('a join that fails says why and stays out', async () => {
        const { sdk, session, events } = await connected();
        sdk.clients[0].joinById = jest.fn(async () => { throw Object.assign(new Error('room "x" is locked'), { code: 522 }); });

        expect(await session.joinLobby('x', { name: 'Ember' })).toBe(false);

        expect(session.error).toBe('That lobby is full or has already started.');
        expect(session.inLobby).toBe(false);
        expect(events).toContain('status');
    });

    it('cannot enter a lobby while offline, while in one, or while already entering', async () => {
        const offline = new NetSession({ loadSdk: async () => makeSdk() });
        expect(await offline.createLobby({ name: 'Dan' })).toBe(false);

        const { sdk, session } = await connected();
        let finish;
        sdk.clients[0].create = jest.fn(() => new Promise((resolve) => { finish = () => resolve(sdk.next); }));
        const first = session.createLobby({ name: 'Dan' });
        expect(await session.createLobby({ name: 'Dan' })).toBe(false);
        finish();
        expect(await first).toBe(true);
        expect(await session.joinLobby('other', { name: 'Dan' })).toBe(false);
        expect(sdk.clients[0].create).toHaveBeenCalledTimes(1);
    });
});

describe('NetSession: playing together', () => {
    async function playing() {
        const { sdk, session } = await connected();
        sdk.next = new FakeRoom('room1', 'host');
        await session.createLobby({ name: 'Dan' });
        const room = sdk.next;
        room.serverSends('start', { mapId: 'Map2' });
        const heard = [];
        session.onPeer((message) => heard.push(message));
        return { sdk, session, room, heard };
    }

    const firedog = (t, x = 1) => ({ t, s: [1, x, 500] });

    it('sends this Firedog once the game has started, not before', async () => {
        const { sdk, session } = await connected();
        sdk.next = new FakeRoom('room1', 'host');
        await session.createLobby({ name: 'Dan' });

        expect(session.sendPeer(firedog(1))).toBe(false);
        sdk.next.serverSends('start', { mapId: 'Map1' });
        expect(session.sendPeer(firedog(2))).toBe(true);

        expect(sdk.next.sent).toEqual([[PEER_MESSAGE, firedog(2)]]);
    });

    it('sends nothing out of a lobby', async () => {
        const { session } = await connected();
        expect(session.sendPeer(firedog(1))).toBe(false);
    });

    it("hands the other player's Firedog to its listeners", async () => {
        const { room, heard } = await playing();
        room.serverSends(PEER_MESSAGE, firedog(10));
        room.serverSends(PEER_MESSAGE, firedog(20));
        expect(heard).toEqual([firedog(10), firedog(20)]);
    });

    it('drops messages of the wrong shape', async () => {
        const { room, heard } = await playing();
        room.serverSends(PEER_MESSAGE, { t: 'soon', s: [] });
        room.serverSends(PEER_MESSAGE, null);
        room.serverSends(PEER_MESSAGE, { t: 1, s: [{ evil: true }] });
        expect(heard).toEqual([]);
    });

    it('a listener can stop listening, and one that throws does not stop the others', async () => {
        const { session, room, heard } = await playing();
        const stop = session.onPeer(() => { throw new Error('boom'); });
        const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
        room.serverSends(PEER_MESSAGE, firedog(1));
        stop();
        room.serverSends(PEER_MESSAGE, firedog(2));
        spy.mockRestore();
        expect(heard).toEqual([firedog(1), firedog(2)]);
    });

    it('sends the world and reports, and hands each kind to its own listeners', async () => {
        const { session, room, heard } = await playing();
        const worlds = [];
        const reports = [];
        session.onWorld((message) => worlds.push(message));
        session.onReport((message) => reports.push(message));

        expect(session.sendWorld({ t: 1, q: 1 })).toBe(true);
        expect(session.sendReport({ q: 2 })).toBe(true);
        expect(room.sent).toEqual([[WORLD_MESSAGE, { t: 1, q: 1 }], [REPORT_MESSAGE, { q: 2 }]]);

        room.serverSends(WORLD_MESSAGE, { t: 5, n: [] });
        room.serverSends(REPORT_MESSAGE, { q: 7 });
        room.serverSends(WORLD_MESSAGE, { n: [] });
        room.serverSends(REPORT_MESSAGE, [1]);
        expect(worlds).toEqual([{ t: 5, n: [] }]);
        expect(reports).toEqual([{ q: 7 }]);
        expect(heard).toEqual([]);
    });

    it('sends no world or report before the game has started', async () => {
        const { sdk, session } = await connected();
        sdk.next = new FakeRoom('room1', 'host');
        await session.createLobby({ name: 'Dan' });
        expect(session.sendWorld({ t: 1 })).toBe(false);
        expect(session.sendReport({ q: 1 })).toBe(false);
        expect(sdk.next.sent).toEqual([]);
    });

    describe('with simulated lag', () => {
        beforeEach(() => jest.useFakeTimers({ now: 0 }));

        it('holds every kind of message back, and keeps them all in order', async () => {
            const { session, room, heard } = await playing();
            const order = [];
            session.onPeer((m) => order.push(`p${m.t}`));
            session.onWorld((m) => order.push(`w${m.t}`));
            const rolls = [0.9, 0, 0, 0];
            session.setLag({ delayMs: 100, jitterMs: 100, random: () => rolls.shift() ?? 0 });
            room.serverSends(WORLD_MESSAGE, { t: 1 });
            room.serverSends(PEER_MESSAGE, firedog(2));
            jest.advanceTimersByTime(189);
            expect(order).toEqual([]);
            jest.advanceTimersByTime(1);
            expect(order).toEqual(['w1', 'p2']);
            expect(heard.map((m) => m.t)).toEqual([2]);
        });

        it("the way back to the map screen waits for the world sent before it (the map's last moments)", async () => {
            const { session, room } = await playing();
            const order = [];
            session.onWorld((m) => order.push(`w${m.t}`));
            session.onChange((event) => { if (event === 'mapScreen' || event === 'play') order.push(event); });
            session.setLag({ delayMs: 100 });
            room.serverSends(WORLD_MESSAGE, { t: 1 });
            room.serverSends('mapScreen', { cleared: true });
            room.serverSends('play', { mapId: 'Map3' });
            room.serverSends(WORLD_MESSAGE, { t: 2 });
            expect(order).toEqual([]);
            jest.advanceTimersByTime(100);
            expect(order).toEqual(['w1', 'mapScreen', 'play', 'w2']);
        });
        afterEach(() => jest.useRealTimers());

        it('holds each message back by the delay plus some jitter, keeping their order', async () => {
            const { session, room, heard } = await playing();
            const rolls = [0.9, 0, 0.0, 0, 0.5, 0];
            session.setLag({ delayMs: 150, jitterMs: 100, random: () => rolls.shift() ?? 0 });

            room.serverSends(PEER_MESSAGE, firedog(1));
            jest.advanceTimersByTime(10);
            room.serverSends(PEER_MESSAGE, firedog(2));
            room.serverSends(PEER_MESSAGE, firedog(3));

            jest.advanceTimersByTime(200);
            expect(heard).toEqual([]);
            jest.advanceTimersByTime(30);
            expect(heard.map((m) => m.t)).toEqual([1, 2, 3]);
        });

        it('now and then holds one back much longer, as a resent packet would', async () => {
            const { session, room, heard } = await playing();
            const rolls = [0, 0.001, 0, 0.5];
            session.setLag({ delayMs: 100, spikeChance: 0.02, spikeMs: 200, random: () => rolls.shift() ?? 0 });

            room.serverSends(PEER_MESSAGE, firedog(1));
            room.serverSends(PEER_MESSAGE, firedog(2));
            jest.advanceTimersByTime(299);
            expect(heard).toEqual([]);
            jest.advanceTimersByTime(1);
            expect(heard.map((m) => m.t)).toEqual([1, 2]);
        });

        it('delivers nothing once the lobby is left', async () => {
            const { session, room, heard } = await playing();
            session.setLag({ delayMs: 100 });
            room.serverSends(PEER_MESSAGE, firedog(1));
            await session.leaveLobby();
            jest.advanceTimersByTime(500);
            expect(heard).toEqual([]);
        });

        it('turns off with null', async () => {
            const { session, room, heard } = await playing();
            session.setLag({ delayMs: 100 });
            session.setLag(null);
            room.serverSends(PEER_MESSAGE, firedog(1));
            expect(heard).toEqual([firedog(1)]);
        });

        it('a message coming after the lag is turned off still waits for those held before it', async () => {
            const { session, room, heard } = await playing();
            session.setLag({ delayMs: 100 });
            room.serverSends(PEER_MESSAGE, firedog(1));
            session.setLag(null);
            room.serverSends(PEER_MESSAGE, firedog(2));
            expect(heard).toEqual([]);
            jest.advanceTimersByTime(100);
            expect(heard.map((m) => m.t)).toEqual([1, 2]);
            room.serverSends(PEER_MESSAGE, firedog(3));
            expect(heard.map((m) => m.t)).toEqual([1, 2, 3]);
        });

        it('many messages a few milliseconds apart, with jitter, are heard in the order they came', async () => {
            const { session, room, heard } = await playing();
            let seed = 7;
            const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
            session.setLag({ delayMs: 150, jitterMs: 40, random });
            for (let t = 1; t <= 60; t++) {
                room.serverSends(PEER_MESSAGE, firedog(t));
                jest.advanceTimersByTime(t % 3);
            }
            jest.advanceTimersByTime(400);
            expect(heard.map((m) => m.t)).toEqual(Array.from({ length: 60 }, (_, i) => i + 1));
        });
    });
});

describe('describeNetError', () => {
    it.each([
        [{ code: ERROR_WRONG_VERSION, message: 'x' }, 'That lobby is for a different version of Firedog.'],
        [{ code: ERROR_WRONG_CODE, message: 'x' }, 'That is not the code for this lobby.'],
        [{ code: ERROR_TOO_MANY_CODES, message: 'x' }, 'Too many wrong codes for this lobby. Try again in a minute.'],
        [{ code: 522, message: 'room "a" is locked' }, 'That lobby is full or has already started.'],
        [{ code: 522, message: 'room "a" not found' }, 'That lobby is no longer open.'],
        [new TypeError('Failed to fetch'), `Can't reach the server at ${URL_}.`],
        [{ message: 'fetch failed' }, `Can't reach the server at ${URL_}.`],
        [{ code: 526, message: 'Something odd' }, 'Something odd'],
    ])('%j', (error, expected) => {
        expect(describeNetError(error, URL_)).toBe(expected);
    });
});

describe('loadColyseus', () => {
    afterEach(() => { delete globalThis.Colyseus; });

    it('uses the SDK once it is loaded', async () => {
        const sdk = { Client: function Client() {} };
        globalThis.Colyseus = sdk;
        await expect(loadColyseus()).resolves.toBe(sdk);
    });
});

describe('NetSession: a connection that drops', () => {
    function clock() {
        let t = 10000;
        return { now: () => t, pass: (ms) => { t += ms; return t; } };
    }
    const two = (phase = 'map', extra = {}) => lobbyState({
        host: { name: 'Dan', ready: true, ...extra.host }, guest: { name: 'Ember', ready: true, ...extra.guest },
    }, { phase });
    async function inGame(phase = 'map') {
        const time = clock();
        const { sdk, session, events } = await connected({ now: time.now });
        const room = new FakeRoom('room1', 'guest');
        sdk.next = room;
        await session.joinLobby('room1', { name: 'Ember' });
        room.serverState(two(phase));
        return { sdk, session, events, room, time };
    }
    const pings = (room) => room.sent.filter(([type]) => type === PING_MESSAGE).length;

    it('reconnects once the game has started (and not in the lobby again): at once, as long as watch() lets it, sending nothing stale after', async () => {
        const { session, room } = await inGame('lobby');
        expect(room.reconnection.enabled).toBe(false);
        room.serverState(two('map'));
        expect(room.reconnection).toMatchObject({ enabled: true, minUptime: 0, maxEnqueuedMessages: 0 });
        expect(room.reconnection.maxRetries).toBeGreaterThan(100);
        room.serverState(two('playing'));
        expect(room.reconnection.enabled).toBe(true);
        room.serverState(two('lobby'));
        expect(room.reconnection.enabled).toBe(false);
        expect(session.inLobby).toBe(true);
    });

    it('in the lobby a drop closes it at once: the connection was lost', async () => {
        const { session, room, events } = await inGame('lobby');
        room.serverDrops(1006);
        expect(session.inLobby).toBe(false);
        expect(session.closedReason).toBe(ClosedReason.LOST);
        expect(events).toContain('closed');
        expect(events).not.toContain('reconnecting');
    });

    it("once started, a drop is 'reconnecting' (still in the lobby), and getting back 'reconnected'", async () => {
        const { session, room, events } = await inGame('playing');
        room.serverDrops(1006);
        expect(session.reconnecting).toBe(true);
        expect(session.inLobby).toBe(true);
        expect(events.filter((e) => e === 'reconnecting')).toEqual(['reconnecting']);
        room.serverDrops(4010);
        expect(events.filter((e) => e === 'reconnecting')).toEqual(['reconnecting']);

        room.serverReconnects();
        expect(session.reconnecting).toBe(false);
        expect(session.reconnects).toBe(1);
        expect(events.at(-1)).toBe('reconnected');
        expect(session.closedReason).toBeNull();
    });

    describe('told by the server why it closes this game (a proxy on the way can lose the close code)', () => {
        const told = [
            ['playing', CLOSE_HOST_LEFT, ClosedReason.HOST_LEFT],
            ['map', CLOSE_HOST_LEFT, ClosedReason.HOST_LEFT],
            ['lobby', CLOSE_HOST_LEFT, ClosedReason.HOST_LEFT],
            ['playing', CLOSE_HOST_LOST, ClosedReason.HOST_LOST],
            ['lobby', CLOSE_KICKED, ClosedReason.KICKED],
            ['playing', CLOSE_DROPPED, ClosedReason.DROPPED],
        ];

        it.each(told)('%s, told %s: leaves by itself, reported as %s, and never reconnects', async (phase, code, reason) => {
            const { session, room, events } = await inGame(phase);
            room.serverSends(CLOSING_MESSAGE, { code });
            expect(room.leave).toHaveBeenCalled();
            expect(session.closedReason).toBe(reason);
            expect(session.inLobby).toBe(false);
            expect(events).toContain('closed');
            expect(events).not.toContain('reconnecting');
        });

        it.each(told)('%s, told %s: the close coming first, as a dropped connection, is still reported as %s', async (phase, code, reason) => {
            const { session, room, events } = await inGame(phase);
            room.leave.mockImplementation(() => new Promise(() => {}));
            room.serverSends(CLOSING_MESSAGE, { code });
            room.serverState(two(phase));
            expect(room.reconnection.enabled).toBe(false);
            room.serverDrops(1006);
            expect(session.reconnecting).toBe(false);
            expect(session.closedReason).toBe(reason);
            expect(events).not.toContain('reconnecting');
        });

        it('a code it does not close with, or none, is not heard', async () => {
            const { session, room } = await inGame('playing');
            for (const info of [{ code: 4000 }, { code: 1006 }, { code: '4201' }, {}, null]) room.serverSends(CLOSING_MESSAGE, info);
            expect(room.leave).not.toHaveBeenCalled();
            expect(room.reconnection.enabled).toBe(true);
            room.serverDrops(1006);
            expect(session.reconnecting).toBe(true);
        });

        it('the next lobby starts afresh: its own drop is a lost connection', async () => {
            const { sdk, session, room } = await inGame('playing');
            room.serverSends(CLOSING_MESSAGE, { code: CLOSE_HOST_LEFT });
            const next = new FakeRoom('room2', 'guest');
            sdk.next = next;
            await session.joinLobby('room2', { name: 'Ember' });
            next.serverState(two('lobby'));
            next.serverDrops(1006);
            expect(session.closedReason).toBe(ClosedReason.LOST);
        });
    });

    it('a server quiet for a moment is asked whether it is there, once a while; anything it says counts as an answer', async () => {
        const { session, room, time } = await inGame();
        session.watch(time.now());
        session.watch(time.pass(QUIET_MS - 100));
        expect(pings(room)).toBe(0);
        session.watch(time.pass(200));
        expect(pings(room)).toBe(1);
        session.watch(time.pass(500));
        expect(pings(room)).toBe(1);
        session.watch(time.pass(QUIET_MS));
        expect(pings(room)).toBe(2);

        room.serverSends(PONG_MESSAGE, 1);
        session.watch(time.pass(QUIET_MS - 100));
        expect(pings(room)).toBe(2);
        room.serverSends(PEER_MESSAGE, { t: 1, s: [] });
        session.watch(time.pass(QUIET_MS - 100));
        room.serverState(two('playing'));
        session.watch(time.pass(QUIET_MS - 100));
        expect(pings(room)).toBe(2);
        expect(room.connection.close).not.toHaveBeenCalled();
    });

    it('a server that stays quiet: the connection is taken for dropped, and the SDK reconnects at once', async () => {
        const { session, room, events, time } = await inGame();
        session.watch(time.now());
        for (let t = 0; t < DEAD_MS - 100; t += 16) session.watch(time.pass(16));
        expect(room.connection.close).not.toHaveBeenCalled();
        for (let t = 0; t < 200; t += 16) session.watch(time.pass(16));
        expect(room.connection.close).toHaveBeenCalledWith(4010);
        expect(session.reconnecting).toBe(true);
        expect(events).toContain('reconnecting');
    });

    it('a game that did not run a while (its window minimized) does not count the quiet before', async () => {
        const { session, room, time } = await inGame();
        session.watch(time.now());
        session.watch(time.pass(DEAD_MS * 3));
        expect(room.connection.close).not.toHaveBeenCalled();
        expect(pings(room)).toBe(0);
        for (let t = 0; t < QUIET_MS + 50; t += 16) session.watch(time.pass(16));
        expect(pings(room)).toBe(1);
    });

    it('in the lobby, before the start, the server is not asked', async () => {
        const { session, room, time } = await inGame('lobby');
        for (let t = 0; t < DEAD_MS * 2; t += 16) session.watch(time.pass(16));
        expect(pings(room)).toBe(0);
        expect(room.connection.close).not.toHaveBeenCalled();
    });

    it('a try at reconnecting that does not open is given up for the next; one that opened is left to the server', async () => {
        const { session, room, time } = await inGame();
        room.serverDrops(1006);
        session.watch(time.now());
        session.watch(time.pass(ATTEMPT_MS - 100));
        expect(room.connection.close).not.toHaveBeenCalled();
        session.watch(time.pass(200));
        expect(room.connection.close).toHaveBeenCalledTimes(1);
        expect(session.reconnecting).toBe(true);

        session.watch(time.pass(16));
        room.attemptOpens();
        session.watch(time.pass(ATTEMPT_MS * 2));
        expect(room.connection.close).toHaveBeenCalledTimes(1);
    });

    it(`gives up reconnecting in the end (the server lets the seat go after ${RECONNECT_SECONDS} s): out of the lobby, lost`, async () => {
        const { session, room, events, time } = await inGame('playing');
        room.serverDrops(1006);
        session.watch(time.now());
        session.watch(time.pass(RECONNECTING_GIVE_UP_MS - 1000));
        expect(session.inLobby).toBe(true);
        expect(RECONNECTING_GIVE_UP_MS).toBeGreaterThan(RECONNECT_SECONDS * 1000);
        session.watch(time.pass(1000));
        await Promise.resolve();
        expect(room.leave).toHaveBeenCalled();
        expect(session.inLobby).toBe(false);
        expect(session.closedReason).toBe(ClosedReason.LOST);
        expect(session.reconnecting).toBe(false);
        expect(events.at(-1)).toBe('closed');
    });

    it('says which players are away (their connection dropped, the server waiting for them), how many maps have begun and whether the last was cleared', async () => {
        const { session, room } = await inGame('playing');
        expect(session.partnerAway).toBe(false);
        expect([session.lobby.round, session.lobby.cleared]).toEqual([0, false]);
        room.serverState({ ...two('map', { host: { away: true } }), cleared: true, round: 4 });
        expect(session.partnerAway).toBe(true);
        expect(session.lobby.partner.away).toBe(true);
        expect(session.lobby.me.away).toBe(false);
        expect([session.lobby.round, session.lobby.cleared]).toEqual([4, true]);
        for (const round of [-1, 1.5, '2', null]) {
            room.serverState({ ...two('map'), round });
            expect(session.lobby.round).toBe(0);
        }
    });

    it(`says how long is left of the seat the server keeps for a dropped connection (${RECONNECT_SECONDS} s): this game's, while it reconnects`, async () => {
        const { session, room, time } = await inGame('playing');
        expect(session.reconnectMsLeft()).toBeNull();
        room.serverDrops(1006);
        expect(session.reconnectMsLeft()).toBe(RECONNECT_SECONDS * 1000);
        time.pass(25000);
        room.serverDrops(4010);
        expect(session.reconnectMsLeft()).toBe((RECONNECT_SECONDS - 25) * 1000);
        time.pass(RECONNECT_SECONDS * 1000);
        expect(session.reconnectMsLeft()).toBe(0);
        room.serverReconnects();
        expect(session.reconnectMsLeft()).toBeNull();
    });

    it("...and the other player's, from when the server first said they were away", async () => {
        const { session, room, time } = await inGame('playing');
        const away = () => two('playing', { host: { away: true } });
        expect(session.partnerAwayMsLeft()).toBeNull();
        room.serverState(away());
        expect(session.partnerAwayMsLeft()).toBe(RECONNECT_SECONDS * 1000);
        time.pass(10000);
        room.serverState(away());
        expect(session.partnerAwayMsLeft()).toBe((RECONNECT_SECONDS - 10) * 1000);
        room.serverState(two('playing'));
        expect(session.partnerAwayMsLeft()).toBeNull();
        time.pass(5000);
        room.serverState(away());
        expect(session.partnerAwayMsLeft()).toBe(RECONNECT_SECONDS * 1000);
    });
});
