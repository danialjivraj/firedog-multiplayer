import { getDefaultKeyBindings } from '../config/keyBindings.js';
import { BarkBurst } from '../animations/particles.js';
import { actionToken } from '../config/actionTokens.js';

export class InputHandler {
    constructor(game) {
        this.game = game;

        this.keys = [];
        this.isJumpKeyPressed = false;

        this._defaultBindings = getDefaultKeyBindings();

        // keyboard
        window.addEventListener('keydown', (e) => {
            const lowercaseKey = this.normalizeKey(e.key);

            if (
                e.key === 'Enter' &&
                this.game.enterDuringBackgroundTransition &&
                !(this.game.boss.talkToBoss && this.game.isBossVisible) &&
                this.game.talkToPenguin
            ) {
                this.game.enterToTalkToPenguin = true;
            }

            if (e.key === 'Tab') {
                const tutorialMapActive =
                    this.game.isPlayerInGame === true &&
                    this.game.isTutorialActive === true &&
                    this.game.currentMap === 'Map1' &&
                    this.game.menu.pause.isPaused === false;

                if (tutorialMapActive && this.game.tutorial) {
                    if (!e.repeat && !this.game.tutorial.isSkipInProgress()) {
                        this.game.tutorial.skipToLastStepWithFade(200, 300, 200);
                    }
                    e.preventDefault();
                    return;
                }
            }

            const isGameplayKey = this.isMappedGameplayKey(lowercaseKey);

            const jumpNorm = this.getJumpKeyNorm();

            const jumpAllowed = !(lowercaseKey === jumpNorm && this.game.player.isUnderwater);

            if (
                isGameplayKey &&
                jumpAllowed &&
                this.keys.indexOf(lowercaseKey) === -1 &&
                this.game.enterDuringBackgroundTransition
            ) {
                if (!this.game.boss.talkToBoss) {
                    this.keys.push(lowercaseKey);
                } else {
                    if (!this.game.isBossVisible) {
                        const forwardKey = this.keyForAction('moveForward') || 'd';
                        this.keys.push(forwardKey);
                    }
                }
            }

            if (e.ctrlKey && lowercaseKey === 'b' && !e.repeat) {
                this.bark();
            }

            if (e.key === 'Tab' && this.game.canSelectForestMap) {
                if (this.game.currentMenu === this.game.menu.forestMap) {
                    this.game.nav.openTransient(this.game.menu.enemyLore, 0);
                    this.game.audioHandler.menu.playSound('enemyLoreOpenBookSound', false, true);
                    e.preventDefault();
                    return;
                }

                if (this.game.currentMenu === this.game.menu.enemyLore) {
                    this.game.nav.closeTransient();
                    this.game.audioHandler.menu.playSound('enemyLoreCloseBookSound', false, true);
                    e.preventDefault();
                    return;
                }
            }

            if (
                e.key === 'F1' &&
                !e.repeat &&
                this.game.isPlayerInGame &&
                !this.game.menu.pause.isPaused &&
                !this.game.cutsceneActive
            ) {
                this.game.UI.cycleTip();
                e.preventDefault();
            }

            // if (lowercaseKey === 'm') {
            //     this.game.debug = !this.game.debug;
            // }

            if (
                lowercaseKey === jumpNorm &&
                this.game.player.isUnderwater &&
                this.game.enterDuringBackgroundTransition
            ) {
                if (!this.isJumpKeyPressed) {
                    this.isJumpKeyPressed = true;
                    this.keys.push(jumpNorm);
                }
            }

            if (e.key === 'Escape') {
                if (this.game.currentMenu && this.game.currentMenu.waitingForKey) {
                    e.preventDefault();
                    e.stopPropagation();
                }

                const isStoryCutscene =
                    this.game.cutsceneActive &&
                    !this.game.isPlayerInGame &&
                    !this.game.talkToPenguin &&
                    !(this.game.boss && this.game.boss.talkToBoss);

                if (isStoryCutscene) {
                    if (!this.game.enterDuringBackgroundTransition) return;
                    if (this.game.fadingIn || this.game.waitForFadeInOpacity) return;

                    if (this.game.menu.pause.isPaused && this.game.currentMenu) {
                        this.handleEscapeKey();
                        return;
                    }

                    this.game.menu.pause.togglePause();
                    return;
                }

                if (this.game.isPlayerInGame) {
                    if (!this.game.enterDuringBackgroundTransition) {
                        return;
                    }

                    if (
                        (!this.game.currentMenu && !this.game.cutsceneActive && !this.game.notEnoughCoins && !this.game.gameOver) ||
                        (this.game.cutsceneActive &&
                            (this.game.boss.talkToBoss || this.game.talkToPenguin))
                    ) {
                        this.game.menu.pause.playerToggle();
                    }
                }

                if (
                    this.game.currentMenu &&
                    this.game.menu.forestMap.showSavingSprite === false
                ) {
                    this.handleEscapeKey();
                }
                return;
            }
        });

        window.addEventListener('keyup', (e) => {
            const lowercaseKey = this.normalizeKey(e.key);
            const jumpNorm = this.getJumpKeyNorm();

            if (lowercaseKey === jumpNorm) {
                this.isJumpKeyPressed = false;
            }

            if (this.isMappedGameplayKey(lowercaseKey)) {
                const idx = this.keys.indexOf(lowercaseKey);
                if (idx !== -1) this.keys.splice(idx, 1);
            }
        });

        // mouse
        document.addEventListener('mousedown', (event) => {
            if (!this.game.enterDuringBackgroundTransition) return;

            if (this.game.boss.talkToBoss) {
                if (!this.game.isBossVisible) {
                    const forwardKey = this.keyForAction('moveForward') || 'd';
                    if (this.keys.indexOf(forwardKey) === -1) {
                        this.keys.push(forwardKey);
                    }
                }
                return;
            }

            if (event.button === 0) {
                if (this.keys.indexOf('leftClick') === -1) this.keys.push('leftClick');
            } else if (event.button === 2) {
                if (this.keys.indexOf('rightClick') === -1) this.keys.push('rightClick');
            } else if (event.button === 1) {
                if (this.keys.indexOf('scrollClick') === -1) this.keys.push('scrollClick');
            } else if (event.button === 4) {
                event.preventDefault();
                if (this.keys.indexOf('sideClick1') === -1) this.keys.push('sideClick1');
            }
        });

        document.addEventListener('auxclick', (event) => {
            if (event.button === 3 || event.button === 4) {
                event.preventDefault();
            }
        });

        document.addEventListener('mouseup', (event) => {
            if (!this.game.enterDuringBackgroundTransition) return;

            if (this.game.boss.talkToBoss && !this.game.isBossVisible) {
                return;
            }

            if (event.button === 0 || event.button === 2 || event.button === 1 || event.button === 4) {
                const mouseClickType =
                    event.button === 0 ? 'leftClick'
                        : event.button === 2 ? 'rightClick'
                            : event.button === 1 ? 'scrollClick'
                                : 'sideClick1';

                const index = this.keys.indexOf(mouseClickType);
                if (index !== -1) this.keys.splice(index, 1);

                if (event.button === 0 && this.game.talkToPenguin) {
                    this.game.enterToTalkToPenguin = true;
                }
            }
        });
    }

