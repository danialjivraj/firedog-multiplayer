import { BASE_FRAME_MS, normalizeDelta } from '../config/constants.js';
import { getHuedSprite, getTintedFrame, getBubbleBallSprite, getStatusBubbleSprite, getChickGlowSprite } from '../utils/spriteCache.js';

class Particle {
    constructor(game) {
        this.game = game;
        this.markedForDeletion = false;
    }
    update(deltaTime) {
        const dt = normalizeDelta(deltaTime);
        const cabinFullyVisible = !!this.game.cabin?.isFullyVisible;
        const bossVisible = !!this.game.isBossVisible;
        if (cabinFullyVisible || bossVisible) {
            this.x -= this.speedX * dt;
        } else {
            this.x -= (this.speedX + this.game.speed) * dt;
        }
        this.y -= this.speedY * dt;
        this.size *= Math.pow(0.97, dt);
        if (this.size < 0.5) this.markedForDeletion = true;
    }
}

function resolveFireSplashImageId(player) {
    if (player.isUnderwater) {
        return player.isBluePotionActive ? 'bluebubble' : 'bubble';
    } else {
        return player.isBluePotionActive ? 'bluefire' : 'fire';
    }
}

export class Dust extends Particle {
    constructor(game, x, y) {
        super(game);
        this.size = (Math.random() * 20 + 10) * 3;
        this.x = x;
        this.y = y;
        this.speedX = Math.random();
        this.speedY = Math.random();
        this.isUnderwater = this.game.player.isUnderwater;
        this.image = document.getElementById(this.isUnderwater ? 'bubble' : 'dust_black');
        this._bubbleImg = document.getElementById('bubble');
        this._dustImg = document.getElementById('dust_black');
        this.createBubble = Math.random() > 0.9;
        this.createDust = Math.random() > 0.6;
    }

    update(deltaTime) {
        super.update(deltaTime);
        if (!this.game.menu.pause.isPaused && this.createBubble && this.isUnderwater) {
            const dt = normalizeDelta(deltaTime);
            this.y -= 2 * dt;
        }
    }

    draw(context) {
        if (this.isUnderwater === true) {
            if (this.createBubble) {
                context.drawImage(this._bubbleImg, this.x - this.size, this.y - this.size / 1.3, this.size, this.size);
            }
            if (this.createDust) {
                context.drawImage(this._dustImg, this.x - this.size, this.y - this.size / 1.3, this.size, this.size);
            }
        } else {
            context.drawImage(this.image, this.x - this.size, this.y - this.size / 1.3, this.size, this.size);
        }
    }
}

export class IceCrystal extends Particle {
    constructor(game, x, y) {
        super(game);
        this.size = Math.random() * 20 + 20;
        this.x = x;
        this.y = y;
        this.speedX = Math.random();
        this.speedY = Math.random();
        this.image = document.getElementById('ice_crystal');
        this.createIce = Math.random() > 0.5;
    }

    draw(context) {
        if (this.createIce) {
            context.drawImage(this.image, this.x - this.size, this.y - this.size / 1.3, this.size, this.size);
        }
    }
}

export class Bubble extends Particle {
    constructor(game, x, y) {
        super(game);
        this.size = (Math.random() * 20 + 10) * 3;
        this.x = x;
        this.y = y;
        this.speedX = Math.random();
        this.speedY = Math.random();
        this.isUnderwater = this.game.player.isUnderwater;
        this.image = document.getElementById('bubble');
        this.createBubble = Math.random() > 0.9;
    }

    update(deltaTime) {
        super.update(deltaTime);
        if (!this.game.menu.pause.isPaused && this.createBubble && this.isUnderwater) {
            const dt = normalizeDelta(deltaTime);
            this.y -= 2 * dt;
        }
    }

