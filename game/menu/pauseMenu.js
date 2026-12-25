import { DomMenu } from "./dom/domMenu.js";
import { hasUnboundKeybind } from "./dom/menuBadges.js";

const PAUSABLE_CHANNELS = [
    "mapSoundtrack",
    "firedogSFX",
    "enemySFX",
    "collisionSFX",
    "powerUpAndDownSFX",
    "cutsceneMusic",
    "cutsceneSFX",
];

const OPTIONS = ["Resume", "Restart", "Settings", "Back to Main Menu"];
const HOST_OPTIONS = ["Resume", "Restart", "Settings", "Back to Map", "Back to Main Menu"];
// Online co-op, the guest: only the host restarts (coopFlow.js).
const FOLLOWER_OPTIONS = ["Resume", "Settings", "Back to Main Menu"];

export class PauseMenu extends DomMenu {
    constructor(game) {
        super(game, OPTIONS, "Paused");
        this.isPaused = false;
        this.menuInGame = true;
        this.canEscape = false;
        this.pausedBy = null;
        this.otherBusy = null;
    }

    refreshOptions() {
        const coop = this.game.coop;
        const chosen = this.menuOptions[this.selectedOption];
        let choose = chosen;
        if (!coop?.together && this.pausedBy) {
            this.pausedBy = null;
            choose = "Resume";
        }
        if (!coop?.together) this.otherBusy = null;
        const options = coop?.followsHost || coop?.runOver ? FOLLOWER_OPTIONS : coop?.together ? HOST_OPTIONS : OPTIONS;
        if (this.menuOptions.join() !== options.join()) this.menuOptions = options;
        this._choose(choose);
    }

    _choose(option) {
        const index = this.menuOptions.indexOf(option);
        this.selectedOption = index >= 0
            ? index
            : Math.min(Math.max(0, this.selectedOption ?? 0), this.menuOptions.length - 1);
    }

    // Paused by the other player: Resume is greyed out and Settings chosen first, so nothing restarts by mistake.
    setPausedBy(name) {
        const before = this.pausedBy;
        this.pausedBy = name || null;
        this.refreshOptions();
        if (this.pausedBy && !before) this._choose("Settings");
    }

    setOtherBusy(name) {
        this.otherBusy = name || null;
    }

    isOptionDisabled(index) {
        return this.menuOptions[index] === "Resume" && this.resumeHeld();
    }

    resumeHeld() {
        return !!this.pausedBy || !!this.otherBusy;
    }

    syncOptionRows() {
        super.syncOptionRows();
        for (const [index, row] of (this.dom?.rows ?? []).entries()) {
            row.classList.toggle("is-disabled", this.isOptionDisabled(index));
        }
    }

    getPanelNote() {
        if (this.pausedBy) return `${this.pausedBy} paused the game. Only they can resume.`;
        if (this.otherBusy) return `${this.otherBusy} is in Settings. You can resume once they are back.`;
        return "";
    }

    playerToggle() {
        if (this.isPaused && this.resumeHeld()) {
            this.game.audioHandler.menu.playSound("optionHoveredSound", false, true);
            return false;
        }
        this.togglePause();
        return true;
    }

    getOptionBadge(index) {
        return this.menuOptions[index] === "Settings" && hasUnboundKeybind(this.game);
    }

    handleMenuSelection() {
        const selectedOption = this.menuOptions[this.selectedOption];
        if (this.isOptionDisabled(this.selectedOption)) {
            this.game.audioHandler.menu.playSound("optionHoveredSound", false, true);
            return;
        }
        super.handleMenuSelection();
        this.menuActive = false;

        if (selectedOption === "Resume") {
            this.playerToggle();
        } else if (selectedOption === "Restart") {

            if (this.game.pauseContext === "storyCutscene") {
                this.game.restartActiveCutscene();
                if (this.isPaused) this.togglePause();
                return;
            }

            this.togglePause();
            this.game.reset();
        } else if (selectedOption === "Settings") {
            this.game.openMenu(this.game.menu.settings, {
                inGame: true,
                selectedOption: 0,
            });
        } else if (selectedOption === "Back to Map") {
            this.game.coop.backToMap();
        } else if (selectedOption === "Back to Main Menu") {

            const isStoryCutscene = this.game.pauseContext === "storyCutscene";
            const leavingEndCutscene = isStoryCutscene && this.game.isEndCutscene;

            if (isStoryCutscene) {
                this.game.exitCutsceneToMainMenu();
            }

            if (this.isPaused) this.togglePause();

            this.game.isPlayerInGame = false;
            this.game.reset();
            this.game.nav.clear();
            this.game.setMenuRoot(this.game.menu.main, 0);
            if (leavingEndCutscene) {
                this.game.announceEndCutsceneRewards({ delayMs: 450 });
                this.game.goToMainMenuWithSavingAnimation(4000);
            } else {
                this.game.menu.main.activateMenu();
            }
        }
    }

    togglePause() {
        this.isPaused = !this.isPaused;
        this.selectedOption = 0;
        this.pausedBy = null;
        this.otherBusy = null;
        if (this.isPaused) this.refreshOptions();

        if (this.isPaused === true) {
            if (this.game.cutsceneActive && this.game.currentCutscene) {
                this.game.pauseContext = this.game.isPlayerInGame ? "inGameCutscene" : "storyCutscene";
            } else {
                this.game.pauseContext = "gameplay";
            }

            this.game.setMenuRoot(this.game.menu.pause, 0);
        } else {
            this.game.ignoreCutsceneInputUntil = performance.now() + 200;

            this.game.menu.pause.closeAllMenus();
            this.game.nav.clear();
        }

        const action = this.isPaused ? "pauseAllSounds" : "resumeAllSounds";
        for (const channel of PAUSABLE_CHANNELS) {
            this.game.audioHandler[channel][action]();
        }

        this.canEscape = false;
        setTimeout(() => {
            this.canEscape = true;
        }, 1);
    }
}