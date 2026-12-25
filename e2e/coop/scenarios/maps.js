// Maps 2, 4, 5, 6 and Bonus Map 2 with every enemy and item kind: everything reaches the guest intact.
'use strict';

const MAPS = [
    { node: 1, map: 'Map2' },
    { node: 3, map: 'Map4' },
    { node: 4, map: 'Map5' },
    { node: 5, map: 'Map6' },
    { node: 8, map: 'BonusMap2' },
];
const ONLY = (process.argv.find((arg) => arg.startsWith('--only=')) ?? '').slice('--only='.length);
const PLAY_MS = 25000;
const LONG_ENOUGH_MS = 600;

const PLACE = (gameUrl) => `
    const { getEnemySpawnConfig } = await import('${gameUrl}config/enemySpawnConfig.js');
    const { POWER_UP_SPAWN_CONFIG, POWER_DOWN_SPAWN_CONFIG } = await import('${gameUrl}config/itemSpawnConfig.js');
    const kinds = getEnemySpawnConfig(game)[game.currentMap].map((entry) => entry.type);
    const items = [[game.powerUps, POWER_UP_SPAWN_CONFIG], [game.powerDowns, POWER_DOWN_SPAWN_CONFIG]];
    game.addEnemy = () => {}; game.addPowerUp = () => {}; game.addPowerDown = () => {};
    clearInterval(window.__place);
    let round = 0;
    window.__place = setInterval(() => {
        if (game.background) game.background.totalDistanceTraveled = Math.min(game.background.totalDistanceTraveled, game.maxDistance * 0.6);
        for (const type of kinds) {
            if (game.enemies.length >= game.maxEnemies + 6) break;
            if (!game.enemies.some((e) => e.constructor === type)) game.enemies.push(new type(game));
        }
        round++;
        for (const [list, entries] of items) {
            const entry = entries[round % entries.length];
            if (entry.underwaterOnly && !game.player.isUnderwater) continue;
            if (list.length < 6) list.push(new entry.type(game));
        }
    }, 400);
    const meter = window.__meter = { count: 0, total: 0, max: 0, fulls: 0 };
    const send = game.net.sendWorld.bind(game.net);
    game.net.sendWorld = (message) => {
        const size = JSON.stringify(message).length;
        meter.count++; meter.total += size; meter.max = Math.max(meter.max, size);
        if (message.k === 1) meter.fulls++;
        return send(message);
    };
    return kinds.map((type) => type.name);`;

const WATCH = `
    clearInterval(window.__watch);
    const seen = window.__seen = { enemies: {}, powerUps: {}, powerDowns: {} };
    let last = performance.now();
    window.__watch = setInterval(() => {
        const now = performance.now();
        const step = now - last; last = now;
        for (const list of Object.keys(seen)) {
            const here = new Set(game[list].filter((e) => !e.markedForDeletion).map((e) => e.constructor.name));
            for (const name of here) seen[list][name] = (seen[list][name] ?? 0) + step;
        }
    }, 25);
    window.__asks = 0;
    const report = game.net.sendReport.bind(game.net);
    game.net.sendReport = (message) => { if (message?.rs) window.__asks++; return report(message); };
    return true;`;

const AUDIT = `const w = game.coop.world;
    return { functionFields: [...(w?.functionFields ?? [])], failed: [...(w?.copies?.failed?.keys() ?? [])], unknown: [...(w?.registry?.unknown ?? [])] };`;

