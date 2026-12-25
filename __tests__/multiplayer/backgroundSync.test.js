import fs from 'fs';
import path from 'path';
import { HostWorld, GuestWorld } from '../../game/multiplayer/worldSync.js';
import { ClassRegistry } from '../../game/multiplayer/net/worldCodec.js';
import { BackgroundMirror, backgroundStateOf, isBackgroundState } from '../../game/multiplayer/backgroundSync.js';
import { Background } from '../../game/background/background.js';
import { Layer, MovingLayer } from '../../game/background/layers.js';
import { Map1, Map2, Map3, Map7, BonusMap1, BonusMap2, BonusMap3 } from '../../game/background/maps.js';
import { ZabbyFlyBy } from '../../game/background/effects/zabbyFlyBy.js';
import { MeteorBackground } from '../../game/background/effects/meteorBackground.js';
import { DragonSilhouette } from '../../game/background/effects/dragonSilhouette.js';
import { BigFish } from '../../game/background/effects/fish.js';

const WIDTH = 1920;
const FRAME_MS = 13.333;
const SEND_MS = 50;

beforeAll(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
    const html = fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'index.html'), 'utf8');
    for (const [, id] of html.matchAll(/<img[^>]*\sid="([^"]+)"/g)) {
        if (document.getElementById(id)) continue;
        const img = document.createElement('img');
        img.id = id;
        Object.defineProperty(img, 'width', { value: 120, configurable: true });
        Object.defineProperty(img, 'height', { value: 90, configurable: true });
        document.body.appendChild(img);
    }
});

afterEach(() => jest.restoreAllMocks());

function makeGame({ guest = false } = {}) {
    const sounds = () => ({ soundsMapping: {}, playSound() {}, stopSound() {} });
    const game = {
        width: WIDTH, height: 689, speed: 0, maxDistance: 300, time: 0, coins: 0,
        cabin: { isFullyVisible: false }, isBossVisible: false, isTutorialActive: false, currentMap: null,
        enemies: [], powerUps: [], powerDowns: [], collisions: [], floatingMessages: [],
        audioHandler: {
            mapSoundtrack: { playSound() {}, fadeOutAndStop() {} },
            enemySFX: sounds(), collisionSFX: sounds(), powerUpAndDownSFX: sounds(),
        },
    };
    game.player = { seat: guest ? 1 : 0, x: 0, isUnderwater: false };
    game.players = [game.player];
    if (guest) game.coop = { mirrorsWorld: true };
    return game;
}

const registry = new ClassRegistry([['t', {}]]);
const wire = (message) => JSON.parse(JSON.stringify(message));

function link(MapClass) {
    const hostGame = makeGame();
    const guestGame = makeGame({ guest: true });
    hostGame.background = new MapClass(hostGame);
    guestGame.background = new MapClass(guestGame);
    const host = new HostWorld(hostGame, { registry });
    let playhead = null;
    const guest = new GuestWorld(guestGame, { registry, playhead: () => playhead });
    let t = 1000;
    return {
        hostGame, guestGame, host, guest,
        get t() { return t; },
        hostFrame(speed = hostGame.speed, dt = FRAME_MS) {
            hostGame.speed = speed;
            hostGame.background.update(dt);
            t += dt;
        },
        send() {
            const message = wire(host.message(t));
            guest.receive(message);
            return message;
        },
        guestFrame(at, dt = 16) {
            guestGame.background.update(dt);
            playhead = at;
            guest.update(dt);
        },
    };
}

function chooseZabby(background, key, pick = 0) {
    const keys = [];
    const carriers = new Map();
    for (const obj of background.backgroundLayers) {
        if (typeof obj?.getOneShotKeys !== 'function' || (obj.hasOneShotCandidate && !obj.hasOneShotCandidate())) continue;
        for (const k of obj.getOneShotKeys()) {
            if (!keys.includes(k)) keys.push(k);
            carriers.set(k, [...(carriers.get(k) ?? []), obj]);
        }
    }
    if (!keys.includes(key)) throw new Error(`no ${key} on this map: ${keys}`);
    const count = carriers.get(key).length;
    jest.spyOn(Math, 'random')
        .mockReturnValueOnce((keys.indexOf(key) + 0.5) / keys.length)
        .mockReturnValueOnce((pick + 0.5) / count);
    background._oneShotTriggerDistance = 0;
    background._maybeTriggerOneShot();
    jest.restoreAllMocks();
    return background.oneShot;
}

