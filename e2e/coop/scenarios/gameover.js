// Game over for both, and each of the host's choices taking both games along.
'use strict';

const ONLY = (process.argv.find((arg) => arg.startsWith('--only=')) ?? '').slice('--only='.length);
const part = (name) => !ONLY || ONLY === name;

async function bothOver(h, host, guest, label) {
    const overMenu = (s) => s.over && s.menu === 'GameOverMenu';
    await h.waitFor(host, overMenu, `${label}: the host's game over`, 10000, h.state);
    await h.waitFor(guest, overMenu, `${label}: the guest's game over`, 10000, h.state);
    await h.sleep(1200);
    return { host: await h.view(host), guest: await h.view(guest) };
}

async function bothPlaying(h, host, guest, map, run, label) {
    const playing = (s) => s && s.inGame && !s.over && s.menu === null && s.map === map && s.coop.run === run && s.players.length === 2;
    const hostNow = await h.within(15000, async () => { const s = await h.state(host); return playing(s) ? s : null; });
    const guestNow = await h.within(15000, async () => { const s = await h.state(guest); return playing(s) ? s : null; });
    h.check(`${label}: both play ${map} again, on the same run`, !!hostNow && !!guestNow,
        { host: hostNow ? null : await h.state(host).then((s) => [s.map, s.coop.run, s.over, s.menu]), guest: guestNow ? null : await h.state(guest).then((s) => [s.map, s.coop.run, s.over, s.menu]) });
    return { host: hostNow, guest: guestNow };
}

