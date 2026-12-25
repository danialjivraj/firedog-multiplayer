// A panel at the top right for each partner, mirroring Player 1's: lives, energy, abilities, status
// effects and its blue-fire countdown (coins and the timer are shared). Online, the other player's
// panel leaves out their ability cooldowns.

import { nameTagColour, nameTagLabel } from './nameTags.js';

export const PANEL_WIDTH = 280;

const LABEL_FONT = 'bold 26px Love Ya Like A Sister';
const LABEL_RIGHT_X = 255;
const LABEL_Y = 30;
const BLUE_FIRE_FONT = '30px Love Ya Like A Sister';
const BLUE_FIRE_GAP = 14;
export const PARTNER_LIVES_RIGHT_X = 260;
export const PARTNER_LEGACY_LIFT = 40;


export class PartnerHud {
    constructor(game, makeHud) {
        this.game = game;
        this.makeHud = makeHud;
        this.huds = new Map();
    }

    hudFor(partner) {
        let hud = this.huds.get(partner);
        if (!hud) {
            hud = this.makeHud(partner);
            hud.livesRightX = PARTNER_LIVES_RIGHT_X;
            this.huds.set(partner, hud);
        }
        return hud;
    }

    syncLivesState() {
        for (const hud of this.huds.values()) hud.syncLivesState();
    }

    panelX(index) {
        return this.game.width - PANEL_WIDTH * index;
    }

    draw(context) {
        const players = this.game.players;
        if (!Array.isArray(players) || players.length < 2) {
            this.huds.clear();
            return;
        }
        for (const partner of this.huds.keys()) {
            if (!players.includes(partner)) this.huds.delete(partner);
        }

        const online = players.slice(1).some((partner) => partner?.isRemote);
        if (!online) drawLabel(context, nameTagLabel(players[0], 0), nameTagColour(players[0], 0));

        for (let i = 1; i < players.length; i++) {
            const partner = players[i];
            // nothing to show until the other game has said how its Firedog is
            if (partner?.isRemote && !partner.hasSnapshot) continue;
            const hud = this.hudFor(partner);
            // the other game started over: the panel starts afresh rather than animate the change
            if (partner?.isRemote && hud.shownSpawn !== partner.spawn) {
                hud.shownSpawn = partner.spawn;
                hud.syncLivesState();
            }

            context.save();
            context.translate(this.panelX(i), 0);
            drawPanel(context, hud, { abilities: !partner.isRemote });
            const labelWidth = drawLabel(context, nameTagLabel(partner, i), nameTagColour(partner, i));
            if (partner.isBluePotionActive) drawBlueFireCountdown(context, partner, LABEL_RIGHT_X - labelWidth - BLUE_FIRE_GAP);
            context.restore();
        }
    }
}

function drawPanel(context, hud, { abilities = true } = {}) {
    const lift = hud.getHudLayoutStyle?.() === 'legacy' ? PARTNER_LEGACY_LIFT : 0;
    context.save();
    if (lift) context.translate(0, -lift);
    drawPanelBody(context, hud, { abilities });
    context.restore();
}

function drawPanelBody(context, hud, { abilities }) {
    context.save();
    context.shadowOffsetX = 2;
    context.shadowOffsetY = 2;
    context.shadowColor = 'white';
    context.shadowBlur = 0;
    context.font = hud.fontString;
    context.textAlign = 'left';
    context.fillStyle = hud.game.fontColor;
    hud.energy(context);
    hud.drawLives(context);
    context.restore();

    if (abilities) {
        hud.firedogAbilityUI(context);
        hud.drawNegativeStatusUI(context);
    } else {
        hud.drawNegativeStatusUI(context, { top: hud.abilityRowY() });
    }
}

function drawLabel(context, text, colour) {
    context.save();
    context.font = LABEL_FONT;
    context.textAlign = 'right';
    context.textBaseline = 'middle';
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(0, 0, 0, 0.85)';
    context.fillStyle = colour;
    context.strokeText(text, LABEL_RIGHT_X, LABEL_Y);
    context.fillText(text, LABEL_RIGHT_X, LABEL_Y);
    const width = context.measureText?.(text)?.width;
    context.restore();
    return Number.isFinite(width) ? width : 0;
}

function drawBlueFireCountdown(context, partner, right) {
    const seconds = (Math.max(0, partner.blueFireTimer ?? 0) / 1000).toFixed(1);
    context.save();
    context.font = BLUE_FIRE_FONT;
    context.textAlign = 'right';
    context.textBaseline = 'middle';
    context.shadowColor = 'white';
    context.shadowOffsetX = 2;
    context.shadowOffsetY = 2;
    context.fillStyle = 'blue';
    context.fillText(`${seconds} s`, right, LABEL_Y);
    context.restore();
}
