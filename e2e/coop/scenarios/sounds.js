// The other player's Firedog heard from either seat, quieter, never touching the listener's own sounds.
'use strict';

const ONLY = (process.argv.find((arg) => arg.startsWith('--only=')) ?? '').slice('--only='.length);
const part = (name) => !ONLY || ONLY === name;

const NAMES = ['dash1', 'dash2', 'barkSound', 'fireballSFX', 'gettingHit', 'invisibleInSFX', 'invisibleOutSFX', 'rollingSFX'];

const LISTEN = `
    const partner = game.players.find((p) => p.isRemote);
    const ps = partner?.partnerSounds;
    if (!ps) return false;
    window.__heard = [];
    if (!ps.__listened) {
        const start = ps._start.bind(ps);
        ps._start = (name, copy, loop) => { window.__heard.push(name); return start(name, copy, loop); };
        ps.__listened = true;
    }
    window.__ownPlays = {};
    for (const name of ${JSON.stringify(NAMES)}) {
        const el = game.audioHandler.firedogSFX.sounds[name];
        window.__ownPlays[name] = 0;
        if (!el.__counted) {
            const play = el.play.bind(el);
            el.play = () => { window.__ownPlays[name]++; return play(); };
            el.__counted = true;
        }
    }
    return true;`;

const HEARD = `
    const ps = game.players.find((p) => p.isRemote)?.partnerSounds;
    const own = game.audioHandler.firedogSFX.sounds;
    const copies = {};
    for (const name of ${JSON.stringify(NAMES)}) {
        const copy = ps?._copies.get(name);
        if (copy) copies[name] = { paused: copy.paused, t: Math.round(copy.currentTime * 1000), volume: Math.round(copy.volume * 1000) / 1000,
            ownVolume: Math.round(own[name].volume * 1000) / 1000, inPage: copy.isConnected };
    }
    return { heard: [...window.__heard], copies, ownPlays: { ...window.__ownPlays }, rolling: ps?.isLooping('rollingSFX') ?? null };`;

const OWN_PLAYED = `const own = game.audioHandler.firedogSFX.sounds;
    return Object.fromEntries(${JSON.stringify(NAMES)}.map((name) => [name, own[name].played.length]));`;

