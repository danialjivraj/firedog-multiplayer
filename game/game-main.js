import { Player } from "./entities/player.js";
import { DistortionEffect } from "./animations/distortion.js";
import { AnimatedToast } from "./interface/animatedToast.js";
import { formatTimeMs } from "./utils/formatTime.js";
import { emptyRecords, recordsOf, newRecordText } from "./utils/records.js";
import { POWER_UP_SPAWN_CONFIG, POWER_DOWN_SPAWN_CONFIG } from "./config/itemSpawnConfig.js";
import { PENGUIN_CUTSCENES, END_CUTSCENES, BOSS_CUTSCENE_CONFIGS, CABIN_ENTRANCE_OVERRIDES } from "./config/cutsceneConfig.js";
// ingame
import { Reset } from "./reset.js";
import { PauseMenu } from "./menu/pauseMenu.js";
import { GameOverMenu } from "./menu/gameOverMenu.js";
// ui
import { InputHandler } from "./interface/input.js";
import { UI } from "./interface/UI.js";
import { Tutorial } from "./interface/tutorial.js";
// menus
import { MainMenu } from "./menu/mainMenu.js";
import { DifficultyMenu } from "./menu/difficultyMenu.js";
import { ForestMapMenu } from "./menu/forestMap.js";
import { HowToPlayMenu } from "./menu/howToPlay/howToPlayMenu.js";
import { Wardrobe } from "./menu/wardrobe/wardrobeMenu.js";
import { RecordsMenu } from "./menu/recordsMenu.js";
import { DeleteProgress, DeleteProgress2 } from "./menu/deleteProgress.js";
import { SettingsMenu } from "./menu/settingsMenu.js";
import { ControlsSettingsMenu } from "./menu/controlsSettingsMenu.js";
import { InterfaceMenu } from "./menu/interfaceMenu.js";
import { getDefaultKeyBindings } from "./config/keyBindings.js";
// audios
import { AudioSettingsMenu } from "./menu/audioSettingsMenu.js";
import {
    MenuAudioHandler, FiredogAudioHandler, EnemySFXAudioHandler, CollisionSFXAudioHandler, MapSoundtrackAudioHandler,
    PowerUpAndDownSFXAudioHandler, CutsceneMusicAudioHandler, CutsceneDialogueAudioHandler, CutsceneSFXAudioHandler
} from "./audioHandler.js";
// animations
import { fadeIn } from "./animations/fading.js";
import { resetShake } from "./animations/shake.js";
import { screenColourFadeIn, screenColourFadeOut } from "./animations/screenColourFade.js";
import { EnemyLore } from "./menu/enemyLore.js";
import {
    saveGameState as persistGameState,
    loadGameState as restoreGameState,
    clearSavedData as resetPersistedData
} from "./persistence/gamePersistence.js";
import { BossManager } from "./entities/enemies/bosses/bossManager.js";
import { SKINS } from "./config/skinsAndCosmetics.js";
import { MenuNavigator } from "./menu/menuNavigator.js";
import { PlayModeMenu } from "./menu/playModeMenu.js";
import { MultiplayerMenu } from "./menu/multiplayer/multiplayerMenu.js";
import { LobbyBrowserMenu } from "./menu/multiplayer/lobbyBrowserMenu.js";
import { LobbyMenu } from "./menu/multiplayer/lobbyMenu.js";
import { LeaveGameMenu } from "./menu/multiplayer/leaveGameMenu.js";
import { NetSession } from "./multiplayer/net/netSession.js";
import { buildId } from "./multiplayer/net/build.js";
import { DEFAULT_SERVER_URL } from "./multiplayer/net/protocol.js";
import { getMenuLayer } from "./menu/dom/menuLayer.js";
import { CoinConvertToast } from "./interface/coinConvertToast.js";
import { getEnemySpawnConfig } from "./config/enemySpawnConfig.js";
import {
    NORMAL_SPEED, GROUND_MARGIN, MAX_TIME_UNDERWATER_MS,
    MAX_PARTICLES, MAX_ENEMIES,
    ENEMY_INTERVAL_MS, NON_ENEMY_INTERVAL_MS,
    GameState, FULL_ENERGY,
    ENEMY_SPAWN_DISTANCE_BUFFER, ITEM_SPAWN_DISTANCE_BUFFER,
    MAX_CREDIT_COINS, TOAST_Y,
    CABIN_COLLISION_OFFSET, PENGUIN_OFFSET_FROM_CABIN,
    CUTSCENE_INPUT_DEBOUNCE_MS, LOOPING_SOUND_FADE_OUT_MS,
    MAX_DISTANCE, WINNING_COINS,
    STAR_REVEAL_INTRO_DELAY_MS, STAR_REVEAL_DURATION_MS,
    originalFrameInterval, normalizeDelta,
} from "./config/constants.js";
import { sharedWorldSpeed, applyScrollDrift } from "./multiplayer/sharedScroll.js";
import { pickTarget } from "./multiplayer/targeting.js";
import { firedogScale, scaledCoins } from "./multiplayer/balance.js";
import { drawNameTags } from "./multiplayer/nameTags.js";
import { CoopSession } from "./multiplayer/coopSession.js";
import { tellGoneFireballs } from "./multiplayer/fireballSync.js";