const plainLayers = (background) => background.backgroundLayers.filter((l) => l instanceof Layer && !(l instanceof MovingLayer));

const travelOf = (layer) => layer.segmentsPassed * WIDTH - layer.x;

function look(background) {
    const state = backgroundStateOf(background);
    return {
        scrolled: background.scrolled,
        layers: plainLayers(background).map((layer) => {
            const { currentImg, nextImg } = layer._getCurrentAndNextImages();
            return { travel: travelOf(layer), pictures: [currentImg.id, nextImg.id], zabby: layer._oneShotState, image: layer._oneShotImage?.id ?? null };
        }),
        eggs: state[2],
    };
}

function differences(want, got) {
    const out = [];
    if (Math.abs(want.scrolled - got.scrolled) > 0.006) out.push(['scrolled', want.scrolled, got.scrolled]);
    want.layers.forEach((w, i) => {
        const g = got.layers[i];
        if (Math.abs(w.travel - g.travel) > 0.01) out.push(['travel', i, w.travel, g.travel]);
        const within = w.travel % WIDTH;
        const atEdge = within < 0.01 || within > WIDTH - 0.01;
        if (atEdge) return;
        if (w.pictures.join() !== g.pictures.join()) out.push(['pictures', i, w.pictures, g.pictures]);
        if (w.zabby !== g.zabby || w.image !== g.image) out.push(['zabby', i, [w.zabby, w.image], [g.zabby, g.image]]);
    });
    if (JSON.stringify(want.eggs) !== JSON.stringify(got.eggs)) out.push(['eggs', want.eggs, got.eggs]);
    return out;
}

function play(l, { frames, speedAt, guestDt = 16.7, during = null }) {
    const sent = [];
    const found = [];
    let lastSent = -Infinity;
    let guestAt = null;
    for (let i = 0; i < frames; i++) {
        l.hostFrame(speedAt(i));
        during?.(i);
        if (l.t - lastSent < SEND_MS) continue;
        lastSent = l.t;
        l.send();
        sent.push([l.t, look(l.hostGame.background)]);
        if (sent.length < 2) continue;
        const [at, want] = sent[sent.length - 2];
        guestAt ??= at;
        while (guestAt + guestDt < at) {
            guestAt += guestDt;
            l.guestFrame(guestAt, guestDt);
        }
        guestAt = at;
        l.guestFrame(at, guestDt);
        for (const d of differences(want, look(l.guestGame.background))) found.push([i, ...d]);
    }
    return { found, moments: sent.length - 1 };
}

const PACES = [0, 6, 6, 12, 3, 0, 9, 14, 6];
const pace = (i) => PACES[Math.floor(i / 37) % PACES.length];

