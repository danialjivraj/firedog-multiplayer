import { Dust, Bubble, Fire, Splash, IceCrystal, DashGhost, DashFireArc } from "../animations/particles.js";
import { getSkinFxTint } from "../animations/skinFx.js";
import { PlayerState, BASE_FRAME_MS, getDt, getNormalizedDt } from "../config/constants.js";
import { isHeldBackByPartner, mustRunToBoss } from "../multiplayer/sharedScroll.js";

export const PARTICLE_SPAWN_INTERVAL_MS = BASE_FRAME_MS;

const left = (game, input) => game.input.isActionActive('moveBackward', input);
const right = (game, input) => game.input.isActionActive('moveForward', input);
const jump = (game, input) => game.input.isActionActive('jump', input);
const sit = (game, input) => game.input.isActionActive('sit', input);
const dive = (game, input) => game.input.isActionActive('diveAttack', input);

const sitEqualsDive = (game) => {
    const s = game.keyBindings && game.keyBindings.sit;
    const d = game.keyBindings && game.keyBindings.diveAttack;
    return !!s && s === d;
};

const anyLR = (game, input) => left(game, input) || right(game, input);
const rollRequested = (game, input) => game.input.isRollAttack(input);

const setAnim = (player, { x = 0, max, y }) => {
    player.frameX = x;
    player.maxFrame = max;
    player.frameY = y;
};

// Exported for the other player's Firedog, which shows the same trails (remoteFiredog.js).
export const spawnDust = (game, x, y) => game.particles.push(new Dust(game, x, y));
export const spawnBubble = (game, x, y) => game.particles.push(new Bubble(game, x, y));
export const spawnFire = (game, x, y, owner) => game.particles.push(new Fire(game, x, y, owner));
export const spawnIceCrystal = (game, x, y) => game.particles.push(new IceCrystal(game, x, y));

export const spawnDashGhost = (game, player) => {
    const skinImg = player.getCurrentSkinImage();
    if (!skinImg) return;

    const layers = player.getCurrentCosmeticImagesInOrder();

    const sx = player.frameX * player.width;
    const sy = player.frameY * player.height;

    const tint = getSkinFxTint(player.getCurrentSkinKey ? player.getCurrentSkinKey() : game.menu?.wardrobe?.currentSkinKey);

    game.behindPlayerParticles.push(
        new DashGhost(game, {
            skinImg,
            layers,
            tint,
            sx,
            sy,
            sw: player.width,
            sh: player.height,
            x: player.x,
            y: player.y,
            dw: player.width,
            dh: player.height,
            facingRight: player.facingRight,
        })
    );
};

export const spawnDashFireArc = (game, player, count = 1) => {
    const facingRight = player.facingRight;
    const x = player.x + (facingRight ? player.width * 0.98 : player.width * 0.02);
    const y = player.y + player.height * 0.52;

    for (let i = 0; i < count; i++) {
        game.particles.push(new DashFireArc(game, x, y, facingRight, game.cabin.isFullyVisible || game.isBossVisible, player));
    }
};

function handleUnderwaterAscend(game, player, input) {
    if (jump(game, input) && !game.gameOver) {
        const dt = getNormalizedDt(game);
        player.y = player.y - 4 * dt;
        player.setState(PlayerState.JUMPING, 1);
        if (player.y < game.height - 400) {
            player.buoyancy = 1;
        } else if (player.y < game.height - 300) {
            player.buoyancy = 2;
        } else if (player.y < game.height - 200) {
            player.buoyancy = 3;
        } else if (player.y < game.height - 100) {
            player.buoyancy = 4;
        }
    }
}

// ------------------------------
// Base State
// ------------------------------
class State {
    constructor(state, game, player = null) {
        this.state = state;
        this.game = game;
        this._player = player;
        this.particleSpawnTimer = 0;
    }
    get player() {
        return this._player || this.game.player;
    }
    gameOver() {
        const player = this.player;
        if (this.game.gameOver) {
            this.game.menu.gameOver.activateMenu();
            player.setState(PlayerState.DYING, 1);
        }
    }
}

// ------------------------------
// States
// ------------------------------
export class Sitting extends State {
    constructor(game, player) {
        super("SITTING", game, player);
    }
    enter() {
        const player = this.player;
        setAnim(player, { x: 0, max: 4, y: 5 });
    }
    handleInput(input, deltaTime) {
        this.gameOver();

        const player = this.player;

        if (player.tryStartDash(input)) return;

        if (anyLR(this.game, input) || mustRunToBoss(this.game)) {
            player.setState(PlayerState.RUNNING, 1);
        } else if (jump(this.game, input)) {
            player.setState(PlayerState.JUMPING, 1);
        } else if (rollRequested(this.game, input) && !this.game.cabin.isFullyVisible) {
            if (this.game.isBossVisible) {
                if (!player.isEnergyExhausted) {
                    player.setState(PlayerState.ROLLING, 0);
                }
            } else {
                player.setState(PlayerState.ROLLING, 2);
            }
        }
    }
}

