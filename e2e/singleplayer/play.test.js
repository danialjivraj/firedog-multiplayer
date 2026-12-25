// One side of the singleplayer A/B: one map, on one copy of game/ (AB_SIDE), played the same way
// every time; each frame's state goes to out/trace-*.jsonl for ab.js. Not part of `npm test`.
const fs = require('fs');
const path = require('path');

const SIDE = process.env.AB_SIDE;
const MAP = process.env.AB_MAP;
const FRAMES = Number(process.env.AB_FRAMES || 7200);
const OVER = process.env.AB_OVER === '1';
const OUT_DIR = path.join(__dirname, 'out');
const GAME = path.join(OUT_DIR, SIDE, 'game').replace(/\\/g, '/');
const TRACE = path.join(OUT_DIR, `trace-${SIDE}-${MAP}${OVER ? '-over' : ''}.jsonl`);

// its fades are timers: run at once, the same on both sides
jest.doMock(`${GAME}/animations/fading.js`, () => ({
    fadeIn: jest.fn((canvas, duration, cb) => { if (typeof cb === 'function') cb(); }),
    fadeOut: jest.fn((canvas, duration, cb) => { if (typeof cb === 'function') cb(); }),
    fadeInAndOut: jest.fn((canvas, fadeOut, black, fadeIn, cb, onBlack) => {
        if (typeof onBlack === 'function') onBlack();
        if (typeof cb === 'function') cb();
    }),
}));

function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const seedOf = (text) => [...text].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 1000);

function noopContext(canvas) {
    const answers = {
        canvas: () => canvas,
        measureText: () => () => ({ width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }),
        getImageData: () => (x, y, w = 1, h = 1) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
        createLinearGradient: () => () => ({ addColorStop() { } }),
        createRadialGradient: () => () => ({ addColorStop() { } }),
        createConicGradient: () => () => ({ addColorStop() { } }),
        createPattern: () => () => ({ setTransform() { } }),
        getTransform: () => () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, invertSelf() { return this; } }),
        getLineDash: () => () => [],
        isPointInPath: () => () => false,
    };
    answers.createImageData = answers.getImageData;
    return new Proxy({
        globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', font: '10px sans-serif', filter: 'none', lineWidth: 1,
        textAlign: 'start', textBaseline: 'alphabetic', globalCompositeOperation: 'source-over', shadowBlur: 0,
        shadowColor: 'transparent', imageSmoothingEnabled: true,
    }, {
        get(target, key) {
            if (key in target) return target[key];
            return answers[key] ? answers[key]() : () => undefined;
        },
        set(target, key, value) { target[key] = value; return true; },
    });
}

const SCRIPT = [
    [['moveForward'], 90], [['moveForward', 'jump'], 12], [['moveForward'], 40],
    [['moveForward', 'rollAttack'], 70], [['moveForward'], 10], [['fireballAttack'], 6], [[], 10], [['fireballAttack'], 6],
    [['moveForward', 'jump'], 15], [['moveForward', 'diveAttack'], 30], [['moveForward'], 30],
    [['invisibleDefense'], 4], [['moveForward'], 40], [['dashAttack'], 4], [['moveForward'], 35], [['dashAttack'], 4],
    [['moveForward'], 40], [['sit'], 40], [['moveBackward'], 30], [['moveForward', 'rollAttack', 'jump'], 30], [[], 20],
];
const LOOP = SCRIPT.reduce((n, [, frames]) => n + frames, 0);
function actionsAt(frame) {
    let f = frame % LOOP;
    for (const [keys, frames] of SCRIPT) {
        if (f < frames) return keys;
        f -= frames;
    }
    return [];
}
const PAUSE_EVERY = 1700;

