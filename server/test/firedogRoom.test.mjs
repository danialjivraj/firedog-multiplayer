import { after, afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { matchMaker } from '@colyseus/core';
import { sleep, startTestServer, stateOf, waitFor } from './helpers.mjs';
import {
    CLOSE_DROPPED,
    CLOSE_HOST_LEFT,
    CLOSE_HOST_LOST,
    CLOSE_KICKED,
    CLOSING_MESSAGE,
    CODE_ALPHABET,
    CODE_LENGTH,
    CODE_MESSAGE,
    DEFAULT_RULES,
    DROP_MESSAGE,
    ERROR_TOO_MANY_CODES,
    ERROR_WRONG_CODE,
    ERROR_WRONG_VERSION,
    KICK_MESSAGE,
    LOBBY_ROOM_NAME,
    LOOK_MAX_LENGTH,
    PEER_MESSAGE,
    PING_MESSAGE,
    PLAYER_LOST_MESSAGE,
    PONG_MESSAGE,
    PROTOCOL_VERSION,
    RECONNECT_SECONDS,
    REPORT_MESSAGE,
    REPORT_MAX_LENGTH,
    ROOM_NAME,
    RULES_MESSAGE,
    WORLD_MAX_LENGTH,
    WORLD_MESSAGE,
    WRONG_CODES_PER_MINUTE,
} from '../src/protocol.mjs';
import { CLOSING_GRACE_MS, FiredogRoom, PEER_MESSAGES_PER_SECOND, RULES_MESSAGES_PER_SECOND } from '../src/firedogRoom.mjs';

let srv;
before(async () => { srv = await startTestServer(); });
afterEach(async () => { await srv.cleanUp(); });
after(async () => { await srv.stop(); });

const players = (room) => Object.values(stateOf(room).players ?? {});
const dropConnection = (room) => {
    const client = matchMaker.getLocalRoomById(room.roomId).clients.find((c) => c.sessionId === room.sessionId);
    client.ref.terminate();
};
const lostMessages = (room) => room.received.filter(({ type }) => type === PLAYER_LOST_MESSAGE);
const rulesOf = (room) => {
    const { livesIndex, powerUpIndex, powerDownIndex } = stateOf(room);
    return { livesIndex, powerUpIndex, powerDownIndex };
};
const nameOf = (room, sessionId) => stateOf(room).players[sessionId]?.name;
const codeOf = (room) => stateOf(room).code;
const synced = (room) => waitFor(() => stateOf(room).hostId && room, 'the lobby state');

describe('creating a lobby', () => {
    it('makes the creator the host, ready, on the map they chose', async () => {
        const host = await srv.host({ name: 'Dan', mapId: 'Map3' });
        await waitFor(() => players(host).length === 1, 'the host in the state');

        const state = stateOf(host);
        assert.equal(state.phase, 'lobby');
        assert.equal(state.mapId, 'Map3');
        assert.equal(state.hostId, host.sessionId);
        assert.deepEqual(state.players[host.sessionId], { name: 'Dan', ready: true, look: '', node: 2, nodes: '1000000000', away: false });
    });

    it("keeps the maps each player has, as they sent them when they came (Map 1 alone if not well formed)", async () => {
        const host = await srv.host({ nodes: '1111000000' });
        const guest = await srv.guest(host.roomId, { nodes: '1113' });
        await waitFor(() => players(host).length === 2, 'both players');
        assert.equal(stateOf(host).players[host.sessionId].nodes, '1111000000');
        assert.equal(stateOf(host).players[guest.sessionId].nodes, '1000000000');
    });

    it('falls back to Map 1 for a map it does not know', async () => {
        const host = await srv.host({ mapId: 'Map99' });
        await waitFor(() => players(host).length === 1, 'the host in the state');
        assert.equal(stateOf(host).mapId, 'Map1');
    });

    it("starts with the rules the host's game brought, each a choice there is (else the default)", async () => {
        const chosen = await srv.host({ rules: { livesIndex: 4, powerUpIndex: 0, powerDownIndex: 3 } });
        await waitFor(() => players(chosen).length === 1, 'the host in the state');
        assert.deepEqual(rulesOf(chosen), { livesIndex: 4, powerUpIndex: 0, powerDownIndex: 3 });

        const odd = await srv.host({ rules: { livesIndex: 9, powerUpIndex: 'x', powerDownIndex: 1 } });
        await waitFor(() => players(odd).length === 1, 'the host in the state');
        assert.deepEqual(rulesOf(odd), { livesIndex: 2, powerUpIndex: 2, powerDownIndex: 1 });

        const none = await srv.host();
        await waitFor(() => players(none).length === 1, 'the host in the state');
        assert.deepEqual(rulesOf(none), DEFAULT_RULES);
    });

    it('turns away a game on another version, for creating and joining alike', async () => {
        await assert.rejects(
            srv.client().create(ROOM_NAME, { protocol: PROTOCOL_VERSION + 1, name: 'Old' }),
            (e) => e.code === ERROR_WRONG_VERSION && /different version/.test(e.message),
        );

        const host = await srv.host();
        await assert.rejects(
            srv.client().joinById(host.roomId, { name: 'NoVersion' }),
            (e) => e.code === ERROR_WRONG_VERSION,
        );
    });
});

describe("a lobby's build (the game code both must run)", () => {
    it("takes a guest whose game is the host's build", async () => {
        const host = await srv.host({ build: 'abc123' });
        const guest = await srv.guest(host.roomId, { build: 'abc123' });
        await waitFor(() => players(host).length === 2, 'both players');
        assert.equal(players(guest).length, 2);
    });

    it('turns away a guest on another build, or none, saying it is another version', async () => {
        const host = await srv.host({ build: 'abc123' });
        await assert.rejects(srv.guest(host.roomId, { build: 'abc124' }),
            (e) => e.code === ERROR_WRONG_VERSION && /different version/.test(e.message));
        await assert.rejects(srv.guest(host.roomId), (e) => e.code === ERROR_WRONG_VERSION);
        await sleep(50);
        assert.equal(players(host).length, 1);
        await srv.guest(host.roomId, { build: 'abc123' });
        await waitFor(() => players(host).length === 2, 'the right guest in');
    });

    it('takes a build only as short lower-case letters and digits', async () => {
        const host = await srv.host({ build: 'NOT A BUILD' });
        await srv.guest(host.roomId, { build: '' });
        await waitFor(() => players(host).length === 2, 'both players');
    });
});

describe("the session's rules (the host's difficulty)", () => {
    async function readyPair(rules) {
        const host = await srv.host({ rules });
        const guest = await srv.guest(host.roomId);
        guest.send('ready', true);
        await waitFor(() => stateOf(host).players[guest.sessionId]?.ready === true, 'guest ready');
        return { host, guest };
    }

    it('the host changes them in the lobby, and the guest is unready again: they start only on rules they have seen', async () => {
        const { host, guest } = await readyPair();
        host.send(RULES_MESSAGE, { livesIndex: 0, powerUpIndex: 3, powerDownIndex: 0 });
        await waitFor(() => stateOf(guest).livesIndex === 0, 'the new rules on the guest side');
        assert.deepEqual(rulesOf(guest), { livesIndex: 0, powerUpIndex: 3, powerDownIndex: 0 });
        assert.equal(stateOf(host).players[guest.sessionId].ready, false);
        assert.equal(stateOf(host).players[host.sessionId].ready, true);
    });

    it('the same rules again change nothing (the guest stays ready); a choice there is not keeps what was', async () => {
        const { host, guest } = await readyPair({ livesIndex: 1, powerUpIndex: 1, powerDownIndex: 1 });
        host.send(RULES_MESSAGE, { livesIndex: 1, powerUpIndex: 1, powerDownIndex: 1 });
        host.send(RULES_MESSAGE, { livesIndex: 7, powerUpIndex: -1, powerDownIndex: 'High' });
        await sleep(100);
        assert.equal(stateOf(host).players[guest.sessionId].ready, true);
        host.send(RULES_MESSAGE, 'harder');
        host.send(RULES_MESSAGE, { livesIndex: 3 });
        await waitFor(() => stateOf(guest).livesIndex === 3, 'the last change');
        assert.deepEqual(rulesOf(guest), { livesIndex: 3, powerUpIndex: 1, powerDownIndex: 1 });
    });

    it('a host sending changes nonstop is held to a few a second (the rest are dropped)', async () => {
        const { host, guest } = await readyPair();
        const nth = (i) => ({ livesIndex: i % 5, powerUpIndex: Math.floor(i / 5) % 4, powerDownIndex: i % 4 });
        for (let i = 0; i < RULES_MESSAGES_PER_SECOND + 10; i++) host.send(RULES_MESSAGE, nth(i));
        const last = nth(RULES_MESSAGES_PER_SECOND - 1);
        await waitFor(() => JSON.stringify(rulesOf(guest)) === JSON.stringify(last), 'the last allowed change');
        await sleep(150);
        assert.deepEqual(rulesOf(guest), last);
    });

    it('only the host sets them', async () => {
        const { host, guest } = await readyPair();
        guest.send(RULES_MESSAGE, { livesIndex: 4, powerUpIndex: 3, powerDownIndex: 0 });
        await sleep(100);
        assert.deepEqual(rulesOf(host), DEFAULT_RULES);
        assert.equal(stateOf(host).players[guest.sessionId].ready, true);
    });

    it('once the host has started they stay as they are', async () => {
        const { host, guest } = await readyPair();
        host.send('start');
        await waitFor(() => stateOf(guest).phase === 'map', 'on the map screen');
        host.send(RULES_MESSAGE, { livesIndex: 0, powerUpIndex: 0, powerDownIndex: 3 });
        await sleep(100);
        assert.deepEqual(rulesOf(guest), DEFAULT_RULES);
    });
});

describe('a join code', () => {
    const roomOf = (room) => matchMaker.getLocalRoomById(room.roomId);
    const isCode = (code) => typeof code === 'string' && code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c));

    it('a lobby made with one has a code, of letters and digits that cannot be mistaken; one made without has none', async () => {
        const open = await synced(await srv.host());
        const closed = await synced(await srv.host({ code: true }));
        assert.equal(codeOf(open), '');
        assert.ok(isCode(codeOf(closed)), codeOf(closed));
        assert.ok(!/[0O1I]/.test(CODE_ALPHABET));
        const odd = await synced(await srv.host({ code: 'yes' }));
        assert.equal(codeOf(odd), '');
    });

    it('a guest with the code joins (typed in small letters or with spaces, too); a wrong one, or none, is turned away', async () => {
        const host = await synced(await srv.host({ code: true }));
        const code = codeOf(host);
        const wrong = [...code].map((c) => CODE_ALPHABET[(CODE_ALPHABET.indexOf(c) + 1) % CODE_ALPHABET.length]).join('');
        await assert.rejects(srv.guest(host.roomId), (e) => e.code === ERROR_WRONG_CODE && /not the code/.test(e.message));
        await assert.rejects(srv.guest(host.roomId, { code: wrong }), (e) => e.code === ERROR_WRONG_CODE);
        await assert.rejects(srv.guest(host.roomId, { code: 12 }), (e) => e.code === ERROR_WRONG_CODE);
        await sleep(50);
        assert.equal(players(host).length, 1);
        const guest = await srv.guest(host.roomId, { code: ` ${code.slice(0, 2).toLowerCase()} ${code.slice(2)}` });
        await waitFor(() => players(host).length === 2, 'the guest in');
        assert.equal(codeOf(guest), code);
    });

    it('a different version is told so first, not asked for the code', async () => {
        const host = await synced(await srv.host({ code: true, build: 'b1' }));
        await assert.rejects(srv.guest(host.roomId, { build: 'b2', code: codeOf(host) }), (e) => e.code === ERROR_WRONG_VERSION);
        await assert.rejects(srv.guest(host.roomId, { build: 'b2' }), (e) => e.code === ERROR_WRONG_VERSION);
    });

    it(`after ${WRONG_CODES_PER_MINUTE} wrong codes in a minute, every attempt is turned away until the minute is up`, async () => {
        const host = await synced(await srv.host({ code: true }));
        for (let i = 0; i < WRONG_CODES_PER_MINUTE; i++) {
            await assert.rejects(srv.guest(host.roomId, { code: 'ZZZZ' === codeOf(host) ? 'YYYY' : 'ZZZZ' }), (e) => e.code === ERROR_WRONG_CODE);
        }
        await assert.rejects(srv.guest(host.roomId, { code: codeOf(host) }),
            (e) => e.code === ERROR_TOO_MANY_CODES && /Too many wrong codes/.test(e.message));
        const room = roomOf(host);
        room.wrongCodes = room.wrongCodes.map((at) => at - 60 * 1000);
        await srv.guest(host.roomId, { code: codeOf(host) });
        await waitFor(() => players(host).length === 2, 'the guest in');
    });

    it('the host turns it on and off in the lobby: on makes a new one, off opens the lobby to all', async () => {
        const host = await srv.host();
        host.send(CODE_MESSAGE, true);
        const first = await waitFor(() => codeOf(host), 'a code');
        assert.ok(isCode(first));
        host.send(CODE_MESSAGE, true);
        await sleep(100);
        assert.equal(codeOf(host), first);
        await assert.rejects(srv.guest(host.roomId), (e) => e.code === ERROR_WRONG_CODE);

        host.send(CODE_MESSAGE, false);
        await waitFor(() => codeOf(host) === '', 'no code');
        const codes = new Set();
        for (let i = 0; i < 6; i++) {
            host.send(CODE_MESSAGE, true);
            codes.add(await waitFor(() => codeOf(host), 'a code'));
            host.send(CODE_MESSAGE, false);
            await waitFor(() => codeOf(host) === '', 'no code');
        }
        assert.ok(codes.size > 1, 'a new code each time');
        await srv.guest(host.roomId);
        await waitFor(() => players(host).length === 2, 'anyone can join');
    });

    it('a guest already in stays when the host turns it on', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(host).length === 2, 'both players');
        host.send(CODE_MESSAGE, true);
        await waitFor(() => codeOf(guest), 'the code, on the guest side');
        await sleep(50);
        assert.equal(players(host).length, 2);
        assert.equal(guest.left, null);
    });

    it('only the host, only in the lobby, and only true or false', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        guest.send('ready', true);
        await waitFor(() => stateOf(host).players[guest.sessionId]?.ready, 'guest ready');
        guest.send(CODE_MESSAGE, true);
        host.send(CODE_MESSAGE, 'on');
        await sleep(100);
        assert.equal(codeOf(host), '');
        host.send('start');
        await waitFor(() => stateOf(host).phase === 'map', 'on the map screen');
        host.send(CODE_MESSAGE, true);
        await sleep(100);
        assert.equal(codeOf(host), '');
    });

    it('the lobby list says there is a code, never which', async () => {
        const watcher = srv.track(await srv.client().joinOrCreate(LOBBY_ROOM_NAME, { filter: { name: ROOM_NAME } }));
        const listing = new Map();
        watcher.onMessage('rooms', (rooms) => { for (const r of rooms) listing.set(r.roomId, r); });
        watcher.onMessage('+', ([roomId, room]) => listing.set(roomId, room));
        const host = await synced(await srv.host({ name: 'Kim', code: true }));
        await waitFor(() => listing.get(host.roomId)?.metadata?.code === true, 'listed with a code');
        assert.ok(!JSON.stringify(listing.get(host.roomId)).includes(codeOf(host)));
        host.send(CODE_MESSAGE, false);
        await waitFor(() => listing.get(host.roomId)?.metadata?.code === false, 'listed as open');
    });
});

