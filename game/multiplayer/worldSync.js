// One world for both players. The host runs it and sends it with each Firedog snapshot (HostWorld);
// the guest shows copies that run none of their own logic, sliding between messages (GuestWorld).
// Each game decides what its own Firedog hits: the guest reports it, and shows it on top until the
// host's world includes it. The host decides who gets an item. Wire format (net/protocol.js):
//
// host -> guest 'w': t, q count, k 1 = holds everything, n sh u r l the world (WorldEncoder), c coins,
//   a last report applied, rr the same while a later one is missing, g [[item id, 1 given / 0 not]],
//   fx effects, s sounds, p [speed, distance, time], b boss (bossSync.js), bg background
//   (backgroundSync.js), bp blue potion, pn potions so far (with k), ck [ms] clock shifts,
//   f pause, game over and run (coopFlow.js)
// guest -> host 'h': q count, h [[id, lives lost, 1 if gone]], c coins gained, k [item ids asked for],
//   fx, s, w 1 = hit Elyvorg's wheel, bp, ck, rs 1 = asks for everything, n pa d the run (coopFlow.js)
//
// The host applies reports in order, each once. Effects go in last, in the room the rest leaves.

import { WorldDecoder, WorldEncoder, entryFields, roundNumber } from './net/worldCodec.js';
import { worldClasses } from './net/worldClasses.js';
import { WorldRefs } from './net/worldRefs.js';
import { TELEPORT_DISTANCE } from './net/snapshotBuffer.js';
import { SILENT_AUDIO, SoundTap } from './worldSounds.js';
import { BossMirror, bossStateOf } from './bossSync.js';
import { BackgroundMirror, backgroundStateOf } from './backgroundSync.js';
import { TunnelVision } from '../animations/tunnelVision.js';
import { DamageIndicator } from '../animations/damageIndicator.js';
import { InkSplash } from '../animations/ink.js';
import { REPORT_MAX_LENGTH, WORLD_MAX_LENGTH } from './net/protocol.js';

export const WORLD_LISTS = Object.freeze({ e: 'enemies', u: 'powerUps', d: 'powerDowns' });
export const EFFECT_LISTS = Object.freeze({ c: 'collisions', f: 'floatingMessages' });
const SCREEN_EFFECTS = [TunnelVision, DamageIndicator, InkSplash];
export const MAX_EFFECTS_PER_MESSAGE = 24;
// Room kept for what goes in after the effects (coopFlow.js's f).
export const SIZE_MARGIN = 2048;
const MAX_CLOCK_SHIFTS = 8;
// Far more than a guest can reach while its connection comes back.
export const ANSWERS_KEPT = 200;
// An rr is acted on once; again only if the host still says it this long after the last re-send.
export const RESEND_AGAIN_MS = 1000;
// A clock change this far off the time between messages is a jump (a tank): shown at once, not slid.
export const CLOCK_JUMP_MS = 1000;
// About two seconds, in case the ask or its answer was lost.
export const ASK_AGAIN_AFTER = 40;

const WORLD_TOKEN = /^w(\d+)$/;
const arrayOf = (value) => (Array.isArray(value) ? value : []);

// As the server counts it.
export function jsonLength(value) {
    try {
        return JSON.stringify(value)?.length ?? 0;
    } catch {
        return Infinity;
    }
}

// Takes out what is only for show (effects, then sounds) until it fits. Whether it fits now.
export function fitMessage(message, fits) {
    for (const extra of ['fx', 's']) {
        if (fits(message)) return true;
        delete message[extra];
    }
    return fits(message);
}

function paceOf(now, was, since) {
    if (typeof now !== 'number' || typeof was !== 'number' || Math.abs(now - was) > TELEPORT_DISTANCE) return 0;
    return (now - was) / since;
}
const isScreenEffect = (object) => SCREEN_EFFECTS.some((Type) => object instanceof Type);

function worldListsOf(game) {
    const lists = {};
    for (const [key, name] of Object.entries(WORLD_LISTS)) lists[key] = game[name] ?? [];
    return lists;
}

// A copied effect sees no enemies or items, keeps its coins to itself and plays no sound.
function effectsView(game) {
    const view = Object.create(game);
    for (const name of [...Object.values(WORLD_LISTS), ...Object.values(EFFECT_LISTS)]) view[name] = [];
    view.audioHandler = SILENT_AUDIO;
    return view;
}

