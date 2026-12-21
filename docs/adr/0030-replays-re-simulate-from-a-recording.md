# 0030. Replays re-simulate from a recording

- **Date:** 2026-12-21
- **Status:** Accepted

## Context
#30 asks to watch a match again, and its goals, from a recording; and a replay of each goal
right after it, as on TV, is the same need in small. A replay can be made three ways: keep
what was drawn (each body's position per tick, in the client), re-run the whole match from
the kickoff with the recorded commands, or re-run from copies of the state taken on the way.
The engine is deterministic (P2), and a recording is already the sheet, the seed and the
human's commands.

## Decision
Replays re-simulate on the real engine. The match loop records every command it steps with,
by tick, and every 20 s of play a copy of the state (its event log left out, and rebuilt
from the match's on restoring, since the engine only appends to it). A replay restores the
latest copy at or before the tick it wants and steps on with the recorded commands; the
renderer draws it like any other state, with its own camera and sound.

## Consequences
+ A replay is the match itself, not a picture of it: the renderer, the sound and the score
  bar need no replay mode, and new drawing (#31) shows in replays for free.
+ One mechanism serves the goal replay, the whole-match viewer and bug reports, and seeking
  to any tick costs at most 20 s of engine time (a few ms).
+ A replay that differs from the match is a determinism bug (P2), and tests catch it: a
  replay reaches the match's state hash at any tick.
− The copies cost memory: about 27 KB every 20 s, 7 MB for a 90-minute match.
− Anything that changes the state outside `step` and its commands (a host writing to it) is
  not recorded, and the replay would differ from what was seen.
