// The host decides pausing, game over, restarts and the cutscenes; the guest's game follows.
// Either player pauses both games; only that player resumes, and not while the other is in Settings.
// Anything either game sent about an earlier run (n) is ignored.
//
// host's world message, f: n run, p 1 paused, pb 1 paused by the guest, ms 1 host in Settings,
//   o 1 game over, pr the guest's last pause request dealt with, ct clear time, bt boss time (ms),
//   cs [kind, which, line, text, 1 finished, coins] with kind 'start' | 'end' | 'penguini' | 'boss'
//   (coins: the host's at Penguini, or 0 / 1 before / after a boss fight)
// guest's report: n run, pa [request number, 1 pause / 0 resume], d 1 its Firedog fell,
//   tk 1 wants to talk to Penguini, ms 1 in Settings

export class HostFlow {
    constructor(game, { partnerName = () => null, run = 0 } = {}) {
        this.game = game;
        this.partnerName = partnerName;
        this.run = run;
        this.pauseDealt = 0;
        this.partnerBusy = false;
        this._scene = null;
        this._kind = null;
        this._scenes = 0;
        this._extra = 0;
    }

    state() {
        const game = this.game;
        const pause = game.menu?.pause;
        const state = {
            n: this.run,
            p: pause?.isPaused ? 1 : 0,
            o: game.gameOver ? 1 : 0,
            pr: this.pauseDealt,
        };
        if (pause?.isPaused) state.pb = pause.pausedBy ? 1 : 0;
        if (inPauseMenus(game)) state.ms = 1;
        if (!pause?.isPaused) this._noteBusy(false);
        if (Number.isFinite(game._clearMs)) state.ct = game._clearMs;
        if (Number.isFinite(game.bossManager?.defeatMs)) state.bt = game.bossManager.defeatMs;
        const now = sceneOf(game);
        if (now && now.scene !== this._scene) {
            this._scene = now.scene;
            this._kind = now.kind;
            this._scenes++;
            this._extra = now.kind === 'boss'
                ? (game.boss?.postFight ? 1 : 0)
                : (Number.isFinite(now.scene.playerCoins) ? now.scene.playerCoins : 0);
        }
        const scene = this._scene;
        // a Penguini talk ends at once: its end is told until the next cutscene
        if (scene && (now?.scene === scene || scene.finished)) {
            const text = Number.isFinite(scene.textIndex) ? Math.max(0, Math.floor(scene.textIndex)) : 0;
            state.cs = [this._kind, this._scenes, scene.dialogueIndex, text, scene.finished ? 1 : 0, this._extra];
        }
        return state;
    }

    restarted() {
        this.run++;
        this._scene = null;
        this._kind = null;
    }

    receive(report) {
        if (!report || report.n !== this.run) return false;
        const game = this.game;
        this._noteBusy(report.ms === 1);

        const pause = report.pa;
        if (Array.isArray(pause) && Number.isInteger(pause[0]) && pause[0] > this.pauseDealt) {
            this.pauseDealt = pause[0];
            const pauseMenu = game.menu.pause;
            if (pause[1] === 1) {
                if (setPaused(game, true)) markPausedBy(game, this.partnerName() ?? 'The other player');
            } else if (pauseMenu?.isPaused && pauseMenu.pausedBy) {
                setPaused(game, false);
            }
        }
        // a fall as the host's Firedog reached the cabin: the map is cleared all the same
        if (report.d === 1 && !game.gameOver && !endSceneOf(game)) game.gameOver = true;
        if (report.tk === 1 && canTalk(game)) game.enterToTalkToPenguin = true;
        return true;
    }

    _noteBusy(busy) {
        this.partnerBusy = busy && !!this.game.menu?.pause?.isPaused;
        markOtherBusy(this.game, this.partnerBusy ? (this.partnerName() ?? 'The other player') : null);
    }
}

export class GuestFlow {
    constructor(game, { hostName = () => null, restart = () => {}, run = 0 } = {}) {
        this.game = game;
        this.hostName = hostName;
        this.restart = restart;
        this.run = run;
        this.hostOver = false;
        this.pauseAsked = 0;
        this.pauseWanted = null;
        this.pauseDealt = 0;
        this.scenes = 0;
        this._skipping = null;
        this._seenPaused = !!game.menu?.pause?.isPaused;
    }

    watch() {
        const paused = !!this.game.menu?.pause?.isPaused;
        if (paused === this._seenPaused) return;
        this._seenPaused = paused;
        this.pauseAsked++;
        this.pauseWanted = paused;
    }

