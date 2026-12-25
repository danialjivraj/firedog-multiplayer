# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Firedog is a 2D platformer game built with vanilla JavaScript and HTML5 Canvas, packaged as a desktop app via Electron. The player controls Firedog across 7 main maps + 3 bonus maps, fighting 92 different enemies and 3 bosses to recover the stolen Cryptic Token.

See [ARCHITECTURE.md](ARCHITECTURE.md) for a visual overview of the codebase (mermaid diagrams).

## Commands

```bash
npm run start      # Launch the game in Electron
npm test           # Run all Jest tests (53 suites, 3,125+ tests, ~62% avg coverage)
npm run package    # Build distributable via electron-builder → dist/
```

**Install dependencies** (required before running tests):
```bash
npm install
```

**Run a single test file:**
```bash
npx jest __tests__/game-main.test.js
npx jest __tests__/entities/player.test.js
```

**Run tests matching a pattern:**
```bash
npx jest --testNamePattern="should damage player"
```

No linter is configured.

## Architecture

### Entry Points

1. **[electron-main.js](electron-main.js)** — Electron main process. Creates a 1920×1080 BrowserWindow (optionally fullscreen via saved config) and loads `game/index.html`.
2. **[preload.js](preload.js)** — Exposes a minimal `electronAPI` bridge to the renderer (window mode control).
3. **[game/index.html](game/index.html)** — Pre-declares all 987 images and 288 audio elements as DOM nodes with unique `id`s. Imports `game/main.js` as an ES module.
4. **[game/main.js](game/main.js)** — Owns the `requestAnimationFrame` loop and switches on `game.gameState` (CUTSCENE / MENU / GAMEPLAY) to decide what to update and draw each frame.
5. **[game/game-main.js](game/game-main.js)** — The `Game` class. Owns all subsystems (entities, menus, cutscenes, audio, UI, persistence) and per-state `update(deltaTime)` / `draw(ctx)` methods.

### Game Loop & State Machine

Top-level `gameState` values are defined in [game/config/constants.js](game/config/constants.js) and are only three:
- `CUTSCENE` — `currentCutscene.draw(ctx)`, with pause overlay if paused
- `MENU` — `currentMenu.draw(ctx)` + `update(deltaTime)`
- `GAMEPLAY` — `game.update(deltaTime)` + `game.draw(ctx)` + UI + any active menu overlay (pause, game-over)

Game-over, pause, and screen effects (shake, distortion) are overlays drawn *within* GAMEPLAY — they are not separate top-level states.

Physics bugs related to frame-rate dependency should use `deltaTime`-based movement.

### Key Modules

