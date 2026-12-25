// A Firedog as a short list of values for the other game: values[0] is its state (an index into
// Player.states), then one value per SNAPSHOT_FIELDS name. Only what is needed to draw it and its HUD panel.

export const SNAPSHOT_FIELDS = Object.freeze([
    'x', 'y',
    'frameX', 'frameY', 'facingRight',
    'desiredSpeed',
    'isInvisible', 'isInvincible', 'isFrozen', 'frozenOpacity', 'isSlowed',
    'isPoisonedActive', 'isConfused', 'isBluePotionActive', 'isRedPotionActive',
    'isDashing', 'isUnderwater', 'isIce', 'isSpace',
    'lives', 'energy', 'isEnergyExhausted',
    'isHourglassActive', 'hourglassTimer', 'blueFireTimer', 'redPotionTimer',
    'slowedTimer', 'poisonTimer', 'frozenTimer', 'frozenDuration',
    'confuseTimer', 'confuseDuration',
    'isBlackHoleActive', 'blackHoleTimer', 'blackHoleDuration',
    'divingTimer', 'divingCooldown', 'fireballTimer', 'fireballCooldown',
    'invisibleTimer', 'invisibleCooldown', 'invisibleActiveCooldownTimer',
    'dashTimer', 'dashCooldown', 'dashCharges', 'dashBetweenTimer', 'dashBetweenCooldown',
    'dashAwaitingSecond', 'dashSecondWindowTimer',
]);

export const STATE_INDEX = 0;
export const X_INDEX = 1 + SNAPSHOT_FIELDS.indexOf('x');
export const Y_INDEX = 1 + SNAPSHOT_FIELDS.indexOf('y');

function roundValue(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
    if (typeof value === 'boolean') return value;
    return null;
}

export function encodeFiredog(player) {
    const values = [player.states.indexOf(player.currentState)];
    for (const field of SNAPSHOT_FIELDS) values.push(roundValue(player[field]));
    return values;
}

// A value of the wrong kind is skipped, so nothing sent can turn a field into something the drawing code does not expect.
export function applyFiredog(player, values) {
    if (!Array.isArray(values)) return;
    const state = values[STATE_INDEX];
    if (Number.isInteger(state) && player.states[state]) player.currentState = player.states[state];

    SNAPSHOT_FIELDS.forEach((field, i) => {
        const value = values[i + 1];
        if (value === null || value === undefined) return;
        if (typeof value !== typeof player[field]) return;
        if (typeof value === 'number' && !Number.isFinite(value)) return;
        player[field] = value;
    });
}