function clearView(view) {
    for (const name of [...Object.values(WORLD_LISTS), ...Object.values(EFFECT_LISTS)]) view[name].length = 0;
    delete view.coins;
}

class EffectsMade {
    constructor(game) {
        this.game = game;
        this._known = new WeakSet();
        for (const name of Object.values(EFFECT_LISTS)) {
            for (const effect of game[name] ?? []) this._known.add(effect);
        }
    }

    know(effect) {
        this._known.add(effect);
    }

    take() {
        let lists = null;
        let count = 0;
        for (const [key, name] of Object.entries(EFFECT_LISTS)) {
            for (const effect of this.game[name] ?? []) {
                if (!effect || typeof effect !== 'object' || this._known.has(effect)) continue;
                this._known.add(effect);
                if (isScreenEffect(effect) || count >= MAX_EFFECTS_PER_MESSAGE) continue;
                ((lists ??= {})[key] ??= []).push(effect);
                count++;
            }
        }
        return lists;
    }
}

// A copy that throws (a field it needs never came) is put aside instead of stopping the game loop.
// Draws run between save() and restore(), so a half-done draw leaves the canvas as it was.
export class CopyGuard {
    constructor() {
        this.failed = new Map();
    }

    guard(copy, methods, { drop = false } = {}) {
        const guard = this;
        for (const method of methods) {
            const run = copy?.[method];
            if (typeof run !== 'function') continue;
            const guarded = method === 'draw'
                ? function draw(context, ...rest) {
                    if (this._netBroken) return undefined;
                    const canvas = typeof context?.save === 'function' && typeof context.restore === 'function';
                    if (canvas) context.save();
                    try {
                        return run.call(this, context, ...rest);
                    } catch (error) {
                        guard._failed(this, method, error, drop);
                        return undefined;
                    } finally {
                        if (canvas) context.restore();
                    }
                }
                : function guardedMethod(...args) {
                    if (this._netBroken) return undefined;
                    try {
                        return run.apply(this, args);
                    } catch (error) {
                        guard._failed(this, method, error, drop);
                        return undefined;
                    }
                };
            // not enumerable: never sent, nor cleared by a refill
            Object.defineProperty(copy, method, { value: guarded, writable: true, configurable: true, enumerable: false });
        }
        return copy;
    }

    _failed(copy, method, error, drop) {
        copy._netBroken = true;
        if (drop) copy.markedForDeletion = true;
        const name = `${copy.constructor?.name ?? 'Object'}.${method}`;
        if (this.failed.has(name)) return;
        this.failed.set(name, error);
        console.error(`Online co-op: a copy of ${name} from the other game failed, and was put aside.`, error);
    }
}

class WorldSide {
    constructor(game, { registry = worldClasses() } = {}) {
        this.game = game;
        this.registry = registry;
        this.refs = new WorldRefs(game);
        this.effects = new EffectsMade(game);
        this.view = effectsView(game);
        this.sounds = new SoundTap(game.audioHandler);
        // the other side's copy has no such field (see worldCodec.js)
        this.functionFields = new Set();
        this.copies = new CopyGuard();
    }

    stop() {
        this.stopSharingSounds();
    }

    stopSharingSounds() {
        this.sounds.stop();
    }

    shareBluePotion() {
        this._bluePotion = true;
    }

    shareClockShift(_ms) {}

    _takeSharedPotion() {
        const shared = !!this._bluePotion;
        this._bluePotion = false;
        return shared;
    }

    _drinkSharedPotion() {
        const game = this.game;
        if (game.gameOver) return;
        game.player?.takeBluePotion?.();
    }

    worldIdOf(_object) {
        return undefined;
    }

    worldObject(_id) {
        return null;
    }

    _encodeEffects(lists, room = Infinity) {
        this.refs.refresh();
        const refOf = (value) => {
            const ref = this.refs.refOf(value);
            if (ref !== undefined) return ref;
            const id = this.worldIdOf(value);
            return id !== undefined ? `w${id}` : undefined;
        };
        const encode = (some) => WorldEncoder.once(this.registry, some, { refOf, functionFields: this.functionFields });
        const all = encode(lists);
        if (jsonLength(all) <= room) return all;

        const kept = {};
        let used = 0;
        for (const [key, list] of Object.entries(lists)) {
            for (const effect of list) {
                const size = jsonLength(encode({ [key]: [effect] }));
                if (used + size > room) continue;
                used += size;
                (kept[key] ??= []).push(effect);
            }
        }
        if (!used) return null;
        const some = encode(kept);
        return jsonLength(some) <= room ? some : null;
    }

