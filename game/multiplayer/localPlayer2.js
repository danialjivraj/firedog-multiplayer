// Dev-only, from the DevTools console (never in a packaged build):
// firedogDev.addPlayer2() / removePlayer2(): a second Firedog on this keyboard
// firedogDev.netLag(150, 40) / netLag(0): delays what online co-op receives

import { createPartner } from './partners.js';
import { actionToken } from '../config/actionTokens.js';

// None of these is in Player 1's default bindings.
export const P2_KEYS = Object.freeze({
    jump: ['ArrowUp'],
    moveBackward: ['ArrowLeft'],
    moveForward: ['ArrowRight'],
    sit: ['ArrowDown'],
    diveAttack: ['ArrowDown'],
    rollAttack: ['Numpad0', 'ControlRight'],
    fireballAttack: ['Numpad1', 'Slash'],
    invisibleDefense: ['Numpad2', 'Period'],
    dashAttack: ['Numpad3', 'Comma'],
});

export const P2_BARK_KEYS = Object.freeze(['Numpad5', 'Quote']);

const CODE_TO_KEY = {
    ArrowUp: 'ArrowUp', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', ArrowDown: 'ArrowDown',
    Numpad0: '0', Numpad1: '1', Numpad2: '2', Numpad3: '3', Numpad5: '5',
    ControlRight: 'Control', Slash: '/', Period: '.', Comma: ',', Quote: "'",
};

export class LocalKeyboardInput {
    constructor(game, keyTable = P2_KEYS, target = globalThis.window, barkKeys = P2_BARK_KEYS) {
        this.game = game;
        this.keyTable = keyTable;
        this.target = target;
        this.down = new Set();
        this.player = null;
        const codes = new Set(Object.values(keyTable).flat());
        const barkCodes = new Set(barkKeys);

        this._onKeyDown = (e) => {
            if (codes.has(e.code)) this.down.add(e.code);
            if (barkCodes.has(e.code) && !e.repeat && this.player) this.game.input?.bark?.(this.player);
        };
        this._onKeyUp = (e) => { this.down.delete(e.code); };
        this._onBlur = () => { this.down.clear(); };

        if (target) {
            target.addEventListener('keydown', this._onKeyDown);
            target.addEventListener('keyup', this._onKeyUp);
            target.addEventListener('blur', this._onBlur);
        }
    }

    clear() {
        this.down.clear();
    }

    detach() {
        if (!this.target) return;
        this.target.removeEventListener('keydown', this._onKeyDown);
        this.target.removeEventListener('keyup', this._onKeyUp);
        this.target.removeEventListener('blur', this._onBlur);
        this.down.clear();
    }

    keys() {
        const game = this.game;
        if (!game.enterDuringBackgroundTransition) return [];

        const scrambled = this.player?.isConfused ? this.player.confusedActions : null;

        const out = [];
        for (const [action, codes] of Object.entries(this.keyTable)) {
            if (!codes.some((code) => this.down.has(code))) continue;
            const token = actionToken(scrambled?.[action] ?? action);
            if (!out.includes(token)) out.push(token);
        }

        if (game.boss?.talkToBoss) {
            return out.length && !game.isBossVisible ? [actionToken('moveForward')] : [];
        }
        return out;
    }
}

export function keyClashes(game, keyTable = { ...P2_KEYS, bark: P2_BARK_KEYS }) {
    const p1Keys = new Set(
        ['jump', 'moveBackward', 'sit', 'moveForward', 'rollAttack', 'diveAttack',
            'fireballAttack', 'invisibleDefense', 'dashAttack']
            .map((action) => game.input.keyForAction(action))
            .filter(Boolean)
    );
    const clashes = new Set();
    for (const codes of Object.values(keyTable)) {
        for (const code of codes) {
            const key = CODE_TO_KEY[code];
            if (key && p1Keys.has(key.length === 1 ? key.toLowerCase() : key)) clashes.add(code);
        }
    }
    return [...clashes];
}

export function addLocalPlayer2(game, target = globalThis.window) {
    if (game.players.length > 1) return game.players[1];
    const p2 = createPartner(game, { input: new LocalKeyboardInput(game, P2_KEYS, target), name: 'P2' });
    game.players = [game.player, p2];
    return p2;
}

export function removeLocalPlayer2(game) {
    for (const partner of game.players.slice(1)) partner.localInput?.detach?.();
    game.players = [game.player];
    game.player.requestScrollSpeed(game.player.desiredSpeed);
}

export function isPackagedBuild(location) {
    const path = decodeURIComponent(location?.pathname ?? '');
    return /[\\/]app\.asar[\\/]/i.test(path);
}

export function installDevConsole(game, target = globalThis.window) {
    if (!target || isPackagedBuild(target.location)) return;
    target.firedogDev = {
        addPlayer2() {
            addLocalPlayer2(game, target);
            const clashes = keyClashes(game);
            return 'Player 2 added. Arrows: move, jump, sit/dive. ' +
                'Numpad 0 or Right Ctrl: roll. Numpad 1 or /: fireball. ' +
                "Numpad 2 or .: invisible. Numpad 3 or ,: dash. Numpad 5 or ': bark." +
                (clashes.length ? ` Warning: Player 1 also uses ${clashes.join(', ')}.` : '');
        },
        removePlayer2() {
            removeLocalPlayer2(game);
            return 'Player 2 removed.';
        },
        netLag(delayMs = 150, jitterMs = 40) {
            const delay = Math.max(0, Number(delayMs) || 0);
            const jitter = Math.max(0, Number(jitterMs) || 0);
            if (!delay) {
                game.net.setLag(null);
                return 'Network lag off.';
            }
            game.net.setLag({ delayMs: delay, jitterMs: jitter });
            return `What this game receives now takes ${delay} to ${delay + jitter} ms longer. firedogDev.netLag(0) turns it off.`;
        },
    };
}
