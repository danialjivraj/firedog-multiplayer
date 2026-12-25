// The classes of everything the world sends (worldCodec.js). Add a module when it starts exporting
// classes whose objects end up in the world lists: a missing class arrives as a plain object, without its draw().

import * as enemies from '../../entities/enemies/enemies.js';
import * as items from '../../entities/powerUpAndDown.js';
import * as spriteCollisions from '../../animations/collisionAnimation/spriteCollisions.js';
import * as proceduralCollisions from '../../animations/collisionAnimation/proceduralCollisions.js';
import * as floatingMessages from '../../animations/floatingMessages.js';
import * as particles from '../../animations/particles.js';
import * as ink from '../../animations/ink.js';
import * as damageIndicator from '../../animations/damageIndicator.js';
import * as elyvorg from '../../entities/enemies/bosses/elyvorg/elyvorg.js';
import * as elyvorgAbilities from '../../entities/enemies/bosses/elyvorg/elyvorgAbilities.js';
import * as glacikal from '../../entities/enemies/bosses/glacikal/glacikal.js';
import * as glacikalAbilities from '../../entities/enemies/bosses/glacikal/glacikalAbilities.js';
import * as ntharax from '../../entities/enemies/bosses/ntharax/ntharax.js';
import * as ntharaxAbilities from '../../entities/enemies/bosses/ntharax/ntharaxAbilities.js';
import * as ntharaxKamehameha from '../../entities/enemies/bosses/ntharax/ntharaxKamehameha.js';
import { ClassRegistry } from './worldCodec.js';

// The order is part of the protocol: never reorder, only append.
export const WORLD_MODULES = Object.freeze([
    ['e', enemies],
    ['i', items],
    ['c', spriteCollisions],
    ['pc', proceduralCollisions],
    ['f', floatingMessages],
    ['pa', particles],
    ['ink', ink],
    ['di', damageIndicator],
    ['ely', elyvorg],
    ['elyA', elyvorgAbilities],
    ['gla', glacikal],
    ['glaA', glacikalAbilities],
    ['nth', ntharax],
    ['nthA', ntharaxAbilities],
    ['nthK', ntharaxKamehameha],
]);

let registry = null;

export function worldClasses() {
    registry ??= new ClassRegistry(WORLD_MODULES);
    return registry;
}
