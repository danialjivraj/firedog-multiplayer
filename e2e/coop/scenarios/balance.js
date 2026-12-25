// Two Firedogs, as hard as one alone (balance.js): spawns, Penguini's coins, boss health and barriers.
'use strict';

const ONLY = (process.argv.find((arg) => arg.startsWith('--only=')) ?? '').slice('--only='.length);
const part = (name) => !ONLY || ONLY === name;
const PLAY_MS = 40000;

const MEASURE = (gameUrl) => `
    const { getEnemySpawnConfig } = await import('${gameUrl}config/enemySpawnConfig.js');
    const kinds = new Set(getEnemySpawnConfig(game)[game.currentMap].map((entry) => entry.type));
    const m = window.__measure = { most: 0, mostOfAKind: 0, kindsAtTwo: [], samples: 0, total: 0, sizes: { count: 0, total: 0, max: 0 } };
    clearInterval(window.__measuring);
    window.__measuring = setInterval(() => {
        if (game.background) game.background.totalDistanceTraveled = Math.min(game.background.totalDistanceTraveled, game.maxDistance * 0.7);
        const alive = game.enemies.filter((e) => !e.markedForDeletion && kinds.has(e.constructor));
        const count = new Map();
        for (const e of alive) count.set(e.constructor.name, (count.get(e.constructor.name) ?? 0) + 1);
        m.most = Math.max(m.most, alive.length);
        m.samples++; m.total += alive.length;
        for (const [name, n] of count) {
            m.mostOfAKind = Math.max(m.mostOfAKind, n);
            if (n >= 2 && !m.kindsAtTwo.includes(name)) m.kindsAtTwo.push(name);
        }
    }, 100);
    const send = game.net.sendWorld.bind(game.net);
    game.net.sendWorld = (message) => {
        const size = JSON.stringify(message).length;
        m.sizes.count++; m.sizes.total += size; m.sizes.max = Math.max(m.sizes.max, size);
        return send(message);
    };
    return { kinds: [...kinds].map((k) => k.name), maxEnemies: game.maxEnemies, players: game.players.length };`;

const FRAMES = `
    const f = window.__frames = { count: 0, worst: 0, started: performance.now() };
    let last = performance.now();
    const tick = (now) => { f.worst = Math.max(f.worst, now - last); last = now; f.count++; if (!window.__framesStop) requestAnimationFrame(tick); };
    window.__framesStop = false;
    requestAnimationFrame(tick);
    return true;`;
const FRAMES_READ = 'window.__framesStop = true; const f = window.__frames; return { fps: Math.round(f.count / ((performance.now() - f.started) / 1000)), worst: Math.round(f.worst) };';