const r = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
const nameOf = (o) => o?.constructor?.name ?? null;
function snapshot(game, frame) {
    const p = game.player;
    const list = (items) => (items ?? []).map((e) => [nameOf(e), r(e.x), r(e.y), e.lives ?? null, !!e.markedForDeletion]);
    const boss = game.boss?.current;
    return {
        m: MAP, f: frame, gs: game.gameState, t: r(game.time), c: game.coins, d: r(game.background?.totalDistanceTraveled),
        sp: r(game.speed), go: !!game.gameOver, ps: !!game.menu.pause.isPaused,
        p: [r(p.x), r(p.y), r(p.vy), p.currentState?.state ?? nameOf(p.currentState), p.lives, r(p.energy), p.frameX, p.frameY,
            !!p.isInvisible, !!p.isDashing, !!p.isFrozen, !!p.isSlowed, !!p.isPoisonedActive, !!p.isRedPotionActive, !!p.isBluePotionActive,
            r(p.fireballTimer), r(p.invisibleTimer), r(p.dashTimer), p.dashCharges],
        e: list(game.enemies), pu: list(game.powerUps), pd: list(game.powerDowns),
        pa: game.particles?.length ?? null, bp: game.behindPlayerParticles?.length ?? null, co: game.collisions?.length ?? null,
        fm: game.floatingMessages?.length ?? null,
        boss: boss ? [nameOf(boss), r(boss.x), r(boss.y), boss.lives, boss.maxLives, r(boss.state ?? null)] : null,
        bv: !!game.isBossVisible, cs: nameOf(game.currentCutscene), mn: nameOf(game.currentMenu), cab: !!game.cabin?.isFullyVisible,
        tp: !!game.talkToPenguin, pg: game.penguini ? [r(game.penguini.x), r(game.penguini.y)] : null,
    };
}