| Path | Role |
|---|---|
| [game/entities/player.js](game/entities/player.js) | Player character: movement, jumping, rolling, diving, fireball, invisible defense, dash, animations |
| [game/entities/playerStates.js](game/entities/playerStates.js) | Player state machine — 11 states: Standing, Running, Jumping, Falling, Rolling, Diving, Stunned, Hit, Sitting, Dying, Dashing |
| [game/entities/playerCollision.js](game/entities/playerCollision.js) | Player ↔ enemy / projectile / power-up collision resolution |
| [game/entities/enemies/enemies.js](game/entities/enemies/enemies.js) | All 92 regular enemies across the class hierarchy |
| [game/entities/enemies/core/enemyBase.js](game/entities/enemies/core/enemyBase.js) | Base `Enemy` class shared by all enemies |
| [game/entities/enemies/core/enemyTypes.js](game/entities/enemies/core/enemyTypes.js) | Enemy subtype classes: `FlyingEnemy`, `GroundEnemy` (+ `Moving`/`Immobile`/`Burrowing`/`Underground` subtypes), `ClimbingEnemy`, `VerticalEnemy`, `FallingEnemy`, `UnderwaterEnemy`, `BeeInstances` |
| [game/entities/enemies/core/enemyUtils.js](game/entities/enemies/core/enemyUtils.js) | Enemy utility functions |
| [game/entities/enemies/core/projectiles.js](game/entities/enemies/core/projectiles.js) | Projectile classes used by enemies |
| [game/entities/enemies/maps/](game/entities/enemies/maps/) | Per-map enemy class definitions (map1Enemies.js … bonusMap3Enemies.js) |
| [game/entities/enemies/bosses/bossManager.js](game/entities/enemies/bosses/bossManager.js) | Orchestrates boss encounter lifecycle |
| [game/entities/enemies/bosses/elyvorg/elyvorg.js](game/entities/enemies/bosses/elyvorg/elyvorg.js) | Boss: Elyvorg (Map 7) — extends `EnemyBoss` |
| [game/entities/enemies/bosses/glacikal/glacikal.js](game/entities/enemies/bosses/glacikal/glacikal.js) | Boss: Glacikal (Bonus Map 1) — extends `EnemyBoss` |
| [game/entities/enemies/bosses/ntharax/ntharax.js](game/entities/enemies/bosses/ntharax/ntharax.js) | Boss: N'Tharax (Bonus Map 3) — extends `EnemyBoss` |
| [game/entities/powerUpAndDown.js](game/entities/powerUpAndDown.js) | Power-ups (potions, coins, oxygen) and debuffs (traps, poison, black hole) |
| [game/entities/penguini.js](game/entities/penguini.js) | NPC Penguini, appears across story cutscenes and per-map ingame cutscenes |
| [game/entities/cabin.js](game/entities/cabin.js) | In-game cabin entity (cutscene trigger / interactable) |
| [game/audioHandler.js](game/audioHandler.js) | `AudioHandler` base + 9 subclasses (menu, Firedog SFX, enemy SFX, collision SFX, map soundtrack, power up/down SFX, cutscene music/dialogue/SFX) |
| [game/background/background.js](game/background/background.js) | Map rendering with parallax layers for all 10 maps |
| [game/background/effects/](game/background/effects/) | Per-map background effects: weather, stars, fireflies, fish, bubbles, meteors, dragon silhouette, zabby fly-by |
| [game/persistence/gamePersistence.js](game/persistence/gamePersistence.js) | `localStorage` save/load (`gameState` key) for map progress, difficulty, skins, cosmetics, audio settings, key bindings, records, credit coins |
| [game/interface/input.js](game/interface/input.js) | `InputHandler` — keyboard, mouse, scroll wheel |
| [game/interface/UI.js](game/interface/UI.js) | HUD: lives, coins, energy bar, ability icons, status effects, tips, underwater timer |
| [game/interface/tutorial.js](game/interface/tutorial.js) | In-game tutorial prompts |
| [game/config/constants.js](game/config/constants.js) | Game-wide constants: canvas size, speed, limits, `GameState` enum, `PlayerState` enum |
| [game/config/keyBindings.js](game/config/keyBindings.js) | Default + customizable control bindings |
| [game/config/difficultySettings.js](game/config/difficultySettings.js) | Difficulty modes and enemy behaviour configuration |
| [game/config/enemySpawnConfig.js](game/config/enemySpawnConfig.js) | Per-map enemy spawn tables (accepts `game` for runtime state like weather) |
| [game/config/itemSpawnConfig.js](game/config/itemSpawnConfig.js) | Power-up / power-down spawn configuration |
| [game/config/skinsAndCosmetics.js](game/config/skinsAndCosmetics.js) | Character skins and cosmetic items (head, neck, eyes, nose slots) |
| [game/config/cutsceneConfig.js](game/config/cutsceneConfig.js) | Cutscene wiring: which cutscene plays at which map / trigger |
| [game/config/enemyLoreData.js](game/config/enemyLoreData.js) | Enemy encyclopedia pages (92 entries) |
| [game/utils/formatTime.js](game/utils/formatTime.js) | `formatTimeMs()` — formats milliseconds to `MM:SS.ms` string |
| [game/utils/timeOfDay.js](game/utils/timeOfDay.js) | `isLocalNight()` — checks local clock for night-mode visuals |
| [game/utils/spriteCache.js](game/utils/spriteCache.js) | Cached outlined / filtered sprite variants |
| [game/reset.js](game/reset.js) | `Reset` class for map restart or full progress wipe |

### Menu System