    draw(context) {
        if (this.isUnderwater === true) {
            if (this.createBubble) {
                context.drawImage(this.image, this.x - this.size, this.y - this.size / 1.3, this.size, this.size);
            }
        } else {
            context.drawImage(this.image, this.x - this.size, this.y - this.size / 1.3, this.size, this.size);
        }
    }
}

export class Splash extends Particle {
    constructor(game, x, y, owner = game.player) {
        super(game);
        this.owner = owner;
        this.size = Math.random() * 40 + 60;
        this.x = x + this.size * 0.4;
        this.y = y + this.size * 0.5;
        this.speedX = Math.random() * 6 - 4;
        this.speedY = Math.random() * 2 + 2;
        this.gravity = 0;
        this.imageId = resolveFireSplashImageId(this.owner);
        this.image = document.getElementById(this.imageId);
    }

    update(deltaTime) {
        super.update(deltaTime);
        const dt = normalizeDelta(deltaTime);
        if (this.owner.isUnderwater) {
            this.y -= this.gravity * 0.6 * dt;
        } else {
            this.y += this.gravity * dt;
        }
        this.gravity += 0.1 * dt;
    }

    draw(context) {
        if (!this.image) return;
        context.drawImage(this.image, this.x, this.y, this.size, this.size);
    }
}

export class Fire extends Particle {
    constructor(game, x, y, owner = game.player) {
        super(game);
        this.owner = owner;
        this.size = Math.random() * 100 + 50;
        this.x = x;
        this.y = y;
        this.speedX = 1;
        this.speedY = 1;
        this.angle = 0;
        this.va = Math.random() * 0.2 - 0.1;
        this.imageId = resolveFireSplashImageId(this.owner);
        this.image = document.getElementById(this.imageId);
    }

    update(deltaTime) {
        super.update(deltaTime);
        const dt = normalizeDelta(deltaTime);
        if (this.owner.isUnderwater) {
            this.y -= 4 * dt;
        }
        this.angle += this.va * dt;
        this.x += Math.sin(this.angle * 5) * dt;
    }

    draw(context) {
        if (!this.image) return;

        context.save();
        context.translate(this.x, this.y);
        context.rotate(this.angle);
        context.drawImage(this.image, -this.size * 0.5, -this.size * 0.5, this.size, this.size);
        context.restore();
    }
}

export class Fireball extends Particle {
    constructor(game, x, y, image, initialDirection, verticalMovement = 0, owner = game.player) {
        super(game);
        this._isFireball = true;
        this.owner = owner;
        this.image = document.getElementById(image);
        this.redPotionModeOrNot();
        this.initialSize = 10;
        this.size = this.initialSize;
        this.updateSize();
        this.updateGrowthRate();
        this.x = x;
        this.y = y;
        this.speedX = 15;
        this.rotationAngle = 0;
        this.rotationSpeed = 0.2;
        this.verticalMovement = verticalMovement;
        this.initialDirection = initialDirection;

        this._cachedSpecks = this.makeSpecks();
        this._specksAccum = 0;
    }

    redPotionModeOrNot() {
        this.type = this.owner?.isRedPotionActive ? "redMode" : "normalMode";
    }
    updateSize() {
        this.maxSize = this.owner?.isUnderwater ? 55 : 40;
    }
    updateGrowthRate() {
        this.growthRate = this.owner?.isUnderwater ? 3 : 1;
    }

    makeSpecks() {
        return [
            { a: Math.random() * Math.PI * 2, rr: 0.15 + Math.random() * 0.5, sz: 1 + Math.random() * 1 },
            { a: Math.random() * Math.PI * 2, rr: 0.15 + Math.random() * 0.5, sz: 1 + Math.random() * 1 },
        ];
    }

    refreshSpecks() {
        for (const s of this._cachedSpecks) {
            s.a = Math.random() * Math.PI * 2;
            s.rr = 0.15 + Math.random() * 0.5;
            s.sz = 1 + Math.random() * 1;
        }
    }