    follow(state) {
        if (!state || typeof state !== 'object' || !Number.isInteger(state.n)) return false;
        if (state.n < this.run) return false;
        // this player's own pause or resume goes first, so the host's older word does not undo it
        this.watch();
        if (state.n > this.run) {
            this.run = state.n;
            this.hostOver = false;
            this.restart();
            this._seenPaused = !!this.game.menu?.pause?.isPaused;
        }
        const game = this.game;

        if (Number.isInteger(state.pr)) this.pauseDealt = Math.max(this.pauseDealt, state.pr);
        if (this.pauseDealt >= this.pauseAsked) {
            const wanted = state.p === 1;
            if (wanted !== !!game.menu?.pause?.isPaused) setPaused(game, wanted);
            if (game.menu?.pause?.isPaused) {
                const by = state.pb === 1 ? null : (this.hostName() ?? 'The host');
                if (game.menu.pause.pausedBy !== by) markPausedBy(game, by);
            }
            this._seenPaused = !!game.menu?.pause?.isPaused;
        }
        const hostBusy = state.ms === 1 && !!game.menu?.pause?.isPaused;
        markOtherBusy(game, hostBusy ? (this.hostName() ?? 'The host') : null);

        this.hostOver = state.o === 1;
        if (this.hostOver && !game.gameOver) game.gameOver = true;
        this._takeTimes(state);
        this._followScene(state.cs);
        return true;
    }

    _takeTimes(state) {
        const game = this.game;
        const counts = (ms) => Number.isInteger(ms) && ms >= 0;
        if (counts(state.ct) && !game._fullClearRecorded) {
            game._fullClearRecorded = true;
            game.updateBestFullClearRecord?.(state.ct);
        }
        const manager = game.bossManager;
        if (counts(state.bt) && manager && !manager._bossDefeatRecorded) {
            manager.onBossDefeated?.(game.boss?.id ?? null, state.bt);
        }
    }

    _followScene(cs) {
        if (!Array.isArray(cs) || !SCENE_KINDS.includes(cs[0])) return;
        const [kind, which, line, text, finished, coins] = cs;
        if (![which, line, text].every(Number.isInteger)) return;
        const game = this.game;

        if (which !== this.scenes) {
            if (kind === 'end' && endSceneOf(game)) {
                game.restartActiveCutscene?.();
                this.scenes = which;
            } else if (kind === 'start' && sceneOf(game)?.kind === 'start') {
                // the story began with the map on both; a later one is the host starting it again
                if (this.scenes > 0) game.restartActiveCutscene?.();
                this.scenes = which;
            } else if (!game.cutsceneActive && kind === 'end') {
                leaveGameOver(game);
                game.enterCabin?.();
                this.scenes = which;
            } else if (!game.cutsceneActive && kind === 'penguini' && game.talkToPenguin) {
                // only once Penguini is here too: he comes a moment apart on each game
                talkWithCoins(game, Number.isFinite(coins) ? coins : game.coins);
                this.scenes = which;
            } else if (!game.cutsceneActive && kind === 'boss' && game.boss?.id && game.boss.talkToBoss) {
                // only once this world shows the boss waiting too, or the talk shows without the map behind it
                if (game.launchBossTalk?.(coins === 1)) this.scenes = which;
            }
        }
        const now = sceneOf(game);
        if (which !== this.scenes || now?.kind !== kind) return;
        const scene = now.scene;
        if (scene.finished || !Array.isArray(scene.dialogue)) return;

        const last = scene.dialogue.length - 1;
        const to = Math.min(line, last);
        if (this._skipping?.scene === scene && scene.dialogueIndex < this._skipping.to) return;
        if (kind === 'boss' && coins === 1 && to === last && to > scene.dialogueIndex + 1 &&
            typeof scene.skipPostFightToLastDialogue === 'function') {
            this._skipping = { scene, to: last };
            scene.skipPostFightToLastDialogue();
            return;
        }
        if (kind === 'penguini' && to > scene.dialogueIndex + 1 && typeof scene.skipToCoinCheck === 'function' &&
            to >= scene.getCoinCheckIndex() && scene.dialogueIndex < scene.getCoinCheckIndex()) {
            this._skipping = { scene, to: scene.getCoinCheckIndex() };
            scene.skipToCoinCheck();
            return;
        }
        if ((kind === 'penguini' || kind === 'boss') && to > scene.dialogueIndex + 1) {
            scene.jumpToDialogue(to);
        }
        while (scene.dialogueIndex < to && !scene.finished) {
            typeOut(scene);
            scene.enterOrLeftClick();
        }
        const entry = scene.dialogue[scene.dialogueIndex];
        if (scene.dialogueIndex === line && entry && text > scene.textIndex) {
            scene.textIndex = Math.min(text, entry.dialogue.length);
            scene.pause = false;
            scene.continueDialogue = false;
        }
        if (finished === 1 && !scene.finished) {
            if (kind === 'boss') {
                endBossTalk(game, scene, coins === 1);
            } else if (scene.dialogueIndex === last) {
                typeOut(scene);
                scene.enterOrLeftClick();
            } else if (kind !== 'penguini') {
                scene.skip();
            }
        }
    }

