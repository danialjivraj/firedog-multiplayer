// The co-op end-to-end harness: the real game in two offscreen Electron windows against the real
// server, through relays that can cut a player's network. Each window has in-memory storage, so no
// real save is touched. See docs/multiplayer-testing.md.
'use strict';

const { BrowserWindow } = require('electron');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { pathToFileURL } = require('url');
const { spawn } = require('child_process');
const { VIEW, STATE } = require('./probes');

const REPO = path.resolve(__dirname, '..', '..');
const GAME_DIR = path.join(REPO, 'game');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const SNIPPETS = {
    UNLOCK_ALL: 'for (let i = 2; i <= 7; i++) game["map" + i + "Unlocked"] = true; for (let i = 1; i <= 3; i++) game["bonusMap" + i + "Unlocked"] = true;',
    NO_SPAWNS: 'game.addEnemy = () => {}; game.addPowerDown = () => {}; game.addPowerUp = () => {}; for (const list of [game.enemies, game.powerUps, game.powerDowns]) for (const e of list) e.markedForDeletion = true;',
    KEEP_ALIVE: 'clearInterval(window.__keepAlive); window.__keepAlive = setInterval(() => { const p = window.__game.player; if (p.lives < 5) p.lives = 5; }, 50);',
};

function writePlayPage(out) {
    const page = fs.readFileSync(path.join(GAME_DIR, 'index.html'), 'utf8');
    const base = `<base href="${pathToFileURL(GAME_DIR).href}/">`;
    const hook = `<script type="module" src="${pathToFileURL(path.join(__dirname, 'hook.js')).href}"></script>`;
    const main = '<script type="module" src="main.js"></script>';
    if (!page.includes('<head>') || page.split(main).length !== 2) throw new Error('game/index.html is not as the harness expects');
    const file = path.join(out, 'play.html');
    fs.writeFileSync(file, page.replace('<head>', `<head>${base}`).replace(main, hook + main));
    return file;
}

async function startServer(port, log) {
    const env = { ...process.env, PORT: String(port) };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn('node', ['src/index.mjs'], { cwd: path.join(REPO, 'server'), env });
    child.stdout.on('data', (d) => log('[server] ' + String(d).trim()));
    child.stderr.on('data', (d) => log('[server err] ' + String(d).trim()));
    const end = Date.now() + 15000;
    for (;;) {
        const open = await new Promise((resolve) => {
            const socket = net.connect(port, '127.0.0.1', () => { socket.destroy(); resolve(true); });
            socket.on('error', () => resolve(false));
        });
        if (open) break;
        if (Date.now() > end) throw new Error(`the server did not open port ${port}`);
        await sleep(200);
    }
    return { stop: () => child.kill() };
}

// Like a proxy that ends the connection before a close from the server reaches the browser, which
// then reports 1006 (a dropped connection) whatever code the server closed with. Render's does.
function closeCutter(client) {
    let head = Buffer.alloc(0);
    let mode = 'head';
    let rest = Buffer.alloc(0);
    return (d) => {
        if (mode === 'plain') return client.write(d);
        if (mode === 'cut') return;
        if (mode === 'head') {
            head = Buffer.concat([head, d]);
            const end = head.indexOf('\r\n\r\n');
            if (end < 0) return;
            mode = head.subarray(0, 12).toString('latin1') === 'HTTP/1.1 101' ? 'ws' : 'plain';
            client.write(head.subarray(0, end + 4));
            d = head.subarray(end + 4);
            head = null;
            if (mode === 'plain') return d.length && client.write(d);
        }
        rest = Buffer.concat([rest, d]);
        while (rest.length >= 2) {
            let length = rest[1] & 0x7f;
            let at = 2;
            if (length === 126) {
                if (rest.length < 4) return;
                length = rest.readUInt16BE(2);
                at = 4;
            } else if (length === 127) {
                if (rest.length < 10) return;
                length = Number(rest.readBigUInt64BE(2));
                at = 10;
            }
            if (rest[1] & 0x80) at += 4;
            if (rest.length < at + length) return;
            const frame = rest.subarray(0, at + length);
            rest = rest.subarray(at + length);
            if ((frame[0] & 0x0f) === 0x8) {
                mode = 'cut';
                client.end();
                return;
            }
            client.write(frame);
        }
    };
}

