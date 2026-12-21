# Architecture

How Aftertouch is built. Rules are in [principles.md](principles.md), reasons in
[decisions.md](decisions.md), the security surface in [security.md](security.md), open work in
[GitHub Issues](https://github.com/pearpages/aftertouch/issues). When code and this file
disagree, the code is right and this file is a bug.

**Status:** a match plays end to end; whatever is marked *to come* or *later* is still design.

## Shape

A browser game in TypeScript, drawn on a Canvas 2D with no game engine, built with Vite into
static files. It ships two ways:

- a **standalone demo** served from GitHub Pages at `aftertouch.pearpages.com`, for
  friendlies between two sample teams;
- a **package** that Futbol Manager imports: a pure engine plus a mountable player that takes
  a match sheet and resolves to a match report.

No backend. The toolchain mirrors Futbol Manager's: mise, a pnpm workspace, Vitest.

## Modules

The core idea: **the engine is a pure function, `step(state, commands)`, that advances one
tick.** Everything else sends it commands or reads its state.

Imports flow only `demo → client → engine → contract` (ESLint enforces it); Futbol Manager
imports `client` and `contract`.

| Package | Owns | Constraint |
|---|---|---|
| contract | The match sheet and match report types, their version, `validateSheet`, and builders for tests (`@aftertouch/contract/testing`) | No dependencies |
| engine | Simulation, rules, AI, clock, the event log and the report | Its tsconfig has no DOM lib, so it cannot touch the browser |
| client | Game loop, renderer, camera, input, menus, sound, i18n | Reads engine state; never writes it |
| demo | The standalone friendlies site | A flow of screens (#126): menu, then the starting line-ups (Enter kicks off, Esc goes back), then a match with two sample sheets, or Watch Match (the same sheets with `humanSide: 'none'`: the AI plays both, the number keys coach the home side through `coachSide`) (Esc or Q pauses, and quits from the pause screen; the report follows full time and leads back, #129, or with R to the match's replay, #30, and Esc back to the report) or Training mode at `#/training` (#124). Dev only: `window.aftertouch` (the match), `#/sprites` |

### Inside the engine

Five layers. Imports go only downward, and modules within the systems layer never import
each other (P8, [ADR-0010](docs/adr/0010-layered-deep-modules.md)):

```
4  facade     createMatch · step · simulateMatch · buildReport   ← all the client sees
3  pipeline   step: the ordered list of systems in one tick (thin on purpose)
2  systems    physics · referee · clock · control · ai · fatigue   (never import each other)
1  model      state (types + pure queries), params (from attributes), events, tuning
0  math       vectors, binary angles, trig tables, seeded PRNG
```

Folders in `packages/engine/src/`: `math/`, `model/`, `systems/<system>/`, `pipeline/`,
`index.ts`, and beside the facade `training/` (behind `training.ts`) and `testing.ts`.

| Layer | Module | Owns | Interface |
|---|---|---|---|
| 4 | facade | The engine's public API | `createMatch(sheet)`, `step(state, commands)`, `hashState(state)`, `buildReport(state)`, `matchMinute(state)`; later `simulateMatch(sheet)` |
| 3 | pipeline | The order of systems in one tick: commands → control → AI → fatigue (to come) → physics → referee → clock | One function, no logic; picks aftertouch and AI |
| 2 | physics | Integration, contacts, possession, ball height, aftertouch, locks, tackles, steals, the keeper's dive and hands. Each player's params live on their body | `advanceLocks`, `advanceKeepers`, `advancePlayers`, `advanceTackles`, `advanceBall` |
| 2 | referee | The laws as tables (`laws.ts`): which restart, who takes it, how far opponents stay, the card odds. To come: the shoot-out | `judge(state)` |
| 2 | clock | Counts time and possession, announces stoppage, blows for half-time (2 s, ends changed) and full time | `advanceClock(state)` |
| 2 | control | Which player the human controls | `updateControl(state)` |
| 2 | ai | The commands for every player the human does not control | `decide(state, out)` |
| 2 | fatigue | Stamina drain and its effect on params | `drain(state, params)` |
| 1 | state | `MatchState`: plain, serialisable, clonable, hashable; pure queries over it (`nearestTo`) and slot iterators that take a module-level step (`forEachKeeper`) | Types and read-only queries |
| 1 | attributes | The **only** reader of raw attributes: a declarative curve table → `PlayerParams` at kickoff, and the eight as given for a screen to show (#169) | `toParams(player)`, `attributeProfile(player)` |
| 1 | events | The event log's types and the one way to append to it, used by every system | `emit(state, event)` |
| 1 | tuning | Named constants with unit and reason, one file per system (`model/tuning/`) | Constants |
| 1 | formations | Each formation as lines (position, count, depth) from the back, a 4-2-3-1 splitting its midfield in two; places at kickoff and re-forming | `formationLines`, `formationSpot`, `reform` |
| 1 | substitute | A bench player into a slot, the laws' limits, the `substitution` event | `substitute`, `SUBS_PER_SIDE` |
| 1 | clock, ends, kickoff, restart | Clock state, `matchMinute`; which end a side defends; kickoff line-up; restarts, their taker, opponents kept away | `matchMinute`, `defendedEnd`, `kickOff`, `awardRestart`, `keepAway` |
| 1 | report | Folds the event log into a `MatchReport` | `buildReport(state)` |
| 0 | math | Vectors as scalars, binary angles (0–1023), trig tables, sfc32 | Pure functions |

**How the layers stay deep and separate.** Each system hides a lot behind one to three
functions; the pipeline is the one shallow module, a readable list. Each module has one reason
to change: the laws → referee, the ball's feel → physics, the AI's play → ai.

**Functional core, imperative where it is hot.**

- **Functional at the edge:** `step` is deterministic, `simulateMatch` pure, the report a
  fold over the event log.
- **Decide, then apply:** the thinking (is this tackle a foul) is pure functions; each
  system has one function that writes state.
- **Declarative where it is data:** formations, the referee's transitions, the attribute
  curves, the AI roles and every tuning constant are tables.
- **Imperative in the hot loop:** systems write the state in place, with no new objects or
  iterators per tick. Boxed floats leave about 600 bytes of garbage a tick, capped by a test
  ([ADR-0015](docs/adr/0015-garbage-caps-for-a-full-match.md); #42 makes it zero).

- **One command type** for both the human and the AI: `Move`, `Sprint`, `Kick`, `Pass`, `Tackle`, `Steal` and the
  human's `Switch`, `Tactic` (re-forms the team) and `Substitute`; the AI sends none of them (P3).
- **Substitutions** (#168): `substitute` puts a bench player in a slot, at the same spot and
  place, with their params (worked out at kickoff, so the tick allocates nothing) and fresh:
  full energy, no card. Five a side; never a player sent off, a bench player twice, or after
  full time. The slot's `id` changes, so the event log names slots, and the report reads who
  was in each slot when an event happened.
- **The ball.** A kick goes the way the kicker faces, power 0–1: a
  tap rolls to a stop (#81), a full kick rises. For 20 ticks, aftertouch steers it
  from the kicker's held direction ([ADR-0012](docs/adr/0012-aftertouch-from-held-direction.md)).
  A pass goes to the nearest team-mate within 22.5°, else 45°, else 90° (level), never behind
  (#69, #105; with nobody there, 10 m into space ahead), or held past half power into space,
  10–55 m (#70), run onto by the team-mate there first, controlled (#92); it leaves at 33+ m/s,
  arrives at 27, or flies 1 s lofted past 25 m (#101).
  Players stop, turn at once (#67).
  Sprinting is 50% faster while energy lasts (#132). The carrier keeps it at their feet ([ADR-0016](docs/adr/0016-close-control.md)); a kick frees it, a nearer rival takes it. Posts and bar bounce it; nets stop it.
- **Restarts.** The referee sets the ball down and teleports the taker beside it, opponents
  9.15 m away (2 m at a throw-in). At the kickoff the taker faces a partner, so an unaimed
  kick is a pass. Until the kick only the taker plays the ball, turning on the spot: the human
  aims with I J K L (a goal kick with the keeper); the AI kicks after 0.75 s. At a throw-in
  the taker stands on the spot holding the ball over their head (2.4 m up, it counts as theirs
  for `hasBall`); the throw goes toward the team-mate a pass would go to, at 6–16 m/s by how
  long D is held, rising at 4 m/s, so gravity lands it 7–19 m away, and that team-mate runs
  onto it; it is never steered. A free kick within 30 m of goal faces a wall of three.
- **Tackles**, only with an opponent within 4 m: running, a slide (then down); standing, a
  poke. Within 1.5 m of the carrier a defender locks on (shadowing them when idle) and may
  steal. Force bands scale odds, reach and cards ([ADR-0020](docs/adr/0020-force-on-steal-and-tackle.md)).
  Only the ball is clean, only an opponent a foul, both a roll on `tackling`
  (`tackleOutcome`). The first foul of a tick stands: no later tackle or steal that tick
  counts, by either side. Whoever wins the ball from a rival, with a steal, a clean tackle or a
  touch off their feet, is out of reach of both for 0.5 s (`graceTicks`,
  [ADR-0027](docs/adr/0027-grace-for-every-ball-won-from-a-rival.md)). The physics flags a foul and how it happened; the referee books it
  (`CARDS`; a second yellow is red; a red puts the player out of play, ignored by every
  system, and `walkingOff`: the physics walks them at 2.5 m/s to the nearer touchline, the
  renderer draws them with a red card overhead, then they are parked beyond it), giving a penalty in the box, else a free kick. At a penalty the keeper guesses a side.
- **The goal** is 14.64 × 3.66 m, scaled to the players; so are keepers' reach and dive ([ADR-0019](docs/adr/0019-goal-at-player-scale.md)).
- **The keeper** (#45): after their reaction time they dive at a shot out of standing reach;
  in their box it is caught (by `keeping` and pace), held beyond any rival until kicked, or parried wide.
- **The clock** ([ADR-0006](docs/adr/0006-match-length-and-first-release-scope.md)). A half of
  2, 3 or 4 real minutes is 45 match minutes (160, 240 or 320 ticks each). Minutes read
  1′ to 45′, then 45+1. Goals, fouls, cards, penalties and slow restarts add match seconds (`STOPPAGE_SECONDS`), announced at 45′ and 90′ rounded up, at
  most +5. A seeded
  toss, shown as a coin, picks home's first-half end. After full time nobody plays the ball.
- **Report stats.** A shot heads for goal from within 35 m, its line within 6 m of the
  posts; on target between them. Possession: live ticks by last touch. Corners, fouls, cards, penalty goals and substitutions counted; minutes played run from coming on to going off; assists later.
- **The event log is the source of truth**: report, sound, on-screen score.
- **The state is mutated inside `step`, but stays plain data**, so it can be cloned and hashed.
- **AI v0**: the player nearest the ball (the human, on their side) chases, sprinting from 8 m, steals
  when locked, else tackles a carrier in 2 m (booked, or in their box: standing), dribbles, shoots from 25 m; the others hold their place (kickoff or drill spot) carried with the ball, 8 m beyond it in attack (defenders stop at halfway), 30% toward its side, never deeper than the goal area; pressed, the two nearest support it 8–14 m off, others step 4 m to clear lanes; receivers wait (#104, #106, #107). The
  keeper keeps the line, holds a catch 1 s; with the ball, passes to the nearest free team-mate 8–45 m
  off, else clears long. The tactic sets line, push, width and pressers ([ADR-0021](docs/adr/0021-tactics-change-in-play.md)).
- **Floats, kept deterministic** ([ADR-0007](docs/adr/0007-deterministic-floats.md),
  [ADR-0011](docs/adr/0011-exact-math-helpers.md)): `+ − × ÷` and exact `Math` helpers,
  lint-enforced; trig comes from our own tables.

### Inside the demo

- **Screens** (`screens/`, #126): `flow.ts` says which screen follows which (intro → menu →
  line-ups → match and its report, and from the report its replay (`startReplay`, #30), or
  Training, and back; `lineups-view.ts` draws the client's
  `drawLineups` over the backdrop; the number keys pick the human's or coached side's tactic
  there, and the sheet and tactic it shows are the ones the match then plays), `nav.ts` reads the keys and finds the row
  under a pointer, `menu.ts` is the menu's state, `intro.ts` the intro's timeline (#128: what
  shows `ms` after it began, over 5.6 s, ending on the menu's own layout), `logo.ts` the
  hand-drawn logo, `report.ts` the full-time report's lines (#129), and `training-list.ts`
  the drill list's (rows by group, scrolling, the drill under a pointer, descriptions wrapped
  to lines). They are pure and tested. The `*-view.ts` files draw them on a `pixelScreen` and
  listen to the keys and pointer; `main.ts` mounts one screen at a time and follows the hash,
  so only Training has a route. In a drill (#127) the strip above the pitch is its own
  `pixelScreen` that takes the pitch canvas's scale (`scaleWith`).
- **The fine grid** (ADR-0025): every demo screen draws on a 768 × 432 view, twice as fine as
  the match's, shown at the size the match would have. `backdrop-view.ts` draws the night
  stadium (sky, two floodlight pylons, the stand's roof and crowd, the boards, the pitch in
  perspective); its still parts are drawn once into an image, and each frame adds the
  lights, stars and camera flashes. `logo-view.ts` draws each letter of the logo once
  (`letterMask`: the 8 × 10 design at 6 ×, steps run on the diagonal, other outer corners
  cut) with its face, outline, bevel and block, the block kept out of the counters
  (`letterHoles`), and copies it after that. `ball-view.ts` shades a panelled ball that turns as it
  rolls. The intro's ball comes to rest where the menu keeps it.

### Inside the client

- **A fixed-step loop with an accumulator** (`loop/`): the engine steps at 60 Hz and the
  renderer interpolates the last two states, ≤ 5 steps a frame.
- **Folders:** `loop/` (fixed step, match, bodies), `replay/` (recording, replayer, playback,
  goal replays, viewer, the replay's frame), `input/` (keyboard, I J K L to binary
  angles), `camera/` (view size, lagged follow, clamped), `input/` also the menu keys and the pointer, `sound/` (director, settings, Web
  Audio), `render/` (pixel screen,
  bitmap font, integer scale, sprites, ball, goal, flag, referee, lock ring, kits, markers, red cards, moments, caption, depth, line-ups, radar, subs, replay mark, renderer), `ports.ts`, `index.ts` (`startMatch`, `startReplay`).
- **Pixels:** a 384 × 216 canvas at 5 px per metre, integer-scaled, smoothing off.
  `pixelScreen(host)` (#125) owns that canvas for the match and every demo screen: the view,
  the whole-number upscale, resizing, and `toView` for pointers. With `fine: true` its view
  is twice as fine and still shown at the match's size (ADR-0025; `canvasSize`). It draws text in the game's
  own 5 × 7 bitmap font (`pixel-font.ts`), each glyph cached per colour and size, and shares
  `PALETTE` with the match; the match's own HUD text is still the browser's monospace (#31).
  Players: 13 × 22 px, outlined, cached per kit; plain or striped shirts (stripes 2 px, socks plain); eight directions,
  paced run, kicks, celebrations, throw-ins (held up, then thrown), back numbers; looks by id;
  a leg stretched on a steal or standing tackle, and a fouled player down head first while the
  ball is dead (`tackleWatch` in `moments.ts`, from the events and the steal cooldown, #142);
  keepers apart from both teams and the black referee.
  Over the head (`markers.ts`): the human's magenta arrow, the rival-with-the-ball's red
  one, the energy and power bars, and a booked player's yellow card to the final whistle,
  beside the arrow and under the bars; a test checks the colours stand apart and nothing overlaps (#120).
  The referee's banner (`calls.ts`): a foul, a card or a penalty with who fouled, their team
  and shirt number ("YELLOW CARD · MADRID 9", #143), the stoppage board and a new tactic.
  Ball: 7 × 7 px, rolling panels, heights at 8 px/m; score by minute, each side's red cards
  beside its name, stacked front card leftmost, a new one flashing white for 2 s
  (`red-cards.ts`, #121).
  Possession caption, bottom left (`caption.ts`): the shirt number on a chip in the shirt colour and the
  name in the bitmap font, for whoever has the ball at their feet or in their hands; it slides in for a
  new player, stays 1 s after the ball leaves them, then fades, so a loose ball clears it.
  Goals, flags: depth-sorted (#109).
  Line-ups (`lineup.ts`, pure: each side's rows by line, the lines the engine's
  `formationLines` gives (a 4-2-3-1 has two MF lines), shirts placed on a pitch the home side
  defends from the left, outfield lines spread evenly, the bench wrapped with a `+N` count; `lineup-view.ts`): `drawLineups`
  draws both on any `Paint`, the match's grid or a fine one, so the match (Tab) and the demo's
  screen before kickoff share it. They read a `MatchState` (who plays where, the formation)
  and name players from the sheet. Before kickoff, `kickoffState` asks the engine itself to
  apply a picked tactic to a fresh match, so the screen shows what the match will play, and
  the loop's `kickoffTactic` option sends that tactic before the first tick. The font draws letters without accents (`fontText`).
  Radar (`radar.ts`, #169): the eight attributes from the engine's `attributeProfile` on eight
  axes, 1 at the centre and 99 on the rim, the picked player in yellow and the one under the
  cursor in blue over them.
  Subs screen (`subs.ts`, pure, #170; `subs-view.ts`): the human side's players on the pitch
  and its bench, as they will be once the queued subs are made; I J K L or the arrows move,
  Enter picks who goes off and then who comes on, Esc unpicks and then closes; a pointer
  moves the cursor and a press chooses. The radar compares the player picked with the one
  under the cursor. Sent-off players, bench players who came on and a sixth sub are refused.
  The match loop opens it and plays the queue (below).
- **Input → commands per tick**, for the human's player. I J K
  L send a move when they change or control moves; S sends a switch; F a kick and D a pass
  when let go, with power from how long it was held (full at 0.5 s, a pass 0.8 s; a bar shows it); without the ball F
  tackles and D steals at once. Aftertouch is the
  direction still held just after a kick, never after a pass. Space pauses, showing summary and keys (and Esc or Q to quit, when the host passed `onQuit`; in play the first press pauses). 1–0 set
  our tactic (in drills: Shift, rival's; in watch mode, with no human side, the `coachSide`'s,
  and the pause screen lists only the coach's keys). Tab, a press read once like M, shows both
  line-ups and holds the match still without pausing; Tab, Space or Esc closes them and does
  nothing else. B on the pause screen opens the subs screen for the human's side (#171; not
  in watch mode, nor in drills: `subs: false`): while it is open it alone reads the menu keys
  (`menuKeys`: the arrows or I J K L, Enter, Esc, collected in order since the last read) and
  the pointer (`pointer.ts`: the `PointerSource` port over the renderer's canvas, in view
  pixels by `toView`); Esc with nobody picked goes back to the pause screen, keeping the
  queue. On resuming, the queued subs go to the engine as `substitute` commands with the
  next tick, so a recording has them. The line-ups name a newcomer from the bench and leave
  the bench players who came on off the bench list.
- **Sound** (`sound/`, #27, [ADR-0028](docs/adr/0028-match-sound-from-log-and-state.md)).
  The loop hands every tick to the **sound director** (`soundDirector`), which decides what
  sounds and tells an `AudioOut`; it only reads the state, so the engine and its hash are
  untouched. Three layers: the referee and the crowd's moments from the event log (a foul
  clashes and whistles; a won steal jabs; half and full time blow; the kickoff and a penalty whistle once set; a shot or a
  card gasps; a goal roars, the crowd up for 4 s); the ball from its state tick by tick, since
  the log keeps no touches (a kick when it becomes untouchable, a trap when the last touch
  changes, a bounce, the woodwork or the net from a sharp untouched jolt) and the players
  from theirs (a tackle begun: a slide scrapes, a standing one jabs; a missed steal jabs);
  and the crowd's
  murmur, set each frame from how near either goal the ball is (neutral ground: both ends
  alike), lower when dead, hushed when paused. Each cue has a minimum gap, so a burst of
  steps never stutters. Training has no crowd. `webAudioOut` synthesises it all (square and
  triangle waves, coarse noise; no recordings, P1), resumes on the first key and goes quiet
  in a hidden tab. M, − and + are presses, read once each (− and + by character, so any
  layout works); `settings.ts` steps the volume 0–10 on a squared curve and keeps it in local
  storage (`aftertouch.sound`), parsed at the edge. A meter (`Frame.sound`) shows for 1.5 s.
  `startMatch` takes `sound: false` for a silent match.
  `playWelcome` plays the home screens' welcome tune once (a square lead over a triangle
  bass, on its own context, at the saved volume, waiting for the first key or click); the
  demo starts it with the intro and stops it on leaving the intro and the menu.
- **A recording is the sheet, the seed and the human's commands:** replays, tests, bug reports.
- **Replays re-simulate; they store no pictures** (`replay/`, #30,
  [ADR-0030](docs/adr/0030-replays-re-simulate-from-a-recording.md)). The match loop's
  **recorder** keeps every command it sends to `step`, by tick, and every 20 s of play
  (`CHECKPOINT_TICKS`) a copy of the state with an empty event log and the log's length then
  (about 27 KB; 7 MB for 90 minutes). The engine only appends to the log (the clock counts it
  by position), so restoring a checkpoint rebuilds its log from the match's. The **replayer**
  restores the latest checkpoint at or before a tick, re-runs the ticks between unseen (at
  most 1,200, a few ms) and steps on with the recorded commands, never past the last tick
  recorded; the **playback** adds a camera and a sound director of its own and steps it by
  wall time at a speed. Two uses: after each **goal**, a second after it (the ball is dead),
  the match stands still while the 5 s before it (not before the half's kickoff) and 1 s after
  play again with their sound, marked REPLAY (`Frame.replay`); Space, Enter or Esc skips it;
  not in drills (`goalReplays: false`) nor when a whistle for half or full time came first.
  And the **viewer** (`createReplayViewer`, `startReplay`): the whole recording from its start,
  Space or Enter to stand still, Up and Down for 1, 2 or 4 times, Left and Right from goal to
  goal (5 s before each), Esc back; it shows the tick, for bug reports. The match's state is
  never touched: a replay is another `MatchState` the renderer draws like any other.
- **Menus (pause, tactic, subs) are drawn on the canvas in pixel art**, no HTML overlay
  ([ADR-0009](docs/adr/0009-canvas-menus.md)).
- **The outside world sits behind small interfaces** (`ports.ts`): `Renderer`, `InputSource`,
  `PointerSource`, `WallClock`, `AudioOut`. Its logic is tested with fakes.
- **Training mode: drills** (#84, #124), shipped in the demo
  ([ADR-0024](docs/adr/0024-demo-screens-on-canvas-and-public-training.md)): the engine's
  `training/` holds them as data, places one (`placeDrill`: the clock stopped, so there is
  no time limit and the score bar shows no minute; unlisted players out of play,
  `still` ones without AI, `booked` ones on a yellow, and with `booking` the referee shows a
  yellow for every foul instead of rolling, the state's `drillBooking`, null in a match;
  with `restart: 'throwIn'` the run starts from a throw-in the human takes, set up as the
  referee would, from a ball on the touchline) and
  says how a run ended (`drillEnd`, a foul with its card, once the card has shown for 2 s and
  a sent-off player has walked off), via the public
  `@aftertouch/engine/training`. Only `@aftertouch/client/training` (`startDrill`, frozen at
  the end) may import it; the demo loads it on demand at `#/training`. `testing` entries hold
  only test helpers and the dev-only sprite sheet.
- **The API Futbol Manager uses:**

  ```ts
  playMatch(el: HTMLElement, sheet: MatchSheet): Promise<MatchReport> // resolves at full time
  startMatch(el, sheet, { onFullTime, onQuit?, sound? }): { stop(), loop } // the same, with a handle to stop it;
  //   onQuit lets Esc or Q on the pause screen quit (the demo passes it; the manager need not);
  //   sound: false plays it silent
  simulateMatch(sheet: MatchSheet): MatchReport // the engine, headless
  ```

  "Simulate" calls `simulateMatch`: the same engine as a played match, with a full report
  ([ADR-0008](docs/adr/0008-simulate-with-engine.md)). The rest of the round stays on the
  manager's Poisson resolver.

```mermaid
flowchart LR
  demo --> client
  client --> engine
  engine --> contract
  manager["Futbol Manager"] --> client
  manager --> contract
```

## Data flow

1. Futbol Manager builds a **match sheet**: both teams, the eleven and the bench, formation,
   tactic slider (0–100), every player's eight attributes, the seed, the half length and
   whether the match needs a winner. See [docs/match-contract.md](docs/match-contract.md).
2. The client validates it and starts the engine. The human controls the manager's club,
   the AI the other side; input becomes commands, and the renderer draws the state.
3. The engine maps attributes to physics and AI as written in
   [docs/attribute-mapping.md](docs/attribute-mapping.md). The formation sets each player's
   place; the slider moves the block and sets the press.
4. The clock runs two halves of 2, 3 or 4 real minutes (3 by default). A drawn match
   that needs a winner goes straight to penalties.
5. On the final whistle the engine emits a **match report** (score, events with their match
   minute, minutes played, basic stats), and the manager applies it.

First-release rules: restarts, fouls, cards, penalties, five subs; offside later. Control moves
to a pass's receiver as the ball nears, defending to the carrier's nearest; S cycles those within 25 m, until another touch.

## Build, test, deploy

A pnpm workspace of four packages under `packages/`, with Node and pnpm pinned in `mise.toml`.
Versions are decided only in [docs/stack.md](docs/stack.md). Every package is consumed from
source: nothing is compiled, `noEmit` is on and relative imports carry `.ts`. `pnpm build`
runs Vite on the demo only, into static files for GitHub Pages; packaging for Futbol
Manager comes with #28. `contract` and `engine` have no DOM lib in their tsconfig (P2).
Prettier formats code, not Markdown: prose is wrapped by hand.

### How it's tested

The principles a lint rule can guard (P2, P4, P7, P8, P10, P11) are in `eslint.config.js`, and
`tests/boundaries.test.ts` plants a violation of each to prove the rule still fires.

Vitest, with one named project per package plus `workspace` (repo-level tests in `tests/`,
e.g. that `contract` and `engine` have no runtime dependencies). Tests sit next
to the code, one file per engine module. Two repo-level tests guard the engine whole, through
its facade, on a match a bot plays and records (`tests/support/recorded-match.ts`):

- `tests/engine-replay.test.ts` (P2): the recording replays to the same state hash and match
  report, also from a half-time copy of the state, and the hash is pinned. Engine
  changes change it on purpose: check the report, then update it.
- `tests/engine-heap.test.ts` (P11): after two warm-up matches, a third is stepped in windows
  of 1,000 ticks with a full garbage collection before each; a typical tick must leave under
  800 bytes, no window over 1,024, and a whole match must keep only its event log.

Later: AI-vs-AI harness bands (#5). Locally, `pnpm test -- --run`, never watch mode. CI
runs lint, typecheck, format, build, tests and `pnpm coverage` (per-package floors, ADR-0022)
on every push and PR.

### How it's deployed

A push to `main` that passes every check deploys `packages/demo/dist` to GitHub Pages, served
at `aftertouch.pearpages.com` (a CNAME to `pearpages.github.io`; the custom domain is set in the
repository's Pages settings, so no `CNAME` file). The `deploy` job in `ci.yml` runs only
after `check`, and it alone may write to Pages. Pull requests never deploy.

A release is a version tag: bump `version` in the root `package.json`, add its section to
`CHANGELOG.md`, and push `v<version>`. `release.yml` checks that the tag, the version and the
section agree, then publishes a GitHub Release with that section as its notes.
