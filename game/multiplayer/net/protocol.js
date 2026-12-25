// Shared with the server: server/src/protocol.mjs has the same values (server/test/protocol.test.mjs
// checks). No imports here: that test loads this file on its own.

// Raise on any message change: lobbies only list and accept players on the same version.
export const PROTOCOL_VERSION = 16;

export const ROOM_NAME = 'firedog';
export const LOBBY_ROOM_NAME = 'lobby';
export const MAX_PLAYERS = 2;
export const NAME_MAX_LENGTH = 16;

export const MAP_IDS = Object.freeze([
    'Map1', 'Map2', 'Map3', 'Map4', 'Map5', 'Map6', 'Map7',
    'BonusMap1', 'BonusMap2', 'BonusMap3',
]);
export const DEFAULT_MAP_ID = 'Map1';

export const Phase = Object.freeze({ LOBBY: 'lobby', MAP: 'map', PLAYING: 'playing' });

// The map screen: 'node' is a player's cursor (an index in MAP_IDS), 'nodes' their maps, one
// character per map; 'play' is the host's pick, 'mapScreen' the way back once a map is over.
export const NODE_LOCKED = '0';
export const NODE_OPEN = '1';
export const NODE_SEALED = '2'; // on the map, not open yet (Bonus Map 3 until both bosses fall)
export const DEFAULT_NODES = NODE_OPEN + NODE_LOCKED.repeat(MAP_IDS.length - 1);

export function isNodes(value) {
    return typeof value === 'string' && value.length === MAP_IDS.length && /^[012]+$/.test(value);
}

export function isNode(value) {
    return Number.isInteger(value) && value >= 0 && value < MAP_IDS.length;
}

export function openToAll(nodesList, index) {
    return nodesList.length > 0 && isNode(index) &&
        nodesList.every((nodes) => isNodes(nodes) && nodes[index] === NODE_OPEN);
}

export const CLOSE_HOST_LEFT = 4201;
export const CLOSE_HOST_LOST = 4202;
// To the host, just before a guest whose connection dropped goes: { id }.
export const PLAYER_LOST_MESSAGE = 'lost';
// A player who left: consented, normal, going away, or no code. Any other is a dropped connection.
export const LEFT_CLOSE_CODES = Object.freeze([4000, 1000, 1001, 1005]);
export function isLostCode(code) {
    return Number.isInteger(code) && !LEFT_CLOSE_CODES.includes(code);
}

// Once the game has started, a dropped player keeps their seat RECONNECT_SECONDS (LobbyPlayer.away)
// while the SDK reconnects; nothing sent meanwhile reaches them. Before the start a drop is a leave.
export const RECONNECT_SECONDS = 60;
// Answered at once, a few a second at most.
export const PING_MESSAGE = 'ping';
export const PONG_MESSAGE = 'pong';
// A join turned away: the protocol or the build differs.
export const ERROR_WRONG_VERSION = 4301;

// Join codes: made up by the server (no 0, O, 1 or I), seen in the lobby, listed only as `code: true`.
// After WRONG_CODES_PER_MINUTE wrong ones a lobby turns every try away for a minute.
export const CODE_MESSAGE = 'code';
export const CODE_LENGTH = 4;
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const WRONG_CODES_PER_MINUTE = 10;
export const ERROR_WRONG_CODE = 4302;
export const ERROR_TOO_MANY_CODES = 4303;

export function cleanCode(raw) {
    if (typeof raw !== 'string' || raw.length > 4 * CODE_LENGTH) return '';
    const code = raw.replace(/[\s-]/g, '').toUpperCase();
    return code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c)) ? code : '';
}

// Before the start only. The guest may join again, unless the lobby has a code they do not know.
export const KICK_MESSAGE = 'kick';
export const CLOSE_KICKED = 4203;
// While playing: the host's game gave up on a silent guest (SILENT_GIVE_UP_MS in coopSession.js).
export const DROP_MESSAGE = 'drop';
export const CLOSE_DROPPED = 4204;

// Just before the server closes a player with CLOSE_HOST_LEFT, CLOSE_HOST_LOST, CLOSE_KICKED or
// CLOSE_DROPPED: { code }. A proxy on the way can lose the close code (the browser then sees 1006, a
// dropped connection), so the game takes the code from this and leaves by itself.
export const CLOSING_MESSAGE = 'closing';
export const CLOSING_CODES = Object.freeze([CLOSE_HOST_LEFT, CLOSE_HOST_LOST, CLOSE_KICKED, CLOSE_DROPPED]);

