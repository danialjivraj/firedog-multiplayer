// The lobby's rules: the host changes them in Settings, the guest sees them locked, both play by them.
'use strict';

const HOST_OWN = { livesIndex: 1, powerUpIndex: 3, powerDownIndex: 1 };
const GUEST_OWN = { livesIndex: 4, powerUpIndex: 0, powerDownIndex: 0 };
const own = (rules) => `game.menu.difficulty.setState(${JSON.stringify(rules)}, false); game.saveGameState();`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const HOST_NOTE = 'For both players in this co-op game. Your own settings stay as they are.';
const GUEST_NOTE = 'Chosen by the host for this co-op game. Your own settings stay as they are.';
const START = '3 lives · Power ups: High · Power downs: Low';
const CHANGED = '3 lives · Power ups: High · Power downs: Normal';
const CODE_ROW_OFF_CENTRE = `
    const panel = [...document.querySelectorAll('#menu-layer .menu-panel')].find((p) => !p.hidden);
    const card = panel.querySelector('.menu-card').getBoundingClientRect();
    const row = panel.querySelector('.mp-code__row');
    const label = row.querySelector('.mp-rule__label').getBoundingClientRect();
    const options = row.querySelector('.segmented').getBoundingClientRect();
    return Math.round((label.left + options.right) / 2 - (card.left + card.right) / 2);`;
const LAYOUT = `
    const panel = [...document.querySelectorAll('#menu-layer .menu-panel')].find((p) => !p.hidden);
    const box = (selector) => {
        const r = panel.querySelector(selector).getBoundingClientRect();
        return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
    };
    return { card: box('.menu-card'), title: box('.menu-title'), rules: box('.mp-rules'), seats: box('.mp-players'), code: box('.mp-code') };`;
const STACK = 'return game.nav.stack.map((entry) => Object.keys(game.menu).find((name) => game.menu[name] === entry.menu));';

