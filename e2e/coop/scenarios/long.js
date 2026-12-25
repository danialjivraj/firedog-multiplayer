// Five maps in a row: the games stay in step and nothing piles up (lists, listeners, timers, memory).
'use strict';

const MAPS = [['Map1', 0], ['Map2', 1], ['Map4', 3], ['Map5', 4], ['Map6', 5]];
const PLAY_MS = 20000;
const AFTER_RESTART_MS = 10000;

const COUNT = `
    if (!window.__counts) {
        const c = window.__counts = { adds: 0, removes: 0, intervals: new Set() };
        for (const target of [window, document]) {
            const add = target.addEventListener.bind(target);
            const remove = target.removeEventListener.bind(target);
            target.addEventListener = (...args) => { c.adds++; return add(...args); };
            target.removeEventListener = (...args) => { c.removes++; return remove(...args); };
        }
        const setI = window.setInterval.bind(window);
        const clearI = window.clearInterval.bind(window);
        window.setInterval = (...args) => { const id = setI(...args); c.intervals.add(id); return id; };
        window.clearInterval = (id) => { c.intervals.delete(id); return clearI(id); };
    }
    return true;`;

const SIZES = `
    const sizes = {};
    for (const key of ['enemies', 'powerUps', 'powerDowns', 'particles', 'behindPlayerParticles', 'collisions', 'floatingMessages', 'cutscenes', 'metaToasts']) {
        if (Array.isArray(game[key])) sizes[key] = game[key].length;
    }
    sizes.notices = game.coop.notices.length;
    const partner = game.players.find((p) => p.isRemote);
    sizes.partnerSnapshots = partner?.buffer?.snapshots?.length ?? null;
    sizes.partnerCopies = partner?.partnerSounds?._copies?.size ?? null;
    const world = game.coop.world;
    if (world) for (const [key, value] of Object.entries(world)) {
        if (value instanceof Map || value instanceof Set) sizes['world.' + key] = value.size;
        else if (Array.isArray(value)) sizes['world.' + key] = value.length;
    }
    const c = window.__counts;
    return { sizes, listeners: c.adds - c.removes, added: c.adds, intervals: c.intervals.size, players: game.players.length };`;

const CAP = 'clearInterval(window.__cap); window.__cap = setInterval(() => { const g = window.__game; if (g.background) g.background.totalDistanceTraveled = Math.min(g.background.totalDistanceTraveled, g.maxDistance * 0.6); }, 200); return true;';

const MOVES = ['d', 'd', 'w', 'd', 'Enter', 'q', 'a', 'd', 'e', 'Shift', 'd', 'q'];

async function heapMB(win) {
    const dbg = win.webContents.debugger;
    if (!dbg.isAttached()) dbg.attach('1.3');
    await dbg.sendCommand('HeapProfiler.enable');
    await dbg.sendCommand('HeapProfiler.collectGarbage');
    const { usedSize } = await dbg.sendCommand('Runtime.getHeapUsage');
    return Math.round(usedSize / 1e5) / 10;
}

