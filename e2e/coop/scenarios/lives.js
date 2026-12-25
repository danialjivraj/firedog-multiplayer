// The other player's lives on the HUD, through a hit and a restart, from either seat.
'use strict';

const HUDS = `
    const animating = (ui) => {
        if (!ui) return null;
        const now = ui.uiTime;
        const blink = ui.lifeBlinkIndex >= 0 && now < ui.lifeBlinkEndTime;
        const gains = [...(ui.lifeGainEndTimes?.values() ?? [])].some((end) => end > now);
        return { blink, gains, prev: ui.prevLives };
    };
    const partnerHud = game.UI._partnerHud ? [...game.UI._partnerHud.huds.values()][0] : null;
    return { own: animating(game.UI), partner: animating(partnerHud), lives: game.player.lives, partnerLives: game.players[1]?.lives ?? null, run: game.coop.flow?.run ?? null };`;

module.exports = {
    name: 'lives',
    title: "the other player's lives on the HUD, through a life lost and a restart",
    async run(h) {
        const { host, guest } = await h.session({ tag: 'lives' });
        for (const win of [host, guest]) await h.run(win, h.NO_SPAWNS);
        await h.sleep(1000);
        const huds = (win) => h.run(win, HUDS);

        await h.run(guest, 'game.player.lives -= 1;');
        const blinked = await h.within(2000, async () => { const s = await huds(host); return s.partner?.blink ? s : null; });
        h.check("a life the guest's Firedog loses blinks on the host's panel for it", !!blinked, blinked);
        await h.run(host, 'game.player.lives -= 2;');
        const blinked2 = await h.within(2000, async () => { const s = await huds(guest); return s.partner?.blink ? s : null; });
        h.check("and one the host's loses, on the guest's panel for it", !!blinked2, blinked2);
        await h.sleep(2500);
        const before = { host: await huds(host), guest: await huds(guest) };
        h.record('before the restart', before);
        h.check('the two Firedogs are on different lives before the restart (host 3, guest 4)',
            before.host.lives === 3 && before.guest.lives === 4 && before.host.partnerLives === 4 && before.guest.partnerLives === 3,
            { host: before.host.lives, guest: before.guest.lives });

        await h.press(host, 'Escape');
        await h.waitFor(host, (v) => v.panel === 'Paused', 'the host paused', 4000);
        await h.choose(host, 'Restart');
        const restarted = (s) => s.run !== before.host.run && s.lives === 5 && s.partnerLives === 5;
        await h.waitFor(host, restarted, "the host's game restarted", 6000, huds);
        await h.waitFor(guest, (s) => s.run !== before.guest.run && s.lives === 5 && s.partnerLives === 5, "the guest's game restarted", 6000, huds);

        const seen = { host: [], guest: [] };
        const end = Date.now() + 2000;
        while (Date.now() < end) {
            seen.host.push(await huds(host));
            seen.guest.push(await huds(guest));
            await h.sleep(40);
        }
        for (const seat of ['host', 'guest']) {
            const list = seen[seat];
            const partnerAnimated = list.filter((s) => s.partner?.blink || s.partner?.gains).length;
            const ownAnimated = list.filter((s) => s.own?.blink || s.own?.gains).length;
            h.record(`${seat} after the restart`, { samples: list.length, partnerAnimated, ownAnimated, last: list.at(-1) });
            h.check(`${seat}: the other player's panel starts afresh after the restart (no lives animation)`, list.length > 10 && partnerAnimated === 0, { partnerAnimated, samples: list.length });
            h.check(`${seat}: its own panel does too`, ownAnimated === 0, { ownAnimated });
            h.check(`${seat}: both panels show 5 lives`, list.at(-1).lives === 5 && list.at(-1).partnerLives === 5 && list.at(-1).partner?.prev === 5, list.at(-1));
        }
        await h.shot(host, 'lives-host-after-restart');

        await h.run(guest, 'game.player.lives -= 1;');
        const again = await h.within(2000, async () => { const s = await huds(host); return s.partner?.blink ? s : null; });
        h.check("after the restart, a life the guest's Firedog loses blinks on the host's panel again", !!again, again);
    },
};
