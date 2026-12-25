// E2E only: the harness's copy of the game page loads this, to expose the live Game as window.__game.
import { Game } from '../../game/game-main.js';

const original = Game.prototype.updateGlobalOverlays;
Game.prototype.updateGlobalOverlays = function (...args) {
    window.__game = this;
    return original.apply(this, args);
};
