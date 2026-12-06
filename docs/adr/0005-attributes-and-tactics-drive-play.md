# 0005. Attributes and tactics drive play; no difficulty selector

- **Date:** 2026-12-06
- **Status:** Accepted

## Context

The manager's players carry eight attributes (pace, finishing, passing, dribbling, tackling,
heading, keeping, stamina, 1–99) and a team plays a formation with a tactic slider (0–100).
For the manager to matter, those numbers have to be felt on the pitch, and nothing else may
decide how hard a match is.

## Decision

- Each attribute drives physics or AI parameters, used as given with no rescaling, along
  curves tuned so that a 62 against a 93 shows without deciding a match on its own. The
  mapping is specified in `docs/attribute-mapping.md`.
- The formation sets each player's base position, which shifts with the ball. The slider
  moves the whole block (0 = low block, 100 = all-out attack), and sets how direct the AI's
  passing is and how hard it presses, keeping the manager's meaning of split plus tempo.
- Tactic and subs can be changed in a match from the pause menu; the report records them.
- There is no difficulty selector. The AI plays at one level; the teams make the difficulty.

## Consequences

+ The manager is the single source of truth for how strong a side is.
+ A weak club is genuinely harder to win with, which is the manager's whole point.
− Balancing happens in the mapping, and needs harness tests against the manager's model.
