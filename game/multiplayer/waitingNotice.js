// "Waiting for Ember..." while play stands still, with the time left before the wait is given up on
// (the session sets `text` and `left`).
import { TOAST_Y } from '../config/constants.js';

const FONT = 'bold 40px Love Ya Like A Sister';
const LEFT_FONT = 'bold 30px Love Ya Like A Sister';
const LEFT_GAP = 44;
const FADE_MS = 250;
const DOT_MS = 400;

export function formatTimeLeft(ms) {
    const seconds = Math.max(0, Math.ceil((Number.isFinite(ms) ? ms : 0) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export class WaitingNotice {
    constructor(game, text) {
        this.game = game;
        this.text = text;
        this.left = null;
        this.age = 0;
        this.leaving = null;
        this.markedForDeletion = false;
    }

    finish() {
        if (this.leaving === null) this.leaving = 0;
    }

    update(deltaTime) {
        const dt = Math.max(0, deltaTime || 0);
        this.age += dt;
        if (this.leaving === null) return;
        this.leaving += dt;
        if (this.leaving >= FADE_MS) this.markedForDeletion = true;
    }

    get alpha() {
        const fadeIn = Math.min(1, this.age / FADE_MS);
        const fadeOut = this.leaving === null ? 1 : Math.max(0, 1 - this.leaving / FADE_MS);
        return Math.min(fadeIn, fadeOut);
    }

    get dots() {
        return '.'.repeat(1 + (Math.floor(this.age / DOT_MS) % 3));
    }

    draw(context) {
        if (this.markedForDeletion) return;
        const centre = (this.game.width ?? 1920) / 2;
        context.save();
        context.globalAlpha = this.alpha;
        context.font = FONT;
        context.textAlign = 'left';
        context.textBaseline = 'middle';
        const left = centre - context.measureText(`${this.text}...`).width / 2;
        const line = this.text + this.dots;
        context.lineWidth = 6;
        context.strokeStyle = 'black';
        context.shadowColor = 'black';
        context.shadowBlur = 10;
        context.strokeText(line, left, TOAST_Y);
        context.shadowBlur = 0;
        context.fillStyle = 'white';
        context.fillText(line, left, TOAST_Y);
        if (this.left !== null) {
            const timeLeft = `Time left: ${formatTimeLeft(this.left)}`;
            context.font = LEFT_FONT;
            context.textAlign = 'center';
            context.lineWidth = 5;
            context.shadowBlur = 10;
            context.strokeText(timeLeft, centre, TOAST_Y + LEFT_GAP);
            context.shadowBlur = 0;
            context.fillText(timeLeft, centre, TOAST_Y + LEFT_GAP);
        }
        context.restore();
    }
}
