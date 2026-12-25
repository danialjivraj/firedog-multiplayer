import { isLocalNight } from '../utils/timeOfDay.js';
import { BOSS_MAP_MAX_DISTANCE, MAP_DISPLAY_NAMES, MAP_THEME_COLORS } from '../config/constants.js';
import {
    FIREDOG_FRAME,
    getSkinElement,
    COSMETIC_LAYER_ORDER,
    getCosmeticElement,
    getCosmeticChromaDegFromState,
    drawWithOptionalHue,
} from '../config/skinsAndCosmetics.js';
import { SKIN_FX_CHANNEL_MENU, drawSkinFx } from '../animations/skinFx.js';
import { BaseMenu } from './baseMenu.js';
import { MENU_COLORS } from './dom/menuTheme.js';
import {
    Map1StartCutscene, Map2StartCutscene, Map3StartCutscene, Map4StartCutscene, Map5StartCutscene, Map6StartCutscene, Map7StartCutscene,
    BonusMap1StartCutscene, BonusMap2StartCutscene, BonusMap3StartCutscene
} from '../cutscene/storyCutscenes.js';
import {
    Map1, Map2, Map3, Map4, Map5, Map6, Map7, BonusMap1, BonusMap2, BonusMap3,
} from '../background/maps.js';
import { SavingAnimation, SavingBookAnimation } from '../animations/savingAnimation.js';
import { Cabin } from '../entities/cabin.js';
import { Penguini } from '../entities/penguini.js';
import { playersOf } from '../multiplayer/targeting.js';
import { MAP_IDS, NODE_OPEN, NODE_SEALED } from '../multiplayer/net/protocol.js';
import { NODE_PARTLY } from './multiplayer/mapChoices.js';
import { NAME_TAG_COLOURS, drawNameTags } from '../multiplayer/nameTags.js';

const UNLOCK_ANIM_DELAY_MS = 800;
const UNLOCK_LINE_END_MS = 2700;
const UNLOCK_SCALE_START_MS = 2400;
const UNLOCK_ANIM_TOTAL_MS = 3800;

