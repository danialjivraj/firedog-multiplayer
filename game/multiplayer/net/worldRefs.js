// Objects both machines already have, sent by name instead of copied: the game, its parts and lists,
// and the Firedogs by seat (the host's is 'p0' on both, though each game.player is its own).

const NAMED = [
    ['game', (game) => game],
    ['background', (game) => game.background],
    ['cabin', (game) => game.cabin],
    ['penguini', (game) => game.penguini],
    ['audio', (game) => game.audioHandler],
    ['input', (game) => game.input],
    ['ui', (game) => game.UI],
    ['bossManager', (game) => game.bossManager],
    ['bossState', (game) => game.bossManager?.state],
    ['menu', (game) => game.menu],
    ['tutorial', (game) => game.tutorial],
    ['canvas', (game) => game.canvas],
    ['enemies', (game) => game.enemies],
    ['powerUps', (game) => game.powerUps],
    ['powerDowns', (game) => game.powerDowns],
    ['particles', (game) => game.particles],
    ['behindPlayerParticles', (game) => game.behindPlayerParticles],
    ['collisions', (game) => game.collisions],
    ['floatingMessages', (game) => game.floatingMessages],
];

const PLAYER_TOKEN = /^p(\d)$/;

export class WorldRefs {
    constructor(game) {
        this.game = game;
        this._tokens = new Map();
        this.refOf = (value) => this._tokens.get(value);
        this.resolve = (token) => this._resolve(token);
    }

    refresh() {
        const game = this.game;
        const tokens = this._tokens;
        tokens.clear();
        for (const [name, get] of NAMED) {
            const value = get(game);
            if (value && typeof value === 'object' && !tokens.has(value)) tokens.set(value, name);
        }
        const players = game.players ?? [game.player];
        players.forEach((player, index) => {
            if (player) tokens.set(player, `p${seatOf(player, index)}`);
        });
        return this;
    }

    _resolve(token) {
        if (typeof token !== 'string') return null;
        const seat = PLAYER_TOKEN.exec(token);
        if (seat) {
            const players = this.game.players ?? [this.game.player];
            return players.find((player, index) => player && seatOf(player, index) === Number(seat[1])) ?? null;
        }
        const named = NAMED.find(([name]) => name === token);
        return named ? named[1](this.game) ?? null : null;
    }
}

function seatOf(player, index) {
    return Number.isInteger(player.seat) ? player.seat : index;
}