    drawBubbleBall(ctx, x, y, r, variant = 'normal') {
        const sprite = getBubbleBallSprite(r, variant);
        if (sprite) {
            const pad = sprite._pad || 0;
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            ctx.drawImage(sprite, x - pad, y - pad);
            ctx.restore();
            return;
        }

        ctx.save();

        ctx.globalCompositeOperation = 'lighter';
        const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 1.6);
        if (variant === 'red') {
            glow.addColorStop(0.0, 'rgba(255,80,80,0.55)');
            glow.addColorStop(0.6, 'rgba(255,0,0,0.35)');
            glow.addColorStop(1.0, 'rgba(0,0,0,0)');
        } else {
            glow.addColorStop(0.0, 'rgba(160,220,255,0.35)');
            glow.addColorStop(1.0, 'rgba(0,0,0,0)');
        }
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, Math.PI * 2); ctx.fill();

        ctx.globalCompositeOperation = 'source-over';
        const shell = ctx.createRadialGradient(x, y, 0, x, y, r);
        if (variant === 'red') {
            shell.addColorStop(0.0, 'rgba(255,230,230,0.45)');
            shell.addColorStop(0.4, 'rgba(255,100,100,0.35)');
            shell.addColorStop(0.75, 'rgba(200,40,40,0.32)');
            shell.addColorStop(1.0, 'rgba(120,0,0,0.30)');
        } else {
            shell.addColorStop(0.0, 'rgba(220,245,255,0.35)');
            shell.addColorStop(0.7, 'rgba(150,210,255,0.25)');
            shell.addColorStop(1.0, 'rgba(80,140,200,0.35)');
        }
        ctx.fillStyle = shell;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.18, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = (variant === 'red') ? 'rgba(255,120,120,0.35)' : 'rgba(255,255,255,0.22)';
        ctx.beginPath(); ctx.arc(x + r * 0.25, y + r * 0.15, r * 0.28, 0, Math.PI * 2); ctx.fill();

        ctx.restore();
    }

    update(deltaTime) {
        const dt = normalizeDelta(deltaTime);

        if (this.initialDirection === 'right') this.x += this.speedX * dt;
        else if (this.initialDirection === 'left') this.x -= this.speedX * dt;

        this.y += this.verticalMovement * dt;

        if (this.x > this.game.width || this.x + this.size < 0) this.markedForDeletion = true;

        const growthStep = this.growthRate * dt;
        const sizeChange = this.size + growthStep > this.maxSize
            ? this.maxSize - this.size
            : growthStep;

        this.size += sizeChange;
        this.y -= sizeChange / 2;

        this.rotationAngle += this.rotationSpeed * dt;

        this._specksAccum += deltaTime;
        if (this._specksAccum >= BASE_FRAME_MS) {
            this._specksAccum %= BASE_FRAME_MS;
            this.refreshSpecks();
        }
    }

    draw(context) {
        const r = this.size * (this.type === 'redMode' ? 0.62 : 0.56);

        context.save();
        context.translate(this.x + this.size / 2, this.y + this.size / 2);
        context.rotate(this.rotationAngle);

        if (this.owner?.isUnderwater) {
            const variant = (this.type === 'redMode') ? 'red' : 'normal';
            this.drawBubbleBall(context, 0, 0, r, variant);
        } else {
            if (this.game.debug) context.strokeRect(-this.size / 2, -this.size / 2, this.size, this.size);
            context.drawImage(this.image, -this.size / 2, -this.size / 2, this.size, this.size);

            // sparkles around the image
            context.globalCompositeOperation = 'lighter';
            context.fillStyle = (this.type === 'redMode')
                ? 'rgba(255,220,180,0.75)'
                : 'rgba(255,240,190,0.75)';

            const spin = this.rotationAngle * 5;

            for (const s of this._cachedSpecks) {
                const rr = r * s.rr;
                const a = s.a + spin;
                const px = Math.cos(a) * rr;
                const py = Math.sin(a) * rr;

                context.beginPath();
                context.arc(px, py, s.sz, 0, Math.PI * 2);
                context.fill();
            }

            context.globalCompositeOperation = 'source-over';
        }

        context.restore();
    }
}