module.exports = {
    name: 'maps',
    title: 'the maps no other scenario plays, with every enemy and item kind on them, on both games',
    async run(h) {
        for (const { node, map } of MAPS) {
            if (ONLY && ONLY !== map) continue;
            const unlock = async (host, guest) => { await h.run(host, h.UNLOCK_ALL); await h.run(guest, h.UNLOCK_ALL); };
            const { host, guest } = await h.session({ tag: `map ${map}`, setup: unlock, node, map });
            for (const win of [host, guest]) await h.run(win, h.KEEP_ALIVE);
            const kinds = await h.run(host, PLACE(h.GAME_URL));
            for (const win of [host, guest]) await h.run(win, WATCH);
            h.record(`${map}: its enemy kinds`, kinds);

            const start = Date.now();
            let guestStuck = 0;
            let lastCount = await h.run(guest, 'return game.coop.world.lastCount;');
            let lastCountAt = Date.now();
            const moves = ['d', 'd', 'w', 'a', 'd', 'Enter', 'q', 'w', 'd', 'e'];
            let step = 0;
            while (Date.now() - start < PLAY_MS) {
                const key = moves[step++ % moves.length];
                for (const win of [host, guest]) win.webContents.sendInputEvent({ type: 'keyDown', keyCode: key });
                const until = Date.now() + 700;
                while (Date.now() < until) {
                    const count = await h.run(guest, 'return game.coop.world.lastCount;');
                    if (count !== lastCount) { lastCount = count; lastCountAt = Date.now(); }
                    guestStuck = Math.max(guestStuck, Date.now() - lastCountAt);
                    await h.sleep(100);
                }
                for (const win of [host, guest]) win.webContents.sendInputEvent({ type: 'keyUp', keyCode: key });
                await h.sleep(100);
            }
            await h.run(host, 'clearInterval(window.__place);');
            await h.sleep(500);
            const seen = { host: await h.run(host, 'clearInterval(window.__watch); return window.__seen;'),
                guest: await h.run(guest, 'clearInterval(window.__watch); return window.__seen;') };
            const meter = await h.run(host, 'return window.__meter;');
            const asks = await h.run(guest, 'return window.__asks;');
            const ms = (table) => Object.fromEntries(Object.entries(table).map(([k, v]) => [k, Math.round(v)]));
            for (const list of ['enemies', 'powerUps', 'powerDowns']) {
                h.record(`${map}: ${list} on each game, ms`, { host: ms(seen.host[list]), guest: ms(seen.guest[list]) });
            }

            const placedMissing = kinds.filter((name) => !seen.guest.enemies[name]);
            h.check(`${map}: every one of its enemy kinds is on the guest's game too`, placedMissing.length === 0, { missing: placedMissing });
            const missing = {};
            for (const list of ['enemies', 'powerUps', 'powerDowns']) {
                const gone = Object.entries(seen.host[list]).filter(([name, time]) => time >= LONG_ENOUGH_MS && !seen.guest[list][name]).map(([name]) => name);
                if (gone.length) missing[list] = gone;
            }
            h.check(`${map}: everything that was on the host's game a while reached the guest's`, Object.keys(missing).length === 0, missing);
            const extra = {};
            for (const list of ['enemies', 'powerUps', 'powerDowns']) {
                const only = Object.keys(seen.guest[list]).filter((name) => !seen.host[list][name]);
                if (only.length) extra[list] = only;
            }
            h.check(`${map}: nothing on the guest's game that the host never had`, Object.keys(extra).length === 0, extra);

            const limit = 96 * 1024;
            h.record(`${map}: the world messages`, { ...meter, mean: Math.round(meter.total / Math.max(1, meter.count)), asks, guestStuck });
            h.check(`${map}: every world message well within the server's size (under half of it)`, meter.max < limit / 2, { max: meter.max });
            h.check(`${map}: the guest's game never lost track of the world, nor waited for it`, asks === 0 && guestStuck < 1000, { asks, guestStuck });

            const audit = { host: await h.run(host, AUDIT), guest: await h.run(guest, AUDIT) };
            h.record(`${map}: function fields met, copies that failed, classes not registered`, audit);
            h.check(`${map}: nothing sent held a function in a field`, audit.host.functionFields.length === 0, audit.host.functionFields);
            h.check(`${map}: nothing sent was of a class the guest cannot build`, audit.host.unknown.length === 0, audit.host.unknown);
            h.check(`${map}: no copy failed on the guest's game`, audit.guest.failed.length === 0, audit.guest.failed);
            const both = { host: await h.state(host), guest: await h.state(guest) };
            h.check(`${map}: both still playing it together`, [both.host, both.guest].every((s) => s.inGame && s.map === map && s.coop.playing && !s.over),
                { host: [both.host.map, both.host.over], guest: [both.guest.map, both.guest.over] });
            await h.shot(guest, `map-${map}-guest`);
            const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
            h.check(`${map}: no errors on either game`, errors.length === 0, errors.slice(0, 5));
        }
    },
};