export class Running extends State {
    constructor(game, player) {
        super("RUNNING", game, player);
    }

    enter() {
        const player = this.player;
        setAnim(player, { x: 0, max: 8, y: 3 });
        this.particleSpawnTimer = 0;
    }

    handleInput(input, deltaTime) {
        this.gameOver();

        const player = this.player;
        player.waitingForPartner = false;

        if (player.tryStartDash(input)) return;

        this.particleSpawnTimer += getDt(this.game);
        while (this.particleSpawnTimer >= PARTICLE_SPAWN_INTERVAL_MS) {
            this.particleSpawnTimer -= PARTICLE_SPAWN_INTERVAL_MS;
            if (player.isSlowed) {
                spawnIceCrystal(
                    this.game,
                    player.x + player.width * 0.6 + 13,
                    player.y + player.height
                );
            } else {
                spawnDust(
                    this.game,
                    player.x + player.width * 0.6,
                    player.y + player.height
                );
            }
        }

        if (this.game.boss.talkToBoss) {
            // do nothing
        } else if (this.game.isBossVisible && !this.oneTime) {
            player.setState(PlayerState.STANDING, 0);
            this.oneTime = true;
        }

        if (this.game.boss.talkToBoss) {
            // do nothing
        } else if (jump(this.game, input)) {
            player.setState(PlayerState.JUMPING, 1);
        } else if (
            rollRequested(this.game, input) &&
            (this.game.isBossVisible === true || !this.game.cabin.isFullyVisible)
        ) {
            if (!player.isEnergyExhausted) {
                player.setState(PlayerState.ROLLING, 2);
            }

        } else if (
            !anyLR(this.game, input) &&
            (this.game.cabin.isFullyVisible || this.game.isBossVisible)
        ) {
            player.setState(PlayerState.STANDING, 0);
        } else if (sit(this.game, input) && anyLR(this.game, input)) {
            // do nothing
        } else if (sit(this.game, input)) {
            player.setState(PlayerState.SITTING, 0);
        } else if (!anyLR(this.game, input) && isHeldBackByPartner(this.game, player)) {
            // still asking to run, so the world goes on once the partner does
            player.setState(PlayerState.STANDING, 1);
            player.waitingForPartner = true;
        }
    }
}

export class Jumping extends State {
    constructor(game, player) {
        super("JUMPING", game, player);
    }
    enter() {
        const player = this.player;

        if (player.isSpace) {
            player.vy = -9;

            if (player.onGround()) {
                player.canSpaceDoubleJump = true;
            }

            this.game.audioHandler.firedogSFX.playSound("jumpSFX");
        } else {
            if (player.onGround()) {
                player.vy -= 27;
                this.game.audioHandler.firedogSFX.playSound("jumpSFX");
            }
        }

        setAnim(player, { x: 0, max: 6, y: 1 });
        this.particleSpawnTimer = 0;
    }

    handleInput(input, deltaTime) {
        this.gameOver();

        const player = this.player;

        if (player.tryStartDash(input)) return;

        if (player.isUnderwater === true) {
            this.particleSpawnTimer += getDt(this.game);
            while (this.particleSpawnTimer >= PARTICLE_SPAWN_INTERVAL_MS) {
                this.particleSpawnTimer -= PARTICLE_SPAWN_INTERVAL_MS;
                spawnBubble(
                    this.game,
                    player.x + player.width * 0.8,
                    player.y + player.height
                );
            }
            handleUnderwaterAscend(this.game, player, input);
        }

        if (player.onGround()) {
            player.setState(PlayerState.RUNNING, 1);
        } else if (
            player.vy > player.weight &&
            player.isUnderwater === false
        ) {
            player.setState(PlayerState.FALLING, 1);
        } else if (
            (dive(this.game, input) || (sit(this.game, input) && sitEqualsDive(this.game))) &&
            player.divingTimer >= player.divingCooldown
        ) {
            if (anyLR(this.game, input)) {
                player.setState(PlayerState.DIVING, 1);
            } else {
                player.setState(PlayerState.DIVING, 0);
            }
        } else if (rollRequested(this.game, input) && !this.game.cabin.isFullyVisible) {
            if (!player.isEnergyExhausted) {
                player.setState(PlayerState.ROLLING, 2);
            } else if (
                player.isEnergyExhausted === true &&
                sit(this.game, input) &&
                player.divingTimer >= player.divingCooldown
            ) {
                player.setState(PlayerState.DIVING, 0);
            }
        }
    }
}