export class CoinLoss extends Particle {
    constructor(game, x, y) {
        super(game);
        this.size = Math.random() * 40 + 60;
        this.x = x + this.size * 0.4;
        this.y = y + this.size * 0.5;
        this.speedX = Math.random() * 6 - 4;
        this.speedY = Math.random() * 2 + 2;
        this.gravity = 0;
        this.image = document.getElementById('singleCoin');
    }
    update(deltaTime) {
        super.update(deltaTime);
        const dt = normalizeDelta(deltaTime);
        this.gravity += 0.14 * dt;
        this.y += this.gravity * dt;
    }
    draw(context) {
        context.drawImage(this.image, this.x, this.y, this.size, this.size);
    }
}

class FloatingBubbleEffect extends Particle {
    constructor(game, x, y, options = {}) {
        super(game);
        this.x = x;
        this.y = y;

        this.size = options.size ?? (Math.random() * 15 + 10);
        this.speedY = options.speedY ?? -(1.4 + Math.random() * 0.6);
        this.swayAngle = Math.random() * Math.PI * 2;
        this.swaySpeed = options.swaySpeed ?? (0.1 + Math.random() * 0.05);
        this.swayAmount = options.swayAmount ?? (0.6 + Math.random() * 0.4);

        this.life = 1;
        this.fadeSpeed = 0.012 + Math.random() * 0.01;
    }

    update(deltaTime) {
        const dt = normalizeDelta(deltaTime);
        const cabinFullyVisible = !!this.game.cabin?.isFullyVisible;
        const bossVisible = !!this.game.isBossVisible;
        if (cabinFullyVisible || bossVisible) {
            this.x -= this.game.speed * (this.parallax ?? 0.0) * dt;
        } else {
            this.x -= this.game.speed * (this.parallax ?? 0.2) * dt;
        }

        this.swayAngle += this.swaySpeed * dt;
        this.x += Math.sin(this.swayAngle) * this.swayAmount * dt;
        this.y += this.speedY * dt;

        this.size *= Math.pow(0.992, dt);
        this.life -= this.fadeSpeed * dt;

        if (this.size < 2 || this.life <= 0) this.markedForDeletion = true;
    }
}

export class PoisonBubbles extends FloatingBubbleEffect {
    constructor(game, x, y, kind = 'poison') {
        super(game, x, y);
        this._isStatusParticle = true;
        this.kind = kind;

        this.speedX = (Math.random() * 0.6 - 0.3);
        this.swaySpeed *= 0.016;

        this.shadowBlur = 10;
        const isPoison = kind === 'poison';
        this.shadowColor = isPoison ? 'rgba(0,160,0,0.9)' : 'rgba(90,180,255,0.9)';
        this.fill = isPoison ? 'rgba(0,200,0,0.8)' : 'rgba(120,200,255,0.8)';
        this.stroke = isPoison ? 'rgba(0,255,0,0.9)' : 'rgba(160,220,255,0.9)';
    }

    draw(ctx) {
        const sprite = getStatusBubbleSprite(
            this.size, this.fill, this.stroke, this.shadowColor, this.shadowBlur
        );
        if (sprite) {
            const pad = sprite._pad || 0;
            ctx.save();
            ctx.globalAlpha = Math.max(0, this.life);
            ctx.drawImage(sprite, this.x - pad, this.y - pad);
            ctx.restore();
            return;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, this.life);

        ctx.shadowColor = this.shadowColor;
        ctx.shadowBlur = this.shadowBlur;

        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size * 0.6, 0, Math.PI * 2);
        ctx.closePath();
        ctx.fillStyle = this.fill;
        ctx.fill();

