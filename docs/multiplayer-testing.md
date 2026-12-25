# Testing online co-op

Online co-op is tested in three layers, and singleplayer is checked against the last commit:

| Layer | Command | What it covers |
|---|---|---|
| Game tests (Jest) | `npm test` | Every co-op module on its own, and whole `Game`s playing together against a fake server |
| Server tests | `cd server && npm test` | The lobby room on a real Colyseus server, with real clients |
| End-to-end | `npm run e2e:coop` | The real game in two windows, against the real server, through relays that can cut a player's network |
| Singleplayer A/B | `npm run ab:singleplayer` | Every map played alone the same way on the last commit's game and on the working tree's, compared frame by frame |

Run all four after any change to co-op code. The game tests and the server tests take about half a minute together, and the singleplayer A/B a little over a minute (as long again with `--over`). The end-to-end run takes about twenty minutes for every scenario: `npm run e2e:coop -- <scenario>` runs one.

## Game tests

`npm test` runs every Jest suite, singleplayer included, so a co-op change that breaks singleplayer shows up here too.

| Where | What |
|---|---|
| `__tests__/multiplayer/` | The co-op modules: world sync, the session flow, the boss mirror, the background and its easter eggs, the partner HUD, remote Firedogs and their sounds, fireball sync, shared scroll, targeting, world sounds |
| `__tests__/multiplayer/net/` | The network layer: the session with the server, snapshots and their buffer, the world codec, the build fingerprint, the frame clock |
| `__tests__/menu/multiplayer/` | The Multiplayer, lobby and lobby-list menus: the lobby's Settings (Difficulty Settings, with the lobby's rules) and the join code box |
| `__tests__/game-main.test.js` | Two real `Game`s in a session: the `online co-op game` describe and the ones after it. `a connection that drops, and comes back` covers reconnecting: play standing still on both games, nothing sent during the cut being lost, a game following what it missed, and the countdown under the waiting notice. `the other player gone, at any moment` and `the run over` cover a player leaving: the run over for both, play standing still under the notice, then the host back in its lobby and the guest on the list of lobbies, a won map's rewards kept |
| `__tests__/menu/difficultyMenu.test.js` | The session's difficulty, and Difficulty Settings opened from a lobby: the host changes the lobby's rules there, the guest sees them locked |
| `__tests__/multiplayer/hostLeads.test.js`, the cutscene tests in `__tests__/cutscene/`, and the cutscene describes in `game-main.test.js` | The guest's own Enter, click or Tab in a cutscene the host moves on (the story, Penguini, a boss): nothing moves, and one notice says only the host can continue or skip it. The notice goes after 2.5 s, or with the cutscene, and gives way to the waiting notice and to the one saying the run is over. The guest's game shows no "Tab to skip" |
| `__tests__/multiplayer/balance.test.js`, and `two Firedogs, as hard as one alone` in `game-main.test.js` | The two-player balance: spawns, Penguini's price, a boss's gate, health, barrier and healing, and all of it for one again when the development tool's second Firedog leaves (online, a run never goes on with one player). The barrier's stages and the shared enemy sounds are in `__tests__/entities/enemies/` |

`__tests__/multiplayer/net/fakeColyseus.js` stands in for the Colyseus SDK. A test plays the server's part with it: `room.serverState(...)` for the lobby's state and `room.serverSends(type, message)` for its messages. `room.sent` lists what the game sent. `room.serverDrops()` drops the connection (the SDK then reconnects, if it may), and `room.serverReconnects()` brings it back. In `game-main.test.js`, the helpers `inLobby`, `onMapScreen` and `started` put a real `Game` in a lobby, on the map screen, or in a map as the host or the guest. The games' `NetSession`s go by a test clock (`netTime`), which stands still unless a test moves it.

### Checking that the tests check

A test that passes whatever the code does proves nothing. Co-op changes have been checked with controls: break one line of the change, run its tests, and expect a failure; then restore the line. Do this for any change whose tests you are unsure of. Run the tests unbroken first: a test that already fails would "catch" every control.

## Server tests