export { GameState };

export class Game {
    constructor(canvas, width, height) {
        this.canvas = canvas;
        this.width = width;
        this.height = height;
        // general
        this.speed = 0;
        this.normalSpeed = NORMAL_SPEED;
        this.groundMargin = GROUND_MARGIN;
        this.maxDistance = MAX_DISTANCE;
        this.winningCoins = WINNING_COINS;
        this.coins = 0;
        this.notEnoughCoins = false;
        this.surplusCoins = 0;
        this.time = 0;
        this.hiddenTime = 0;
        this.maxTimeUnderwater = MAX_TIME_UNDERWATER_MS;
        this.maxParticles = MAX_PARTICLES;
        this.maxEnemies = MAX_ENEMIES;
        this.enemyTimer = 0;
        this.enemyInterval = ENEMY_INTERVAL_MS;
        this.nonEnemyTimer = 0;
        this.nonEnemyInterval = NON_ENEMY_INTERVAL_MS;
        this.invisibleColourOpacity = 0;
        this.gameOver = false;
        this.debug = false;
        // credit coins and skins/cosmetics
        this.creditCoins = 0;
        this.ownedSkins = {};
        this.ownedCosmetics = {};
        this.metaToasts = [];
        this.coinConvertToasts = [];
        this._pendingCoinConvertAmount = 0;
        this.pendingStarReveal = null;
        this.starRevealAge = 0;
        this.starRevealStartDelay = 0;
        this.pendingGiftAnnouncement = null;
        // player/audio handlers/menus/etc classes and vars...
        this.player = new Player(this);
        this.player.currentState = this.player.states[0];
        this.player.currentState.enter();
        this.players = [this.player];
        this.localPlayerIndex = 0;
        this.uiLayoutStyle = "compact";
        this.windowMode = "windowed";
        this.input = new InputHandler(this);
        this.UI = new UI(this);
        this.background = null;
        this.cabin = null;
        this.penguini = null;
        this.fontColor = "black";
        this.resetInstance = new Reset(this);
        this.audioHandler = {
            mapSoundtrack: new MapSoundtrackAudioHandler(this),
            menu: new MenuAudioHandler(this),
            cutsceneDialogue: new CutsceneDialogueAudioHandler(this),
            cutsceneSFX: new CutsceneSFXAudioHandler(this),
            cutsceneMusic: new CutsceneMusicAudioHandler(this),
            enemySFX: new EnemySFXAudioHandler(this),
            firedogSFX: new FiredogAudioHandler(this),
            collisionSFX: new CollisionSFXAudioHandler(this),
            powerUpAndDownSFX: new PowerUpAndDownSFXAudioHandler(this),
        };
        this.isTutorialActive = true;
        this.noDamageDuringTutorial = false;
        this.tutorial = new Tutorial(this);
        this.keyBindings = getDefaultKeyBindings();
        this._defaultKeyBindings = getDefaultKeyBindings();
        this.menuLayer = getMenuLayer();
        // Connects only when the Multiplayer menu opens.
        this.net = new NetSession({ build: buildId });
        this.multiplayerName = "";
        this.multiplayerServer = DEFAULT_SERVER_URL;
        this.multiplayerCode = false;
        this.multiplayerNotice = null;
        this.coop = new CoopSession(this);
        this.coop.attach(this.net);
        this.menu = {
            main: new MainMenu(this),
            playMode: new PlayModeMenu(this),
            multiplayer: new MultiplayerMenu(this),
            lobbyBrowser: new LobbyBrowserMenu(this),
            lobby: new LobbyMenu(this),
            forestMap: new ForestMapMenu(this),
            leaveGame: new LeaveGameMenu(this),
            enemyLore: new EnemyLore(this),
            wardrobe: new Wardrobe(this),
            records: new RecordsMenu(this),
            difficulty: new DifficultyMenu(this),
            howToPlay: new HowToPlayMenu(this),
            settings: new SettingsMenu(this),
            audioSettings: new AudioSettingsMenu(this),
            controlsSettings: new ControlsSettingsMenu(this),
            interfaceSettings: new InterfaceMenu(this),
            deleteProgress: new DeleteProgress(this),
            deleteProgress2: new DeleteProgress2(this),
            pause: new PauseMenu(this),
            gameOver: new GameOverMenu(this),
        };
        this.nav = new MenuNavigator(this);
        this.nav.setRoot(this.menu.main, 0);
        this.currentMenu = this.menu.main;
        this.canSelect = true;
        this.canSelectForestMap = true;
        this.currentMap = null;
        this.powerUpSpawnMultiplier = 1;
        this.powerDownSpawnMultiplier = 1;
        this.map1Unlocked = true;
        this.map2Unlocked = false;
        this.map3Unlocked = false;
        this.map4Unlocked = false;
        this.map5Unlocked = false;
        this.map6Unlocked = false;
        this.map7Unlocked = false;
        this.bonusMap1Unlocked = false;
        this.bonusMap2Unlocked = false;
        this.bonusMap3Unlocked = false;
        this.glacikalDefeated = false;
        this.elyvorgDefeated = false;
        this.ntharaxDefeated = false;
        this.isPlayerInGame = false;
        // records
        this.records = emptyRecords();
        this.coopRecords = emptyRecords();
        this._fullClearRecorded = false;
        this._clearMs = null;
        // arrays
        this.enemies = [];
        this.powerUps = [];
        this.powerDowns = [];
        this.behindPlayerParticles = [];
        this.particles = [];
        this.collisions = [];
        this.floatingMessages = [];
        this.cutscenes = [];
        this.animatedToasts = [];
        // cabin / penguin spawn state
        this.cabinAppeared = false;
        this.penguinAppeared = false;
        this.fixedCabinX = 0;
        this.fixedPenguinX = 0;
        // deferred toasts
        this._pendingClearToast = null;
        this._animatedToastTimeoutId = null;
        // cutscene
        this.cutsceneActive = false;
        this.currentCutscene = null;
        this.enterDuringBackgroundTransition = true;
        this.isEndCutscene = false;
        this.fadingIn = false;
        this.fadingInInitiated = false;
        this.waitForFadeInOpacity = false;
        this.ignoreCutsceneInputUntil = 0;
        this.pauseContext = 'gameplay';
        // penguin
        this.talkToPenguin = false;
        this.enterToTalkToPenguin = false;
        this.talkToPenguinOneTimeOnly = true;
        // boss
        this.bossManager = new BossManager(this);
        // shake
        this.shakeActive = false;
        this.shakeTimer = 0;
        this.shakeDuration = 0;
        // distortion
        this.distortionActive = false;
        this.distortionEffect = new DistortionEffect(this);
        // loading game state
        this.loadGameState();
    }