// The host's difficulty for the session: for lives and the power up and down rates, an index into
// LIVES_OPTIONS / SPAWN_OPTIONS (config/difficultySettings.js). A change unreadies the guest.
export const RULES_MESSAGE = 'rules';
export const LIVES_CHOICES = 5;
export const SPAWN_CHOICES = 4;
export const DEFAULT_RULES = Object.freeze({ livesIndex: 2, powerUpIndex: 2, powerDownIndex: 2 });

const isChoice = (value, count) => Number.isInteger(value) && value >= 0 && value < count;

export function cleanRules(raw, fallback = DEFAULT_RULES) {
    const rules = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    return {
        livesIndex: isChoice(rules.livesIndex, LIVES_CHOICES) ? rules.livesIndex : fallback.livesIndex,
        powerUpIndex: isChoice(rules.powerUpIndex, SPAWN_CHOICES) ? rules.powerUpIndex : fallback.powerUpIndex,
        powerDownIndex: isChoice(rules.powerDownIndex, SPAWN_CHOICES) ? rules.powerDownIndex : fallback.powerDownIndex,
    };
}

// Two games play together only on the same game code (net/build.js), not just the same protocol:
// an enemy that moved differently would put them out of step.
export const BUILD_MAX_LENGTH = 24;

export function cleanBuild(raw) {
    return typeof raw === 'string' && raw.length <= BUILD_MAX_LENGTH && /^[0-9a-z]*$/.test(raw) ? raw : '';
}

// server/: npm start
export const DEFAULT_SERVER_URL = 'http://localhost:2567';

export function cleanName(raw) {
    const text = String(raw ?? '')
        .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    return Array.from(text).slice(0, NAME_MAX_LENGTH).join('').trim() || 'Firedog';
}

// 'p', about PEER_SEND_HZ a second, passed on unchanged:
// { t: the sender's clock (ms), s: [the Firedog's values], e: [[event, ...args]] (optional) }
export const PEER_MESSAGE = 'p';
export const PEER_SEND_HZ = 20;
export const PEER_MAX_VALUES = 96;
export const PEER_MAX_EVENTS = 16;
export const PEER_MAX_EVENT_ARGS = 8;
export const PEER_MAX_STRING = 32;

const isPeerValue = (value) =>
    value === null || typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value)) ||
    (typeof value === 'string' && value.length <= PEER_MAX_STRING);

export function isPeerMessage(message) {
    if (!message || typeof message !== 'object' || Array.isArray(message)) return false;
    if (typeof message.t !== 'number' || !Number.isFinite(message.t)) return false;
    const { s, e } = message;
    if (!Array.isArray(s) || s.length > PEER_MAX_VALUES || !s.every(isPeerValue)) return false;
    if (e === undefined) return true;
    return Array.isArray(e) && e.length <= PEER_MAX_EVENTS && e.every((event) =>
        Array.isArray(event) && event.length >= 1 && event.length <= PEER_MAX_EVENT_ARGS &&
        typeof event[0] === 'string' && event.every(isPeerValue));
}

// 'w' host -> guest with each Firedog, 'h' guest -> host: see game/multiplayer/worldSync.js.
// The server passes each on unchanged, only from the right seat, and only under its size.
export const WORLD_MESSAGE = 'w';
export const REPORT_MESSAGE = 'h';
export const WORLD_MAX_LENGTH = 96 * 1024; // as JSON text
export const REPORT_MAX_LENGTH = 64 * 1024;
// its WebSocket limit
export const MAX_MESSAGE_BYTES = 256 * 1024;

function jsonLength(value) {
    try {
        return JSON.stringify(value).length;
    } catch {
        return Infinity;
    }
}

export function isWorldMessage(message) {
    if (!message || typeof message !== 'object' || Array.isArray(message)) return false;
    if (typeof message.t !== 'number' || !Number.isFinite(message.t)) return false;
    return jsonLength(message) <= WORLD_MAX_LENGTH;
}

export function isReportMessage(message) {
    if (!message || typeof message !== 'object' || Array.isArray(message)) return false;
    return jsonLength(message) <= REPORT_MAX_LENGTH;
}

// The server keeps a look as text and only checks its size (net/look.js reads it).
export const LOOK_MAX_LENGTH = 400;

export function cleanLook(raw) {
    return typeof raw === 'string' && raw.length <= LOOK_MAX_LENGTH ? raw : '';
}
