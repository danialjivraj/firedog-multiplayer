// A Firedog's look as small JSON: { skin, cosmetics: { slot: key }, chroma: { slot: variant } }.
// A skin or cosmetic this game does not know falls back to the plain Firedog.
import {
    COSMETICS,
    COSMETIC_LAYER_ORDER,
    COSMETIC_SLOTS,
    SKINS,
    getCosmeticChromaVariantIdFromState,
    resolveCosmeticChromaVariant,
} from '../../config/skinsAndCosmetics.js';
import { cleanLook } from './protocol.js';

export const DEFAULT_SKIN_KEY = 'defaultSkin';

const has = (table, key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(table ?? {}, key);

export function lookOf(wardrobe) {
    if (!wardrobe) return '';
    const chromaState = wardrobe.getCurrentCosmeticsChromaState?.() ?? {};
    const cosmetics = {};
    const chroma = {};
    for (const slot of Object.values(COSMETIC_SLOTS)) {
        const key = wardrobe.getCurrentCosmeticKey?.(slot) ?? 'none';
        if (!key || key === 'none') continue;
        cosmetics[slot] = key;
        const variant = getCosmeticChromaVariantIdFromState(slot, key, chromaState);
        if (variant) chroma[slot] = variant;
    }
    return cleanLook(JSON.stringify({ skin: wardrobe.currentSkinKey ?? DEFAULT_SKIN_KEY, cosmetics, chroma }));
}

export function readLook(text) {
    let raw = null;
    try {
        raw = JSON.parse(cleanLook(text) || 'null');
    } catch {
        raw = null;
    }
    if (!raw || typeof raw !== 'object') raw = {};

    const skinKey = has(SKINS, raw.skin) && SKINS[raw.skin]?.spriteId ? raw.skin : DEFAULT_SKIN_KEY;

    const cosmetics = [];
    for (const slot of COSMETIC_LAYER_ORDER) {
        const key = raw.cosmetics?.[slot];
        if (key === 'none' || !has(COSMETICS[slot], key) || !COSMETICS[slot][key]?.spriteId) continue;
        const wanted = typeof raw.chroma?.[slot] === 'string' ? raw.chroma[slot] : null;
        const variant = resolveCosmeticChromaVariant(slot, key, wanted);
        cosmetics.push({ slot, key, hueDeg: Number.isFinite(variant?.deg) ? variant.deg : 0 });
    }

    return { skinKey, cosmetics };
}
