# ARCHITECTURE

## High-Level Overview

```mermaid
flowchart TB
    subgraph Shell["Electron Shell"]
        EM[electron-main.js<br/>BrowserWindow]
        PL[preload.js<br/>electronAPI bridge]
    end

    subgraph Boot["Boot"]
        HTML[index.html<br/>preloads 987 images<br/>+ 288 audio elements]
        MAIN[main.js<br/>entry point + rAF loop]
        LOAD[loading.js<br/>asset loader]
    end

    subgraph Core["Core"]
        GAME[Game<br/>game-main.js]
    end

    EM --> HTML
    PL -.IPC.-> EM
    HTML --> MAIN
    MAIN --> LOAD
    MAIN --> GAME
```

`main.js` calls `startLoadingScreen()` and, once `loading.finish()` resolves on `window.load`, constructs `new Game(...)` itself — `loading.js` never instantiates Game.

---

## Game Class — Top-Level Composition

```mermaid
flowchart TB
    Game[Game<br/>game-main.js]

    subgraph Entities["Entities"]
        Player
        Enemies
        Bosses
        PowerUps[PowerUps /<br/>PowerDowns]
        Penguini
        Cabin
    end

    subgraph UI["Interface / UI"]
        Input[InputHandler]
        UIHud[UI HUD]
        Tutorial
        Toasts[Animated /<br/>CoinConvert Toasts]
    end

    subgraph Menus["Menu System"]
        MN[MenuNavigator]
        Main[MainMenu]
        Forest[ForestMapMenu]
        Wardrobe
        Records[RecordsMenu]
        Lore[EnemyLore]
        HTP[HowToPlayMenu]
        Settings[SettingsMenu]
        Audio[AudioSettingsMenu]
        Controls[ControlsSettingsMenu]
        Interface[InterfaceMenu]
        Difficulty[DifficultyMenu]
        Pause[PauseMenu]
        GameOver[GameOverMenu]
        Delete[DeleteProgress<br/>+ DeleteProgress2]
    end

    subgraph Cutscenes["Cutscenes"]
        Story[Story Cutscenes<br/>Map1–7 + Bonus1–3]
        Ingame[Ingame Cutscenes<br/>Penguini + Boss]
    end

    subgraph Systems["Subsystems"]
        AH[9 AudioHandlers]
        Persist[gamePersistence<br/>localStorage]
        BG[Background<br/>+ Parallax]
        Anims[Animations]
        Reset
    end

    Game --> Entities
    Game --> UI
    Game --> Menus
    Game --> Cutscenes
    Game --> Systems
```

---

## Game Loop

The rAF loop in [main.js](game/main.js) switches on `game.gameState` — three states only, defined in [constants.js](game/config/constants.js):

```mermaid
flowchart LR
    A[requestAnimationFrame] --> B{gameState?}
    B -->|MENU| C[currentMenu.draw<br/>+ update]
    B -->|CUTSCENE| D[currentCutscene.draw<br/>+ pause overlay if paused]
    B -->|GAMEPLAY| E[game.update deltaTime]

    E --> E1[player.update]
    E --> E2[enemies.update]
    E --> E3[powerUps + animations]
    E --> E4[collisions<br/>playerCollision.js]
    E4 --> F[game.draw ctx<br/>+ UI + overlays]
    F --> A
    C --> A
    D --> A
```

Game-over, pause, and distortion effects are drawn as overlays **within** GAMEPLAY — they are not separate top-level states.

---

## Player — State Machine

