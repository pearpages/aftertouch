# 0013. A rare event may allocate inside step

- **Date:** 2026-12-07
- **Status:** Accepted

## Context

P11 says nothing allocates inside `step`, so the garbage collector never stutters at 60 Hz.
The first event, a goal (#12), must be appended to the event log during `step`, and an event
is an object. The alternative is a fixed-size typed buffer of numbers made at kickoff, with
the report and the client decoding it.

## Decision

Per-tick work still allocates nothing. A rare event (a goal, a card, a substitution, a
restart) may append one plain object to the event log through `emit`. A match has a few dozen
of them, so they cannot cause stutter. P11 is reworded to say so.

`emit` and the event types live in the model (`model/events.ts`), not in an events system as
ADR-0010 listed: every system appends to the log, and systems never import each other (P8).

## Consequences

+ Events stay readable plain data, typed as a union, and the report folds over them directly.
− An event emitted every tick would break the rule's intent without breaking its letter; the
  heap-growth test (#3) is what will catch it.
