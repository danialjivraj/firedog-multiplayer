// Join codes, and the host removing the guest.
'use strict';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const PROXY = process.argv.includes('--proxy');

module.exports = {
    name: 'codes',
    title: 'join codes, and the host removing the guest',
    async run(h) {
        if (!PROXY) return this.play(h);
        for (const r of Object.values(h.relays)) r.loseCloses(true);
        try {
            await this.play(h);
        } finally {
            for (const r of Object.values(h.relays)) r.loseCloses(false);
        }
    },
    async play(h) {
        const { host, guest } = await h.fresh('codes');
        await h.online(host, 'Dan', h.relays.host.port);
        await h.press(host, 'Down');
        await h.press(host, 'Enter');
        let lobby = await h.waitFor(host, (v) => v.panel === 'Lobby' && v.slots.length === 2, 'the host in its lobby');
        h.check('a new lobby has no code (the host never chose one)', lobby.code?.chosen === 'Off', lobby.code);

        await h.press(host, 'Up');
        lobby = await h.view(host);
        h.check('the Join Code row is just above Start Game', lobby.focused === 'Join Code', lobby.focused);
        await h.press(host, 'Right');
        lobby = await h.waitFor(host, (v) => v.code?.chosen === 'On' && /^[A-Z2-9]{4}$/.test(v.code.code ?? ''), 'a code on the host lobby');
        const code = lobby.code.code;
        h.record('the code', code);
        h.check('the host sees the code, and is told the friend needs it', /with the code/.test(lobby.status ?? ''), lobby.status);
        await h.shot(host, 'codes-host-lobby');

        await h.online(guest, 'Pyro', h.relays.guest.port);
        await h.press(guest, 'Down', 2);
        await h.press(guest, 'Enter');
        let list = await h.waitFor(guest, (v) => v.panel === 'Join a Lobby' && v.lobbies.length === 1, 'the lobby listed', 15000);
        h.check('the lobby list says a code is needed, and not which', /^Dan'slobbyCode/.test(list.lobbies[0].replace(/\s/g, '')) && !list.lobbies[0].includes(code), list.lobbies[0]);

        await h.sleep(300);
        const before = await h.view(guest);
        await h.press(guest, 'Enter');
        list = await h.waitFor(guest, (v) => v.entry?.editing, 'the code box, typing in it');
        h.check('the code box opens, ready to type in, and says what to do', /Join Code for Dan's lobby/.test(list.entry.caption) && /Type the code/.test(list.status ?? ''), list);
        h.check('the box is over the menu: Join a Lobby keeps its size', list.panel === 'Join a Lobby' && same(list.card, before.card), { before: before.card, with: list.card });
        await h.shot(guest, 'codes-guest-box');

        await h.press(guest, 'Escape');
        const closed = await h.waitFor(guest, (v) => !v.entry, 'the code box closed');
        h.check('Escape closes the box, and the list is as it was', closed.panel === 'Join a Lobby' && closed.lobbies.length === 1 && same(closed.card, before.card) && !closed.status,
            { panel: closed.panel, card: closed.card, status: closed.status });
        await h.press(guest, 'Enter');
        list = await h.waitFor(guest, (v) => v.entry?.editing, 'the code box again');

        const wrong = code === 'ZZZZ' ? 'YYYY' : 'ZZZZ';
        await h.type(guest, wrong.toLowerCase());
        await h.press(guest, 'Enter');
        list = await h.waitFor(guest, (v) => /not the code/.test(v.status ?? ''), 'the wrong code turned away');
        h.check('a wrong code is turned away, and the box is ready for another go', list.panel === 'Join a Lobby' && list.entry?.editing, list);
        lobby = await h.view(host);
        h.check('...and nobody joined the host', /Waiting for a second/.test(lobby.slots[1]), lobby.slots);

        h.check('the wrong code is selected, to type over', await h.run(guest, `const i = document.querySelector('.mp-code-entry input'); return i.selectionStart === 0 && i.selectionEnd === i.value.length && i.value.length > 0;`), null);
        await h.type(guest, `${code.slice(0, 2).toLowerCase()} ${code.slice(2).toLowerCase()}`);
        await h.press(guest, 'Enter');
        await h.waitFor(guest, (v) => v.panel === 'Lobby' && v.slots.length === 2 && /Pyro/.test(v.slots[1]), 'the guest in the lobby with the code');
        lobby = await h.waitFor(host, (v) => /Pyro/.test(v.slots[1] ?? ''), 'the guest on the host lobby');
        h.check('the right code gets the guest in', true);
        const guestLobby = await h.view(guest);
        h.check('the guest sees the code, and cannot change it', guestLobby.code?.code === code && guestLobby.code.locked === true, guestLobby.code);

        h.check('the host has Remove on the guest\'s seat', !!lobby.remove, lobby.slots);
        for (let i = 0; i < 8 && (await h.view(host)).focused !== 'Remove'; i++) await h.press(host, 'Up');
        lobby = await h.view(host);
        h.check('Remove takes the focus, above the join code', lobby.focused === 'Remove', lobby.focused);
        await h.shot(host, 'codes-host-remove');
        await h.press(host, 'Enter');
        list = await h.waitFor(guest, (v) => v.panel === 'Join a Lobby', 'the guest back on the list', 8000);
        h.check('the guest is back on the list, told the host removed them', /The host removed you/.test(list.status ?? ''), list.status);
        lobby = await h.waitFor(host, (v) => /Waiting for a second/.test(v.slots[1] ?? ''), 'the seat empty again');
        h.check('the host is told, with the code on: no hint to turn it on', /^Removed Pyro from the lobby\.$/.test(lobby.status ?? ''), lobby.status);
        h.check('the host does not hear that a connection dropped', !(await h.run(host, 'return game.net.lostPlayers.size;')), null);

        for (let i = 0; i < 8 && (await h.view(host)).focused !== 'Join Code'; i++) await h.press(host, 'Down');
        await h.press(host, 'Left');
        await h.waitFor(host, (v) => v.code?.chosen === 'Off', 'the code off');
        list = await h.waitFor(guest, (v) => v.lobbies.length === 1 && !/Code/.test(v.lobbies[0]), 'the lobby listed with no code');
        await h.sleep(300);
        await h.press(guest, 'Enter');
        await h.waitFor(guest, (v) => v.panel === 'Lobby' && /Pyro/.test(v.slots[1] ?? ''), 'the guest in, with no code');
        h.check('with the code off, the guest gets in without one', true);

        await h.waitFor(host, (v) => /Pyro/.test(v.slots[1] ?? ''), 'the guest on the host lobby again');
        for (let i = 0; i < 8 && (await h.view(host)).focused !== 'Join Code'; i++) await h.press(host, 'Down');
        await h.press(host, 'Right');
        await h.waitFor(host, (v) => v.code?.chosen === 'On', 'the code on again');
        await h.choose(host, 'Leave Lobby');
        await h.waitFor(host, (v) => v.panel === 'Multiplayer', 'the host back on the Multiplayer menu');
        await h.waitFor(guest, (v) => v.panel === 'Join a Lobby' && /closed the lobby/.test(v.status ?? ''), 'the guest told the lobby closed');
        await h.choose(host, 'Create Lobby', { key: 'Up' });
        lobby = await h.waitFor(host, (v) => v.panel === 'Lobby' && v.code?.chosen === 'On' && /^[A-Z2-9]{4}$/.test(v.code.code ?? ''), 'the new lobby with a code from the start');
        h.check("the host's choice is kept: the next lobby has a code from the start", lobby.code.chosen === 'On', lobby.code);
        list = await h.waitFor(guest, (v) => v.lobbies.length === 1 && /Code/.test(v.lobbies[0]), 'the new lobby listed as needing a code');
        h.check('...and is listed so at once', true);

        const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
        h.check('no errors on either game', errors.length === 0, errors.slice(0, 5));
    },
};