function relay(listenPort, serverPort, name, log) {
    const pairs = new Set();
    let dead = false;
    let losesCloses = false;
    const server = net.createServer((client) => {
        const upstream = net.connect(serverPort, '127.0.0.1');
        const pair = { client, upstream };
        pairs.add(pair);
        const toClient = losesCloses ? closeCutter(client) : (d) => client.write(d);
        client.on('data', (d) => { if (!dead) upstream.write(d); });
        upstream.on('data', (d) => { if (!dead) toClient(d); });
        const end = () => {
            if (dead) return;
            client.destroy();
            upstream.destroy();
            pairs.delete(pair);
        };
        client.on('close', end);
        upstream.on('close', end);
        client.on('error', () => {});
        upstream.on('error', () => {});
    });
    server.listen(listenPort, '127.0.0.1');
    const closeAll = () => {
        for (const { client, upstream } of pairs) { client.destroy(); upstream.destroy(); }
        pairs.clear();
    };
    return {
        port: listenPort,
        kill() { dead = true; log(`  (${name}'s network is dead)`); },
        revive() { dead = false; closeAll(); log(`  (${name}'s network is back)`); },
        // for connections made from now on
        loseCloses(on) { losesCloses = on; log(`  (${name}'s connections ${on ? 'lose' : 'keep'} the server's close codes)`); },
        close() { server.close(); closeAll(); },
    };
}

