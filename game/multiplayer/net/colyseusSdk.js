// Loads the Colyseus SDK (game/vendor/colyseus.js, its browser build) the first time multiplayer
// needs it, so singleplayer never loads it.
let loading = null;

export function loadColyseus() {
    if (globalThis.Colyseus?.Client) return Promise.resolve(globalThis.Colyseus);

    loading ??= import('../../vendor/colyseus.js').then(() => {
        if (!globalThis.Colyseus?.Client) throw new Error('The Colyseus SDK did not load.');
        return globalThis.Colyseus;
    }).catch((error) => {
        loading = null;
        throw error;
    });

    return loading;
}
