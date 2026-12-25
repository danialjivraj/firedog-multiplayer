// One Firedog sitting at the left edge while the other's player presses nothing, then Elyvorg walking in.
'use strict';

const READ = `
    const r1 = (n) => Math.round(n * 10) / 10;
    const boss = game.boss.current;
    return {
        speed: game.speed,
        me: { x: r1(game.player.x), state: game.player.currentState?.state ?? null, desired: game.player.desiredSpeed },
        other: game.players.filter((p) => p !== game.player).map((p) => ({ x: r1(p.x), state: p.currentState?.state ?? null }))[0] ?? null,
        right: r1(game.width - game.player.width),
        bossGap: boss ? r1(game.width - boss.width - boss.x) : null,
        visible: !!game.isBossVisible, talk: !!game.boss.talkToBoss, cutscene: !!game.cutsceneActive,
    };`;
const TRACK = `
    const track = window.__bossTrack = { gaps: [], since: null };
    const tick = () => {
        const boss = game.boss.current;
        if (game.isBossVisible && boss) {
            track.since ??= performance.now();
            if (performance.now() - track.since < 2500) track.gaps.push(Math.round((game.width - boss.width - boss.x) * 10) / 10);
        }
        if (track.since === null || performance.now() - track.since < 2500) requestAnimationFrame(tick);
    };
    tick();
    return true;`;
const NO_ITEMS = 'game.addEnemy = () => {}; game.addPowerDown = () => {}; game.addPowerUp = () => {}; for (const list of [game.enemies, game.powerUps, game.powerDowns]) for (const e of list) e.markedForDeletion = true;';
const GATE = `const gate = game.bossManager.getGateForCurrentMap();
    game.coins = gate.minCoins; game.background.totalDistanceTraveled = gate.minDistance;
    for (const list of [game.enemies, game.powerUps, game.powerDowns]) for (const e of list) e.markedForDeletion = true;
    delete game.addEnemy;`;

module.exports = {
    name: 'approach',
    title: 'a Firedog sitting at the left edge: the other stands and waits, and both run when the boss walks in',
    async run(h) {
        const read = (win) => h.run(win, READ);
        for (const sitterSeat of ['host', 'guest']) {
            const runnerSeat = sitterSeat === 'host' ? 'guest' : 'host';
            const tag = `the ${sitterSeat} sits`;
            const unlock = async (host, guest) => { await h.run(host, h.UNLOCK_ALL); await h.run(guest, h.UNLOCK_ALL); };
            const wins = await h.session({ tag, setup: unlock, node: 6, map: 'Map7' });
            const { host } = wins;
            const sitter = wins[sitterSeat];
            const runner = wins[runnerSeat];
            for (const win of [wins.host, wins.guest]) await h.run(win, h.KEEP_ALIVE);
            await h.run(host, NO_ITEMS);

            await h.press(sitter, 'd');
            await h.press(runner, 'd');
            await h.sleep(800);
            const sits = async () => {
                await h.press(sitter, 's');
                await h.waitFor(sitter, (s) => s.me.state === 'SITTING' && s.me.x === 0, `${tag}: at the left edge`, 8000, read);
                await h.waitFor(host, (s) => s.speed === 0, `${tag}: the host's world held still`, 4000, read);
                await h.sleep(600);
            };

            await sits();
            const waitFrom = await read(runner);
            await h.sleep(1500);
            const waitTo = await read(runner);
            h.record(`${tag}: the ${runnerSeat}'s Firedog meanwhile`, { from: waitFrom.me, to: waitTo.me });
            h.check(`${tag}: the ${runnerSeat}'s Firedog stands while the world waits`, waitTo.me.state === 'STANDING', waitTo.me);
            h.check(`${tag}: and stays where it is`, Math.abs(waitTo.me.x - waitFrom.me.x) < 1, [waitFrom.me.x, waitTo.me.x]);
            const seen = await read(sitter);
            h.check(`${tag}: the ${sitterSeat}'s game shows it standing too`, seen.other?.state === 'STANDING', seen.other);
            await h.shot(runner, `${sitterSeat}-sits-${runnerSeat}-waits`);

            await h.press(sitter, 'd');
            const resumed = await h.within(3000, async () => {
                const s = await read(runner);
                return s.me.state === 'RUNNING' && s.speed > 0 ? s : null;
            });
            h.check(`${tag}: the ${runnerSeat}'s Firedog runs on by itself once the ${sitterSeat} gets up`, !!resumed, resumed ?? await read(runner));
            await h.sleep(600);

            await sits();
            for (const win of [wins.host, wins.guest]) await h.run(win, TRACK);
            await h.run(host, GATE);
            await h.waitFor(sitter, (s) => s.talk, `${tag}: Elyvorg on its way`, 15000, read);
            const forced = await h.within(3000, async () => {
                const s = await read(sitter);
                return s.me.state === 'RUNNING' ? s : null;
            });
            h.check(`${tag}: the ${sitterSeat}'s Firedog gets up and runs to the boss`, !!forced, forced ?? await read(sitter));
            if (!forced) {
                const stuck = await read(runner);
                h.record(`${tag}: (nobody running) the ${runnerSeat}'s Firedog`, stuck.me);
                await h.press(sitter, 'd');
            }
            const inView = await h.within(30000, () => h.run(host, 'return game.isBossVisible;'));
            if (!inView) throw new Error(`${tag}: Elyvorg never came into view`);
            await h.sleep(2800);
            for (const [seat, win] of Object.entries(wins)) {
                const gaps = await h.run(win, 'return window.__bossTrack.gaps;');
                const worst = Math.max(...gaps.map(Math.abs));
                h.record(`${tag}: Elyvorg's distance from the right edge on the ${seat}'s screen`, { frames: gaps.length, worst, last: gaps[gaps.length - 1] });
                h.check(`${tag}: Elyvorg stays at the right edge on the ${seat}'s screen`, gaps.length > 20 && worst <= 2, { frames: gaps.length, worst });
            }
            await h.shot(host, `${sitterSeat}-sat-boss-in-view`);
            for (const [seat, win] of Object.entries(wins)) {
                const talk = await h.within(15000, async () => (await read(win)).cutscene);
                h.check(`${tag}: the talk begins on the ${seat}'s game`, !!talk);
            }
        }
    },
};