describe('taking the guest out', () => {
    it('the guest is told why (CLOSE_KICKED), the host is not told a connection dropped, and the lobby waits for another', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(host).length === 2, 'both players');
        host.send(KICK_MESSAGE);
        await waitFor(() => guest.left !== null, 'the guest out');
        assert.equal(guest.left, CLOSE_KICKED);
        await waitFor(() => players(host).length === 1, 'the guest gone from the lobby');
        await sleep(50);
        assert.deepEqual(lostMessages(host), []);
        assert.equal(host.left, null);
        assert.equal(stateOf(host).phase, 'lobby');
        const next = await srv.guest(host.roomId, { name: 'Next' });
        await waitFor(() => players(host).length === 2, 'another guest');
        assert.equal(nameOf(host, next.sessionId), 'Next');
    });

    it('only the host, only before starting, and nothing when alone', async () => {
        const host = await srv.host();
        host.send(KICK_MESSAGE);
        await sleep(50);
        assert.equal(host.left, null);
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(host).length === 2, 'both players');
        guest.send(KICK_MESSAGE);
        await sleep(100);
        assert.equal(host.left, null);
        assert.equal(players(host).length, 2);
        guest.send('ready', true);
        await waitFor(() => stateOf(host).players[guest.sessionId]?.ready, 'guest ready');
        host.send('start');
        await waitFor(() => stateOf(guest).phase === 'map', 'on the map screen');
        host.send(KICK_MESSAGE);
        await sleep(100);
        assert.equal(guest.left, null);
    });

    it('a guest taken out can join again, unless the host turned a code on that they do not know', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId, { name: 'Pat' });
        await waitFor(() => players(host).length === 2, 'both players');
        host.send(KICK_MESSAGE);
        host.send(CODE_MESSAGE, true);
        await waitFor(() => guest.left !== null && codeOf(host), 'out, and a code on');
        await assert.rejects(srv.guest(host.roomId, { name: 'Pat' }), (e) => e.code === ERROR_WRONG_CODE);
        await srv.guest(host.roomId, { name: 'Pat', code: codeOf(host) });
        await waitFor(() => players(host).length === 2, 'back, with the code');
    });
});

