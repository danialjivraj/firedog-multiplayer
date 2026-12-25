// The background's easter eggs (a Zabby, Map 3's big fish) and its layers, the same on both screens.
'use strict';

const ONLY = (process.argv.find((arg) => arg.startsWith('--only=')) ?? '').slice('--only='.length);
const OLD = process.argv.includes('--old');
const PARTS = [
    { name: 'Map1', node: 0, map: 'Map1', key: 'map1Zabby1', playMs: 34000 },
    { name: 'Map3', node: 2, map: 'Map3', key: 'map3Zabby1', fish: true, playMs: 20000 },
    { name: 'BonusMap2', node: 8, map: 'BonusMap2', key: 'bonusMap2Zabby4', pick: 1, playMs: 24000 },
    { name: 'BonusMap3', node: 9, map: 'BonusMap3', key: 'bonusMap3Zabby2', playMs: 14000, setup: 'game.elyvorgDefeated = true; game.glacikalDefeated = true;' },
];
const LAYER_MAX_PX = 12;
const LAYER_MEAN_PX = 1.5;
const EGG_MAX_PX = 4;
const MOMENT_MS = 70;
const LATE_MS = 100;
const LAST_MS = 70;

const RECORD = (gameUrl, old) => `
    const { backgroundStateOf } = await import('${gameUrl}multiplayer/backgroundSync.js');
    const { Layer, MovingLayer } = await import('${gameUrl}background/layers.js');
    const { Background } = await import('${gameUrl}background/background.js');
    const { BackgroundEffect } = await import('${gameUrl}background/effects/backgroundEffect.js');
    const bg = game.background;
    if (${old} && !game.coop.isHost) {
        for (const Type of [Background, BackgroundEffect]) Object.defineProperty(Type.prototype, 'followsHost', { get: () => false, configurable: true });
        game.coop.world.background.show = () => {};
    }
    const W = game.width;
    const plain = bg.backgroundLayers.filter((l) => l instanceof Layer && !(l instanceof MovingLayer));
    const ground = plain.find((l) => l.bgSpeed === 1);
    const travel = (l) => l.segmentsPassed * W - l.x;
    const moment = () => (game.coop.isHost ? document.timeline.currentTime : game.coop.partner?.buffer?.playhead ?? null);
    window.__bgRec = [];
    const draw = bg.draw.bind(bg);
    bg.draw = (context) => {
        draw(context);
        const t = moment();
        if (typeof t !== 'number') return;
        const chosen = bg.oneShot;
        const carrier = chosen ? bg.backgroundLayers[chosen.index] : null;
        const layer = carrier instanceof Layer ? [travel(carrier), carrier._oneShotState, carrier._oneShotImage?.id ?? null] : null;
        window.__bgRec.push([t, { s: bg.scrolled, ground: travel(ground), layer, eggs: backgroundStateOf(bg)[2] }]);
    };
    return { layers: plain.length };`;

const CHOOSE = (key, pick, fish) => `
    const bg = game.background;
    const keys = [];
    const carriers = new Map();
    for (const obj of bg.backgroundLayers) {
        if (typeof obj?.getOneShotKeys !== 'function' || (obj.hasOneShotCandidate && !obj.hasOneShotCandidate())) continue;
        for (const k of obj.getOneShotKeys()) {
            if (!keys.includes(k)) keys.push(k);
            carriers.set(k, [...(carriers.get(k) ?? []), obj]);
        }
    }
    const real = Math.random;
    let n = 0;
    Math.random = () => { n++; if (n === 1) return (keys.indexOf('${key}') + 0.5) / keys.length; if (n === 2) return (${pick} + 0.5) / carriers.get('${key}').length; return real(); };
    bg._oneShotTriggerDistance = 0;
    try { bg._maybeTriggerOneShot(); } finally { Math.random = real; }
    const chosen = bg.oneShot;
    const carrier = chosen && bg.backgroundLayers[chosen.index];
    if (carrier?._oneShotDragon) carrier._oneShotDragon.speedX = 1.5;
    if (carrier?.constructor?.name?.endsWith('FlyBy')) carrier.speed = 6;
    for (const m of carrier?.meteors ?? []) if (m.__oneShot) { const k = 0.25 / Math.abs(m.vx); m.vx *= k; m.vy *= k; }
    if (${fish}) {
        const school = bg.backgroundLayers.find((l) => l.constructor.name === 'BigFish');
        school.spawnNewFish();
        school.backgroundEntities[0].speed = 0.16;
    }
    return { chosen, kind: carrier?.constructor?.name ?? null };`;

function at(notes, t, read) {
    let lo = 0;
    let hi = notes.length - 1;
    if (!notes.length || t < notes[0][0] || t > notes[hi][0]) return null;
    while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (notes[mid][0] <= t) lo = mid; else hi = mid;
    }
    const [ta, a] = notes[lo];
    const [tb, b] = notes[hi];
    if (tb - ta > 40) return null;
    const va = read(a);
    const vb = read(b);
    if (va === null || vb === null) return null;
    if (tb === ta) return va;
    return va + (vb - va) * ((t - ta) / (tb - ta));
}