    get boss() {
        return this.bossManager.state;
    }

    // Online co-op never shows it; saving keeps the setting itself (tutorialSetting).
    get isTutorialActive() {
        return this._tutorialSetting === true && !this.coop?.active;
    }

    set isTutorialActive(value) {
        this._tutorialSetting = value;
    }

    get tutorialSetting() {
        return this._tutorialSetting;
    }

    // ------------------------------------------------------------ Game Class logic ------------------------------------------------------------

    setMenuRoot(menu, arg = 0) {
        if (!this.nav) return;
        this.nav.setRoot(menu, arg);
    }

    openMenu(menu, arg = 0) {
        if (!this.nav) return;
        this.nav.open(menu, arg);
    }

    goBackMenu() {
        if (!this.nav) return;
        this.nav.back();
    }

    startCutscene(cutscene) {
        this.fadingIn = true;
        this.cutsceneActive = true;
        this.currentCutscene = cutscene;
    }

    launchCutscene(CutsceneClass) {
        const cutscene = new CutsceneClass(this);
        this.startCutscene(cutscene);
        cutscene.displayDialogue();
        this.cutscenes.push(cutscene);
        return cutscene;
    }

    showMetaToast(text, delayMs = 200) {
        setTimeout(() => {
            this.metaToasts.push(new AnimatedToast(this, text, { y: TOAST_Y }));
            this.audioHandler.mapSoundtrack.playSound('newRecordSound', false, true);
        }, Math.max(0, delayMs));
    }

    announceEndCutsceneRewards({ delayMs = 450 } = {}) {
        this.announceGiftSkins({ delayMs });
        this.showCoinConvertToast();
    }

    showCoinConvertToast() {
        if (this._pendingCoinConvertAmount <= 0) return;
        const amount = this._pendingCoinConvertAmount;
        this._pendingCoinConvertAmount = 0;
        setTimeout(() => {
            this.coinConvertToasts.push(new CoinConvertToast(this, amount));
        }, 600);
    }

    announceGiftSkins({ delayMs = 450 } = {}) {
        const key = this.pendingGiftAnnouncement;
        if (!key) return false;

        this.pendingGiftAnnouncement = null;

        const skin = SKINS[key];
        const label = skin?.label ?? key;
        const labelFill = skin?.giftColor ?? "yellow";

        this.showMetaToast([
            [{ text: "NEW SKIN UNLOCKED!", fill: "yellow" }],
            [
                { text: "YOU'VE RECEIVED THE ", fill: "yellow" },
                { text: label, fill: labelFill },
                { text: " SKIN!", fill: "yellow" },
            ],
        ], delayMs);

        return true;
    }

    endCutscene() {
        const wasEndCutscene = !!this.isEndCutscene;

        this.cutsceneActive = false;
        this.currentCutscene = null;
        this.pauseContext = 'gameplay';
        this.currentMenu = null;
        if (this.pendingStarReveal) {
            this.starRevealStartDelay = STAR_REVEAL_INTRO_DELAY_MS;
        }
        if (this.input) this.input.clearAll();
        // online co-op: the guest's game goes into the cabin when the host's does
        if (this.cabin && (wasEndCutscene || this._anyFiredogAtCabin(CABIN_COLLISION_OFFSET))) {
            // online co-op, the run is over: the session takes this game back to the lobby, rewards kept if won
            if (this.coop?.runOver) {
                this.coop.finishRun();
                return;
            }
            this.reset();
            this.isPlayerInGame = false;
            if (wasEndCutscene) {
                this.announceEndCutsceneRewards({ delayMs: 450 });
            }
            const together = !!this.coop?.together;
            if (this.currentMap !== 'Map7' || together) {
                this.canSelectForestMap = false;
                if (together) {
                    this.coop.toMapScreen({ cleared: wasEndCutscene });
                } else {
                    this.nav.root = this.menu.main;
                    this.nav.stack = [{ menu: this.menu.main, state: this.menu.main.getNavState() }];
                    this.currentMenu = this.menu.forestMap;
                }
                this.menu.forestMap.showSavingSprite = true;

                setTimeout(() => {
                    this.canSelectForestMap = true;
                    this.menu.forestMap.showSavingSprite = false;

                    const bgName =
                        this.background && this.background.constructor
                            ? this.background.constructor.name
                            : null;

                    this.menu.forestMap.selectNextAfterClear(bgName);
                }, 4000);
            } else {
                this.menu.main.showSavingSprite = true;
                this.canSelect = false;
                this.currentMenu = this.menu.main;
                setTimeout(() => {
                    this.menu.main.showSavingSprite = false;
                    this.canSelect = true;
                }, 4000);
            }
        }
    }

