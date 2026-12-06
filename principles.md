# Principles

Every change to this repository, whether code, docs, tests or process, complies with these
rules. When a change would break one, stop and ask the user instead of working around it.
Changing a principle needs the user's agreement and an ADR ([decisions.md](decisions.md)).

Each rule has a **Why** and a **Check**.

## Identity

**P1. Aftertouch borrows the genre's mechanics, never another game's identity.** No name,
logo, sprite, tileset, palette, sound, music, screen layout or level taken or traced from
Kick Off, Goal! or any other game. Art and sound are made for this project.
*Why:* the game must be original to be published ([ADR-0002](docs/adr/0002-original-game-genre-mechanics.md)).
*Check:* No script: review.

## Engine

**P2. The engine is pure and deterministic.** It imports nothing from the client, and its
tsconfig has no DOM lib; it steps at a fixed 60 Hz; randomness comes only from the injected,
seeded PRNG; maths uses only `+ − × ÷`, `Math.sqrt` and the exact helpers listed in ADR-0007,
with trigonometry from our own tables. The same match sheet, seed and commands give the same
match report and the same state hash, bit for bit.
*Why:* headless simulation, replays, tests and "simulate" all depend on it
([ADR-0003](docs/adr/0003-stack-canvas-deterministic-engine.md),
[ADR-0007](docs/adr/0007-deterministic-floats.md),
[ADR-0008](docs/adr/0008-simulate-with-engine.md)).
*Check:* `pnpm typecheck` (the engine's tsconfig has no DOM); the determinism tests in `packages/engine/src/pipeline/step.test.ts`; ESLint bans and a full replay test to come ([#2](https://github.com/pearpages/aftertouch/issues/2), [#3](https://github.com/pearpages/aftertouch/issues/3)).

**P3. The manager decides the teams; the game never adds its own difficulty.** Who plays,
the formation, the tactic and every attribute come from the match sheet. There is no
difficulty selector and no hidden rubber-banding; the AI plays at one level for both sides.
*Why:* the manager is the source of truth, and a "easy" mode would break the league's
balance ([ADR-0005](docs/adr/0005-attributes-and-tactics-drive-play.md)).
*Check:* No script: no code yet; a swapped-sides harness test to come ([#6](https://github.com/pearpages/aftertouch/issues/6)).

**P4. Attributes reach the game only through `docs/attribute-mapping.md`.** A new use of an
attribute is written there first, then coded. In code, only the engine's attributes module
reads raw attributes; everything else reads the `PlayerParams` it derives.
*Why:* it is the contract with the manager's attribute model; tuning it in code alone, or
reading attributes in scattered places, makes the two drift.
*Check:* `tests/engine-attributes.test.ts`; an ESLint import rule to come ([#2](https://github.com/pearpages/aftertouch/issues/2)).

## Contract

**P5. The match sheet and the match report are a versioned contract.** Every change bumps
the version in `docs/match-contract.md`, and the engine refuses a sheet whose version it does
not support.
*Why:* Futbol Manager depends on it and saves careers across versions
([ADR-0004](docs/adr/0004-manager-integration-contract.md)).
*Check:* `packages/contract/src/validate-sheet.test.ts`.

## Structure

**P7. Imports flow only `demo → client → engine → contract`.** Never an import that reverses
or skips a step; `contract` imports nothing. The client reads engine state and sends commands;
it never writes state.
*Why:* keeps the engine headless and the contract light enough for Futbol Manager to import
alone ([ADR-0004](docs/adr/0004-manager-integration-contract.md)).
*Check:* No script: no code yet; ESLint `no-restricted-imports` to come ([#2](https://github.com/pearpages/aftertouch/issues/2)).

**P8. Engine systems never import each other.** Physics, referee, clock, ai, fatigue and
events use only the model and math layers, and talk through the state and the event log.
Imports inside the engine go only downward: math → model → systems → pipeline → facade.
*Why:* keeps each system deep and changeable on its own
([ADR-0010](docs/adr/0010-layered-deep-modules.md)).
*Check:* No script: no code yet; ESLint `no-restricted-imports` per folder to come ([#2](https://github.com/pearpages/aftertouch/issues/2)).

## Engine code

**P9. Engine quantities have fixed units: metres, ticks and binary angles (0–1023).** A name
carries its unit wherever it could be misread (`reachM`, `delayTicks`).
*Why:* physics bugs from mixed units are silent; binary angles index the trig tables directly
([ADR-0007](docs/adr/0007-deterministic-floats.md)).
*Check:* No script: review, as no lint rule can see units.

**P10. `engine` and `contract` hold plain data and free functions: no classes.**
*Why:* the state must stay serialisable, clonable and hashable
([ADR-0010](docs/adr/0010-layered-deep-modules.md)).
*Check:* No script: no code yet; an ESLint `ClassDeclaration` ban to come ([#2](https://github.com/pearpages/aftertouch/issues/2)).

**P11. Nothing allocates inside `step`.** No object or array literals, no `map`/`filter`/
spread in the tick path; write into preallocated buffers.
*Why:* garbage-collector pauses show as stutter at 60 Hz
([ADR-0010](docs/adr/0010-layered-deep-modules.md)).
*Check:* No script: no code yet; a heap-growth test to come ([#3](https://github.com/pearpages/aftertouch/issues/3)).

## Process

**P6. Knowledge lives in its file.** How to work → `AGENTS.md`; rules → here; how it is
built → `architecture.md`; why → an ADR; work → GitHub Issues; risk → `security.md`.
*Why:* a session log in the agent file hides decisions from the next person
([ADR-0001](docs/adr/0001-project-knowledge-files.md)).
*Check:* No script: `/craft:scaffold check` audits it on demand.