    asks() {
        const asks = { n: this.run };
        if (this.pauseAsked > this.pauseDealt) asks.pa = [this.pauseAsked, this.pauseWanted ? 1 : 0];
        if (this.game.gameOver && !this.hostOver) asks.d = 1;
        if (wantsToTalk(this.game)) asks.tk = 1;
        if (inPauseMenus(this.game)) asks.ms = 1;
        return asks;
    }

    get asking() {
        return (this.game.gameOver && !this.hostOver) || this.pauseAsked > this.pauseDealt || wantsToTalk(this.game);
    }

    get mustReport() {
        return this.asking || !!this.game.menu?.pause?.isPaused;
    }
}

const SCENE_KINDS = ['start', 'end', 'penguini', 'boss'];

function sceneOf(game) {
    const scene = game.cutsceneActive ? game.currentCutscene : null;
    if (!scene) return null;
    if (game.isEndCutscene) return { kind: 'end', scene };
    if (game.talkToPenguin) return { kind: 'penguini', scene };
    if (game.boss?.talkToBoss && game.isPlayerInGame) return { kind: 'boss', scene };
    if (!game.isPlayerInGame && !game.boss?.talkToBoss) return { kind: 'start', scene };
    return null;
}

function endSceneOf(game) {
    const now = sceneOf(game);
    return now?.kind === 'end' ? now.scene : null;
}

function canTalk(game) {
    return !!game.talkToPenguin && !!game.talkToPenguinOneTimeOnly && !game.cutsceneActive;
}

function wantsToTalk(game) {
    return !!game.enterToTalkToPenguin && canTalk(game);
}

function talkWithCoins(game, coins) {
    const own = game.coins;
    game.coins = coins;
    try {
        game.talkToPenguini?.();
    } finally {
        game.coins = own;
    }
}

function leaveGameOver(game) {
    if (!game.gameOver) return;
    if (game.menu?.gameOver?.menuActive) game.menu.gameOver.closeMenu();
    game.gameOver = false;
}

// The host's boss talk ended: so does this one. Goes by which talk it is, as this game's
// game.boss may not show the host's turn yet.
function endBossTalk(game, scene, after) {
    const boss = game.boss;
    const last = scene.dialogue.length - 1;
    if (!after && scene.dialogueIndex !== last) {
        scene.skipPreFightAndStartBattle(boss);
        return;
    }
    if (scene.dialogueIndex !== last) scene.jumpToDialogue(last);
    boss.preFight = !after;
    boss.postFight = after;
    typeOut(scene);
    scene.enterOrLeftClick();
}

function typeOut(scene) {
    const entry = scene.dialogue[scene.dialogueIndex];
    if (entry) scene.textIndex = entry.dialogue.length;
    scene.pause = false;
    scene.continueDialogue = false;
}

function inPauseMenus(game) {
    const pause = game.menu?.pause;
    return !!pause?.isPaused && !!game.currentMenu && game.currentMenu !== pause;
}

function markOtherBusy(game, name) {
    const pause = game.menu?.pause;
    if (!pause || (pause.otherBusy ?? null) === name) return;
    if (typeof pause.setOtherBusy === 'function') pause.setOtherBusy(name);
    else pause.otherBusy = name;
}

function markPausedBy(game, name) {
    const pause = game.menu.pause;
    if (typeof pause.setPausedBy === 'function') pause.setPausedBy(name);
    else pause.pausedBy = name;
}

function setPaused(game, paused) {
    const pause = game.menu?.pause;
    if (!pause || !!pause.isPaused === paused) return false;
    if (paused && (game.gameOver || (!game.isPlayerInGame && !game.cutsceneActive))) return false;
    if (!paused && game.currentMenu && game.currentMenu !== pause) return false;
    pause.togglePause();
    return true;
}