    clearCutsceneState() {
        this.cutsceneActive = false;
        this.currentCutscene = null;
        this.isEndCutscene = false;
        this.pauseContext = 'gameplay';
        this.currentMenu = null;
        this.cutscenes = [];

        if (this.input) this.input.clearAll();
    }

    restartActiveCutscene() {
        const cs = this.currentCutscene;
        if (!cs) return;
        this.stopShake();

        if (typeof cs.removeEventListeners === 'function') cs.removeEventListeners();
        if (typeof cs.stopAllAudio === 'function') cs.stopAllAudio();

        const CutsceneClass = cs.constructor;
        const fresh = new CutsceneClass(this);

        this.startCutscene(fresh);
        fresh.displayDialogue();

        this.ignoreCutsceneInputUntil = performance.now() + CUTSCENE_INPUT_DEBOUNCE_MS;
    }

    exitCutsceneToMainMenu() {
        const cs = this.currentCutscene;
        if (cs && typeof cs.removeEventListeners === 'function') cs.removeEventListeners();
        if (cs && typeof cs.stopAllAudio === 'function') cs.stopAllAudio();

        this.cutsceneActive = false;
        this.currentCutscene = null;
        this.fadingIn = false;
        this.waitForFadeInOpacity = false;
        this.enterDuringBackgroundTransition = true;
        this.isEndCutscene = false;
        this.isPlayerInGame = false;

        this.menu.pause.isPaused = false;
        this.pauseContext = 'gameplay';
        this.currentMenu = this.menu.main;
    }

    goToMainMenuWithSavingAnimation(durationMs = 4000) {
        this.input && (this.input.keys = []);

        this.currentMenu = this.menu.main;
        this.menu.main.showSavingSprite = true;

        this.canSelect = false;
        this.canSelectForestMap = false;

        const fadeInMs = 1400;
        if (this.pendingStarReveal) {
            this.starRevealStartDelay = fadeInMs;
        }

        this.enterDuringBackgroundTransition = false;
        fadeIn(this.canvas, fadeInMs, () => {
            this.enterDuringBackgroundTransition = true;
        });

        setTimeout(() => {
            this.menu.main.showSavingSprite = false;
            this.canSelect = true;
            this.canSelectForestMap = true;
        }, durationMs);
    }

    startShake(durationMs = 0, { ifNotActive = false } = {}) {
        if (ifNotActive && this.shakeActive) return;

        if (this.shakeActive && this.shakeDuration === 0) return;

        this.shakeActive = true;
        this.shakeTimer = 0;
        this.shakeDuration = Math.max(0, durationMs);
    }

    stopShake() {
        this.shakeActive = false;
        this.shakeTimer = 0;
        this.shakeDuration = 0;
        resetShake();
    }

    showAnimatedToast(text, delayMs = 200) {
        if (this._animatedToastTimeoutId) {
            clearTimeout(this._animatedToastTimeoutId);
            this._animatedToastTimeoutId = null;
        }

        this._animatedToastTimeoutId = setTimeout(() => {
            this._animatedToastTimeoutId = null;
            this.animatedToasts.push(new AnimatedToast(this, text, { y: TOAST_Y }));
            this.audioHandler.mapSoundtrack.playSound('newRecordSound', false, true);
        }, Math.max(0, delayMs));
    }

    getEffectiveKeyBindings() {
        const tutorialMapActive =
            this.isTutorialActive && this.currentMap === "Map1";
        if (tutorialMapActive) {
            return this._defaultKeyBindings;
        }
        if (this.player && this.player.isConfused && this.player.confusedKeyBindings) {
            return this.player.confusedKeyBindings;
        }
        return this.keyBindings;
    }

    // For each Firedog in the run (balance.js).
    get winningCoins() {
        return scaledCoins(this, this._winningCoins);
    }

    set winningCoins(coins) {
        this._winningCoins = coins;
    }

    hasMetWinningCoins() {
        const required = Number(this.winningCoins) || 0;
        return this.coins >= required;
    }

    resetBossTimer() {
        this.bossManager.resetBossTimer();
    }

    onBossDefeated(bossId) {
        this.bossManager.onBossDefeated(bossId);
    }