describe('on the host\'s game (and in singleplayer)', () => {
    it('the background counts how far its layers have scrolled: each plain layer is that far times its speed along', () => {
        const game = makeGame();
        const background = new Map2(game);
        for (let i = 0; i < 3000; i++) {
            game.speed = pace(i);
            background.update(i % 3 ? FRAME_MS : 9.5);
        }
        expect(background.scrolled).toBeGreaterThan(5 * WIDTH);
        for (const layer of plainLayers(background)) {
            expect(travelOf(layer)).toBeCloseTo(background.scrolled * layer.bgSpeed, 6);
        }
    });

    it('nothing scrolls while the cabin or a boss is in full view, and the count stands still too', () => {
        const game = makeGame();
        const background = new Map1(game);
        game.speed = 6;
        background.update(FRAME_MS);
        const before = [background.scrolled, ...plainLayers(background).map((l) => l.x)];
        game.cabin.isFullyVisible = true;
        background.update(FRAME_MS);
        game.cabin.isFullyVisible = false;
        game.isBossVisible = true;
        background.update(FRAME_MS);
        expect([background.scrolled, ...plainLayers(background).map((l) => l.x)]).toEqual(before);
    });

    it('the Zabby it chooses is noted: which layer, which Zabby, and how many pictures that layer had passed', () => {
        const game = makeGame();
        const background = new Map2(game);
        game.speed = 12;
        for (let i = 0; i < 900; i++) background.update(FRAME_MS);
        const chosen = chooseZabby(background, 'map2Zabby2');
        const layer = background.backgroundLayers[chosen.index];
        expect(chosen.key).toBe('map2Zabby2');
        expect(layer.imageIds).toContain('map2Bones1');
        expect(chosen.segments).toBe(layer.segmentsPassed);
        expect(chosen.segments).toBeGreaterThan(0);
        expect(layer._oneShotState).toBe('pending');
    });

    it('its state for the world message: how far it scrolled, the Zabby once chosen, and what is in view', () => {
        const game = makeGame();
        const background = new Map3(game);
        expect(backgroundStateOf(background)).toEqual([0, 0, []]);
        game.speed = 6;
        for (let i = 0; i < 10; i++) background.update(FRAME_MS);
        const chosen = chooseZabby(background, 'map3Zabby1');
        const fly = background.backgroundLayers[chosen.index];
        expect(fly).toBeInstanceOf(ZabbyFlyBy);
        const [scrolled, oneShot, sprites] = backgroundStateOf(background);
        expect(scrolled).toBe(60);
        expect(oneShot).toEqual([chosen.index, 'map3Zabby1', 0]);
        expect(sprites).toEqual([[chosen.index, 'map3Zabby1', expect.any(Number), expect.any(Number), expect.any(Number), expect.any(Number)]]);
        expect(isBackgroundState(wire(backgroundStateOf(background)))).toBe(true);
        expect(backgroundStateOf(null)).toBeNull();
        expect(backgroundStateOf({ totalDistanceTraveled: 3 })).toBeNull();
    });

    it('the singleplayer background is not following anyone', () => {
        const game = makeGame();
        const background = new Map1(game);
        expect(background.followsHost).toBe(false);
        expect(background.backgroundLayers.find((l) => l.followsHost !== undefined).followsHost).toBe(false);
        game.speed = 6;
        background.update(FRAME_MS);
        expect(plainLayers(background).find((l) => l.bgSpeed === 1).x).toBe(-6);
    });
});

describe("on the guest's game, the background rolls nothing of its own", () => {
    it('its layers stand still until the host says how far they have gone', () => {
        const game = makeGame({ guest: true });
        const background = new Map1(game);
        game.speed = 6;
        for (let i = 0; i < 50; i++) background.update(FRAME_MS);
        expect(plainLayers(background).map((l) => l.x).every((x) => x === 0)).toBe(true);
        expect(background.scrolled).toBe(0);
    });

    it('it chooses no Zabby, however far it goes', () => {
        const game = makeGame({ guest: true });
        const background = new Map3(game);
        background._oneShotTriggerDistance = 0;
        background.totalDistanceTraveled = 200;
        game.speed = 6;
        for (let i = 0; i < 200; i++) background.update(FRAME_MS);
        expect(background._oneShotTriggered).toBe(false);
        expect(background.oneShot).toBeNull();
        const fly = background.backgroundLayers.find((l) => l instanceof ZabbyFlyBy);
        expect(fly._active).toBe(false);
    });

    it("no big fish of its own (where the host's game would have one), and an egg the host has does not move by itself here", () => {
        const fishOf = (game) => new Map3(game).backgroundLayers.find((l) => l instanceof BigFish);
        const spawnTime = (fish) => {
            fish.spawnTimer = fish.spawnInterval * 2;
            jest.spyOn(Math, 'random').mockReturnValue(0.01);
            fish.update(FRAME_MS);
            jest.restoreAllMocks();
            return fish.backgroundEntities.length;
        };
        expect(spawnTime(fishOf(makeGame()))).toBe(1);
        expect(spawnTime(fishOf(makeGame({ guest: true })))).toBe(0);

        const game = makeGame({ guest: true });
        const background = new Map3(game);

        const fly = background.backgroundLayers.find((l) => l instanceof ZabbyFlyBy);
        Object.assign(fly, { _active: true, image: document.getElementById('map3Zabby1'), x: 500, y: 300, speed: 2, directionX: 1, directionY: 0 });
        background.update(FRAME_MS);
        expect([fly.x, fly.y]).toEqual([500, 300]);

        const space = makeGame({ guest: true });
        const field = new BonusMap3(space).backgroundLayers.find((x) => x instanceof MeteorBackground);
        const meteor = { x: 500, y: 300, vx: 0.05, vy: 0.01, angle: 1, angularSpeed: 0.001, rotationDir: 1, scale: 1, image: field.defaultImage, __oneShot: true };
        field.meteors.push(meteor);
        field.update(FRAME_MS);
        expect([meteor.x, meteor.y, meteor.angle]).toEqual([500, 300, 1]);
        const lair = makeGame({ guest: true });
        const dragons = new BonusMap2(lair).backgroundLayers.find((x) => x instanceof DragonSilhouette && x.getOneShotKeys().length);
        dragons._oneShotDragon = { x: 500, y: 300, width: 40, height: 40, speedX: 1, speedY: 0, angle: 0, va: 0.1, direction: 1, flipped: true, frameX: 3, frameTimer: 0, imageId: 'bonusMap2Zabby4', image: null };
        dragons.update(200);
        expect([dragons._oneShotDragon.x, dragons._oneShotDragon.y, dragons._oneShotDragon.frameX]).toEqual([500, 300, 3]);
    });
});

