import { ForestMapMenu } from '../../game/menu/forestMap.js';
import { isLocalNight } from '../../game/utils/timeOfDay.js';
import {
    Map3StartCutscene,
    BonusMap1StartCutscene,
    BonusMap3StartCutscene,
} from '../../game/cutscene/storyCutscenes.js';
import {
    Map1,
    Map3,
    Map7,
    BonusMap1,
    BonusMap3,
} from '../../game/background/maps.js';
import { Cabin } from '../../game/entities/cabin.js';
import { Penguini } from '../../game/entities/penguini.js';
import { MAP_DISPLAY_NAMES } from '../../game/config/constants.js';
import {
    getCosmeticElement,
    getCosmeticChromaDegFromState,
} from '../../game/config/skinsAndCosmetics.js';

jest.mock('../../game/utils/timeOfDay.js', () => ({
    isLocalNight: jest.fn(() => false),
}));

jest.mock('../../game/config/skinsAndCosmetics.js', () => ({
    FIREDOG_FRAME: { width: 100, height: 91.6 },

    getSkinElement: jest.fn((skinKey) => {
        if (!skinKey) return null;

        const idByKey = {
            defaultSkin: 'default',
            shinySkin: 'shiny',
            tigerSkin: 'tiger',
        };

        const id = idByKey[skinKey];
        if (!id) return null;

        return { id, width: 40, height: 40 };
    }),

    COSMETIC_LAYER_ORDER: ['neck', 'eyes', 'nose', 'head'],
    getCosmeticElement: jest.fn(() => null),

    getSkinFxId: jest.fn(() => null),
    getCosmeticChromaDegFromState: jest.fn(() => 0),
    drawWithOptionalHue: jest.fn((ctx, opts, drawFn) => {
        if (typeof drawFn === 'function') drawFn();
    }),
}));

jest.mock('../../game/cutscene/storyCutscenes.js', () => {
    const makeCutscene = (label) =>
        jest.fn().mockImplementation((game) => ({
            game,
            label,
            displayDialogue: jest.fn(),
        }));

    return {
        Map1StartCutscene: makeCutscene('Map1StartCutscene'),
        Map2StartCutscene: makeCutscene('Map2StartCutscene'),
        Map3StartCutscene: makeCutscene('Map3StartCutscene'),
        Map4StartCutscene: makeCutscene('Map4StartCutscene'),
        Map5StartCutscene: makeCutscene('Map5StartCutscene'),
        Map6StartCutscene: makeCutscene('Map6StartCutscene'),
        Map7StartCutscene: makeCutscene('Map7StartCutscene'),
        BonusMap1StartCutscene: makeCutscene('BonusMap1StartCutscene'),
        BonusMap2StartCutscene: makeCutscene('BonusMap2StartCutscene'),
        BonusMap3StartCutscene: makeCutscene('BonusMap3StartCutscene'),
    };
});

jest.mock('../../game/background/maps.js', () => {
    class Map1 { constructor(game) { this.game = game; } }
    class Map2 { constructor(game) { this.game = game; } }
    class Map3 { constructor(game) { this.game = game; } }
    class Map4 { constructor(game) { this.game = game; } }
    class Map5 { constructor(game) { this.game = game; } }
    class Map6 { constructor(game) { this.game = game; } }
    class Map7 { constructor(game) { this.game = game; } }
    class BonusMap1 { constructor(game) { this.game = game; } }
    class BonusMap2 { constructor(game) { this.game = game; } }
    class BonusMap3 { constructor(game) { this.game = game; } }

    return {
        Map1,
        Map2,
        Map3,
        Map4,
        Map5,
        Map6,
        Map7,
        BonusMap1,
        BonusMap2,
        BonusMap3,
    };
});

jest.mock('../../game/entities/cabin.js', () => ({
    Cabin: jest.fn().mockImplementation((game, spriteId, width, height, cabinY) => ({
        game,
        spriteId,
        width,
        height,
        cabinY,
    })),
}));

jest.mock('../../game/entities/penguini.js', () => ({
    Penguini: jest.fn().mockImplementation((game, width, height, sprite, frames) => ({
        game,
        width,
        height,
        sprite,
        frames,
        y: 0,
    })),
}));

jest.useFakeTimers();

