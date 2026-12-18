# Style guide

How code is written in Aftertouch. The rules that can break the game are principles
([P8–P11](../principles.md)); this guide holds the rest, and the formatter and linter enforce
what they can. The base is Futbol Manager's, so moving between the two repos changes nothing;
the additions are for a 60 Hz physics engine. Why the engine is shaped this way:
[ADR-0010](adr/0010-layered-deep-modules.md).

## Tools and format

- **Prettier** with Futbol Manager's settings: no semicolons, single quotes, 100 columns. Format
  is not discussed; the tool decides.
- **ESLint** with `typescript-eslint`, plus the boundary and determinism rules the principles
  name.
- **tsconfig** as Futbol Manager's: `strict`, `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `erasableSyntaxOnly` (so no `enum`, no
  `namespace`, no constructor parameter properties). The engine's tsconfig has no DOM lib.
- Relative imports carry `.ts`; never `.js`.
- Dependency versions are exact and decided only in [stack.md](stack.md).

## Names

| Kind | Style | Example |
|---|---|---|
| Files | `kebab-case.ts` | `ball-physics.ts` |
| Types | `PascalCase` | `MatchState`, `PlayerParams` |
| Functions, variables | `camelCase` | `advance`, `nearestToBall` |
| Tuning constants | `SCREAMING_SNAKE` | `BALL_FRICTION_PER_TICK` |
| Test builders | `aThing(overrides)` | `aSheet({ home: aTeam({ tactic: 80 }) })` |

- **Units in the engine** are metres, ticks and binary angles (0–1023, P9). A name carries its
  unit wherever it could be misread: `reachM`, `delayTicks`, `speedMPerTick`, `headingAngle`.
- **No one-letter names.** A variable says what it holds: `player`, not `p`; `keeper`, not `k`;
  `slot`, not `i`. Only coordinates keep their letters (`x`, `y`, `z`).
- Names use the game's terms: *match sheet*, *match report*, *tick*, *stoppage time*,
  *aftertouch*, *restart*.

## Functions and files

- **Public first.** A file opens with what it exports, then the helpers they use, in the order
  you read them. Whoever only uses the module stops after the first screen.
- **Smallest arguments.** A function takes the pieces it uses (the ball, a player, the end
  they defend), `Readonly<…>` where it only reads; the whole `state` only when it needs several
  parts of it. A value it must change travels inside its object, never as a bare number.
- **Positional in the tick, an object elsewhere.** In the engine's tick an object literal is a
  new object per call (P11), so arguments stay positional; give them distinct types where you
  can, so a swap fails to compile. Outside the tick, a function with more than three
  parameters takes one object.
- **Long loops are named steps.** A loop body that does more than one thing calls one
  function per thing (`holdBall`, `diveIfNeeded`). A loop that only picks whom to visit uses a
  model iterator (`forEachKeeper`) with a step written at module level, never a closure in
  the tick.
- **A module is documented three ways.** Its tests have one `describe` per entry point,
  named by behaviour; each entry point's comment says when it runs and what it writes;
  `architecture.md` says who calls it.

## Which style where

| Where | Style |
|---|---|
| `contract`, `engine` model and decisions | Functional: `type` aliases over plain data, free functions, no classes (P10), no mutation |
| `engine` systems' apply functions and physics | Imperative over preallocated buffers; no allocation in the tick (P11) |
| Data: formations, referee transitions, attribute curves, AI roles, tuning | Declarative tables, not branching code |
| `client` | Functions first; a class is fine for a long-lived stateful thing (the renderer, the loop) |

### Engine code

- **Decide, then apply.** A function that decides (is this a foul, which role, where does the
  pass go) is pure and returns a value. One function per system writes state.
- **Discriminated unions** for commands, events and referee phases, with exhaustive `switch`
  ending in `assertNever`.
- **No magic numbers.** Each system has a `tuning.ts`: every constant named, with its unit and
  a comment on why it has that value.
- **"Nobody" is `NO_PLAYER`.** A field or result that holds a player's slot (who touched the
  ball, who fouled, the nearest found) holds `NO_PLAYER` when there is nobody, never a bare
  `-1`. The client and the demo use it too.
- **Vectors as scalars.** Positions and velocities are `x`/`y` (and `z` for the ball) fields,
  and helpers write into an `out` argument, so the tick allocates nothing.
- **Errors.** Validating a match sheet returns a `Result`; it never throws. The engine throws
  only when an invariant breaks, which is a bug.
- **Exports.** Named exports only, no `export default`. One public `index.ts` per package; the
  facade is the engine's only door.

### Client code

- The outside world (canvas, input devices, audio, wall clock) sits behind small interfaces:
  `Renderer`, `InputSource`, `AudioOut`, `WallClock`. Logic takes them as arguments, so tests
  pass fakes.
- **Every string the player sees is a dictionary key**, in Catalan, Spanish and English, with
  the same parameters in each and a test that checks parity. Sentences are whole, never built
  from fragments.
- The demo's little CSS lives in `.css` files with block-element class names. No inline
  styles.

## Comments

Say why, not what. JSDoc on the public API (`playMatch`, `simulateMatch`, the contract types)
and on each module's entry points. A tuning constant always says why it has its value.

## Tests

- Next to the code: `ball-physics.test.ts`; harnesses are `*.harness.test.ts`.
- One shot: `pnpm test -- --run`, never watch mode.
- A test's name states a behaviour (`a ball out over the touchline gives a throw-in to the
  other side`), not a function name.
- Build inputs with builders (`aSheet()`, `aPlayer({ position: 'GK' })`, from `@aftertouch/contract/testing`), not long copied JSON.
- Pure decisions get plain unit tests; whole matches get replay tests (same state hash, same
  report) and harnesses (distribution bands).

## Commits

Conventional Commits with the package as scope: `feat(engine): add throw-ins`,
`fix(client): keep the camera inside the pitch`.