        ctx.lineWidth = 1.5;
        ctx.strokeStyle = this.stroke;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(this.x - this.size * 0.2, this.y - this.size * 0.2, this.size * 0.18, 0, Math.PI * 2);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.fill();

        ctx.restore();
    }
}

export class IceCrystalBubbles extends FloatingBubbleEffect {
    constructor(game, x, y) {
        super(game, x, y, { size: Math.random() * 25 + 10 });
        this._isStatusParticle = true;
        this.image = document.getElementById('ice_crystal');
        this.alpha = 1;
    }

    update(deltaTime) {
        super.update(deltaTime);
        this.alpha = this.life;
    }
    draw(ctx) {
        if (!this.image || !this.image.complete || this.image.naturalWidth === 0) return;

        ctx.save();
        ctx.globalAlpha = Math.max(0, this.alpha);
        ctx.drawImage(this.image, this.x - this.size / 2, this.y - this.size / 2, this.size, this.size);
        ctx.restore();
    }
}

export class SpinningChicks extends Particle {
    constructor(game, owner = game.player) {
        super(game);
        this.owner = owner;
        this._isSpinningChicks = true;
        this._isStatusParticle = true;
        this.count = 4;
        this.radiusX = 36;
        this.radiusY = 10;
        this.angularSpeed = 0.07;
        this.baseAngle = 0;
        this.rockAmp = 4;
        this.rockSpeed = 0.05;
        this.rockPhase = 0;
        this.size = 12;
        this.headOffsetX = 10;
        this.headOffsetYRatioStand = 0.3;
        this.headOffsetYRatioSit = 0.15;
        this.headOffsetYLerp = 0.15;
        this._headOffsetYRatio = this.headOffsetYRatioStand;
        this.TWO_PI = Math.PI * 2;
    }

    update(deltaTime) {
        const dt = normalizeDelta(deltaTime);
        const player = this.owner;

        if (!player.isConfused || this.game.gameOver) {
            this.markedForDeletion = true;
            return;
        }
        if (!this.game.menu.pause.isPaused) {
            this.baseAngle += this.angularSpeed * dt;
            this.rockPhase += this.rockSpeed * dt;
        }

        const isSitting = player.currentState === player.states[0];
        const target = isSitting ? this.headOffsetYRatioSit : this.headOffsetYRatioStand;
        const k = 1 - Math.pow(1 - this.headOffsetYLerp, dt);
        this._headOffsetYRatio += (target - this._headOffsetYRatio) * k;
    }

    drawChick(ctx, x, y, s) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(s, s);
        // body
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, this.TWO_PI);
        ctx.fillStyle = 'rgba(255,215,0,0.95)';
        ctx.fill();
        // highlight
        ctx.beginPath();
        ctx.arc(-2.5, -2.5, 1.6, 0, this.TWO_PI);
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fill();
        // beak
        ctx.beginPath();
        ctx.moveTo(5.4, 0);
        ctx.lineTo(8.4, -1.2);
        ctx.lineTo(5.4, 1.2);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,140,0,0.95)';
        ctx.fill();
        // eye
        ctx.beginPath();
        ctx.arc(2.3, -1.7, 0.9, 0, this.TWO_PI);
        ctx.fillStyle = 'rgba(0,0,0,0.85)';
        ctx.fill();
        ctx.restore();
    }

    draw(ctx) {
        const p = this.owner;

        const px = p.x + p.width * 0.5 + this.headOffsetX;
        const py = p.y + p.height * (0.5 - this._headOffsetYRatio);

        // glow
        const glowR = this.radiusX + 18;
        const glowSprite = getChickGlowSprite(glowR);
        if (glowSprite) {
            const pad = glowSprite._pad || 0;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.drawImage(glowSprite, px - pad, py - pad);
            ctx.restore();
        } else {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const glow = ctx.createRadialGradient(px, py, 0, px, py, glowR);
            glow.addColorStop(0.0, 'rgba(255, 80, 80, 0.13)');
            glow.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(px, py, glowR, 0, this.TWO_PI);
            ctx.fill();
            ctx.restore();
        }

        for (let i = 0; i < this.count; i++) {
            const a = this.baseAngle + i * (this.TWO_PI / this.count);
            const ex = Math.cos(a) * this.radiusX;
            const ey = Math.sin(a) * this.radiusY;

            const rock = -this.rockAmp * Math.cos(a) * Math.sin(this.rockPhase);

            const cx = px + ex;
            const cy = py + ey + rock;

            ctx.save();
            ctx.shadowColor = 'rgba(255, 0, 0, 0.7)';
            ctx.shadowBlur = 8;
            this.drawChick(ctx, cx, cy, this.size / 12);
            ctx.restore();
        }
    }
}


