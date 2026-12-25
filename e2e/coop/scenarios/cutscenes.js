// Cutscenes only the host moves on: the guest's presses move nothing and bring up one notice.
'use strict';

async function guestPresses(h, host, guest, label) {
    const said = `Only ${await h.run(guest, 'return game.coop.partnerName;')} can continue or skip the cutscene.`;
    const where = (win) => h.run(win, 'const c = game.currentCutscene; return c ? [c.constructor.name, c.dialogueIndex, !!c.finished] : null;');
    const noticesOf = async (win) => (await h.state(win)).coop.notices;
    const reminder = (win) => h.run(win, `const c = game.currentCutscene; let drawn = 0;
        c?.drawReminder?.({ drawImage: (image) => { if (image === c.reminderImage) drawn++; } }); return drawn;`);
    const shot = label.replace(/\s+/g, '-');

    await h.waitFor(guest, (s) => s && s.cutscene && s.ready, `${label}: the guest's cutscene faded in`, 10000, h.state);
    const tabToSkip = { host: await reminder(host), guest: await reminder(guest) };
    h.check(`${label}: "Tab to skip" on the host's game only`, tabToSkip.host === 1 && tabToSkip.guest === 0, tabToSkip);

    const before = [await where(host), await where(guest)];
    await h.press(guest, 'Enter');
    const told = await noticesOf(guest);
    await h.sleep(300);
    await h.shot(guest, `${shot}-guest-told`);
    await h.shot(host, `${shot}-host`);
    await h.click(guest);
    await h.press(guest, 'Tab');
    await h.press(guest, 'Enter');
    await h.sleep(200);
    const after = [await where(host), await where(guest)];
    const stillTold = await noticesOf(guest);
    const hostTold = await noticesOf(host);
    h.record(`${label}: the guest told, and the cutscene on both`, { said, told, stillTold, hostTold, before, after });
    h.check(`${label}: the guest's Enter: a notice that only the host can continue or skip the cutscene`, told.length === 1 && told[0] === said, { told, said });
    h.check(`${label}: a click, Tab and Enter again: still the one notice, and the cutscene where it was on both games`,
        stillTold.length === 1 && stillTold[0] === said && before[0] !== null && JSON.stringify(after) === JSON.stringify(before), { stillTold, before, after });
    h.check(`${label}: the host's game is told nothing`, hostTold.length === 0, hostTold);

    const gone = await h.within(4000, async () => ((await noticesOf(guest)).length === 0 ? true : null));
    await h.press(guest, 'Enter');
    const again = await noticesOf(guest);
    h.check(`${label}: the notice goes by itself after a moment, and the next press brings it back`, !!gone && again.length === 1 && again[0] === said, { gone: !!gone, again });
    await h.run(guest, `const said = ${JSON.stringify(said)}; const told = performance.now(); window.__told = { told, ended: null, gone: null };
        const watch = setInterval(() => {
            const now = performance.now();
            if (window.__told.ended === null && !game.cutsceneActive) window.__told.ended = now;
            if (window.__told.gone === null && !game.coop.notices.some((n) => n.text === said)) window.__told.gone = now;
            if ((window.__told.ended !== null && window.__told.gone !== null) || now - told > 8000) clearInterval(watch);
        }, 10);`);
}

async function wentWithIt(h, guest, label) {
    const times = await h.run(guest, `const s = window.__told; const at = (t) => (t === null ? null : Math.round(t - s.told));
        return s ? { ended: at(s.ended), gone: at(s.gone) } : null;`);
    h.record(`${label}: from the guest's last press, when the cutscene ended there and when the notice went (ms)`, times);
    h.check(`${label}: the notice went with the cutscene, within its fade (the cutscene over well before it would have gone by itself)`,
        !!times && times.ended !== null && times.gone !== null && times.ended < 2000 && times.gone - times.ended <= 400, times);
}

module.exports = {
    name: 'cutscenes',
    title: "the cutscenes the host moves on, from the guest's seat: the map's story and its end cutscene",
    async run(h) {
        const { host, guest } = await h.session({ tag: 'cutscenes', inStory: (hw, gw) => guestPresses(h, hw, gw, 'story') });
        await wentWithIt(h, guest, 'story');

        await h.run(host, h.NO_SPAWNS);
        await h.sleep(1000);
        await h.run(host, 'game.enterCabin();');
        const inEnd = (s) => s && s.cutscene && s.end;
        await h.waitFor(host, inEnd, "the host's end cutscene", 10000, h.state);
        await h.waitFor(guest, inEnd, "the guest's end cutscene", 10000, h.state);
        await h.waitFor(host, (s) => s && s.ready, "the host's end cutscene faded in", 10000, h.state);
        await h.sleep(400);
        await guestPresses(h, host, guest, 'end cutscene');
        await h.press(host, 'Tab');
        const onMap = (s) => s && s.coop.onMap && s.menu === 'ForestMapMenu' && !s.cutscene;
        const hostOn = await h.within(15000, async () => { const s = await h.state(host); return onMap(s) ? s : null; });
        const guestOn = await h.within(15000, async () => { const s = await h.state(guest); return onMap(s) ? s : null; });
        h.check("end cutscene: the host's Tab ends it on both, and both are on the map screen", !!hostOn && !!guestOn,
            { host: hostOn ? null : await h.state(host).then((s) => [s.menu, s.cutscene, s.coop.onMap]), guest: guestOn ? null : await h.state(guest).then((s) => [s.menu, s.cutscene, s.coop.onMap]) });
        await wentWithIt(h, guest, 'end cutscene');

        const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
        h.check('cutscenes: no errors on either game', errors.length === 0, errors.slice(0, 5));
    },
};
