# 0010. A layered engine of deep, segregated systems; functional at the edge, imperative in the hot loop

- **Date:** 2026-12-06
- **Status:** Accepted

## Context

The engine needs a structure that keeps rules, physics and AI changeable on their own. Four
pulls meet here: layers, deep modules (a small interface hiding a lot), the single
responsibility principle, and a functional, declarative style. Taken literally they clash: SRP
read as "one function, one file" makes shallow modules, and immutable state means thousands of
new objects a second in a 60 Hz loop.

## Decision

- Five layers inside the engine, importing only downward: math → model → systems → pipeline →
  facade.
- The systems (physics, referee, clock, ai, fatigue, events) are deep modules with one to
  three functions each, and never import each other. They talk only through the state and the
  event log.
- SRP is read per module, as one reason to change.
- Decide, then apply: decisions are pure functions; each system has one function that writes
  state.
- Declarative where it is data: formations, the referee's transition table, the attribute
  curves, the AI roles, tuning.
- Imperative in the hot loop: physics mutates preallocated buffers, with no allocation per
  tick.
- Ports and adapters only in the client (renderer, input, audio, wall clock), where the
  outside world is.

## Consequences

+ A rule, the feel of the ball or the AI can change without touching the others.
+ Decisions are testable as plain functions; the pipeline reads as the order of a tick.
− Systems share the state's shape, so a change to `MatchState` can reach several of them.
− Two styles live side by side; the style guide says which applies where.