describe("the host's game giving up on a guest it no longer hears from (drop)", () => {
    async function playing() {
        const { host, guest } = await onMapScreen();
        host.send('play', 'Map1');
        await waitFor(() => stateOf(host).phase === 'playing' && stateOf(guest).phase === 'playing', 'playing');
        return { host, guest };
    }

    it('takes the guest out while a map is played: the guest is told why (CLOSE_DROPPED), the host is not told a connection dropped, and the lobby waits for another', async () => {
        const { host, guest } = await playing();
        host.send(DROP_MESSAGE);
        await waitFor(() => guest.left !== null, 'the guest out');
        assert.equal(guest.left, CLOSE_DROPPED);
        await waitFor(() => players(host).length === 1, 'the guest gone from the lobby');
        await waitFor(() => stateOf(host).phase === 'lobby', 'back to waiting in the lobby');
        await sleep(50);
        assert.deepEqual(lostMessages(host), []);
        assert.equal(host.left, null);
        const next = await srv.guest(host.roomId, { name: 'Next' });
        await waitFor(() => players(host).length === 2, 'another guest');
        assert.equal(nameOf(host, next.sessionId), 'Next');
    });

    it('only the host, and only while a map is played', async () => {
        const { host, guest } = await onMapScreen();
        host.send(DROP_MESSAGE);
        await sleep(100);
        assert.equal(guest.left, null);
        assert.equal(players(host).length, 2);

        host.send('play', 'Map1');
        await waitFor(() => stateOf(host).phase === 'playing', 'playing');
        guest.send(DROP_MESSAGE);
        await sleep(100);
        assert.equal(host.left, null);
        assert.equal(guest.left, null);
        assert.equal(players(host).length, 2);
    });
});

describe('joining a lobby', () => {
    it('adds the guest, not ready, and both see each other', async () => {
        const host = await srv.host({ name: 'Dan' });
        const guest = await srv.guest(host.roomId, { name: 'Ember' });

        await waitFor(() => players(host).length === 2, 'the guest on the host side');
        await waitFor(() => players(guest).length === 2, 'both on the guest side');

        assert.equal(stateOf(guest).hostId, host.sessionId);
        assert.deepEqual(stateOf(host).players[guest.sessionId], { name: 'Ember', ready: false, look: '', node: 0, nodes: '1000000000', away: false });
    });

    it('turns away a third player: two is the limit', async () => {
        const host = await srv.host();
        await srv.guest(host.roomId);

        await assert.rejects(srv.guest(host.roomId, { name: 'Third' }), /locked/);
    });

    it('cleans names, and tells two players with the same name apart', async () => {
        const host = await srv.host({ name: '  Ember\n\t Fox  ' });
        const guest = await srv.guest(host.roomId, { name: 'ember fox' });
        await waitFor(() => players(host).length === 2, 'both players');

        assert.equal(nameOf(host, host.sessionId), 'Ember Fox');
        assert.equal(nameOf(host, guest.sessionId), 'ember fox 2');
    });

    it('cuts long names and names a nameless player Firedog', async () => {
        const host = await srv.host({ name: 'A very long name for a Firedog player' });
        const guest = await srv.guest(host.roomId, { name: '   ' });
        await waitFor(() => players(host).length === 2, 'both players');

        assert.equal(nameOf(host, host.sessionId), 'A very long name');
        assert.equal(nameOf(host, guest.sessionId), 'Firedog');
    });
});

describe('getting ready', () => {
    it('the guest gets ready and unready; the host stays ready', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);

        guest.send('ready', true);
        await waitFor(() => stateOf(host).players[guest.sessionId]?.ready === true, 'guest ready');
        guest.send('ready', false);
        await waitFor(() => stateOf(host).players[guest.sessionId]?.ready === false, 'guest not ready');

        host.send('ready', false);
        guest.send('ready', 'yes');
        await waitFor(() => stateOf(host).players[guest.sessionId] !== undefined, 'messages processed');
        await new Promise((r) => setTimeout(r, 100));
        assert.equal(stateOf(host).players[host.sessionId].ready, true);
        assert.equal(stateOf(host).players[guest.sessionId].ready, false);
    });
});

