# Decisions

Architecture Decision Records for Aftertouch. Each ADR in `docs/adr/` records one choice, its
context and its trade-off. The rules that follow from them are in
[principles.md](principles.md).

New ADR: copy the format below, take the next number, and add a line here. An accepted ADR
is not edited; reversing it means a new ADR whose status says `Supersedes NNNN`, and the old
one's status becomes `Superseded by NNNN`. ADRs are proposed to the user before they are
accepted.

| # | Decision | Status | Date |
|---|---|---|---|
| [0001](docs/adr/0001-project-knowledge-files.md) | Project knowledge lives in principles, architecture, decisions and security; work in GitHub Issues | Accepted | 2026-12-06 |
| [0002](docs/adr/0002-original-game-genre-mechanics.md) | An original game with the genre's mechanics, not a copy of Goal! | Accepted; loose ball superseded by 0016 | 2026-12-06 |
| [0003](docs/adr/0003-stack-canvas-deterministic-engine.md) | TypeScript, Canvas 2D, no engine; a pure deterministic engine at 60 Hz | Accepted | 2026-12-06 |
| [0004](docs/adr/0004-manager-integration-contract.md) | Own repo; Futbol Manager embeds a package through a versioned match sheet and report | Accepted | 2026-12-06 |
| [0005](docs/adr/0005-attributes-and-tactics-drive-play.md) | Attributes and tactics drive play; no difficulty selector | Accepted | 2026-12-06 |
| [0006](docs/adr/0006-match-length-and-first-release-scope.md) | Halves of 2–4 minutes, 3 + 3 by default; first-release rules and controls | Accepted | 2026-12-06 |
| [0007](docs/adr/0007-deterministic-floats.md) | Deterministic floats, with transcendental `Math` banned in the engine | Accepted | 2026-12-06 |
| [0008](docs/adr/0008-simulate-with-engine.md) | A simulated match runs on the engine, not on the manager's Poisson resolver | Accepted | 2026-12-06 |
| [0009](docs/adr/0009-canvas-menus.md) | In-match menus are drawn on the canvas, not in HTML or React | Accepted | 2026-12-06 |
| [0010](docs/adr/0010-layered-deep-modules.md) | A layered engine of deep, segregated systems; functional at the edge, imperative in the hot loop | Accepted | 2026-12-06 |
| [0011](docs/adr/0011-exact-math-helpers.md) | The engine may use every exact Math helper; the lint bans the inexact ones | Accepted | 2026-12-06 |
| [0012](docs/adr/0012-aftertouch-from-held-direction.md) | Aftertouch comes from the held direction, behind a strategy | Accepted | 2026-12-07 |
| [0013](docs/adr/0013-rare-events-may-allocate.md) | A rare event may allocate inside step | Accepted | 2026-12-07 |
| [0014](docs/adr/0014-bounded-garbage-per-tick.md) | A tick may leave a small, capped amount of garbage | Superseded by 0015 | 2026-12-07 |
| [0015](docs/adr/0015-garbage-caps-for-a-full-match.md) | Garbage caps measured for a match the AI plays | Accepted | 2026-12-07 |
| [0016](docs/adr/0016-close-control.md) | Close control: the ball stays at the carrier's feet | Accepted | 2026-12-07 |
| [0017](docs/adr/0017-off-ball-passing-angles.md) | Off the ball: hold the formation, step out of a blocked lane | Accepted | 2026-12-07 |
| [0018](docs/adr/0018-support-around-the-ball.md) | The two nearest team-mates support the ball | Accepted | 2026-12-08 |
| [0019](docs/adr/0019-goal-at-player-scale.md) | A goal at the players' scale | Accepted | 2026-12-08 |
| [0020](docs/adr/0020-force-on-steal-and-tackle.md) | Force on the steal and the tackle | Accepted | 2026-12-08 |
| [0021](docs/adr/0021-tactics-change-in-play.md) | Tactics change in play, on ten keys | Accepted; key table superseded by 0029 | 2026-12-08 |
| [0022](docs/adr/0022-coverage-floors-per-package.md) | Coverage floors per package | Accepted | 2026-12-08 |
| [0023](docs/adr/0023-striped-kits.md) | Striped kits: an optional stripe colour in contract version 2 | Accepted | 2026-12-08 |
| [0024](docs/adr/0024-demo-screens-on-canvas-and-public-training.md) | Every demo screen on the canvas, and Training mode shipped through a public entry | Accepted | 2026-12-09 |
| [0025](docs/adr/0025-fine-grid-for-demo-screens.md) | The demo's screens draw on a grid twice as fine as the match's | Accepted | 2026-12-09 |
| [0026](docs/adr/0026-grace-after-winning-the-ball.md) | Half a second of grace for whoever wins the ball | Superseded by 0027 | 2026-12-18 |
| [0027](docs/adr/0027-grace-for-every-ball-won-from-a-rival.md) | Grace for every ball won from a rival, a touch included | Accepted | 2026-12-18 |
| [0028](docs/adr/0028-match-sound-from-log-and-state.md) | Match sound inferred from the event log and the state, synthesised in the client | Accepted | 2026-12-18 |
| [0029](docs/adr/0029-4-2-3-1-on-key-5.md) | A ninth formation, 4-2-3-1, in contract version 3, on key 5 | Accepted | 2026-12-19 |
| [0030](docs/adr/0030-replays-re-simulate-from-a-recording.md) | Replays re-simulate from a recording: commands and checkpoints, not pictures | Accepted | 2026-12-21 |

## Format

```md
# NNNN. Title

- **Date:** YYYY-MM-DD
- **Status:** Proposed | Accepted | Superseded by NNNN

## Context
What forces the choice.

## Decision
What we do.

## Consequences
What gets better (+) and what it costs (−).
```