export class Falling extends State {
    constructor(game, player) {
        super("FALLING", game, player);
    }
    enter() {
        const player = this.player;
        setAnim(player, { x: 0, max: 6, y: 2 });
        this.particleSpawnTimer = 0;
    }
    handleInput(input, deltaTime) {
        this.gameOver();

        const player = this.player;

        if (player.tryStartDash(input)) return;

        if (
            player.isSpace &&
            !player.onGround() &&
            jump(this.game, input) &&
            player.canSpaceDoubleJump
        ) {
            player.canSpaceDoubleJump = false;
            player.setState(PlayerState.JUMPING, 1);
            return;
        }

        if (player.isUnderwater === true) {
            this.particleSpawnTimer += getDt(this.game);
            while (this.particleSpawnTimer >= PARTICLE_SPAWN_INTERVAL_MS) {
                this.particleSpawnTimer -= PARTICLE_SPAWN_INTERVAL_MS;
                spawnBubble(
                    this.game,
                    player.x + player.width * 0.8,
                    player.y + player.height
                );
            }
            if (jump(this.game, input)) {
                const dt = getNormalizedDt(this.game);
                player.y = player.y - 4 * dt;
                player.setState(PlayerState.JUMPING, 1);
                if (player.y < this.game.height - 400) {
                    player.buoyancy = 1;
                } else if (player.y < this.game.height - 300) {
                    player.buoyancy = 2;
                } else if (player.y < this.game.height - 200) {
                    player.buoyancy = 3;
                } else if (player.y < this.game.height - 100) {
                    player.buoyancy = 4;
                }
            }
        }

        if (rollRequested(this.game, input) && player.onGround() && this.game.cabin.isFullyVisible) {
            player.setState(PlayerState.STANDING, 0);
        } else if (player.onGround()) {
            this.game.audioHandler.firedogSFX.playSound("fallingSFX");
            player.setState(PlayerState.RUNNING, 1);
        } else if (
            (dive(this.game, input) || (sit(this.game, input) && sitEqualsDive(this.game))) &&
            player.divingTimer >= player.divingCooldown
        ) {
            if (anyLR(this.game, input)) {
                player.setState(PlayerState.DIVING, 1);
            } else {
                player.setState(PlayerState.DIVING, 0);
            }
        }
        if (rollRequested(this.game, input) && this.game.isBossVisible && player.onGround()) {
            player.setState(PlayerState.STANDING, 0);
        } else if (rollRequested(this.game, input) && !this.game.cabin.isFullyVisible) {
            if (player.energy > 0) {
                if (!player.isEnergyExhausted) {
                    player.setState(PlayerState.ROLLING, 2);
                }
            }
        }
    }
}

export class Rolling extends State {
    constructor(game, player) {
        super("ROLLING", game, player);
    }

    enter() {
        const player = this.player;
        setAnim(player, { x: 0, max: 6, y: 6 });
        this.particleSpawnTimer = 0;
    }