    // hostMs: online co-op, the guest's game keeps the host's time.
    updateBestFullClearRecord(hostMs = null) {
        const fromHost = Number.isFinite(hostMs);
        if (!fromHost && !this.hasMetWinningCoins()) return;

        const newMs = Math.max(0, Math.floor(fromHost ? hostMs : this.time));
        this._clearMs = newMs;

        const mapKey = this.currentMap;
        const records = recordsOf(this);
        if (!mapKey || !records || !records[mapKey]) return;

        const prev = records[mapKey].clearMs;

        if (prev == null || newMs < prev) {
            records[mapKey].clearMs = newMs;
            this.saveGameState();

            const t = formatTimeMs(newMs, 2);
            this._pendingClearToast = [
                [{ text: newRecordText(this), fill: "yellow" }],
                [{ text: "MAP CLEARED IN ", fill: "yellow" }, { text: t, fill: "orange" }],
            ];
        }
    }

    reset(opts) {
        this.resetInstance.reset(opts);
        this.coop?.afterReset?.();
    }

    get bossTime() {
        return this.bossManager.bossTime;
    }
    set bossTime(v) {
        this.bossManager.bossTime = v;
    }

    get hasActiveBoss() {
        return this.bossManager.hasActiveBoss;
    }
    get isBossVisible() {
        return this.bossManager.isBossVisible;
    }
    get bossInFight() {
        return this.bossManager.bossInFight;
    }

    get gameState() {
        if (this.cutsceneActive && !this.talkToPenguin && !(this.boss && this.boss.talkToBoss)) {
            return GameState.CUTSCENE;
        }
        if (this.currentMenu && this.currentMenu.menuInGame === false) {
            return GameState.MENU;
        }
        if (this.isPlayerInGame) {
            return GameState.GAMEPLAY;
        }
        return GameState.MENU;
    }

    // ------------------------------------------------------------ Update ------------------------------------------------------------

    update(deltaTime) {
        if (
            this.background &&
            this.background.constructor &&
            this.currentMap !== this.background.constructor.name
        ) {
            this.currentMap = this.background.constructor.name;
        }

        const tutorialMapActive = this.isTutorialActive && this.currentMap === "Map1";
        if (tutorialMapActive) {
            this.tutorial.update(deltaTime);
            this.noDamageDuringTutorial = true;
        } else {
            this.tutorial.tutorialPause = false;
            this.noDamageDuringTutorial = false;
        }

        if (!this.menu.pause.isPaused && this.tutorial.tutorialPause === false && !this.coop?.held) {
            this._updateBossTimers(deltaTime);
            this._updateGameTimers(deltaTime);
            if (this.background) this.background.update(deltaTime);
            this._updateSpawnTimers(deltaTime, tutorialMapActive);
            this.hiddenTime += deltaTime;
            this._updateShakeTimer(deltaTime);
            this.player.update(this.input.keys, deltaTime);
            if (this.players.length > 1) {
                this._updatePartners(deltaTime);
                this._updateSharedScroll(deltaTime);
            }
            this.coins = Math.max(0, this.coins);
            this._updateEntities(deltaTime);
            this._cleanupEntities();
            this._checkPenguinCutscene();
            this._checkBossCutscenes();
            this._checkCabinEntrance();
            if (this.distortionActive || this.distortionEffect.amount > 0.01) {
                this.distortionEffect.update(deltaTime);
            }
            if (this.players.length > 1) this._settlePartners();
        }

        this._updateScreenEffects(deltaTime);
    }

    // players[0] is always game.player: replacing game.player (as Reset does) keeps the others.
    get players() {
        const list = this._players;
        if (!list || list[0] !== this.player) {
            this._players = [this.player, ...(list ? list.slice(1) : [])];
        }
        return this._players;
    }

    set players(list) {
        this._players = list;
        this.player = list[0];
    }

    // The Firedog played on this machine, drawn in front of the others.
    get localPlayer() {
        return this.players[this.localPlayerIndex] ?? this.player;
    }

    getTargetFor(enemy) {
        return this.players.length > 1 ? pickTarget(enemy, this.players) : this.player;
    }

    _updatePartners(deltaTime) {
        for (const partner of this.players) {
            if (partner === this.player) continue;
            partner.update(partner.localInput ? partner.localInput.keys() : [], deltaTime);
        }
    }

    // The other player's Firedog shows what its own game said, whatever this game wrote on it meanwhile.
    _settlePartners() {
        for (const partner of this.players) {
            if (partner !== this.player) partner.settle?.();
        }
    }

    _updateSharedScroll(deltaTime) {
        if (this.gameOver) return;
        const hostSpeed = this.coop?.hostSpeed;
        this.speed = typeof hostSpeed === 'number' ? hostSpeed : sharedWorldSpeed(this);
        // with the cabin or a boss in full view the background stands still, so no Firedog drifts back
        if (this.cabin?.isFullyVisible || this.isBossVisible) return;
        applyScrollDrift(this.players, this.speed, normalizeDelta(deltaTime), this.width);
    }

    _updateBossTimers(deltaTime) {
        this.bossManager.updateBossTimers(deltaTime);
        this.bossManager.keepHealthInStep?.();
    }

    // Online co-op: the other game's clock moves too.
    shiftClock(ms) {
        if (!Number.isFinite(ms) || ms === 0) return;
        this.time += ms;
        this.flashClock(ms);
        this.coop?.shareClockShift?.(ms);
    }

