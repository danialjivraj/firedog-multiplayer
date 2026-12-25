// The other player's Firedog: a Player, so it draws like one, but it runs none of a Player's logic.
// Its values come through a SnapshotBuffer. Nothing here moves it, so the shared camera's drift
// skips it and a reset keeps it.

import { Player, spawnFireballs } from '../entities/player.js';
import { PlayerState, getDt } from '../config/constants.js';
import { getSkinElement, getCosmeticElement } from '../config/skinsAndCosmetics.js';
import { Splash } from '../animations/particles.js';
import {
    PARTICLE_SPAWN_INTERVAL_MS,
    spawnBubble,
    spawnDashFireArc,
    spawnDashGhost,
    spawnDust,
    spawnFire,
    spawnIceCrystal,
} from '../entities/playerStates.js';
import { SnapshotBuffer } from './net/snapshotBuffer.js';
import { X_INDEX, Y_INDEX, applyFiredog } from './net/firedogSnapshot.js';
import { DEFAULT_SKIN_KEY, readLook } from './net/look.js';
import { FIREBALL_GONE_EVENT, FIREBALL_THROWN_EVENT, isLastingEvent, removeFireballCopies } from './fireballSync.js';
import { PartnerSounds } from './partnerSounds.js';

// As in the Dashing state (playerStates.js).
const DASH_FIRE_INTERVAL_MS = 16;

export class RemoteFiredog extends Player {
    constructor(game, { name = null, seat = 1, look = '', buffer = null } = {}) {
        super(game);
        this.isRemote = true;
        this.displayName = name;
        this.seat = seat;
        this.appearance = readLook(look);
        this.buffer = buffer ?? new SnapshotBuffer({ lerpIndices: [X_INDEX, Y_INDEX], keepEvent: isLastingEvent });
        this.hasSnapshot = false;
        // a new number each time the other game makes a new Firedog (a restart)
        this.spawn = null;
        this._shown = null;

        this.currentState = this.states[PlayerState.SITTING];
        this.frameY = 5; // sitting, as Sitting.enter() would set it (that is not run here)
        this.maxFrame = 4;

        this._trailTimer = 0;
        this._dashFireTimer = 0;
        this._cosmeticLayers = null;
        this.partnerSounds = new PartnerSounds(game);
    }

    receive(message) {
        this.buffer.push(message);
    }

    update(_input, _deltaTime) {
        const sample = this.buffer.sample();
        if (!sample) return;

        const before = this.currentState;
        applyFiredog(this, sample.values);
        this._shown = sample.values;
        this.hasSnapshot = true;
        if (sample.spawn !== undefined) this.spawn = sample.spawn;

        for (const event of sample.events) this.playEvent(event);
        this.leaveTrails(before);
        this.emitStatusParticles(getDt(this.game));
        this.partnerSounds.hear(this);
    }

    settle() {
        if (this._shown) applyFiredog(this, this._shown);
    }

    draw(context) {
        if (!this.hasSnapshot) return;
        super.draw(context);
    }

    getCurrentSkinKey() {
        return this.appearance.skinKey;
    }

    getCurrentSkinImage() {
        return getSkinElement(this.appearance.skinKey) ?? getSkinElement(DEFAULT_SKIN_KEY);
    }

    getCurrentCosmeticImagesInOrder() {
        if (!this._cosmeticLayers) {
            this._cosmeticLayers = this.appearance.cosmetics
                .map(({ slot, key, hueDeg }) => ({ slot, key, hueDeg, img: getCosmeticElement(slot, key) }))
                .filter((layer) => layer.img);
        }
        return this._cosmeticLayers;
    }

    playEvent(event) {
        if (!Array.isArray(event)) return;
        const [type, ...args] = event;
        if (type === FIREBALL_THROWN_EVENT) {
            const [x, y, right, red, shot] = args;
            if (typeof x !== 'number' || typeof y !== 'number') return;
            spawnFireballs(this.game, this, x, y, right ? 'right' : 'left', !!red, Number.isInteger(shot) ? shot : null);
            this.partnerSounds.fireball(this, !!red);
        } else if (type === FIREBALL_GONE_EVENT) {
            const [shot, mask] = args;
            removeFireballCopies(this.game, this, shot, mask);
        } else if (type === 'bark') {
            this.game.input?.bark?.(this);
        }
    }

    leaveTrails(before) {
        const game = this.game;
        const dt = getDt(game);
        const state = this.currentState;
        const is = (index) => state === this.states[index];

        if (state !== before) {
            this._trailTimer = 0;
            this._dashFireTimer = 0;
            if (before === this.states[PlayerState.DIVING] && this.onGround()) {
                const count = this.isBluePotionActive ? 90 : 30;
                for (let i = 0; i < count; i++) {
                    game.particles.push(new Splash(game, this.x + this.width * -0.1, this.y, this));
                }
            }
            if (is(PlayerState.DASHING)) {
                this.dashGhostTimer = 0;
                spawnDashGhost(game, this);
            }
        }

        if (is(PlayerState.DASHING)) {
            this.dashGhostTimer += dt;
            while (this.dashGhostTimer >= this.dashGhostInterval) {
                this.dashGhostTimer -= this.dashGhostInterval;
                spawnDashGhost(game, this);
            }
            const count = this.isBluePotionActive ? 4 : 2;
            this._dashFireTimer += dt;
            while (this._dashFireTimer >= DASH_FIRE_INTERVAL_MS) {
                this._dashFireTimer -= DASH_FIRE_INTERVAL_MS;
                spawnDashFireArc(game, this, count);
                if (Math.random() < 0.35) spawnDashFireArc(game, this, count);
            }
            return;
        }

        const trail = this._trailFor(state);
        if (!trail) return;
        this._trailTimer += dt;
        while (this._trailTimer >= PARTICLE_SPAWN_INTERVAL_MS) {
            this._trailTimer -= PARTICLE_SPAWN_INTERVAL_MS;
            trail();
        }
    }

    _trailFor(state) {
        const game = this.game;
        const s = this.states;
        if (state === s[PlayerState.RUNNING]) {
            return this.isSlowed
                ? () => spawnIceCrystal(game, this.x + this.width * 0.6 + 13, this.y + this.height)
                : () => spawnDust(game, this.x + this.width * 0.6, this.y + this.height);
        }
        if ((state === s[PlayerState.JUMPING] || state === s[PlayerState.FALLING]) && this.isUnderwater) {
            return () => spawnBubble(game, this.x + this.width * 0.8, this.y + this.height);
        }
        if (state === s[PlayerState.ROLLING] && !game.cabin?.isFullyVisible) {
            return () => spawnFire(game, this.x + this.width * 0.5, this.y + this.height * 0.5, this);
        }
        if (state === s[PlayerState.DIVING]) {
            return () => spawnFire(game, this.x + this.width * 0.5, this.y + this.height * 0.5, this);
        }
        return null;
    }
}