    clearAll() {
        this.keys = [];
    }

    bark(player = this.game.player) {
        if (
            !this.game.isPlayerInGame ||
            this.game.menu.pause.isPaused !== false ||
            this.game.tutorial.tutorialPause !== false ||
            this.game.gameOver !== false
        ) {
            return;
        }
        if (player?.partnerSounds) player.partnerSounds.bark();
        else this.game.audioHandler.firedogSFX.playSound('barkSound');
        if (player && Array.isArray(this.game.particles)) {
            this.game.particles.push(new BarkBurst(this.game, player.facingRight !== false, player));
            player.netEvents?.push(['bark']);
        }
    }

    // helpers
    normalizeKey(key) {
        if (!key) return key;
        if (key.length === 1 && key !== 'Enter') return key.toLowerCase();
        return key;
    }

    _bindingsObject() {
        return (this.game.getEffectiveKeyBindings && this.game.getEffectiveKeyBindings())
            || this.game.keyBindings
            || this._defaultBindings
            || {};
    }

    getJumpKeyNorm() {
        return this.keyForAction('jump');
    }

    keyForAction(action) {
        const kbObj = this._bindingsObject();
        if (!kbObj) return null;

        const raw = kbObj[action];

        if (!raw) return null;
        return raw.length === 1 ? raw.toLowerCase() : raw;
    }