function apart(host, guest, read, from = -Infinity, to = Infinity) {
    const gaps = [];
    let worst = null;
    for (const [t, look] of guest) {
        if (t < from || t > to) continue;
        const want = at(host, t, read);
        const got = read(look);
        if (want === null || got === null) continue;
        const gap = Math.abs(want - got);
        gaps.push(gap);
        if (!worst || gap > worst[0]) worst = [gap, Math.round(t), Math.round(want * 100) / 100, Math.round(got * 100) / 100];
    }
    const max = gaps.length ? Math.max(...gaps) : null;
    const mean = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null;
    return { compared: gaps.length, max: max === null ? null : Math.round(max * 100) / 100, mean: mean === null ? null : Math.round(mean * 1000) / 1000, worst: worst?.slice(1) ?? null };
}

function turns(notes, read) {
    const out = [];
    for (const [t, look] of notes) {
        const value = read(look);
        if (!out.length || out[out.length - 1][1] !== value) out.push([Math.round(t), value]);
    }
    return out;
}

module.exports = {
    name: 'background',
    title: "the background's easter eggs (Zabby, the big fish) the same on both screens, and its layers scrolling as one",
    async run(h) {
        if (ONLY && !PARTS.some((p) => p.name === ONLY)) throw new Error(`no part "${ONLY}": there are ${PARTS.map((p) => p.name).join(', ')}`);
        for (const part of PARTS) {
            if (ONLY && ONLY !== part.name) continue;
            const unlock = async (host, guest) => { await h.run(host, h.UNLOCK_ALL + (part.setup ?? '')); await h.run(guest, h.UNLOCK_ALL + (part.setup ?? '')); };
            const { host, guest } = await h.session({ tag: `background ${part.name}${OLD ? ' (old)' : ''}`, setup: unlock, node: part.node, map: part.map });
            for (const win of [host, guest]) await h.run(win, h.NO_SPAWNS + h.KEEP_ALIVE);
            await h.run(host, 'clearInterval(window.__hold); window.__hold = setInterval(() => { const bg = window.__game.background; bg.totalDistanceTraveled = Math.min(bg.totalDistanceTraveled, window.__game.maxDistance * 0.4); }, 300);');
            for (const win of [host, guest]) await h.run(win, RECORD(h.GAME_URL, OLD));

            const start = Date.now();
            let chose = null;
            let shots = 0;
            while (Date.now() - start < part.playMs) {
                for (const win of [host, guest]) win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'd' });
                const runFor = Date.now() + 3000;
                while (Date.now() < runFor) {
                    if (!chose && Date.now() - start > 1500) {
                        chose = await h.run(host, CHOOSE(part.key, part.pick ?? 0, !!part.fish));
                        h.record(`${part.name}: the host's game chooses its Zabby`, chose);
                    }
                    if (chose && shots < 2) {
                        const inView = await h.run(host, `const bg = game.background; const c = bg.backgroundLayers[bg.oneShot?.index];
                            return c?._oneShotState === 'active' || (c?._oneShotState === undefined && !!(c?._active || c?._oneShotDragon || (c?.meteors ?? []).some((m) => m.__oneShot && m.x > 200 && m.x < 1700)));`);
                        if (inView && (shots === 0 || Date.now() - start > part.playMs * 0.7)) {
                            await Promise.all([h.shot(host, `background-${part.name}-host`), h.shot(guest, `background-${part.name}-guest`)]);
                            shots++;
                        }
                    }
                    await h.sleep(100);
                }
                for (const win of [host, guest]) win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'd' });
                await h.sleep(600);
            }
            await h.run(host, 'clearInterval(window.__hold);');

            const notes = { host: await h.run(host, 'return window.__bgRec;'), guest: await h.run(guest, 'return window.__bgRec;') };
            const chosen = { host: await h.run(host, 'return game.background.oneShot;'), guest: await h.run(guest, 'return game.background.oneShot;') };
            h.record(`${part.name}: frames noted`, { host: notes.host.length, guest: notes.guest.length, scrolled: notes.host[notes.host.length - 1]?.[1].s });
            h.check(`${part.name}: the same Zabby in the same place on both games`, !!chosen.host && JSON.stringify(chosen.host) === JSON.stringify(chosen.guest), chosen);

            const ground = apart(notes.host, notes.guest, (look) => look.ground);
            h.record(`${part.name}: the ground, the guest's against the host's at the same moment (px)`, ground);
            h.check(`${part.name}: the ground scrolls as one on both`, ground.compared > 300 && ground.max <= LAYER_MAX_PX && ground.mean <= LAYER_MEAN_PX, ground);

            if (chose?.kind === 'Layer') {
                const layer = apart(notes.host, notes.guest, (look) => look.layer?.[0] ?? null);
                h.record(`${part.name}: the layer hiding the Zabby (px)`, layer);
                h.check(`${part.name}: the layer hiding the Zabby scrolls as one on both`, layer.compared > 300 && layer.max <= LAYER_MAX_PX, layer);
                const states = { host: turns(notes.host, (look) => look.layer?.[1] ?? null), guest: turns(notes.guest, (look) => look.layer?.[1] ?? null) };
                h.record(`${part.name}: the Zabby's turns (moment, state)`, states);
                const names = (list) => list.map(([, state]) => state).filter((state) => state !== null);
                h.check(`${part.name}: the Zabby comes into view, fills the layer and goes, on both`,
                    names(states.host).join() === 'pending,queued,active,done' && names(states.guest).join() === names(states.host).join(), states);
                const moments = names(states.host).map((state) => {
                    const a = states.host.find(([, s]) => s === state);
                    const b = states.guest.find(([, s]) => s === state);
                    return [state, a && b ? Math.round(Math.abs(a[0] - b[0])) : null];
                });
                h.check(`${part.name}: ...at the same moments`, moments.every(([, ms]) => ms !== null && ms <= MOMENT_MS), moments);
            }

            const eggKey = (egg) => `${egg[0]}:${egg[1]}`;
            const kinds = new Set(notes.host.flatMap(([, look]) => look.eggs.map(eggKey)));
            h.check(`${part.name}: the host's game showed ${part.fish ? 'its Zabby and a big fish' : chose?.kind === 'Layer' ? 'no other egg' : 'its Zabby'}`,
                kinds.size === (part.fish ? 2 : chose?.kind === 'Layer' ? 0 : 1), [...kinds]);
            for (const key of kinds) {
                const read = (axis) => (look) => { const egg = look.eggs.find((e) => eggKey(e) === key); return egg ? egg[2 + axis] : null; };
                const span = (list) => { const seen = list.filter(([, look]) => look.eggs.some((e) => eggKey(e) === key)); return seen.length ? [seen[0][0], seen[seen.length - 1][0]] : null; };
                const [hs, gs] = [span(notes.host), span(notes.guest)];
                const gone = notes.host[notes.host.length - 1][0] > (hs?.[1] ?? Infinity) + 200;
                const last = gone ? hs[1] - LAST_MS : Infinity;
                const x = apart(notes.host, notes.guest, read(0), -Infinity, last);
                const y = apart(notes.host, notes.guest, read(1), -Infinity, last);
                const size = await h.run(host, `const img = document.getElementById('${key.split(':')[1]}'); return img ? { w: img.width, h: img.height, screen: game.width } : null;`);
                const lastSeen = (list) => list.filter(([, look]) => look.eggs.some((e) => eggKey(e) === key)).at(-1)?.[1].eggs.find((e) => eggKey(e) === key) ?? null;
                const tail = gone ? { x: apart(notes.host, notes.guest, read(0), last), y: apart(notes.host, notes.guest, read(1), last), host: lastSeen(notes.host), guest: lastSeen(notes.guest) } : null;
                h.record(`${part.name}: ${key}, the guest's against the host's at the same moment (px)`, { x, y, size, tail });
                h.check(`${part.name}: ${key} at the same place on both`, x.compared > 100 && x.max <= EGG_MAX_PX && y.max <= EGG_MAX_PX, { x, y });
                const ends = hs && gs ? [Math.round(gs[0] - hs[0]), Math.round(gs[1] - hs[1])] : null;
                const late = (ms) => ms >= -MOMENT_MS && ms <= LATE_MS;
                h.check(`${part.name}: ${key} comes${gone ? ' and goes' : ''} at the same moment on both`,
                    !!ends && late(ends[0]) && (!gone || late(ends[1])), { host: hs, guest: gs, ends });
            }
            if (chose?.kind && chose.kind !== 'Layer') {
                const shown = { host: await h.run(host, 'const bg = game.background; return !!bg.backgroundLayers[bg.oneShot.index]._oneShotShown;'),
                    guest: await h.run(guest, 'const bg = game.background; return !!bg.backgroundLayers[bg.oneShot?.index ?? -1]?._oneShotShown;') };
                h.check(`${part.name}: once the Zabby has gone by it is gone for good, on both`, shown.host && shown.guest, shown);
            }
            const both = { host: await h.state(host), guest: await h.state(guest) };
            h.check(`${part.name}: both still playing it together`, [both.host, both.guest].every((s) => s.inGame && s.map === part.map && s.coop.playing && !s.over),
                { host: [both.host.map, both.host.over], guest: [both.guest.map, both.guest.over] });
            const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
            h.check(`${part.name}: no errors on either game`, errors.length === 0, errors.slice(0, 5));
        }
    },
};
