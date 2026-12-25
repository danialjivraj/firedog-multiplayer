import { DEFAULT_SERVER_URL, cleanName } from '../../multiplayer/net/protocol.js';

export function playerName(game) {
    return cleanName(game.multiplayerName ?? '');
}

export function serverUrl(game) {
    return game.multiplayerServer || DEFAULT_SERVER_URL;
}

// A bare host or host:port gets http://, an empty box means the default server; null if not an address.
export function normalizeServerUrl(raw) {
    const text = String(raw ?? '').trim();
    if (!text) return DEFAULT_SERVER_URL;

    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`;
    let url;
    try {
        url = new URL(withScheme);
    } catch {
        return null;
    }
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol) || !url.hostname) return null;

    return `${url.protocol}//${url.host}${url.pathname}`.replace(/\/+$/, '');
}