function createHarness({ out, port, verbose = false }) {
    const shots = path.join(out, 'shots');
    const logFile = path.join(out, 'log.txt');
    fs.mkdirSync(shots, { recursive: true });
    fs.writeFileSync(logFile, '');
    const log = (line) => {
        fs.appendFileSync(logFile, line + '\n');
        if (verbose || /^(PASS|FAIL|====)/.test(line.trim())) console.log(line);
    };
    const playPage = writePlayPage(out);
    const failures = [];
    const consoleErrors = new Map();
    let windows = [];
    let shotCount = 0;
    let stepCount = 0;
    let sessionCount = 0;
    let server = null;
    const relays = {
        host: relay(port + 10, port, 'the host', log),
        guest: relay(port + 11, port, 'the guest', log),
    };

    const h = {
        REPO, GAME_URL: pathToFileURL(GAME_DIR).href + '/', ...SNIPPETS, sleep, log, relays,

        async start() { server = await startServer(port, log); },
        async stop() {
            await h.endSession();
            for (const r of Object.values(relays)) r.close();
            server?.stop();
        },

        record(name, value) {
            log(`${String(++stepCount).padStart(3, '0')} ${name}: ${JSON.stringify(value)}`);
        },
        check(name, ok, detail) {
            log(`   ${ok ? 'PASS' : 'FAIL'} ${name}${detail === undefined ? '' : ' ' + JSON.stringify(detail)}`);
            if (!ok) failures.push(name);
            return !!ok;
        },
        get failures() { return failures; },
        errorsOf(win) { return consoleErrors.get(win) ?? []; },

        window(name) {
            const win = new BrowserWindow({
                show: false, width: 1920, height: 1080,
                webPreferences: {
                    preload: path.join(REPO, 'preload.js'), contextIsolation: true, offscreen: true,
                    backgroundThrottling: false, partition: `e2e-${process.pid}-${sessionCount}-${name}`,
                },
            });
            win.webContents.setAudioMuted(true);
            consoleErrors.set(win, []);
            win.webContents.on('console-message', (_e, level, message) => {
                if (level >= 2 && !/Security Warning|Colyseus reconnection/.test(message)) log(`[${name} console ${level}] ${message}`);
                if (level >= 3) consoleErrors.get(win).push(message.slice(0, 300));
            });
            win.webContents.on('render-process-gone', (_e, details) => log(`${name} RENDERER GONE ${JSON.stringify(details)}`));
            windows.push(win);
            return win;
        },
        async load(win) {
            try {
                await win.loadFile(playPage);
            } catch (error) {
                log(`  (loading again: ${error.message.slice(0, 80)})`);
                await sleep(1000);
                await win.loadFile(playPage);
            }
            await h.waitFor(win, (v) => v.panel === 'Main Menu', 'the main menu', 60000);
            await h.waitFor(win, (s) => !!s, 'window.__game', 10000, h.state);
            await sleep(800);
        },
        async shot(win, label) {
            const image = await win.webContents.capturePage();
            const file = path.join(shots, `${String(++shotCount).padStart(3, '0')}-${label}.png`);
            fs.writeFileSync(file, image.toPNG());
            log(`  shot ${path.basename(file)}`);
        },

        view: (win) => win.webContents.executeJavaScript(VIEW),
        state: (win) => win.webContents.executeJavaScript(STATE),
        run: (win, body) => win.webContents.executeJavaScript(`(async () => { const game = window.__game; ${body} })()`),
        async press(win, keyCode, times = 1, modifiers = []) {
            for (let i = 0; i < times; i++) {
                win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
                await sleep(40);
                win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
                await sleep(160);
            }
        },
        async hold(win, keyCode, ms) {
            win.webContents.sendInputEvent({ type: 'keyDown', keyCode });
            await sleep(ms);
            win.webContents.sendInputEvent({ type: 'keyUp', keyCode });
        },
        async click(win, x = null, y = null) {
            const [width, height] = win.getContentSize();
            const at = { x: x ?? Math.round(width / 2), y: y ?? Math.round(height / 2), button: 'left', clickCount: 1 };
            win.webContents.sendInputEvent({ type: 'mouseDown', ...at });
            await sleep(40);
            win.webContents.sendInputEvent({ type: 'mouseUp', ...at });
            await sleep(160);
        },
        async type(win, text) {
            for (const ch of text) {
                win.webContents.sendInputEvent({ type: 'keyDown', keyCode: ch });
                win.webContents.sendInputEvent({ type: 'char', keyCode: ch });
                win.webContents.sendInputEvent({ type: 'keyUp', keyCode: ch });
                await sleep(40);
            }
            await sleep(150);
        },
        async waitFor(win, test, what, ms = 10000, read = h.view) {
            const end = Date.now() + ms;
            let last;
            for (;;) {
                last = await read(win);
                if (test(last)) return last;
                if (Date.now() > end) throw new Error(`timed out waiting for ${what}; last: ${JSON.stringify(last).slice(0, 1500)}`);
                await sleep(40);
            }
        },
        async choose(win, label, { key = 'Down', most = 12 } = {}) {
            for (let i = 0; i < most; i++) {
                if ((await h.view(win)).focused === label) {
                    await h.press(win, 'Enter');
                    return;
                }
                await h.press(win, key);
            }
            throw new Error(`no option "${label}" here: ${JSON.stringify(await h.view(win))}`);
        },
        async within(ms, probe) {
            const end = Date.now() + ms;
            for (;;) {
                const value = await probe();
                if (value) return value;
                if (Date.now() > end) return null;
                await sleep(30);
            }
        },

        async online(win, name, relayPort) {
            await h.press(win, 'Enter');
            await h.waitFor(win, (v) => v.panel === 'Play', `${name}: the Play menu`);
            await h.press(win, 'Down');
            await h.press(win, 'Enter');
            await h.waitFor(win, (v) => v.panel === 'Multiplayer', `${name}: the Multiplayer menu`, 20000);
            await h.press(win, 'Up', 2);
            await h.press(win, 'Enter');
            await h.type(win, name);
            await h.press(win, 'Enter');
            await h.press(win, 'Down');
            await h.press(win, 'Enter');
            await h.type(win, '127.0.0.1:' + relayPort);
            await h.press(win, 'Enter');
            await h.waitFor(win, (v) => v.tone === 'online', `${name}: online`, 15000);
        },
        async fresh(tag = 'session') {
            await h.endSession();
            sessionCount++;
            for (const r of Object.values(relays)) r.revive();
            log(`==== ${tag}`);
            const host = h.window('host');
            const guest = h.window('guest');
            await h.load(host);
            await h.load(guest);
            return { host, guest };
        },
        async lobby({ tag = 'session', setup = null, onList = null, hostName = 'Dan', guestName = 'Pyro' } = {}) {
            const { host, guest } = await h.fresh(tag);
            if (setup) await setup(host, guest);
            await h.online(host, hostName, relays.host.port);
            await h.press(host, 'Down');
            await h.press(host, 'Enter');
            await h.waitFor(host, (v) => v.panel === 'Lobby' && v.slots.length === 2, 'the host in its lobby');
            await h.online(guest, guestName, relays.guest.port);
            await h.press(guest, 'Down', 2);
            await h.press(guest, 'Enter');
            const list = await h.waitFor(guest, (v) => v.panel === 'Join a Lobby' && v.lobbies.length === 1, 'the lobby listed', 15000);
            if (onList) await onList(guest, list);
            await sleep(300);
            await h.press(guest, 'Enter');
            await h.waitFor(guest, (v) => v.panel === 'Lobby' && v.slots.length === 2 && !/Waiting for a second/.test(v.slots[1]), 'the guest in the lobby');
            return { host, guest };
        },
        async startMap(host, guest, options = {}) {
            await h.press(guest, 'Enter');
            await h.waitFor(host, (v) => !v.disabled.includes('Start Game'), 'Start Game enabled');
            if ((await h.view(host)).focused !== 'Start Game') throw new Error('the host lobby does not start on Start Game');
            await h.press(host, 'Enter');
            await h.pickMap(host, guest, options);
        },
        async pickMap(host, guest, { node = 0, map = 'Map1', inStory = null } = {}) {
            const onMap = (s) => s && s.coop.onMap && s.menu === 'ForestMapMenu' && s.fm.active;
            await h.waitFor(host, (s) => onMap(s) && !s.fm.saving, 'the host on the map screen', 15000, h.state);
            await h.waitFor(guest, onMap, 'the guest on the map screen', 15000, h.state);
            for (let i = 0; i < 12; i++) {
                const sel = (await h.state(host)).fm.sel;
                if (sel === node) break;
                await h.press(host, sel < node ? 'Right' : 'Left');
            }
            await h.press(host, 'Enter');
            const story = (s) => s && s.cutscene && s.coop.playing && !s.end && s.map === map;
            await h.waitFor(host, story, `the host in the ${map} story`, 12000, h.state);
            await h.waitFor(guest, story, `the guest in the ${map} story`, 12000, h.state);
            await h.waitFor(host, (s) => s && s.ready, `the ${map} story faded in`, 10000, h.state);
            await sleep(400);
            if (inStory) await inStory(host, guest);
            await h.press(host, 'Tab');
            const playing = (s) => s && s.inGame && s.menu === null && !s.cutscene && s.players.length === 2 && s.map === map && s.ready;
            await h.waitFor(host, playing, `the host playing ${map}`, 12000, h.state);
            await h.waitFor(guest, playing, `the guest playing ${map}`, 12000, h.state);
        },
        async session(options = {}) {
            const { host, guest } = await h.lobby(options);
            await h.startMap(host, guest, options);
            return { host, guest };
        },
        async endSession() {
            for (const win of windows) {
                try { if (!win.isDestroyed()) win.destroy(); } catch { }
            }
            const had = windows.length > 0;
            windows = [];
            if (had) await sleep(1500); // a window loaded at once after destroying one fails to load
        },
    };
    return h;
}

module.exports = { createHarness };
