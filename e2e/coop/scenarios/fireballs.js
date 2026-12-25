// A fireball that hits an enemy goes from both screens at about the same moment.
'use strict';

const MARGIN_PX = 160;

module.exports = {
    name: 'fireballs',
    title: 'a fireball that hits goes from both screens at the hit, from either seat',
    async run(h) {
        const { host, guest } = await h.session({ tag: 'fireballs' });
        for (const win of [host, guest]) await h.run(win, h.NO_SPAWNS + h.KEEP_ALIVE);
        await h.sleep(1000);

        const id = await h.run(host, `
            const { MeatSoldier } = await import('${h.GAME_URL}entities/enemies/enemies.js');
            const e = new MeatSoldier(game);
            e.xSpeed = 0; e.speed = 0;
            e.lives = 9;
            e.width = 160; e.height = 600;
            e.x = game.player.x + 900;
            e.y = game.height - game.groundMargin - e.height;
            game.enemies.push(e);
            window.__target = e;
            for (let i = 0; i < 100 && game.coop.world.worldIdOf(e) === undefined; i++) await new Promise((r) => setTimeout(r, 20));
            return game.coop.world.worldIdOf(e) ?? null;`);
        h.check('the enemy is in the shared world', id !== null, id);
        await h.waitFor(guest, (s) => s.enemies.some(([eid]) => eid === id), "the enemy on the guest's screen", 4000, h.state);
        const enemy = (await h.state(host)).enemies.find(([eid]) => eid === id);
        const [, , enemyX] = enemy;

        const probe = (win, mine) => h.run(win, `
            const fbs = (game.behindPlayerParticles || []).filter((f) => f && f._isFireball && !f.markedForDeletion && ${mine ? 'f.owner === game.player' : 'f.owner !== game.player'});
            const target = game.enemies.find((e) => game.coop.world.worldIdOf(e) === ${id});
            return { xs: fbs.map((f) => Math.round(f.x + (f.size ?? 0) / 2)), lives: target ? target.lives : null, now: performance.now() };`);

        async function throwAt(thrower, other, label) {
            const livesBefore = (await probe(host, true)).lives;
            await h.press(thrower, 'q');
            let thrownSeen = false, copySeen = false, thrownGoneAt = null, copyGoneAt = null, copyMaxX = -Infinity, thrownMaxX = -Infinity;
            const start = Date.now();
            while (Date.now() - start < 3000 && (thrownGoneAt === null || copyGoneAt === null)) {
                const [mine, copy] = [await probe(thrower, true), await probe(other, false)];
                if (mine.xs.length) { thrownSeen = true; thrownMaxX = Math.max(thrownMaxX, ...mine.xs); }
                else if (thrownSeen && thrownGoneAt === null) thrownGoneAt = Date.now() - start;
                if (copy.xs.length) { copySeen = true; copyMaxX = Math.max(copyMaxX, ...copy.xs); }
                else if (copySeen && copyGoneAt === null) copyGoneAt = Date.now() - start;
                await h.sleep(15);
            }
            await h.sleep(500);
            const livesAfter = (await probe(host, true)).lives;
            h.record(label, { enemyX, thrownMaxX, copyMaxX, thrownGoneAt, copyGoneAt, livesBefore, livesAfter });
            h.check(`${label}: the fireball hits the enemy (one life off, on the host's game)`, livesAfter === livesBefore - 1, { livesBefore, livesAfter });
            h.check(`${label}: the thrower's fireball goes at the enemy`, thrownSeen && thrownGoneAt !== null && thrownMaxX < enemyX + MARGIN_PX, { thrownMaxX, enemyX });
            h.check(`${label}: the copy on the other screen goes at the enemy too, not flying on`,
                copySeen && copyGoneAt !== null && copyMaxX < enemyX + MARGIN_PX, { copyMaxX, enemyX });
            h.check(`${label}: ...and at about the same moment`, thrownGoneAt !== null && copyGoneAt !== null && Math.abs(copyGoneAt - thrownGoneAt) < 600, { thrownGoneAt, copyGoneAt });
        }

        await throwAt(host, guest, "the host's fireball");
        await h.sleep(1200);
        await throwAt(guest, host, "the guest's fireball");

        await h.run(host, 'window.__target.markedForDeletion = true;');
        await h.sleep(800);
        await h.press(host, 'q');
        let copyMaxX = -Infinity;
        const start = Date.now();
        while (Date.now() - start < 2500) {
            const copy = await probe(guest, false);
            if (copy.xs.length) copyMaxX = Math.max(copyMaxX, ...copy.xs);
            await h.sleep(20);
        }
        h.check('a fireball that hits nothing flies on to the edge of the other screen too', copyMaxX > 1800, { copyMaxX });
    },
};