export class DashGhost extends Particle {
    constructor(game, snapshot) {
        super(game);

        this.skinImg = snapshot?.skinImg ?? null;
        this.tint = snapshot?.tint ?? null;

        const rawLayers = Array.isArray(snapshot?.layers) ? snapshot.layers : [];
        this.layers = rawLayers
            .map(l => {
                if (!l) return null;

                if (typeof l === 'object' && 'img' in l) {
                    return {
                        img: l.img ?? null,
                        hueDeg: Number(l.hueDeg) || 0,
                    };
                }

                return { img: l, hueDeg: 0 };
            })
            .filter(e => e && e.img);

        this.sx = snapshot?.sx ?? 0;
        this.sy = snapshot?.sy ?? 0;
        this.sw = snapshot?.sw ?? 0;
        this.sh = snapshot?.sh ?? 0;

        this.x = snapshot?.x ?? 0;
        this.y = snapshot?.y ?? 0;

        this.dw = snapshot?.dw ?? 0;
        this.dh = snapshot?.dh ?? 0;

        this.facingRight = !!snapshot?.facingRight;

        this.speedX = 0;
        this.speedY = 0;

        this.life = 1.0;
        this.fadeSpeed = 0.06;
        this.scale = 1.0;
        this.shrink = 0.992;

        this.alpha = 0.55;
        this.cosmeticAlpha = 1.0;

        if (
            !this.skinImg ||
            typeof this.skinImg !== 'object' ||
            !this.sw || !this.sh || !this.dw || !this.dh
        ) {
            this.markedForDeletion = true;
        }
    }

    update(deltaTime) {
        if (this.markedForDeletion) return;

        const dt = normalizeDelta(deltaTime);
        const cabinFullyVisible = !!this.game.cabin?.isFullyVisible;
        const bossVisible = !!this.game.isBossVisible;

        if (cabinFullyVisible || bossVisible) {
            this.x -= this.speedX * dt;
        } else {
            this.x -= (this.speedX + this.game.speed) * dt;
        }
        this.y -= this.speedY * dt;

        this.life -= this.fadeSpeed * dt;
        this.scale *= Math.pow(this.shrink, dt);

        if (this.life <= 0.02) this.markedForDeletion = true;
    }

