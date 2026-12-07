# 0012. Aftertouch comes from the held direction, behind a strategy

- **Date:** 2026-12-07
- **Status:** Accepted

## Context

Aftertouch is the genre's signature: just after a kick, the player bends the ball, curls it
sideways, lifts it or keeps it low. The engine needs a direction each tick to steer it. It can
come from the move command the kicker is already sending (the arrows or stick still held), or
from a separate `Aftertouch` command, as `architecture.md` first listed. The feel may need
other schemes later (a second stick on a gamepad, touch), so the choice should be cheap to
change.

## Decision

For a short window after a kick (20 ticks), the kicker's held direction steers the ball,
relative to the kick: sideways curls it, against the kick lifts it, with the kick keeps it
low. There is no separate aftertouch command. The source of the direction sits behind an
`AftertouchStrategy` in the physics system (`systems/physics/aftertouch.ts`): plain data with
one `steer(state, kicker)` function that only reads the state. `heldDirection` is the default;
the pipeline picks the strategy in one line. The physics of curl and lift is the same for any
strategy.

## Consequences

+ No extra commands per kick; the AI aftertouches by sending moves, as the human does (P3).
+ Another control scheme is a new strategy and one line in `pipeline/step.ts`, and tests can
  pass their own strategy.
− The kicker runs the way they steer, so curling a shot also turns the player.
− A strategy that needs new input (a separate command) still needs that command added to the
  contract between client and engine.
