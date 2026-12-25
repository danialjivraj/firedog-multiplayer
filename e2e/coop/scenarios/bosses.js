// The three boss fights played together, every world message measured against WORLD_MAX_LENGTH.
'use strict';

const BOSSES = [
    { node: 6, map: 'Map7', id: 'elyvorg' },
    { node: 7, map: 'BonusMap1', id: 'glacikal' },
    { node: 9, map: 'BonusMap3', id: 'ntharax', setup: 'game.elyvorgDefeated = true; game.glacikalDefeated = true;' },
];
const ONLY = (process.argv.find((arg) => arg.startsWith('--only=')) ?? '').slice('--only='.length);
const FIGHT_MS = 24000;
const FULL_EVERY_MS = 4000;

const METER = `
    const net = game.net;
    const meter = window.__meter = { count: 0, total: 0, max: 0, fullMax: 0, fulls: 0, started: performance.now(), biggest: null,
        biggestByClass: null, newByClass: {}, changesByClass: {} };
    const classOf = new Map();
    const add = (into, key, size) => { const t = into[key] ??= [0, 0]; t[0]++; t[1] += size; };
    const send = net.sendWorld.bind(net);
    net.sendWorld = (message) => {
        const size = JSON.stringify(message).length;
        meter.count++; meter.total += size;
        const byClass = {};
        for (const [id, key, fields] of message.n ?? []) {
            classOf.set(id, key);
            const length = JSON.stringify(fields).length;
            add(byClass, key, length);
            add(meter.newByClass, key, length);
        }
        for (const [id, fields] of message.u ?? []) add(meter.changesByClass, classOf.get(id) ?? '?', JSON.stringify(fields).length);
        if (size > meter.max) {
            meter.max = size;
            meter.biggest = Object.fromEntries(Object.entries(message).map(([k, v]) => [k, JSON.stringify(v)?.length ?? 0]));
            meter.biggestByClass = byClass;
        }
        if (message.k === 1) { meter.fulls++; meter.fullMax = Math.max(meter.fullMax, size); }
        return send(message);
    };
    return true;`;
const ASKS = `
    const net = game.net;
    window.__asks = 0;
    const send = net.sendReport.bind(net);
    net.sendReport = (message) => { if (message?.rs) window.__asks++; return send(message); };
    return true;`;

