// "action:jump" in an input list means jump, whatever key Player 1 has bound to it. A partner's
// input uses these, so Player 1's bindings never reach it.
export const ACTION_TOKEN_PREFIX = 'action:';

export function actionToken(action) {
    return ACTION_TOKEN_PREFIX + action;
}