describe('the guest\'s background shows the host\'s, the same Zabby in the same place at the same moment', () => {
    it('Map 2: the layers scroll as one, and a Zabby hidden in a layer of three pictures comes into view there on both', () => {
        const l = link(Map2);
        const { found, moments } = play(l, {
            frames: 4000, speedAt: pace,
            during: (i) => { if (i === 600) chooseZabby(l.hostGame.background, 'map2Zabby5'); },
        });
        expect(moments).toBeGreaterThan(900);
        expect([found.length, found.slice(0, 5)]).toEqual([0, []]);
        const zabbyLayer = (bg) => bg.backgroundLayers[l.hostGame.background.oneShot.index];
        expect(zabbyLayer(l.hostGame.background)._oneShotState).toBe('done');
        expect(zabbyLayer(l.guestGame.background)._oneShotState).toBe('done');
        expect(l.guestGame.background.oneShot).toEqual(l.hostGame.background.oneShot);
    });

    it('it keeps up at any pace of frames: fast, slow, or uneven', () => {
        for (const guestDt of [6.9, 33.3, 47]) {
            const l = link(Map1);
            const { found } = play(l, {
                frames: 2500, speedAt: pace, guestDt,
                during: (i) => { if (i === 300) chooseZabby(l.hostGame.background, 'map1Zabby1'); },
            });
            expect([found.length, found.slice(0, 5)]).toEqual([0, []]);
        }
    });

    it('Map 3: Zabby swimming by, the same Zabby on the same path, gone on both once it has gone by', () => {
        const l = link(Map3);
        let seen = 0;
        const { found } = play(l, {
            frames: 2500, speedAt: pace,
            during: (i) => {
                if (i === 100) chooseZabby(l.hostGame.background, 'map3Zabby1');
                if (backgroundStateOf(l.guestGame.background)[2].length) seen++;
            },
        });
        expect([found.length, found.slice(0, 5)]).toEqual([0, []]);
        expect(seen).toBeGreaterThan(100);
        const fly = (bg) => bg.backgroundLayers.find((x) => x instanceof ZabbyFlyBy);
        expect([fly(l.hostGame.background)._oneShotShown, fly(l.guestGame.background)._oneShotShown]).toEqual([true, true]);
        expect(fly(l.guestGame.background)._active).toBe(false);
    });

    it('Map 3: a Zabby hidden in the sea plants', () => {
        const l = link(Map3);
        const { found } = play(l, {
            frames: 3000, speedAt: (i) => (i < 200 ? 0 : 14),
            during: (i) => { if (i === 250) chooseZabby(l.hostGame.background, 'map3Zabby4'); },
        });
        expect([found.length, found.slice(0, 5)]).toEqual([0, []]);
        const layer = l.guestGame.background.backgroundLayers[l.hostGame.background.oneShot.index];
        expect(layer._oneShotState).not.toBe('idle');
    });

    it('Map 3: the big fish, the same fish on both, and none on the guest\'s once the host\'s has gone', () => {
        const l = link(Map3);
        const fish = (bg) => bg.backgroundLayers.find((x) => x instanceof BigFish);
        let seen = 0;
        const { found } = play(l, {
            frames: 6000, speedAt: pace,
            during: (i) => {
                if (i === 50) fish(l.hostGame.background).spawnNewFish();
                if (fish(l.guestGame.background).backgroundEntities.length) seen++;
            },
        });
        expect([found.length, found.slice(0, 5)]).toEqual([0, []]);
        expect(seen).toBeGreaterThan(50);
        expect(fish(l.hostGame.background).backgroundEntities).toEqual([]);
        expect(fish(l.guestGame.background).backgroundEntities).toEqual([]);
    });

    it('Bonus Map 2: Zabby riding a dragon, the same dragon, wings and all', () => {
        for (const pick of [0, 1, 2]) {
            const l = link(BonusMap2);
            let seen = 0;
            const { found } = play(l, {
                frames: 1500, speedAt: pace,
                during: (i) => {
                    if (i === 40) chooseZabby(l.hostGame.background, 'bonusMap2Zabby4', pick);
                    if (backgroundStateOf(l.guestGame.background)[2].length) seen++;
                },
            });
            expect([found.length, found.slice(0, 5)]).toEqual([0, []]);
            expect(seen).toBeGreaterThan(50);
            const chosen = l.hostGame.background.oneShot;
            expect(l.guestGame.background.backgroundLayers[chosen.index]).toBeInstanceOf(DragonSilhouette);
        }
    });

    it('Bonus Map 3: Zabby on a meteor, and Zabby flying by', () => {
        for (const key of ['bonusMap3Zabby2', 'bonusMap3Zabby6']) {
            const l = link(BonusMap3);
            let seen = 0;
            const { found } = play(l, {
                frames: 3000, speedAt: pace,
                during: (i) => {
                    if (i === 40) chooseZabby(l.hostGame.background, key);
                    if (backgroundStateOf(l.guestGame.background)[2].length) seen++;
                },
            });
            expect([found.length, found.slice(0, 5)]).toEqual([0, []]);
            expect(seen).toBeGreaterThan(50);
        }
        const l = link(BonusMap3);
        const field = (bg) => bg.backgroundLayers.find((x) => x instanceof MeteorBackground);
        const before = field(l.guestGame.background).meteors.map((m) => m.x);
        l.guestFrame(null, FRAME_MS);
        expect(field(l.guestGame.background).meteors.map((m) => m.x)).not.toEqual(before);
    });

    it('Bonus Map 3 and Map 7: a Zabby in a planet or a rock layer', () => {
        for (const [MapClass, key] of [[BonusMap3, 'bonusMap3Zabby4'], [Map7, 'map7Zabby1'], [BonusMap1, 'bonusMap1Zabby3']]) {
            const l = link(MapClass);
            const { found } = play(l, {
                frames: 3000, speedAt: pace,
                during: (i) => { if (i === 120) chooseZabby(l.hostGame.background, key); },
            });
            expect([found.length, found.slice(0, 5)]).toEqual([0, []]);
        }
    });

    it('the boss fight resets some layers on both games (each as its own talk ends): they go on together after it', () => {
        const l = link(BonusMap1);
        const ids = ['bonusMap1IceRings', 'bonusMap1BigIceCrystal'];
        const rings = (game) => game.background.backgroundLayers.find((layer) => layer.imageIds?.includes('bonusMap1IceRings'));
        let waiting = null;
        const { found } = play(l, {
            frames: 3000, speedAt: (i) => (i >= 600 && i < 1000 ? 0 : pace(i) * 3),
            during: (i) => {
                if (i === 120) chooseZabby(l.hostGame.background, 'bonusMap1Zabby1');
                if (i === 600) l.hostGame.isBossVisible = true;
                if (i === 604) l.guestGame.isBossVisible = true;
                if (i === 799) waiting = [rings(l.hostGame)._oneShotState, rings(l.guestGame)._oneShotState];
                if (i === 800) l.hostGame.background.resetLayersByImageIds(ids);
                if (i === 812) l.guestGame.background.resetLayersByImageIds(ids);
                if (i === 1000) l.hostGame.isBossVisible = false;
                if (i === 1004) l.guestGame.isBossVisible = false;
            },
        });
        const outside = found.filter(([i]) => i < 800 || i > 816);
        expect([outside.length, outside.slice(0, 5)]).toEqual([0, []]);
        expect(waiting).toEqual(['pending', 'pending']);
        const zabby = (game) => [rings(game)._oneShotState, rings(game)._oneShotImage?.id ?? null];
        expect([zabby(l.hostGame), zabby(l.guestGame)]).toEqual([['idle', null], ['idle', null]]);
        expect(travelOf(rings(l.guestGame))).toBeGreaterThan(WIDTH);
    });

    it('between messages the eggs and the layers slide, as the enemies do', () => {
        const l = link(BonusMap3);
        l.hostFrame(0);
        l.send();
        l.guestFrame(l.t);
        chooseZabby(l.hostGame.background, 'bonusMap3Zabby6');
        const fly = (bg) => bg.backgroundLayers.find((x) => x instanceof ZabbyFlyBy);
        const at0 = l.t;
        for (let i = 0; i < 4; i++) l.hostFrame(9);
        l.send();
        const x0 = backgroundStateOf(l.hostGame.background)[2][0][2];
        const s0 = l.hostGame.background.scrolled;
        const at1 = l.t;
        for (let i = 0; i < 4; i++) l.hostFrame(9);
        l.send();
        const x1 = fly(l.hostGame.background).x;
        const s1 = l.hostGame.background.scrolled;
        l.guestFrame(at1);
        l.guestFrame((at1 + l.t) / 2);
        expect(fly(l.guestGame.background).x).toBeCloseTo((x0 + x1) / 2, 1);
        expect(l.guestGame.background.scrolled).toBeCloseTo((s0 + s1) / 2, 5);
        expect(at1).toBeGreaterThan(at0);
    });

    it("between messages a dragon's wings beat on as the host's do, frame for frame", () => {
        const l = link(BonusMap2);
        const dragonOf = (bg) => bg.backgroundLayers[l.hostGame.background.oneShot.index]._oneShotDragon;
        l.hostFrame(6);
        chooseZabby(l.hostGame.background, 'bonusMap2Zabby4');
        const hostFrames = [];
        let lastSent = -Infinity;
        const sent = [];
        for (let i = 0; i < 400; i++) {
            l.hostFrame(6);
            const dragon = dragonOf(l.hostGame.background);
            if (!dragon) break;
            hostFrames.push([l.t, dragon.frameX]);
            if (l.t - lastSent >= SEND_MS) { lastSent = l.t; l.send(); sent.push(l.t); }
        }
        expect(sent.length).toBeGreaterThan(20);
        let checked = 0;
        const wrong = [];
        for (const [t, frame] of hostFrames) {
            if (t < sent[0] || t > sent[sent.length - 2]) continue;
            l.guestFrame(t);
            const shown = dragonOf(l.guestGame.background)?.frameX;
            if (shown !== frame) wrong.push([t, frame, shown]);
            checked++;
        }
        expect(checked).toBeGreaterThan(80);
        expect(wrong.slice(0, 5)).toEqual([]);
    });

    it('a Zabby chosen in the same frame as its layer passed a picture goes in after that picture, as on the host\'s game', () => {
        const make = (game) => new Background(game,
            { imageId: 'map2Background', bgSpeed: 0 },
            { imageId: ['map2Trees1', 'map2Trees2', 'map2Trees3'], zabbyId: 'map2Zabby5', bgSpeed: 1 });
        const hostGame = makeGame();
        const guestGame = makeGame({ guest: true });
        const hostBg = make(hostGame);
        const guestBg = make(guestGame);
        hostGame.background = hostBg;
        guestGame.background = guestBg;
        const mirror = new BackgroundMirror(guestGame);
        const states = [];
        hostGame.speed = 1915;
        hostBg.update(FRAME_MS);
        states.push(wire(backgroundStateOf(hostBg)));
        hostGame.speed = 10;
        hostBg._oneShotTriggerDistance = 0;
        hostBg.update(FRAME_MS);
        expect(hostBg.oneShot.segments).toBe(1);
        states.push(wire(backgroundStateOf(hostBg)));
        for (let i = 0; i < 3; i++) {
            hostGame.speed = WIDTH;
            hostBg.update(FRAME_MS);
            states.push(wire(backgroundStateOf(hostBg)));
        }
        const seen = (bg) => { const layer = bg.backgroundLayers[1]; const { currentImg, nextImg } = layer._getCurrentAndNextImages(); return [currentImg.id, nextImg.id, layer._oneShotState]; };
        const hostSeen = [];
        const replayGame = makeGame();
        const replay = make(replayGame);
        replayGame.speed = 1915; replay.update(FRAME_MS); hostSeen.push(seen(replay));
        replayGame.speed = 10; replay._oneShotTriggerDistance = 0; replay.update(FRAME_MS); hostSeen.push(seen(replay));
        for (let i = 0; i < 3; i++) { replayGame.speed = WIDTH; replay.update(FRAME_MS); hostSeen.push(seen(replay)); }
        const guestSeen = states.map((state) => { mirror.apply(state); mirror.show(); return seen(guestBg); });
        expect(guestSeen).toEqual(hostSeen);
        expect(guestSeen.map((s) => s[2])).toEqual(['idle', 'pending', 'queued', 'active', 'done']);
    });

    it('a guest that catches up many pictures in one go puts the Zabby in at the right one on the way', () => {
        const make = (game) => new Background(game,
            { imageId: 'map2Background', bgSpeed: 0 },
            { imageId: ['map2Trees1', 'map2Trees2', 'map2Trees3'], zabbyId: 'map2Zabby5', bgSpeed: 1 });
        const hostGame = makeGame();
        const hostBg = make(hostGame);
        hostGame.speed = 2500;
        hostBg.update(FRAME_MS);
        hostBg._oneShotTriggerDistance = 0;
        hostBg._maybeTriggerOneShot();
        expect(hostBg.oneShot.segments).toBe(1);
        const sight = (bg) => { const layer = bg.backgroundLayers[1]; const { currentImg, nextImg } = layer._getCurrentAndNextImages(); return [currentImg.id, nextImg.id, layer._oneShotState, layer.segmentsPassed]; };
        const hostSights = [];
        for (let i = 0; i < 5; i++) {
            hostGame.speed = 700;
            hostBg.update(FRAME_MS);
            hostSights.push(sight(hostBg));
        }
        for (const step of [3, 4, 5]) {
            const guestGame = makeGame({ guest: true });
            const guestBg = make(guestGame);
            guestGame.background = guestBg;
            const replay = makeGame();
            const replayBg = make(replay);
            replay.speed = 2500; replayBg.update(FRAME_MS);
            replayBg._oneShotTriggerDistance = 0; replayBg._maybeTriggerOneShot();
            for (let i = 0; i < step; i++) { replay.speed = 700; replayBg.update(FRAME_MS); }
            const mirror = new BackgroundMirror(guestGame);
            mirror.apply(wire(backgroundStateOf(replayBg)));
            mirror.show();
            expect(sight(guestBg)).toEqual(hostSights[step - 1]);
        }
        expect(hostSights.map((s) => s[2])).toContain('active');
    });

    it('a guest that missed messages (they went missing, or it waited) still puts the Zabby at the same picture', () => {
        const hostGame = makeGame();
        const guestGame = makeGame({ guest: true });
        hostGame.background = new Map2(hostGame);
        guestGame.background = new Map2(guestGame);
        const mirror = new BackgroundMirror(guestGame);
        const states = [];
        for (let i = 0; i < 3000; i++) {
            hostGame.speed = pace(i);
            hostGame.background.update(FRAME_MS);
            if (i === 500) chooseZabby(hostGame.background, 'map2Zabby3');
            if (i % 4 === 0) states.push([look(hostGame.background), wire(backgroundStateOf(hostGame.background))]);
        }
        const found = [];
        states.forEach(([want, state], i) => {
            if (i % 40 !== 39) return;
            mirror.apply(state);
            mirror.show();
            found.push(...differences(want, look(guestGame.background)));
        });
        expect([found.length, found.slice(0, 5)]).toEqual([0, []]);
    });
});