`cd server && npm test` starts the room on a free port and connects real SDK clients (`server/test/helpers.mjs`). `firedogRoom.test.mjs` covers the lobby's life: joining and leaving, join codes and removing the guest, the lobby's rules and build, rate limits and message sizes, listing. Its `a connection that drops once the game has started` describe covers reconnecting: the seat kept (the player marked away) for `RECONNECT_SECONDS`, no map picked meanwhile, the state saying what a returning player missed (`round`, `cleared`), and the ping that tells a game the server is still there. The lobby opens again whenever the guest leaves mid-map, and `drop` (the host's game giving up on a silent guest) takes the guest out, only from the host and only while a map is played. `protocol.test.mjs` checks that the game's copy of the protocol (`game/multiplayer/net/protocol.js`) and the server's (`server/src/protocol.mjs`) agree.

## End-to-end

```bash
npm install            # once, at the root
npm --prefix server install   # once, for the server
npm run e2e:coop                       # every scenario
npm run e2e:coop -- tanks fireballs    # some of them, by name
npm run e2e:coop -- lobby --verbose    # print the whole log as it goes
npm run e2e:coop -- network --only=short   # one part of a scenario (bosses, maps, gameover, balance, sounds, network, background)
```

The run starts the server on port 2604 (`FIREDOG_E2E_PORT` changes it; the relays take the next ports +10 and +11). It opens two offscreen game windows per session, a host and a guest, and drives them with key presses, as a player would. It reads each game's state as it goes (`e2e/coop/probes.js`). Each check is logged as PASS or FAIL. The summary at the end lists the scenarios, and the exit code is 0 only if every check passed.

- `e2e/coop/out/log.txt`: every step, reading and check.
- `e2e/coop/out/shots/`: screenshots at the moments that matter, to look at.

**Nobody's save is touched.** Each window has its own in-memory storage, and the app's data folder is `e2e/coop/out/userData`. The run never opens the game's real data folder.

### The scenarios

| Name | What it checks |
|---|---|
| `lobby` | The host's difficulty in the lobby list and both lobbies. The lobby shows them on one line under its title, and the join code is a row under the seats, as wide as them. Each lobby's Settings opens Difficulty Settings, which shows the lobby's rules. Only the host changes them there (the guest's are locked), and a change makes the guest unready and tells them why. Go Back comes back to the lobby, and the host starting while the guest is in Settings takes both to the map screen. Both games play the map by it. Neither player's own difficulty is changed or saved over, and each player's own comes back when the session ends. |
| `version` | A lobby of another build is listed as "A different version of Firedog" and cannot be joined, by the menu or directly. |
| `tanks` | On Map 3, an oxygen or CO2 tank taken by either Firedog moves the one clock by 10 s on both games, at once. Both timers flash, and the clocks agree afterwards. Covers all four combinations. |
| `fireballs` | A fireball that hits an enemy leaves both screens at the hit, from either seat. The hit counts once. A fireball that hits nothing flies on to the screen's edge on both. |
| `lives` | A life lost blinks on the other player's panel. After a restart with the two Firedogs on different lives, neither panel animates, on either seat, and a later life lost blinks again. |
| `bosses` | All three boss fights played together: the talk skipped by the host, the boss taken down by stages through its phases, then beaten. Every world message is measured, full ones included, and must stay under half the server's limit. The guest's game must never lose track of the world, nothing sent may hold a function, and no copy's own code may fail on either game. `--only=elyvorg` (or `glacikal`, `ntharax`) plays one fight. |
| `approach` | One Firedog sitting at the left edge on Map 7, from either seat. The other, its player pressing nothing, stands where it is while the world waits (on both screens), and runs on by itself once the first gets up. Elyvorg then comes while the first sits again: it gets up and runs, so he walks in. In full view he stays at the right edge on both screens (before the fix, a request from the other game that came late carried him up to 135 px in), and the talk begins on both. |
| `ice` | The same wait on the ice of Bonus Map 1, where a Firedog left alone wobbles by a fraction of a pixel, from either seat. For 4 s, sampled every frame on both screens, the world never moves, the waiting Firedog never stops standing, and the seated one stays at the left edge. Then it gets up and the other runs on. Before the fix the world moved in 126 to 215 of 242 frames, and the waiting Firedog switched between running and standing 14 to 16 times. |
| `codes` | The host turns a join code on. The lobby list says a code is needed. Choosing the lobby opens a box for the code over the list, which keeps its size; Escape closes it. A wrong code is turned away and the right one gets in. The host removes the guest, who is told why. With the code off anyone gets in again, and the host's choice is kept for their next lobby. `--proxy` plays it all through relays that lose the server's close codes, as Render's proxy does. Before the fix, the guest who was removed, and then the guest whose host closed the lobby, were told "Lost the connection to the lobby." |
| `maps` | The maps no other scenario plays (Map 2, 4, 5, 6 and Bonus Map 2). On each, every enemy kind of the map and every item kind is placed on the host's game, over and over, for 25 s, while both Firedogs run, jump, roll, throw fireballs and hide. Every kind, with what it fires or spawns, must reach the guest's game, and nothing may appear there that the host never had. Nothing sent may hold a function or be of a class the guest cannot build, no copy may fail, every message stays under half the server's limit, and the guest never loses track. `--only=Map5` plays one map. |
| `gameover` | Game over together, through the menu. Either Firedog's end is the end for both. Only the host's menu has choices; the guest's says the host chooses. `retry`: both play the map again from the start. `map`: Back to Map takes both to the map screen, and the next map is played by both. `boss`: lost in the Elyvorg fight, Retry Final Boss puts both back at the boss, with the time kept, the gate's coins and distance, and the boss whole again. `--only=boss` plays one part. |
| `cutscenes` | The cutscenes the host moves on, from the guest's seat: the map's story, then its end cutscene (the host's game sent into the cabin). In each, the guest presses Enter, clicks and presses Tab. Nothing moves on either game, and one notice on the guest's game says only the host can continue or skip the cutscene, however often it presses; the host's game says nothing. The notice goes by itself after a moment, the next press brings it back, and that one goes with the cutscene when the host's Tab ends it on both (both then play the map, or are on the map screen). Only the host's game shows the "Tab to skip" reminder. |
| `balance` | Two Firedogs, as hard as one alone. `spawns`: 40 s on Map 1 with the map's own spawning. Never more than two of a kind, and two of a kind do come. Penguini asks both games for 500 coins (Map 1's 250 for each Firedog). Messages stay well under the limit, the guest never loses track, and neither game drops a frame longer than a quarter of a second. `boss`: Elyvorg's gate asks for 480 coins on both games, and he has 250 lives (125 for each) on both, his barrier two hits a stage. The guest leaves mid-fight (its pause menu's Back to Main Menu): the run is over for the host too, the fight standing still under the notice, and the host is back in its lobby, the boss gone with the map. |
| `sounds` | The other player's Firedog, heard, from either seat. It dashes twice, barks, throws a fireball, loses a life and goes invisible and back: the other game plays each sound, from copies kept out of the page that really play, at 0.6 of that player's own volume (and follows it when it is turned down). That player's own sounds are never played by it. Its roll plays a loop that runs while it rolls and stops as the roll ends, and stops too when the game is paused mid-roll. `--only=guest` has only the guest act. |
| `background` | The background the same on both screens. On Map 1, Map 3, Bonus Map 2 and Bonus Map 3 both Firedogs run, stopping now and then, while the host's game chooses its Zabby (one of each kind: in a layer, swimming by, on a dragon, on a meteor) and, on Map 3, sends a big fish. Both games note what they draw every frame, and the guest's is compared with the host's at the same moment of the host's game: the same Zabby in the same layer; the ground and the Zabby's layer where the host's were; the Zabby coming into view, filling the layer and going at the same moments; each egg at the same place, from the same moment to the same moment, and gone for good on both once it has gone by. Screenshots of both screens with the Zabby in view. `--only=Map3` plays one part. `--old` is its control: the guest's background rolls its own, as before the fix, and the checks fail. |
| `long` | A long session: five maps in a row without leaving (Map 1, 2, 4, 5, 6), each with a restart by the host, both Firedogs playing on the map's own spawning. On each map both games agree on the clock, the coins and the enemies, and each Firedog is where its own game has it (both walk left first, off the right edge, where any two places would agree). From the second map to the last, no event listeners or timers pile up, the session's own lists stay bounded, and memory after a garbage collection stays within 30 MB. |
| `network` | A player's network dies without a word and comes back. `short`: the guest's, for about 3 s, in a map. Play stands still on both games, each saying what it waits for, and goes on in step. A CO2 tank the guest took and a blue potion the host took during the cut each count once. `long`: the host's, for 14 s. The guest's game is told the host is away, and neither gives up. Under each notice the time left (of the 60 s the server keeps the seat) counts down. `mapscreen`: on the map screen the host cannot pick a map while the guest is away, and is told why. `missed`: the host goes back to the map screen and on to the next map during the cut; the guest's game follows into that map. `minimized`: the guest's window draws nothing for 8 s; the host's game waits, and no connection is dropped. `gone`: cut for longer than the server keeps the seat (each notice counting down meanwhile). The run is over on both games, each told the connection was lost: the host's once the server lets the seat go, then back in its lobby, open again; the guest's once it gives up reconnecting, then on the list of lobbies. |
| `leave` | A player leaving mid-map. `menu`: the guest's pause menu, Back to Main Menu. The guest is on the main menu at once. The run is over for the host too, standing still under "Pyro left the game. The co-op run is over.", then back in its lobby, open again and listed again: the guest finds it and gets in again. `closed`: the host closes its window. The guest's run is over, then it is on the list of lobbies, told the host left, with no lobby listed. `end`: the guest closes its window in the end cutscene. The host's story stands still, and the host is back in its lobby with the cabin's credit coins kept, saved, and announced. `hostmenu`: the host's pause menu, Back to Main Menu. The guest is told as in `closed`. `proxy`: the host's menu, the host's window closing and the guest's menu, through relays that lose the server's close codes, as Render's proxy does. Each ends as without them. Before the fix, the guest's game took the host's leaving for its own dropped connection and showed "Reconnecting" for a minute. `--only=menu` plays one part. |