describe('starting', () => {
    it('waits for the guest to be ready, only listens to the host, then takes both to the map screen', async () => {
        const host = await srv.host({ mapId: 'Map4' });
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(host).length === 2, 'both players');

        host.send('start');
        guest.send('ready', true);
        await waitFor(() => stateOf(host).players[guest.sessionId]?.ready, 'guest ready');
        assert.equal(stateOf(host).phase, 'lobby');

        guest.send('start');
        await new Promise((r) => setTimeout(r, 100));
        assert.equal(stateOf(host).phase, 'lobby');

        host.send('start');
        await waitFor(() => guest.received.some((m) => m.type === 'start'), 'start on the guest side');
        await waitFor(() => host.received.some((m) => m.type === 'start'), 'start on the host side');

        assert.deepEqual(guest.received.find((m) => m.type === 'start').payload, {});
        await waitFor(() => stateOf(guest).phase === 'map', 'phase map');
        assert.equal(stateOf(guest).mapId, 'Map4');
    });

    it('a host alone cannot start', async () => {
        const host = await srv.host();
        host.send('start');
        await new Promise((r) => setTimeout(r, 100));
        assert.equal(stateOf(host).phase, 'lobby');
    });

    it('once started nobody else can join; the guest gone from a map being played, the lobby waits for someone else', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        guest.send('ready', true);
        await waitFor(() => stateOf(host).players[guest.sessionId]?.ready, 'guest ready');
        host.send('start');
        await waitFor(() => stateOf(host).phase === 'map', 'phase map');
        await assert.rejects(srv.guest(host.roomId, { name: 'Early' }), /locked/);
        host.send('play', 'Map1');
        await waitFor(() => stateOf(host).phase === 'playing', 'phase playing');
        await assert.rejects(srv.guest(host.roomId, { name: 'Third' }), /locked/);

        await guest.leave();
        await waitFor(() => players(host).length === 1, 'guest gone');

        await waitFor(() => stateOf(host).phase === 'lobby', 'back to waiting in the lobby');
        const next = await srv.guest(host.roomId, { name: 'Late' });
        await waitFor(() => players(host).length === 2, 'another guest');
        assert.equal(nameOf(host, next.sessionId), 'Late');
        assert.equal(host.left, null);
    });
});

describe('leaving', () => {
    it('when the guest leaves, the host waits for another one', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(host).length === 2, 'both players');

        await guest.leave();
        await waitFor(() => players(host).length === 1, 'guest gone');

        const next = await srv.guest(host.roomId, { name: 'Next' });
        await waitFor(() => players(host).length === 2, 'the next guest');
        assert.equal(nameOf(host, next.sessionId), 'Next');
    });

    it('when the host leaves, the lobby closes and the guest is told why', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(guest).length === 2, 'both players');

        await host.leave();

        await waitFor(() => guest.left !== null, 'the guest disconnected');
        assert.equal(guest.left, CLOSE_HOST_LEFT);
        await assert.rejects(srv.guest(host.roomId), /not found/);
    });

    it("when the host's connection drops, the lobby closes and the guest is told it was lost", async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(guest).length === 2, 'both players');

        dropConnection(host);

        await waitFor(() => guest.left !== null, 'the guest disconnected');
        assert.equal(guest.left, CLOSE_HOST_LOST);
    });

    it("when the guest's connection drops, the host is told so before the guest goes", async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(host).length === 2, 'both players');
        const heard = [];
        host.onMessage(PLAYER_LOST_MESSAGE, (payload) => heard.push({ payload, players: players(host).length }));

        dropConnection(guest);

        await waitFor(() => players(host).length === 1, 'guest gone');
        assert.deepEqual(heard, [{ payload: { id: guest.sessionId }, players: 2 }]);
        assert.equal(host.left, null);
    });

    it('a guest who leaves goes without that word', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(host).length === 2, 'both players');

        await guest.leave();
        await waitFor(() => players(host).length === 1, 'guest gone');
        await sleep(50);
        assert.deepEqual(lostMessages(host), []);
    });
});

describe('browsing lobbies', () => {
    it('lists lobbies live: host name, rules, version, phase and players, gone when closed', async () => {
        const watcher = srv.track(await srv.client().joinOrCreate(LOBBY_ROOM_NAME, {
            filter: { name: ROOM_NAME },
        }));
        const listing = new Map();
        watcher.onMessage('rooms', (rooms) => { listing.clear(); for (const r of rooms) listing.set(r.roomId, r); });
        watcher.onMessage('+', ([roomId, room]) => listing.set(roomId, room));
        watcher.onMessage('-', (roomId) => listing.delete(roomId));

        const rules = { livesIndex: 1, powerUpIndex: 3, powerDownIndex: 0 };
        const host = await srv.host({ name: 'Dan', mapId: 'Map2', nodes: '1111110000', build: 'b1', rules });
        await waitFor(() => listing.get(host.roomId)?.metadata?.hostName === 'Dan', 'the lobby listed');
        assert.deepEqual(listing.get(host.roomId).metadata, { protocol: PROTOCOL_VERSION, build: 'b1', hostName: 'Dan', phase: 'lobby', rules, code: false });
        assert.equal(listing.get(host.roomId).clients, 1);
        assert.equal(listing.get(host.roomId).maxClients, 2);

        host.send(RULES_MESSAGE, { ...rules, livesIndex: 4 });
        await waitFor(() => listing.get(host.roomId)?.metadata?.rules?.livesIndex === 4, 'the new rules listed');

        const guest = await srv.guest(host.roomId, { nodes: '1111110000', build: 'b1' });
        await waitFor(() => listing.get(host.roomId)?.clients === 2, 'two players listed');

        guest.send('ready', true);
        await waitFor(() => stateOf(host).players[guest.sessionId]?.ready, 'guest ready');
        host.send('start');
        await waitFor(() => listing.get(host.roomId)?.metadata?.phase === 'map', 'listed as on the map screen');

        host.send('play', 'Map6');
        await waitFor(() => listing.get(host.roomId)?.metadata?.phase === 'playing', 'listed as playing');

        await guest.leave();
        await host.leave();
        await waitFor(() => !listing.has(host.roomId), 'the lobby unlisted');
    });

    it("can leave out lobbies of another version (a game may list them instead, to say so)", async () => {
        const watcher = srv.track(await srv.client().joinOrCreate(LOBBY_ROOM_NAME, {
            filter: { name: ROOM_NAME, metadata: { protocol: PROTOCOL_VERSION + 1 } },
        }));
        const seen = [];
        watcher.onMessage('rooms', (rooms) => seen.push(...rooms));
        watcher.onMessage('+', ([, room]) => seen.push(room));

        await srv.host({ name: 'Dan' });
        await new Promise((r) => setTimeout(r, 200));
        assert.deepEqual(seen, []);
    });
});

describe('how each Firedog looks', () => {
    it('is kept as the text each player sent, and too long a text is dropped', async () => {
        const look = JSON.stringify({ skin: 'shinySkin', cosmetics: { head: 'unicornHornOutfit' } });
        const host = await srv.host({ look });
        const guest = await srv.guest(host.roomId, { look: 'x'.repeat(LOOK_MAX_LENGTH + 1) });
        await waitFor(() => players(guest).length === 2, 'both players on the guest side');
        await waitFor(() => players(host).length === 2, 'both players on the host side');

        assert.equal(stateOf(guest).players[host.sessionId].look, look);
        assert.equal(stateOf(host).players[guest.sessionId].look, '');
    });

    it('is empty for a player who sent none, or not text', async () => {
        const host = await srv.host({ look: { skin: 'shinySkin' } });
        await waitFor(() => players(host).length === 1, 'the host');
        assert.equal(stateOf(host).players[host.sessionId].look, '');
    });
});

