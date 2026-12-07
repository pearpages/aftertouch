# 0015. Garbage caps measured for a match the AI plays

- **Date:** 2026-12-07
- **Status:** Accepted
- **Supersedes:** [ADR-0014](0014-bounded-garbage-per-tick.md)

## Context

ADR-0014 let a tick leave a little garbage (V8 boxes every float written to an object field)
and capped it at 160 bytes for a typical tick and 256 for the worst window of 1,000 ticks.
Those numbers were measured when only the two humans' players moved. With AI v0 (#14) about
20 players run at once, and every position and velocity they write is boxed. Our own code's
share was cut first: the AI's command list was emptied with `length = 0`, which drops the
array's storage every tick (216 bytes); a counted buffer leaves 64. What remains is the boxed
floats: a typical tick of the recorded match leaves about 590 bytes and the worst window about
650, roughly 35 KB a second, a sub-millisecond young-generation collection every half minute
or so. The alternatives were caps measured for a full match, or moving the hot numbers into
typed arrays now (#42), a new state shape for every system, the client and the hash.

## Decision

The state stays plain objects, and P11 is unchanged: our code creates no objects, arrays,
closures or iterators per tick. `tests/engine-heap.test.ts` now fails when a typical tick
leaves 800 bytes or more, or any window reaches 1,024, measured on a match where the bot plays
the human and the AI plays everyone else. A whole match still keeps only its event log. Typed
arrays stay a spike (#42), to do if a profile shows pauses.

## Consequences

+ The heap test still catches what it was for: a new object, array or closure per tick for
  each of 22 players adds hundreds of bytes and fails it.
− The caps are about five times looser, so a single small allocation per tick (around 20
  bytes) no longer fails on its own.
− They are tuned to Node 24.16 and to how many players run; a new V8, or an AI that runs more
  players, may need them re-measured.