describe(`singleplayer A/B: ${MAP} on ${SIDE}${OVER ? ', with a game over' : ''}`, () => {
    let Game;
    let getDefaultKeyBindings;
    let canvas;
    let ctx;
    beforeAll(async () => {
        for (const method of ['error', 'warn', 'log']) jest.spyOn(console, method).mockImplementation(() => { });
        const html = fs.readFileSync(`${GAME}/index.html`, 'utf8');
        const body = html.slice(html.indexOf('<body'), html.lastIndexOf('</body>'));
        document.body.innerHTML = body.replace(/^<body[^>]*>/, '').replace(/<script[\s\S]*?<\/script>/g, '');
        if (!document.getElementById('canvas1')) document.body.insertAdjacentHTML('beforeend', '<canvas id="canvas1"></canvas>');
        canvas = document.getElementById('canvas1');
        canvas.width = 1920;
        canvas.height = 689;
        ctx = noopContext(canvas);
        jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () { return noopContext(this); });
        ({ Game } = await import(`${GAME}/game-main.js`));
        ({ getDefaultKeyBindings } = await import(`${GAME}/config/keyBindings.js`));
        fs.writeFileSync(TRACE, '');
    });

    it('plays the map', async () => {
        jest.useFakeTimers({ now: new Date('2026-06-15T12:00:00') });
        const { GameState, FADE_IN_DELAY_MS, FADE_IN_COMPLETE_MS } = await import(`${GAME}/config/constants.js`);
        const { tickShake } = await import(`${GAME}/animations/shake.js`);
        const key = (type, k) => document.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true }));

        Math.random = mulberry32(seedOf(MAP));
        localStorage.clear();
        const game = new Game(canvas, canvas.width, canvas.height);
        game.saveGameState = () => { };
        game.isTutorialActive = false;
        game.glacikalDefeated = true;
        game.elyvorgDefeated = true;
        const fm = game.menu.forestMap;
        const index = fm.getMapOptions().findIndex((o) => o.Map.name === MAP);
        if (index < 0) throw new Error(`no map ${MAP}`);
        fm.selectedCircleIndex = index;
        fm.handleMenuSelection();

        const bindings = getDefaultKeyBindings();
        let held = new Set();
        let drawErrors = 0;
        let updateError = null;
        let jumped = false;
        let fightFrames = 0;
        let overAt = null;
        let played = 0;
        const states = new Set();
        let frame = 0;
        for (; frame < FRAMES; frame++) {
            const gs = game.gameState;
            states.add(gs);
            const inPlay = gs === GameState.GAMEPLAY && !game.cutsceneActive;
            if (inPlay && !game.gameOver) played++;

            let want;
            if (gs === GameState.CUTSCENE || game.cutsceneActive) {
                const k = frame % 40;
                want = new Set(k < 3 ? ['Enter'] : (frame % 400 > 360 && k >= 20 && k < 23 ? ['Tab'] : []));
            } else if (game.gameOver) {
                want = new Set(overAt !== null && frame - overAt >= 120 && frame - overAt < 123 ? ['Enter'] : []);
            } else if (inPlay && (played % PAUSE_EVERY === 1000 || played % PAUSE_EVERY === 1060)) {
                want = new Set(['Escape']);
            } else if (game.menu.pause.isPaused) {
                want = new Set();
            } else {
                want = new Set(actionsAt(frame).map((a) => bindings[a]));
            }
            for (const k of held) if (!want.has(k)) key('keyup', k);
            for (const k of want) if (!held.has(k)) key('keydown', k);
            held = want;

            if (!jumped && frame >= Math.floor(FRAMES / 4) && game.background && inPlay && !game.menu.pause.isPaused) {
                jumped = true;
                const gate = game.bossManager?.getGateForCurrentMap?.();
                game.coins = Math.max(game.winningCoins ?? 0, gate?.minCoins ?? 0) + 20;
                game.background.totalDistanceTraveled = gate ? gate.minDistance : game.maxDistance;
            }
            const ending = OVER && overAt === null && frame >= Math.floor(FRAMES / 3) && inPlay && !game.menu.pause.isPaused;
            if (ending) game.player.lives = 0;
            else if (!game.gameOver && game.player.lives < 3 && game.player.lives > 0) game.player.lives = 5;
            if (game.gameOver && overAt === null) overAt = frame;
            const boss = game.boss?.current;
            if (boss && game.bossInFight && !game.cutsceneActive) {
                fightFrames++;
                for (const [at, share] of [[700, 0.6], [1400, 0.35], [2100, 0.15], [2800, 0.02]]) {
                    if (fightFrames === at && boss.lives > 0) boss.lives = Math.max(1, Math.ceil(boss.maxLives * share));
                }
            }

            jest.advanceTimersByTime(16);
            const deltaTime = 16;
            game.deltaTime = deltaTime;
            try {
                if (game.shakeActive) tickShake(deltaTime);
                game.updateGlobalOverlays?.(deltaTime);
                game.coop?.update?.(deltaTime);
                switch (game.gameState) {
                    case GameState.CUTSCENE:
                        if (game.fadingIn) {
                            if (!game.fadingInInitiated) {
                                game.fadingInInitiated = true;
                                game.waitForFadeInOpacity = true;
                                canvas.style.opacity = 0;
                                setTimeout(() => { game.fadingIn = false; game.fadingInInitiated = false; }, FADE_IN_DELAY_MS);
                                setTimeout(() => { game.waitForFadeInOpacity = false; }, FADE_IN_COMPLETE_MS);
                            }
                        } else {
                            game.currentCutscene?.draw?.(ctx);
                            if (game.menu.pause.isPaused && game.currentMenu) {
                                game.currentMenu.menuActive = true;
                                game.currentMenu.draw(ctx);
                                game.currentMenu.update(deltaTime);
                            }
                        }
                        break;
                    case GameState.MENU:
                        game.isPlayerInGame = false;
                        if (game.currentMenu) {
                            game.currentMenu.menuActive = true;
                            game.currentMenu.draw(ctx);
                            game.currentMenu.update(deltaTime);
                        }
                        break;
                    case GameState.GAMEPLAY:
                        game.update(deltaTime);
                        try {
                            game.draw(ctx);
                            game.UI.draw(ctx);
                        } catch (error) {
                            drawErrors++;
                        }
                        if (game.currentMenu) {
                            game.currentMenu.menuActive = true;
                            game.currentMenu.draw(ctx);
                            game.currentMenu.update(deltaTime);
                        }
                        break;
                    default:
                        break;
                }
            } catch (error) {
                updateError = String(error?.stack ?? error).split('\n').slice(0, 4).join(' | ');
            }
            fs.appendFileSync(TRACE, `${JSON.stringify(snapshot(game, frame))}\n`);
            if (updateError || game.gameState === GameState.MENU) break;
        }
        for (const k of held) key('keyup', k);
        fs.writeFileSync(TRACE.replace('.jsonl', '.summary.json'), JSON.stringify({ map: MAP, side: SIDE, over: OVER, frames: frame, drawErrors, updateError, coins: game.coins, states: [...states] }));
        jest.useRealTimers();
    });
});