async function onMapScreen({ nodes = '1111110000', guestNodes = nodes } = {}) {
    const host = await srv.host({ name: 'Dan', nodes });
    const guest = await srv.guest(host.roomId, { name: 'Ember', nodes: guestNodes });
    guest.send('ready', true);
    await waitFor(() => stateOf(host).players[guest.sessionId]?.ready, 'guest ready');
    host.send('start');
    await waitFor(() => guest.received.some((m) => m.type === 'start'), 'start on the guest side');
    await waitFor(() => host.received.some((m) => m.type === 'start'), 'start on the host side');
    await waitFor(() => stateOf(guest).phase === 'map' && stateOf(host).phase === 'map', 'the map screen in both states');
    await waitFor(() => stateOf(guest).players[host.sessionId]?.nodes === nodes, "the host's maps on the guest side");
    return { host, guest };
}

const received = (room, type) => room.received.filter((m) => m.type === type).map((m) => m.payload);

describe('the map screen', () => {
    it("shows each player's cursor to the other; the host's is the lobby's map", async () => {
        const { host, guest } = await onMapScreen();
        host.send('node', 3);
        guest.send('node', 8);
        await waitFor(() => stateOf(guest).players[host.sessionId].node === 3 &&
            stateOf(host).players[guest.sessionId].node === 8, 'both cursors');
        assert.equal(stateOf(guest).mapId, 'Map4');

        for (const bad of [-1, 10, 2.5, '3', null]) guest.send('node', bad);
        guest.send('node', 1);
        await waitFor(() => stateOf(host).players[guest.sessionId].node === 1, 'the good one');
        assert.equal(stateOf(host).mapId, 'Map4');
    });

    it("takes each player's maps from that player's game, and only well formed", async () => {
        const { host, guest } = await onMapScreen({ nodes: '1100000000', guestNodes: '1000000000' });
        for (const bad of ['111', '1111111113', 1111111111, null]) {
            host.send('nodes', bad);
            guest.send('nodes', bad);
        }
        host.send('nodes', '1110000102');
        guest.send('nodes', '1111111111');
        await waitFor(() => stateOf(host).players[host.sessionId].nodes === '1110000102' &&
            stateOf(host).players[guest.sessionId].nodes === '1111111111', "both players' new maps");
        assert.equal(stateOf(guest).players[host.sessionId].nodes, '1110000102');
        assert.equal(stateOf(guest).players[guest.sessionId].nodes, '1111111111');
    });

    it('before the map screen, a cursor does nothing', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(host).length === 2, 'both players');
        host.send('node', 4);
        guest.send('node', 4);
        await new Promise((r) => setTimeout(r, 150));
        assert.deepEqual(players(host).map((p) => p.node), [0, 0]);
    });

    it('the host picks a map open to both, and both go into it', async () => {
        const { host, guest } = await onMapScreen({ nodes: '1110000002', guestNodes: '1101000001' });
        guest.send('play', 'Map1');
        host.send('play', 'Map3');
        host.send('play', 'Map4');
        host.send('play', 'BonusMap3');
        host.send('play', 'Map99');
        await new Promise((r) => setTimeout(r, 150));
        assert.equal(stateOf(host).phase, 'map');

        host.send('play', 'Map2');
        await waitFor(() => received(guest, 'play').length === 1 && received(host, 'play').length === 1, 'play on both');
        assert.deepEqual(received(guest, 'play'), [{ mapId: 'Map2', round: 1 }]);
        assert.deepEqual(received(host, 'play'), [{ mapId: 'Map2', round: 1 }]);
        await waitFor(() => stateOf(guest).phase === 'playing', 'phase playing');
        assert.equal(stateOf(guest).mapId, 'Map2');
        assert.equal(stateOf(guest).round, 1);

        host.send('play', 'Map1');
        await new Promise((r) => setTimeout(r, 100));
        assert.equal(received(guest, 'play').length, 1);
    });

    it("the host's game takes both back to the map screen, and they can play another map", async () => {
        const { host, guest } = await onMapScreen();
        host.send('mapScreen', { cleared: true });
        host.send('play', 'Map1');
        await waitFor(() => stateOf(guest).phase === 'playing', 'phase playing');

        guest.send('mapScreen', { cleared: true });
        await new Promise((r) => setTimeout(r, 100));
        assert.equal(stateOf(guest).phase, 'playing');
        assert.equal(received(guest, 'mapScreen').length, 0);

        host.send('mapScreen', { cleared: true });
        await waitFor(() => received(guest, 'mapScreen').length === 1 && received(host, 'mapScreen').length === 1, 'mapScreen on both');
        assert.deepEqual(received(guest, 'mapScreen'), [{ cleared: true }]);
        await waitFor(() => stateOf(guest).phase === 'map', 'phase map');

        host.send('play', 'Map2');
        await waitFor(() => received(guest, 'play').length === 2, 'the second map');
        assert.deepEqual(received(guest, 'play')[1], { mapId: 'Map2', round: 2 });
        host.send('mapScreen', 'anything');
        await waitFor(() => received(guest, 'mapScreen').length === 2, 'back again');
        assert.deepEqual(received(guest, 'mapScreen')[1], { cleared: false });
    });

    it('when the guest leaves the map screen, the lobby opens again for someone else', async () => {
        const { host, guest } = await onMapScreen();
        await guest.leave();
        await waitFor(() => stateOf(host).phase === 'lobby', 'back to the lobby');

        const next = await srv.guest(host.roomId, { name: 'Next' });
        await waitFor(() => players(host).length === 2, 'the next guest');
        assert.equal(stateOf(host).players[next.sessionId].ready, false);
        next.send('ready', true);
        await waitFor(() => stateOf(host).players[next.sessionId]?.ready, 'the next guest ready');
        host.send('start');
        await waitFor(() => received(next, 'start').length === 1, 'the map screen again');
    });

    it('a host alone cannot pick a map', async () => {
        const { host, guest } = await onMapScreen();
        await guest.leave();
        await waitFor(() => stateOf(host).phase === 'lobby', 'back to the lobby');
        host.send('play', 'Map1');
        await new Promise((r) => setTimeout(r, 100));
        assert.equal(stateOf(host).phase, 'lobby');
    });
});