describe('the guest\'s background takes only what makes sense', () => {
    it('a bg that is not one is ignored', () => {
        const game = makeGame({ guest: true });
        game.background = new Map3(game);
        const mirror = new BackgroundMirror(game);
        for (const bad of [null, 'x', [], [NaN, 0, []], [1, 'no', []], [1, [1, 'k'], []], [1, 0, 'no'], { s: 1 }]) {
            mirror.apply(bad);
            expect(() => mirror.show()).not.toThrow();
        }
        expect(mirror.now).toBeNull();
        expect(game.background.scrolled).toBe(0);
    });

    it('a sprite that makes no sense, or a picture its effect never shows, is left out', () => {
        const game = makeGame({ guest: true });
        game.background = new Map3(game);
        const fish = game.background.backgroundLayers.findIndex((l) => l instanceof BigFish);
        const fly = game.background.backgroundLayers.findIndex((l) => l instanceof ZabbyFlyBy);
        const mirror = new BackgroundMirror(game);
        mirror.apply([10, 0, [
            [fish, 'map1Zabby1', 1, 2, 0.5, 1, 0],
            [fly, 'shark', 1, 2, 1, 0],
            [fish, 'whale', 'x', 2, 0.5, 1, 0],
            [-1, 'whale', 1, 2, 0.5, 1, 0],
            [999, 'whale', 1, 2, 0.5, 1, 0],
            [fish, 'shark', 400, 300, 0.6, 1, 0],
        ]]);
        expect(() => mirror.show()).not.toThrow();
        expect(game.background.backgroundLayers[fish].backgroundEntities.map((f) => [f.fishImage.id, f.x])).toEqual([['shark', 400]]);
        expect(game.background.backgroundLayers[fly]._active).toBe(false);
    });

    it('a Zabby the layer has no picture of does not go in', () => {
        const game = makeGame({ guest: true });
        game.background = new Map2(game);
        const index = game.background.backgroundLayers.findIndex((l) => l instanceof Layer && l.getOneShotKeys().length);
        const mirror = new BackgroundMirror(game);
        mirror.apply([0, [index, 'bonusMap3Zabby1', 0], []]);
        mirror.show();
        expect(game.background.backgroundLayers[index]._oneShotState).toBe('idle');
    });

    it('a new background (a new map, or the run started over) has no Zabby until the host chooses one for it', () => {
        const game = makeGame({ guest: true });
        game.background = new Map2(game);
        const index = game.background.backgroundLayers.findIndex((l) => l instanceof Layer && l.getOneShotKeys().includes('map2Zabby4'));
        const mirror = new BackgroundMirror(game);
        mirror.apply([0, [index, 'map2Zabby4', 0], []]);
        mirror.show();
        expect(game.background.backgroundLayers[index]._oneShotState).toBe('pending');
        game.background = new Map2(game);
        mirror.apply([0, 0, []]);
        mirror.show();
        expect(game.background.backgroundLayers[index]._oneShotState).toBe('idle');
        expect(game.background._oneShotTriggered).toBe(false);

        const next = makeGame({ guest: true });
        next.background = new Map3(next);
        const later = new BackgroundMirror(next);
        const fly = next.background.backgroundLayers.findIndex((l) => l instanceof ZabbyFlyBy);
        const plants = next.background.backgroundLayers.findIndex((l) => l instanceof Layer && l.getOneShotKeys().includes('map3Zabby3'));
        later.apply([0, [plants, 'map3Zabby3', 5], []]);
        later.show();
        next.background = new Map3(next);
        later.apply([0, 0, []]);
        for (let i = 0; i < 6; i++) {
            later.apply([(i + 1) * 20000, 0, []]);
            later.show();
        }
        expect(next.background.backgroundLayers[plants]._oneShotState).toBe('idle');
        expect(next.background.backgroundLayers[fly]._oneShotShown).toBe(false);
        later.apply([0, [fly, 'map3Zabby1', 0], []]);
        later.show();
        next.background = new Map3(next);
        later.show();
        expect(next.background.backgroundLayers[fly]._oneShotShown).toBe(false);
    });
});

describe('in the world message', () => {
    it('the host\'s goes with every message; a game with no real background sends none', () => {
        const l = link(Map1);
        l.hostFrame(6);
        expect(isBackgroundState(l.send().bg)).toBe(true);
        l.hostGame.background = { totalDistanceTraveled: 0 };
        expect(l.send().bg).toBeUndefined();
    });

    it('it is small: under 200 characters with a Zabby in view', () => {
        const l = link(BonusMap2);
        for (let i = 0; i < 2000; i++) l.hostFrame(14);
        chooseZabby(l.hostGame.background, 'bonusMap2Zabby4');
        expect(JSON.stringify(l.send().bg).length).toBeLessThan(200);
    });
});
