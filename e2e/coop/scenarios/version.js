// A lobby on another build: listed as such and not joined.
'use strict';

module.exports = {
    name: 'version',
    title: 'a lobby of another version of the game is listed as such, and not joined',
    async run(h) {
        await h.endSession();
        const host = h.window('host');
        const other = h.window('other');
        await h.load(host);
        await h.load(other);
        await h.run(other, "game.net._build = () => 'anotherbuild';");
        await h.online(host, 'Dan', h.relays.host.port);
        await h.press(host, 'Down');
        await h.press(host, 'Enter');
        await h.waitFor(host, (v) => v.panel === 'Lobby' && v.slots.length === 2, 'the host in its lobby');

        await h.online(other, 'Pyro', h.relays.guest.port);
        await h.press(other, 'Down', 2);
        await h.press(other, 'Enter');
        const list = await h.waitFor(other, (v) => v.panel === 'Join a Lobby' && v.lobbies.length === 1, 'the lobby listed', 15000);
        h.record('the list, on the other build', list);
        h.check('it is listed as another version, greyed', list.incompatible.length === 1 && /A different version of Firedog/.test(list.lobbies[0]), list.lobbies);
        await h.shot(other, 'version-list');

        await h.press(other, 'Enter');
        const refused = await h.waitFor(other, (v) => v.tone === 'failed', 'the refusal', 5000);
        h.check('choosing it says why it cannot be joined, and stays on the list',
            refused.panel === 'Join a Lobby' && /different version of Firedog/.test(refused.status || ''), { panel: refused.panel, status: refused.status });
        await h.sleep(500);
        const hostView = await h.view(host);
        h.check('the host still waits for a guest', /Waiting for a second/.test(hostView.slots[1] || ''), hostView.slots);

        const joined = await h.run(other, `
            const id = game.net.lobbies[0]?.roomId;
            try { await game.net.client.joinById(id, { protocol: (await import('${h.GAME_URL}multiplayer/net/protocol.js')).PROTOCOL_VERSION, build: 'anotherbuild', name: 'Pyro' }); return 'joined'; }
            catch (error) { return String(error.message || error); }`);
        h.check('the server turns away a join from another build', /different version/.test(joined), joined);
    },
};
