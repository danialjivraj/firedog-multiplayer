// Map 3's tanks: whichever Firedog takes one, the one clock moves on both games and both timers flash.
'use strict';

const TANK_MS = 10000;
const SLACK_MS = 1200;

module.exports = {
    name: 'tanks',
    title: "Map 3's oxygen and CO2 tanks move the one clock on both games",
    async run(h) {
        const unlock = async (host, guest) => { await h.run(host, h.UNLOCK_ALL); await h.run(guest, h.UNLOCK_ALL); };
        const { host, guest } = await h.session({ tag: 'tanks', setup: unlock, node: 2, map: 'Map3' });
        for (const win of [host, guest]) await h.run(win, h.NO_SPAWNS + h.KEEP_ALIVE);
        await h.sleep(1500);

        const clock = (win) => h.run(win, `const f = game.UI?.timerFlash; return { time: game.time, flash: f ? [f.color, f.startTime] : null, ups: game.powerUps.length, downs: game.powerDowns.length };`);
        const placeTank = (kind, whose) => h.run(host, `
            const { OxygenTank, CarbonDioxideTank } = await import('${h.GAME_URL}entities/powerUpAndDown.js');
            const target = ${whose === 'host' ? 'game.player' : 'game.players.find((p) => p.isRemote)'};
            const tank = new ${kind === 'oxygen' ? 'OxygenTank' : 'CarbonDioxideTank'}(game);
            tank.width = 400; tank.height = 400;
            tank.x = target.x + target.width / 2 - 200;
            tank.y = target.y + target.height / 2 - 200;
            game.${kind === 'oxygen' ? 'powerUps' : 'powerDowns'}.push(tank);
            return true;`);

        async function tank(kind, whose, shift) {
            const startedAt = Date.now();
            const [hostBefore, guestBefore] = [await clock(host), await clock(guest)];
            await placeTank(kind, whose);
            const moved = (before, now, elapsed) => Math.abs((now.time - before.time) - (elapsed + shift)) < SLACK_MS;
            let hostAfter = null, guestAfter = null, hostFlash = null, guestFlash = null, hostAt = null, guestAt = null;
            const end = Date.now() + 4000;
            while (Date.now() < end && !(hostAfter && guestAfter)) {
                const elapsed = Date.now() - startedAt;
                const [hc, gc] = [await clock(host), await clock(guest)];
                const fresh = (now, before) => (now.flash && now.flash[1] !== before.flash?.[1] ? now.flash[0] : null);
                hostFlash ??= fresh(hc, hostBefore);
                guestFlash ??= fresh(gc, guestBefore);
                if (!hostAfter && moved(hostBefore, hc, elapsed)) { hostAfter = hc; hostAt = elapsed; }
                if (!guestAfter && moved(guestBefore, gc, elapsed)) { guestAfter = gc; guestAt = elapsed; }
                await h.sleep(20);
            }
            const label = `${whose === 'host' ? "the host's" : "the guest's"} Firedog takes the ${kind === 'oxygen' ? 'oxygen' : 'CO2'} tank`;
            h.record(label, { hostBefore, guestBefore, hostAfter, guestAfter, hostAt, guestAt, hostFlash, guestFlash });
            h.check(`${label}: the host's clock moves by ${shift / 1000} s`, !!hostAfter, { before: hostBefore.time, after: hostAfter?.time, at: hostAt });
            h.check(`${label}: the guest's clock moves by ${shift / 1000} s`, !!guestAfter, { before: guestBefore.time, after: guestAfter?.time, at: guestAt });
            h.check(`${label}: both move within a second of each other`, hostAt !== null && guestAt !== null && Math.abs(hostAt - guestAt) < 1000, { hostAt, guestAt });
            const colour = shift < 0 ? 'yellow' : 'red';
            h.check(`${label}: both timers flash ${colour}`, hostFlash === colour && guestFlash === colour, { hostFlash, guestFlash });
            const [h2, g2] = [await clock(host), await clock(guest)];
            h.check(`${label}: the tank is gone from both screens`, h2.ups + h2.downs === 0 && g2.ups + g2.downs === 0, { host: [h2.ups, h2.downs], guest: [g2.ups, g2.downs] });
            await h.sleep(600);
            const [h3, g3] = [await clock(host), await clock(guest)];
            h.check(`${label}: then both clocks read the same`, Math.abs(h3.time - g3.time) < 600, { host: Math.round(h3.time), guest: Math.round(g3.time) });
            await h.sleep(1500);
        }

        await tank('oxygen', 'guest', -TANK_MS);
        await h.shot(guest, 'tanks-guest-after-oxygen');
        await tank('co2', 'host', TANK_MS);
        await tank('co2', 'guest', TANK_MS);
        await tank('oxygen', 'host', -TANK_MS);
        await h.shot(host, 'tanks-host-end');
    },
};
