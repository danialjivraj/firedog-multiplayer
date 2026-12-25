// One Firedog sitting at the left edge on the ice of Bonus Map 1, where a Firedog left alone wobbles.
'use strict';

const READ = `
    const r1 = (n) => Math.round(n * 10) / 10;
    return {
        speed: game.speed,
        me: { x: r1(game.player.x), state: game.player.currentState?.state ?? null },
        other: game.players.filter((p) => p !== game.player).map((p) => ({ x: r1(p.x), state: p.currentState?.state ?? null }))[0] ?? null,
        ice: !!game.player.isIce,
    };`;
const SAMPLE_MS = 4000;
const SAMPLE = `
    const other = game.players.find((p) => p !== game.player);
    const s = window.__iceSample = { frames: 0, moving: 0, starts: 0, meFlips: 0, otherFlips: 0, meStates: {}, otherStates: {}, maxMeX: 0, maxOtherX: 0 };
    let last = null;
    const started = performance.now();
    const tick = () => {
        const me = game.player.currentState?.state, them = other.currentState?.state;
        s.frames++;
        if (game.speed !== 0) s.moving++;
        if (last) {
            if (game.speed !== 0 && last.speed === 0) s.starts++;
            if (me !== last.me) s.meFlips++;
            if (them !== last.them) s.otherFlips++;
        }
        s.meStates[me] = (s.meStates[me] ?? 0) + 1;
        s.otherStates[them] = (s.otherStates[them] ?? 0) + 1;
        s.maxMeX = Math.max(s.maxMeX, game.player.x);
        s.maxOtherX = Math.max(s.maxOtherX, other.x);
        last = { speed: game.speed, me, them };
        if (performance.now() - started < ${SAMPLE_MS}) requestAnimationFrame(tick); else s.done = true;
    };
    tick();
    return true;`;
// The user's test gate can bring Glacikal in at once; the boss has no part in this.
const NO_BOSS_NO_ITEMS = `game.bossManager.bossGateReached = () => false;
    game.addEnemy = () => {}; game.addPowerDown = () => {}; game.addPowerUp = () => {};
    for (const list of [game.enemies, game.powerUps, game.powerDowns]) for (const e of list) e.markedForDeletion = true;`;

module.exports = {
    name: 'ice',
    title: 'a Firedog sitting at the left edge on ice: the world holds still and the other stands, without stopping and starting',
    async run(h) {
        const read = (win) => h.run(win, READ);
        for (const sitterSeat of ['host', 'guest']) {
            const runnerSeat = sitterSeat === 'host' ? 'guest' : 'host';
            const tag = `ice, the ${sitterSeat} sits`;
            const unlock = async (host, guest) => { await h.run(host, h.UNLOCK_ALL); await h.run(guest, h.UNLOCK_ALL); };
            const wins = await h.session({ tag, setup: unlock, node: 7, map: 'BonusMap1' });
            const sitter = wins[sitterSeat];
            const runner = wins[runnerSeat];
            for (const win of [wins.host, wins.guest]) await h.run(win, h.KEEP_ALIVE + NO_BOSS_NO_ITEMS);
            const onIce = await read(sitter);
            if (!onIce.ice) throw new Error(`${tag}: Bonus Map 1 is not on ice here`);

            await h.press(sitter, 'd');
            await h.press(runner, 'd');
            await h.sleep(800);
            await h.press(sitter, 's');
            await h.waitFor(sitter, (s) => s.me.state === 'SITTING' && s.me.x === 0, `${tag}: at the left edge`, 8000, read);
            await h.waitFor(runner, (s) => s.me.state === 'STANDING' && s.speed === 0, `${tag}: the ${runnerSeat} standing`, 4000, read);
            await h.sleep(800);

            for (const win of [wins.host, wins.guest]) await h.run(win, SAMPLE);
            await h.sleep(SAMPLE_MS + 300);
            for (const [seat, win] of Object.entries(wins)) {
                const s = await h.run(win, 'return window.__iceSample;');
                const mine = seat === sitterSeat ? 'sitter' : 'runner';
                h.record(`${tag}: ${SAMPLE_MS / 1000} s on the ${seat}'s game`, s);
                h.check(`${tag}: the world holds still on the ${seat}'s game`, s.done && s.frames > 100 && s.moving === 0, { frames: s.frames, moving: s.moving, starts: s.starts });
                const runnerFlips = mine === 'runner' ? s.meFlips : s.otherFlips;
                const runnerStates = mine === 'runner' ? s.meStates : s.otherStates;
                h.check(`${tag}: the ${runnerSeat}'s Firedog keeps standing on the ${seat}'s game`,
                    runnerFlips === 0 && Object.keys(runnerStates).join() === 'STANDING', { flips: runnerFlips, states: runnerStates });
                const sitterX = mine === 'sitter' ? s.maxMeX : s.maxOtherX;
                h.check(`${tag}: the ${sitterSeat}'s Firedog stays at the left edge on the ${seat}'s game`, sitterX < 1, sitterX);
            }
            await h.shot(runner, `ice-${sitterSeat}-sits-${runnerSeat}-waits`);

            await h.press(sitter, 'd');
            const resumed = await h.within(3000, async () => {
                const s = await read(runner);
                return s.me.state === 'RUNNING' && s.speed > 0 ? s : null;
            });
            h.check(`${tag}: the ${runnerSeat}'s Firedog runs on by itself once the ${sitterSeat} gets up`, !!resumed, resumed ?? await read(runner));
        }
    },
};
