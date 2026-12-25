import { lookOf, readLook } from '../../../game/multiplayer/net/look.js';
import { LOOK_MAX_LENGTH } from '../../../game/multiplayer/net/protocol.js';

const wardrobe = ({ skin = 'defaultSkin', cosmetics = {}, chroma = {} } = {}) => ({
    currentSkinKey: skin,
    getCurrentCosmeticKey: (slot) => cosmetics[slot] ?? 'none',
    getCurrentCosmeticsChromaState: () => chroma,
});

describe('lookOf: what this player sends', () => {
    it('is the skin, the cosmetics worn and their colour choice', () => {
        const look = JSON.parse(lookOf(wardrobe({
            skin: 'tigerSkin',
            cosmetics: { head: 'flowerOutfit', neck: 'bowtieOutfit' },
            chroma: { head: { flowerOutfit: 'lightblue' } },
        })));
        expect(look.skin).toBe('tigerSkin');
        expect(look.cosmetics).toEqual({ head: 'flowerOutfit', neck: 'bowtieOutfit' });
        expect(look.chroma.head).toBe('lightblue');
    });

    it('leaves out empty slots', () => {
        expect(JSON.parse(lookOf(wardrobe())).cosmetics).toEqual({});
    });

    it('is empty without a wardrobe', () => {
        expect(lookOf(null)).toBe('');
    });

    it('stays within what the server keeps', () => {
        const longest = lookOf(wardrobe({
            skin: 'midnightSteelSkin',
            cosmetics: { head: 'cowboyHatOutfit', neck: 'bowtieOutfit', eyes: 'x'.repeat(10), nose: 'y'.repeat(10) },
        }));
        expect(longest.length).toBeLessThanOrEqual(LOOK_MAX_LENGTH);
    });
});

describe('readLook: what the other player sent', () => {
    it('reads back what lookOf wrote, cosmetics in drawing order with their hue', () => {
        const text = lookOf(wardrobe({
            skin: 'tigerSkin',
            cosmetics: { head: 'flowerOutfit', neck: 'bowtieOutfit' },
            chroma: { head: { flowerOutfit: 'lightblue' } },
        }));
        const look = readLook(text);
        expect(look.skinKey).toBe('tigerSkin');
        expect(look.cosmetics.map((c) => c.key)).toEqual(['bowtieOutfit', 'flowerOutfit']);
        expect(look.cosmetics.find((c) => c.key === 'flowerOutfit').hueDeg).toBe(220);
    });

    it('uses the default colour when none was chosen or the choice is unknown', () => {
        const look = readLook(JSON.stringify({ skin: 'defaultSkin', cosmetics: { head: 'flowerOutfit' }, chroma: { head: 'purple-ish' } }));
        expect(look.cosmetics).toEqual([{ slot: 'head', key: 'flowerOutfit', hueDeg: 0 }]);
    });

    it.each([
        ['nothing', ''],
        ['not JSON', '{nope'],
        ['JSON of the wrong kind', '[1,2,3]'],
        ['an unknown skin', JSON.stringify({ skin: 'skinFromTheFuture' })],
        ['an inherited name', JSON.stringify({ skin: 'constructor', cosmetics: { head: '__proto__' } })],
        ['a cosmetic in the wrong slot', JSON.stringify({ cosmetics: { neck: 'flowerOutfit' } })],
        ['an unknown cosmetic', JSON.stringify({ cosmetics: { head: 'jetpack' } })],
        ['too long a text', 'x'.repeat(LOOK_MAX_LENGTH + 1)],
        ['not text', 42],
    ])('falls back to the plain Firedog for %s', (_, text) => {
        expect(readLook(text)).toEqual({ skinKey: 'defaultSkin', cosmetics: [] });
    });
});