    _receiveEffects(encoded) {
        if (!encoded || typeof encoded !== 'object') return;
        const resolveRef = (token) => {
            if (token === 'game') return this.view;
            const world = typeof token === 'string' ? WORLD_TOKEN.exec(token) : null;
            if (world) return this.worldObject(Number(world[1]));
            return this.refs.resolve(token);
        };
        this.refs.refresh();
        const decoder = new WorldDecoder(this.registry, { resolveRef });
        try {
            decoder.apply({ n: encoded.n, l: encoded.l, sh: encoded.sh });
        } catch (error) {
            console.error(error);
            return;
        }
        for (const [key, name] of Object.entries(EFFECT_LISTS)) {
            for (const effect of decoder.lists[key] ?? []) {
                if (isScreenEffect(effect)) continue;
                this.effects.know(effect);
                this.copies.guard(effect, ['update', 'draw'], { drop: true });
                this.game[name]?.push(effect);
            }
        }
    }
}

export class HostWorld extends WorldSide {
    constructor(game, options = {}) {
        super(game, options);
        this.encoder = new WorldEncoder(this.registry, { refOf: this.refs.refOf, functionFields: this.functionFields });
        this.count = 0;
        this.applied = 0;
        this.missing = false;
        this.grants = [];
        this.answered = new Map();
        this.potions = 0;
        this.clockShifts = [];
        this._fullNext = true;
    }

    worldIdOf(object) {
        return this.encoder.sentIdOf(object);
    }

    shareClockShift(ms) {
        this.clockShifts.push(ms);
    }

    worldObject(id) {
        return this._index().get(id)?.object ?? null;
    }

    resync() {
        this.encoder.reset();
        this._fullNext = true;
    }

    message(t) {
        const game = this.game;
        clearView(this.view);
        this.refs.refresh();
        const part = this.encoder.encode(worldListsOf(game));
        const message = { t, q: ++this.count, a: this.applied, c: game.coins, p: progressOf(game) };
        if (this.missing) message.rr = this.applied;
        const full = this._fullNext;
        if (full) {
            message.k = 1;
            this._fullNext = false;
        }
        if (part.n.length) message.n = part.n;
        if (part.sh) message.sh = part.sh;
        if (part.u.length) message.u = part.u;
        if (part.r.length) message.r = part.r;
        if (part.l) message.l = part.l;
        if (full) {
            this.grants.length = 0;
            if (this.answered.size) message.g = [...this.answered];
        } else if (this.grants.length) {
            message.g = this.grants.splice(0);
        }
        if (this._takeSharedPotion()) {
            message.bp = 1;
            this.potions++;
        }
        if (full) message.pn = this.potions;
        if (this.clockShifts.length) message.ck = this.clockShifts.splice(0);
        const boss = bossStateOf(game, (object) => this.encoder.sentIdOf(object));
        if (boss) message.b = boss;
        const background = backgroundStateOf(game.background);
        if (background) message.bg = background;
        const sounds = this.sounds.take();
        if (sounds) message.s = sounds;
        const effects = this.effects.take();
        const fx = effects && this._encodeEffects(effects, WORLD_MAX_LENGTH - SIZE_MARGIN - jsonLength(message));
        if (fx) message.fx = fx;
        return message;
    }

