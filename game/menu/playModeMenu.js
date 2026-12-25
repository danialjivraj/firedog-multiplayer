import { DomMenu } from './dom/domMenu.js';
import { MultiplayerMenu } from './multiplayer/multiplayerMenu.js';

export class PlayModeMenu extends DomMenu {
    constructor(game) {
        super(game, ['Singleplayer', 'Multiplayer', 'Go Back'], 'Play');
    }

    handleMenuSelection() {
        if (!this.game.canSelect) return;
        const option = this.menuOptions[this.selectedOption];

        super.handleMenuSelection();

        if (option === 'Singleplayer') {
            this.game.audioHandler.menu.playSound('mapOpening', false, true);
            this.game.openMenu(this.game.menu.forestMap, 0);
        } else if (option === 'Multiplayer') {
            this.game.openMenu(this.game.menu.multiplayer, MultiplayerMenu.START_ROW);
        } else {
            this.game.goBackMenu();
        }
    }
}
