// One background for both players: the host's game decides the easter eggs (a Zabby, Map 3's big
// fish) and the guest's shows them where and when the host's has them, its layers following the
// host's scroll. The rest of the decoration (fireflies, stars, rain...) is each game's own.
//
// bg in the host's world message: [scrolled, the chosen Zabby [layer index, key, segmentsPassed then]
// or 0, in view now [[layer index, image id, ...values]] (EGGS says which values)]

import { Layer } from '../background/layers.js';
import { ZabbyFlyBy } from '../background/effects/zabbyFlyBy.js';
import { MeteorBackground } from '../background/effects/meteorBackground.js';
import { DragonSilhouette } from '../background/effects/dragonSilhouette.js';
import { BigFish } from '../background/effects/fish.js';
import { roundNumber } from './net/worldCodec.js';
import { TELEPORT_DISTANCE } from './net/snapshotBuffer.js';

const MAX_SINCE_MS = 2000;
const MAX_SPRITES = 16;

const imageOf = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
const isIndex = (value) => Number.isInteger(value) && value >= 0;

function framesOn(frame, timer, since, interval, maxFrame) {
    let x = frame;
    let t = timer + Math.min(MAX_SINCE_MS, Math.max(0, since));
    if (!(interval > 0)) return [x, t];
    while (t > interval) {
        t -= interval;
        x = x < maxFrame ? x + 1 : 0;
    }
    return [x, t];
}

// sprites(effect): the host's in view; slides: how many leading values slide; show: on the guest.
export const EGGS = Object.freeze([
    {
        // a Zabby flying by (Map 3, Bonus Map 3)
        Type: ZabbyFlyBy,
        slides: 2,
        sprites: (fly) => (fly._active && fly.image ? [[fly.imageId, fly.x, fly.y, fly.directionX, fly.directionY]] : []),
        allows: (fly, id) => fly.getOneShotKeys().includes(id),
        show(fly, [sprite], { chosen }) {
            const image = sprite && imageOf(sprite[0]);
            if (!image) {
                fly._active = false;
                if (chosen) fly._oneShotShown = true;
                return;
            }
            [fly.imageId, fly.x, fly.y, fly.directionX, fly.directionY] = sprite;
            fly.image = image;
            fly._active = true;
        },
    },
    {
        // a Zabby on a meteor (Bonus Map 3)
        Type: MeteorBackground,
        slides: 3,
        sprites: (field) => field.meteors.filter((m) => m.__oneShot).map((m) => [m.imageId, m.x, m.y, m.angle]),
        allows: (field, id) => field.getOneShotKeys().includes(id),
        show(field, [sprite], { chosen }) {
            const image = sprite && imageOf(sprite[0]);
            let meteor = field.meteors.find((m) => m.__oneShot);
            if (!image) {
                if (meteor) field.meteors.splice(field.meteors.indexOf(meteor), 1);
                field._oneShotActive = false;
                if (chosen) field._oneShotShown = true;
                return;
            }
            if (!meteor) {
                meteor = { vx: 0, vy: 0, angularSpeed: 0, rotationDir: 1, scale: 1, __oneShot: true };
                field.meteors.push(meteor);
            }
            [meteor.imageId, meteor.x, meteor.y, meteor.angle] = sprite;
            meteor.image = image;
            field._oneShotActive = true;
        },
    },
    {
        // a Zabby on a dragon (Bonus Map 2)
        Type: DragonSilhouette,
        slides: 2,
        sprites: (dragons) => {
            const d = dragons._oneShotDragon;
            return d ? [[d.imageId, d.x, d.y, d.frameX, d.frameTimer, d.flipped ? 1 : 0]] : [];
        },
        allows: (dragons, id) => dragons.getOneShotKeys().includes(id),
        show(dragons, [sprite], { since, chosen }) {
            const image = sprite && imageOf(sprite[0]);
            if (!image) {
                dragons._oneShotDragon = null;
                dragons._oneShotActive = false;
                if (chosen) dragons._oneShotShown = true;
                return;
            }
            const [imageId, x, y, frame, timer, right] = sprite;
            const dragon = (dragons._oneShotDragon ??= { speedX: 0, speedY: 0, angle: 0, va: 0, __oneShot: true });
            Object.assign(dragon, {
                imageId, image, x, y,
                width: dragons.frameWidth * dragons.scale,
                height: dragons.frameHeight * dragons.scale,
                flipped: right === 1,
                direction: right === 1 ? 1 : -1,
            });
            [dragon.frameX, dragon.frameTimer] = framesOn(frame, timer, since, dragons.frameInterval, dragons.maxFrame);
            dragons._oneShotActive = true;
        },
    },
    {
        // the big fish (Map 3)
        Type: BigFish,
        slides: 3,
        sprites: (school) => school.backgroundEntities.map((f) => [f.fishImage?.id, f.x, f.y, f.opacity, f.directionX, f.directionY]),
        allows: (school, id) => school.fishImages.some((image) => image?.id === id),
        show(school, sprites) {
            school.backgroundEntities = sprites.map(([imageId, x, y, opacity, directionX, directionY]) => {
                const fishImage = imageOf(imageId);
                if (!fishImage) return null;
                return { fishImage, width: fishImage.width, height: fishImage.height, x, y, opacity, directionX, directionY, speed: 0 };
            }).filter(Boolean);
        },
    },
]);

