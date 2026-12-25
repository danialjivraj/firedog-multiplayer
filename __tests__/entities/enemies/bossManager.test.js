import { BossManager } from '../../../game/entities/enemies/bosses/bossManager.js';
import { FULL_ENERGY } from '../../../game/config/constants.js';

jest.mock('../../../game/utils/formatTime.js', () => ({
    formatTimeMs: jest.fn(() => '07:30.95'),
}));

jest.mock('../../../game/entities/enemies/bosses/elyvorg/elyvorg.js', () => ({
    Elyvorg: jest.fn().mockImplementation((game) => ({ game, name: 'mockElyvorg' })),
}));

jest.mock('../../../game/entities/enemies/bosses/glacikal/glacikal.js', () => ({
    Glacikal: jest.fn().mockImplementation((game) => ({ game, name: 'mockGlacikal' })),
}));

jest.mock('../../../game/entities/enemies/bosses/ntharax/ntharax.js', () => ({
    NTharax: jest.fn().mockImplementation((game) => ({ game, name: 'mockNTharax' })),
}));

describe('BossManager', () => {
    let game;
    let manager;

    beforeEach(() => {
        game = {
            coins: 0,
            currentMap: null,
            background: {
                constructor: { name: 'Map7' },
                totalDistanceTraveled: 0,
            },
            enemies: [],
            powerUps: [],
            powerDowns: [],
        };
        manager = new BossManager(game);
    });

    describe('state getters & resetState', () => {
        it('has initial state with no active boss', () => {
            expect(manager.hasActiveBoss).toBe(false);
            expect(manager.isBossVisible).toBe(false);
            expect(manager.bossInFight).toBe(false);
            expect(manager.state.current).toBeNull();
            expect(manager.state.spawned).toBe(false);
        });

        it('exposes hasActiveBoss / isBossVisible / bossInFight based on state flags', () => {
            manager.state.current = { foo: 'boss' };
            manager.state.isVisible = true;
            manager.state.inFight = true;

            expect(manager.hasActiveBoss).toBe(true);
            expect(manager.isBossVisible).toBe(true);
            expect(manager.bossInFight).toBe(true);
        });

        it('resetState clears all flags and current boss to initial values', () => {
            manager.state.current = { dummy: true };
            manager.state.id = 'elyvorg';
            manager.state.map = 'Map7';
            manager.state.spawned = true;
            manager.state.isVisible = true;
            manager.state.talkToBoss = true;
            manager.state.preFight = true;
            manager.state.inFight = true;
            manager.state.postFight = true;
            manager.state.runAway = true;

            manager.state.screenEffect.active = true;
            manager.state.screenEffect.rgb = [1, 2, 3];
            manager.state.screenEffect.opacity = 0.9;
            manager.state.screenEffect.fadeInSpeed = 0.123;

            manager.state.dialogueBeforeOnce = false;
            manager.state.dialogueAfterOnce = true;
            manager.state.dialogueAfterLeaving = true;
            manager.state.startAfterDialogueWhenAnimEnds = true;

            manager.resetState();

            expect(manager.state).toEqual({
                current: null,
                id: null,
                map: null,
                spawned: false,
                isVisible: false,
                talkToBoss: false,
                preFight: false,
                inFight: false,
                postFight: false,
                runAway: false,

                screenEffect: {
                    active: false,
                    rgb: [0, 50, 0],
                    opacity: 0,
                    fadeInSpeed: 0.00298,
                    currentId: null,
                    stack: [],
                    fromRgb: null,
                    targetRgb: null,
                    colorLerpT: 1,
                    colorLerpSpeed: 0.04,
                },

                dialogueBeforeOnce: true,
                dialogueAfterOnce: false,
                dialogueAfterLeaving: false,
                startAfterDialogueWhenAnimEnds: false,
                progressComplete: false,
            });
        });
    });

    describe('getConfigForCurrentMap / getGateForCurrentMap / hasBossConfiguredForCurrentMap', () => {
        it('returns config when currentMap is Map7', () => {
            game.currentMap = 'Map7';
            const cfg = manager.getConfigForCurrentMap();

            expect(cfg).not.toBeNull();
            expect(cfg.id).toBe('elyvorg');
            expect(typeof cfg.type).toBe('function');
            expect(cfg.gate).toEqual({
                mode: 'coinsAndDistance',
                minCoins: 240,
                minDistance: 220,
            });
        });

        it('returns config when map is derived from background.constructor.name', () => {
            game.currentMap = null;
            game.background.constructor.name = 'BonusMap1';

            const cfg = manager.getConfigForCurrentMap();
            expect(cfg).not.toBeNull();
            expect(cfg.id).toBe('glacikal');
            expect(cfg.gate).toEqual({
                mode: 'coinsAndDistance',
                minCoins: 200,
                minDistance: 200,
            });
        });

        it('returns null when neither currentMap nor background constructor name is available', () => {
            game.currentMap = null;
            game.background = null;

            const cfg = manager.getConfigForCurrentMap();
            expect(cfg).toBeNull();
            expect(manager.getGateForCurrentMap()).toBeNull();
            expect(manager.hasBossConfiguredForCurrentMap()).toBe(false);
        });

        it('returns null when no matching map configuration', () => {
            game.currentMap = 'Map1';
            const cfg = manager.getConfigForCurrentMap();
            expect(cfg).toBeNull();
            expect(manager.getGateForCurrentMap()).toBeNull();
            expect(manager.hasBossConfiguredForCurrentMap()).toBe(false);
        });

        it('getGateForCurrentMap returns just the gate object when present', () => {
            game.currentMap = 'Map7';
            const gate = manager.getGateForCurrentMap();
            expect(gate).toEqual({
                mode: 'coinsAndDistance',
                minCoins: 240,
                minDistance: 220,
            });
        });

        it('hasBossConfiguredForCurrentMap reflects existence of config', () => {
            game.currentMap = 'Map7';
            expect(manager.hasBossConfiguredForCurrentMap()).toBe(true);

            game.currentMap = 'NonExistingMap';
            expect(manager.hasBossConfiguredForCurrentMap()).toBe(false);
        });
    });

    describe('bossGateReached', () => {
        it('returns true in coins mode when coins >= minCoins', () => {
            jest.spyOn(manager, 'getGateForCurrentMap').mockReturnValue({
                mode: 'coins',
                minCoins: 0,
            });

            game.coins = 0;
            expect(manager.bossGateReached()).toBe(true);

            game.coins = 5;
            expect(manager.bossGateReached()).toBe(true);
        });

        it('returns false in coins mode when coins < minCoins', () => {
            jest.spyOn(manager, 'getGateForCurrentMap').mockReturnValue({
                mode: 'coins',
                minCoins: 100,
            });
            game.coins = 50;
            expect(manager.bossGateReached()).toBe(false);
        });

        it('returns true in distance mode when distance >= minDistance', () => {
            jest.spyOn(manager, 'getGateForCurrentMap').mockReturnValue({
                mode: 'distance',
                minDistance: 0,
            });

            game.background.totalDistanceTraveled = 5;
            expect(manager.bossGateReached()).toBe(true);

            game.background.totalDistanceTraveled = 15;
            expect(manager.bossGateReached()).toBe(true);
        });

        it('requires both coins and distance to meet thresholds in coinsAndDistance mode', () => {
            jest.spyOn(manager, 'getGateForCurrentMap').mockReturnValue({
                mode: 'coinsAndDistance',
                minCoins: 10,
                minDistance: 50,
            });

            game.coins = 10;
            game.background.totalDistanceTraveled = 40;
            expect(manager.bossGateReached()).toBe(false);

            game.coins = 5;
            game.background.totalDistanceTraveled = 60;
            expect(manager.bossGateReached()).toBe(false);

            game.coins = 10;
            game.background.totalDistanceTraveled = 60;
            expect(manager.bossGateReached()).toBe(true);
        });

        it('falls back to coins check for unknown gate mode', () => {
            jest.spyOn(manager, 'getGateForCurrentMap').mockReturnValue({
                mode: 'unknown',
                minCoins: 7,
            });
            game.coins = 6;
            expect(manager.bossGateReached()).toBe(false);

            game.coins = 7;
            expect(manager.bossGateReached()).toBe(true);
        });

        it('returns false when there is no gate for the current map', () => {
            jest.spyOn(manager, 'getGateForCurrentMap').mockReturnValue(null);
            expect(manager.bossGateReached()).toBe(false);
        });
    });

    describe('bossIsEngaged', () => {
        it('returns false when no boss id is set', () => {
            expect(manager.bossIsEngaged()).toBe(false);
        });

        it('returns false when config is missing or map mismatch', () => {
            manager.state.id = 'elyvorg';
            manager.state.map = 'Map7';
            game.currentMap = 'Map1';
            expect(manager.bossIsEngaged()).toBe(false);
        });

        it('returns true when any engagement flag is true and map/config match', () => {
            game.currentMap = 'Map7';
            manager.state.id = 'elyvorg';
            manager.state.map = 'Map7';

            const flags = ['talkToBoss', 'preFight', 'inFight', 'postFight', 'runAway'];
            for (const flag of flags) {
                manager.state.talkToBoss = false;
                manager.state.preFight = false;
                manager.state.inFight = false;
                manager.state.postFight = false;
                manager.state.runAway = false;

                manager.state[flag] = true;
                expect(manager.bossIsEngaged()).toBe(true);
            }
        });
    });

    describe('spawnBossIfNeeded', () => {
        it('does nothing when no config exists for current map', () => {
            game.currentMap = 'Map1';
            const result = manager.spawnBossIfNeeded();
            expect(result).toBe(false);
            expect(manager.state.current).toBeNull();
            expect(game.enemies).toHaveLength(0);
        });

        it('does nothing when boss already spawned', () => {
            game.currentMap = 'Map7';
            manager.state.spawned = true;
            const result = manager.spawnBossIfNeeded();
            expect(result).toBe(false);
        });

        it('does nothing when there is already an active boss', () => {
            game.currentMap = 'Map7';
            manager.state.current = { foo: 'boss' };
            const result = manager.spawnBossIfNeeded();
            expect(result).toBe(false);
        });

        it('does nothing when boss gate has not been reached', () => {
            game.currentMap = 'Map7';
            jest.spyOn(manager, 'bossGateReached').mockReturnValue(false);

            const result = manager.spawnBossIfNeeded();
            expect(result).toBe(false);
            expect(manager.state.current).toBeNull();
        });

        it('does nothing when there are still normal enemies on screen', () => {
            game.currentMap = 'Map7';
            jest.spyOn(manager, 'bossGateReached').mockReturnValue(true);
            game.enemies.push({ id: 'regularEnemy' });

            const result = manager.spawnBossIfNeeded();
            expect(result).toBe(false);
        });

        it('does nothing when a power-up is still on screen', () => {
            game.currentMap = 'Map7';
            jest.spyOn(manager, 'bossGateReached').mockReturnValue(true);
            game.enemies = [];
            game.powerUps.push({ id: 'somePowerUp' });

            const result = manager.spawnBossIfNeeded();
            expect(result).toBe(false);
        });

        it('does nothing when a power-down is still on screen', () => {
            game.currentMap = 'Map7';
            jest.spyOn(manager, 'bossGateReached').mockReturnValue(true);
            game.enemies = [];
            game.powerDowns.push({ id: 'somePowerDown' });

            const result = manager.spawnBossIfNeeded();
            expect(result).toBe(false);
        });

        it('spawns Elyvorg for Map7 when gate is reached and no enemies are present', () => {
            const { Elyvorg } = require('../../../game/entities/enemies/bosses/elyvorg/elyvorg.js');

            game.currentMap = 'Map7';
            game.enemies = [];

            jest.spyOn(manager, 'bossGateReached').mockReturnValue(true);

            const result = manager.spawnBossIfNeeded();

            expect(result).toBe(true);
            expect(Elyvorg).toHaveBeenCalledWith(game);
            expect(manager.state.current).toBe(game.enemies[0]);
            expect(manager.state.id).toBe('elyvorg');
            expect(manager.state.map).toBe('Map7');
            expect(manager.state.spawned).toBe(true);
            expect(manager.state.talkToBoss).toBe(true);
            expect(manager.hasActiveBoss).toBe(true);
        });

        it('spawns Glacikal for BonusMap1 when gate is reached and no enemies are present', () => {
            const { Glacikal } = require('../../../game/entities/enemies/bosses/glacikal/glacikal.js');

            game.currentMap = 'BonusMap1';
            game.enemies = [];

            jest.spyOn(manager, 'bossGateReached').mockReturnValue(true);

            const result = manager.spawnBossIfNeeded();

            expect(result).toBe(true);
            expect(Glacikal).toHaveBeenCalledWith(game);
            expect(manager.state.id).toBe('glacikal');
            expect(manager.state.map).toBe('BonusMap1');
            expect(game.enemies[0]).toBe(manager.state.current);
        });

        it('spawns NTharax for BonusMap3 when gate is reached and no enemies are present', () => {
            const { NTharax } = require('../../../game/entities/enemies/bosses/ntharax/ntharax.js');

            game.currentMap = 'BonusMap3';
            game.enemies = [];

            jest.spyOn(manager, 'bossGateReached').mockReturnValue(true);

            const result = manager.spawnBossIfNeeded();

            expect(result).toBe(true);
            expect(NTharax).toHaveBeenCalledWith(game);
            expect(manager.state.id).toBe('ntharax');
            expect(manager.state.map).toBe('BonusMap3');
            expect(game.enemies[0]).toBe(manager.state.current);
        });
    });

    describe('two Firedogs in the run', () => {
        beforeEach(() => {
            game.currentMap = 'Map7';
            game.players = [{}, {}];
        });

        it("a boss's gate asks for the map's coins for each Firedog (its distance stays the map's); alone, the map's own", () => {
            const gate = manager.getGateForCurrentMap();
            expect([gate.minCoins, gate.minDistance, gate.mode]).toEqual([480, 220, 'coinsAndDistance']);
            expect(manager.getGateForCurrentMap()).toBe(gate);
            expect(manager.getGateForMapName('Map7')).toBe(gate);
            expect(Object.isFrozen(gate)).toBe(true);

            game.background.totalDistanceTraveled = 220;
            game.coins = 479;
            expect(manager.bossGateReached()).toBe(false);
            game.coins = 480;
            expect(manager.bossGateReached()).toBe(true);

            game.players = [{}];
            const own = manager.getGateForCurrentMap();
            expect(own.minCoins).toBe(240);
            expect(own).toBe(manager.getGateForMapName('Map7'));
            game.coins = 240;
            expect(manager.bossGateReached()).toBe(true);
        });

        it('alone, the gate is the map config itself (singleplayer as it was)', () => {
            game.players = [{}];
            const gate = manager.getGateForCurrentMap();
            expect(gate).toBe(manager.getConfigForCurrentMap().gate);
            expect(gate.minCoins).toBe(240);
        });

        it('a boss spawned has health for both', () => {
            jest.spyOn(manager, 'bossGateReached').mockReturnValue(true);
            game.enemies = [];
            expect(manager.spawnBossIfNeeded()).toBe(true);
            expect(manager.state.current.healthScale).toBe(2);
        });

        it("keepHealthInStep: the Firedogs one fewer mid-fight (the dev tool's Player 2 gone), the boss goes on for one, with the share it had", () => {
            const boss = { maxLives: 250, lives: 101, healthScale: 2 };
            manager.state.current = boss;
            manager.keepHealthInStep();
            expect([boss.maxLives, boss.lives]).toEqual([250, 101]);

            game.players = [{}];
            manager.keepHealthInStep();
            expect([boss.maxLives, boss.lives, boss.healthScale]).toEqual([125, 51, 1]);
            manager.keepHealthInStep();
            expect([boss.maxLives, boss.lives]).toEqual([125, 51]);
        });

        it("keepHealthInStep leaves alone a boss that is not this game's own (online, the guest's copy of the host's), and a boss gone", () => {
            const copy = { maxLives: 250, lives: 101, healthScale: 2 };
            manager.state.current = copy;
            game.players = [{}];
            game.coop = { ownsWorld: false };
            manager.keepHealthInStep();
            expect([copy.maxLives, copy.lives]).toEqual([250, 101]);

            game.coop = { ownsWorld: true };
            copy.markedForDeletion = true;
            manager.keepHealthInStep();
            expect([copy.maxLives, copy.lives]).toEqual([250, 101]);

            manager.state.current = null;
            expect(() => manager.keepHealthInStep()).not.toThrow();
        });
    });

    describe('canSpawnNormalEnemies', () => {
        it('returns true when no boss is configured for the current map', () => {
            game.currentMap = 'Map1';
            expect(manager.canSpawnNormalEnemies()).toBe(true);
        });

        it('returns false when boss is engaged', () => {
            game.currentMap = 'Map7';
            manager.state.id = 'elyvorg';
            manager.state.map = 'Map7';
            manager.state.inFight = true;

            expect(manager.canSpawnNormalEnemies()).toBe(false);
        });

        it('returns false when boss gate is already reached', () => {
            game.currentMap = 'Map7';
            jest.spyOn(manager, 'bossGateReached').mockReturnValue(true);
            manager.state.id = null;
            manager.state.map = null;

            expect(manager.canSpawnNormalEnemies()).toBe(false);
        });

        it('returns true when boss exists for map but is not engaged and gate not reached', () => {
            game.currentMap = 'Map7';
            jest.spyOn(manager, 'bossGateReached').mockReturnValue(false);
            jest.spyOn(manager, 'bossIsEngaged').mockReturnValue(false);

            expect(manager.canSpawnNormalEnemies()).toBe(true);
        });
    });

    describe('screenEffect stack (requestScreenEffect / releaseScreenEffect)', () => {
        it('initial requestScreenEffect creates first layer and initializes effect state', () => {
            const effect = manager.state.screenEffect;
            expect(effect.stack).toEqual([]);
            expect(effect.active).toBe(false);

            manager.requestScreenEffect('intro', {
                rgb: [10, 20, 30],
                fadeInSpeed: 0.01,
                colorLerpSpeed: 0.1,
            });

            expect(effect.stack).toHaveLength(1);
            expect(effect.stack[0]).toEqual({
                id: 'intro',
                rgb: [10, 20, 30],
                fadeInSpeed: 0.01,
                colorLerpSpeed: 0.1,
            });

            expect(effect.active).toBe(true);
            expect(effect.currentId).toBe('intro');
            expect(effect.rgb).toEqual([10, 20, 30]);
            expect(effect.fromRgb).toEqual([10, 20, 30]);
            expect(effect.targetRgb).toEqual([10, 20, 30]);
            expect(effect.colorLerpT).toBe(1);
            expect(effect.opacity).toBe(0);
        });

        it('pushing a second layer updates currentId and starts color lerp from previous rgb', () => {
            const effect = manager.state.screenEffect;

            manager.requestScreenEffect('base', { rgb: [0, 50, 0] });
            manager.requestScreenEffect('overlay', {
                rgb: [100, 0, 0],
                fadeInSpeed: 0.02,
                colorLerpSpeed: 0.2,
            });

            expect(effect.stack.map(l => l.id)).toEqual(['base', 'overlay']);
            expect(effect.currentId).toBe('overlay');
            expect(effect.fadeInSpeed).toBe(0.02);
            expect(effect.colorLerpSpeed).toBe(0.2);

            expect(effect.fromRgb).toEqual([0, 50, 0]);
            expect(effect.targetRgb).toEqual([100, 0, 0]);
            expect(effect.colorLerpT).toBe(0);
        });

        it('updating an existing top layer snaps color to new rgb without starting a lerp', () => {
            const effect = manager.state.screenEffect;

            manager.requestScreenEffect('layer', { rgb: [10, 20, 30] });
            manager.requestScreenEffect('layer', { rgb: [40, 50, 60] });

            expect(effect.stack).toHaveLength(1);
            expect(effect.stack[0].id).toBe('layer');
            expect(effect.stack[0].rgb).toEqual([40, 50, 60]);

            expect(effect.currentId).toBe('layer');
            expect(effect.rgb).toEqual([40, 50, 60]);
            expect(effect.fromRgb).toEqual([40, 50, 60]);
            expect(effect.targetRgb).toEqual([40, 50, 60]);
            expect(effect.colorLerpT).toBe(1);
        });

        it('releaseScreenEffect on the top layer drops it and transitions back to previous layer', () => {
            const effect = manager.state.screenEffect;

            manager.requestScreenEffect('base', { rgb: [0, 50, 0] });
            manager.requestScreenEffect('overlay', { rgb: [100, 0, 0] });

            expect(effect.stack.map(l => l.id)).toEqual(['base', 'overlay']);
            expect(effect.currentId).toBe('overlay');

            manager.releaseScreenEffect('overlay');

            expect(effect.stack.map(l => l.id)).toEqual(['base']);
            expect(effect.currentId).toBe('base');
            expect(effect.active).toBe(true);
            expect(effect.targetRgb).toEqual([0, 50, 0]);
            expect(effect.colorLerpT).toBe(0);
        });

        it('releaseScreenEffect on a non-top layer leaves current layer and transition state unchanged', () => {
            const effect = manager.state.screenEffect;

            manager.requestScreenEffect('base', { rgb: [0, 50, 0] });
            manager.requestScreenEffect('overlay', { rgb: [100, 0, 0] });

            const before = {
                currentId: effect.currentId,
                fromRgb: effect.fromRgb,
                targetRgb: effect.targetRgb,
                colorLerpT: effect.colorLerpT,
            };

            manager.releaseScreenEffect('base');

            expect(effect.stack.map(l => l.id)).toEqual(['overlay']);
            expect(effect.currentId).toBe(before.currentId);
            expect(effect.fromRgb).toEqual(before.fromRgb);
            expect(effect.targetRgb).toEqual(before.targetRgb);
            expect(effect.colorLerpT).toBe(before.colorLerpT);
            expect(effect.active).toBe(true);
        });

        it('releaseScreenEffect clears effect when last layer is removed', () => {
            const effect = manager.state.screenEffect;

            manager.requestScreenEffect('solo', { rgb: [1, 2, 3] });
            expect(effect.stack).toHaveLength(1);

            manager.releaseScreenEffect('solo');

            expect(effect.stack).toHaveLength(0);
            expect(effect.currentId).toBeNull();
            expect(effect.active).toBe(false);
        });
    });

    describe('resetBossTimer', () => {
        it('clears bossTime and boss-fight tracking flags', () => {
            manager.bossTime = 123.45;
            manager._bossFightWasActive = true;
            manager._bossDefeatRecorded = true;

            manager.resetBossTimer();

            expect(manager.bossTime).toBe(0);
            expect(manager._bossFightWasActive).toBe(false);
            expect(manager._bossDefeatRecorded).toBe(false);
        });
    });

    describe('updateBossTimers', () => {
        it('increments bossTime while boss fight is active and game is not over', () => {
            jest.spyOn(manager, 'bossInFight', 'get').mockReturnValue(true);
            manager._bossFightWasActive = true;
            game.gameOver = false;
            manager.bossTime = 0;

            manager.updateBossTimers(10);
            expect(manager.bossTime).toBe(10);

            manager.updateBossTimers(5);
            expect(manager.bossTime).toBe(15);
        });

        it('resets bossTime and defeat guard when a boss fight begins', () => {
            jest.spyOn(manager, 'bossInFight', 'get').mockReturnValue(true);
            manager.bossTime = 999;
            manager._bossDefeatRecorded = true;
            manager._bossFightWasActive = false;
            game.gameOver = false;

            manager.updateBossTimers(1);

            expect(manager._bossFightWasActive).toBe(true);
            expect(manager._bossDefeatRecorded).toBe(false);
            expect(manager.bossTime).toBe(1);
        });

        it('clears _bossFightWasActive when a boss fight ends', () => {
            jest.spyOn(manager, 'bossInFight', 'get').mockReturnValue(false);
            manager._bossFightWasActive = true;

            manager.updateBossTimers(1);

            expect(manager._bossFightWasActive).toBe(false);
        });

        it('does not increment bossTime when game is over', () => {
            jest.spyOn(manager, 'bossInFight', 'get').mockReturnValue(true);
            manager._bossFightWasActive = true;
            game.gameOver = true;
            manager.bossTime = 50;

            manager.updateBossTimers(10);

            expect(manager.bossTime).toBe(50);
        });
    });

    describe('onBossDefeated', () => {
        beforeEach(() => {
            game.hasMetWinningCoins = jest.fn(() => true);
            game.saveGameState = jest.fn();
            game.showAnimatedToast = jest.fn();
            game.currentMap = 'Map1';
            game.records = {
                Map1: { clearMs: null, bossMs: null },
            };
            manager.bossTime = 1234.9;
            manager._bossDefeatRecorded = false;
        });

        it('records a new best bossMs when eligible and persists via saveGameState()', () => {
            manager.onBossDefeated('any');

            expect(manager._bossDefeatRecorded).toBe(true);
            expect(game.records.Map1.bossMs).toBe(1234);
            expect(game.saveGameState).toHaveBeenCalledTimes(1);
        });

        it('does not overwrite an existing bossMs with a slower time', () => {
            game.records.Map1.bossMs = 500;
            manager.bossTime = 999;

            manager.onBossDefeated('any');

            expect(game.records.Map1.bossMs).toBe(500);
            expect(game.saveGameState).not.toHaveBeenCalled();
        });

        it('guards against duplicate calls via _bossDefeatRecorded', () => {
            manager._bossDefeatRecorded = true;

            manager.onBossDefeated('any');

            expect(game.records.Map1.bossMs).toBeNull();
            expect(game.saveGameState).not.toHaveBeenCalled();
        });

        it('does nothing when winning coins requirement is not met', () => {
            game.hasMetWinningCoins.mockReturnValue(false);

            manager.onBossDefeated('any');

            expect(manager._bossDefeatRecorded).toBe(true);
            expect(game.records.Map1.bossMs).toBeNull();
            expect(game.saveGameState).not.toHaveBeenCalled();
        });

        it('does nothing when currentMap/records entry is missing', () => {
            game.currentMap = null;

            expect(() => manager.onBossDefeated('any')).not.toThrow();
            expect(game.saveGameState).not.toHaveBeenCalled();
        });

        it('clamps negative bossTime to 0', () => {
            manager.bossTime = -50;

            manager.onBossDefeated('any');

            expect(game.records.Map1.bossMs).toBe(0);
            expect(game.saveGameState).toHaveBeenCalledTimes(1);
        });

        it('triggers a toast with the expected text and 1000ms delay for a new record', () => {
            manager.onBossDefeated('any');

            expect(game.showAnimatedToast).toHaveBeenCalledWith(
                [
                    [{ text: 'NEW RECORD!', fill: 'yellow' }],
                    [{ text: 'FINAL BOSS BEATEN IN ', fill: 'yellow' }, { text: '07:30.95', fill: 'orange' }],
                ],
                1000
            );
        });

        it("keeps the time it took, record or not, for the guest's game to be told", () => {
            game.records.Map1.bossMs = 500;
            manager.onBossDefeated('any');
            expect(manager.defeatMs).toBe(1234);

            manager.resetBossTimer();
            expect(manager.defeatMs).toBeNull();
        });

        describe('played online with the other player', () => {
            beforeEach(() => {
                game.coop = { together: true, sharedRun: true, followsHost: false };
                game.coopRecords = { Map1: { clearMs: null, bossMs: null } };
            });

            it('goes in the co-op records, not the solo ones, with a co-op toast', () => {
                game.records.Map1.bossMs = 9999;
                manager.onBossDefeated('any');

                expect(game.coopRecords.Map1.bossMs).toBe(1234);
                expect(game.records.Map1.bossMs).toBe(9999);
                expect(game.saveGameState).toHaveBeenCalledTimes(1);
                expect(game.showAnimatedToast.mock.calls[0][0][0]).toEqual([{ text: 'NEW CO-OP RECORD!', fill: 'yellow' }]);
            });

            it('a slower time leaves the co-op record as it is', () => {
                game.coopRecords.Map1.bossMs = 1000;
                manager.onBossDefeated('any');
                expect(game.coopRecords.Map1.bossMs).toBe(1000);
                expect(game.saveGameState).not.toHaveBeenCalled();
            });

            it("the guest's game takes no time of its own, only the host's (coins seen there)", () => {
                game.coop.followsHost = true;
                game.hasMetWinningCoins.mockReturnValue(false);

                manager.onBossDefeated('any');
                expect(manager._bossDefeatRecorded).toBe(false);
                expect(game.coopRecords.Map1.bossMs).toBeNull();

                manager.onBossDefeated('any', 4321.6);
                expect(game.coopRecords.Map1.bossMs).toBe(4321);
                expect(manager.defeatMs).toBe(4321);
                expect(manager._bossDefeatRecorded).toBe(true);

                manager.onBossDefeated('any', 100);
                expect(game.coopRecords.Map1.bossMs).toBe(4321);
            });
        });
    });

    describe('resetState', () => {
        it('also resets boss timer fields', () => {
            manager.bossTime = 500;
            manager._bossFightWasActive = true;
            manager._bossDefeatRecorded = true;

            manager.resetState();

            expect(manager.bossTime).toBe(0);
            expect(manager._bossFightWasActive).toBe(false);
            expect(manager._bossDefeatRecorded).toBe(false);
        });
    });

    describe('preparePlayerForBossFight', () => {
        const firedog = (lives) => ({ lives, energy: 3, clearAllStatusEffects: jest.fn() });

        beforeEach(() => {
            game.menu = { difficulty: { getConfiguredLives: () => 5 } };
            game.UI = { dismissTip: jest.fn() };
        });

        it('clears statuses, fills energy and tops up lives for game.player', () => {
            game.player = firedog(2);

            manager.preparePlayerForBossFight();

            expect(game.player.clearAllStatusEffects).toHaveBeenCalledTimes(1);
            expect(game.player.energy).toBe(FULL_ENERGY);
            expect(game.player.lives).toBe(5);
            expect(game.UI.dismissTip).toHaveBeenCalledTimes(1);
        });

        it('never takes lives away', () => {
            game.player = firedog(8);

            manager.preparePlayerForBossFight();

            expect(game.player.lives).toBe(8);
        });

        it('in co-op prepares every Firedog', () => {
            const p1 = firedog(2);
            const p2 = firedog(9);
            game.player = p1;
            game.players = [p1, p2];

            manager.preparePlayerForBossFight();

            for (const p of [p1, p2]) {
                expect(p.clearAllStatusEffects).toHaveBeenCalledTimes(1);
                expect(p.energy).toBe(FULL_ENERGY);
            }
            expect(p1.lives).toBe(5);
            expect(p2.lives).toBe(9);
            expect(game.UI.dismissTip).toHaveBeenCalledTimes(1);
        });
    });
});