    isKeyForAction(key, action) {
        const binding = this.keyForAction(action);
        if (!binding) return false;
        return key === binding;
    }

    isMappedGameplayKey(key) {
        const ACTIONS = [
            'jump',
            'moveBackward',
            'sit',
            'moveForward',
            'rollAttack',
            'diveAttack',
            'fireballAttack',
            'invisibleDefense',
            'dashAttack',
        ];
        return ACTIONS.some((a) => this.isKeyForAction(key, a));
    }

    isActionActive(action, input) {
        const kb = this.keyForAction(action);
        // a partner's input names actions directly (config/actionTokens.js)
        const kbPressed = (kb ? input.includes(kb) : false) || input.includes(actionToken(action));

        let active = kbPressed;
        if (action === 'rollAttack') {
            active = kbPressed || input.includes('rightClick');
        } else if (action === 'fireballAttack') {
            active = kbPressed || input.includes('leftClick');
        } else if (action === 'invisibleDefense') {
            active = kbPressed || input.includes('scrollClick');
        } else if (action === 'dashAttack') {
            active = kbPressed || input.includes('sideClick1');
        }
        return active ? true : undefined;
    }

    isRollAttack(input) { return this.isActionActive('rollAttack', input); }
    isInvisibleDefense(input) { return this.isActionActive('invisibleDefense', input); }
    isFireballAttack(input) { return this.isActionActive('fireballAttack', input); }
    isDashAttack(input) { return this.isActionActive('dashAttack', input); }

    handleEscapeKey() {
        if (this.game.currentMenu && this.game.currentMenu.waitingForKey) {
            this.game.currentMenu.waitingForKey = false;
            this.game.currentMenu.waitingAction = null;
            return;
        }

        const cur = this.game.currentMenu;
        if (!cur) return;

        if (cur === this.game.menu.main) {
            if (cur.selectedOption !== 0) {
                cur.selectedOption = 0;
                this.game.audioHandler.menu.playSound('optionHoveredSound', false, true);
            }
            return;
        }

        if (cur === this.game.menu.enemyLore) {
            this.game.audioHandler.menu.playSound('enemyLoreCloseBookSound', false, true);
            this.game.nav.closeTransient();
            return;
        }

        // A menu that must do something on the way out handles Escape itself, unless it declines (false).
        if (typeof cur.handleEscape === 'function' && cur.handleEscape() !== false) {
            return;
        }

        const gameOverRootActive =
            !!this.game.gameOver ||
            !!this.game.notEnoughCoins ||
            !!this.game.menu.gameOver?.menuActive;

        if (gameOverRootActive) {
            if (cur === this.game.menu.gameOver) return;
            this.game.goBackMenu();
            return;
        }

        if (cur.menuInGame === true) {
            if (cur === this.game.menu.pause) {
                if (this.game.menu.pause.canEscape) {
                    this.game.menu.pause.canEscape = false;
                    if (!this.game.menu.pause.playerToggle()) this.game.menu.pause.canEscape = true;
                }
                return;
            }

            this.game.goBackMenu();
            return;
        }

        this.game.goBackMenu();
    }
}