describe('playing together', () => {
    async function started() {
        const { host, guest } = await onMapScreen();
        host.send('play', 'Map1');
        await waitFor(() => guest.received.some((m) => m.type === 'play'), 'play on the guest side');
        await waitFor(() => host.received.some((m) => m.type === 'play'), 'play on the host side');
        return { host, guest };
    }

    const peers = (room) => room.received.filter((m) => m.type === PEER_MESSAGE).map((m) => m.payload);
    const firedog = (t, x) => ({ t, s: [x, 500, 1, 0, 3, true, null, 'ab'], e: [['bark'], ['fb', 10, 20, 1, 0]] });

    it("passes each player's Firedog to the other one, unchanged, and not back to the sender", async () => {
        const { host, guest } = await started();

        host.send(PEER_MESSAGE, firedog(1000, 12.5));
        guest.send(PEER_MESSAGE, firedog(2000, 99));
        await waitFor(() => peers(guest).length === 1 && peers(host).length === 1, 'one message each way');

        assert.deepEqual(peers(guest), [firedog(1000, 12.5)]);
        assert.deepEqual(peers(host), [firedog(2000, 99)]);
    });

    it('passes them on in the order they were sent', async () => {
        const { host, guest } = await started();
        for (let i = 0; i < 30; i++) host.send(PEER_MESSAGE, { t: i, s: [i] });
        await waitFor(() => peers(guest).length === 30, 'all 30');
        assert.deepEqual(peers(guest).map((m) => m.t), [...Array(30).keys()]);
    });

    it('passes nothing on before a map is being played, nor on the map screen', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(host).length === 2, 'both players');

        host.send(PEER_MESSAGE, firedog(1, 1));
        guest.send(PEER_MESSAGE, firedog(1, 1));
        await new Promise((r) => setTimeout(r, 150));
        assert.deepEqual([peers(host), peers(guest)], [[], []]);

        guest.send('ready', true);
        await waitFor(() => stateOf(host).players[guest.sessionId]?.ready, 'guest ready');
        host.send('start');
        await waitFor(() => stateOf(host).phase === 'map', 'phase map');
        host.send(PEER_MESSAGE, firedog(2, 2));
        host.send(WORLD_MESSAGE, world(2));
        guest.send(PEER_MESSAGE, firedog(2, 2));
        guest.send(REPORT_MESSAGE, { q: 2 });
        await new Promise((r) => setTimeout(r, 150));
        assert.deepEqual([peers(host), peers(guest), ofType(guest, WORLD_MESSAGE), ofType(host, REPORT_MESSAGE)], [[], [], [], []]);
    });

    it('drops messages of the wrong shape or size', async () => {
        const { host, guest } = await started();
        for (const bad of [
            null, 5, 'p', [], {}, { t: 'now', s: [] }, { t: 1 }, { t: 1, s: 'x' },
            { t: 1, s: new Array(200).fill(0) },
            { t: 1, s: [{ nested: true }] },
            { t: 1, s: ['x'.repeat(100)] },
            { t: 1, s: [], e: 'bark' },
            { t: 1, s: [], e: [[]] },
            { t: 1, s: [], e: [[1, 2]] },
            { t: 1, s: [], e: new Array(40).fill(['bark']) },
        ]) {
            host.send(PEER_MESSAGE, bad);
        }
        host.send(PEER_MESSAGE, firedog(7, 7));
        await waitFor(() => peers(guest).length >= 1, 'the good message');
        await new Promise((r) => setTimeout(r, 100));
        assert.deepEqual(peers(guest), [firedog(7, 7)]);
    });

    it('drops what a game sends past its share each second', async () => {
        const { host, guest } = await started();
        const sent = PEER_MESSAGES_PER_SECOND + 40;
        for (let i = 0; i < sent; i++) host.send(PEER_MESSAGE, { t: i, s: [i] });
        await waitFor(() => peers(guest).length >= PEER_MESSAGES_PER_SECOND, 'the allowed messages');
        await new Promise((r) => setTimeout(r, 200));
        assert.equal(peers(guest).length, PEER_MESSAGES_PER_SECOND);
        assert.deepEqual(peers(guest).map((m) => m.t), [...Array(PEER_MESSAGES_PER_SECOND).keys()]);
    });

    const ofType = (room, type) => room.received.filter((m) => m.type === type).map((m) => m.payload);
    const world = (t, extra = {}) => ({ t, q: t, n: [[1, 'e.Goblin', { x: 12.5, image: { $dom: 'goblin' } }]], l: { e: [1] }, ...extra });

    it("passes the host's world to the guest and the guest's reports to the host, unchanged", async () => {
        const { host, guest } = await started();
        host.send(WORLD_MESSAGE, world(1));
        guest.send(REPORT_MESSAGE, { q: 1, h: [[1, 1, 0]], c: 2 });
        await waitFor(() => ofType(guest, WORLD_MESSAGE).length === 1 && ofType(host, REPORT_MESSAGE).length === 1, 'one each way');
        assert.deepEqual(ofType(guest, WORLD_MESSAGE), [world(1)]);
        assert.deepEqual(ofType(host, REPORT_MESSAGE), [{ q: 1, h: [[1, 1, 0]], c: 2 }]);
    });

    it('takes a world only from the host, and reports only from the guest', async () => {
        const { host, guest } = await started();
        guest.send(WORLD_MESSAGE, world(1));
        host.send(REPORT_MESSAGE, { q: 1 });
        host.send(WORLD_MESSAGE, world(2));
        await waitFor(() => ofType(guest, WORLD_MESSAGE).length >= 1, 'the host world');
        await new Promise((r) => setTimeout(r, 100));
        assert.deepEqual(ofType(guest, WORLD_MESSAGE).map((m) => m.t), [2]);
        assert.deepEqual([ofType(host, WORLD_MESSAGE), ofType(guest, REPORT_MESSAGE), ofType(host, REPORT_MESSAGE)], [[], [], []]);
    });

    it('passes a world far bigger than the WebSocket default of 4 KB, and drops one over the limit', async () => {
        const { host, guest } = await started();
        const big = world(1, { pad: 'x'.repeat(WORLD_MAX_LENGTH - 2000) });
        const tooBig = world(2, { pad: 'x'.repeat(WORLD_MAX_LENGTH + 10) });
        host.send(WORLD_MESSAGE, big);
        host.send(WORLD_MESSAGE, tooBig);
        host.send(WORLD_MESSAGE, world(3));
        await waitFor(() => ofType(guest, WORLD_MESSAGE).length >= 2, 'the big world and the small one');
        await new Promise((r) => setTimeout(r, 100));
        assert.deepEqual(ofType(guest, WORLD_MESSAGE).map((m) => m.t), [1, 3]);
        assert.equal(host.left, null);
        assert.equal(guest.left, null);

        guest.send(REPORT_MESSAGE, { q: 1, pad: 'y'.repeat(REPORT_MAX_LENGTH + 10) });
        guest.send(REPORT_MESSAGE, { q: 2 });
        await waitFor(() => ofType(host, REPORT_MESSAGE).length >= 1, 'the small report');
        await new Promise((r) => setTimeout(r, 100));
        assert.deepEqual(ofType(host, REPORT_MESSAGE).map((m) => m.q), [2]);
    });

    it('drops a world without a time, or not an object', async () => {
        const { host, guest } = await started();
        for (const bad of [null, 5, 'w', [], {}, { t: 'now' }, { t: Infinity }]) host.send(WORLD_MESSAGE, bad);
        for (const bad of [null, 5, 'h', []]) guest.send(REPORT_MESSAGE, bad);
        host.send(WORLD_MESSAGE, world(9));
        guest.send(REPORT_MESSAGE, { q: 9 });
        await waitFor(() => ofType(guest, WORLD_MESSAGE).length >= 1 && ofType(host, REPORT_MESSAGE).length >= 1, 'the good ones');
        await new Promise((r) => setTimeout(r, 100));
        assert.deepEqual(ofType(guest, WORLD_MESSAGE).map((m) => m.t), [9]);
        assert.deepEqual(ofType(host, REPORT_MESSAGE).map((m) => m.q), [9]);
    });

    it('passes nothing of the world on before the game has started', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(host).length === 2, 'both players');
        host.send(WORLD_MESSAGE, world(1));
        guest.send(REPORT_MESSAGE, { q: 1 });
        await new Promise((r) => setTimeout(r, 150));
        assert.deepEqual([ofType(guest, WORLD_MESSAGE), ofType(host, REPORT_MESSAGE)], [[], []]);
    });

    it("gives the world its own share each second, apart from the Firedog's", async () => {
        const { host, guest } = await started();
        for (let i = 0; i < PEER_MESSAGES_PER_SECOND; i++) {
            host.send(PEER_MESSAGE, { t: i, s: [i] });
            host.send(WORLD_MESSAGE, { t: i });
        }
        host.send(WORLD_MESSAGE, { t: 999 });
        await waitFor(() => ofType(guest, WORLD_MESSAGE).length >= PEER_MESSAGES_PER_SECOND &&
            peers(guest).length >= PEER_MESSAGES_PER_SECOND, 'both shares');
        await new Promise((r) => setTimeout(r, 200));
        assert.equal(ofType(guest, WORLD_MESSAGE).length, PEER_MESSAGES_PER_SECOND);
        assert.equal(peers(guest).length, PEER_MESSAGES_PER_SECOND);
    });

    it('when the guest leaves mid-game the host stays, and its messages go nowhere', async () => {
        const { host, guest } = await started();
        await guest.leave();
        await waitFor(() => players(host).length === 1, 'guest gone');
        host.send(PEER_MESSAGE, firedog(1, 1));
        await new Promise((r) => setTimeout(r, 100));
        assert.equal(host.left, null);
        assert.deepEqual(peers(host), []);
    });
});

