// A player leaving mid-map: the run is over for the other one too, who goes back to the lobby.
'use strict';

const PARTS = ['menu', 'closed', 'end', 'hostmenu', 'proxy'];
const ONLY = (process.argv.find((arg) => arg.startsWith('--only=')) ?? '').slice('--only='.length);
const RUN_OVER = 'The co-op run is over.';
const LOOK = `(() => {
    const root = document.querySelector('#menu-layer');
    const panel = [...document.querySelectorAll('#menu-layer .menu-panel')].find((p) => !p.hidden);
    const css = (el) => (el ? getComputedStyle(el) : null);
    return {
        root: root ? { opacity: css(root).opacity, display: css(root).display, visibility: css(root).visibility } : null,
        panel: panel ? { opacity: css(panel).opacity, display: css(panel).display, visibility: css(panel).visibility, entering: panel.classList.contains('is-entering') } : null,
        canvas: document.querySelector('canvas')?.style.opacity ?? null,
    };
})()`;

module.exports = {
    name: 'leave',
    title: 'a player leaving mid-map: the run is over for both, the host back in its lobby (open again), the guest on the lobby list',
    async run(h) {
        if (ONLY && !PARTS.includes(ONLY)) throw new Error(`no part "${ONLY}": there are ${PARTS.join(', ')}`);
        const want = (part) => !ONLY || ONLY === part;
        const unlock = async (host, guest) => { await h.run(host, h.UNLOCK_ALL); await h.run(guest, h.UNLOCK_ALL); };

        async function playing(tag) {
            const { host, guest } = await h.session({ tag: `leave ${tag}`, setup: unlock });
            for (const win of [host, guest]) await h.run(win, h.NO_SPAWNS + h.KEEP_ALIVE);
            await h.sleep(1000);
            return { host, guest };
        }

        async function stays(win, who, why, panel, label) {
            const over = await h.within(10000, async () => { const s = await h.state(win); return s.coop.runOver ? s : null; });
            h.check(`${label}: the run is over for the ${who} too, and its game says why`,
                !!over && over.coop.notices.includes(`${why}\n${RUN_OVER}`) && over.coop.held && over.players.length === 1,
                over && { notices: over.coop.notices, held: over.coop.held, players: over.players.length });
            if (!over) {
                const s = await h.state(win);
                h.record(`${label}: instead the ${who}'s game shows`, { notices: s.coop.notices, hold: s.coop.hold });
                return null;
            }
            const t1 = (await h.state(win)).time;
            await h.sleep(500);
            const t2 = (await h.state(win)).time;
            h.check(`${label}: meanwhile the ${who}'s play stands still`, t1 === t2, { t1, t2 });
            await h.shot(win, `leave-${label.replace(/\W+/g, '-')}-run-over`);
            const back = await h.within(8000, async () => { const v = await h.view(win); return v.panel === panel ? v : null; });
            const s = await h.state(win);
            h.check(`${label}: then the ${who} is back on ${panel}, told why`, !!back && back.status === why && back.tone === 'info'
                && !s.coop.active && !s.coop.runOver && !s.inGame && !s.cutscene,
                { panel: back?.panel ?? (await h.view(win)).panel, status: back?.status, tone: back?.tone, active: s.coop.active, inGame: s.inGame });
            await h.sleep(1000);
            const look = await win.webContents.executeJavaScript(LOOK);
            h.check(`${label}: ...and the ${who} sees it (the menu fully shown a second on)`, look.root?.opacity === '1' && look.panel?.opacity === '1' && look.panel?.visibility === 'visible', look);
            await h.shot(win, `leave-${label.replace(/\W+/g, '-')}-back`);
            return { view: back, state: s };
        }

        async function hostLeavesByMenu(label) {
            const { host, guest } = await playing(label);
            await h.press(host, 'Escape');
            await h.waitFor(host, (v) => v.panel === 'Paused', 'the host paused', 4000);
            await h.choose(host, 'Back to Main Menu');
            const left = await h.waitFor(host, (v) => v.panel === 'Main Menu', 'the host on the main menu', 8000);
            const hs = await h.state(host);
            h.check(`${label}: the host who left is on the main menu at once, out of the shared game and the lobby`,
                left.panel === 'Main Menu' && !hs.coop.active && !hs.coop.inLobby && !hs.coop.runOver,
                { active: hs.coop.active, inLobby: hs.coop.inLobby });
            const back = await stays(guest, 'guest', 'Dan left the game.', 'Join a Lobby', label);
            if (back) h.check(`${label}: the host's lobby closed with it: none listed`, back.view.lobbies.length === 0, { lobbies: back.view.lobbies });
            const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
            h.check(`${label}: no errors on either game`, errors.length === 0, errors.slice(0, 5));
        }

        async function hostCloses(label) {
            const { host, guest } = await playing(label);
            const hostErrors = h.errorsOf(host);
            host.close();
            const back = await stays(guest, 'guest', 'Dan left the game.', 'Join a Lobby', label);
            if (back) h.check(`${label}: the host's lobby closed with it: none listed`, back.view.lobbies.length === 0, { lobbies: back.view.lobbies });
            const errors = [...hostErrors, ...h.errorsOf(guest)];
            h.check(`${label}: no errors on either game`, errors.length === 0, errors.slice(0, 5));
        }

        async function guestLeavesByMenu(label) {
            const { host, guest } = await playing(label);
            await h.press(guest, 'Escape');
            await h.waitFor(guest, (v) => v.panel === 'Paused', 'the guest paused', 4000);
            await h.choose(guest, 'Back to Main Menu');
            await h.waitFor(guest, (v) => v.panel === 'Main Menu', 'the guest on the main menu', 8000);
            await stays(host, 'host', 'Pyro left the game.', 'Lobby', label);
            const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
            h.check(`${label}: no errors on either game`, errors.length === 0, errors.slice(0, 5));
        }

        if (want('menu')) {
            const { host, guest } = await playing('menu');
            await h.press(guest, 'Escape');
            await h.waitFor(guest, (v) => v.panel === 'Paused', 'the guest paused', 4000);
            await h.choose(guest, 'Back to Main Menu');
            const left = await h.waitFor(guest, (v) => v.panel === 'Main Menu', 'the guest on the main menu', 8000);
            const gs = await h.state(guest);
            h.check('menu: the guest who left is on the main menu at once, out of the shared game and the lobby',
                left.panel === 'Main Menu' && !gs.coop.active && !gs.coop.inLobby && !gs.coop.runOver && gs.coop.notices.length === 0,
                { active: gs.coop.active, inLobby: gs.coop.inLobby, notices: gs.coop.notices });

            const back = await stays(host, 'host', 'Pyro left the game.', 'Lobby', 'menu');
            if (back) {
                h.check("menu: the host's lobby is open again, its second seat waiting for a player",
                    back.state.coop.inLobby && back.state.coop.phase === 'lobby' && back.view.slots.length === 2 && /Waiting for a second/.test(back.view.slots[1] ?? ''),
                    { inLobby: back.state.coop.inLobby, phase: back.state.coop.phase, slots: back.view.slots });
            }

            await h.press(guest, 'Enter');
            await h.waitFor(guest, (v) => v.panel === 'Play', 'the guest on the Play menu');
            await h.press(guest, 'Down');
            await h.press(guest, 'Enter');
            await h.waitFor(guest, (v) => v.panel === 'Multiplayer' && v.tone === 'online', 'the guest online again', 20000);
            await h.choose(guest, 'Join a Lobby');
            const list = await h.within(15000, async () => { const v = await h.view(guest); return v.panel === 'Join a Lobby' && v.lobbies.length === 1 ? v : null; });
            h.check("menu: the host's lobby is listed again", !!list && /Dan/.test(list.lobbies[0] ?? ''), list && { lobbies: list.lobbies });
            if (list) {
                await h.sleep(300);
                await h.press(guest, 'Enter');
                const again = await h.within(10000, async () => {
                    const v = await h.view(guest);
                    return v.panel === 'Lobby' && v.slots.length === 2 && /Pyro/.test(v.slots[1] ?? '') ? v : null;
                });
                h.check('menu: ...and the guest gets in again', !!again, again && { slots: again.slots });
            }
            const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
            h.check('menu: no errors on either game', errors.length === 0, errors.slice(0, 5));
        }

        if (want('closed')) await hostCloses('closed');
        if (want('hostmenu')) await hostLeavesByMenu('hostmenu');

        if (want('proxy')) {
            for (const r of Object.values(h.relays)) r.loseCloses(true);
            try {
                await hostLeavesByMenu('proxy, host menu');
                await hostCloses('proxy, host closed');
                await guestLeavesByMenu('proxy, guest menu');
            } finally {
                for (const r of Object.values(h.relays)) r.loseCloses(false);
            }
        }

        if (want('end')) {
            const { host, guest } = await playing('end');
            const before = (await h.state(host)).credit;
            await h.run(host, 'game.coins = 120; return true;');
            await h.sleep(600);
            await h.run(host, 'game.enterCabin(); return true;');
            const inEnd = (s) => s && s.cutscene && s.end;
            await h.waitFor(host, inEnd, "the host's end cutscene", 10000, h.state);
            await h.waitFor(guest, inEnd, "the guest's end cutscene", 10000, h.state);
            await h.waitFor(host, (s) => s && s.ready, "the host's end cutscene faded in", 10000, h.state);
            const inCabin = await h.state(host);
            h.record('end: the host in the cabin', { before, credit: inCabin.credit, saved: inCabin.savedCredit });
            await h.sleep(800);
            const guestErrors = h.errorsOf(guest);
            guest.close();

            const over = await h.within(10000, async () => { const s = await h.state(host); return s.coop.runOver ? s : null; });
            h.check('end: the run is over for the host too, the end cutscene standing still under the notice',
                !!over && over.coop.notices.includes(`Pyro left the game.\n${RUN_OVER}`) && over.cutscene && over.end,
                over && { notices: over.coop.notices, cutscene: over.cutscene, end: over.end });
            await h.press(host, 'Enter');
            await h.sleep(300);
            const still = await h.state(host);
            h.check("end: the host's Enter moves the story on no more", still.cutscene && still.end && still.coop.runOver, { cutscene: still.cutscene, end: still.end });
            await h.shot(host, 'leave-end-run-over');

            const back = await h.within(8000, async () => { const v = await h.view(host); return v.panel === 'Lobby' ? v : null; });
            h.check("end: then the host is back in its lobby, told why", !!back && back.status === 'Pyro left the game.', back && { status: back.status });
            const announced = await h.within(4000, async () => { const s = await h.state(host); return s.coinToasts > 0 ? s : null; });
            const now = await h.state(host);
            h.check("end: the map was won: the host keeps the cabin's credit coins, and is told of them on the way",
                !!announced && now.credit === before + 120 && now.savedCredit === before + 120,
                { before, credit: now.credit, saved: now.savedCredit, toasts: announced?.coinToasts ?? 0 });
            await h.shot(host, 'leave-end-host-lobby');
            const errors = [...h.errorsOf(host), ...guestErrors];
            h.check('end: no errors on either game', errors.length === 0, errors.slice(0, 5));
        }
    },
};