module.exports = {
    name: 'gameover',
    title: "game over together, and each of the host's choices on the game-over menu",
    async run(h) {
        if (part('retry') || part('map')) {
            const { host, guest } = await h.session({ tag: 'game over: retry, back to map' });
            await h.run(host, h.NO_SPAWNS);
            await h.sleep(1500);

            if (part('retry')) {
                await h.run(guest, 'game.player.lives = 0;');
                const menus = await bothOver(h, host, guest, 'retry');
                h.record('retry: the game-over menus', menus);
                h.check("retry: the host's menu has its choices, Back to Map among them", ['Retry', 'Back to Map', 'Settings', 'Back to Main Menu'].every((o) => menus.host.options.includes(o)), menus.host.options);
                h.check("retry: the guest's menu leaves the choice to the host, and says so", !menus.guest.options.includes('Retry') && !menus.guest.options.includes('Back to Map') && /Dan chooses/.test(menus.guest.note ?? ''),
                    { options: menus.guest.options, note: menus.guest.note });
                const runBefore = (await h.state(host)).coop.run;
                await h.choose(host, 'Retry');
                const again = await bothPlaying(h, host, guest, 'Map1', runBefore + 1, 'retry');
                if (again.host && again.guest) {
                    h.check('retry: both start the map afresh (the clock from the start, every life back)',
                        again.host.time < 3000 && again.guest.time < 3000 && again.host.players.every((p) => p.lives > 0) && again.guest.players.every((p) => p.lives > 0),
                        { time: [again.host.time, again.guest.time], lives: [again.host.players.map((p) => p.lives), again.guest.players.map((p) => p.lives)] });
                }
                await h.run(host, h.NO_SPAWNS);
                await h.sleep(1500);
            }

            if (part('map')) {
                await h.run(host, 'game.player.lives = 0;');
                await bothOver(h, host, guest, 'back to map');
                const mapsBefore = (await h.state(host)).coop.maps;
                await h.choose(host, 'Back to Map');
                const onMap = (s) => s && s.coop.onMap && s.menu === 'ForestMapMenu' && s.fm.active && !s.over;
                const hostOn = await h.within(15000, async () => { const s = await h.state(host); return onMap(s) && !s.fm.saving ? s : null; });
                const guestOn = await h.within(15000, async () => { const s = await h.state(guest); return onMap(s) ? s : null; });
                h.check('back to map: both on the map screen', !!hostOn && !!guestOn);
                await h.pickMap(host, guest, { node: 0, map: 'Map1' });
                const plays = { host: await h.state(host), guest: await h.state(guest) };
                h.check('back to map: the map picked next is played by both', [plays.host, plays.guest].every((s) => s.coop.maps === mapsBefore + 1 && !s.over),
                    { host: plays.host.coop.maps, guest: plays.guest.coop.maps, before: mapsBefore });
            }
            const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
            h.check('retry, back to map: no errors on either game', errors.length === 0, errors.slice(0, 5));
        }

        if (part('boss')) {
            const unlock = async (host, guest) => { await h.run(host, h.UNLOCK_ALL); await h.run(guest, h.UNLOCK_ALL); };
            const { host, guest } = await h.session({ tag: 'game over: retry final boss', setup: unlock, node: 6, map: 'Map7' });
            for (const win of [host, guest]) await h.run(win, h.KEEP_ALIVE);
            const toTheFight = async (label) => {
                await h.waitFor(guest, (s) => s.boss.id === 'elyvorg' && s.boss.inList, `${label}: the guest's game shows the boss`, 25000, h.state);
                host.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'd' });
                const inView = await h.within(30000, () => h.run(host, 'return game.bossManager.isBossVisible;'));
                host.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'd' });
                if (!inView) throw new Error(`${label}: the boss never came into view`);
                const talkOrFight = (s) => s.cutscene || (s.boss.inFight && !s.cutscene);
                const first = await h.waitFor(host, talkOrFight, `${label}: the host's talk or fight`, 30000, h.state);
                if (first.cutscene) {
                    await h.waitFor(guest, (s) => s.cutscene, `${label}: the guest's talk`, 8000, h.state);
                    await h.sleep(1200);
                    await h.press(host, 'Tab');
                }
                await h.waitFor(host, (s) => s.boss.inFight && !s.cutscene, `${label}: the host's fight`, 15000, h.state);
                await h.waitFor(guest, (s) => s.boss.inFight && !s.cutscene, `${label}: the guest's fight`, 8000, h.state);
                return !!first.cutscene;
            };
            await h.run(host, `game.addPowerDown = () => {}; game.addPowerUp = () => {};
                const gate = game.bossManager.getGateForCurrentMap(); game.coins = gate.minCoins; game.background.totalDistanceTraveled = gate.minDistance;
                for (const list of [game.enemies, game.powerUps, game.powerDowns]) for (const e of list) e.markedForDeletion = true;`);
            await toTheFight('first');
            h.check('final boss: the fight starts on both', true);
            await h.run(host, 'const b = game.boss.current; b.lives = Math.ceil(b.maxLives / 2);');
            await h.sleep(3000);
            const gate = await h.run(host, 'const g = game.bossManager.getGateForCurrentMap(); return { coins: g.minCoins, distance: g.minDistance };');
            const before = await h.state(host);

            await h.run(host, 'clearInterval(window.__keepAlive); game.player.lives = 0;');
            const menus = await bothOver(h, host, guest, 'final boss');
            h.record('final boss: the game-over menus', menus);
            h.check("final boss: the host's menu offers Retry Final Boss first", menus.host.options[0] === 'Retry Final Boss', menus.host.options);
            h.check("final boss: the guest's menu leaves the choice to the host", !menus.guest.options.some((o) => /Retry/.test(o)), menus.guest.options);
            const timeAtEnd = (await h.state(host)).time;
            await h.choose(host, 'Retry Final Boss');
            await h.run(host, h.KEEP_ALIVE);
            const again = await bothPlaying(h, host, guest, 'Map7', before.coop.run + 1, 'final boss');
            if (again.host && again.guest) {
                const distance = await h.run(host, 'return game.background.totalDistanceTraveled;');
                h.record('final boss: after the retry', { time: [timeAtEnd, again.host.time, again.guest.time], coins: again.host.coins, gate, distance });
                h.check('final boss: the time is kept (not from the start), on both', again.host.time >= timeAtEnd - 100 && Math.abs(again.host.time - again.guest.time) < 1000,
                    { before: timeAtEnd, host: again.host.time, guest: again.guest.time });
                h.check("final boss: the host's game is given the gate's coins and distance", again.host.coins >= gate.coins && distance >= gate.distance, { coins: again.host.coins, distance, gate });
            }
            const talkAgain = await toTheFight('again');
            h.record('final boss: the talk again before the fight', talkAgain);
            const boss = { host: (await h.state(host)).boss, guest: (await h.state(guest)).boss };
            const maxLives = await h.run(host, 'return game.boss.current.maxLives;');
            h.check('final boss: the fight from the start, the boss whole again on both', boss.host.lives === maxLives && Math.abs(boss.guest.lives - maxLives) <= 1,
                { host: boss.host.lives, guest: boss.guest.lives, maxLives });
            await h.shot(guest, 'gameover-final-boss-again-guest');
            const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
            h.check('final boss: no errors on either game', errors.length === 0, errors.slice(0, 5));
        }
    },
};