    draw(ctx) {
        if (this.markedForDeletion || !this.skinImg) return;

        const cx = this.x + this.dw / 2;
        const cy = this.y + this.dh / 2;

        const dw = this.dw * this.scale;
        const dh = this.dh * this.scale;

        const fade = Math.max(0, this.life);

        const skinAlpha = fade * this.alpha;
        const layerAlpha = Math.min(1, fade * this.cosmeticAlpha);

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(this.facingRight ? 1 : -1, 1);

        ctx.globalAlpha = skinAlpha;
        ctx.filter = 'none';

        const tinted = this.tint
            ? getTintedFrame(this.skinImg, this.sx, this.sy, this.sw, this.sh, dw, dh, this.tint)
            : null;

        if (tinted) {
            ctx.drawImage(tinted, -dw / 2, -dh / 2, dw, dh);
        } else {
            ctx.drawImage(
                this.skinImg,
                this.sx, this.sy, this.sw, this.sh,
                -dw / 2, -dh / 2, dw, dh
            );
        }

        if (this.layers.length) {
            ctx.globalAlpha = layerAlpha;

            let filterDirty = false;
            for (const layer of this.layers) {
                const img = layer?.img;
                if (!img) continue;

                const d = Number(layer.hueDeg) || 0;

                if (Math.abs(d) > 0.001) {
                    const cached = getHuedSprite(
                        img, this.sx, this.sy, this.sw, this.sh, dw, dh, d
                    );
                    if (cached) {
                        ctx.drawImage(cached, -dw / 2, -dh / 2, dw, dh);
                        continue;
                    }
                    ctx.filter = `hue-rotate(${d}deg)`;
                    filterDirty = true;
                } else if (filterDirty) {
                    ctx.filter = 'none';
                    filterDirty = false;
                }

                ctx.drawImage(
                    img,
                    this.sx, this.sy, this.sw, this.sh,
                    -dw / 2, -dh / 2, dw, dh
                );
            }

            if (filterDirty) ctx.filter = 'none';
        }

        ctx.restore();
        ctx.globalAlpha = 1;
    }
}

export class DashFireArc extends Particle {
    constructor(game, x, y, facingRight = true, worldStopped = false, owner = game.player) {
        super(game);

        const p = owner;
        this.owner = owner;

        this.imageId = resolveFireSplashImageId(p);
        this.image = document.getElementById(this.imageId);

        this.worldStopped = worldStopped;

        this.spawnDashInstanceId = p ? p.dashInstanceId : 0;

        this.facingRight = !!facingRight;
        this.dir = this.facingRight ? 1 : -1;

        const baseX = x;
        const baseY = y;

        const forward = 18 + Math.random() * 50;
        let spawnX = baseX + this.dir * forward;

        if (spawnX < 0 || spawnX > this.game.width) {
            const safeForward = 8 + Math.random() * 24;
            spawnX = baseX - this.dir * safeForward;
        }

        this.x = spawnX;
        this.y = baseY + (Math.random() * 16 - 8);

        this.size = Math.random() * 40 + 45;

        const trail = 1.6 + Math.random() * 2.2;
        const spread = (Math.random() * 24 - 12) * (Math.PI / 180);

        this.baseSpeedX = this.dir * (Math.cos(spread) * trail);
        this.startSpeedX = this.baseSpeedX * (0.08 + Math.random() * 0.16);
        this.speedX = this.startSpeedX;

        this.curveSign = Math.random() < 0.5 ? 1 : -1;
        this.speedY = (1.4 + Math.random() * 2.4) * this.curveSign;

        this.age = 0;
        this.boostMs = 160 + Math.random() * 120;
        this.boost = 0.045 + Math.random() * 0.055;

        this.damp = 0.985 + Math.random() * 0.01;
        this.drag = 0.985 + Math.random() * 0.01;

        this.angle = Math.random() * Math.PI * 2;
        this.va = Math.random() * 0.14 - 0.07;
        this.wobbleAmp = 0.4 + Math.random() * 0.7;

        this.followMs = 130 + Math.random() * 90;
        this.followFactor = 0.95;
        this._lastPlayerX = p ? p.x : 0;

        this.rampMs = 90 + Math.random() * 70;

        this._dashScrollSpeed = (this.game.normalSpeed ?? 6) * 3;
    }