describe('a connection that drops once the game has started', () => {
    async function started() {
        const { host, guest } = await onMapScreen();
        host.send('play', 'Map1');
        await waitFor(() => guest.received.some((m) => m.type === 'play'), 'play on the guest side');
        await waitFor(() => host.received.some((m) => m.type === 'play'), 'play on the host side');
        return { host, guest };
    }
    const reconnects = (room, back = true) => {
        Object.assign(room.reconnection, { enabled: back, minUptime: 0, delay: 20, minDelay: 20, maxDelay: 100 });
        room.reconnected = 0;
        room.onReconnect(() => { room.reconnected++; });
        return room;
    };
    const awayOf = (room, other) => stateOf(room).players[other.sessionId]?.away;
    const peers = (room) => received(room, PEER_MESSAGE);
    const firedog = (t) => ({ t, s: [t] });
    async function keptFor(seconds, body) {
        const was = FiredogRoom.reconnectSeconds;
        FiredogRoom.reconnectSeconds = seconds;
        try { await body(); } finally { FiredogRoom.reconnectSeconds = was; }
    }

    it(`keeps the seat a while (${RECONNECT_SECONDS} s)`, () => {
        assert.equal(FiredogRoom.reconnectSeconds, RECONNECT_SECONDS);
        assert.ok(RECONNECT_SECONDS >= 20 && RECONNECT_SECONDS <= 60);
    });

    it("the guest's: their seat is kept, away; back, they are not, and the game goes on with the same players", async () => {
        const { host, guest } = await started();
        reconnects(guest);
        dropConnection(guest);

        await waitFor(() => awayOf(host, guest) === true, "the host's lobby says the guest is away");
        assert.equal(players(host).length, 2);
        await waitFor(() => guest.reconnected === 1, 'the guest back');
        await waitFor(() => awayOf(host, guest) === false && awayOf(guest, guest) === false, 'no longer away, on both');

        host.send(PEER_MESSAGE, firedog(1));
        guest.send(PEER_MESSAGE, firedog(2));
        await waitFor(() => peers(guest).length === 1 && peers(host).length === 1, 'messages both ways again');
        assert.equal(stateOf(host).phase, 'playing');
        assert.deepEqual(lostMessages(host), []);
        assert.equal(guest.left, null);
        assert.equal(host.left, null);
    });

    it('what the other player sends while they are away goes nowhere (and the sender stays)', async () => {
        const { host, guest } = await started();
        reconnects(guest);
        guest.reconnection.enabled = false;
        dropConnection(guest);
        await waitFor(() => awayOf(host, guest) === true, 'the guest away');
        host.send(PEER_MESSAGE, firedog(1));
        host.send(WORLD_MESSAGE, { t: 1 });
        await sleep(100);
        assert.equal(host.left, null);
        assert.equal(players(host).length, 2);
    });

    it('a guest not back in time is gone, and the host is told the connection was lost; the lobby waits for someone else', async () => {
        await keptFor(0.3, async () => {
            const { host, guest } = await started();
            reconnects(guest, false);
            dropConnection(guest);
            await waitFor(() => awayOf(host, guest) === true, 'the guest away');
            assert.equal(stateOf(host).phase, 'playing');
            await waitFor(() => players(host).length === 1, 'the guest gone', 3000);
            assert.deepEqual(received(host, PLAYER_LOST_MESSAGE), [{ id: guest.sessionId }]);
            assert.equal(host.left, null);
            await waitFor(() => stateOf(host).phase === 'lobby', 'back to waiting in the lobby');
        });
    });

    it('on the map screen likewise; once the guest is gone, the lobby waits for someone else', async () => {
        await keptFor(0.3, async () => {
            const { host, guest } = await onMapScreen();
            reconnects(guest, false);
            dropConnection(guest);
            await waitFor(() => awayOf(host, guest) === true, 'the guest away');
            assert.equal(stateOf(host).phase, 'map');
            await waitFor(() => players(host).length === 1, 'the guest gone', 3000);
            await waitFor(() => stateOf(host).phase === 'lobby', 'back to waiting in the lobby');
        });
    });

    it("the host's: the lobby waits for them, away; back, the game goes on", async () => {
        const { host, guest } = await started();
        reconnects(host);
        dropConnection(host);
        await waitFor(() => awayOf(guest, host) === true, "the guest's lobby says the host is away");
        await waitFor(() => host.reconnected === 1, 'the host back');
        await waitFor(() => awayOf(guest, host) === false, 'no longer away');
        host.send(PEER_MESSAGE, firedog(1));
        await waitFor(() => peers(guest).length === 1, "the host's Firedog again");
        assert.equal(guest.left, null);
        assert.equal(stateOf(guest).hostId, host.sessionId);
    });

    it('a host not back in time closes the lobby; the guest is told the connection was lost', async () => {
        await keptFor(0.3, async () => {
            const { host, guest } = await started();
            reconnects(host, false);
            dropConnection(host);
            await waitFor(() => awayOf(guest, host) === true, 'the host away');
            await waitFor(() => guest.left !== null, 'the guest disconnected', 3000);
            assert.equal(guest.left, CLOSE_HOST_LOST);
        });
    });

    it('no map can be picked while a player is away', async () => {
        const { host, guest } = await onMapScreen();
        reconnects(guest, false);
        dropConnection(guest);
        await waitFor(() => awayOf(host, guest) === true, 'the guest away');
        host.send('play', 'Map1');
        await sleep(150);
        assert.equal(stateOf(host).phase, 'map');
        assert.deepEqual(received(host, 'play'), []);
    });

    it('in the lobby, before the start, a drop is a leave at once (no seat kept)', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(host).length === 2, 'both players');
        reconnects(guest);
        dropConnection(guest);
        await waitFor(() => players(host).length === 1, 'the guest gone');
        assert.deepEqual(received(host, PLAYER_LOST_MESSAGE), [{ id: guest.sessionId }]);
        await sleep(150);
        assert.equal(guest.reconnected, 0);
        assert.equal(players(host).length, 1);
    });

    it('a game whose page closed (going away) once started has left: gone at once, not away', async () => {
        const { host, guest } = await started();
        reconnects(guest, false);
        const client = matchMaker.getLocalRoomById(guest.roomId).clients.find((c) => c.sessionId === guest.sessionId);
        client.ref.close(1001);
        await waitFor(() => players(host).length === 1, 'the guest gone');
        assert.deepEqual(lostMessages(host), []);
    });

    it("the lobby's state keeps how many maps have begun and how the last one ended, for a player who missed the word", async () => {
        const { host, guest } = await started();
        await waitFor(() => stateOf(guest).phase === 'playing', 'playing, in the state');
        assert.deepEqual([stateOf(guest).round, stateOf(guest).cleared], [1, false]);
        host.send('mapScreen', { cleared: true });
        await waitFor(() => stateOf(guest).phase === 'map', 'the map screen');
        assert.deepEqual([stateOf(guest).round, stateOf(guest).cleared], [1, true]);
        host.send('play', 'Map2');
        await waitFor(() => stateOf(guest).phase === 'playing', 'the next map');
        assert.deepEqual([stateOf(guest).round, stateOf(guest).cleared, stateOf(guest).mapId], [2, true, 'Map2']);
        host.send('mapScreen', {});
        await waitFor(() => stateOf(guest).phase === 'map', 'the map screen again');
        assert.deepEqual([stateOf(guest).round, stateOf(guest).cleared], [2, false]);
    });

    it('a game asking whether the server is there is answered at once, a few times a second at most', async () => {
        const { host } = await started();
        host.send(PING_MESSAGE);
        await waitFor(() => received(host, PONG_MESSAGE).length === 1, 'the answer');
        for (let i = 0; i < 20; i++) host.send(PING_MESSAGE);
        await sleep(200);
        assert.ok(received(host, PONG_MESSAGE).length <= 6, `${received(host, PONG_MESSAGE).length} answers`);
    });
});