### Writing a scenario

A scenario is a file in `e2e/coop/scenarios/` that exports `{ name, title, run(h) }`. `h` is the harness (`e2e/coop/harness.js`):

- `h.session({ setup, node, map })` gives `{ host, guest }`, two windows playing `map` together, past its story. `h.lobby()` and `h.startMap()` are its two halves. `h.pickMap(host, guest, { node, map })` takes both from the map screen into another map (as after Back to Map). Either takes `inStory(host, guest)`, run in the map's story just before the host's Tab skips it.
- `h.state(win)` and `h.view(win)` read the game and the menu on show. `h.run(win, body)` runs code in the page, with `game` as the live `Game`.
- `h.press`, `h.hold`, `h.type`, `h.click(win)` (a left click, in the middle unless given `x, y`) and `h.choose(win, label)` drive the game as a player would.
- `h.waitFor` and `h.within` wait for a condition. `h.check(name, ok, detail)` logs a check, `h.record` logs a reading, and `h.shot` takes a screenshot.
- `h.relays.host` and `h.relays.guest` sit between each game and the server. `kill()` cuts that player's network without a word, and `revive()` brings it back. `loseCloses(true)` makes the connections opened from then on drop a close from the server and end there, so the browser reports 1006 (a dropped connection), as through a proxy like Render's.
- `h.UNLOCK_ALL`, `h.NO_SPAWNS` and `h.KEEP_ALIVE` are snippets for `h.run`.

