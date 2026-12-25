import { normalizeDelta, originalFrameInterval } from '../config/constants.js';
import { playersOf } from '../multiplayer/targeting.js';

export class Penguini {
    constructor(game, width, height, image, maxFrame) {
        this.frameX = 0;
        this.fps = 40;
        this.frameInterval = originalFrameInterval(1000 / this.fps);
        this.frameTimer = 0;
        this.game = game;
        this.width = width;
        this.height = height;
        this.image = document.getElementById(image);
        this.maxFrame = maxFrame;
        this.x = this.game.width;
        this.y = this.game.height - this.height - this.game.groundMargin - 10;
        this.showPressEnterImage = document.getElementById('enterToTalkToPenguini');
        this.showEnterToTalkToPenguini = false;
    }
    update(deltaTime) {
        this.frameTimer += deltaTime;
        while (this.frameTimer > this.frameInterval) {
            this.frameTimer -= this.frameInterval;
            if (this.frameX < this.maxFrame) this.frameX++;
            else this.frameX = 0;
        }

        if (!this.game.cabin.isFullyVisible) {
            const dt = normalizeDelta(deltaTime);
            this.x -= this.game.speed * dt;
        }

        let anyoneAtPenguini = false;
        if (this.game.talkToPenguin || this.game.notEnoughCoins) {
            for (const player of playersOf(this.game)) {
                if (player.x + player.width >= this.x + 10) {
                    player.x = this.x + 10 - player.width;
                    anyoneAtPenguini = true;
                }
            }
        }

        if (anyoneAtPenguini) {
            this.showEnterToTalkToPenguini = true;
        } else {
            this.game.enterToTalkToPenguin = false;
            this.showEnterToTalkToPenguini = false;
        }
    }
    draw(context) {
        if (this.game.debug) context.strokeRect(this.x, this.y, this.width, this.height);
        context.drawImage(
            this.image,
            this.frameX * this.width,
            0,
            this.width,
            this.height,
            this.x,
            this.y,
            this.width,
            this.height
        );

        const isMap7 = this.game.currentMap === 'Map7';
        const yPosition = this.y - (isMap7 ? 235 : 170);

        if (this.showEnterToTalkToPenguini && this.game.talkToPenguinOneTimeOnly) {
            context.drawImage(this.showPressEnterImage, this.x - 320, yPosition);
        }
    }
}