    receive(report) {
        if (!report || typeof report !== 'object') return;
        const game = this.game;
        if (report.rs) this.resync();
        if (Number.isInteger(report.q)) {
            if (report.q <= this.applied) return;
            if (report.q > this.applied + 1) {
                this.missing = true;
                return;
            }
            this.applied = report.q;
            this.missing = false;
        }

        const index = this._index();
        for (const hit of arrayOf(report.h)) {
            if (!Array.isArray(hit)) continue;
            const [id, livesLost, gone] = hit;
            const target = index.get(id)?.object;
            if (!target) continue;
            if (Number.isFinite(livesLost) && typeof target.lives === 'number') {
                // lives gained: the guest healed N'Tharax at his barrier
                target.lives = livesLost < 0
                    ? Math.max(target.lives, Math.min(target.lives - livesLost, healCapOf(target)))
                    : target.lives - livesLost;
            }
            if (gone) target.markedForDeletion = true;
        }
        if (Number.isFinite(report.c)) game.coins += report.c;
        // elyvorg.js reads the wheel hit off the Firedog that hit it: here, its puppet
        if (report.w === 1) {
            for (const player of game.players ?? []) {
                if (player && player !== game.player) player.resetElectricWheelCounters = true;
            }
        }
        for (const id of arrayOf(report.k)) {
            const found = index.get(id);
            const free = !!found && found.isItem && !found.object.markedForDeletion;
            if (free) found.object.markedForDeletion = true;
            this.grants.push([id, free ? 1 : 0]);
            this.answered.delete(id);
            this.answered.set(id, free ? 1 : 0);
            if (this.answered.size > ANSWERS_KEPT) this.answered.delete(this.answered.keys().next().value);
        }
        if (report.bp === 1) this._drinkSharedPotion();
        // as in singleplayer, no tank counts once the game is over
        for (const ms of game.gameOver ? [] : clockShiftsOf(report.ck)) {
            game.time += ms;
            game.flashClock?.(ms);
        }
        if (report.fx) this._receiveEffects(report.fx);
        if (report.s) this.sounds.play(report.s);
    }

    _index() {
        const index = new Map();
        for (const [key, name] of Object.entries(WORLD_LISTS)) {
            for (const object of this.game[name] ?? []) {
                const id = this.encoder.sentIdOf(object);
                if (id !== undefined) index.set(id, { object, isItem: key !== 'e' });
            }
        }
        return index;
    }
}

function healCapOf(enemy) {
    if (!Number.isFinite(enemy.maxLives)) return Infinity;
    const over = Number.isFinite(enemy.overhealPercent) ? enemy.overhealPercent : 0;
    return enemy.maxLives * (1 + over);
}

function progressOf(game) {
    const number = (value) => (Number.isFinite(value) ? value : 0);
    return [
        roundNumber(number(game.speed)),
        roundNumber(number(game.background?.totalDistanceTraveled)),
        Math.round(number(game.time)),
    ];
}

function clockShiftsOf(value) {
    return arrayOf(value).filter((ms) => Number.isFinite(ms) && ms !== 0).slice(0, MAX_CLOCK_SHIFTS);
}

function isProgress(value) {
    return Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
}

class Report {
    constructor(count) {
        this.count = count;
        this.hits = new Map();
        this.coins = 0;
        this.claims = [];
        this.wheel = false;
        this.clockShifts = [];
    }

    get clock() {
        return this.clockShifts.reduce((sum, ms) => sum + ms, 0);
    }

    hit(id) {
        let hit = this.hits.get(id);
        if (!hit) this.hits.set(id, (hit = { livesLost: 0, gone: false }));
        return hit;
    }

    get isEmpty() {
        return !this.coins && !this.claims.length && !this.wheel && !this.clockShifts.length &&
            [...this.hits.values()].every((hit) => !hit.livesLost && !hit.gone);
    }
}

export class GuestWorld extends WorldSide {
    constructor(game, { playhead = () => null, ...options } = {}) {
        super(game, options);
        this.playhead = playhead;
        this.decoder = new WorldDecoder(this.registry, { resolveRef: this.refs.resolve });

        this.queue = [];
        this.lastCount = null;
        this.newest = null;
        this.waitingForAll = true;
        this.askForAll = false;
        this.sinceAsked = null;
        this.shownAt = null;

        this.host = new Map();
        this.hostCoins = game.coins ?? 0;
        this.current = new Report(1);
        this.pending = [];
        this.acked = 0;
        this.resends = [];
        this._askedAgain = null;
        this.hostPotions = 0;
        this.taken = new Set();
        this.claims = new Map();

        this.progress = null;
        this.boss = new BossMirror(game);
        this.background = new BackgroundMirror(game);
        this.shown = new Map();
        this.shownCoins = game.coins ?? 0;
        this.from = new Map();
        this.pace = new Map();
        this._fieldsCache = { message: null, fields: null, leaving: null };
    }

    worldIdOf(object) {
        return this.decoder.idOf(object);
    }

    shareClockShift(ms) {
        this.current.clockShifts.push(ms);
    }

    get speed() {
        return this.progress ? this.progress[0] : null;
    }