    handleInput(input, deltaTime) {
        this.gameOver();

        const player = this.player;

        if (player.tryStartDash(input)) return;

        if (!player.isEnergyExhausted) {
            player.drainEnergy(deltaTime);

            if (
                player.isSpace &&
                !player.onGround() &&
                player.vy >= 0 &&
                jump(this.game, input) &&
                player.canSpaceDoubleJump
            ) {
                player.canSpaceDoubleJump = false;
                player.vy = -9;
                this.game.audioHandler.firedogSFX.playSound("jumpSFX");
                return;
            }

            if (this.game.isBossVisible && !this.oneTime) {
                player.setState(PlayerState.STANDING, 0);
                this.oneTime = true;
            }
            if (this.game.cabin.isFullyVisible) {
                player.setState(PlayerState.STANDING, 0);
            } else {
                this.particleSpawnTimer += getDt(this.game);
                while (this.particleSpawnTimer >= PARTICLE_SPAWN_INTERVAL_MS) {
                    this.particleSpawnTimer -= PARTICLE_SPAWN_INTERVAL_MS;
                    spawnFire(
                        this.game,
                        player.x + player.width * 0.5,
                        player.y + player.height * 0.5,
                        player
                    );
                }

                if (!rollRequested(this.game, input) && player.onGround()) {
                    player.setState(PlayerState.RUNNING, 1);

                } else if (!rollRequested(this.game, input) && !player.onGround()) {
                    player.setState(PlayerState.FALLING, 1);

                } else if (
                    rollRequested(this.game, input) &&
                    jump(this.game, input) &&
                    player.onGround()
                ) {
                    if (player.isSpace) {
                        player.vy = -9;
                        player.canSpaceDoubleJump = true;
                    } else {
                        player.vy -= 27;
                    }
                    this.game.audioHandler.firedogSFX.playSound("jumpSFX");
                } else if (
                    sit(this.game, input) &&
                    player.divingTimer >= player.divingCooldown &&
                    !player.onGround()
                ) {
                    if (anyLR(this.game, input)) {
                        if (player.isBluePotionActive) {
                            player.setState(PlayerState.DIVING, 4);
                        } else {
                            player.setState(PlayerState.DIVING, 2);
                        }
                    } else {
                        player.setState(PlayerState.DIVING, 0);
                    }
                }
            }
        } else if (player.isUnderwater === false) {
            if (player.onGround()) {
                if (this.game.isBossVisible) {
                    player.setState(PlayerState.STANDING, 0);
                } else {
                    player.setState(PlayerState.RUNNING, 1);
                }
            } else {
                if (player.vy <= 0) {
                    player.setState(PlayerState.JUMPING, 1);
                } else {
                    player.setState(PlayerState.FALLING, 1);
                }
            }
        } else {
            player.setState(PlayerState.FALLING, 1);
        }
    }
}

export class Diving extends State {
    constructor(game, player) {
        super("DIVING", game, player);
    }
    enter() {
        const player = this.player;
        setAnim(player, { x: 0, max: 6, y: 6 });

        if (player.isSpace) {
            player.vy = 7;
        } else {
            player.vy = 15;
        }
        this.particleSpawnTimer = 0;
    }
    handleInput(input) {
        this.gameOver();

        const player = this.player;

        if (
            player.isSpace &&
            !player.onGround() &&
            jump(this.game, input) &&
            player.canSpaceDoubleJump
        ) {
            player.canSpaceDoubleJump = false;
            player.divingTimer = 100;
            if (rollRequested(this.game, input)) {
                player.vy = -9;
                this.game.audioHandler.firedogSFX.playSound("jumpSFX");
                player.setState(PlayerState.ROLLING, 2);
            } else {
                player.setState(PlayerState.JUMPING, 1);
            }
            return;
        }

        if (player.isUnderwater === true) {
            player.gravity = 1;
            player.vy = 15;
        }

        this.particleSpawnTimer += getDt(this.game);
        while (this.particleSpawnTimer >= PARTICLE_SPAWN_INTERVAL_MS) {
            this.particleSpawnTimer -= PARTICLE_SPAWN_INTERVAL_MS;
            spawnFire(
                this.game,
                player.x + player.width * 0.5,
                player.y + player.height * 0.5,
                player
            );
        }

        const numberOfParticles = player.isBluePotionActive ? 90 : 30;

        if (player.onGround()) {
            this.game.audioHandler.firedogSFX.playSound("divingSFX", false, true);
            player.divingTimer = 0;
            if (jump(this.game, input)) player.setState(PlayerState.JUMPING, 1);
            else player.setState(PlayerState.RUNNING, 1);
            for (let i = 0; i < numberOfParticles; i++) {
                this.game.particles.push(
                    new Splash(this.game, player.x + player.width * -0.1, player.y, player)
                );
            }
        }

        if (rollRequested(this.game, input) && player.onGround() && this.game.cabin.isFullyVisible) {
            player.setState(PlayerState.STANDING, 0);
        }

        if (player.isUnderwater === true) {
            if (rollRequested(this.game, input) && jump(this.game, input)) {
                player.divingTimer = 0;
                player.setState(PlayerState.ROLLING, 2);
            } else if (jump(this.game, input)) {
                player.divingTimer = 0;
                player.setState(PlayerState.JUMPING, 1);
            }
        }
    }
}

export class Stunned extends State {
    constructor(game, player) {
        super("STUNNED", game, player);
    }
    enter() {
        const player = this.player;
        setAnim(player, { x: 0, max: 10, y: 4 });
    }
    handleInput() {
        this.gameOver();

        const player = this.player;

        if (player.frameX >= 10 && player.onGround()) {
            if (player.previousState === player.states[0]) {
                player.setState(PlayerState.SITTING, 0);
            } else {
                player.setState(PlayerState.RUNNING, 1);
            }
        } else if (player.frameX >= 10 && !player.onGround()) {
            player.setState(PlayerState.FALLING, 1);
        }
    }
}