11 states in [playerStates.js](game/entities/playerStates.js), enumerated in [PlayerState](game/config/constants.js) (0–10). Initial state is `Sitting` ([game-main.js:97](game/game-main.js#L97), [reset.js:50](game/reset.js#L50)).

The states group into three roles:

| Role | States | Notes |
|---|---|---|
| **Locomotion** | `Sitting`, `Running`, `Jumping`, `Falling`, `Diving`, `Standing` | `Standing` only appears when the world is stopped (cabin fully visible or boss visible); otherwise recovery lands in `Running`. |
| **Modifier** | `Rolling`, `Dashing` | Enterable from most locomotion states and return to them. |
| **Reactive** | `Hit`, `Stunned`, `Dying` | Entered from collisions ([playerCollision.js](game/entities/playerCollision.js)) or `gameOver()`. `Hit`/`Stunned` recover to `Sitting` if `previousState === states[0]`, else to `Running` (grounded) / `Falling` (airborne). |

```mermaid
stateDiagram-v2
    [*] --> Sitting
    Locomotion: Locomotion (6 states)
    Modifier: Modifier (Rolling, Dashing)
    Reactive: Reactive (Hit, Stunned)

    Sitting --> Locomotion: move / jump
    Locomotion --> Modifier: roll / dash
    Modifier --> Locomotion: release / land

    Locomotion --> Reactive: collision
    Modifier --> Reactive: collision
    Reactive --> Locomotion: recover

    Locomotion --> Dying: lives = 0
    Modifier --> Dying: lives = 0
    Reactive --> Dying: lives = 0
    Dying --> [*]
```

Full per-state transitions (jump apex, dive cooldown, space-map double-jump, dash exit branches, etc.) live in each state's `handleInput()` in [playerStates.js](game/entities/playerStates.js). Files: [player.js](game/entities/player.js), [playerStates.js](game/entities/playerStates.js), [playerCollision.js](game/entities/playerCollision.js).

---

## Enemy Class Hierarchy

Base class: `Enemy` in [enemyBase.js](game/entities/enemies/core/enemyBase.js). Mixin subtypes in [enemyTypes.js](game/entities/enemies/core/enemyTypes.js). Bosses extend a shared `EnemyBoss` base.

The regular-enemy hierarchy and the boss hierarchy are shown separately because `EnemyBoss` has very different children from its siblings — keeping them in one diagram forces the layout solver to stretch arrows awkwardly.

**Regular enemies** (extend `Enemy` directly):

```mermaid
classDiagram
    direction TB
    class Enemy {
        +x, y, width, height
        +update()
        +draw()
    }

    Enemy <|-- FlyingEnemy
    Enemy <|-- GroundEnemy
    Enemy <|-- ClimbingEnemy
    Enemy <|-- VerticalEnemy
    Enemy <|-- FallingEnemy
    Enemy <|-- UnderwaterEnemy

    FlyingEnemy <|-- BeeInstances
    GroundEnemy <|-- MovingGroundEnemy
    GroundEnemy <|-- ImmobileGroundEnemy
    ImmobileGroundEnemy <|-- BurrowingGroundEnemy
    BurrowingGroundEnemy <|-- UndergroundEnemy
```

**Bosses** (extend `EnemyBoss`, which itself extends `Enemy`):

```mermaid
classDiagram
    direction TB
    class Enemy
    class EnemyBoss
    Enemy <|-- EnemyBoss
    EnemyBoss <|-- Elyvorg
    EnemyBoss <|-- Glacikal
    EnemyBoss <|-- NTharax
```

```mermaid
classDiagram
    direction TB
    class BossManager {
        +spawnBossIfNeeded()
        +bossIsEngaged()
        +bossGateReached()
        +onBossDefeated()
        +updateBossTimers()
        +updateScreenEffect()
    }
    class Elyvorg
    class Glacikal
    class NTharax

    BossManager --> Elyvorg
    BossManager --> Glacikal
    BossManager --> NTharax
```

Per-map enemies extend one of the mixin subtypes and live in [maps/](game/entities/enemies/maps/) (map1Enemies.js … bonusMap3Enemies.js).

---

## Menu Hierarchy

All menus extend `BaseMenu` in [baseMenu.js](game/menu/baseMenu.js); long/scrollable lists extend `ScrollableMenu`, which itself extends `BaseMenu`.

```mermaid
classDiagram
    class BaseMenu {
        +activateMenu()
        +closeMenu()
        +draw()
        +update()
        +handleKeyDown()
        +handleMouseClick()
        +handleMouseMove()
        +handleMouseWheel()
    }
    class ScrollableMenu
    class MenuNavigator {
        +setRoot()
        +open()
        +openTransient()
        +closeTransient()
        +back()
    }

    BaseMenu <|-- ScrollableMenu

    BaseMenu <|-- MainMenu
    BaseMenu <|-- PauseMenu
    BaseMenu <|-- GameOverMenu
    BaseMenu <|-- ForestMapMenu
    BaseMenu <|-- SettingsMenu
    BaseMenu <|-- AudioSettingsMenu
    BaseMenu <|-- InterfaceMenu
    BaseMenu <|-- DeleteProgress
    BaseMenu <|-- DeleteProgress2
    BaseMenu <|-- DifficultyMenu
    BaseMenu <|-- HowToPlayMenu
    BaseMenu <|-- Wardrobe
    BaseMenu <|-- EnemyLore

    ScrollableMenu <|-- ControlsSettingsMenu
    ScrollableMenu <|-- RecordsMenu

    MenuNavigator --> BaseMenu : navigates
```

---

## Audio System

9 `AudioHandler` subclasses in [audioHandler.js](game/audioHandler.js):

```mermaid
classDiagram
    class AudioHandler {
        +playSound()
        +stopSound()
        +pauseSound()
        +resumeSound()
        +fadeOutAndStop()
        +isPlaying()
    }

    AudioHandler <|-- MenuAudioHandler
    AudioHandler <|-- FiredogAudioHandler
    AudioHandler <|-- EnemySFXAudioHandler
    AudioHandler <|-- CollisionSFXAudioHandler
    AudioHandler <|-- MapSoundtrackAudioHandler
    AudioHandler <|-- PowerUpAndDownSFXAudioHandler
    AudioHandler <|-- CutsceneMusicAudioHandler
    AudioHandler <|-- CutsceneDialogueAudioHandler
    AudioHandler <|-- CutsceneSFXAudioHandler
```

All 288 audio elements live as `<audio>` tags in [index.html](game/index.html) and are each referenced by id.

---

## Cutscene System

Base engine: `Cutscene` in [cutscene.js](game/cutscene/cutscene.js). Boss cutscenes share an intermediate `BossCutscene` base.

```mermaid
flowchart TB
    Cutscene[Cutscene<br/>base engine]

    Cutscene --> Story[StoryCutscene base]
    Cutscene --> Boss[BossCutscene]
    Cutscene --> Peng[PenguiniCutscene<br/>ingame NPC base]

    Story --> M1[Map1..Map7 Cutscenes]
    Story --> B1[BonusMap1..3 Cutscenes]

    Boss --> EC[ElyvorgCutscene<br/>before/after fight]
    Boss --> GC[GlacikalCutscene<br/>before/after fight]
    Boss --> NC[NTharaxCutscene<br/>before/after fight]

    Peng --> Pen1[Map1..Map7 +<br/>BonusMap1..3 ingame]
    Peng --> Pen2[CoinDialogueConditionCutscene]
```

Dialogue, sprites, music, and SFX are orchestrated via `addDialogue()` in [cutscene.js](game/cutscene/cutscene.js).

---

## Persistence

```mermaid
flowchart LR
    Game -->|saveGameState| Persist[gamePersistence.js]
    Persist -->|JSON.stringify| LS[(localStorage<br/>'gameState')]
    LS -->|JSON.parse| Persist
    Persist -->|loadGameState| Game

    subgraph Saved["What's saved"]
        direction TB
        S1[map / boss progress]
        S2[audio / difficulty / UI / window mode]
        S3[skins / cosmetics / outfit slots]
        S4[credit coins / owned items]
        S5[keybindings + records]
    end

    Persist -.- Saved
```

File: [gamePersistence.js](game/persistence/gamePersistence.js) — `clearSavedData()` also exists for full wipes.

---

## Config / Data Layer

```mermaid
flowchart LR
    subgraph Config["game/config/"]
        C1[constants.js<br/>canvas, speed,<br/>GameState, PlayerState]
        C2[keyBindings.js]
        C3[difficultySettings.js]
        C4[enemySpawnConfig.js]
        C5[itemSpawnConfig.js]
        C6[playerConfig.js]
        C7[cutsceneConfig.js]
        C8[skinsAndCosmetics.js]
        C9[enemyLoreData.js]
    end

    C1 --> Game
    C2 --> Input
    C3 --> Difficulty
    C4 --> Enemies
    C5 --> PowerUps
    C6 --> Player
    C7 --> Cutscenes
    C8 --> Wardrobe
    C9 --> Lore[EnemyLore]
```

## Online Co-op

Two players play the story together over a small server ([server/](server/), Colyseus). The host's game runs the world (enemies, items, bosses, coins, the clock) and the guest's game shows it; each game runs its own Firedog and sends it to the other. The server only keeps the lobby and passes messages on: it never runs the game.

```mermaid
flowchart LR
    subgraph HostM["Host's game"]
        HG[Game<br/>runs the world]
        HC[CoopSession<br/>HostFlow · HostWorld]
        HN[NetSession]
    end
    subgraph Srv["Server (server/)"]
        R[FiredogRoom<br/>lobby state · passes messages on]
    end
    subgraph GuestM["Guest's game"]
        GG[Game<br/>shows the host's world]
        GC[CoopSession<br/>GuestFlow · GuestWorld]
        GN[NetSession]
    end
    HG --- HC --- HN
    GG --- GC --- GN
    HN <-->|"'p' each Firedog · 'w' the world"| R
    GN <-->|"'p' each Firedog · 'h' what the guest did"| R
```

| Path | Role |
|---|---|
| [coopSession.js](game/multiplayer/coopSession.js) | The session on one machine: the lobby, the shared map screen, entering maps, sending and receiving, holding play while the other game cannot be heard, following what was missed after a reconnect, and ending the run when the other player is gone |
| [coopFlow.js](game/multiplayer/coopFlow.js) | What the host decides and the guest follows: restarts (a run number), cutscenes, pausing, game over, Penguini's coins |
| [worldSync.js](game/multiplayer/worldSync.js) | `HostWorld` sends the world as changes, with a full message now and then; `GuestWorld` shows it a moment behind and reports what the guest's Firedog did to it (hits, items, coins), in order, each once |
| [net/worldCodec.js](game/multiplayer/net/worldCodec.js), [net/worldClasses.js](game/multiplayer/net/worldClasses.js), [net/worldRefs.js](game/multiplayer/net/worldRefs.js) | How game objects cross: by class name, fields only, references by id |
| [bossSync.js](game/multiplayer/bossSync.js), [fireballSync.js](game/multiplayer/fireballSync.js), [worldSounds.js](game/multiplayer/worldSounds.js) | The boss fight's state, both players' fireballs, and the world's sounds heard on both machines |
| [backgroundSync.js](game/multiplayer/backgroundSync.js) | The background as one: the guest's layers scroll as far as the host's, and the host's easter eggs (the Zabby of the map, the big fish) show on the guest's screen where and when the host's game has them. The guest's game rolls none of its own |
| [remoteFiredog.js](game/multiplayer/remoteFiredog.js), [partnerSounds.js](game/multiplayer/partnerSounds.js), [partnerHud.js](game/multiplayer/partnerHud.js), [nameTags.js](game/multiplayer/nameTags.js) | The other player's Firedog: drawn from its snapshots, heard quieter than this player's own, its HUD panel and name |
| [partners.js](game/multiplayer/partners.js), [sharedScroll.js](game/multiplayer/sharedScroll.js), [targeting.js](game/multiplayer/targeting.js) | Several Firedogs in one game: respawns, one camera for both, enemies aiming at the nearer Firedog |
| [balance.js](game/multiplayer/balance.js) | What a run asks of two Firedogs, scaled from singleplayer (below) |
| [net/netSession.js](game/multiplayer/net/netSession.js), [net/protocol.js](game/multiplayer/net/protocol.js) | The connection to the server, and what the game and server agree on (`PROTOCOL_VERSION`, message names and limits) |

### Messages

Each game sends every 50 ms. Every message is checked for shape and size on arrival; a message that makes no sense is dropped, never trusted.

| Message | From → to | What |
|---|---|---|
| `p` | either → other | This game's Firedog (a snapshot of its fields), with what it did (fireballs thrown, barks) |
| `w` | host → guest | The world: new objects, changes, removals, coins, the clock, the world's sounds, the background (how far it scrolled, its easter eggs). A full message (`k`) now and then and whenever the guest asks |
| `h` | guest → host | What the guest's Firedog did: hits, items taken, coins, clock shifts, sounds. Numbered (`q`), taken by the host in order, each once |
| `rules`, `code`, `kick`, `start` | host → server | The lobby's difficulty rules and join code, removing the guest, starting (`start` then goes on to both games) |
| `node`, `nodes`, `play`, `mapScreen` | via the server | The map screen: each player's cursor and open maps, the host's pick, back to the map screen |
| `lost` | server → host | The guest's connection dropped and its seat is gone (a guest who leaves goes without it) |
| `drop` | host → server | While a map is played, the host's game has heard nothing from the guest's for 60 s, both connections up: the server takes the guest out (its connection closed with `CLOSE_DROPPED`) and the lobby waits for another player |
| `ping` / `pong` | game ↔ server | Is the server still there, while nothing else is heard |

### Interruptions and reconnecting

A game that hears nothing from the other for 1.5 s holds play (both games stand still), and says what it waits for. A dropped connection reconnects for up to 60 s (`RECONNECT_SECONDS`), the server keeping the seat, and the notice counts down the time left. A silence with both connections up shows its countdown after 5 s, and is given up on after 60 s. Once both hear each other again, the host sends everything and the guest sends again whatever reports the host never took. A game that missed the host's next map, or its return to the map screen, follows it.

```mermaid
sequenceDiagram
    participant A as One game
    participant S as Server
    participant B as The other game
    Note over A: its network goes
    S->>B: A is away
    Note over B: holds: "Waiting for A to reconnect"
    Note over A: nothing from the server for 4 s:<br/>drops the connection, reconnects<br/>holds: "Reconnecting"
    A->>S: reconnects (within 60 s)
    S->>A: the whole lobby state
    S->>B: A is back
    Note over A,B: each holds until it hears the other<br/>host: a message with everything<br/>guest: its reports again, from the host's last
```

### A player leaving

Co-op is played by two, so a run never goes on with one player. The run is over for the staying player when the other one leaves the map (Back to Main Menu, or closing the game's window), when their seat's 60 s run out, or when nothing has come from their game for 60 s. [coopSession.js](game/multiplayer/coopSession.js) (`_endRun`) then takes the other Firedog out, stops sharing sounds and holds play for 3 s (`RUN_OVER_MS`) under a notice saying why, for example "Pyro left the game. The co-op run is over.". Nothing moves a cutscene on meanwhile, and the pause and game-over menus offer no Restart or Retry. `finishRun` then takes the game back. The host goes to its lobby, which the server has opened again (and lists again) for another player. The guest goes to the list of lobbies. A map whose end cutscene had started was won, so its rewards (saved at the cabin) stay and are announced on the way. A player who leaves on purpose goes to the main menu, as ever.

### Two Firedogs, as hard as one alone

[balance.js](game/multiplayer/balance.js) scales what a run asks by the number of Firedogs in it. With one, singleplayer is exactly as it was. Online, the number never changes mid-run (see above). Only the development tool's second Firedog on the same keyboard ([localPlayer2.js](game/multiplayer/localPlayer2.js)) can come and go mid-run; then a boss mid-fight keeps the share of health it had.

| | Alone | Two Firedogs |
|---|---|---|
| Enemy spawns | a spawn pass every second, one of each kind, 6 alive | a spawn pass every half second, two of each kind, 12 alive |
| Penguini's price, a boss's gate | the map's coins | twice the map's coins |
| A boss | its health, its healing, one hit a barrier stage | twice its health and healing, two hits a barrier stage |

Items are not scaled: the host sets their rates in the lobby's Settings (Difficulty Settings). Penguini's price is fixed when a talk begins, and the coins a player keeps past it (the credit reward) are capped as alone.

Testing online co-op (game tests, server tests and the two-window end-to-end run) is described in [docs/multiplayer-testing.md](docs/multiplayer-testing.md).

---

## Testing

```mermaid
flowchart LR
    Tests[__tests__/<br/>83 suites · 4,270 tests]
    Tests -->|jsdom| DOM[Mocked DOM + Canvas]
    Tests -->|babel-jest| ES6[ES6 modules]
    Tests --> GameCode[game/]

    subgraph Cov["Coverage ~71%"]
        X1[Statements 70.57%]
        X2[Branches 66.84%]
        X3[Functions 75.11%]
        X4[Lines 71.31%]
    end

    Server[server/test/<br/>the lobby room, real clients] --> Room[server/]
    E2E[e2e/coop/<br/>two game windows, real server] --> GameCode
    AB[e2e/singleplayer/<br/>A/B against the last commit] --> GameCode
```

Online co-op adds server tests (`npm --prefix server test`), an end-to-end run of the real game in two windows (`npm run e2e:coop`), and a frame-by-frame singleplayer comparison with the last commit (`npm run ab:singleplayer`). All three are described in [docs/multiplayer-testing.md](docs/multiplayer-testing.md).