module.exports = {
    name: 'sounds',
    title: "the other player's Firedog, heard: what it does, from real copies, quieter, its roll stopping",
    async run(h) {
        const { host, guest } = await h.session({ tag: 'sounds' });
        for (const win of [host, guest]) await h.run(win, h.NO_SPAWNS);
        await h.sleep(1500);

        for (const [seat, actor, listener] of [['host', host, guest], ['guest', guest, host]]) {
            if (!part(seat)) continue;
            const other = seat === 'host' ? 'guest' : 'host';
            const tag = `${seat} acts, ${other} hears`;
            const listening = await h.run(listener, LISTEN);
            if (!listening) throw new Error(`${other}: no other Firedog to listen to`);
            const heard = () => h.run(listener, HEARD);
            const waitHeard = async (name, ms = 3000) => h.within(ms, async () => {
                const now = await heard();
                return now.heard.includes(name) ? now : null;
            });

            await h.press(actor, 'Shift');
            const dash1 = await waitHeard('dash1');
            await h.sleep(700);
            await h.press(actor, 'Shift');
            const dash2 = await waitHeard('dash2');
            h.check(`${tag}: a dash and the second (dash1, dash2)`, !!dash1 && !!dash2, dash2?.heard ?? dash1?.heard ?? null);

            await h.press(actor, 'B', 1, ['control']);
            const bark = await waitHeard('barkSound');
            await h.press(actor, 'q');
            const fireball = await waitHeard('fireballSFX');
            h.check(`${tag}: a bark and a fireball`, !!bark && !!fireball, fireball?.heard ?? bark?.heard ?? null);

            await h.run(actor, 'game.player.lives -= 1;');
            const hit = await waitHeard('gettingHit');
            h.check(`${tag}: a hit`, !!hit, hit?.heard ?? null);

            await h.press(actor, 'e');
            const invisible = await waitHeard('invisibleInSFX');
            const visible = await waitHeard('invisibleOutSFX', 8000);
            h.check(`${tag}: invisible, and back`, !!invisible && !!visible, visible?.heard ?? invisible?.heard ?? null);

            const played = await heard();
            h.record(`${tag}: what was heard`, played);
            const oneShots = ['dash1', 'dash2', 'barkSound', 'fireballSFX', 'gettingHit', 'invisibleInSFX', 'invisibleOutSFX'];
            const reallyPlayed = oneShots.filter((name) => played.copies[name] && (played.copies[name].t > 0 || !played.copies[name].paused));
            h.check(`${tag}: each sound really played (a copy that ran)`, reallyPlayed.length === oneShots.length, { reallyPlayed });
            const quieter = oneShots.every((name) => {
                const c = played.copies[name];
                return c && !c.inPage && Math.abs(c.volume - Math.min(1, c.ownVolume * 0.6)) < 0.01;
            });
            h.check(`${tag}: from copies out of the page, at 0.6 of the listener's own volume`, quieter, played.copies);
            const touched = Object.entries(played.ownPlays).filter(([, n]) => n > 0).map(([name]) => name);
            h.check(`${tag}: the ${other}'s own sounds were never played by it`, touched.length === 0, played.ownPlays);
            const actorOwn = await h.run(actor, OWN_PLAYED);
            h.check(`${tag}: (and the ${seat}'s own game played them, as it did them)`, oneShots.every((name) => actorOwn[name] > 0), actorOwn);

            const before = await h.run(listener, "const el = document.getElementById('barkSound'); const v = el.volume; el.volume = 0.5; return v;");
            await h.sleep(200);
            await h.press(actor, 'B', 1, ['control']);
            await h.sleep(800);
            const turnedDown = await heard();
            await h.run(listener, `document.getElementById('barkSound').volume = ${before};`);
            h.check(`${tag}: the ${other}'s Firedog SFX volume turned down, the bark follows (0.5 x 0.6)`, Math.abs((turnedDown.copies.barkSound?.volume ?? -1) - 0.3) < 0.01, turnedDown.copies.barkSound);

            actor.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'd' });
            actor.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
            const rolling = await h.within(3000, async () => {
                const now = await heard();
                return now.rolling && now.copies.rollingSFX && !now.copies.rollingSFX.paused ? now : null;
            });
            await h.sleep(400);
            const later = await heard();
            h.check(`${tag}: a roll plays its loop on, while it lasts`, !!rolling && !later.copies.rollingSFX.paused && later.copies.rollingSFX.t !== rolling.copies.rollingSFX.t,
                { first: rolling?.copies.rollingSFX ?? null, later: later.copies.rollingSFX ?? null });
            actor.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
            const stopped = await h.within(1500, async () => {
                const now = await heard();
                return now.copies.rollingSFX?.paused && !now.rolling ? now : null;
            });
            h.check(`${tag}: and stops as the roll ends`, !!stopped, stopped?.copies.rollingSFX ?? null);

            actor.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
            const again = await h.within(3000, async () => {
                const now = await heard();
                return now.rolling && !now.copies.rollingSFX?.paused ? now : null;
            });
            await h.press(actor, 'Escape');
            const paused = await h.within(2500, async () => {
                const now = await heard();
                return now.copies.rollingSFX?.paused ? now : null;
            });
            h.check(`${tag}: paused mid-roll, the roll goes quiet on the ${other}'s game`, !!again && !!paused, paused?.copies.rollingSFX ?? again?.copies.rollingSFX ?? null);
            actor.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
            actor.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'd' });
            await h.press(actor, 'Escape');
            await h.waitFor(actor, (s) => !s.paused, `the ${seat}'s game back in play`, 5000, h.state);
            await h.sleep(800);
        }

        await h.shot(guest, 'sounds-guest');
        const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
        h.check('no errors on either game', errors.length === 0, errors.slice(0, 5));
    },
};
