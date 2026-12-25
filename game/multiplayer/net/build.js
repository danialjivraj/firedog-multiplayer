// This game's build: a fingerprint of the source of everything the shared game depends on (and the
// frozen values those modules export). A lobby only takes a guest whose build is the host's, as two
// games on different code would drift apart. Add any module the shared game depends on to BUILD_MODULES.

import { WORLD_MODULES } from './worldClasses.js';
import * as protocol from './protocol.js';
import * as firedogSnapshot from './firedogSnapshot.js';
import * as snapshotBuffer from './snapshotBuffer.js';
import * as worldCodec from './worldCodec.js';
import * as worldRefs from './worldRefs.js';
import * as player from '../../entities/player.js';
import * as playerStates from '../../entities/playerStates.js';
import * as playerCollision from '../../entities/playerCollision.js';
import * as enemyBase from '../../entities/enemies/core/enemyBase.js';
import * as enemyTypes from '../../entities/enemies/core/enemyTypes.js';
import * as enemyUtils from '../../entities/enemies/core/enemyUtils.js';
import * as projectiles from '../../entities/enemies/core/projectiles.js';
import * as bossManager from '../../entities/enemies/bosses/bossManager.js';
import * as constants from '../../config/constants.js';
import * as difficultySettings from '../../config/difficultySettings.js';
import * as enemySpawnConfig from '../../config/enemySpawnConfig.js';
import * as itemSpawnConfig from '../../config/itemSpawnConfig.js';
import * as worldSync from '../worldSync.js';
import * as coopFlow from '../coopFlow.js';
import * as bossSync from '../bossSync.js';
import * as remoteFiredog from '../remoteFiredog.js';
import * as fireballSync from '../fireballSync.js';
import * as sharedScroll from '../sharedScroll.js';
import * as targeting from '../targeting.js';
import * as partners from '../partners.js';
import * as worldSounds from '../worldSounds.js';
import * as backgroundSync from '../backgroundSync.js';
import * as background from '../../background/background.js';
import * as layers from '../../background/layers.js';
import * as maps from '../../background/maps.js';
import * as backgroundEffect from '../../background/effects/backgroundEffect.js';
import * as zabbyFlyBy from '../../background/effects/zabbyFlyBy.js';
import * as meteorBackground from '../../background/effects/meteorBackground.js';
import * as dragonSilhouette from '../../background/effects/dragonSilhouette.js';
import * as fish from '../../background/effects/fish.js';

export const BUILD_MODULES = Object.freeze([
    ...WORLD_MODULES,
    ['protocol', protocol],
    ['firedogSnapshot', firedogSnapshot],
    ['snapshotBuffer', snapshotBuffer],
    ['worldCodec', worldCodec],
    ['worldRefs', worldRefs],
    ['player', player],
    ['playerStates', playerStates],
    ['playerCollision', playerCollision],
    ['enemyBase', enemyBase],
    ['enemyTypes', enemyTypes],
    ['enemyUtils', enemyUtils],
    ['projectiles', projectiles],
    ['bossManager', bossManager],
    ['constants', constants],
    ['difficultySettings', difficultySettings],
    ['enemySpawnConfig', enemySpawnConfig],
    ['itemSpawnConfig', itemSpawnConfig],
    ['worldSync', worldSync],
    ['coopFlow', coopFlow],
    ['bossSync', bossSync],
    ['remoteFiredog', remoteFiredog],
    ['fireballSync', fireballSync],
    ['sharedScroll', sharedScroll],
    ['targeting', targeting],
    ['partners', partners],
    ['worldSounds', worldSounds],
    ['backgroundSync', backgroundSync],
    ['background', background],
    ['layers', layers],
    ['maps', maps],
    ['backgroundEffect', backgroundEffect],
    ['zabbyFlyBy', zabbyFlyBy],
    ['meteorBackground', meteorBackground],
    ['dragonSilhouette', dragonSilhouette],
    ['fish', fish],
]);

function textOf(value, depth = 0) {
    if (typeof value === 'function') return Function.prototype.toString.call(value).replace(/\r\n?/g, '\n');
    if (value === null || typeof value !== 'object') {
        return typeof value === 'symbol' || value === undefined ? null : `${typeof value}:${String(value)}`;
    }
    // only what cannot change as the game runs
    if (!Object.isFrozen(value) || depth > 4) return null;
    const keys = Object.keys(value);
    if (!Array.isArray(value)) keys.sort();
    const parts = [];
    for (const key of keys) {
        const text = textOf(value[key], depth + 1);
        if (text !== null) parts.push(`${key}=${text}`);
    }
    return Array.isArray(value) ? `[${parts.join(',')}]` : `{${parts.join(',')}}`;
}

export function buildText(modules = BUILD_MODULES) {
    const parts = [];
    for (const [name, module] of modules) {
        for (const key of Object.keys(module).sort()) {
            const text = textOf(module[key]);
            if (text !== null) parts.push(`${name}.${key}\n${text}`);
        }
    }
    return parts.join('\n\u0000\n');
}

export function hashText(text) {
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
        const ch = text.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

let build = null;

export function buildId() {
    if (build === null) {
        try {
            build = hashText(buildText());
        } catch (error) {
            console.error(error);
            build = '';
        }
    }
    return build;
}