All menus in [game/menu/](game/menu/) extend `BaseMenu`. Long scrollable menus extend `ScrollableMenu` (which itself extends `BaseMenu`). Navigation is managed by `MenuNavigator`. Notable menus:
- [forestMap.js](game/menu/forestMap.js) — map selection
- [wardrobe/wardrobeMenu.js](game/menu/wardrobe/wardrobeMenu.js) — skin/cosmetic customization (largest menu file)
- [enemyLore.js](game/menu/enemyLore.js) — enemy encyclopedia, accessible via Tab in menus
- [howToPlay/howToPlayMenu.js](game/menu/howToPlay/howToPlayMenu.js) — animated tutorial pages
- [pauseMenu.js](game/menu/pauseMenu.js) — in-game pause
- [gameOverMenu.js](game/menu/gameOverMenu.js) — game-over screen
- [recordsMenu.js](game/menu/recordsMenu.js) and [controlsSettingsMenu.js](game/menu/controlsSettingsMenu.js) — the only menus that extend `ScrollableMenu`

### Cutscene System

[game/cutscene/cutscene.js](game/cutscene/cutscene.js) is the base cutscene engine (dialogue, character sprites, backgrounds, SFX, music). Cutscenes are built by calling `addDialogue()` repeatedly.

- [game/cutscene/storyCutscenes/](game/cutscene/storyCutscenes/) — start/end-of-map story cutscenes for Map1–7 and BonusMap1–3, plus `storyCutsceneBase.js` (`StoryCutscene` class)
- [game/cutscene/ingameCutscenes/penguiniCutscenes.js](game/cutscene/ingameCutscenes/penguiniCutscenes.js) — `PenguiniCutscene` base + per-map in-game NPC cutscenes
- [game/cutscene/ingameCutscenes/bossCutscene.js](game/cutscene/ingameCutscenes/bossCutscene.js) — `BossCutscene` base class
- [elyvorgCutscenes.js](game/cutscene/ingameCutscenes/elyvorgCutscenes.js), [glacikalCutscenes.js](game/cutscene/ingameCutscenes/glacikalCutscenes.js), [ntharaxCutscene.js](game/cutscene/ingameCutscenes/ntharaxCutscene.js) — boss pre/post-fight cutscenes (classes: `ElyvorgCutscene`, `GlacikalCutscene`, `NTharaxCutscene`)

### Animation Modules

[game/animations/](game/animations/) contains standalone visual effect classes: particles ([particles.js](game/animations/particles.js)), screen shake ([shake.js](game/animations/shake.js)), screen colour fade ([screenColourFade.js](game/animations/screenColourFade.js)), distortion ([distortion.js](game/animations/distortion.js)), damage indicators ([damageIndicator.js](game/animations/damageIndicator.js)), floating messages ([floatingMessages.js](game/animations/floatingMessages.js)), tunnel vision ([tunnelVision.js](game/animations/tunnelVision.js)), ink effects ([ink.js](game/animations/ink.js)), fading ([fading.js](game/animations/fading.js)), saving animation ([savingAnimation.js](game/animations/savingAnimation.js)), and collision animations in [collisionAnimation/](game/animations/collisionAnimation/).

## Testing

Tests live in [__tests__/](__tests__/) and mirror the `game/` directory structure. Jest uses `jsdom` for DOM simulation and `babel-jest` for ES6 module transpilation.

- Test files follow the pattern: `**/__tests__/**/*.test.js`
- 53 test suites, 3,125+ tests
- Overall coverage is ~62% (Statements 61.76%, Branches 56.43%, Functions 64.83%, Lines 62.74%) — coverage gaps are concentrated in `wardrobe/wardrobeModal.js`, `howToPlay/tutorialDrawUtils.js`, `utils/spriteCache.js`, and `menu/interfaceMenu.js`
- `game-main.test.js` is the largest test file and exercises the full `Game` class
- Audio elements and canvas are mocked/simulated via jsdom

## Asset Conventions

- All 987 images and 288 audio elements are pre-declared in [game/index.html](game/index.html) as DOM elements with unique `id`s — game code references them by `id` rather than loading them dynamically.
- Audio is routed exclusively through `AudioHandler` subclasses; never play audio directly.
- Sprite frames are drawn to canvas using frame-index math rather than loading separate image files per frame.
