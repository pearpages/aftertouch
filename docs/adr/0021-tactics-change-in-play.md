# 0021. Tactics change in play, on ten keys

- **Date:** 2026-12-08
- **Status:** Accepted; its key table and its eight-formation limit superseded by [ADR-0029](0029-4-2-3-1-on-key-5.md)

## Context

The match sheet carries a formation (one of the manager's eight) and a tactic slider, 0–100,
but the slider did nothing (#19), and nothing could change either during a match. The user
wanted ten tactics on the keys 1 to 0, from the most attacking to the most defensive, each a
formation with a behaviour, to try them in a scenario and to change their team's tactic
during a match.

The alternatives were:

- **Ten formations.** The manager has eight; two more would be a contract change (P5) that
  Futbol Manager could not use.
- **Ten slider values on one formation.** Simple, but the shape never changes.
- **A formation and a slider value per key** (chosen). The user chose it. It uses only the
  manager's eight formations, and it is exactly what the report's `tacticChange` event holds.

## Decision

- **The keys** (the client's table), with the slider value and a name:

| Key | Formation | Slider | Name |
|---|---|---|---|
| 1 | 4-2-4 | 100 | All-out attack |
| 2 | 3-4-3 | 90 | Full press |
| 3 | 4-3-3 | 80 | Attacking |
| 4 | 3-5-2 | 70 | High press |
| 5 | 4-4-2 | 55 | Balanced, forward |
| 6 | 4-4-2 | 45 | Balanced, back |
| 7 | 4-5-1 | 30 | Cautious |
| 8 | 5-3-2 | 20 | Mid block |
| 9 | 5-4-1 | 10 | Defensive |
| 0 | 5-4-1 | 0 | Park the bus |

- **The slider** moves the block's line, how far it steps up with the ball, its width when
  defensive, and who presses and where (`docs/attribute-mapping.md`). At 50 it plays as before.
- **A `tactic` command** sets a side's formation and slider. A new formation re-forms the
  team in order: defenders first, each bank from one touchline to the other. Each change is a
  `tacticChange` event in the report, which the contract already has.
- **In a match the keys change the human's own side only**, like a manager on the
  touchline; the match starts on the sheet's tactic. Shift with a key changes the other side
  only where a scenario allows it (`tacticKeys`), and those scenarios start both sides on
  key 5. The AI never sends the command (P3). A pause menu may offer the same later (#22).
- **The screen names each new tactic** in a banner, as it does a card.

## Consequences

+ The manager's tactic now changes how a team plays; the human can change theirs mid-match,
  and a scenario shows each one at a key. Each change is in the report for the manager.
+ No contract change: the report's `tacticChange` event was waiting for it.
− The slider sets no passing directness yet: the AI does not pass in open play.
− Changing the rival's tactic is a dev tool; in a match it would break P3, so it stays in scenarios.
