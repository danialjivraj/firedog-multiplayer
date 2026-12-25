// The other player's Firedog, heard quieter (PARTNER_VOLUME) from what this screen shows of it:
// no sound crosses the network, so what is heard always matches what is seen. Copies of the audio
// elements are used, so it never cuts off this player's own. A loop stops within LOOP_HOLD_MS
// once nothing renews it.

import { PlayerState } from '../config/constants.js';

export const PARTNER_VOLUME = 0.6;
export const LOOP_HOLD_MS = 250;

const ROLL_SOUNDS = ['rollingSFX', 'rollingUnderwaterSFX'];

export class PartnerSounds {
    constructor(game) {
        this.game = game;
        this._copies = new Map();
        this._loops = new Map();
        this._stopped = new Set();
        this._seen = null;
        this._fell = false;
    }

    _handler() {
        return this.game?.audioHandler?.firedogSFX ?? null;
    }

    _copyOf(name) {
        if (this._copies.has(name)) return this._copies.get(name);
        const original = this._handler()?.sounds?.[name] ?? null;
        let copy = null;
        try {
            copy = typeof original?.cloneNode === 'function' ? original.cloneNode(true) : null;
        } catch {
            copy = null;
        }
        this._copies.set(name, copy);
        return copy;
    }

    _ready(name) {
        const copy = this._copyOf(name);
        if (!copy) return null;
        const handler = this._handler();
        const saved = handler?._state?.[name]?.originalVolume;
        const volume = typeof saved === 'number' ? saved : handler?.sounds?.[name]?.volume;
        copy.volume = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume * PARTNER_VOLUME)) : 0;
        return copy;
    }

    _start(name, copy, loop) {
        this._stopped.delete(name);
        copy.loop = loop;
        try {
            copy.currentTime = 0;
            const playing = copy.play();
            if (playing && typeof playing.catch === 'function') {
                playing.catch(() => {
                    // as AudioHandler.playSound: Chromium can leave an element unable to play after a quick play/pause
                    if (!this._stopped.has(name) && typeof copy.load === 'function') copy.load();
                });
            }
        } catch {
        }
    }

    play(name) {
        const copy = this._ready(name);
        if (copy) this._start(name, copy, false);
    }

    keepLooping(name) {
        const copy = this._ready(name);
        if (!copy) return;
        if (!this._loops.has(name) || copy.paused) this._start(name, copy, true);
        clearTimeout(this._loops.get(name));
        this._loops.set(name, setTimeout(() => this.stop(name), LOOP_HOLD_MS));
    }

    isLooping(name) {
        return this._loops.has(name);
    }

    stop(name) {
        clearTimeout(this._loops.get(name));
        this._loops.delete(name);
        const copy = this._copies.get(name);
        if (!copy) return;
        this._stopped.add(name);
        try {
            copy.pause();
            copy.currentTime = 0;
        } catch {
        }
    }

    stopAll() {
        for (const name of [...this._copies.keys()]) this.stop(name);
        this._seen = null;
        this._fell = false;
    }

    hear(firedog) {
        const state = firedog.currentState;
        const states = firedog.states ?? [];
        const is = (index) => state === states[index];
        const now = {
            spawn: firedog.spawn ?? null,
            state,
            lives: firedog.lives,
            dashing: !!firedog.isDashing,
            dashCharges: firedog.dashCharges,
            invisible: !!firedog.isInvisible,
            frozen: !!firedog.isFrozen,
        };
        const was = this._seen && this._seen.spawn === now.spawn ? this._seen : null;
        this._seen = now;

        if (is(PlayerState.ROLLING) || is(PlayerState.DIVING)) {
            const name = firedog.isUnderwater ? 'rollingUnderwaterSFX' : 'rollingSFX';
            this.keepLooping(name);
            for (const other of ROLL_SOUNDS) if (other !== name && this.isLooping(other)) this.stop(other);
        } else {
            for (const name of ROLL_SOUNDS) if (this.isLooping(name)) this.stop(name);
        }

        if (!was) {
            this._fell = is(PlayerState.DYING) && !!firedog.onGround?.();
            return;
        }

        if (state !== was.state) {
            if (was.state === states[PlayerState.DIVING] && firedog.onGround?.()) this.play('divingSFX');
            if (is(PlayerState.STUNNED)) this.play('stunnedSound');
            if (is(PlayerState.DYING)) this._fell = false;
        }
        if (is(PlayerState.DYING) && !this._fell && firedog.onGround?.()) {
            this._fell = true;
            this.play('deathFall');
        }
        if (Number.isFinite(now.lives) && Number.isFinite(was.lives) && now.lives < was.lives) this.play('gettingHit');
        // a charge spent while still dashing: the moment between two dashes can fall between snapshots
        const spent = Number.isFinite(now.dashCharges) && Number.isFinite(was.dashCharges) && now.dashCharges < was.dashCharges;
        if (now.dashing && (!was.dashing || spent)) this.play(now.dashCharges === 0 ? 'dash2' : 'dash1');
        if (now.invisible !== was.invisible) this.play(now.invisible ? 'invisibleInSFX' : 'invisibleOutSFX');
        if (now.frozen && !was.frozen) this.play('frozenSound');
    }

    fireball(firedog, red) {
        const underwater = !!firedog.isUnderwater;
        this.play(underwater
            ? (red ? 'fireballUnderwaterRedPotionSFX' : 'fireballUnderwaterSFX')
            : (red ? 'fireballRedPotionActiveSFX' : 'fireballSFX'));
    }

    bark() {
        this.play('barkSound');
    }
}