describe('a player the server closes is told why first (a proxy on the way can lose the close code)', () => {
    const closing = (room) => received(room, CLOSING_MESSAGE);
    const lobbyGone = (room) => waitFor(() => !matchMaker.getLocalRoomById(room.roomId), 'the lobby gone');
    async function graceOf(ms, body) {
        const was = FiredogRoom.closingGraceMs;
        FiredogRoom.closingGraceMs = ms;
        try { await body(); } finally { FiredogRoom.closingGraceMs = was; }
    }
    async function playing() {
        const { host, guest } = await onMapScreen();
        host.send('play', 'Map1');
        await waitFor(() => stateOf(host).phase === 'playing' && stateOf(guest).phase === 'playing', 'playing');
        return { host, guest };
    }

    it(`gives a game ${CLOSING_GRACE_MS} ms to leave by itself`, () => {
        assert.equal(FiredogRoom.closingGraceMs, CLOSING_GRACE_MS);
        assert.ok(CLOSING_GRACE_MS >= 1000 && CLOSING_GRACE_MS <= 5000);
    });

    it('the host leaving: the guest is told CLOSE_HOST_LEFT while still connected, and nobody else gets in meanwhile', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(guest).length === 2, 'both players');

        await host.leave();
        await waitFor(() => closing(guest).length === 1, 'the guest told');
        assert.deepEqual(closing(guest), [{ code: CLOSE_HOST_LEFT }]);
        assert.equal(guest.left, null);
        await assert.rejects(srv.guest(host.roomId, { name: 'Late' }), /locked|not found/);

        await guest.leave();
        await lobbyGone(host);
    });

    it('the same once started, on the map screen or in a map', async () => {
        for (const reach of [onMapScreen, playing]) {
            const { host, guest } = await reach();
            await host.leave();
            await waitFor(() => closing(guest).length === 1, 'the guest told');
            assert.deepEqual(closing(guest), [{ code: CLOSE_HOST_LEFT }]);
            assert.equal(guest.left, null);
            await guest.leave();
            await lobbyGone(host);
        }
    });

    it("the host's connection dropping: CLOSE_HOST_LOST", async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        await waitFor(() => players(guest).length === 2, 'both players');
        dropConnection(host);
        await waitFor(() => closing(guest).length === 1, 'the guest told');
        assert.deepEqual(closing(guest), [{ code: CLOSE_HOST_LOST }]);
    });

    it('a game that does not leave is closed with the code once the time is up', async () => {
        await graceOf(150, async () => {
            const host = await srv.host();
            const guest = await srv.guest(host.roomId);
            await waitFor(() => players(guest).length === 2, 'both players');
            await host.leave();
            await waitFor(() => guest.left !== null, 'the guest closed');
            assert.equal(guest.left, CLOSE_HOST_LEFT);
            assert.deepEqual(closing(guest), [{ code: CLOSE_HOST_LEFT }]);
            await lobbyGone(host);
        });
    });

    it('taken out by the host: told CLOSE_KICKED, and the host cannot start meanwhile', async () => {
        const host = await srv.host();
        const guest = await srv.guest(host.roomId);
        guest.send('ready', true);
        await waitFor(() => players(host).length === 2 && players(host).every((p) => p.ready), 'the guest ready');

        host.send(KICK_MESSAGE);
        await waitFor(() => closing(guest).length === 1, 'the guest told');
        assert.deepEqual(closing(guest), [{ code: CLOSE_KICKED }]);
        host.send('start');
        await sleep(100);
        assert.equal(stateOf(host).phase, 'lobby');
        assert.deepEqual(received(guest, 'start'), []);

        await guest.leave();
        await waitFor(() => players(host).length === 1, 'the guest gone');
        assert.deepEqual(lostMessages(host), []);
        assert.equal(host.left, null);
    });

    it("dropped by the host's game: told CLOSE_DROPPED, and the lobby waits for another", async () => {
        const { host, guest } = await playing();
        host.send(DROP_MESSAGE);
        await waitFor(() => closing(guest).length === 1, 'the guest told');
        assert.deepEqual(closing(guest), [{ code: CLOSE_DROPPED }]);
        await guest.leave();
        await waitFor(() => players(host).length === 1 && stateOf(host).phase === 'lobby', 'the lobby waiting again');
        assert.deepEqual(lostMessages(host), []);
    });

    it('a guest away when the host leaves is told once it is back', async () => {
        const { host, guest } = await playing();
        Object.assign(guest.reconnection, { enabled: true, minUptime: 0, delay: 400, minDelay: 400, maxDelay: 400 });
        let back = false;
        guest.onReconnect(() => { back = true; });
        dropConnection(guest);
        await waitFor(() => stateOf(host).players[guest.sessionId]?.away === true, 'the guest away');

        await host.leave();
        await waitFor(() => back, 'the guest back');
        await waitFor(() => closing(guest).length === 1, 'the guest told');
        assert.deepEqual(closing(guest), [{ code: CLOSE_HOST_LEFT }]);
        await guest.leave();
        await lobbyGone(host);
    });

    it('a player leaving while the lobby closes keeps no seat', async () => {
        const { host, guest } = await playing();
        await host.leave();
        await waitFor(() => closing(guest).length === 1, 'the guest told');
        Object.assign(guest.reconnection, { enabled: true, minUptime: 0, delay: 20, minDelay: 20, maxDelay: 50 });
        dropConnection(guest);
        await lobbyGone(host);
    });
});
