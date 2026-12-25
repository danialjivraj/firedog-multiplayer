// The boss encounter as the host's game runs it, on the guest's game (the boss is a world copy).
// What the host's boss code does to every Firedog, the guest's game does to its own at the same turns.
//
// b in the host's world message: [boss id, flags (BOSS_FLAGS bits), world id of the boss (-1 none),
//   fight time (ms), the map's max distance, tint layers [[id, r, g, b, fade-in speed, colour speed]],
//   1 shaking, 1 distorted]

import { fadeInAndOut } from '../animations/fading.js';
import { FULL_ENERGY } from '../config/constants.js';
import { seatFiredogAfterBoss } from '../entities/enemies/core/enemyBase.js';
import { roundNumber } from './net/worldCodec.js';

export const BOSS_FLAGS = Object.freeze([
    'spawned', 'isVisible', 'talkToBoss', 'preFight', 'inFight', 'postFight', 'runAway',
    'dialogueBeforeOnce', 'dialogueAfterOnce', 'dialogueAfterLeaving',
    'startAfterDialogueWhenAnimEnds', 'progressComplete',
]);

const BATTLE_THEMES = Object.freeze({
    elyvorg: 'elyvorgBattleTheme',
    glacikal: 'glacikalBattleTheme',
    ntharax: 'ntharaxBattleTheme',
});

const bit = (name) => 1 << BOSS_FLAGS.indexOf(name);
const finite = (value, otherwise = 0) => (Number.isFinite(value) ? value : otherwise);

export function bossFlagsOf(state) {
    let flags = 0;
    for (const name of BOSS_FLAGS) if (state?.[name]) flags |= bit(name);
    return flags;
}

export function bossStateOf(game, idOf) {
    const manager = game.bossManager;
    const state = manager?.state;
    if (!state?.id) return null;
    const id = state.current ? idOf(state.current) : undefined;
    const layers = (state.screenEffect?.stack ?? []).map((layer) => {
        const rgb = Array.isArray(layer.rgb) ? layer.rgb : [0, 0, 0];
        return [String(layer.id), finite(rgb[0]), finite(rgb[1]), finite(rgb[2]),
            finite(layer.fadeInSpeed), finite(layer.colorLerpSpeed)];
    });
    return [
        String(state.id),
        bossFlagsOf(state),
        Number.isInteger(id) ? id : -1,
        Math.round(finite(manager.bossTime)),
        roundNumber(finite(game.maxDistance)),
        layers,
        game.shakeActive ? 1 : 0,
        game.distortionActive ? 1 : 0,
    ];
}

const isLayer = (layer) => Array.isArray(layer) && layer.length === 6 &&
    typeof layer[0] === 'string' && layer.slice(1).every(Number.isFinite);

export function isBossState(b) {
    return Array.isArray(b) && b.length === 8 &&
        typeof b[0] === 'string' && Number.isInteger(b[1]) && Number.isInteger(b[2]) &&
        Number.isFinite(b[3]) && Number.isFinite(b[4]) &&
        Array.isArray(b[5]) && b[5].every(isLayer);
}

export class BossMirror {
    constructor(game) {
        this.game = game;
        this.flags = null;
        this.shaking = false;
        this._breaksOf = null;
        this._breaks = 0;
    }

    apply(b, objectOf) {
        const game = this.game;
        const manager = game.bossManager;
        if (!manager || !isBossState(b)) return;
        const [id, flags, bossId, time, maxDistance, layers, shaking, distorted] = b;
        const state = manager.state;
        const was = this.flags ?? bossFlagsOf(state);

        state.id = id;
        state.map = game.currentMap;
        for (const name of BOSS_FLAGS) state[name] = (flags & bit(name)) !== 0;
        state.current = bossId >= 0 ? (objectOf(bossId) ?? null) : null;
        manager.bossTime = time;
        game.maxDistance = maxDistance;
        this.flags = flags;

        this._tint(layers);
        this._turns(was, flags, id);
        this._screen(shaking === 1, distorted === 1);
        this._barriers(state.current);
    }