module.exports = {
    name: 'balance',
    title: 'two Firedogs, as hard as one alone: spawns, Penguini, and a boss, on both games',
    async run(h) {
        if (part('spawns')) {
            const { host, guest } = await h.session({ tag: 'balance: spawns' });
            for (const win of [host, guest]) await h.run(win, h.KEEP_ALIVE);
            const setup = await h.run(host, MEASURE(h.GAME_URL));
            h.record('spawns: the map', setup);
            for (const win of [host, guest]) await h.run(win, FRAMES);
            await h.run(guest, 'window.__asks = 0; const r = game.net.sendReport.bind(game.net); game.net.sendReport = (m) => { if (m?.rs) window.__asks++; return r(m); }; return true;');

            const prices = { host: await h.run(host, 'return game.winningCoins;'), guest: await h.run(guest, 'return game.winningCoins;') };
            h.check("spawns: Penguini asks for the map's coins for each Firedog, on both games", prices.host === 500 && prices.guest === 500, prices);

            const moves = ['d', 'd', 'w', 'd', 'a', 'd', 'Enter', 'd', 'q'];
            const start = Date.now();
            let step = 0;
            while (Date.now() - start < PLAY_MS) {
                const key = moves[step++ % moves.length];
                for (const win of [host, guest]) win.webContents.sendInputEvent({ type: 'keyDown', keyCode: key });
                await h.sleep(800);
                for (const win of [host, guest]) win.webContents.sendInputEvent({ type: 'keyUp', keyCode: key });
                await h.sleep(100);
            }
            const measure = await h.run(host, 'clearInterval(window.__measuring); return window.__measure;');
            const frames = { host: await h.run(host, FRAMES_READ), guest: await h.run(guest, FRAMES_READ) };
            const guestAsks = await h.run(guest, 'return window.__asks;');
            const mean = Math.round((measure.total / Math.max(1, measure.samples)) * 10) / 10;
            h.record('spawns: what the host spawned for both, and what it sent', { ...measure, mean, perMessage: Math.round(measure.sizes.total / Math.max(1, measure.sizes.count)), frames, guestAsks });
            h.check('spawns: never more than two of a kind at once', measure.mostOfAKind <= 2, { mostOfAKind: measure.mostOfAKind });
            h.check('spawns: two of a kind came (the scaling is on)', measure.kindsAtTwo.length > 0, measure.kindsAtTwo);
            h.check("spawns: every world message well within the server's size (under half of it)", measure.sizes.max < 48 * 1024, { max: measure.sizes.max });
            h.check("spawns: the guest's game never lost track of the world", guestAsks === 0, { guestAsks });
            h.check('spawns: both games keep their frame rate (no frame longer than a quarter of a second)', frames.host.worst < 250 && frames.guest.worst < 250, frames);
            const same = { host: await h.state(host), guest: await h.state(guest) };
            const ids = (s) => s.enemies.map(([id]) => id).filter((id) => id !== null).sort();
            const hostIds = new Set(ids(same.host));
            const shown = ids(same.guest).filter((id) => hostIds.has(id)).length;
            h.check("spawns: the guest's game shows the host's enemies", shown >= Math.min(hostIds.size, ids(same.guest).length) - 2, { host: hostIds.size, guest: ids(same.guest).length, both: shown });
            await h.shot(guest, 'balance-spawns-guest');
            const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
            h.check('spawns: no errors on either game', errors.length === 0, errors.slice(0, 5));
        }

        if (part('boss')) {
            const unlock = async (host, guest) => { await h.run(host, h.UNLOCK_ALL); await h.run(guest, h.UNLOCK_ALL); };
            const { host, guest } = await h.session({ tag: 'balance: boss', setup: unlock, node: 6, map: 'Map7' });
            for (const win of [host, guest]) await h.run(win, h.KEEP_ALIVE);
            const gate = await h.run(host, 'const g = game.bossManager.getGateForCurrentMap(); return { coins: g.minCoins, distance: g.minDistance };');
            const guestGate = await h.run(guest, 'const g = game.bossManager.getGateForCurrentMap(); return { coins: g.minCoins, distance: g.minDistance };');
            h.check("boss: its gate asks for the map's coins for each Firedog, on both games (the distance is the map's)", gate.coins === 480 && guestGate.coins === 480 && gate.distance === 220, { host: gate, guest: guestGate });
            await h.run(host, `game.addPowerDown = () => {}; game.addPowerUp = () => {};
                game.coins = ${gate.coins}; game.background.totalDistanceTraveled = ${gate.distance};
                for (const list of [game.enemies, game.powerUps, game.powerDowns]) for (const e of list) e.markedForDeletion = true;`);
            await h.waitFor(guest, (s) => s.boss.id === 'elyvorg' && s.boss.inList, "the guest's game shows the boss", 25000, h.state);
            host.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'd' });
            const inView = await h.within(30000, () => h.run(host, 'return game.bossManager.isBossVisible;'));
            host.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'd' });
            if (!inView) throw new Error('the boss never came into view');
            await h.waitFor(host, (s) => s.cutscene, "the host's talk", 30000, h.state);
            await h.waitFor(guest, (s) => s.cutscene, "the guest's talk", 8000, h.state);
            await h.sleep(1200);
            await h.press(host, 'Tab');
            await h.waitFor(host, (s) => s.boss.inFight && !s.cutscene, "the host's fight", 15000, h.state);
            await h.waitFor(guest, (s) => s.boss.inFight && !s.cutscene, "the guest's fight", 8000, h.state);

            const BOSS = 'const b = game.boss.current; const r = b?.barrier && !b.barrier.markedForDeletion ? b.barrier : null; return b ? { maxLives: b.maxLives, lives: b.lives, scale: b.healthScale ?? 1, barrier: r ? { lives: r.lives, stage: r.stage, hits: r.hitsPerStage } : null } : null;';
            const both = { host: await h.run(host, BOSS), guest: await h.run(guest, BOSS) };
            h.record('boss: Elyvorg in the fight, on each game', both);
            h.check('boss: health for both, on both games', both.host?.maxLives === 250 && both.guest?.maxLives === 250 && both.host.lives === 250, both);
            const barrier = await h.within(20000, async () => {
                const now = { host: await h.run(host, BOSS), guest: await h.run(guest, BOSS) };
                return now.host?.barrier && now.guest?.barrier ? now : null;
            });
            if (barrier) {
                h.check('boss: his barrier takes two hits a stage, on both games', barrier.host.barrier.hits === 2 && barrier.guest.barrier.hits === 2
                    && barrier.host.barrier.stage === barrier.guest.barrier.stage, barrier);
            } else {
                h.record('boss: no barrier went up in 20 s (its own timing): not checked here', null);
            }

            await h.press(guest, 'Escape');
            await h.waitFor(guest, (v) => v.panel === 'Paused', 'the guest paused', 4000);
            await h.choose(guest, 'Back to Main Menu');
            const over = await h.within(10000, async () => { const s = await h.state(host); return s.coop.runOver ? s : null; });
            h.check('boss: the guest gone mid-fight, the run is over for the host too, the fight standing still under the notice',
                !!over && over.coop.notices.includes('Pyro left the game.\nThe co-op run is over.') && over.coop.held && over.players.length === 1,
                over && { notices: over.coop.notices, held: over.coop.held, players: over.players.length, inFight: over.boss.inFight });
            const lives = over ? (await h.run(host, BOSS))?.lives : null;
            await h.sleep(800);
            const stood = await h.run(host, BOSS);
            h.check("boss: meanwhile nothing hits anyone: his health stands", stood?.lives === lives, { before: lives, after: stood?.lives });
            await h.shot(host, 'balance-boss-run-over');
            const back = await h.within(8000, async () => { const v = await h.view(host); return v.panel === 'Lobby' ? v : null; });
            const after = await h.state(host);
            h.record('boss: the host after the run was over', { panel: back?.panel, status: back?.status, boss: after.boss, enemies: after.enemies.length });
            h.check('boss: then the host is back in its lobby, told why, the boss and the fight gone with the map',
                !!back && back.status === 'Pyro left the game.' && !after.boss.inFight && !after.boss.inList && after.enemies.length === 0 && !after.coop.active,
                { status: back?.status, boss: after.boss, enemies: after.enemies.length, active: after.coop.active });
            await h.sleep(1500);
            const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
            h.check('boss: no errors on either game', errors.length === 0, errors.slice(0, 5));
        }
    },
};