    flashClock(ms) {
        this.UI?.triggerTimerFlash?.(ms < 0 ? 'yellow' : 'red');
    }

    _updateGameTimers(deltaTime) {
        if (this.cabin && this.cabin.isFullyVisible) {
            if (!this._fullClearRecorded && this.hasMetWinningCoins() && !this.coop?.followsHost) {
                this._fullClearRecorded = true;
                this.updateBestFullClearRecord();
            }
        } else if (!this.gameOver) {
            this.time += deltaTime;
            // The air runs out for everyone at once: any Firedog underwater ends the game.
            if (this.time > this.maxTimeUnderwater && this.players.some(player => player.isUnderwater)) {
                this.audioHandler.firedogSFX.playSound('gettingHit', false, true);
                this.gameOver = true;
            }
        } else {
            this.speed = 0;
        }
    }

    _updateSpawnTimers(deltaTime, tutorialMapActive) {
        if (this.cabin && this.cabin.isFullyVisible) return;

        const enemyThreshold = originalFrameInterval(this.enemyInterval) / firedogScale(this);
        const nonEnemyThreshold = originalFrameInterval(this.nonEnemyInterval);

        const spawns = !tutorialMapActive && (this.coop?.ownsWorld ?? true);

        this.enemyTimer += deltaTime;
        if (this.enemyTimer > enemyThreshold) {
            if (spawns) this.addEnemy();
            this.enemyTimer -= enemyThreshold;
        }

        this.nonEnemyTimer += deltaTime;
        if (this.nonEnemyTimer > nonEnemyThreshold) {
            if (spawns) {
                this.addPowerUp();
                this.addPowerDown();
            }
            if (this.background && this.background.totalDistanceTraveled >= this.maxDistance) {
                if (!this.cabinAppeared) {
                    this.cabinAppeared = true;
                    this.fixedCabinX = this.width - this.cabin.width;
                }
                if (!this.penguinAppeared) {
                    this.penguinAppeared = true;
                    this.fixedPenguinX = this.width - this.cabin.width - PENGUIN_OFFSET_FROM_CABIN;
                    this.talkToPenguin = true;
                }
            }
            this.nonEnemyTimer -= nonEnemyThreshold;
        }
    }

    _updateShakeTimer(deltaTime) {
        if (this.shakeActive && this.shakeDuration > 0) {
            this.shakeTimer += deltaTime;
            if (this.shakeTimer >= this.shakeDuration) {
                this.stopShake();
            }
        }
    }

    _updateEntities(deltaTime) {
        if (this.coop?.mirrorsWorld) {
            // online, the guest's game: the enemies and items are the host's (worldSync.js)
            this.coop.updateWorld(deltaTime);
        } else {
            this.powerUps.forEach(p => p.update(deltaTime));
            this.powerDowns.forEach(p => p.update(deltaTime));
            this.enemies.forEach(e => e.update(deltaTime));
        }
        this.floatingMessages.forEach(m => m.update(deltaTime));
        this.animatedToasts.forEach(t => t.update(deltaTime));
        if (this.cabinAppeared && this.cabin) this.cabin.update(deltaTime);
        if (this.penguinAppeared && this.penguini) this.penguini.update(deltaTime);
        this.behindPlayerParticles.forEach(p => p.update(deltaTime));
        this.particles.forEach(p => p.update(deltaTime));

        if (this.particles.length > this.maxParticles) {
            let keepCount = 0;
            for (let i = 0; i < this.particles.length; i++) {
                if (this.particles[i]._isSpinningChicks) {
                    if (i !== keepCount) {
                        const tmp = this.particles[keepCount];
                        this.particles[keepCount] = this.particles[i];
                        this.particles[i] = tmp;
                    }
                    keepCount++;
                }
            }
            const limit = Math.max(keepCount, this.maxParticles);
            if (this.particles.length > limit) {
                this.particles.splice(keepCount, this.particles.length - limit);
            }
        }

        this.collisions.forEach(c => c.update(deltaTime));
    }

    _cleanupEntities() {
        // handle enemy looping sounds before removal
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const enemy = this.enemies[i];
            if (!enemy.markedForDeletion) continue;
            if (enemy.loopingSoundId) {
                let soundStillNeeded = false;
                for (let j = 0; j < this.enemies.length; j++) {
                    if (j !== i && !this.enemies[j].markedForDeletion &&
                        this.enemies[j].loopingSoundId === enemy.loopingSoundId) {
                        soundStillNeeded = true;
                        break;
                    }
                }
                if (!soundStillNeeded) {
                    if (enemy.loopingSoundFadeOut) {
                        if (this.audioHandler.enemySFX.isPlaying(enemy.loopingSoundId)) {
                            this.audioHandler.enemySFX.fadeOutAndStop(enemy.loopingSoundId, LOOPING_SOUND_FADE_OUT_MS);
                        }
                    } else {
                        this.audioHandler.enemySFX.stopSound(enemy.loopingSoundId);
                    }
                }
            }
        }