    worldObject(id) {
        return this.decoder.objects.get(id) ?? null;
    }

    receive(message) {
        if (!message || typeof message.t !== 'number' || !Number.isFinite(message.t)) return;
        if (this.newest === null || message.t > this.newest) this.newest = message.t;
        if (Number.isInteger(message.a)) this.acked = Math.max(this.acked, message.a);
        if (Number.isInteger(message.rr)) this._hostMissing(message.rr, message.t);
        if (message.bp === 1) this.hostPotions++;
        if (message.k && Number.isInteger(message.pn) && message.pn > this.hostPotions) {
            this.hostPotions = message.pn;
            this._drinkSharedPotion();
        }

        for (const grant of arrayOf(message.g)) {
            if (!Array.isArray(grant)) continue;
            const [id, given] = grant;
            const apply = this.claims.get(id);
            if (!apply) continue;
            this.claims.delete(id);
            if (!given) continue;
            try { apply(); } catch (error) { console.error(error); }
        }

        const count = message.q;
        const lost = this.lastCount !== null && count !== this.lastCount + 1;
        this.lastCount = count;
        if (message.k) {
            this.waitingForAll = false;
            this.askForAll = false;
            this.sinceAsked = null;
        } else if (lost || this.waitingForAll) {
            this._needAll();
            if (message.bp === 1) this._drinkSharedPotion();
            return;
        }
        this.queue.push(message);
    }

    update(deltaTime) {
        clearView(this.view);
        this._collect();
        const time = this.playhead();
        if (typeof time === 'number') {
            while (this.queue.length && this.queue[0].t <= time) this._apply(this.queue.shift());
        }
        if (this.decoder.missing) {
            this.decoder.missing = 0;
            this._needAll();
        }
        this._show(time);
        this._influence(deltaTime);
    }

    // The host's black holes and gusts pull this Firedog through the copies, as shown.
    _influence(deltaTime) {
        const player = this.game.player;
        if (!player || !Number.isFinite(deltaTime) || deltaTime <= 0) return;
        for (const name of Object.values(WORLD_LISTS)) {
            for (const copy of this.game[name] ?? []) {
                if (typeof copy?.influencePlayer !== 'function') continue;
                try {
                    copy.influencePlayer(player, deltaTime);
                } catch (error) {
                    console.error(error);
                }
            }
        }
    }

    _needAll() {
        this.waitingForAll = true;
        if (this.askForAll) return;
        if (this.sinceAsked !== null && ++this.sinceAsked < ASK_AGAIN_AFTER) return;
        this.askForAll = true;
    }

    claim(item, apply) {
        const id = this.decoder.idOf(item);
        if (id === undefined) {
            apply();
            return;
        }
        if (this.taken.has(id)) return;
        this.taken.add(id);
        this.claims.set(id, apply);
        this.current.claims.push(id);
    }

    report() {
        const report = this.current;
        const effects = this.effects.take();
        const sounds = this.sounds.take();
        const potion = this._takeSharedPotion();
        if (report.isEmpty && !effects && !sounds && !this.askForAll && !potion) return null;

        const message = { q: report.count };
        const hits = [...report.hits].filter(([, hit]) => hit.livesLost || hit.gone);
        if (hits.length) message.h = hits.map(([id, hit]) => [id, hit.livesLost, hit.gone ? 1 : 0]);
        if (report.coins) message.c = report.coins;
        if (report.claims.length) message.k = report.claims.slice();
        if (report.wheel) message.w = 1;
        if (report.clockShifts.length) message.ck = report.clockShifts.slice();
        if (potion) message.bp = 1;
        if (sounds) message.s = sounds;
        const fx = effects && this._encodeEffects(effects, REPORT_MAX_LENGTH - SIZE_MARGIN - jsonLength(message));
        if (fx) message.fx = fx;
        report.message = { ...message };
        delete report.message.s;
        delete report.message.fx;
        if (this.askForAll) {
            message.rs = 1;
            this.askForAll = false;
            this.sinceAsked = 0;
        }
        this.pending.push(report);
        this.current = new Report(report.count + 1);
        return message;
    }

    // Effects, sounds and asks are left out of a re-send: they would come too late.
    resendFrom(after) {
        this.resends = this.pending
            .filter((report) => report.count > after && report.message)
            .map((report) => ({ ...report.message }));
    }