module.exports = {
    name: 'lobby',
    title: "the lobby's rules (the host's difficulty): summed up in the lobby, changed in its Settings (Difficulty Settings), from the lobby into the map and out",
    async run(h) {
        let listed = null;
        const { host, guest } = await h.lobby({
            tag: 'lobby rules',
            setup: async (hostWin, guestWin) => {
                await h.run(hostWin, own(HOST_OWN));
                await h.run(guestWin, own(GUEST_OWN));
            },
            onList: async (_guest, list) => { listed = list; },
        });

        h.record('the lobby list, as the guest saw it', listed.lobbies);
        h.check("the list shows the host's difficulty (its own, to start with), and no map",
            listed.lobbies.length === 1 && listed.lobbies[0].includes(START) && !/Forest|Map/.test(listed.lobbies[0]),
            listed.lobbies);

        const hostView = await h.view(host);
        const guestView = await h.view(guest);
        h.record('the lobbies', { host: hostView, guest: guestView });
        h.check("the host's lobby: the rules on one line (nothing more), Settings, and the focus on Start Game",
            hostView.rules === START && same(hostView.options, ['Start Game', 'Settings', 'Leave Lobby']) && hostView.focused === 'Start Game',
            { rules: hostView.rules, options: hostView.options, focused: hostView.focused });
        h.check("the guest's lobby: the same rules, and Settings too",
            guestView.rules === START && same(guestView.options, ['Ready', 'Settings', 'Leave Lobby']),
            { rules: guestView.rules, options: guestView.options });
        const layout = await h.run(host, LAYOUT);
        h.record("the host's lobby, laid out", layout);
        const [, seatsTop, seatsWidth, seatsHeight] = layout.seats;
        h.check('the rules line is under the title, above the seats; the join code is a row right under the seats, as wide as them',
            layout.rules[1] > layout.title[1] && layout.rules[1] + layout.rules[3] <= seatsTop &&
            layout.code[0] === layout.seats[0] && layout.code[2] === seatsWidth &&
            layout.code[1] >= seatsTop + seatsHeight && layout.code[1] - (seatsTop + seatsHeight) <= 12,
            layout);
        const offCentre = await h.run(host, CODE_ROW_OFF_CENTRE);
        h.check("the host's Join Code row (its name and Off / On together) is centred in the lobby, as the rest is",
            Number.isFinite(offCentre) && Math.abs(offCentre) <= 2, { px: offCentre });
        await h.shot(host, 'lobby-host');
        await h.shot(guest, 'lobby-guest');

        await h.press(guest, 'Enter');
        await h.waitFor(host, (v) => !v.disabled.includes('Start Game'), 'Start Game enabled');
        await h.press(host, 'Down');
        const onSettings = await h.view(host);
        h.check('Down from Start Game is Settings', onSettings.focused === 'Settings', onSettings.focused);
        await h.press(host, 'Enter');
        const hostMenu = await h.waitFor(host, (v) => v.panel === 'Difficulty Settings', "the host's Difficulty Settings", 4000);
        h.record("the host's Difficulty Settings, from the lobby", hostMenu);
        h.check("Settings opens Difficulty Settings: the lobby's rules, the host's to change, for both",
            same(hostMenu.difficulty?.chosen, [['Lives', '3'], ['Power Up Rate', 'High'], ['Power Down Rate', 'Low']]) &&
            !hostMenu.difficulty.locked && hostMenu.note === HOST_NOTE && !hostMenu.disabled.includes('Reset to Defaults'),
            { panel: hostMenu.panel, difficulty: hostMenu.difficulty, note: hostMenu.note, disabled: hostMenu.disabled });
        await h.shot(host, 'lobby-difficulty-host');

        await h.press(host, 'Down', 2);
        const onRule = await h.view(host);
        h.check('two rows down, Power Down Rate', onRule.focused === 'Power Down Rate', onRule.focused);
        await h.press(host, 'Right');
        const changed = await h.waitFor(guest, (v) => v.rules === CHANGED, "the change on the guest's lobby", 5000);
        h.record("the guest's lobby after the change", changed);
        h.check('the guest sees the change at once, is told of it, and is no longer ready',
            /The host changed the difficulty/.test(changed.status || '') && !/Ready$/.test(changed.slots[1] || ''), { status: changed.status, slots: changed.slots });
        const hostShown = await h.waitFor(host, (v) => v.difficulty?.chosen?.[2]?.[1] === 'Normal', "the change on the host's menu", 3000);
        h.check("the host's menu shows it, once the server has it", hostShown.difficulty.chosen[2][1] === 'Normal', hostShown.difficulty);
        const hostOwnAfter = (await h.state(host)).difficulty;
        h.check("the host's own difficulty is as it was", same(hostOwnAfter.own, HOST_OWN) && !hostOwnAfter.session, hostOwnAfter);

        await h.choose(host, 'Go Back');
        const backHost = await h.waitFor(host, (v) => v.panel === 'Lobby', 'the host back in the lobby', 3000);
        h.check('Go Back is the lobby: the new rules, the focus on Settings, Start Game waiting for the guest to be ready again',
            backHost.rules === CHANGED && backHost.focused === 'Settings' && backHost.disabled.includes('Start Game'),
            { rules: backHost.rules, focused: backHost.focused, disabled: backHost.disabled });

        await h.choose(guest, 'Settings');
        const guestMenu = await h.waitFor(guest, (v) => v.panel === 'Difficulty Settings', "the guest's Difficulty Settings", 4000);
        h.record("the guest's Difficulty Settings, from the lobby", guestMenu);
        h.check("the guest's Settings: Difficulty Settings, the lobby's rules, chosen by the host, locked, Reset to Defaults greyed out",
            same(guestMenu.difficulty?.chosen, [['Lives', '3'], ['Power Up Rate', 'High'], ['Power Down Rate', 'Normal']]) &&
            guestMenu.difficulty.locked && guestMenu.note === GUEST_NOTE && guestMenu.disabled.includes('Reset to Defaults'),
            { difficulty: guestMenu.difficulty, note: guestMenu.note, disabled: guestMenu.disabled });
        await h.shot(guest, 'lobby-difficulty-guest');
        await h.press(guest, 'Right');
        await h.press(guest, 'Left');
        await h.press(guest, 'Down', 3);
        await h.press(guest, 'Enter');
        await h.sleep(300);
        const rulesNow = (await h.view(host)).rules;
        const guestOwnAfter = (await h.state(guest)).difficulty;
        h.check("the guest's keys there change nothing, theirs or the lobby's", rulesNow === CHANGED && same(guestOwnAfter.own, GUEST_OWN),
            { lobby: rulesNow, own: guestOwnAfter.own });

        await h.choose(guest, 'Go Back');
        await h.waitFor(guest, (v) => v.panel === 'Lobby', 'the guest back in the lobby', 3000);
        await h.choose(guest, 'Ready', { key: 'Up' });
        await h.waitFor(host, (v) => !v.disabled.includes('Start Game'), 'Start Game enabled again');
        await h.choose(guest, 'Settings');
        const inSettings = await h.waitFor(guest, (v) => v.panel === 'Difficulty Settings', "the guest's Settings again", 3000);
        h.record('the guest, when the host starts', inSettings.panel);
        await h.choose(host, 'Start Game', { key: 'Up' });
        const onMap = (s) => s && s.coop.onMap && s.menu === 'ForestMapMenu';
        await h.waitFor(guest, onMap, 'the guest on the map screen, from the lobby\'s Settings', 15000, h.state);
        await h.sleep(300);
        const guestOnMap = await h.view(guest);
        const under = await h.run(guest, STACK);
        h.check("the game starting takes the guest from the lobby's Settings to the map screen; no menu of them is left showing, or under it",
            !/Difficulty|Settings|Lobby/.test(guestOnMap.panel || '') && under.at(-1) === 'lobby' && !under.includes('difficulty'),
            { panel: guestOnMap.panel, under });
        await h.shot(guest, 'lobby-start-from-settings');
        await h.pickMap(host, guest, { node: 0, map: 'Map1' });

        const PLAYED = { livesIndex: 1, powerUpIndex: 3, powerDownIndex: 2 };
        for (const [name, win, mine] of [['host', host, HOST_OWN], ['guest', guest, GUEST_OWN]]) {
            const s = await h.state(win);
            h.record(`${name} in the map`, { difficulty: s.difficulty, saved: s.saved, lives: s.me.lives });
            h.check(`${name}: plays by the lobby's rules (3 lives, power ups High, power downs Normal)`,
                s.difficulty.session && same(s.difficulty.rules, PLAYED) && s.me.lives === 3 && s.difficulty.up === 1.5 && s.difficulty.down === 1,
                { rules: s.difficulty.rules, lives: s.me.lives, up: s.difficulty.up, down: s.difficulty.down });
            h.check(`${name}: its own difficulty is as it was, and that is what is saved`,
                same(s.difficulty.own, mine) && same(s.saved, mine), { own: s.difficulty.own, saved: s.saved });
        }

        await h.press(guest, 'Escape');
        await h.waitFor(guest, (v) => v.panel === 'Paused', 'the guest paused', 4000);
        await h.choose(guest, 'Settings');
        const paused = await h.waitFor(guest, (v) => v.panel === 'Settings', "the guest's Settings", 4000);
        h.check("the pause menu's Settings has no Difficulty", !paused.options.includes('Difficulty'), paused.options);
        await h.run(guest, 'game.openMenu(game.menu.difficulty, { inGame: true });');
        const menu = await h.waitFor(guest, (v) => /Difficulty/.test(v.panel || ''), "the guest's Difficulty menu", 4000);
        h.record("the guest's Difficulty menu", menu);
        h.check("the guest's Difficulty menu says the host set it, and Reset to Defaults is greyed out",
            /Set by the host/.test(menu.note || '') && menu.disabled.includes('Reset to Defaults'), { note: menu.note, disabled: menu.disabled });
        await h.shot(guest, 'difficulty-locked');
        await h.press(guest, 'Right');
        await h.sleep(200);
        const after = await h.state(guest);
        h.check("the guest's Right there changes nothing, and saves nothing", same(after.difficulty.rules, PLAYED) && same(after.saved, GUEST_OWN),
            { rules: after.difficulty.rules, saved: after.saved });

        await h.run(guest, 'game.coop.end();');
        const ended = await h.state(guest);
        h.check("once the session is over, the guest's own difficulty counts again (10 lives)",
            !ended.difficulty.session && ended.difficulty.lives === 10 && same(ended.saved, GUEST_OWN), ended.difficulty);
        const errors = [...h.errorsOf(host), ...h.errorsOf(guest)];
        h.check('no errors on either game', errors.length === 0, errors.slice(0, 5));
    },
};