        Game._removeDeleted(this.enemies);
        Game._removeDeleted(this.powerUps);
        Game._removeDeleted(this.powerDowns);
        tellGoneFireballs(this);
        Game._removeDeleted(this.behindPlayerParticles);
        Game._removeDeleted(this.particles);
        Game._removeDeleted(this.collisions);
        Game._removeDeleted(this.floatingMessages);
        Game._removeDeleted(this.animatedToasts);
    }

    static _removeDeleted(arr) {
        let write = 0;
        for (let read = 0; read < arr.length; read++) {
            if (!arr[read].markedForDeletion) {
                if (read !== write) arr[write] = arr[read];
                write++;
            }
        }
        arr.length = write;
    }

    _checkPenguinCutscene() {
        if (!this.talkToPenguin || !this.talkToPenguinOneTimeOnly || !this.enterToTalkToPenguin) return;
        // online co-op: the guest's Enter asks the host's game, which starts the talk for both
        if (this.coop?.followsHost) return;

        this.enterToTalkToPenguin = false;
        this.talkToPenguini();
    }

    talkToPenguini() {
        const CutsceneClass = PENGUIN_CUTSCENES[this.currentMap];
        if (CutsceneClass) this.launchCutscene(CutsceneClass);
    }

    _checkBossCutscenes() {
        if (this.coop?.followsHost) return;
        if (!this.background || !this.hasActiveBoss || !this.isBossVisible || !this._allFiredogsAtLeftEdge()) return;

        const boss = this.boss;

        for (const cfg of BOSS_CUTSCENE_CONFIGS) {
            if (this.currentMap !== cfg.mapName) continue;
            if (boss.id !== cfg.bossId) continue;

            if (boss.dialogueBeforeOnce) {
                boss.preFight = true;
                boss.postFight = false;
                boss.dialogueBeforeOnce = false;

                this.bossManager.preparePlayerForBossFight();

                this.launchCutscene(cfg.beforeCutscene);
                break;
            }

            if (boss.dialogueAfterOnce && boss.startAfterDialogueWhenAnimEnds) {
                boss.preFight = false;
                boss.postFight = true;
                boss.dialogueAfterOnce = false;
                boss.dialogueAfterLeaving = true;

                for (const player of this.players) player.energy = FULL_ENERGY;

                this.launchCutscene(cfg.afterCutscene);
                break;
            }
        }
    }

    launchBossTalk(after) {
        const boss = this.boss;
        const cfg = BOSS_CUTSCENE_CONFIGS.find((entry) => entry.mapName === this.currentMap && entry.bossId === boss.id);
        if (!cfg) return null;
        return this.launchCutscene(after ? cfg.afterCutscene : cfg.beforeCutscene);
    }

    _anyFiredogAtCabin(offset) {
        return this.players.some(player =>
            player.x + player.width >= this.cabin.x + offset &&
            player.x <= this.cabin.x + this.cabin.width
        );
    }

    _allFiredogsAtLeftEdge() {
        return this.players.every(player => player.x <= 0);
    }

    _checkCabinEntrance() {
        if (this.coop?.followsHost) return;
        const overrides = CABIN_ENTRANCE_OVERRIDES[this.currentMap] || {};
        const enterCabin = overrides.enterOffset ?? 290;

        if (
            this.cabin &&
            this._anyFiredogAtCabin(enterCabin) &&
            this.cabin.isFullyVisible
        ) {
            this.enterCabin();
        }
    }

    enterCabin() {
        const overrides = CABIN_ENTRANCE_OVERRIDES[this.currentMap] || {};
        const openDoor = overrides.doorSound ?? "doorOpening";

        const coinsNow = Math.max(0, Math.floor(this.coins));
        if (coinsNow > 0) {
            const before = Math.max(0, Math.floor(this.creditCoins || 0));
            this.creditCoins = Math.min(MAX_CREDIT_COINS, before + coinsNow);
            this._pendingCoinConvertAmount = this.creditCoins - before;
            this.saveGameState();
        }

        this.audioHandler.cutsceneSFX.playSound(openDoor);
        this.audioHandler.firedogSFX.stopAllSounds();

        const CutsceneClass = END_CUTSCENES[this.currentMap];
        if (CutsceneClass) {
            this.isEndCutscene = true;
            this.isPlayerInGame = false;
            const cutscene = new CutsceneClass(this);
            this.startCutscene(cutscene);
            cutscene.displayDialogue();
        }
    }

    _updateScreenEffects(deltaTime) {
        this.bossManager.updateScreenEffect(deltaTime);

        if (this.players.some(player => player.isInvisible)) {
            this.invisibleColourOpacity = screenColourFadeIn(this.invisibleColourOpacity, 0.014, deltaTime);
        } else {
            this.invisibleColourOpacity = screenColourFadeOut(this.invisibleColourOpacity, deltaTime);
        }
    }

    // ------------------------------------------------------------ Draw ------------------------------------------------------------

    _fillScreen(ctx, style) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = style;
        ctx.fillRect(0, 0, this.width, this.height);
        ctx.restore();
    }

    draw(context) {
        context.clearRect(0, 0, this.width, this.height);

        if (this.background) this.background.draw(context);

        if (this.cabinAppeared && this.cabin) this.cabin.draw(context);
        if (this.penguinAppeared && this.penguini) this.penguini.draw(context);
        this.powerUps.forEach(p => p.draw(context));
        this.powerDowns.forEach(p => p.draw(context));
        this.behindPlayerParticles.forEach(p => p.draw(context));

        // Drawn last, so it is always in front.
        const localPlayer = this.localPlayer;
        for (const player of this.players) {
            if (player !== localPlayer) player.draw(context);
        }
        localPlayer.draw(context);

        this.enemies.forEach(e => e.draw(context));
        this.particles.forEach(p => p.draw(context));
        this.collisions.forEach(c => c.draw(context));
        drawNameTags(context, this.players, localPlayer);

        if (this.player.isUnderwater === true) {
            this._fillScreen(context, "rgba(0, 0, 50, 0.6)");
        }

        this.floatingMessages.forEach(m => m.draw(context));
        this.animatedToasts.forEach(t => t.draw(context));

        const effect = this.boss.screenEffect;
        if (effect && effect.opacity > 0) {
            const [r, g, b] = effect.rgb ?? [0, 0, 0];
            this._fillScreen(context, `rgba(${r}, ${g}, ${b}, ${effect.opacity})`);
        }

        if (this.invisibleColourOpacity > 0) {
            this._fillScreen(context, `rgba(0, 0, 50, ${this.invisibleColourOpacity})`);
        }

        this.cutscenes.forEach(c => c.draw(context));

        if (this.isTutorialActive && this.currentMap === "Map1") {
            this.tutorial.draw(context);
        }
    }

    // ------------------------------------------------------------ Entity Spawning ------------------------------------------------------------

    addEnemy() {
        if (
            this.gameOver ||
            (this.background &&
                this.background.totalDistanceTraveled >= this.maxDistance - ENEMY_SPAWN_DISTANCE_BUFFER)
        ) {
            return;
        }

        if (this.bossManager.spawnBossIfNeeded()) return;
        if (!this.bossManager.canSpawnNormalEnemies()) return;

        const enemiesForCurrentMap = getEnemySpawnConfig(this)[this.currentMap];
        // as many alive, and of each kind, for each Firedog in the run (balance.js)
        const scale = firedogScale(this);

        if (enemiesForCurrentMap && this.enemies.length < this.maxEnemies * scale) {
            for (const { type, probability, spawningDistance } of enemiesForCurrentMap) {
                if (
                    Math.random() < probability &&
                    this.background &&
                    this.background.totalDistanceTraveled >= spawningDistance
                ) {
                    const newEnemy = new type(this);
                    let collision = false;
                    let ofKind = 0;

                    for (let i = 0; i < this.enemies.length; i++) {
                        const existingEnemy = this.enemies[i];
                        if (existingEnemy.constructor === type && ++ofKind >= scale) {
                            collision = true;
                            break;
                        }
                        if (
                            (newEnemy._isImmobileGround &&
                                existingEnemy._isImmobileGround &&
                                Math.abs(newEnemy.x - existingEnemy.x) <
                                (newEnemy.width + existingEnemy.width) / 2)
                        ) {
                            collision = true;
                            break;
                        }
                    }

                    if (!collision) {
                        this.enemies.push(newEnemy);
                    }
                }
            }
        }
    }

    _spawnItems(list, entries, multiplier = 1) {
        if (multiplier === 0) return;
        if (this.bossManager.hasBossConfiguredForCurrentMap()) {
            if (this.bossManager.bossIsEngaged()) return;
            if (this.bossManager.bossGateReached()) return;
        }

        if (
            this.speed > 0 &&
            this.background &&
            this.background.totalDistanceTraveled < this.maxDistance - ITEM_SPAWN_DISTANCE_BUFFER
        ) {
            for (const { type, chance, underwaterOnly } of entries) {
                if (underwaterOnly && !this.player.isUnderwater) continue;
                if (Math.random() < chance * multiplier) list.push(new type(this));
            }
        }
    }

    addPowerUp() {
        this._spawnItems(this.powerUps, POWER_UP_SPAWN_CONFIG, this.powerUpSpawnMultiplier);
    }

    addPowerDown() {
        this._spawnItems(this.powerDowns, POWER_DOWN_SPAWN_CONFIG, this.powerDownSpawnMultiplier);
    }

    // ------------------------------------------------------------ Global Overlays ------------------------------------------------------------

    updateGlobalOverlays(deltaTime) {
        this.menuLayer.sync(this);
        this.metaToasts.forEach(t => t.update(deltaTime));
        Game._removeDeleted(this.metaToasts);
        this.coinConvertToasts.forEach(t => t.update(deltaTime));
        Game._removeDeleted(this.coinConvertToasts);
        this.tickStarReveal(deltaTime);
    }

    tickStarReveal(deltaTime) {
        if (!this.pendingStarReveal || this.cutsceneActive) return;
        const dt = Math.max(0, deltaTime);
        if (this.starRevealStartDelay > 0) {
            this.starRevealStartDelay -= dt;
            return;
        }
        this.starRevealAge += dt;
        if (this.starRevealAge >= STAR_REVEAL_DURATION_MS) {
            this.pendingStarReveal = null;
            this.starRevealAge = 0;
        }
    }

    // ------------------------------------------------------------ Saving logic  ------------------------------------------------------------

    saveGameState() {
        persistGameState(this);
    }

    loadGameState() {
        restoreGameState(this);
    }

    clearSavedData() {
        resetPersistedData(this);
    }
}