Check behaviour the player would see: positions, lives, what is on each screen, at about the same moment on both. For a new scenario that guards a fix, run it once with the fix taken out and make sure it fails.

## Singleplayer, unchanged

`npm run ab:singleplayer` checks that co-op work has not changed singleplayer. It copies `game/` as the last commit has it (`--base=<revision>` for another) and as the working tree has it into `e2e/singleplayer/out/`. It then plays every map alone on each copy in Jest (`e2e/singleplayer/play.test.js`, with its own config), the same way each time: `Math.random` seeded, the clock and timers faked, the same key on the same frame. Each map is started as the map screen starts it, story first, and each frame is played as `main.js` plays one.

The Firedog runs, jumps, rolls, dives, throws fireballs, hides, dashes, sits and turns back, and pauses now and then. A quarter of the way in it is given the map's coins and taken to Penguini, or to the boss's gate. It talks, and either plays on to the cabin and the end story or fights the boss, whose health is stepped down at set moments through its phases to its end. `--over` lets its lives run out a third of the way in and takes the game-over menu's first choice.

Every frame's state must be the same on both copies: the Firedog, the enemies and items, the coins, the clock, the distance, the boss, the cutscene and the menu. On a difference it prints the first frame that differs and what differs in it. A change meant to touch singleplayer will of course show up: check that what differs is what was meant to.