    update(deltaTime) {
        super.update(deltaTime);

        if (this.game.menu.pause.isPaused) return;

        const dt = deltaTime ?? BASE_FRAME_MS;
        const dtScale = normalizeDelta(dt);
        this.age += dt;

        const p = this.owner;

        const sameDash = p.isDashing && p.dashInstanceId === this.spawnDashInstanceId;

        if (this.worldStopped && sameDash) {
            this.x -= (this._dashScrollSpeed * dtScale) * this.dir;
        }

        if (sameDash && this.age < this.followMs) {
            const dx = p.x - this._lastPlayerX;
            this.x += dx * this.followFactor;
            this._lastPlayerX = p.x;
        }

        if (this.age < this.rampMs) {
            const t = Math.min(1, this.age / this.rampMs);
            this.speedX = this.startSpeedX + (this.baseSpeedX - this.startSpeedX) * t;
        } else {
            this.speedX = this.baseSpeedX;
        }

        if (this.age < this.boostMs) {
            const t = this.age / this.boostMs;
            const easeOut = 1 - t;
            const step = dtScale * this.boost * easeOut;

            this.speedY += this.curveSign * step;
            this.speedX *= (1 - 0.0025 * dtScale);
        }

        this.speedX *= Math.pow(this.drag, dtScale);
        this.speedY *= Math.pow(this.damp, dtScale);

        if (p.isUnderwater) {
            this.y -= 0.35 * dtScale;
        }

        this.angle += this.va * dtScale;
        this.x += Math.sin(this.angle * 4) * this.wobbleAmp * dtScale;
    }

    draw(ctx) {
        if (!this.image) return;

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.drawImage(this.image, -this.size * 0.5, -this.size * 0.5, this.size, this.size);
        ctx.restore();
    }
}

export class BarkBurst extends Particle {
    constructor(game, facingRight = true, owner = game.player) {
        super(game);
        this._isBarkBurst = true;
        this.owner = owner;
        this.facingRight = !!facingRight;

        this.age = 0;
        this.maxAge = 460;
        this.life = 1;

        this.x = 0;
        this.y = 0;
        this.size = 1;
        this.speedX = 0;
        this.speedY = 0;

        this.baseAngle = this.facingRight ? 0 : Math.PI;
        this.arcSpan = 78 * Math.PI / 180;

        this.arcs = [
            { delay:   0, dur: 260, maxRadius: 22 + Math.random() * 4 },
            { delay:  90, dur: 280, maxRadius: 34 + Math.random() * 4 },
            { delay: 190, dur: 280, maxRadius: 44 + Math.random() * 4 },
        ];
        for (const arc of this.arcs) {
            arc.radius = 0;
            arc.alpha = 0;
        }

        this._anchor();
    }

    _anchor() {
        const p = this.owner;
        if (!p) return;
        this.x = this.facingRight
            ? p.x + p.width * 0.92
            : p.x + p.width * 0.08;
        const isSitting = p.currentState === p.states?.[0];
        this.y = p.y + p.height * (isSitting ? 0.66 : 0.50);
    }

    update(deltaTime) {
        if (this.game.menu?.pause?.isPaused) return;
        this.age += deltaTime;
        this._anchor();

        for (const arc of this.arcs) {
            if (this.age < arc.delay) continue;
            const t = Math.min(1, (this.age - arc.delay) / arc.dur);
            const ease = 1 - Math.pow(1 - t, 2);
            arc.radius = arc.maxRadius * ease;
            arc.alpha = (t < 0.15) ? (t / 0.15) : (1 - (t - 0.15) / 0.85);
        }

        const fadeStart = 320;
        if (this.age >= fadeStart) {
            this.life = Math.max(0, 1 - (this.age - fadeStart) / (this.maxAge - fadeStart));
        }

        if (this.age >= this.maxAge) this.markedForDeletion = true;
    }

    draw(ctx) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,248,225,1)';
        ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 3;

        for (const arc of this.arcs) {
            if (arc.radius <= 0.5 || arc.alpha <= 0) continue;
            ctx.globalAlpha = Math.max(0, Math.min(1, arc.alpha * this.life));
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(
                this.x, this.y, arc.radius,
                this.baseAngle - this.arcSpan / 2,
                this.baseAngle + this.arcSpan / 2
            );
            ctx.stroke();
        }

        ctx.restore();
    }
}