describe('ForestMapMenu', () => {
    const W = 1920;
    const H = 689;
    let menu;
    let mockGame;
    let ctx;

    beforeAll(() => {
        document.body.innerHTML = `
        <img id="forestmap" />
        <img id="forestmapNight" />
        <img id="forestmapFiredogDefault" />
        <img id="forestmapFiredogShinySkin" />

        <img id="greenBand" />
        <img id="blankStarLeft" />
        <img id="blankStarMiddle" />
        <img id="blankStarRight" />
        <img id="filledStarLeft" />
        <img id="filledStarMiddle" />
        <img id="filledStarRight" />
        <img id="storyCompleteText" />
    `;
    });

    beforeEach(() => {
        mockGame = {
            width: W,
            height: H,
            canvas: {
                width: W,
                height: H,
                getBoundingClientRect: () => ({ left: 0, top: 0, width: W, height: H }),
            },
            audioHandler: { menu: { playSound: jest.fn(), stopSound: jest.fn() } },
            map1Unlocked: false,
            map2Unlocked: false,
            map3Unlocked: false,
            map4Unlocked: false,
            map5Unlocked: false,
            map6Unlocked: false,
            map7Unlocked: false,
            bonusMap1Unlocked: false,
            bonusMap2Unlocked: false,
            bonusMap3Unlocked: false,
            canSelectForestMap: false,
            menu: {
                wardrobe: {
                    defaultSkin: 'default',
                    currentSkin: 'default',
                    getCurrentCosmeticsChromaState: jest.fn(() => ({})),
                    getCurrentCosmeticKey: jest.fn(() => 'none'),
                },
                main: { closeAllMenus: jest.fn() },
            },
            player: {
                isUnderwater: null,
                isIce: null,
                isSpace: null,
            },
            startCutscene: jest.fn(),
            groundMargin: 0,
            glacikalDefeated: false,
            elyvorgDefeated: false,
            ntharaxDefeated: false,
        };

        ctx = {
            drawImage: jest.fn(),
            save: jest.fn(),
            restore: jest.fn(),
            beginPath: jest.fn(),
            arc: jest.fn(),
            fill: jest.fn(),
            closePath: jest.fn(),
            moveTo: jest.fn(),
            lineTo: jest.fn(),
            stroke: jest.fn(),
            fillText: jest.fn(),
            strokeText: jest.fn(),
            measureText: jest.fn().mockReturnValue({ width: 20 }),
            createLinearGradient: jest.fn(() => ({ addColorStop: jest.fn() })),
            fillRect: jest.fn(),
            setLineDash: jest.fn(),
            shadowColor: '',
            shadowBlur: 0,
            shadowOffsetX: 0,
            shadowOffsetY: 0,
            fillStyle: '',
            strokeStyle: '',
            lineWidth: 0,
            globalAlpha: 1,
            font: '',
            textAlign: 'left',
            filter: 'none',
        };

        menu = new ForestMapMenu(mockGame);
        menu.activateMenu();

        jest.clearAllMocks();
        isLocalNight.mockClear();
        isLocalNight.mockReturnValue(false);
    });

    describe('initial state', () => {
        it('initializes with selectedCircleIndex 0 and showSavingSprite false', () => {
            expect(menu.selectedCircleIndex).toBe(0);
            expect(menu.showSavingSprite).toBe(false);
        });

        it('resetSelectedCircleIndex() resets selectedCircleIndex back to 0', () => {
            menu.selectedCircleIndex = 3;
            menu.resetSelectedCircleIndex();
            expect(menu.selectedCircleIndex).toBe(0);
        });
    });

    describe('bonus map 3 gating (glacikal / elyvorg)', () => {
        describe('canEnterBonusMap3()', () => {
            it('returns false when neither boss is defeated', () => {
                mockGame.glacikalDefeated = false;
                mockGame.elyvorgDefeated = false;

                expect(menu.canEnterBonusMap3()).toBe(false);
            });

            it('returns false when only glacikal is defeated', () => {
                mockGame.glacikalDefeated = true;
                mockGame.elyvorgDefeated = false;

                expect(menu.canEnterBonusMap3()).toBe(false);
            });

            it('returns false when only elyvorg is defeated', () => {
                mockGame.glacikalDefeated = false;
                mockGame.elyvorgDefeated = true;

                expect(menu.canEnterBonusMap3()).toBe(false);
            });

            it('returns true when both glacikal and elyvorg are defeated', () => {
                mockGame.glacikalDefeated = true;
                mockGame.elyvorgDefeated = true;

                expect(menu.canEnterBonusMap3()).toBe(true);
            });

            it('coerces truthy values to true (double-bang behavior)', () => {
                mockGame.glacikalDefeated = 1;
                mockGame.elyvorgDefeated = 'yes';

                expect(menu.canEnterBonusMap3()).toBe(true);
            });
        });

        describe('isBonusMap3Sealed()', () => {
            it('returns false when bonusMap3 is NOT unlocked (regardless of boss flags)', () => {
                mockGame.bonusMap3Unlocked = false;

                mockGame.glacikalDefeated = false;
                mockGame.elyvorgDefeated = false;
                expect(menu.isBonusMap3Sealed()).toBe(false);

                mockGame.glacikalDefeated = true;
                mockGame.elyvorgDefeated = false;
                expect(menu.isBonusMap3Sealed()).toBe(false);

                mockGame.glacikalDefeated = false;
                mockGame.elyvorgDefeated = true;
                expect(menu.isBonusMap3Sealed()).toBe(false);

                mockGame.glacikalDefeated = true;
                mockGame.elyvorgDefeated = true;
                expect(menu.isBonusMap3Sealed()).toBe(false);
            });

            it('returns true when bonusMap3 is unlocked but bosses are not both defeated', () => {
                mockGame.bonusMap3Unlocked = true;

                mockGame.glacikalDefeated = false;
                mockGame.elyvorgDefeated = false;
                expect(menu.isBonusMap3Sealed()).toBe(true);

                mockGame.glacikalDefeated = true;
                mockGame.elyvorgDefeated = false;
                expect(menu.isBonusMap3Sealed()).toBe(true);

                mockGame.glacikalDefeated = false;
                mockGame.elyvorgDefeated = true;
                expect(menu.isBonusMap3Sealed()).toBe(true);
            });

            it('returns false when bonusMap3 is unlocked and both bosses are defeated', () => {
                mockGame.bonusMap3Unlocked = true;
                mockGame.glacikalDefeated = true;
                mockGame.elyvorgDefeated = true;

                expect(menu.isBonusMap3Sealed()).toBe(false);
            });
        });

        describe('handleMenuSelection() gating for bonus map 3', () => {
            beforeEach(() => {
                mockGame.canSelectForestMap = true;
                menu.menuActive = true;
                menu.selectedCircleIndex = 9;
            });

            it('blocks entry, plays hover sound, and shows UNAVAILABLE notice when bosses are not both defeated', () => {
                mockGame.bonusMap3Unlocked = true;
                mockGame.glacikalDefeated = true;
                mockGame.elyvorgDefeated = false;

                menu.handleMenuSelection();

                expect(mockGame.audioHandler.menu.playSound)
                    .toHaveBeenCalledWith('optionHoveredSound', false, true);

                expect(menu.lockedNoticeText).toBe('UNAVAILABLE!');
                expect(menu.lockedNoticeTimer).toBeGreaterThan(0);

                expect(mockGame.startCutscene).not.toHaveBeenCalled();
                expect(mockGame.menu.main.closeAllMenus).not.toHaveBeenCalled();
                expect(mockGame.currentMap).toBeUndefined();
            });

            it('allows entry and sets up BonusMap3 when both bosses are defeated', () => {
                mockGame.bonusMap3Unlocked = true;
                mockGame.glacikalDefeated = true;
                mockGame.elyvorgDefeated = true;

                menu.handleMenuSelection();

                expect(BonusMap3StartCutscene).toHaveBeenCalledWith(mockGame);
                const cutsceneInstance = BonusMap3StartCutscene.mock.results[0].value;
                expect(mockGame.startCutscene).toHaveBeenCalledWith(cutsceneInstance);
                expect(cutsceneInstance.displayDialogue).toHaveBeenCalled();

                expect(mockGame.background).toBeInstanceOf(BonusMap3);
                expect(mockGame.currentMap).toBe('BonusMap3');

                expect(mockGame.player.isSpace).toBe(true);
                expect(mockGame.menu.main.closeAllMenus).toHaveBeenCalled();
            });
        });

        describe('draw() sealed visuals + locked notice text', () => {
            beforeEach(() => {
                menu.menuActive = true;
                mockGame.bonusMap3Unlocked = true;
                menu.selectedCircleIndex = 9;
            });

            it('renders sealed visuals for BonusMap3 when unlocked but bosses not both defeated', () => {
                mockGame.glacikalDefeated = true;
                mockGame.elyvorgDefeated = false;

                menu.draw(ctx);

                const bonus3 = menu.circleOptions[9];
                const arcsAtBonus3 = ctx.arc.mock.calls.filter(
                    call => call[0] === bonus3.x && call[1] === bonus3.y
                );

                expect(arcsAtBonus3.length).toBeGreaterThanOrEqual(3);

                const hasRedRing = arcsAtBonus3.some(call => call[2] === bonus3.radius + 2);
                expect(hasRedRing).toBe(true);

                expect(ctx.moveTo).toHaveBeenCalled();
                expect(ctx.lineTo).toHaveBeenCalled();
                expect(ctx.lineTo.mock.calls.length).toBeGreaterThanOrEqual(2);
            });

            it('does not render sealed visuals for BonusMap3 when bosses both defeated', () => {
                mockGame.glacikalDefeated = true;
                mockGame.elyvorgDefeated = true;

                menu.draw(ctx);

                const bonus3 = menu.circleOptions[9];
                const arcsAtBonus3 = ctx.arc.mock.calls.filter(
                    call => call[0] === bonus3.x && call[1] === bonus3.y
                );

                const hasRedRing = arcsAtBonus3.some(call => call[2] === bonus3.radius + 2);
                expect(hasRedRing).toBe(false);
            });

            it('shows locked notice text in the bottom ribbon when selection attempt is blocked', () => {
                mockGame.canSelectForestMap = true;
                menu.menuActive = true;
                menu.selectedCircleIndex = 9;

                mockGame.glacikalDefeated = false;
                mockGame.elyvorgDefeated = false;

                menu.handleMenuSelection();
                ctx.fillText.mockClear();

                menu.draw(ctx);

                const texts = ctx.fillText.mock.calls.map(args => args[0]);
                expect(texts).toContain('UNAVAILABLE!');
            });

            it('locked notice expires via update() and ribbon returns to TAB FOR ENEMY LORE', () => {
                mockGame.canSelectForestMap = true;
                menu.menuActive = true;
                menu.selectedCircleIndex = 9;

                mockGame.glacikalDefeated = false;
                mockGame.elyvorgDefeated = false;

                menu.handleMenuSelection();
                expect(menu.lockedNoticeTimer).toBeGreaterThan(0);

                menu.update(2000);

                expect(menu.lockedNoticeTimer).toBe(0);
                expect(menu.lockedNoticeText).toBe('');

                ctx.fillText.mockClear();
                mockGame.map1Unlocked = true;
                menu.selectedCircleIndex = 0;

                menu.draw(ctx);

                const texts = ctx.fillText.mock.calls.map(args => args[0]);
                expect(texts).toContain('TAB FOR ENEMY LORE');
                expect(texts).not.toContain('UNAVAILABLE!');
            });

            it('draws dashed bonus connection to BonusMap3 when sealed (unlocked but bosses missing)', () => {
                mockGame.bonusMap2Unlocked = true;
                mockGame.bonusMap3Unlocked = true;

                mockGame.glacikalDefeated = false;
                mockGame.elyvorgDefeated = true;

                menu.draw(ctx);

                expect(ctx.setLineDash).toHaveBeenCalledWith([10, 10]);
                expect(ctx.setLineDash).toHaveBeenCalledWith([]);
            });

            it('does not set dashed connection when bonus3 is not sealed (bosses defeated)', () => {
                mockGame.bonusMap2Unlocked = true;
                mockGame.bonusMap3Unlocked = true;

                mockGame.glacikalDefeated = true;
                mockGame.elyvorgDefeated = true;

                menu.draw(ctx);

                const dashCalls = ctx.setLineDash.mock.calls.map(c => c[0]);
                expect(dashCalls).not.toContainEqual([10, 10]);
            });
        });
    });

    describe('isNightMode()', () => {
        it('returns false when neither story night nor clock night is active', () => {
            mockGame.map2Unlocked = false;
            mockGame.map3Unlocked = false;
            isLocalNight.mockReturnValue(false);

            expect(menu.isNightMode()).toBe(false);
        });

        it('returns true when story night is active even if clock says day', () => {
            mockGame.map2Unlocked = true;
            mockGame.map3Unlocked = false;
            isLocalNight.mockReturnValue(false);

            expect(menu.isNightMode()).toBe(true);
        });

        it('returns true when clock indicates night even if story is not at night', () => {
            mockGame.map2Unlocked = false;
            mockGame.map3Unlocked = false;
            isLocalNight.mockReturnValue(true);

            expect(menu.isNightMode()).toBe(true);
        });
    });

    describe('getCurrentMapIcon()', () => {
        it('returns default icon when no skin is explicitly selected', () => {
            const icon = menu.getCurrentMapIcon();
            expect(icon.id).toBe('default');
        });

        it('uses currentSkinKey when set on skins', () => {
            mockGame.menu.wardrobe.currentSkinKey = 'shinySkin';
            const menuWithSelection = new ForestMapMenu(mockGame);

            const icon = menuWithSelection.getCurrentMapIcon();
            expect(icon.id).toBe('shiny');
        });

        it('ignores getCurrentSkinId and uses currentSkinKey (source of truth)', () => {
            mockGame.menu.wardrobe.getCurrentSkinId = jest.fn(() => 'tigerSkin');
            mockGame.menu.wardrobe.currentSkinKey = 'shinySkin';

            const icon = menu.getCurrentMapIcon();
            expect(icon.id).toBe('shiny');
        });

        it('falls back to default icon when skin id is unrecognized', () => {
            mockGame.menu.wardrobe.getCurrentSkinId = jest.fn(() => 'unknownSkin');

            const icon = menu.getCurrentMapIcon();
            expect(icon.id).toBe('default');
        });
    });

    describe('getCurrentCosmeticIconsInLayerOrder()', () => {
        it('returns per-slot entries in layer order including nulls for "none"', () => {
            const chromaState = { head: { hatOutfit: { variantId: 'blue' } } };

            mockGame.menu.wardrobe.getCurrentCosmeticsChromaState = jest.fn(() => chromaState);
            mockGame.menu.wardrobe.getCurrentCosmeticKey = jest.fn((slot) => {
                if (slot === 'neck') return 'none';
                if (slot === 'eyes') return 'thugSunglassesOutfit';
                if (slot === 'nose') return 'none';
                if (slot === 'head') return 'hatOutfit';
                return 'none';
            });

            getCosmeticElement.mockImplementation((slot, key) => {
                if (key === 'none') return null;
                return { id: `${slot}:${key}` };
            });

            getCosmeticChromaDegFromState.mockImplementation((slot, key, state) => {
                if (slot === 'eyes' && key === 'thugSunglassesOutfit') return 120;
                if (slot === 'head' && key === 'hatOutfit') {
                    return state === chromaState ? 240 : 0;
                }
                return 0;
            });

            const out = menu.getCurrentCosmeticIconsInLayerOrder();

            expect(out).toEqual([
                { slot: 'neck', key: 'none', img: null, hueDeg: 0 },
                { slot: 'eyes', key: 'thugSunglassesOutfit', img: { id: 'eyes:thugSunglassesOutfit' }, hueDeg: 120 },
                { slot: 'nose', key: 'none', img: null, hueDeg: 0 },
                { slot: 'head', key: 'hatOutfit', img: { id: 'head:hatOutfit' }, hueDeg: 240 },
            ]);

            expect(mockGame.menu.wardrobe.getCurrentCosmeticsChromaState).toHaveBeenCalled();
            expect(getCosmeticChromaDegFromState).toHaveBeenCalledWith('eyes', 'thugSunglassesOutfit', chromaState);
            expect(getCosmeticChromaDegFromState).toHaveBeenCalledWith('head', 'hatOutfit', chromaState);
        });

        it('treats missing/undefined chroma state as empty object', () => {
            mockGame.menu.wardrobe.getCurrentCosmeticsChromaState = jest.fn(() => undefined);
            mockGame.menu.wardrobe.getCurrentCosmeticKey = jest.fn(() => 'none');

            const out = menu.getCurrentCosmeticIconsInLayerOrder();
            expect(out.every(x => x.hueDeg === 0)).toBe(true);
        });
    });

    describe('getMapKeyByIndex()', () => {
        it('maps indices 0–6 to main map keys and 7–9 to bonus map keys', () => {
            expect(menu.getMapKeyByIndex(0)).toBe('map1');
            expect(menu.getMapKeyByIndex(1)).toBe('map2');
            expect(menu.getMapKeyByIndex(2)).toBe('map3');
            expect(menu.getMapKeyByIndex(3)).toBe('map4');
            expect(menu.getMapKeyByIndex(4)).toBe('map5');
            expect(menu.getMapKeyByIndex(5)).toBe('map6');
            expect(menu.getMapKeyByIndex(6)).toBe('map7');
            expect(menu.getMapKeyByIndex(7)).toBe('bonus1');
            expect(menu.getMapKeyByIndex(8)).toBe('bonus2');
            expect(menu.getMapKeyByIndex(9)).toBe('bonus3');
        });

        it('returns null for indices outside the known range', () => {
            expect(menu.getMapKeyByIndex(-1)).toBeNull();
            expect(menu.getMapKeyByIndex(10)).toBeNull();
        });
    });

    describe('computeMapNameParts()', () => {
        it('returns labels and color for a valid index', () => {
            const result = menu.computeMapNameParts(0);
            expect(result.nameKey).toBe('map1');
            expect(result.mapIndexLabel).toBe('MAP 1');
            expect(result.mapNameLabel).toBeTruthy();
            expect(result.colorCfg).toBe(menu.mapColors.map1);
        });

        it('returns empty labels and default colors for invalid index', () => {
            const result = menu.computeMapNameParts(99);
            expect(result.nameKey).toBeNull();
            expect(result.mapIndexLabel).toBe('');
            expect(result.mapNameLabel).toBe('');
            expect(result.colorCfg).toBe(menu.defaultMapColor);
        });
    });

    describe('drawRibbonBackgroundsAndLines()', () => {
        it('does not draw right ribbon or right line when showRightRibbon is false', () => {
            menu.fixedLeftRibbonWidth = 200;

            ctx.measureText.mockClear();
            ctx.createLinearGradient.mockClear();
            ctx.fillRect.mockClear();

            const ribbonY = mockGame.height - 60;
            const ribbonHeight = 60;
            const loreText = 'TAB FOR ENEMY LORE';

            menu.drawRibbonBackgroundsAndLines(
                ctx,
                ribbonY,
                ribbonHeight,
                loreText,
                false,
                false
            );

            expect(ctx.measureText).not.toHaveBeenCalled();
            expect(ctx.createLinearGradient).toHaveBeenCalledTimes(2);
            expect(ctx.fillRect).toHaveBeenCalledTimes(2);
        });

        it('computes and caches fixedLeftRibbonWidth on first call', () => {
            menu.fixedLeftRibbonWidth = null;

            const ribbonY = mockGame.height - 60;
            const ribbonHeight = 60;

            menu.drawRibbonBackgroundsAndLines(
                ctx,
                ribbonY,
                ribbonHeight,
                'TAB FOR ENEMY LORE',
                false,
                true
            );

            expect(menu.fixedLeftRibbonWidth).not.toBeNull();
            expect(ctx.measureText.mock.calls.length).toBeGreaterThanOrEqual(2);
        });
    });

    describe('node unlocking', () => {
        it('isNodeUnlocked() reflects main and bonus unlock flags correctly', () => {
            mockGame.map1Unlocked = true;
            mockGame.map3Unlocked = true;
            mockGame.bonusMap2Unlocked = true;

            expect(menu.isNodeUnlocked(0)).toBe(true); // map1
            expect(menu.isNodeUnlocked(1)).toBe(false); // map2
            expect(menu.isNodeUnlocked(2)).toBe(true); // map3
            expect(menu.isNodeUnlocked(8)).toBe(true); // bonusMap2
            expect(menu.isNodeUnlocked(9)).toBe(false); // bonusMap3
        });

        it('isNodeUnlocked() returns false for indices outside known range', () => {
            expect(menu.isNodeUnlocked(-1)).toBe(false);
            expect(menu.isNodeUnlocked(10)).toBe(false);
        });

        it('getUnlockedCircles() returns only circles whose nodes are unlocked', () => {
            mockGame.map1Unlocked = true;
            mockGame.map4Unlocked = true;
            mockGame.bonusMap1Unlocked = true;

            const unlocked = menu.getUnlockedCircles();
            const expectedCircles = [
                menu.circleOptions[0], // map1
                menu.circleOptions[3], // map4
                menu.circleOptions[7], // bonus1
            ];

            expect(unlocked).toEqual(expectedCircles);
        });
    });

    describe('handleMouseWheel()', () => {
        beforeEach(() => {
            mockGame.canSelectForestMap = true;
        });

        it('ignores wheel events when menu is inactive', () => {
            menu.menuActive = false;
            menu.handleMouseWheel({ deltaY: -100 });
            expect(menu.selectedCircleIndex).toBe(0);
            expect(mockGame.audioHandler.menu.playSound).not.toHaveBeenCalled();
        });

        it('ignores wheel events when no maps are unlocked', () => {
            menu.menuActive = true;
            menu.handleMouseWheel({ deltaY: -100 });
            expect(menu.selectedCircleIndex).toBe(0);
        });

        it('moves selection among unlocked nodes with a scroll cooldown', () => {
            mockGame.map1Unlocked = true;
            mockGame.map2Unlocked = true;
            menu.menuActive = true;

            menu.handleMouseWheel({ deltaY: -200 });
            expect(menu.selectedCircleIndex).toBe(1);
            expect(mockGame.audioHandler.menu.playSound)
                .toHaveBeenCalledWith('optionHoveredSound', false, true);

            mockGame.audioHandler.menu.playSound.mockClear();

            menu.handleMouseWheel({ deltaY: -200 });
            expect(menu.selectedCircleIndex).toBe(1);
            expect(mockGame.audioHandler.menu.playSound).not.toHaveBeenCalled();

            jest.advanceTimersByTime(20);

            menu.handleMouseWheel({ deltaY: 100 });
            expect(menu.selectedCircleIndex).toBe(0);
            expect(mockGame.audioHandler.menu.playSound)
                .toHaveBeenCalledWith('optionHoveredSound', false, true);
        });
    });

    describe('handleMouseMove()', () => {
        beforeEach(() => {
            mockGame.canSelectForestMap = true;
            mockGame.map1Unlocked = true;
            mockGame.map2Unlocked = true;
            menu.menuActive = true;
        });

        it('changes selection when the mouse moves over a different unlocked circle', () => {
            expect(menu.selectedCircleIndex).toBe(0);
            const circle2 = menu.circleOptions[1];

            menu.handleMouseMove({
                clientX: circle2.x,
                clientY: circle2.y,
            });

            expect(menu.selectedCircleIndex).toBe(1);
            expect(mockGame.audioHandler.menu.playSound)
                .toHaveBeenCalledWith('optionHoveredSound', false, true);
        });

        it('does nothing when the mouse is not over any unlocked circle', () => {
            mockGame.audioHandler.menu.playSound.mockClear();

            menu.handleMouseMove({ clientX: 0, clientY: 0 });

            expect(menu.selectedCircleIndex).toBe(0);
            expect(mockGame.audioHandler.menu.playSound).not.toHaveBeenCalled();
        });
    });

    describe('handleKeyDown()', () => {
        beforeEach(() => {
            mockGame.canSelectForestMap = true;
            mockGame.map1Unlocked = true;
            mockGame.map2Unlocked = true;
            menu.menuActive = true;
        });

        it('ArrowRight moves to the next unlocked circle', () => {
            menu.handleKeyDown({ key: 'ArrowRight' });
            expect(menu.selectedCircleIndex).toBe(1);
            expect(mockGame.audioHandler.menu.playSound)
                .toHaveBeenCalledWith('optionHoveredSound', false, true);
        });

        it('ArrowLeft moves to the previous unlocked circle', () => {
            menu.selectedCircleIndex = 1;
            menu.handleKeyDown({ key: 'ArrowLeft' });
            expect(menu.selectedCircleIndex).toBe(0);
            expect(mockGame.audioHandler.menu.playSound)
                .toHaveBeenCalledWith('optionHoveredSound', false, true);
        });

        it('Enter triggers handleMenuSelection when there is at least one unlocked circle', () => {
            jest.spyOn(menu, 'handleMenuSelection').mockImplementation(() => { });
            menu.handleKeyDown({ key: 'Enter' });
            expect(menu.handleMenuSelection).toHaveBeenCalled();
        });
    });

    describe('handleMenuSelection()', () => {
        beforeEach(() => {
            mockGame.canSelectForestMap = true;
            menu.menuActive = true;
        });

        it('in co-op gives every Firedog the map environment', () => {
            const partner = { isUnderwater: null, isIce: null, isSpace: null };
            mockGame.players = [mockGame.player, partner];
            menu.selectedCircleIndex = 2;

            menu.handleMenuSelection();

            expect(mockGame.player.isUnderwater).toBe(true);
            expect(partner).toEqual({ isUnderwater: true, isIce: false, isSpace: false });
        });

        it('sets up Map3, cutscene and player flags when selecting main map circle', () => {
            menu.selectedCircleIndex = 2; // map3

            menu.handleMenuSelection();

            expect(mockGame.player.isUnderwater).toBe(true);
            expect(mockGame.player.isIce).toBe(false);
            expect(mockGame.player.isSpace).toBe(false);

            expect(mockGame.maxDistance).toBe(270);
            expect(mockGame.winningCoins).toBe(290);

            expect(Map3StartCutscene).toHaveBeenCalledWith(mockGame);
            const cutsceneInstance = Map3StartCutscene.mock.results[0].value;
            expect(mockGame.startCutscene).toHaveBeenCalledWith(cutsceneInstance);
            expect(cutsceneInstance.displayDialogue).toHaveBeenCalled();

            expect(mockGame.background).toBeInstanceOf(Map3);
            expect(mockGame.currentMap).toBe('Map3');

            expect(mockGame.menu.main.closeAllMenus).toHaveBeenCalled();
        });

        it('sets up BonusMap1 with isIce flag when selecting bonus circle', () => {
            menu.selectedCircleIndex = 7; // bonusMap1

            menu.handleMenuSelection();

            expect(mockGame.player.isUnderwater).toBe(false);
            expect(mockGame.player.isIce).toBe(true);
            expect(mockGame.player.isSpace).toBe(false);

            expect(mockGame.maxDistance).toBe(9999999);
            expect(mockGame.winningCoins).toBe(150);

            expect(BonusMap1StartCutscene).toHaveBeenCalledWith(mockGame);
            const cutsceneInstance = BonusMap1StartCutscene.mock.results[0].value;
            expect(mockGame.startCutscene).toHaveBeenCalledWith(cutsceneInstance);
            expect(cutsceneInstance.displayDialogue).toHaveBeenCalled();

            expect(mockGame.background).toBeInstanceOf(BonusMap1);
            expect(mockGame.currentMap).toBe('BonusMap1');
            expect(mockGame.menu.main.closeAllMenus).toHaveBeenCalled();
        });

        it('plays hover sound and does nothing else when selected index has no map entry', () => {
            menu.selectedCircleIndex = 99;

            menu.handleMenuSelection();

            expect(mockGame.audioHandler.menu.playSound)
                .toHaveBeenCalledWith('optionHoveredSound', false, true);
            expect(mockGame.startCutscene).not.toHaveBeenCalled();
            expect(mockGame.menu.main.closeAllMenus).not.toHaveBeenCalled();
        });
    });

    describe('setMap()', () => {
        it('configures cabin and penguini correctly for Map1', () => {
            const map = new Map1(mockGame);

            menu.setMap(map);

            expect(mockGame.background).toBe(map);
            expect(mockGame.currentMap).toBe('Map1');
            expect(Cabin).toHaveBeenCalled();
            expect(Penguini).toHaveBeenCalled();

            const cabinInstance = Cabin.mock.results[0].value;
            const penguiniInstance = Penguini.mock.results[0].value;

            expect(cabinInstance.spriteId).toBe('map1cabin');
            expect(penguiniInstance.sprite).toBe('penguinBatSprite');
        });

        it('configures penguini position for Map7 based on height and groundMargin', () => {
            mockGame.groundMargin = 10;
            const map = new Map7(mockGame);

            menu.setMap(map);

            const penguiniInstance = Penguini.mock.results[Penguini.mock.results.length - 1].value;
            expect(penguiniInstance.height).toBe(80);
            expect(penguiniInstance.y).toBe(H - 80 - 10);
        });

        it('configures cabin and penguini for BonusMap3 with pistol sprite', () => {
            const map = new BonusMap3(mockGame);

            menu.setMap(map);

            const cabinInstance = Cabin.mock.results[Cabin.mock.results.length - 1].value;
            const penguiniInstance = Penguini.mock.results[Penguini.mock.results.length - 1].value;

            expect(cabinInstance.spriteId).toBe('bonusmap3cabin');
            expect(penguiniInstance.sprite).toBe('penguinPistolSprite');
        });
    });

    describe('connection helpers', () => {
        it('drawStraightConnection does nothing when distance is zero', () => {
            const circle = { x: 100, y: 100, radius: 20 };

            menu.drawStraightConnection(ctx, circle, circle);

            expect(ctx.beginPath).not.toHaveBeenCalled();
            expect(ctx.moveTo).not.toHaveBeenCalled();
            expect(ctx.lineTo).not.toHaveBeenCalled();
            expect(ctx.stroke).not.toHaveBeenCalled();
        });

        it('drawStraightConnection draws a line between two distinct circles', () => {
            const from = { x: 0, y: 0, radius: 10 };
            const to = { x: 100, y: 0, radius: 10 };

            menu.drawStraightConnection(ctx, from, to);

            expect(ctx.beginPath).toHaveBeenCalled();
            expect(ctx.moveTo).toHaveBeenCalled();
            expect(ctx.lineTo).toHaveBeenCalled();
            expect(ctx.stroke).toHaveBeenCalled();
        });

        it('drawElbowConnection draws an elbowed line between two distinct circles', () => {
            const from = { x: 0, y: 0, radius: 10 };
            const to = { x: 100, y: 100, radius: 10 };

            menu.drawElbowConnection(ctx, from, to);

            expect(ctx.beginPath).toHaveBeenCalled();
            expect(ctx.moveTo).toHaveBeenCalled();
            expect(ctx.lineTo).toHaveBeenCalledTimes(2);
            expect(ctx.stroke).toHaveBeenCalled();
        });
    });

    describe('update()', () => {
        it('always stops the criminalitySoundtrack', () => {
            menu.update(16);
            expect(mockGame.audioHandler.menu.stopSound).toHaveBeenCalledWith('criminalitySoundtrack');
        });

        it('updates saving animations when showSavingSprite is true', () => {
            jest.spyOn(menu.savingAnimation, 'update');
            jest.spyOn(menu.savingBookAnimation, 'update');
            menu.showSavingSprite = true;

            menu.update(42);

            expect(menu.savingAnimation.update).toHaveBeenCalledWith(42);
            expect(menu.savingBookAnimation.update).toHaveBeenCalledWith(42);
        });

        it('selects the current map circle when menu just opened and map is unlocked', () => {
            mockGame.currentMap = 'Map4';
            mockGame.map4Unlocked = true;
            menu.justOpened = true;
            menu.selectedCircleIndex = 0;

            menu.update(0);

            expect(menu.selectedCircleIndex).toBe(3);
            expect(menu.justOpened).toBe(false);
        });

        it('does not change selected circle when current map node is locked', () => {
            mockGame.currentMap = 'Map4';
            mockGame.map4Unlocked = false;
            menu.justOpened = true;
            menu.selectedCircleIndex = 0;

            menu.update(0);

            expect(menu.selectedCircleIndex).toBe(0);
            expect(menu.justOpened).toBe(false);
        });
    });

    describe('draw()', () => {
        beforeEach(() => {
            menu.menuActive = true;
        });

        it('draws day background when story night and clock night are both false', () => {
            isLocalNight.mockReturnValue(false);
            mockGame.map2Unlocked = false;
            mockGame.map3Unlocked = false;

            menu.draw(ctx);

            expect(ctx.drawImage).toHaveBeenCalledWith(menu.backgroundImage, 0, 0, W, H);
        });

        it('draws night background when story night is active (map2 unlocked, map3 locked)', () => {
            isLocalNight.mockReturnValue(false);
            mockGame.map2Unlocked = true;
            mockGame.map3Unlocked = false;

            menu.draw(ctx);

            expect(ctx.drawImage).toHaveBeenCalledWith(menu.backgroundImageNight, 0, 0, W, H);
        });

        it('only draws circles for unlocked maps', () => {
            mockGame.map1Unlocked = true;
            mockGame.map2Unlocked = false;

            menu.draw(ctx);

            expect(ctx.arc).toHaveBeenCalledWith(
                menu.circleOptions[0].x,
                menu.circleOptions[0].y,
                menu.circleOptions[0].radius,
                0,
                Math.PI * 2
            );

            const coords1 = menu.circleOptions[1];
            const calledWith1 = ctx.arc.mock.calls.some(
                call => call[0] === coords1.x && call[1] === coords1.y
            );
            expect(calledWith1).toBe(false);
        });

        it('renders the selected map index, name, and lore hint in the bottom ribbon', () => {
            mockGame.map1Unlocked = true;

            menu.draw(ctx);

            const texts = ctx.fillText.mock.calls.map(args => args[0]);
            expect(texts).toContain('MAP 1');
            expect(texts).toContain('LUNAR GLADE');
            expect(texts).toContain('TAB FOR ENEMY LORE');
        });

        it('hides the lore hint text while the saving sprite is visible', () => {
            mockGame.map1Unlocked = true;
            menu.showSavingSprite = true;

            menu.draw(ctx);

            const texts = ctx.fillText.mock.calls.map(args => args[0]);
            expect(texts).not.toContain('TAB FOR ENEMY LORE');
        });

        it('draws saving sprites when showSavingSprite is true', () => {
            jest.spyOn(menu.savingAnimation, 'draw');
            jest.spyOn(menu.savingBookAnimation, 'draw');
            menu.showSavingSprite = true;

            menu.draw(ctx);

            expect(menu.savingAnimation.draw).toHaveBeenCalledWith(ctx);
            expect(menu.savingBookAnimation.draw).toHaveBeenCalledWith(ctx);
        });

        it('draws the stars sticker when there is any boss progress (menu not in-game)', () => {
            menu.menuActive = false;
            menu.menuInGame = false;
            menu.showStarsSticker = true;

            mockGame.elyvorgDefeated = true;

            ctx.drawImage.mockClear();
            menu.draw(ctx);

            const drawnImages = ctx.drawImage.mock.calls.map(call => call[0]);

            expect(drawnImages).toContain(menu.greenBandImage);

            expect(
                drawnImages.includes(menu.filledStarMiddleImage) ||
                drawnImages.includes(menu.blankStarMiddleImage)
            ).toBe(true);

            expect(drawnImages).toContain(menu.storyCompleteTextImage);

            expect(ctx.globalAlpha).toBe(0.9);
        });
    });

    describe('online co-op: the map screen both players share', () => {
        const SHARED = '1333000333';
        let coop;
        let drawn;

        beforeEach(() => {
            Object.assign(mockGame, {
                map1Unlocked: true, map2Unlocked: true, map3Unlocked: true, map4Unlocked: true,
                bonusMap1Unlocked: true, bonusMap2Unlocked: true, bonusMap3Unlocked: true,
            });
            coop = { onMapScreen: true, isHost: true, partnerName: 'Ember', sharedNodes: SHARED, pickMap: jest.fn(), partnerOnMap: null };
            mockGame.coop = coop;
            mockGame.canSelectForestMap = true;

            drawn = { arcs: [], lines: [], images: [], texts: [] };
            const saved = [];
            let dash = [];
            ctx.save.mockImplementation(() => saved.push([ctx.globalAlpha, ctx.filter]));
            ctx.restore.mockImplementation(() => { [ctx.globalAlpha, ctx.filter] = saved.pop() ?? [1, 'none']; });
            ctx.setLineDash.mockImplementation((pattern) => { dash = pattern; });
            ctx.arc.mockImplementation((x, y) => drawn.arcs.push({ x, y, alpha: ctx.globalAlpha, dash }));
            ctx.moveTo.mockImplementation((x, y) => drawn.lines.push({ x, y, alpha: ctx.globalAlpha }));
            ctx.drawImage.mockImplementation((img) => drawn.images.push({ img, alpha: ctx.globalAlpha }));
            ctx.fillText.mockImplementation((text) => drawn.texts.push({ text, filter: ctx.filter }));
        });

        const alphaOfNode = (index) => {
            const circle = menu.circleOptions[index];
            return drawn.arcs.find((arc) => arc.x === circle.x && arc.y === circle.y)?.alpha;
        };
        const hasDashedRing = (index) => {
            const circle = menu.circleOptions[index];
            return drawn.arcs.some((arc) => arc.x === circle.x && arc.y === circle.y && arc.dash.length > 0);
        };
        const alphaOfLine = (from, to) => {
            const a = menu.circleOptions[from];
            const b = menu.circleOptions[to];
            const d = Math.hypot(b.x - a.x, b.y - a.y);
            const x = a.x + ((b.x - a.x) / d) * a.radius;
            const y = a.y + ((b.y - a.y) / d) * a.radius;
            return drawn.lines.find((line) => Math.abs(line.x - x) < 0.01 && Math.abs(line.y - y) < 0.01)?.alpha;
        };
        const firedogImages = () => drawn.images.filter((d) => d.img !== menu.backgroundImage && d.img !== menu.backgroundImageNight);

        it("shows every map either player has, the ones only one has faint, and nobody's locked maps", () => {
            expect([0, 1, 2, 3, 4, 7, 8, 9].map((i) => menu.isNodeUnlocked(i))).toEqual([true, true, true, true, false, true, true, true]);
            expect([0, 1, 2, 3, 7, 8, 9].map((i) => menu.isNodePartly(i))).toEqual([false, true, true, true, true, true, true]);

            menu.draw(ctx);

            expect(alphaOfNode(0)).toBe(1);
            expect([1, 2, 3, 7, 8, 9].map(alphaOfNode)).toEqual([0.6, 0.6, 0.6, 0.6, 0.6, 0.6]);
            expect([1, 2, 3, 7, 8, 9].every(hasDashedRing)).toBe(true);
            expect(hasDashedRing(0)).toBe(false);
            expect(alphaOfNode(4)).toBeUndefined();
            expect(alphaOfLine(0, 1)).toBe(0.6);
            expect(alphaOfLine(1, 2)).toBe(0.6);
            expect(alphaOfLine(3, 4)).toBeUndefined();
            expect(alphaOfLine(1, 7)).toBe(0.6);
            expect(alphaOfLine(8, 9)).toBe(0.6);
        });

        it('the cursor can rest on a faint map, its Firedog faint there', () => {
            menu.selectedCircleIndex = 0;
            menu.handleKeyDown({ key: 'ArrowRight' });
            expect(menu.selectedCircleIndex).toBe(1);

            menu.draw(ctx);
            expect(firedogImages().length).toBeGreaterThan(0);
            expect(firedogImages().every((d) => d.alpha === 0.45)).toBe(true);

            drawn.images.length = 0;
            menu.selectedCircleIndex = 0;
            menu.draw(ctx);
            expect(firedogImages().length).toBeGreaterThan(0);
            expect(firedogImages().every((d) => d.alpha === 1)).toBe(true);
        });

        it('Enter on a map only one has picks nothing, and says who has not unlocked it', () => {
            menu.selectedCircleIndex = 1;
            menu.handleMenuSelection();
            expect(coop.pickMap).not.toHaveBeenCalled();
            expect(menu.lockedNoticeText).toBe("EMBER HASN'T UNLOCKED THIS MAP");

            mockGame.map2Unlocked = false;
            menu.handleMenuSelection();
            expect(menu.lockedNoticeText).toBe("YOU HAVEN'T UNLOCKED THIS MAP");

            coop.isHost = false;
            menu.handleMenuSelection();
            expect(menu.lockedNoticeText).toBe("YOU HAVEN'T UNLOCKED THIS MAP");
            expect(coop.pickMap).not.toHaveBeenCalled();
        });

        it('the host picks a map both have', () => {
            menu.selectedCircleIndex = 0;
            menu.handleMenuSelection();
            expect(coop.pickMap).toHaveBeenCalledWith('Map1');
        });

        it('Bonus Map 3 both have but one has sealed: unavailable, and for whom', () => {
            coop.sharedNodes = '1111111112';
            menu.selectedCircleIndex = 9;
            mockGame.glacikalDefeated = true;
            mockGame.elyvorgDefeated = true;
            menu.handleMenuSelection();
            expect(menu.lockedNoticeText).toBe('UNAVAILABLE FOR EMBER');

            mockGame.elyvorgDefeated = false;
            menu.handleMenuSelection();
            expect(menu.lockedNoticeText).toBe('UNAVAILABLE!');
            expect(coop.pickMap).not.toHaveBeenCalled();
        });

        it('a map this player has not unlocked keeps its name hidden; one they have shows it', () => {
            const name = MAP_DISPLAY_NAMES.Map2.toUpperCase();
            menu.selectedCircleIndex = 1;
            menu.draw(ctx);
            expect(drawn.texts.find((t) => t.text === name).filter).toBe('none');

            drawn.texts.length = 0;
            mockGame.map2Unlocked = false;
            menu.draw(ctx);
            expect(drawn.texts.find((t) => t.text === name).filter).toBe('blur(8px)');
        });

        it('the night of the story goes by where both players are', () => {
            coop.sharedNodes = '1100000000';
            expect(menu.isNightMode()).toBe(true);
            coop.sharedNodes = '1130000000';
            expect(menu.isNightMode()).toBe(true);
            coop.sharedNodes = '1110000000';
            expect(menu.isNightMode()).toBe(false);
        });

        it("alone (no shared view), the map screen is this player's own", () => {
            coop.sharedNodes = null;
            expect([1, 2, 4, 7].map((i) => menu.isNodeUnlocked(i))).toEqual([true, true, false, true]);
            expect(menu.isNodePartly(1)).toBe(false);
        });
    });
});