    nextResends(max) {
        const next = this.resends.splice(0, max);
        if (next.length && !this.resends.length && this._askedAgain) this._askedAgain.t = this.newest ?? this._askedAgain.t;
        return next;
    }

    get resending() {
        return this.resends.length > 0;
    }

    _hostMissing(after, t) {
        if (this.resending) return;
        const last = this._askedAgain;
        if (last && last.after === after && t - last.t < RESEND_AGAIN_MS) return;
        this._askedAgain = { after, t };
        this.resendFrom(after);
    }

    stop() {
        super.stop();
        for (const name of Object.values(WORLD_LISTS)) {
            if (Array.isArray(this.game[name])) this.game[name].length = 0;
        }
        this.queue.length = 0;
        this.claims.clear();
        this.shown.clear();
        this.boss.stop();
    }

    _collect() {
        const report = this.current;
        for (const [copy, was] of this.shown) {
            const id = this.decoder.idOf(copy);
            if (id === undefined) continue;
            if (typeof copy.lives === 'number' && typeof was.lives === 'number' && copy.lives !== was.lives) {
                report.hit(id).livesLost += was.lives - copy.lives;
            }
            if (copy.markedForDeletion && !this.taken.has(id)) report.hit(id).gone = true;
        }
        const coins = this.game.coins;
        if (typeof coins === 'number' && coins !== this.shownCoins) report.coins += coins - this.shownCoins;
        const player = this.game.player;
        if (player?.resetElectricWheelCounters) {
            player.resetElectricWheelCounters = false;
            report.wheel = true;
        }
    }

    _apply(message) {
        let result;
        try {
            result = this.decoder.apply(message);
        } catch (error) {
            console.error(error);
            this.waitingForAll = true;
            this.askForAll = true;
            return;
        }
        // a copy that fails to draw must not tell the host it is gone
        for (const copy of result.added) this.copies.guard(copy, ['draw']);
        if (message.k) this.host.clear();
        for (const entry of arrayOf(message.n)) if (Array.isArray(entry)) this._noteHost(entry[0], entryFields(message, entry));
        for (const entry of arrayOf(message.u)) if (Array.isArray(entry)) this._noteHost(entry[0], entry[1]);
        for (const copy of result.removed) {
            const id = this.decoder.idOf(copy);
            this.host.delete(id);
            this.taken.delete(id);
            this.shown.delete(copy);
            this.from.delete(copy);
            this.pace.delete(copy);
        }
        if (Number.isFinite(message.c)) this.hostCoins = message.c;
        if (isProgress(message.p)) this.progress = message.p;
        if (message.b) this.boss.apply(message.b, (id) => this.decoder.objects.get(id) ?? null);
        this.background.apply(message.bg);
        if (Number.isInteger(message.a)) this.pending = this.pending.filter((report) => report.count > message.a);
        const since = Number.isFinite(this.shownAt) ? message.t - this.shownAt : 0;
        this.shownAt = message.t;
        for (const key of Object.keys(WORLD_LISTS)) {
            for (const copy of this.decoder.lists[key] ?? []) {
                const was = this.from.get(copy);
                if (was && since > 0) this.pace.set(copy, { x: paceOf(copy.x, was.x, since), y: paceOf(copy.y, was.y, since) });
                else this.pace.delete(copy);
                this.from.set(copy, { x: copy.x, y: copy.y });
            }
        }
        if (message.bp === 1) this._drinkSharedPotion();
        for (const ms of clockShiftsOf(message.ck)) this.game.flashClock?.(ms);
        if (message.fx) this._receiveEffects(message.fx);
        if (message.s) this.sounds.play(message.s);
    }

    _noteHost(id, fields) {
        if (!fields || typeof fields !== 'object') return;
        const hasLives = 'lives' in fields;
        const hasGone = 'markedForDeletion' in fields;
        if (!hasLives && !hasGone) return;
        const note = this.host.get(id) ?? { lives: undefined, gone: false };
        if (hasLives) note.lives = this.decoder.decodeValue(fields.lives);
        if (hasGone) note.gone = !!this.decoder.decodeValue(fields.markedForDeletion);
        this.host.set(id, note);
    }