module.exports = {
    name: 'bosses',
    title: 'the three boss fights together: their phases, their end, and the size of what the host sends',
    async run(h) {
        const { WORLD_MAX_LENGTH } = await import(h.GAME_URL + 'multiplayer/net/protocol.js').catch(() => ({}));
        const limit = WORLD_MAX_LENGTH ?? 96 * 1024;
        for (const { node, map, id, setup = '' } of BOSSES) {
            if (ONLY && ONLY !== id) continue;
            const unlock = async (host, guest) => { await h.run(host, h.UNLOCK_ALL + setup); await h.run(guest, h.UNLOCK_ALL + setup); };
            const { host, guest } = await h.session({ tag: `boss ${id}`, setup: unlock, node, map });
            for (const win of [host, guest]) await h.run(win, h.KEEP_ALIVE);
            await h.run(host, `game.addPowerDown = () => {}; game.addPowerUp = () => {};
                const gate = game.bossManager.getGateForCurrentMap(); game.coins = gate.minCoins; game.background.totalDistanceTraveled = gate.minDistance;
                for (const list of [game.enemies, game.powerUps, game.powerDowns]) for (const e of list) e.markedForDeletion = true;`);
            await h.waitFor(guest, (s) => s.boss.id === id && s.boss.inList, `the guest's game shows ${id}`, 25000, h.state);
            host.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'd' });
            const inView = await h.within(30000, () => h.run(host, 'return game.bossManager.isBossVisible;'));
            host.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'd' });
            if (!inView) throw new Error(`${id} never came into view`);
            await h.waitFor(host, (s) => s.cutscene, "the host's talk", 30000, h.state);
            await h.waitFor(guest, (s) => s.cutscene, "the guest's talk", 8000, h.state);
            await h.sleep(1200);
            await h.press(host, 'Tab');
            await h.waitFor(host, (s) => s.boss.inFight && !s.cutscene, "the host's fight", 15000, h.state);
            await h.waitFor(guest, (s) => s.boss.inFight && !s.cutscene, "the guest's fight", 8000, h.state);
            h.check(`${id}: the fight starts on both`, true);

            await h.run(host, METER);
            await h.run(guest, ASKS);
            const maxLives = await h.run(host, 'return game.boss.current.maxLives;');
            const stages = [0.75, 0.55, 0.45, 0.3, 0.15];
            const start = Date.now();
            let stage = 0;
            let lastFull = Date.now();
            let guestStuck = 0;
            let lastGuestCount = await h.run(guest, 'return game.coop.world.lastCount;');
            let lastGuestCountAt = Date.now();
            while (Date.now() - start < FIGHT_MS) {
                if (stage < stages.length && Date.now() - start > (stage + 1) * (FIGHT_MS / (stages.length + 1))) {
                    await h.run(host, `const b = game.boss.current; if (b) b.lives = Math.min(b.lives, Math.ceil(b.maxLives * ${stages[stage]}));`);
                    stage++;
                }
                if (Date.now() - lastFull > FULL_EVERY_MS) {
                    await h.run(host, 'game.coop.world.resync();');
                    lastFull = Date.now();
                }
                const count = await h.run(guest, 'return game.coop.world.lastCount;');
                if (count !== lastGuestCount) { lastGuestCount = count; lastGuestCountAt = Date.now(); }
                guestStuck = Math.max(guestStuck, Date.now() - lastGuestCountAt);
                await h.sleep(100);
            }
            const meter = await h.run(host, 'return window.__meter;');
            const seconds = (await h.run(host, 'return performance.now();') - meter.started) / 1000;
            const asks = await h.run(guest, 'return window.__asks;');
            const boss = { host: (await h.state(host)).boss, guest: (await h.state(guest)).boss };
            h.record(`${id}: the world messages`, { ...meter, mean: Math.round(meter.total / Math.max(1, meter.count)), perSecond: Math.round(meter.total / seconds), limit, asks, guestStuck, boss, maxLives });
            h.check(`${id}: every world message well within the server's size (under half of it)`, meter.max < limit / 2, { max: meter.max, limit });
            h.check(`${id}: a message holding everything too`, meter.fulls >= 3 && meter.fullMax < limit / 2, { fulls: meter.fulls, fullMax: meter.fullMax });
            h.check(`${id}: the guest's game never lost track of the world, nor waited for it`, asks === 0 && guestStuck < 1000, { asks, guestStuck });
            h.check(`${id}: both show the boss at the same lives`, boss.host.lives === boss.guest.lives || Math.abs(boss.host.lives - boss.guest.lives) <= 1, { host: boss.host.lives, guest: boss.guest.lives });
            await h.shot(guest, `boss-${id}-guest`);
            const AUDIT = 'const w = game.coop.world; return { functionFields: [...(w?.functionFields ?? [])], failed: [...(w?.copies?.failed?.keys() ?? [])] };';
            const audit = { host: await h.run(host, AUDIT), guest: await h.run(guest, AUDIT) };
            h.record(`${id}: function fields met, and copies that failed`, audit);
            h.check(`${id}: nothing sent held a function in a field`, audit.host.functionFields.length === 0 && audit.guest.functionFields.length === 0, audit);
            h.check(`${id}: no copy failed on either game`, audit.host.failed.length === 0 && audit.guest.failed.length === 0, audit);

            await h.run(host, 'const b = game.boss.current; if (b) b.lives = 0;');
            const over = (s) => !s.boss.inFight;
            const hostOver = await h.within(15000, async () => { const s = await h.state(host); return over(s) ? s : null; });
            const guestOver = await h.within(15000, async () => { const s = await h.state(guest); return over(s) ? s : null; });
            h.check(`${id}: beaten, the fight is over on both`, !!hostOver && !!guestOver, { host: hostOver?.boss, guest: guestOver?.boss });
            const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
            h.check(`${id}: no errors on either game`, errors.length === 0, errors.slice(0, 5));
        }
    },
};