module.exports = {
    name: 'long',
    title: 'a long session: five maps in a row, a restart in each, nothing drifting apart or piling up',
    async run(h) {
        const unlock = async (host, guest) => { await h.run(host, h.UNLOCK_ALL); await h.run(guest, h.UNLOCK_ALL); };
        const { host, guest } = await h.session({ tag: 'long', setup: unlock, node: MAPS[0][1], map: MAPS[0][0] });
        for (const win of [host, guest]) await h.run(win, COUNT);
        const readings = [];

        const play = async (ms) => {
            const end = Date.now() + ms;
            let step = 0;
            while (Date.now() < end) {
                const key = MOVES[step++ % MOVES.length];
                for (const win of [host, guest]) win.webContents.sendInputEvent({ type: 'keyDown', keyCode: key });
                await h.sleep(key === 'Enter' ? 900 : 500);
                for (const win of [host, guest]) win.webContents.sendInputEvent({ type: 'keyUp', keyCode: key });
                await h.sleep(120);
            }
        };

        for (const [index, [map, node]] of MAPS.entries()) {
            const tag = `${map} (map ${index + 1} of ${MAPS.length})`;
            for (const win of [host, guest]) await h.run(win, h.KEEP_ALIVE);
            await h.run(host, CAP);
            const runAtStart = (await h.state(host)).coop.run;

            await play(PLAY_MS);

            await h.press(host, 'Escape');
            await h.waitFor(host, (v) => v.panel === 'Paused', `${tag}: the host paused`, 5000);
            await h.choose(host, 'Restart');
            const restarted = (s) => s && s.coop.run === runAtStart + 1 && s.inGame && !s.paused && s.menu === null && !s.over && s.players.length === 2;
            const hostAgain = await h.within(10000, async () => { const s = await h.state(host); return restarted(s) ? s : null; });
            const guestAgain = await h.within(10000, async () => { const s = await h.state(guest); return restarted(s) ? s : null; });
            h.check(`${tag}: a restart takes both games along`, !!hostAgain && !!guestAgain,
                { host: hostAgain ? null : (await h.state(host)).coop.run, guest: guestAgain ? null : (await h.state(guest)).coop.run, runAtStart });
            for (const win of [host, guest]) await h.run(win, h.KEEP_ALIVE);
            await h.run(host, CAP);

            await play(AFTER_RESTART_MS);
            for (const win of [host, guest]) win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'a' });
            await h.sleep(1200);
            for (const win of [host, guest]) win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'a' });
            await h.sleep(600);

            const a = await h.state(host);
            const b = await h.state(guest);
            const hostIds = new Set(a.enemies.map(([id]) => id).filter((id) => id !== null));
            const guestIds = b.enemies.map(([id]) => id).filter((id) => id !== null);
            const shown = guestIds.filter((id) => hostIds.has(id)).length;
            const hostSeesGuest = a.players.find((p) => p.remote);
            const guestOwn = b.players.find((p) => p.isMe);
            const guestSeesHost = b.players.find((p) => p.remote);
            const hostOwn = a.players.find((p) => p.isMe);
            const agree = {
                time: [a.time, b.time], coins: [a.coins, b.coins], enemies: { host: hostIds.size, guest: guestIds.length, both: shown },
                guestFiredog: [hostSeesGuest?.x, guestOwn?.x], hostFiredog: [guestSeesHost?.x, hostOwn?.x],
            };
            h.record(`${tag}: the two games`, agree);
            h.check(`${tag}: the same clock (within a second), the same coins`, Math.abs(a.time - b.time) < 1000 && a.coins === b.coins, agree);
            h.check(`${tag}: the guest's game shows the host's enemies`, shown >= Math.min(hostIds.size, guestIds.length) - 2, agree.enemies);
            h.check(`${tag}: each Firedog where its own game has it, on the other game (within 200 px), away from the edge`,
                Math.abs(hostSeesGuest.x - guestOwn.x) < 200 && Math.abs(guestSeesHost.x - hostOwn.x) < 200 && hostOwn.x < 1800 && guestOwn.x < 1800, agree);

            const reading = { map, host: await h.run(host, SIZES), guest: await h.run(guest, SIZES), heap: { host: await heapMB(host), guest: await heapMB(guest) } };
            readings.push(reading);
            h.record(`${tag}: sizes, listeners, timers, memory`, reading);

            if (index === MAPS.length - 1) break;

            for (const win of [host, guest]) await h.run(win, 'clearInterval(window.__keepAlive); return true;');
            await h.run(host, 'clearInterval(window.__cap); game.player.lives = 0; return true;');
            const overMenu = (s) => s.over && s.menu === 'GameOverMenu';
            await h.waitFor(host, overMenu, `${tag}: the host's game over`, 10000, h.state);
            await h.waitFor(guest, overMenu, `${tag}: the guest's game over`, 10000, h.state);
            await h.sleep(1200);
            await h.choose(host, 'Back to Map');
            const [nextMap, nextNode] = MAPS[index + 1];
            await h.pickMap(host, guest, { node: nextNode, map: nextMap });
        }

        h.check(`all ${MAPS.length} maps played together`, readings.length === MAPS.length, readings.map((r) => r.map));
        if (readings.length >= 3) {
            const [first, last] = [readings[1], readings[readings.length - 1]];
            for (const seat of ['host', 'guest']) {
                h.check(`${seat}: no event listeners pile up from map to map`, last[seat].listeners - first[seat].listeners <= 4 && last[seat].added > first[seat].added,
                    { net: readings.map((r) => r[seat].listeners), added: readings.map((r) => r[seat].added) });
                h.check(`${seat}: no timers pile up from map to map`, last[seat].intervals - first[seat].intervals <= 1,
                    readings.map((r) => r[seat].intervals));
                h.check(`${seat}: memory stays within 30 MB of the second map's, after garbage collection`, last.heap[seat] - first.heap[seat] < 30,
                    readings.map((r) => r.heap[seat]));
                const keyed = Object.keys(last[seat].sizes).filter((k) => k.startsWith('world.') || k === 'partnerSnapshots' || k === 'notices' || k === 'cutscenes');
                const grown = keyed.filter((k) => (last[seat].sizes[k] ?? 0) > Math.max(20, 3 * (first[seat].sizes[k] ?? 0)));
                h.check(`${seat}: the session's own lists stay bounded`, grown.length === 0,
                    Object.fromEntries(keyed.map((k) => [k, readings.map((r) => r[seat].sizes[k] ?? null)])));
            }
        }
        await h.shot(guest, 'long-guest');
        const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
        h.check('no errors on either game', errors.length === 0, errors.slice(0, 5));
    },
};