    _show(time) {
        const game = this.game;
        const livesLost = new Map();
        const gone = new Set();
        let coins = 0;
        let clock = 0;
        for (const report of [...this.pending, this.current]) {
            for (const [id, hit] of report.hits) {
                livesLost.set(id, (livesLost.get(id) ?? 0) + hit.livesLost);
                if (hit.gone) gone.add(id);
            }
            coins += report.coins;
            clock += report.clock;
        }

        const next = this.queue[0];
        let alpha = 0;
        let nextFields = null;
        let leaving = null;
        let span = 0;
        if (next && typeof time === 'number' && this.shownAt !== null && next.t > this.shownAt) {
            span = next.t - this.shownAt;
            alpha = Math.max(0, Math.min(1, (time - this.shownAt) / span));
            nextFields = this._fieldsOf(next);
            leaving = this._fieldsCache.leaving;
        }

        this.shown.clear();
        for (const [key, name] of Object.entries(WORLD_LISTS)) {
            const list = game[name];
            if (!Array.isArray(list)) continue;
            list.length = 0;
            for (const copy of this.decoder.lists[key] ?? []) {
                const id = this.decoder.idOf(copy);
                const host = this.host.get(id);
                if (typeof host?.lives === 'number') copy.lives = host.lives - (livesLost.get(id) ?? 0);
                const dead = key === 'e' && copy.autoRemoveOnZeroLives && typeof copy.lives === 'number' && copy.lives <= 0;
                if (host?.gone || gone.has(id) || this.taken.has(id) || dead) {
                    copy.markedForDeletion = true;
                    continue;
                }
                copy.markedForDeletion = false;
                this._slide(copy, nextFields?.get(id), alpha, leaving?.has(id) ? span : 0);
                list.push(copy);
                this.shown.set(copy, { lives: copy.lives });
            }
        }

        game.coins = this.hostCoins + coins;
        this.shownCoins = game.coins;
        // the next message's clock has the shifts of the reports it says it applied
        let clockThen = clock;
        if (next && Number.isInteger(next.a)) {
            for (const report of this.pending) if (report.count <= next.a) clockThen -= report.clock;
        }
        this._showProgress(next, alpha, clock, clockThen);
        const since = typeof time === 'number' && this.shownAt !== null ? time - this.shownAt : 0;
        this.background.show(alpha > 0 ? next.bg : null, alpha, since);
    }

    _showProgress(next, alpha, clockNow = 0, clockThen = clockNow) {
        const now = this.progress;
        if (!now) return;
        const then = alpha > 0 && isProgress(next?.p) ? next.p : now;
        const game = this.game;
        if (game.background) game.background.totalDistanceTraveled = Math.round((now[1] + (then[1] - now[1]) * alpha) * 100) / 100;
        const from = now[2] + clockNow;
        const to = then[2] + clockThen;
        const span = then === now ? 0 : next.t - this.shownAt;
        const jumps = Math.abs((to - from) - span) > CLOCK_JUMP_MS;
        game.time = jumps ? from : from + (to - from) * alpha;
    }

    // A copy the next message removes keeps going as it went, rather than standing still until it goes.
    _slide(copy, nextFields, alpha, coast = 0) {
        const from = this.from.get(copy);
        if (!from) return;
        const pace = coast > 0 ? this.pace.get(copy) : null;
        for (const axis of ['x', 'y']) {
            const a = from[axis];
            if (typeof a !== 'number') continue;
            let b = a;
            if (nextFields && axis in nextFields) b = this.decoder.decodeValue(nextFields[axis]);
            else if (typeof pace?.[axis] === 'number') b = a + pace[axis] * coast;
            copy[axis] = typeof b === 'number' && Math.abs(b - a) <= TELEPORT_DISTANCE ? a + (b - a) * alpha : a;
        }
    }

    _fieldsOf(message) {
        if (this._fieldsCache.message === message) return this._fieldsCache.fields;
        const fields = new Map();
        for (const entry of arrayOf(message.n)) if (Array.isArray(entry)) fields.set(entry[0], entryFields(message, entry) ?? {});
        for (const entry of arrayOf(message.u)) if (Array.isArray(entry)) fields.set(entry[0], entry[1] ?? {});
        const leaving = new Set(arrayOf(message.r));
        for (const [id, entry] of fields) {
            if ('markedForDeletion' in entry && this.decoder.decodeValue(entry.markedForDeletion)) leaving.add(id);
        }
        this._fieldsCache = { message, fields, leaving };
        return fields;
    }
}