Once co-op work is committed, the last commit has it too: compare against a commit from before the change being checked. `--base=1edf7d1` is the last commit before online co-op.

It reads the game's state, not its pixels, and it does not hear sounds: for how singleplayer looks and sounds, play it. To check that it catches a change, run it once, change a line in `e2e/singleplayer/out/work/game/`, and run it again with `--keep`.

## By hand

Some things need a person: how it feels, how it looks, and real networks. Two copies of the game can play on one machine. Start the server (`npm run server`), start the game twice (`npm run start`), and in each game choose Play, then Multiplayer, with a different name in each. Between two machines on one network, the host's machine runs the server, and the other game's Server is set to the host's address and port (for example `192.168.1.20:2567`).

Before a release, play through these, as the host once and as the guest once:

1. **Lobby.** Create a lobby, open its Settings (Difficulty Settings) and change each rule; the guest's lobby shows each change, and the guest is made unready. The guest's Settings shows the same rules, locked. Start while the guest is still in Settings: both go to the map screen. Turn the join code on; the guest's box for it opens over Join a Lobby, without moving anything there. The lobby list shows the host and the rules, and no map.
2. **A whole map together.** Both players collect coins and items, and both use every ability. Both talk to Penguini, and both reach the end cutscene. The coins, the map unlocks and the records agree on both. In each cutscene (the story, Penguini, a boss), the guest presses Enter, clicks and presses Tab: nothing moves, and a short message at the top says only the host can continue or skip the cutscene. The guest's screen has no "Tab to skip" reminder.
3. **Map 3.** Each player takes an oxygen tank and a CO2 tank. The timers agree, and both flash.
4. **Projectiles.** Each player's fireballs hit enemies and vanish at the hit on both screens, red-potion fireballs too.
5. **Restarts.** Lose all lives as each player in turn, and take Retry or Restart. Both start again together, with no stray lives animation.
6. **Bosses.** Fight each boss to its end. Lose to it once, then use Retry Final Boss.
7. **Pausing.** Pause as each player and open Settings. Only the player who paused can resume.
8. **Interruptions.** In a map, turn one machine's network off for a few seconds. Play stands still on both: one says "Reconnecting...", the other "Waiting for ... to reconnect..." (or "Waiting for ..." at first). Turn it back on: both play on together, and nothing taken during the cut is lost. Do it again for longer than 60 seconds, watching the time left count down under each message. The run is over on both games, each saying the connection was lost. The host goes back to their lobby, the other player to the list of lobbies. Do it on the map screen too: the host cannot pick a map until the other player is back. Minimize one game's window during play: the other waits ("Waiting for ...") and both go on when it is restored.
9. **A long session.** Play several maps in a row without leaving. Nothing drifts apart, and nothing slows down.
10. **Two Firedogs, as hard as one.** On Map 1, two of an enemy kind come at once, and more enemies than alone. Penguini asks for 500 coins on both games (250 alone). At a boss the gate asks for twice the map's coins, and the boss takes about twice the hits; its barrier cracks every second hit. One player leaves mid-fight: the run is over for the other too, as below.
11. **Leaving.** In a map, leave as each player in turn: once from the pause menu (Back to Main Menu), once by closing the game's window. The other game stands still for a moment, says "... left the game. The co-op run is over.", and goes back. The host goes to their lobby, which is listed again and can be joined. The other player goes to the list of lobbies. Then leave during a map's end cutscene: the player who stays keeps the map's coins and unlocks, and is told of them.
12. **The other player's sounds.** Each player rolls, dives, dashes twice, goes invisible, throws fireballs (red ones too), barks and gets hit. The other player hears each, a little quieter than their own, and their own sounds are never cut short by it. Turn Firedog SFX down or mute it in Audio settings: the other Firedog follows. Pause while the other Firedog rolls: its roll stops.
