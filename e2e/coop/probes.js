// What the scenarios read off a game window: VIEW the menu on show, STATE the game (window.__game).
'use strict';

const VIEW = `(() => {
    const panel = [...document.querySelectorAll('#menu-layer .menu-panel')].find((p) => !p.hidden);
    if (!panel) return { panel: null };
    const text = (el) => (el ? el.textContent.replace(/\\s+/g, ' ').trim() : null);
    const rules = panel.querySelector('.mp-rules');
    const code = panel.querySelector('.mp-code');
    const entry = panel.querySelector('.mp-code-entry');
    const box = entry && !entry.hidden ? entry : null;
    const status = (box ?? panel).querySelector('.mp-status');
    const card = panel.querySelector('.menu-card')?.getBoundingClientRect();
    return {
        panel: text(panel.querySelector('.menu-title__text')),
        status: status && !status.hidden ? text(status) : null,
        tone: status ? status.className.replace(/.*mp-status--/, '') : null,
        disabled: [...panel.querySelectorAll('.is-disabled')].map(text),
        lobbies: [...panel.querySelectorAll('.mp-lobby')].map(text),
        incompatible: [...panel.querySelectorAll('.mp-lobby.is-incompatible')].map(text),
        slots: [...panel.querySelectorAll('.mp-player')].map(text),
        rules: rules && !rules.hidden ? text(rules) : null,
        card: card ? [Math.round(card.width), Math.round(card.height)] : null,
        difficulty: (() => {
            const rows = [...panel.querySelectorAll('.difficulty-row')];
            return rows.length ? {
                chosen: rows.map((row) => [text(row.querySelector('.difficulty-row__label')), text(row.querySelector('.segment.is-selected'))]),
                locked: rows.every((row) => row.classList.contains('is-locked')),
            } : null;
        })(),
        code: code && !code.hidden ? {
            locked: code.classList.contains('is-locked'),
            chosen: text(code.querySelector('.segment.is-selected')),
            code: text(code.querySelector('.mp-code__code')),
        } : null,
        remove: (() => { const k = panel.querySelector('.mp-player__kick'); return k ? { focused: k.classList.contains('is-focused') } : null; })(),
        entry: box ? {
            caption: text(entry.querySelector('.mp-field__label')),
            value: entry.querySelector('input')?.value ?? null,
            editing: document.activeElement === entry.querySelector('input'),
        } : null,
        note: (() => { const n = panel.querySelector('.menu-note, .difficulty-note'); return n && !n.hidden ? text(n) : null; })(),
        options: [...panel.querySelectorAll('.menu-option .menu-option__label')].map(text),
        focused: text(panel.querySelector('.menu-option.is-focused .menu-option__label, .mp-rule.is-focused .mp-rule__label, .mp-player__kick.is-focused, .difficulty-row.is-focused .difficulty-row__label')),
    };
})()`;

const STATE = `(() => {
    const game = window.__game;
    if (!game) return null;
    const r2 = (n) => Math.round(n * 100) / 100;
    const coop = game.coop;
    const world = coop.world;
    const idOf = (o) => (world ? world.worldIdOf(o) : undefined);
    const lobby = game.net?.lobby;
    const partnerHud = game.UI?._partnerHud ? [...game.UI._partnerHud.huds.values()][0] ?? null : null;
    const boss = game.boss;
    return {
        inGame: !!game.isPlayerInGame, menu: game.currentMenu?.constructor?.name ?? null, map: game.currentMap,
        gameState: game.gameState, cutscene: !!game.cutsceneActive, end: !!game.isEndCutscene,
        ready: !game.fadingIn && !!game.enterDuringBackgroundTransition && !game.waitForFadeInOpacity,
        paused: !!game.menu.pause.isPaused, over: !!game.gameOver, time: Math.round(game.time), coins: game.coins,
        credit: game.creditCoins, coinToasts: (game.coinConvertToasts || []).length,
        players: (game.players || []).map((p) => ({
            name: p.displayName, remote: !!p.isRemote, isMe: p === game.player, x: r2(p.x), y: r2(p.y),
            w: p.width, h: p.height, lives: p.lives, spawn: p.spawn ?? p.netSpawn ?? null,
        })),
        me: { x: r2(game.player.x), y: r2(game.player.y), lives: game.player.lives, state: game.player.currentState?.constructor?.name ?? null },
        enemies: game.enemies.map((e) => [idOf(e) ?? null, e.constructor.name, r2(e.x), r2(e.y), e.lives, !!e.markedForDeletion]),
        powerUps: game.powerUps.map((e) => [idOf(e) ?? null, e.constructor.name, r2(e.x), r2(e.y)]),
        powerDowns: game.powerDowns.map((e) => [idOf(e) ?? null, e.constructor.name, r2(e.x), r2(e.y)]),
        fireballs: (game.behindPlayerParticles || []).filter((f) => f && f._isFireball && !f.markedForDeletion)
            .map((f) => ({ x: r2(f.x), y: r2(f.y), shot: f.shot ?? null, mine: f.owner === game.player })),
        coop: {
            active: !!coop.active, playing: !!coop.playing, isHost: !!coop.isHost, onMap: !!coop.onMapScreen,
            world: world?.constructor?.name ?? null, run: coop.flow ? coop.flow.run : null,
            waiting: coop.waitingFor, notices: coop.notices.map((n) => n.text), partner: !!coop.partner,
            phase: lobby?.phase ?? null, inLobby: !!game.net?.inLobby, closed: game.net?.closedReason ?? null,
            held: !!coop.held, hold: coop.holdReason ?? null, maps: coop.maps, mapId: coop.mapId ?? null,
            reconnecting: !!game.net?.reconnecting, reconnects: game.net?.reconnects ?? 0,
            notice: coop._waiting && !coop._waiting.markedForDeletion && coop._waiting.leaving === null ? coop._waiting.text : null,
            left: coop._waiting && !coop._waiting.markedForDeletion && coop._waiting.leaving === null ? coop._waiting.left ?? null : null,
            runOver: !!coop.runOver,
            cannotPick: coop.cannotPick ?? null, locked: game.menu.forestMap.lockedNoticeTimer > 0 ? game.menu.forestMap.lockedNoticeText : null,
        },
        fm: (() => { const fm = game.menu.forestMap; return { sel: fm.selectedCircleIndex, active: !!fm.menuActive, saving: !!fm.showSavingSprite }; })(),
        difficulty: {
            session: game.menu.difficulty.isSessionRules, rules: game.menu.difficulty.rules, own: game.menu.difficulty.getState(),
            lives: game.menu.difficulty.getConfiguredLives(), up: game.powerUpSpawnMultiplier, down: game.powerDownSpawnMultiplier,
        },
        saved: (() => { try { return JSON.parse(localStorage.getItem('gameState'))?.difficultyState ?? null; } catch { return 'unreadable'; } })(),
        savedCredit: (() => { try { return JSON.parse(localStorage.getItem('gameState'))?.creditCoins ?? null; } catch { return 'unreadable'; } })(),
        hud: {
            timerFlash: game.UI?.timerFlash ? game.UI.timerFlash.color : null,
            partner: partnerHud ? { blink: partnerHud.lifeBlinkIndex, gains: partnerHud.lifeGainEndTimes?.size ?? 0, prev: partnerHud.prevLives } : null,
        },
        boss: {
            id: boss?.id ?? null, inFight: !!game.bossInFight, cls: boss?.current?.constructor?.name ?? null,
            lives: boss?.current?.lives ?? null, inList: boss?.current ? game.enemies.includes(boss.current) : false,
        },
    };
})()`;

module.exports = { VIEW, STATE };