const SHARED_NODE_OFFSET = 18;
// Online co-op: a map only one player has is drawn this faint, with a dashed ring of this colour.
const PARTLY_ALPHA = 0.6;
const PARTLY_RING = 'rgba(255, 255, 255, 0.85)';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export class ForestMapMenu extends BaseMenu {
    constructor(game) {
        const circleOptions = [
            { x: 700, y: 200, radius: 20 },  // Map 1 (0)
            { x: 970, y: 195, radius: 20 },  // Map 2 (1)
            { x: 1140, y: 205, radius: 20 }, // Map 3 (2)
            { x: 1300, y: 300, radius: 20 }, // Map 4 (3)
            { x: 1427, y: 396, radius: 20 }, // Map 5 (4)
            { x: 1355, y: 500, radius: 20 }, // Map 6 (5)
            { x: 1210, y: 620, radius: 20 }, // Map 7 (6)

            { x: 883, y: 97, radius: 18 },   // Bonus Map 1 (7)
            { x: 1670, y: 484, radius: 18 }, // Bonus Map 2 (8)
            { x: 1570, y: 205, radius: 18 }, // Bonus Map 3 (9)
        ];
        super(game);

        this.mapNames = {
            map1: MAP_DISPLAY_NAMES.Map1,
            map2: MAP_DISPLAY_NAMES.Map2,
            map3: MAP_DISPLAY_NAMES.Map3,
            map4: MAP_DISPLAY_NAMES.Map4,
            map5: MAP_DISPLAY_NAMES.Map5,
            map6: MAP_DISPLAY_NAMES.Map6,
            map7: MAP_DISPLAY_NAMES.Map7,
            bonus1: MAP_DISPLAY_NAMES.BonusMap1,
            bonus2: MAP_DISPLAY_NAMES.BonusMap2,
            bonus3: MAP_DISPLAY_NAMES.BonusMap3,
        };

        const themeColors = MAP_THEME_COLORS.forestMap;
        this.mapColors = {
            map1:   themeColors.Map1,
            map2:   themeColors.Map2,
            map3:   themeColors.Map3,
            map4:   themeColors.Map4,
            map5:   themeColors.Map5,
            map6:   themeColors.Map6,
            map7:   themeColors.Map7,
            bonus1: themeColors.BonusMap1,
            bonus2: themeColors.BonusMap2,
            bonus3: themeColors.BonusMap3,
        };

        this.defaultMapColor = {
            fill: 'white',
            stroke: 'black',
            strokeBlur: 3,
        };

        this.circleOptions = circleOptions;
        this.selectedCircleIndex = 0;
        this.showSavingSprite = false;
        this.savingAnimation = new SavingAnimation(this.game);
        this.savingBookAnimation = new SavingBookAnimation(this.game);

        this.backgroundImage = document.getElementById('forestmap');
        this.backgroundImageNight = document.getElementById('forestmapNight');

        this.fixedLeftRibbonWidth = null;

        this.lockedNoticeText = '';
        this.lockedNoticeTimer = 0;

        this.unlockSnapshot = null;
        this.pendingUnlocks = new Set();
        this.unlockAnimTimer = 0;
        this._wasSavingSprite = false;
    }

    getMapOptions() {
        return [
            { Map: Map1, maxDistance: 200, winningCoins: 250, environment: null, Cutscene: Map1StartCutscene },
            { Map: Map2, maxDistance: 240, winningCoins: 270, environment: null, Cutscene: Map2StartCutscene },
            { Map: Map3, maxDistance: 270, winningCoins: 290, environment: 'underwater', Cutscene: Map3StartCutscene },
            { Map: Map4, maxDistance: 240, winningCoins: 350, environment: null, Cutscene: Map4StartCutscene },
            { Map: Map5, maxDistance: 250, winningCoins: 380, environment: null, Cutscene: Map5StartCutscene },
            { Map: Map6, maxDistance: 250, winningCoins: 300, environment: null, Cutscene: Map6StartCutscene },
            { Map: Map7, maxDistance: BOSS_MAP_MAX_DISTANCE, winningCoins: 0, environment: null, Cutscene: Map7StartCutscene },
            { Map: BonusMap1, maxDistance: BOSS_MAP_MAX_DISTANCE, winningCoins: 150, environment: 'ice', Cutscene: BonusMap1StartCutscene },
            { Map: BonusMap2, maxDistance: 240, winningCoins: 280, environment: null, Cutscene: BonusMap2StartCutscene },
            { Map: BonusMap3, maxDistance: BOSS_MAP_MAX_DISTANCE, winningCoins: 210, environment: 'space', Cutscene: BonusMap3StartCutscene },
        ];
    }

    getMapOptionByClass(MapClass) {
        return this.getMapOptions().find((option) => option.Map === MapClass) || null;
    }

    applyMapOption(option) {
        if (!option) return;

        this.game.maxDistance = option.maxDistance;
        this.game.winningCoins = option.winningCoins;

        for (const player of playersOf(this.game)) {
            if (!player) continue;
            player.isUnderwater = option.environment === 'underwater';
            player.isIce = option.environment === 'ice';
            player.isSpace = option.environment === 'space';
        }
    }

    showLockedNotice(text = 'UNAVAILABLE!', durationMs = 1400) {
        this.lockedNoticeText = text;
        this.lockedNoticeTimer = durationMs;
    }

    sharedNodes() {
        return this.game.coop?.sharedNodes ?? null;
    }

    canEnterBonusMap3() {
        const shared = this.sharedNodes();
        if (shared) return shared[9] === NODE_OPEN;
        return !!this.game.glacikalDefeated && !!this.game.elyvorgDefeated;
    }

    isBonusMap3Sealed() {
        const shared = this.sharedNodes();
        if (shared) return shared[9] === NODE_SEALED;
        return !!this.game.bonusMap3Unlocked && !this.canEnterBonusMap3();
    }

    ownBonusMap3Sealed() {
        return !!this.game.bonusMap3Unlocked && !(this.game.glacikalDefeated && this.game.elyvorgDefeated);
    }

    isNodePartly(index) {
        return this.sharedNodes()?.[index] === NODE_PARTLY;
    }

    bothHaveNode(index) {
        const node = this.sharedNodes()?.[index];
        return node === NODE_OPEN || node === NODE_SEALED;
    }

    handleMenuSelection() {
        super.handleMenuSelection();
        const circleIndex = this.selectedCircleIndex;
        const coop = this.game.coop;

        if (coop?.onMapScreen && this.isNodePartly(circleIndex)) {
            this.game.audioHandler.menu.playSound('optionHoveredSound', false, true);
            const who = this.ownNodeUnlocked(circleIndex)
                ? `${String(coop.partnerName ?? 'The other player').toUpperCase()} HASN'T`
                : "YOU HAVEN'T";
            this.showLockedNotice(`${who} UNLOCKED THIS MAP`, 2000);
            return;
        }

        if (coop?.onMapScreen && !coop.isHost) {
            this.game.audioHandler.menu.playSound('optionHoveredSound', false, true);
            this.showLockedNotice(`${String(coop.partnerName ?? 'The host').toUpperCase()} CHOOSES THE MAP`, 2000);
            return;
        }

        if (circleIndex === 9 && !this.canEnterBonusMap3()) {
            this.game.audioHandler.menu.playSound('optionHoveredSound', false, true);
            const forPartner = coop?.onMapScreen && !this.ownBonusMap3Sealed();
            this.showLockedNotice(forPartner
                ? `UNAVAILABLE FOR ${String(coop.partnerName ?? 'The other player').toUpperCase()}`
                : 'UNAVAILABLE!');
            return;
        }

        const mapOptions = this.getMapOptions();
        const entry = mapOptions[circleIndex];
        if (!entry) {
            this.game.audioHandler.menu.playSound('optionHoveredSound', false, true);
            return;
        }

        if (coop?.onMapScreen) {
            const cannot = coop.cannotPick;
            if (cannot) {
                this.game.audioHandler.menu.playSound('optionHoveredSound', false, true);
                this.showLockedNotice(cannot, 2000);
                return;
            }
            coop.pickMap(MAP_IDS[circleIndex]);
            return;
        }

        const { Map, Cutscene } = entry;
        this.applyMapOption(entry);

        const mapCutscene = new Cutscene(this.game);
        this.game.startCutscene(mapCutscene);
        mapCutscene.displayDialogue();

        const map = new Map(this.game);
        this.setMap(map);

        this.takeUnlockSnapshot();

        this.game.menu.main.closeAllMenus();
    }

    handleEscape() {
        const coop = this.game.coop;
        if (!coop?.onMapScreen) return false;
        this.game.openMenu(this.game.menu.leaveGame, 1);
        return true;
    }

    isNightMode() {
        const storyNight = this.sharedNodes()
            ? this.bothHaveNode(1) && !this.bothHaveNode(2)
            : this.game.map2Unlocked && this.game.map3Unlocked === false;
        const clockNight = isLocalNight(20, 6);
        return storyNight || clockNight;
    }

    getCurrentMapIcon() {
        const skinKey = this.game.menu.wardrobe?.currentSkinKey || 'defaultSkin';
        return getSkinElement(skinKey) || getSkinElement('defaultSkin') || null;
    }

    getCurrentCosmeticIconsInLayerOrder() {
        const wardrobe = this.game.menu.wardrobe;
        const chromaState = wardrobe.getCurrentCosmeticsChromaState() || {};

        const out = [];

        for (const slot of COSMETIC_LAYER_ORDER) {
            const key = wardrobe.getCurrentCosmeticKey(slot) || 'none';

            if (key === 'none') {
                out.push({ slot, key, img: null, hueDeg: 0 });
                continue;
            }

            const img = getCosmeticElement(slot, key) || null;
            const hueDeg = getCosmeticChromaDegFromState(slot, key, chromaState);

            out.push({ slot, key, img, hueDeg });
        }

        return out;
    }

    getCurrentMapLook() {
        return {
            skinKey: this.game.menu.wardrobe?.currentSkinKey || 'defaultSkin',
            skinIcon: this.getCurrentMapIcon(),
            cosmeticIcons: this.getCurrentCosmeticIconsInLayerOrder(),
        };
    }

    getPartnerMapLook(look) {
        const skinKey = look?.skinKey || 'defaultSkin';
        return {
            skinKey,
            skinIcon: getSkinElement(skinKey) || getSkinElement('defaultSkin') || null,
            cosmeticIcons: (look?.cosmetics ?? []).map((c) => ({
                img: getCosmeticElement(c.slot, c.key) || null,
                hueDeg: c.hueDeg,
            })),
        };
    }

    drawMapFiredog(context, look, px, py, { sealed, isNight, faded = false }) {
        const FRAME_W = FIREDOG_FRAME.width;
        const FRAME_H = FIREDOG_FRAME.height;

        const TARGET_H = 53;
        const scale = TARGET_H / FRAME_H;

        const drawFrame0WithHue = (img, withGlow, hueDeg = 0) => {
            if (!img) return;

            const dw = FRAME_W * scale;
            const dh = FRAME_H * scale;

            if (withGlow) {
                context.shadowColor = sealed
                    ? 'rgba(255, 60, 60, 0.9)'
                    : (isNight ? 'orange' : 'white');
                context.shadowBlur = 10;
            } else {
                context.shadowColor = 'transparent';
                context.shadowBlur = 0;
            }

            drawWithOptionalHue(context, { hueDeg }, () => {
                context.drawImage(
                    img,
                    0, 0, FRAME_W, FRAME_H,
                    px - dw / 2,
                    py - dh / 2,
                    dw, dh
                );
            });
        };

        const fxOpts = {
            img: look.skinIcon,
            sx: 0, sy: 0, sw: FRAME_W, sh: FRAME_H,
            dx: px - (FRAME_W * scale) / 2,
            dy: py - (FRAME_H * scale) / 2,
            dw: FRAME_W * scale,
            dh: FRAME_H * scale,
            channel: SKIN_FX_CHANNEL_MENU,
            freeze: true,
        };

        context.save();
        context.globalAlpha = (sealed || faded) ? 0.45 : 1.0;

        if (!drawSkinFx(context, look.skinKey, fxOpts)) {
            drawFrame0WithHue(look.skinIcon, true, 0);
        }

        for (const c of look.cosmeticIcons) {
            drawFrame0WithHue(c.img, false, c.hueDeg);
        }

        context.restore();
    }

    mapFiredogBox(px, py) {
        const height = 53;
        const width = FIREDOG_FRAME.width * (height / FIREDOG_FRAME.height);
        return { x: px - width / 2, y: py - height / 2, width };
    }

    drawStraightConnection(context, fromCircle, toCircle, progress = 1) {
        progress = clamp01(progress);
        if (progress <= 0) return;

        const dx = toCircle.x - fromCircle.x;
        const dy = toCircle.y - fromCircle.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (!dist) return;

        const startX = fromCircle.x + (dx / dist) * fromCircle.radius;
        const startY = fromCircle.y + (dy / dist) * fromCircle.radius;
        const fullEndX = toCircle.x - (dx / dist) * toCircle.radius;
        const fullEndY = toCircle.y - (dy / dist) * toCircle.radius;
        const endX = startX + (fullEndX - startX) * progress;
        const endY = startY + (fullEndY - startY) * progress;

        context.beginPath();
        context.moveTo(startX, startY);
        context.lineTo(endX, endY);
        context.strokeStyle = 'rgba(0, 0, 0, 0.5)';
        context.lineWidth = 4;
        context.stroke();
        context.closePath();
    }

    drawElbowConnection(context, fromCircle, toCircle, offset = 35, offsetAdjust = { x: -5, y: -15 }, progress = 1) {
        progress = clamp01(progress);
        if (progress <= 0) return;

        const dx = toCircle.x - fromCircle.x;
        const dy = toCircle.y - fromCircle.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (!dist) return;

        const startX = fromCircle.x + (dx / dist) * fromCircle.radius;
        const startY = fromCircle.y + (dy / dist) * fromCircle.radius;
        const endX = toCircle.x - (dx / dist) * toCircle.radius;
        const endY = toCircle.y - (dy / dist) * toCircle.radius;

        const midX = (startX + endX) / 2;
        const midY = (startY + endY) / 2;

        let perpX = -dy / dist;
        let perpY = dx / dist;

        if (perpY > 0) {
            perpX = -perpX;
            perpY = -perpY;
        }

        const elbowX = midX + perpX * offset + offsetAdjust.x;
        const elbowY = midY + perpY * offset + offsetAdjust.y;

        context.save();
        context.beginPath();
        context.moveTo(startX, startY);

        if (progress >= 1) {
            context.lineTo(elbowX, elbowY);
            context.lineTo(endX, endY);
        } else if (progress <= 0.5) {
            const p = progress * 2;
            context.lineTo(startX + (elbowX - startX) * p, startY + (elbowY - startY) * p);
        } else {
            context.lineTo(elbowX, elbowY);
            const p = (progress - 0.5) * 2;
            context.lineTo(elbowX + (endX - elbowX) * p, elbowY + (endY - elbowY) * p);
        }

        context.strokeStyle = 'rgba(0, 0, 0, 0.5)';
        context.lineWidth = 4;
        context.stroke();
        context.closePath();
        context.restore();
    }

    getMapKeyByIndex(index) {
        if (index >= 0 && index <= 6) return `map${index + 1}`;
        if (index === 7) return 'bonus1';
        if (index === 8) return 'bonus2';
        if (index === 9) return 'bonus3';
        return null;
    }

    computeMapNameParts(idx) {
        const nameKey = this.getMapKeyByIndex(idx);
        const rawName = nameKey ? (this.mapNames[nameKey] || '') : '';

        let mapIndexLabel = '';
        let mapNameLabel = rawName ? rawName.toUpperCase() : '';

        if (idx >= 0 && idx <= 6) {
            mapIndexLabel = `MAP ${idx + 1}`;
        } else if (idx >= 7 && idx <= 9) {
            const bonusNumber = idx - 6;
            mapIndexLabel = `BONUS MAP ${bonusNumber}`;
        }

        const colorCfg = (nameKey && this.mapColors[nameKey]) || this.defaultMapColor;

        return { nameKey, mapIndexLabel, mapNameLabel, colorCfg };
    }

    drawRibbonBackgroundsAndLines(context, ribbonY, ribbonHeight, loreText, isNight, showRightRibbon = true) {
        const leftExtra = 120;
        const rightExtra = 120;

        context.font = '40px Love Ya Like A Sister';

        // left ribbon width
        if (!this.fixedLeftRibbonWidth) {
            let longestName = '';
            for (const key in this.mapNames) {
                const value = this.mapNames[key] || '';
                if (value.length > longestName.length) longestName = value;
            }
            const sampleText = longestName.toUpperCase();
            const sampleWidth = context.measureText(sampleText).width;
            this.fixedLeftRibbonWidth = sampleWidth + leftExtra;
        }

        const leftRibbonWidth = this.fixedLeftRibbonWidth;
        const leftRibbonX = 0;

        // left background
        let leftRibbonGradient = context.createLinearGradient(leftRibbonX, ribbonY, leftRibbonX + leftRibbonWidth, ribbonY);
        if (isNight) {
            leftRibbonGradient.addColorStop(0.00, 'rgba(0, 0, 0, 0.95)');
            leftRibbonGradient.addColorStop(0.60, 'rgba(0, 0, 0, 0.85)');
            leftRibbonGradient.addColorStop(1.00, 'rgba(0, 0, 0, 0.00)');
        } else {
            leftRibbonGradient.addColorStop(0.00, 'rgba(0, 0, 0, 0.75)');
            leftRibbonGradient.addColorStop(0.60, 'rgba(0, 0, 0, 0.60)');
            leftRibbonGradient.addColorStop(1.00, 'rgba(0, 0, 0, 0.00)');
        }
        context.fillStyle = leftRibbonGradient;
        context.fillRect(leftRibbonX, ribbonY, leftRibbonWidth, ribbonHeight);

        // right background
        let rightRibbonX = 0;
        let rightRibbonWidth = 0;
        if (showRightRibbon) {
            const loreTextWidth = context.measureText(loreText).width;
            rightRibbonWidth = loreTextWidth + rightExtra;
            rightRibbonX = this.game.width - rightRibbonWidth;

            let rightRibbonGradient = context.createLinearGradient(rightRibbonX, ribbonY, rightRibbonX + rightRibbonWidth, ribbonY);
            if (isNight) {
                rightRibbonGradient.addColorStop(0.00, 'rgba(0, 0, 0, 0.00)');
                rightRibbonGradient.addColorStop(0.40, 'rgba(0, 0, 0, 0.85)');
                rightRibbonGradient.addColorStop(1.00, 'rgba(0, 0, 0, 0.95)');
            } else {
                rightRibbonGradient.addColorStop(0.00, 'rgba(0, 0, 0, 0.00)');
                rightRibbonGradient.addColorStop(0.40, 'rgba(0, 0, 0, 0.60)');
                rightRibbonGradient.addColorStop(1.00, 'rgba(0, 0, 0, 0.75)');
            }
            context.fillStyle = rightRibbonGradient;
            context.fillRect(rightRibbonX, ribbonY, rightRibbonWidth, ribbonHeight);
        }

        const lineHeight = 2;
        const lineY = ribbonY;

        // left line
        let leftLineGradient = context.createLinearGradient(leftRibbonX, lineY, leftRibbonX + leftRibbonWidth, lineY);
        if (isNight) {
            leftLineGradient.addColorStop(0.00, 'rgba(255, 165, 0, 0.85)');
            leftLineGradient.addColorStop(0.65, 'rgba(255, 165, 0, 0.55)');
            leftLineGradient.addColorStop(1.00, 'rgba(255, 165, 0, 0.00)');
        } else {
            leftLineGradient.addColorStop(0.00, 'rgba(255, 255, 255, 0.50)');
            leftLineGradient.addColorStop(0.65, 'rgba(255, 255, 255, 0.35)');
            leftLineGradient.addColorStop(1.00, 'rgba(255, 255, 255, 0.00)');
        }
        context.fillStyle = leftLineGradient;
        context.fillRect(leftRibbonX, lineY, leftRibbonWidth, lineHeight);

        // right line
        if (showRightRibbon) {
            let rightLineGradient = context.createLinearGradient(rightRibbonX, lineY, rightRibbonX + rightRibbonWidth, lineY);
            if (isNight) {
                rightLineGradient.addColorStop(0.00, 'rgba(255, 165, 0, 0.00)');
                rightLineGradient.addColorStop(0.35, 'rgba(255, 165, 0, 0.55)');
                rightLineGradient.addColorStop(1.00, 'rgba(255, 165, 0, 0.85)');
            } else {
                rightLineGradient.addColorStop(0.00, 'rgba(255, 255, 255, 0.00)');
                rightLineGradient.addColorStop(0.35, 'rgba(255, 255, 255, 0.35)');
                rightLineGradient.addColorStop(1.00, 'rgba(255, 255, 255, 0.50)');
            }
            context.fillStyle = rightLineGradient;
            context.fillRect(rightRibbonX, lineY, rightRibbonWidth, lineHeight);
        }
    }

    isNodeUnlocked(index) {
        const shared = this.sharedNodes();
        if (shared) {
            const node = shared[index];
            return node === NODE_OPEN || node === NODE_SEALED || node === NODE_PARTLY;
        }
        return this.ownNodeUnlocked(index);
    }

    ownNodeUnlocked(index) {
        if (index >= 0 && index <= 6) {
            return !!this.game[`map${index + 1}Unlocked`];
        } else if (index === 7) {
            return !!this.game.bonusMap1Unlocked;
        } else if (index === 8) {
            return !!this.game.bonusMap2Unlocked;
        } else if (index === 9) {
            return !!this.game.bonusMap3Unlocked;
        }
        return false;
    }

    takeUnlockSnapshot() {
        this.unlockSnapshot = new Set();
        for (let i = 0; i < this.circleOptions.length; i++) {
            if (this.isNodeUnlocked(i)) this.unlockSnapshot.add(i);
        }
    }

    startUnlockAnimationFromSnapshot() {
        this.pendingUnlocks = new Set();
        this.unlockAnimTimer = 0;
        if (!this.unlockSnapshot) return;
        for (let i = 0; i < this.circleOptions.length; i++) {
            if (this.isNodeUnlocked(i) && !this.unlockSnapshot.has(i)) {
                this.pendingUnlocks.add(i);
            }
        }
        this.unlockSnapshot = null;
    }

    getUnlockLineProgress(destIndex) {
        if (!this.pendingUnlocks.has(destIndex)) return 1;
        const t = (this.unlockAnimTimer - UNLOCK_ANIM_DELAY_MS)
            / (UNLOCK_LINE_END_MS - UNLOCK_ANIM_DELAY_MS);
        return easeOutCubic(clamp01(t));
    }

    getUnlockNodeScale(destIndex) {
        if (!this.pendingUnlocks.has(destIndex)) return 1;
        const t = (this.unlockAnimTimer - UNLOCK_SCALE_START_MS)
            / (UNLOCK_ANIM_TOTAL_MS - UNLOCK_SCALE_START_MS);
        return clamp01(easeOutBack(clamp01(t)));
    }

    getUnlockGlowFlash(destIndex) {
        if (!this.pendingUnlocks.has(destIndex)) return 0;
        const t = (this.unlockAnimTimer - UNLOCK_SCALE_START_MS)
            / (UNLOCK_ANIM_TOTAL_MS - UNLOCK_SCALE_START_MS);
        const c = clamp01(t);
        return Math.sin(c * Math.PI);
    }

    getUnlockedCircles() {
        return this.circleOptions.filter((_, idx) => this.isNodeUnlocked(idx));
    }

    handleMouseWheel(event) {
        if (this.menuActive && this.game.canSelectForestMap) {
            const delta = Math.sign(event.deltaY);
            const unlockedCircles = this.getUnlockedCircles();

            if (this.game.canSelectForestMap && unlockedCircles.length > 0) {
                const indexChange = delta > 0 ? -1 : 1;

                if (!this.scrollCooldown) {
                    let newIndex = this.selectedCircleIndex + indexChange;

                    const unlockedIndices = unlockedCircles.map(c => this.circleOptions.indexOf(c));
                    const currentUnlockedPos = unlockedIndices.indexOf(this.selectedCircleIndex);
                    let newUnlockedPos = currentUnlockedPos + indexChange;
                    newUnlockedPos = Math.max(0, Math.min(unlockedIndices.length - 1, newUnlockedPos));
                    newIndex = unlockedIndices[newUnlockedPos];

                    if (newIndex !== this.selectedCircleIndex) {
                        this.selectedCircleIndex = newIndex;
                        this.game.audioHandler.menu.playSound('optionHoveredSound', false, true);
                    }

                    this.scrollCooldown = true;
                    setTimeout(() => { this.scrollCooldown = false; }, 20);
                }
            }
        }
    }

    handleMouseMove(event) {
        if (this.menuActive && this.game.canSelectForestMap) {
            const rect = this.game.canvas.getBoundingClientRect();
            const scaleX = this.game.canvas.width / rect.width;
            const scaleY = this.game.canvas.height / rect.height;

            const mouseX = (event.clientX - rect.left) * scaleX;
            const mouseY = (event.clientY - rect.top) * scaleY;

            const unlockedCircles = this.getUnlockedCircles();

            for (let i = 0; i < unlockedCircles.length; i++) {
                const circle = unlockedCircles[i];
                const distanceSquared = (mouseX - circle.x) ** 2 + (mouseY - circle.y) ** 2;
                const radiusSquared = circle.radius ** 2;

                if (distanceSquared <= radiusSquared) {
                    const newSelectedCircleIndex = this.circleOptions.indexOf(circle);
                    if (newSelectedCircleIndex !== this.selectedCircleIndex) {
                        this.selectedCircleIndex = newSelectedCircleIndex;
                        this.game.audioHandler.menu.playSound('optionHoveredSound', false, true);
                    }
                    break;
                }
            }
        }
    }

    resetSelectedCircleIndex() {
        this.selectedCircleIndex = 0;
    }

    selectNextAfterClear(currentMapName) {
        const targetIndexByMap = {
            Map1: 1, Map2: 2, Map3: 3, Map4: 4, Map5: 5, Map6: 6,
            BonusMap1: 1, BonusMap2: 9, BonusMap3: 3,
        };

        let nextIndex = currentMapName && currentMapName in targetIndexByMap
            ? targetIndexByMap[currentMapName]
            : this.selectedCircleIndex + 1;

        const maxIdx = this.circleOptions.length - 1;
        nextIndex = Math.max(0, Math.min(maxIdx, nextIndex));

        if (this.isNodeUnlocked(nextIndex)) {
            this.selectedCircleIndex = nextIndex;
        }

        this.game.audioHandler.menu.playSound("optionHoveredSound", false, true);
    }

    handleKeyDown(event) {
        if (this.menuActive) {
            const unlockedCircles = this.getUnlockedCircles();
            if (this.game.canSelectForestMap) {
                const unlockedIndices = unlockedCircles.map(c => this.circleOptions.indexOf(c));
                const pos = unlockedIndices.indexOf(this.selectedCircleIndex);

                if (event.key === 'ArrowLeft') {
                    if (pos > 0) {
                        this.selectedCircleIndex = unlockedIndices[pos - 1];
                        this.game.audioHandler.menu.playSound('optionHoveredSound', false, true);
                    }
                } else if (event.key === 'ArrowRight') {
                    if (pos !== -1 && pos < unlockedIndices.length - 1) {
                        this.selectedCircleIndex = unlockedIndices[pos + 1];
                        this.game.audioHandler.menu.playSound('optionHoveredSound', false, true);
                    }
                } else if (event.key === 'Enter') {
                    if (unlockedCircles.length > 0) {
                        this.handleMenuSelection();
                    }
                }
            }
        }
    }

    setMap(map) {
        this.game.background = map;
        this.game.currentMap = map.constructor.name;

        const cabinY = this.game.height - 375;

        if (map instanceof Map1) {
            this.game.cabin = new Cabin(this.game, 'map1cabin', 630, 375, cabinY);
            this.game.penguini = new Penguini(this.game, 105.52380952380952380952380952381, 165, 'penguinBatSprite', 20);
        } else if (map instanceof Map2) {
            this.game.cabin = new Cabin(this.game, 'map2cabin', 630, 375, cabinY - 5);
            this.game.penguini = new Penguini(this.game, 105.52380952380952380952380952381, 165, 'penguinBatSprite', 20);
        } else if (map instanceof Map3) {
            this.game.cabin = new Cabin(this.game, 'map3submarine', 752, 474, cabinY - 100);
            this.game.penguini = new Penguini(this.game, 105.52380952380952380952380952381, 165, 'penguinBatSprite', 20);
        } else if (map instanceof Map4) {
            this.game.cabin = new Cabin(this.game, 'map4cabin', 630, 375, cabinY);
            this.game.penguini = new Penguini(this.game, 139.325, 140, 'penguinPistolSprite', 39);
        } else if (map instanceof Map5) {
            this.game.cabin = new Cabin(this.game, 'map5cabin', 630, 375, cabinY);
            this.game.penguini = new Penguini(this.game, 139.325, 140, 'penguinPistolSprite', 39);
        } else if (map instanceof Map6) {
            this.game.cabin = new Cabin(this.game, 'map6cabin', 630, 375, cabinY);
            this.game.penguini = new Penguini(this.game, 139.325, 140, 'penguinPistolSprite', 39);
        } else if (map instanceof Map7) {
            this.game.cabin = new Cabin(this.game, 'map7cave', 913, 618, 0);
            this.game.penguini = new Penguini(this.game, 185, 80, 'penguinDead', 0);
            this.game.penguini.y = this.game.height - this.game.penguini.height - this.game.groundMargin;
        } else if (map instanceof BonusMap1) {
            this.game.cabin = new Cabin(this.game, 'bonusmap1cabin', 630, 375, cabinY);
            this.game.penguini = new Penguini(this.game, 105.52380952380952380952380952381, 165, 'penguinBatSprite', 20);
        } else if (map instanceof BonusMap2) {
            this.game.cabin = new Cabin(this.game, 'bonusmap2cabin', 630, 375, cabinY);
            this.game.penguini = new Penguini(this.game, 139.325, 140, 'penguinPistolSprite', 39);
        } else if (map instanceof BonusMap3) {
            this.game.cabin = new Cabin(this.game, 'bonusmap3cabin', 630, 375, cabinY);
            this.game.penguini = new Penguini(this.game, 139.325, 140, 'penguinPistolSprite', 39);
        }
    }

    update(deltaTime) {
        this.game.audioHandler.menu.stopSound('criminalitySoundtrack');

        if (this.menuActive && this.justOpened && this.game.currentMap) {
            const name = this.game.currentMap;
            const mapIndexByName = {
                Map1: 0, Map2: 1, Map3: 2, Map4: 3, Map5: 4, Map6: 5, Map7: 6,
                BonusMap1: 7, BonusMap2: 8, BonusMap3: 9
            };
            const idx = mapIndexByName[name];
            if (idx !== undefined && this.isNodeUnlocked(idx)) {
                this.selectedCircleIndex = idx;
            }
            this.justOpened = false;
        }

        if (this.showSavingSprite && !this._wasSavingSprite) {
            this.startUnlockAnimationFromSnapshot();
        }
        this._wasSavingSprite = this.showSavingSprite;

        if (this.pendingUnlocks.size > 0) {
            this.unlockAnimTimer += deltaTime;
            if (this.unlockAnimTimer >= UNLOCK_ANIM_TOTAL_MS) {
                this.pendingUnlocks.clear();
                this.unlockAnimTimer = 0;
            }
        }

        if (this.showSavingSprite) {
            this.savingAnimation.update(deltaTime);
            this.savingBookAnimation.update(deltaTime);
        }

        if (this.lockedNoticeTimer > 0) {
            this.lockedNoticeTimer -= deltaTime;
            if (this.lockedNoticeTimer <= 0) {
                this.lockedNoticeTimer = 0;
                this.lockedNoticeText = '';
            }
        }
    }

    draw(context) {
        const isNight = this.isNightMode();

        if (this.menuActive) {
            const bg = isNight ? this.backgroundImageNight : this.backgroundImage;
            context.drawImage(bg, 0, 0, this.game.width, this.game.height);

            // map title
            context.save();
            context.font = '60px Love Ya Like A Sister';
            context.fillStyle = 'black';
            context.shadowColor = isNight ? 'orange' : 'white';
            context.shadowBlur = 10;
            context.shadowOffsetX = 2;
            context.shadowOffsetY = 2;

            const mapTextY = isNight ? 102 : 107;
            context.fillText('MAP', 270, mapTextY);
            context.restore();

            const partner = this.game.coop?.partnerOnMap ?? null;
            const partnerNode = partner && this.isNodeUnlocked(partner.node) ? partner.node : -1;
            const sharing = partnerNode !== -1 && partnerNode === this.selectedCircleIndex;
            const tags = [];

            // node drawing
            this.circleOptions.forEach((circle, index) => {
                if (!this.isNodeUnlocked(index)) return;

                const sealedBonus3 = (index === 9 && this.isBonusMap3Sealed());
                const partly = this.isNodePartly(index);
                const nodeScale = this.getUnlockNodeScale(index);
                const flash = this.getUnlockGlowFlash(index);
                const scaledRadius = circle.radius * nodeScale;

                if (nodeScale > 0) {
                    context.save();
                    if (partly) context.globalAlpha = PARTLY_ALPHA;
                    context.beginPath();
                    context.arc(circle.x, circle.y, scaledRadius, 0, Math.PI * 2);

                    context.fillStyle = sealedBonus3 ? 'rgba(20, 20, 20, 0.85)' : 'rgba(0, 0, 0, 0.6)';
                    context.shadowColor = sealedBonus3 ? 'rgba(255, 60, 60, 0.9)' : (isNight ? 'orange' : 'white');
                    const baseBlur = sealedBonus3 ? 20 : (isNight ? 14 : 30);
                    context.shadowBlur = baseBlur + flash * 40;

                    context.fill();
                    context.closePath();

                    // a dashed ring too, so the faded node shows on any background
                    if (partly) {
                        context.shadowBlur = 0;
                        context.setLineDash([4, 4]);
                        context.strokeStyle = PARTLY_RING;
                        context.lineWidth = 2;
                        context.beginPath();
                        context.arc(circle.x, circle.y, scaledRadius, 0, Math.PI * 2);
                        context.stroke();
                        context.closePath();
                        context.setLineDash([]);
                    }

                    // red ring + X overlay on sealed node
                    if (sealedBonus3) {
                        context.save();
                        context.strokeStyle = 'rgba(255, 60, 60, 0.95)';
                        context.lineWidth = 3;
                        context.beginPath();
                        context.arc(circle.x, circle.y, scaledRadius + 2, 0, Math.PI * 2);
                        context.stroke();
                        context.closePath();
                        context.restore();

                        context.save();
                        context.strokeStyle = 'rgba(255, 60, 60, 0.95)';
                        context.lineWidth = 3;
                        const r = scaledRadius - 4;
                        if (r > 0) {
                            context.beginPath();
                            context.moveTo(circle.x - r, circle.y - r);
                            context.lineTo(circle.x + r, circle.y + r);
                            context.moveTo(circle.x + r, circle.y - r);
                            context.lineTo(circle.x - r, circle.y + r);
                            context.stroke();
                            context.closePath();
                        }
                        context.restore();
                    }

                    context.restore();
                }

                // main map connections
                if (index >= 0 && index <= 5) {
                    const nextIndex = index + 1;
                    const nextCircle = this.circleOptions[nextIndex];
                    if (nextCircle && this.isNodeUnlocked(nextIndex)) {
                        context.save();
                        if (partly || this.isNodePartly(nextIndex)) context.globalAlpha = PARTLY_ALPHA;
                        context.shadowColor = isNight ? 'orange' : 'white';
                        context.shadowBlur = isNight ? 14 : 30;
                        this.drawStraightConnection(
                            context, circle, nextCircle,
                            this.getUnlockLineProgress(nextIndex)
                        );
                        context.restore();
                    }
                }

                // the other player's ring and Firedog, behind this player's on the same map
                if (index === partnerNode) {
                    context.save();
                    context.strokeStyle = NAME_TAG_COLOURS[partner.seat % NAME_TAG_COLOURS.length];
                    context.lineWidth = 3;
                    context.beginPath();
                    context.arc(circle.x, circle.y, circle.radius + (sharing ? 5 : 0), 0, Math.PI * 2);
                    context.stroke();
                    context.closePath();
                    context.restore();

                    const px = circle.x + (sharing ? SHARED_NODE_OFFSET : 0);
                    const py = circle.y - 10;
                    this.drawMapFiredog(context, this.getPartnerMapLook(partner.look), px, py, { sealed: sealedBonus3, isNight, faded: partly });
                    tags.push({ ...this.mapFiredogBox(px, py), displayName: partner.name, seat: partner.seat });
                }

                // selection ring + icon
                if (index === this.selectedCircleIndex && this.selectedCircleIndex !== -1) {
                    context.save();
                    context.strokeStyle = sealedBonus3 ? '#ff3b3b' : MENU_COLORS.ember;
                    context.lineWidth = 3;
                    context.beginPath();
                    context.arc(circle.x, circle.y, circle.radius, 0, Math.PI * 2);
                    context.stroke();
                    context.closePath();
                    context.restore();

                    const px = circle.x - (sharing ? SHARED_NODE_OFFSET : 0);
                    const py = circle.y - 10;
                    this.drawMapFiredog(context, this.getCurrentMapLook(), px, py, { sealed: sealedBonus3, isNight, faded: partly });
                    if (partner) tags.push({ ...this.mapFiredogBox(px, py), displayName: this.game.coop.myName, seat: this.game.coop.seat, isLocal: true });
                }
            });

            if (tags.length === 2) {
                drawNameTags(context, tags, tags.find((tag) => tag.isLocal));
            }

            // glow bonus connections
            const lineShadowColor = isNight ? 'orange' : 'white';
            const lineShadowBlur = isNight ? 14 : 30;

            if (this.circleOptions[1] && this.circleOptions[7] && this.isNodeUnlocked(7)) {
                context.save();
                if (this.isNodePartly(1) || this.isNodePartly(7)) context.globalAlpha = PARTLY_ALPHA;
                context.shadowColor = lineShadowColor;
                context.shadowBlur = lineShadowBlur;
                this.drawStraightConnection(
                    context, this.circleOptions[1], this.circleOptions[7],
                    this.getUnlockLineProgress(7)
                );
                context.restore();
            }

            if (this.circleOptions[3] && this.circleOptions[8] && this.isNodeUnlocked(8)) {
                context.save();
                if (this.isNodePartly(3) || this.isNodePartly(8)) context.globalAlpha = PARTLY_ALPHA;
                context.shadowColor = lineShadowColor;
                context.shadowBlur = lineShadowBlur;
                this.drawElbowConnection(
                    context, this.circleOptions[3], this.circleOptions[8],
                    35, { x: -5, y: -15 },
                    this.getUnlockLineProgress(8)
                );
                context.restore();
            }

            if (this.circleOptions[8] && this.circleOptions[9] && this.isNodeUnlocked(9)) {
                const sealedBonus3 = this.isBonusMap3Sealed();

                context.save();
                if (this.isNodePartly(8) || this.isNodePartly(9)) context.globalAlpha = PARTLY_ALPHA;

                if (sealedBonus3) {
                    context.setLineDash([10, 10]);
                    context.shadowColor = 'rgba(255, 60, 60, 0.9)';
                    context.shadowBlur = 18;
                } else {
                    context.shadowColor = lineShadowColor;
                    context.shadowBlur = lineShadowBlur;
                }

                this.drawStraightConnection(
                    context, this.circleOptions[8], this.circleOptions[9],
                    this.getUnlockLineProgress(9)
                );

                context.setLineDash([]);
                context.restore();
            }

            // bottom ribbon
            const idx = this.selectedCircleIndex;
            const { mapIndexLabel, mapNameLabel, colorCfg } = this.computeMapNameParts(idx);

            const loreText = (this.lockedNoticeTimer > 0 && this.lockedNoticeText)
                ? this.lockedNoticeText
                : 'TAB FOR ENEMY LORE';

            const ribbonHeight = 60;
            const ribbonY = this.game.height - ribbonHeight;

            context.save();
            context.font = '40px Love Ya Like A Sister';

            this.drawRibbonBackgroundsAndLines(
                context,
                ribbonY,
                ribbonHeight,
                loreText,
                isNight,
                !this.showSavingSprite
            );

            const baseX = 40;
            const centerY = ribbonY + ribbonHeight / 2 + 14;
            const lineY = ribbonY;
            const mapNumberY = lineY - 12;

            // map number
            context.textAlign = 'left';
            if (mapIndexLabel) {
                const textWidth = context.measureText(mapIndexLabel).width;

                const numberLeftX = 0;
                const numberExtra = 120;
                const numberWidth = textWidth + numberExtra;
                const numberHeight = 52;
                const numberY = lineY - numberHeight;

                let numberGradient = context.createLinearGradient(
                    numberLeftX,
                    numberY,
                    numberLeftX + numberWidth,
                    numberY
                );
                if (isNight) {
                    numberGradient.addColorStop(0.00, 'rgba(0, 0, 0, 0.95)');
                    numberGradient.addColorStop(0.60, 'rgba(0, 0, 0, 0.85)');
                    numberGradient.addColorStop(1.00, 'rgba(0, 0, 0, 0.00)');
                } else {
                    numberGradient.addColorStop(0.00, 'rgba(0, 0, 0, 0.75)');
                    numberGradient.addColorStop(0.60, 'rgba(0, 0, 0, 0.60)');
                    numberGradient.addColorStop(1.00, 'rgba(0, 0, 0, 0.00)');
                }

                context.save();
                context.fillStyle = numberGradient;
                context.fillRect(numberLeftX, numberY, numberWidth, numberHeight);
                context.restore();

                context.fillStyle = 'white';
                context.shadowColor = 'black';
                context.shadowBlur = 3;
                context.shadowOffsetX = 2;
                context.shadowOffsetY = 2;
                context.fillText(mapIndexLabel, baseX, mapNumberY);
            }

            // map name
            if (mapNameLabel) {
                const sealedSelected = (idx === 9 && this.isBonusMap3Sealed()) ||
                    (this.isNodePartly(idx) && !this.ownNodeUnlocked(idx));

                context.save();

                if (sealedSelected) {
                    context.filter = 'blur(8px)';
                } else {
                    context.filter = 'none';
                    context.globalAlpha = 1.0;
                }

                context.fillStyle = colorCfg.fill;
                context.shadowColor = colorCfg.stroke;
                context.shadowBlur = colorCfg.strokeBlur;
                context.shadowOffsetX = 2;
                context.shadowOffsetY = 2;
                context.fillText(mapNameLabel, baseX, centerY);
                context.restore();
            }

            // lore text
            if (!this.showSavingSprite) {
                const loreTextX = this.game.width - 40;
                context.textAlign = 'right';

                const showingLockNotice = (this.lockedNoticeTimer > 0 && this.lockedNoticeText);
                context.fillStyle = showingLockNotice ? '#ff3b3b' : 'white';
                context.shadowColor = 'black';
                context.shadowBlur = showingLockNotice ? 6 : 3;
                context.shadowOffsetX = 2;
                context.shadowOffsetY = 2;

                context.fillText(loreText, loreTextX, centerY);
            }

            context.restore();
        }

        // saving sprite
        if (this.showSavingSprite) {
            this.savingAnimation.draw(context);
            this.savingBookAnimation.draw(context);
        }

        if (this.showStarsSticker && this.menuInGame === false) {
            this.drawStarsSticker(context);
        }
    }
}