const eggOf = (effect) => (effect ? EGGS.find((egg) => effect instanceof egg.Type) ?? null : null);

export function backgroundStateOf(background) {
    const layers = background?.backgroundLayers;
    if (!Array.isArray(layers)) return null;
    const sprites = [];
    layers.forEach((effect, index) => {
        const egg = eggOf(effect);
        if (!egg) return;
        for (const [imageId, ...values] of egg.sprites(effect)) {
            if (typeof imageId !== 'string' || !values.every(Number.isFinite)) continue;
            sprites.push([index, imageId, ...values.map(roundNumber)]);
        }
    });
    const chosen = background.oneShot;
    const oneShot = chosen && isIndex(chosen.index) && typeof chosen.key === 'string'
        ? [chosen.index, chosen.key, isIndex(chosen.segments) ? chosen.segments : 0]
        : 0;
    const scrolled = Number.isFinite(background.scrolled) ? background.scrolled : 0;
    return [roundNumber(scrolled), oneShot, sprites.slice(0, MAX_SPRITES)];
}

function isSprite(value) {
    return Array.isArray(value) && value.length >= 4 && isIndex(value[0]) && typeof value[1] === 'string' &&
        value.slice(2).every(Number.isFinite);
}

function isChosen(value) {
    return Array.isArray(value) && value.length === 3 && isIndex(value[0]) && typeof value[1] === 'string' && isIndex(value[2]);
}

export function isBackgroundState(value) {
    return Array.isArray(value) && value.length === 3 && Number.isFinite(value[0]) &&
        (value[1] === 0 || isChosen(value[1])) && Array.isArray(value[2]);
}

function spritesByLayer(list) {
    const byLayer = new Map();
    for (const sprite of list.slice(0, MAX_SPRITES)) {
        if (!isSprite(sprite)) continue;
        const [index, ...rest] = sprite;
        if (!byLayer.has(index)) byLayer.set(index, []);
        byLayer.get(index).push(rest);
    }
    return byLayer;
}

function slide(now, then, slides, alpha) {
    if (!then || then[0] !== now[0] || !(alpha > 0)) return now;
    const out = now.slice();
    for (let i = 1; i <= slides && i < now.length; i++) {
        const a = now[i];
        const b = then[i];
        if (Number.isFinite(b) && Math.abs(b - a) <= TELEPORT_DISTANCE) out[i] = a + (b - a) * alpha;
    }
    return out;
}

export class BackgroundMirror {
    constructor(game) {
        this.game = game;
        this.now = null;
        this._nowFor = null;
        this._background = null;
        this._chosen = null;
    }

    apply(state) {
        if (!isBackgroundState(state)) return;
        this.now = state;
        this._nowFor = this.game.background;
    }

    show(next = null, alpha = 0, since = 0) {
        const background = this.game.background;
        if (background !== this._background) {
            // a new background waits for the host's word on it
            this._background = background;
            this._chosen = null;
        }
        const now = this._nowFor === background ? this.now : null;
        if (!now || typeof background?.followScroll !== 'function') return;
        const then = alpha > 0 && isBackgroundState(next) ? next : null;
        const [scrolled, chosen, sprites] = now;
        this._choose(background, chosen);
        const to = then ? scrolled + (then[0] - scrolled) * alpha : scrolled;
        background.followScroll(to, (layer) => this._hide(background, layer));
        this._hide(background);
        this._showSprites(background, sprites, then ? then[2] : null, alpha, since);
    }

    _choose(background, chosen) {
        if (this._chosen || !isChosen(chosen)) return;
        const [index, key, segments] = chosen;
        this._chosen = { index, key, segments, inLayer: false };
        background._oneShotTriggered = true;
        background.oneShot = { index, key, segments };
    }

    // A hidden Zabby goes into its layer at the same picture as on the host's game.
    _hide(background, layer = null) {
        const chosen = this._chosen;
        if (!chosen || chosen.inLayer) return;
        const carrier = background.backgroundLayers?.[chosen.index];
        if (!(carrier instanceof Layer)) return;
        if (layer && layer !== carrier) return;
        if ((carrier.segmentsPassed ?? 0) < chosen.segments) return;
        chosen.inLayer = true;
        if (carrier.forceOneShotKey(chosen.key)) carrier.scheduleOneShotInsert();
    }

    _showSprites(background, list, nextList, alpha, since) {
        const now = spritesByLayer(list);
        const then = nextList ? spritesByLayer(nextList) : new Map();
        (background.backgroundLayers ?? []).forEach((effect, index) => {
            const egg = eggOf(effect);
            if (!egg) return;
            const allowed = (sprites) => (sprites ?? []).filter((sprite) => egg.allows(effect, sprite[0]));
            const next = allowed(then.get(index));
            const sprites = allowed(now.get(index)).map((sprite, i) => slide(sprite, next[i], egg.slides, alpha));
            egg.show(effect, sprites, { since, chosen: this._chosen?.index === index });
        });
    }
}
