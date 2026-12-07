# Architecture

How Aftertouch is built. It explains *how* things work. The rules that follow from it are in
[principles.md](principles.md), the reasons for each choice in
[decisions.md](decisions.md), the security surface in [security.md](security.md), and open
work in [GitHub Issues](https://github.com/pearpages/aftertouch/issues). When code and this file
disagree, the code is right and this file is a bug.

**Status:** designed, no code yet. This file describes the agreed design; each section
becomes a description of the code as it lands.

## Shape

A browser game in TypeScript, drawn on a Canvas 2D with no game engine, built with Vite into
static files. It ships two ways:

- a **standalone demo** served from GitHub Pages at `aftertouch.pearpages.com`, for
  friendlies between two sample teams;
- a **package** that Futbol Manager imports: a pure engine plus a mountable player that takes
  a match sheet and resolves to a match report.

No backend. The toolchain mirrors Futbol Manager's: mise pins Node and pnpm, a pnpm workspace,
Vitest.

## Modules

The core idea: **the engine is a pure function, `step(state, commands)`, that advances one
tick.** Everything around it (the human, the AI, the screen, the sound, the report) either
sends it commands or reads its state.

Planned workspace packages. Imports flow only `demo → client → engine → contract`; Futbol
Manager imports `client` and `contract`. An ESLint `no-restricted-imports` rule enforces the
direction.

| Package | Owns | Constraint |
|---|---|---|
| contract | The match sheet and match report types, their version, `validateSheet`, and builders for tests (`@aftertouch/contract/testing`) | No dependencies |
| engine | Simulation, rules, AI, clock, the event log and the report | Its tsconfig has no DOM lib, so it cannot touch the browser |
| client | Game loop, renderer, camera, input, menus, sound, i18n | Reads engine state; never writes it |
| demo | The standalone friendlies site | Mounts the client with two sample sheets and shows the match report at full time. In `pnpm dev`, `window.aftertouch` holds the running match, for the console |

### Inside the engine

Five layers. Imports go only downward, and modules within the systems layer never import
each other (P8, [ADR-0010](docs/adr/0010-layered-deep-modules.md)):

```
4  facade     createMatch · step · simulateMatch · buildReport   ← all the client sees
3  pipeline   step: the ordered list of systems in one tick (thin on purpose)
2  systems    physics · referee · clock · ai · fatigue   (never import each other)
1  model      state (types + pure queries), params (from attributes), events, tuning
0  math       vectors, binary angles, trig tables, seeded PRNG
```

Folders in `packages/engine/src/`: `math/` (layer 0), `model/` (1), `systems/<system>/` (2),
`pipeline/` (3) and `index.ts` (the facade).

| Layer | Module | Owns | Interface |
|---|---|---|---|
| 4 | facade | The engine's public API | `createMatch(sheet)`, `step(state, commands)`, `hashState(state)`, `buildReport(state)`, `matchMinute(state)`; later `simulateMatch(sheet)` |
| 3 | pipeline | The order of systems in one tick: commands → control → AI → fatigue (to come) → physics → referee → clock | One function, no logic; picks the aftertouch strategy and the AI |
| 2 | physics | Integration, contacts, possession, ball height and aftertouch. Each player's params live on their body in the state | `advancePlayers(state)`, `advanceBall(state, aftertouch)` |
| 2 | referee | The rules as a declarative transition table: in play, throw-in, corner, goal kick, free kick, penalty, half-time, shoot-out; fouls and cards. Today: goals and provisional restarts | `judge(state)` |
| 2 | clock | Counts the half's time and possession, announces stoppage time, blows for half-time (2 s break, ends changed, kickoff) and full time | `advanceClock(state)` |
| 2 | control | Which player the human controls | `updateControl(state)` |
| 2 | ai | The commands for every player the human does not control | `decide(state, out)` |
| 2 | fatigue | Stamina drain and its effect on params | `drain(state, params)` |
| 1 | state | `MatchState`: plain, serialisable, clonable, hashable; pure queries over it (`nearestTo`) | Types and read-only queries |
| 1 | attributes | The **only** reader of raw attributes: a declarative curve table → `PlayerParams` at kickoff | `toParams(player)` |
| 1 | events | The event log's types and the one way to append to it, used by every system | `emit(state, event)` |
| 1 | tuning | Named constants with unit and reason, one file per system (`model/tuning/`) | Constants |
| 1 | formations | Each formation as a table of base positions | Data |
| 1 | clock, ends, kickoff | The clock's state and `matchMinute`; which end a side defends in a half; lining up for a kickoff | `matchMinute(state)`, `defendedEnd(side, half)`, `kickOff(state)` |
| 1 | report | Folds the event log into a `MatchReport` | `buildReport(state)` |
| 0 | math | Vectors as scalars, binary angles (0–1023), trig tables, sfc32 | Pure functions |

**How the layers stay deep and separate.** Each system hides a lot behind one to three
functions; the pipeline is the one shallow module, and it is a readable list, not a place for
logic. SRP is applied per module, as one reason to change: the laws of the game → referee, the
feel of the ball → physics, how the AI plays → ai, the contract → contract and attributes.

**Functional core, imperative where it is hot.**

- **Functional at the edge:** `step` is deterministic, `simulateMatch` is a pure function of
  the sheet, and the report is a fold over the event log.
- **Decide, then apply:** the logic that thinks (AI scoring, is this tackle a foul, where does
  this pass go) is pure functions that change nothing and are tested without a match. Each
  system has one function that writes state.
- **Declarative where it is data:** formations, the referee's transitions, the attribute
  curves, the AI roles and every tuning constant are tables.
- **Imperative in the hot loop:** physics writes into the state in place, with no new
  objects, `map`/`filter` or `for…of` per tick. V8 boxes each float written to an object
  field, so a tick still leaves about 600 bytes of garbage, capped by a test
  ([ADR-0015](docs/adr/0015-garbage-caps-for-a-full-match.md); typed arrays would make it zero, #42).

There are no ports or adapters inside the engine: it has no outside world.

- **One command type** for both the human and the AI: `Move`, `Kick` and the human's
  `Switch`; `ChangeTactic` and `Substitute` to come. The AI sends only moves and kicks, from a
  reused buffer (P3, P11).
- **The ball.** A kick goes the way the kicker faces, with power 0–1 from the command: a
  tap rolls along the ground, a full kick rises. For 20 ticks after it, aftertouch steers the
  ball from the kicker's held direction ([ADR-0012](docs/adr/0012-aftertouch-from-held-direction.md)).
  Running onto the ball pushes it ahead by the player's dribble push; standing traps it. The
  last player to touch it is on the ball, for the scorer. Posts and bar bounce it; the net
  absorbs it. Until the referee's laws (#15), a goal rests the ball in the net for 1.5 s and
  both sides line up for the kickoff, and a ball out comes back after 0.5 s just inside the line.
- **The clock** ([ADR-0006](docs/adr/0006-match-length-and-first-release-scope.md)). A half of
  2, 3 or 4 real minutes is 45 match minutes (160, 240 or 320 ticks each). Minutes read as on
  TV: 1′ to 45′, then 45+1. The time the ball rests in the net after goals becomes stoppage
  time, rounded up to whole minutes, at most +5; a ball out of play does not count. At
  half-time the ends change: home defends −y in the first half and +y in the second. Once
  the clock shows full time, nobody can play the ball.
- **Report stats.** A kick is a shot when it heads for the goal the kicker attacks from within
  35 m and its straight line passes within 6 m of the posts; on target between them (curl and
  height are not counted). Possession is the ticks of live play each side was last to touch
  the ball. Assists, penalties, cards, subs, corners and fouls are not in it yet.
- **The state is mutated inside `step`, but stays plain data.** Mutating in place is simpler
  and faster than a new state each tick, and plain data can still be cloned and hashed.
- **Attributes are read once.** Only the attributes module imports raw attributes (P4, lint).
- **AI v0**: the player nearest the ball chases it (on the human's side, the human), dribbles
  at goal and shoots from 25 m; the others hold their kickoff spot, shifted with the ball; the
  keeper keeps the line and meets shots. A team brain from the tactic comes with #16.
- **The event log is the source of truth** for the report, the sound and the on-screen
  score; none of them reads the state to guess what happened.
- **Floats, kept deterministic** ([ADR-0007](docs/adr/0007-deterministic-floats.md),
  [ADR-0011](docs/adr/0011-exact-math-helpers.md)): `+ − × ÷` and the exact `Math` helpers
  only. Every inexact `Math` function, `Math.random`, `Date` and `performance` are banned in
  the engine by lint (tests excepted); trig comes from our own tables.

### Inside the client

- **A fixed-step loop with an accumulator** (`loop/`): the engine steps at 60 Hz and the
  renderer interpolates between the last two states, so a 120 Hz screen does not speed the
  game up. A frame runs at most 5 steps, so a stalled tab slows the match instead of
  spiralling.
- **Folders:** `loop/` (fixed step, match loop), `input/` (keyboard, arrows to binary
  angles), `camera/` (view size, lagged follow clamped to the pitch), `render/` (integer
  scale, canvas renderer), `ports.ts` (the interfaces) and `index.ts` (`startMatch`).
- **Pixels:** everything is drawn on a 384 × 216 canvas at 5 px per metre (a 76.8 × 43.2 m
  view), then copied onto the visible canvas at the largest whole-number scale that fits,
  smoothing off. Placeholder shapes in kit colours until the pixel art (#31). The camera
  follows the ball; the score on screen is counted from the event log, beside the match minute
  (HT and FT at the breaks, with a banner).
- **Input → commands per tick**, for the player the engine says the human controls. The
  arrows send a move when they change or control moves; Shift sends a switch; fire sends a kick
  when let go, with power from how long it was held (full at 0.5 s). Aftertouch is the arrow
  direction still held just after the kick.
- **A recording is the sheet, the seed and the human's commands.** It gives replays, replay
  tests and reproducible bug reports.
- **Menus (pause, tactic, subs) are drawn on the canvas in pixel art**, with no React or HTML
  overlay ([ADR-0009](docs/adr/0009-canvas-menus.md)). Focus and keyboard/gamepad navigation
  are ours to write.
- **The outside world sits behind small interfaces** (`ports.ts`): `Renderer`, `InputSource`
  and `WallClock` today, `AudioOut` with sound. The client's own logic (the loop, menus, player switching) is tested with
  fakes, without a browser.
- **The API Futbol Manager uses:**

  ```ts
  playMatch(el: HTMLElement, sheet: MatchSheet): Promise<MatchReport> // resolves at full time
  startMatch(el, sheet, { onFullTime }): { stop(), loop } // the same, with a handle to stop it
  simulateMatch(sheet: MatchSheet): MatchReport // the engine, headless
  ```

  When the player chooses "simulate", the manager calls `simulateMatch`, so a simulated match
  comes from the same engine as a played one, with a full report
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
2. The client validates it and starts the engine. The human controls the manager's club;
   the AI controls the other side. Each frame, input becomes engine commands; the engine
   steps at 60 Hz and the renderer draws its state.
3. The engine maps attributes to physics and AI as written in
   [docs/attribute-mapping.md](docs/attribute-mapping.md). The formation sets each player's
   base position; the slider moves the block, and sets how direct the AI is and how hard it
   presses.
4. The match clock shows 90 real minutes compressed into two halves of 2, 3 or 4 minutes
   (3 + 3 by default). Stoppages (goals, fouls, injuries, subs) add stoppage time, shown in
   match minutes and rounded like on TV (+1 to +5). A drawn match that needs a winner goes
   straight to penalties.
5. On the final whistle the engine emits a **match report**: score, events with their match
   minute (goals with scorer and assist, cards, injuries, subs, tactic changes), minutes
   played per player and basic stats. The manager applies it.

Rules in the first release: throw-ins, corners, goal kicks, fouls and free kicks, yellow and
red cards, penalties and up to five subs. Offside comes later. The controlled player switches
automatically to the one nearest the ball or the team-mate who receives it,
with a button to switch by hand when defending.

## Build, test, deploy

A pnpm workspace of four packages under `packages/`, with Node and pnpm pinned in `mise.toml`.
Versions are decided only in [docs/stack.md](docs/stack.md). Every package is consumed from
source: nothing is compiled, `noEmit` is on and relative imports carry `.ts`. `pnpm build`
runs Vite on the demo only, into static files for GitHub Pages; packaging the library for
Futbol Manager comes with the integration (#28). `contract` and `engine` have no DOM lib in
their tsconfig (P2). Prettier formats code, not Markdown: prose is wrapped by hand. CI is #7.

### How it's tested

The principles a lint rule can guard (P2, P4, P7, P8, P10, P11) are in `eslint.config.js`, and
`tests/boundaries.test.ts` plants a violation of each to prove the rule still fires.

Vitest, with one named project per package plus `workspace` (repo-level tests in `tests/`,
such as the check that `contract` and `engine` have no runtime dependencies). Tests sit next
to the code, one file per engine module. Two repo-level tests guard the engine whole, through
its facade, on a match a simple bot plays and records (`tests/support/recorded-match.ts`):

- `tests/engine-replay.test.ts` (P2): the recording replays to the same state hash and match
  report, also from a copy of the state taken at half-time, and the hash is pinned. A change
  to how the engine plays changes it on purpose: check the report, then update it.
- `tests/engine-heap.test.ts` (P11): after two warm-up matches, a third is stepped in windows
  of 1,000 ticks with a full garbage collection before each; a typical tick must leave under
  800 bytes, no window over 1,024, and a whole match must keep only its event log.

The plan from here: harness tests that
simulate many AI-vs-AI matches headless and assert distribution bands (goals per match,
stronger side's win rate) against the manager's model. One command, run once:
`pnpm test -- --run`, never watch mode.