    // A barrier broke on the host (EnemyBoss.letFiredogsHitAgain): this Firedog may hit the boss at once.
    _barriers(boss) {
        const breaks = Number.isInteger(boss?.barrierBreaks) ? boss.barrierBreaks : 0;
        if (boss && boss === this._breaksOf && breaks > this._breaks) this.game.player.bossCollisionTimer = 1000;
        this._breaksOf = boss;
        this._breaks = breaks;
    }

    _turns(was, now, id) {
        const game = this.game;
        const rose = (name) => !(was & bit(name)) && (now & bit(name)) !== 0;
        const fell = (name) => (was & bit(name)) !== 0 && !(now & bit(name));

        if (rose('preFight')) game.bossManager.preparePlayerForBossFight();

        if (rose('postFight')) game.player.energy = FULL_ENERGY;

        if (fell('inFight') && (now & bit('progressComplete'))) this._defeated(id);

        if (rose('dialogueAfterOnce')) {
            const player = game.player;
            player.setToStandingOnce = true;
            game.input.keys = [];
            game.collisions = [];
            game.behindPlayerParticles = [];
            player.isBlackHoleActive = false;
            player.blackHoleTimer = 0;
            player.blackHoleDuration = 0;
            seatFiredogAfterBoss(game, player);
        }

        if (fell('isVisible') && (was & bit('runAway'))) game.player.refreshSpeed?.();
    }

    _defeated(id) {
        const game = this.game;
        game.enterDuringBackgroundTransition = false;
        fadeInAndOut(game.canvas, 200, 600, 300, () => {
            game.enterDuringBackgroundTransition = true;
        });
        const theme = BATTLE_THEMES[id];
        if (theme) game.audioHandler.mapSoundtrack.fadeOutAndStop(theme);
        game.input.keys = [];
        game.stopShake();
        this.shaking = false;
        if (id === 'ntharax') {
            game.distortionActive = false;
            game.distortionEffect?.reset?.();
        }
    }

    stop() {
        if (this.flags === null) return;
        const game = this.game;
        const manager = game.bossManager;
        const theme = BATTLE_THEMES[manager?.state?.id];
        if (theme) game.audioHandler?.mapSoundtrack?.fadeOutAndStop?.(theme);
        if (this.shaking) game.stopShake();
        game.distortionActive = false;
        manager?.resetState();
        this.flags = null;
        this.shaking = false;
        this._breaksOf = null;
        this._breaks = 0;
    }

    _tint(layers) {
        const manager = this.game.bossManager;
        const wanted = new Map(layers.map((layer) => [layer[0], layer]));
        for (const layer of [...manager.state.screenEffect.stack]) {
            if (!wanted.has(layer.id)) manager.releaseScreenEffect(layer.id);
        }
        for (const [id, [, r, g, b, fadeInSpeed, colorLerpSpeed]] of wanted) {
            const have = manager.state.screenEffect.stack.find((layer) => layer.id === id);
            const same = have && Array.isArray(have.rgb) &&
                have.rgb[0] === r && have.rgb[1] === g && have.rgb[2] === b &&
                have.fadeInSpeed === fadeInSpeed && have.colorLerpSpeed === colorLerpSpeed;
            if (!same) manager.requestScreenEffect(id, { rgb: [r, g, b], fadeInSpeed, colorLerpSpeed });
        }
    }

    // A shake of this game's own (its Firedog hit) is left to end by itself.
    _screen(shaking, distorted) {
        const game = this.game;
        if (shaking && !game.shakeActive) {
            game.startShake(0);
            this.shaking = true;
        } else if (!shaking && this.shaking) {
            if (game.shakeActive && game.shakeDuration === 0) game.stopShake();
            this.shaking = false;
        }
        game.distortionActive = distorted;
    }
}
