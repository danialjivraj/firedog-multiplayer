import { ConfirmMenu } from '../deleteProgress.js';

const OPTIONS = ['Yes', 'No'];

export class LeaveGameMenu extends ConfirmMenu {
    constructor(game) {
        super(game, OPTIONS, 'Leave the Game?', {
            heading: 'Leave the Game?',
            question: '',
            labels: ['YES, LEAVE', 'NO, STAY'],
        });
        this._askedText = null;
        this.showStarsSticker = false;
    }

    questionText() {
        const coop = this.game.coop;
        const other = coop?.partnerName ?? 'The other player';
        return coop?.isHost
            ? `Your lobby closes, and ${other} goes back to the list of lobbies.`
            : `You leave ${other}'s lobby, and ${other} waits there for someone else.`;
    }

    // No first, as Escape again would.
    activateMenu(arg = 1) {
        super.activateMenu(arg);
    }

    syncContent() {
        const text = this.questionText();
        if (this.dom?.question && text !== this._askedText) {
            this._askedText = text;
            this.dom.question.textContent = text;
        }
        super.syncContent();
    }

    handleMenuSelection() {
        const selectedOption = this.menuOptions[this.selectedOption];
        super.handleMenuSelection();
        this.game.goBackMenu();
        if (selectedOption === 'Yes') this.game.coop?.leaveMapScreen();
    }

    drawBackdrop(context) {
        const forestMap = this.game.menu.forestMap;
        const wasActive = forestMap.menuActive;
        forestMap.menuActive = true; // the map screen draws only while it is the menu
        try {
            forestMap.draw(context);
        } finally {
            forestMap.menuActive = wasActive;
        }
        context.save();
        context.fillStyle = 'rgba(0, 0, 0, 0.55)';
        context.fillRect(0, 0, this.game.width, this.game.height);
        context.restore();
    }

    update() {
        this.game.audioHandler.menu.stopSound('criminalitySoundtrack');
    }
}
