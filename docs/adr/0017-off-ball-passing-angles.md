# 0017. Off the ball: hold the formation, step out of a blocked lane

- **Date:** 2026-12-07
- **Status:** Accepted

## Context

In the short-pass scenario the red players left their places and ran toward the touchlines
(#104). An off-ball AI player held their place in the block, which was always their 4-4-2
kickoff spot, carried with the ball. A scenario stands players elsewhere, so they ran off to
spots that had nothing to do with the situation. In a match, too, off-ball players only held
their place: they never moved to give the carrier a pass.

The alternatives were:

- **Anchors only:** a scenario's starting spots become the places in the block, and nothing else changes.
  It fixes the scenario, but team-mates still stand behind a marker.
- **Free support runs:** each off-ball player searches the open pitch for space. The shape breaks up, and the
  search costs more per tick than P11 allows.
- **Anchors and a passing angle near the place** (chosen).

## Decision

- **The place in the block.** It is the player's place in the formation (`kickoffX`,
  `kickoffY`). A scenario sets it from its layout, set back by where the ball starts and the
  attacking push, so that at the start every player's place is where they stand.
- **A passing angle.** While their side has the ball, an off-ball player weighs their place and 8 spots
  4 m around it (`LANE_STEP_M`). A lane is the segment from the ball to a spot.
  - They keep their place if no opponent is within 3 m of its lane (`LANE_CLEAR_M`).
  - Otherwise they take the first spot whose lane is clear, or else the spot with the clearest lane.
  - The spots get the same clamps as the place: touchlines, goal area, and defenders not past halfway.
- **When they choose.** Every 0.25 s (`LANE_EVERY_TICKS`), each slot on its own tick, kept in
  `PlayerBody.spot`. This stops them flickering between spots, and keeps the boxed floats of the
  search within ADR-0015's caps.
- **Same rules for both sides** (P3). The choice is deterministic, with no randomness (P2).

## Consequences

+ Scenarios keep their shape. Team-mates offer a pass instead of hiding behind a marker.
+ The search is local and cheap: 9 lanes against 11 opponents, once every 15 ticks per player.
− A spot 4 m away cannot escape a marker standing near the ball. Real support runs and the tactic slider are still to come (#19).
− Every match plays differently, so the recorded match's hash and score changed.