export class Hit extends State {
    constructor(game, player) {
        super("HIT", game, player);
    }
    enter() {
        const player = this.player;
        setAnim(player, { x: 0, max: 3, y: 9 });
    }
    handleInput() {
        this.gameOver();

        const player = this.player;

        if (player.frameX >= 3 && player.onGround()) {
            if (player.previousState === player.states[0]) {
                player.setState(PlayerState.SITTING, 0);
            } else {
                player.setState(PlayerState.RUNNING, 1);
            }
        } else if (player.frameX >= 3 && !player.onGround()) {
            player.setState(PlayerState.FALLING, 1);
        }
    }
}

export class Standing extends State {
    constructor(game, player) {
        super("STANDING", game, player);
    }
    enter() {
        const player = this.player;
        setAnim(player, { x: 0, max: 6, y: 0 });
    }
    handleInput(input) {
        this.gameOver();

        const player = this.player;

        if (player.tryStartDash(input)) return;

        const waiting = player.waitingForPartner;
        if (waiting) {
            if (!isHeldBackByPartner(this.game, player)) {
                player.setState(PlayerState.RUNNING, 1);
                return;
            }
            if (rollRequested(this.game, input)) {
                if (!player.isEnergyExhausted) player.setState(PlayerState.ROLLING, 2);
                return;
            }
        }

        if (player.isUnderwater === true) {
            if (rollRequested(this.game, input) && !player.onGround()) {
                player.setState(PlayerState.FALLING, 1);
            }
        }

        if (this.game.isBossVisible) {
            if (rollRequested(this.game, input) && player.isEnergyExhausted === false) {
                player.setState(PlayerState.ROLLING, 0);
            }
        }

        if (anyLR(this.game, input)) {
            player.setState(PlayerState.RUNNING, 1);
        } else if (sit(this.game, input)) {
            player.setState(PlayerState.SITTING, 0);
        } else if (jump(this.game, input)) {
            player.setState(PlayerState.JUMPING, waiting ? 1 : 0);
        }
    }
}

export class Dying extends State {
    constructor(game, player) {
        super("DYING", game, player);
        this.deathAnimation = false;
    }
    enter() {
        const player = this.player;
        setAnim(player, { x: 0, max: 11, y: 8 });
    }
    handleInput() {
        const player = this.player;

        if ((player.isUnderwater || player.isSpace) && player.frameX >= player.maxFrame) {
            player.frameX = player.maxFrame;
            this.deathAnimation = true;
        }

        if (player.frameX >= player.maxFrame && player.onGround()) {
            player.frameX = player.maxFrame;
            this.deathAnimation = true;
        }
        if (player.onGround()) {
            this.game.audioHandler.firedogSFX.playSound("deathFall");
        }
    }
}

export class Dashing extends State {
    constructor(game, player) {
        super("DASHING", game, player);

        this.dashFireTimer = 0;
        this.dashFireInterval = 16;
    }

    enter() {
        const player = this.player;

        setAnim(player, { x: 0, max: 8, y: 3 });

        player.dashGhostTimer = 0;
        spawnDashGhost(this.game, player);

        this.dashFireTimer = 0;
    }

    handleInput(input) {
        this.gameOver();

        const player = this.player;
        const dt = getDt(this.game);

        player.dashGhostTimer += dt;
        while (player.dashGhostTimer >= player.dashGhostInterval) {
            player.dashGhostTimer -= player.dashGhostInterval;
            spawnDashGhost(this.game, player);
        }

        const numberOfParticles = player.isBluePotionActive ? 4 : 2;

        this.dashFireTimer += dt;
        while (this.dashFireTimer >= this.dashFireInterval) {
            this.dashFireTimer -= this.dashFireInterval;

            spawnDashFireArc(this.game, player, numberOfParticles);

            if (Math.random() < 0.35) {
                spawnDashFireArc(this.game, player, numberOfParticles);
            }
        }

        if (player.isDashing) return;

        if (!player.onGround()) {
            if (player.vy > player.weight && !player.isUnderwater) {
                player.setState(PlayerState.FALLING, 1);
            } else {
                player.setState(PlayerState.JUMPING, 1);
            }
            return;
        }

        const worldStopped = this.game.isBossVisible || this.game.cabin.isFullyVisible;

        if (worldStopped) {
            if (anyLR(this.game, input)) player.setState(PlayerState.RUNNING, 1);
            else player.setState(PlayerState.STANDING, 0);
        } else {
            player.setState(PlayerState.RUNNING, 1);
        }
    }
}
