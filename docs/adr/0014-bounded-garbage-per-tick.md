# 0014. A tick may leave a small, capped amount of garbage

- **Date:** 2026-12-07
- **Status:** Superseded by [ADR-0015](0015-garbage-caps-for-a-full-match.md)

## Context

P11 said nothing allocates in `step`, so the garbage collector never stutters at 60 Hz; ADR-0013
let a rare event append to the event log. Writing the heap test (#3) showed two things. Our own
`for…of` loops allocated an iterator every tick until V8 optimised them fully: fixed with index
loops. And V8 (Node 24, Chrome) stores a float written to an object field as a boxed number, in
every tier, so each `ball.x = …` with a new float creates a small object. With the state as
plain objects (P10, ADR-0010), a played match leaves about 130 bytes a tick, about 8 KB a
second: a sub-millisecond collection every few minutes. The alternatives were keeping the hot
numbers in `Float64Array`s (zero garbage, but a new state shape for every system, the client
and the hash), or dropping the heap test.

## Decision

The state stays plain objects. P11 becomes: our code creates no objects, arrays, closures or
iterators per tick (lint bans `for…of` in the tick path), and the garbage a tick leaves is
capped. `tests/engine-heap.test.ts` steps a whole warmed-up match in windows and fails when a
typical tick leaves 160 bytes or more, when any window reaches 256, or when a match keeps more
than its event log. Moving to typed arrays is a spike (#42), to do if a profile shows pauses.

## Consequences

+ The state stays readable, serialisable and hashable as it is.
+ A new object, array or closure per tick fails the heap test; a `for…of` fails the lint.
− A tick is not allocation-free, and the cap is tuned to today's Node (24.16, pinned in
  `mise.toml`); a new V8 may need it re-measured.
