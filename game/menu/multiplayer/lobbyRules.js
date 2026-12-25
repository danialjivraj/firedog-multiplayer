// The lobby's rules: the host's difficulty for the session, from the singleplayer Difficulty
// Settings' options, kept by the server (RULES_MESSAGE).

import { LIVES_OPTIONS, SPAWN_OPTIONS } from '../../config/difficultySettings.js';

export const RULE_ROWS = Object.freeze([
    Object.freeze({ key: 'lives', field: 'livesIndex', label: 'Lives', options: LIVES_OPTIONS }),
    Object.freeze({ key: 'powerUps', field: 'powerUpIndex', label: 'Power Up Rate', options: SPAWN_OPTIONS }),
    Object.freeze({ key: 'powerDowns', field: 'powerDownIndex', label: 'Power Down Rate', options: SPAWN_OPTIONS }),
]);

export function describeRules(rules) {
    const option = (row) => row.options[rules?.[row.field]] ?? '?';
    const [lives, powerUps, powerDowns] = RULE_ROWS.map(option);
    return `${lives} ${lives === '1' ? 'life' : 'lives'} · Power ups: ${powerUps} · Power downs: ${powerDowns}`;
}

export function createRulesSummary(parent) {
    const line = document.createElement('div');
    line.className = 'mp-rules';
    parent.appendChild(line);
    return line;
}
