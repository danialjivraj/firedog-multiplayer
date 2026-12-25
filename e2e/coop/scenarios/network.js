// A network that dies without a word and comes back: play stands still, then goes on in step, nothing lost.
'use strict';

const PARTS = ['short', 'long', 'mapscreen', 'missed', 'minimized', 'gone'];
const ONLY = (process.argv.find((arg) => arg.startsWith('--only=')) ?? '').slice('--only='.length);

module.exports = {
    name: 'network',
    title: 'a network that dies and comes back: play stands still, nothing is lost, and what was missed is followed',
    async run(h) {
        if (ONLY && !PARTS.includes(ONLY)) throw new Error(`no part "${ONLY}": there are ${PARTS.join(', ')}`);
        const want = (part) => !ONLY || ONLY === part;
        const unlock = async (host, guest) => { await h.run(host, h.UNLOCK_ALL); await h.run(guest, h.UNLOCK_ALL); };
        const coopOf = async (win) => (await h.state(win)).coop;
        const until = (win, test, ms) => h.within(ms, async () => { const c = await coopOf(win); return test(c) ? c : null; });
        const heldSaying = async (win, test, notice, ms) => (await until(win, (c) => test(c) && c.notice === notice, ms)) ?? coopOf(win);
        const seatMs = async (win) => 1000 * await h.run(win, `const { RECONNECT_SECONDS } = await import('${h.GAME_URL}multiplayer/net/protocol.js'); return RECONNECT_SECONDS;`);
        const counting = (c, seat) => typeof c?.left === 'number' && c.left > 0 && c.left <= seat;

        async function playing(tag) {
            const { host, guest } = await h.session({ tag: `network ${tag}`, setup: unlock });
            for (const win of [host, guest]) await h.run(win, h.NO_SPAWNS + h.KEEP_ALIVE);
            await h.run(host, `const { MeatSoldier } = await import('${h.GAME_URL}entities/enemies/enemies.js');
                for (let i = 0; i < 3; i++) { const e = new MeatSoldier(game); e.x = 1300 + i * 220; game.enemies.push(e); }
                return true;`);
            await h.sleep(1500);
            return { host, guest };
        }

        async function together(host, guest, label, ms = 15000) {
            const ok = (s) => s && s.coop.playing && s.coop.partner && !s.coop.held && s.players.length === 2;
            const hostOk = await h.within(ms, async () => { const s = await h.state(host); return ok(s) ? s : null; });
            const guestOk = await h.within(ms, async () => { const s = await h.state(guest); return ok(s) ? s : null; });
            const now = { host: (await h.state(host)).coop, guest: (await h.state(guest)).coop };
            h.check(`${label}: both play on together`, !!hostOk && !!guestOk, { host: [now.host.hold, now.host.notice], guest: [now.guest.hold, now.guest.notice] });
        }

        async function inStep(host, guest, label) {
            await h.sleep(1500);
            const [hs, gs] = [await h.state(host), await h.state(guest)];
            const hostIds = new Set(hs.enemies.map((e) => e[0]));
            const stray = gs.enemies.filter((e) => e[0] !== null && !hostIds.has(e[0])).length;
            const lost = await h.run(guest, 'return !!game.coop.world?.waitingForAll;');
            h.check(`${label}: the guest's world is the host's`, !lost && stray <= 1 && gs.enemies.length >= hs.enemies.length - 1,
                { lost, stray, host: hs.enemies.length, guest: gs.enemies.length });
            h.check(`${label}: both clocks read the same`, Math.abs(hs.time - gs.time) < 700, { host: hs.time, guest: gs.time });
            h.check(`${label}: the same map and run on both`, hs.coop.run === gs.coop.run && hs.coop.maps === gs.coop.maps && hs.map === gs.map,
                { host: [hs.map, hs.coop.maps, hs.coop.run], guest: [gs.map, gs.coop.maps, gs.coop.run] });
            const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
            h.check(`${label}: no errors on either game`, errors.length === 0, errors.slice(0, 5));
        }

        if (want('short')) {
            const { host, guest } = await playing('short');
            await h.run(host, 'window.__shifts = []; const flash = game.flashClock.bind(game); game.flashClock = (ms) => { window.__shifts.push(ms); flash(ms); }; return true;');
            await h.run(guest, 'window.__potions = 0; const p = game.player; const drink = p.takeBluePotion.bind(p); p.takeBluePotion = () => { window.__potions++; drink(); }; return true;');

            h.relays.guest.kill();
            await h.sleep(300);
            await h.run(guest, 'game.shiftClock(10000); return true;');
            await h.sleep(300);
            await h.run(host, 'game.player.takeBluePotion(); game.coop.shareBluePotion(); return true;');

            const hostHeld = await heldSaying(host, (c) => c.held, 'Waiting for Pyro', 5000);
            const guestHeld = await heldSaying(guest, (c) => c.held, 'Waiting for Dan', 5000);
            h.check('short cut: play stands still on both, each saying what it waits for',
                hostHeld?.notice === 'Waiting for Pyro' && guestHeld?.notice === 'Waiting for Dan', { host: hostHeld?.notice, guest: guestHeld?.notice });
            const t1 = (await h.state(host)).time;
            await h.sleep(500);
            const t2 = (await h.state(host)).time;
            h.check("short cut: the host's clock stands still meanwhile", t1 === t2, { t1, t2 });
            await h.shot(host, 'network-short-host-waiting');
            await h.sleep(800);
            h.relays.guest.revive();

            await together(host, guest, 'short cut');
            await h.within(3000, async () => (await h.run(host, 'return window.__shifts.length;')) > 0);
            await h.within(3000, async () => (await h.run(guest, 'return window.__potions;')) > 0);
            await h.sleep(1000);
            const shifts = await h.run(host, 'return window.__shifts;');
            const potions = await h.run(guest, 'return window.__potions;');
            h.record('short cut: the blue potions, as each game counts them', {
                host: await h.run(host, 'return { taken: game.coop.world?.potions, sharing: !!game.coop.world?._bluePotion };'),
                guest: await h.run(guest, 'return { had: game.coop.world?.hostPotions, drunk: window.__potions, blue: !!game.player.isBluePotionActive, same: game.player === window.__game.player };'),
            });
            h.check("short cut: the guest's CO2 tank, taken as its network went, reached the host's clock once", JSON.stringify(shifts) === '[10000]', { shifts });
            h.check("short cut: the host's blue potion, taken meanwhile, reached the guest's Firedog once", potions === 1, { potions });
            const reconnects = { host: (await coopOf(host)).reconnects, guest: (await coopOf(guest)).reconnects };
            h.check('short cut: the guest reconnected, the host had no need to', reconnects.guest === 1 && reconnects.host === 0, reconnects);
            await inStep(host, guest, 'short cut');
        }

        if (want('long')) {
            const { host, guest } = await playing('long');
            const cutAt = Date.now();
            h.relays.host.kill();
            const reconnecting = await heldSaying(host, (c) => c.hold === 'reconnecting', 'Reconnecting', 10000);
            h.check("long cut: the host's game takes its silent connection for dropped, and says it is reconnecting",
                reconnecting?.notice === 'Reconnecting', reconnecting && { hold: reconnecting.hold, notice: reconnecting.notice });
            const away = await heldSaying(guest, (c) => c.hold === 'away', 'Waiting for Dan to reconnect', 15000);
            h.check("long cut: the server tells the guest's game the host's connection dropped, and it waits for them",
                away?.notice === 'Waiting for Dan to reconnect', away && { hold: away.hold, notice: away.notice });
            const seat = await seatMs(guest);
            const first = { host: (await coopOf(host)).left, guest: (await coopOf(guest)).left };
            await h.sleep(1500);
            const later = { host: (await coopOf(host)).left, guest: (await coopOf(guest)).left };
            h.check(`long cut: under each notice, the time left of the ${seat / 1000} s the server keeps the seat, counting down`,
                counting({ left: first.host }, seat) && counting({ left: first.guest }, seat) && first.host > seat - 20000 && first.guest > seat - 20000
                && later.host < first.host - 1000 && later.guest < first.guest - 1000, { seat, first, later });
            await h.shot(guest, 'network-long-guest-waiting');
            await h.sleep(Math.max(0, 14000 - (Date.now() - cutAt)));
            const still = { host: await coopOf(host), guest: await coopOf(guest) };
            h.check('long cut: neither gives up on the other meanwhile', still.host.partner && still.guest.partner && still.host.inLobby && still.guest.inLobby,
                { host: [still.host.partner, still.host.inLobby], guest: [still.guest.partner, still.guest.inLobby] });
            h.relays.host.revive();

            await together(host, guest, 'long cut', 20000);
            const reconnects = { host: (await coopOf(host)).reconnects, guest: (await coopOf(guest)).reconnects };
            h.check('long cut: the host reconnected', reconnects.host === 1 && reconnects.guest === 0, reconnects);
            await inStep(host, guest, 'long cut');
        }

        if (want('mapscreen')) {
            const { host, guest } = await playing('map screen');
            await h.run(host, 'game.coop.backToMap(); return true;');
            const onMap = (s) => s && s.coop.onMap && s.menu === 'ForestMapMenu' && s.fm.active && !s.fm.saving;
            await h.waitFor(host, onMap, 'the host on the map screen', 15000, h.state);
            await h.waitFor(guest, onMap, 'the guest on the map screen', 15000, h.state);

            h.relays.guest.kill();
            const away = await heldSaying(host, (c) => c.hold === 'away', 'Waiting for Pyro to reconnect', 20000);
            h.check("map screen: the host's game is told the guest is away, and can pick no map",
                away?.cannotPick === 'WAITING FOR PYRO TO RECONNECT' && away?.notice === 'Waiting for Pyro to reconnect', away && { cannotPick: away.cannotPick, notice: away.notice });
            await h.press(host, 'Enter');
            const refused = await h.state(host);
            h.check("map screen: the host's Enter picks nothing, and the map screen says why",
                refused.coop.onMap && !refused.coop.playing && refused.coop.locked === 'WAITING FOR PYRO TO RECONNECT', { locked: refused.coop.locked, playing: refused.coop.playing });
            await h.shot(host, 'network-mapscreen-host-waiting');
            h.relays.guest.revive();

            const back = await until(host, (c) => c.hold === null && c.cannotPick === null, 20000);
            h.check('map screen: the guest back, the host can pick again', !!back, back && { hold: back.hold, cannotPick: back.cannotPick });
            await h.sleep(500);
            await h.press(host, 'Enter');
            const story = (s) => s && s.cutscene && s.coop.playing && s.map === 'Map1';
            const hostIn = await h.within(12000, async () => { const s = await h.state(host); return story(s) ? s : null; });
            const guestIn = await h.within(12000, async () => { const s = await h.state(guest); return story(s) ? s : null; });
            h.check('map screen: then both go into the map picked', !!hostIn && !!guestIn && hostIn.coop.run === guestIn.coop.run,
                { host: hostIn?.coop.run, guest: guestIn?.coop.run });
            const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
            h.check('map screen: no errors on either game', errors.length === 0, errors.slice(0, 5));
        }

        if (want('missed')) {
            const { host, guest } = await playing('missed');
            const before = (await h.state(host)).coop;
            h.relays.guest.kill();
            await h.sleep(400);
            await h.run(host, 'game.coop.backToMap(); return true;');
            await h.waitFor(host, (s) => s && s.coop.onMap && s.fm.active && !s.fm.saving, 'the host on the map screen', 15000, h.state);
            await h.press(host, 'Enter');
            const picked = await h.within(5000, async () => { const s = await h.state(host); return s.coop.playing ? s : null; });
            h.check("missed: the host's next map begins (the server has yet to notice the guest's network)", !!picked && picked.coop.maps === before.maps + 1,
                { before: before.maps, after: picked?.coop.maps, hold: (await coopOf(host)).hold });
            await h.sleep(800);
            h.relays.guest.revive();

            const followed = await h.within(20000, async () => {
                const s = await h.state(guest);
                return s.coop.playing && picked && s.coop.maps === picked.coop.maps ? s : null;
            });
            h.check("missed: back, the guest's game leaves its map for the host's next, its runs numbered as the host's",
                !!followed && followed.coop.run === picked?.coop.run, { guest: followed && [followed.coop.maps, followed.coop.run], host: picked && [picked.coop.maps, picked.coop.run] });
            await h.waitFor(host, (s) => s && s.cutscene && s.ready, "the host's story", 10000, h.state);
            await h.sleep(600);
            await h.press(host, 'Tab');
            await together(host, guest, 'missed', 20000);
            await inStep(host, guest, 'missed');
        }

        if (want('minimized')) {
            const { host, guest } = await playing('minimized');
            await h.run(guest, `const raf = window.requestAnimationFrame.bind(window);
                window.__frozenUntil = performance.now() + 8000;
                window.requestAnimationFrame = (cb) => raf(function later(t) { if (performance.now() < window.__frozenUntil) raf(later); else cb(t); });
                return true;`);
            const held = await heldSaying(host, (c) => c.hold === 'silent', 'Waiting for Pyro', 5000);
            h.check("minimized: the host's game, hearing nothing from the guest's, stands still and says it waits",
                held?.notice === 'Waiting for Pyro', held && { hold: held.hold, notice: held.notice });
            await h.sleep(7000);
            await together(host, guest, 'minimized', 10000);
            const reconnects = { host: (await coopOf(host)).reconnects, guest: (await coopOf(guest)).reconnects };
            h.check("minimized: no connection was taken for dropped (the quiet while it drew nothing does not count)", reconnects.host === 0 && reconnects.guest === 0, reconnects);
            await inStep(host, guest, 'minimized');
        }

        if (want('gone')) {
            const { host, guest } = await playing('gone');
            const seat = await seatMs(host);
            const WATCH = `window.__over = null; clearInterval(window.__overWatch);
                window.__overWatch = setInterval(() => {
                    const game = window.__game; const coop = game.coop;
                    if (!coop.runOver || window.__over) return;
                    window.__over = { at: Date.now(), notices: coop.notices.map((n) => n.text), held: !!coop.held,
                        players: game.players.length, closed: game.net?.closedReason ?? null, time: Math.round(game.time) };
                }, 20);
                return true;`;
            for (const win of [host, guest]) await h.run(win, WATCH);
            const cutAt = Date.now();
            h.relays.guest.kill();

            const hostWaits = await heldSaying(host, (c) => c.hold === 'away' && counting(c, seat), 'Waiting for Pyro to reconnect', 30000);
            const guestWaits = await heldSaying(guest, (c) => c.hold === 'reconnecting' && counting(c, seat), 'Reconnecting', 30000);
            h.check(`gone: each game waits, saying how long it will (the seat the server keeps, ${seat / 1000} s)`,
                hostWaits?.notice === 'Waiting for Pyro to reconnect' && counting(hostWaits, seat) && guestWaits?.notice === 'Reconnecting' && counting(guestWaits, seat),
                { host: hostWaits && [hostWaits.hold, hostWaits.notice, hostWaits.left], guest: guestWaits && [guestWaits.hold, guestWaits.notice, guestWaits.left] });
            await h.shot(host, 'network-gone-host-countdown');

            const overOf = (win) => h.run(win, 'return window.__over;');
            const hostOver = await h.within(seat + 40000, () => overOf(host));
            h.record('gone: the host run over, seconds after the cut', hostOver && Math.round((hostOver.at - cutAt) / 1000));
            h.check("gone: the server lets the guest's seat go: the run is over on the host's game too, which says why, the guest's Firedog gone",
                !!hostOver && hostOver.notices.includes('Lost the connection to Pyro.\nThe co-op run is over.') && hostOver.held && hostOver.players === 1,
                hostOver);
            h.check("gone: ...not before the seat's time was up", !!hostOver && hostOver.at - cutAt >= seat, hostOver && { afterMs: hostOver.at - cutAt, seat });
            const hostBack = await h.within(10000, async () => { const v = await h.view(host); return v.panel === 'Lobby' ? v : null; });
            const hs = await h.state(host);
            h.check('gone: then the host is back in its lobby, open for another player, told why',
                !!hostBack && hostBack.status === 'Lost the connection to Pyro.' && hs.coop.inLobby && hs.coop.phase === 'lobby' && !hs.coop.active && !hs.inGame,
                { panel: hostBack?.panel, status: hostBack?.status, inLobby: hs.coop.inLobby, phase: hs.coop.phase, active: hs.coop.active });
            await h.shot(host, 'network-gone-host-lobby');

            const guestOver = await h.within(30000, () => overOf(guest));
            h.check("gone: the guest's game gives up reconnecting: the run is over there too, and it says why",
                !!guestOver && guestOver.notices.includes('Lost the connection to Dan.\nThe co-op run is over.') && guestOver.closed === 'lost' && guestOver.players === 1,
                guestOver);
            const guestBack = await h.within(10000, async () => { const v = await h.view(guest); return v.panel === 'Join a Lobby' ? v : null; });
            h.check('gone: then the guest is on the list of lobbies, told why', !!guestBack && guestBack.status === 'Lost the connection to Dan.',
                { panel: guestBack?.panel ?? (await h.view(guest)).panel, status: guestBack?.status });
            await h.shot(guest, 'network-gone-guest-list');
            h.relays.guest.revive();
            const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
            h.check('gone: no errors on either game', errors.length === 0, errors.slice(0, 5));
        }
    },
};
