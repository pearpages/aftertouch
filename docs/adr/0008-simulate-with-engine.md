# 0008. A simulated match runs on the engine, not on the manager's Poisson resolver

- **Date:** 2026-12-06
- **Status:** Accepted

## Context

The player can choose to simulate their own club's match instead of playing it (ADR-0004).
That result could come from the manager's Poisson resolver, as every other fixture does, or
from Aftertouch's engine running headless, AI against AI.

## Decision

The player's simulated match runs on the engine: the manager calls `simulateMatch(sheet)`. The
rest of the round stays on the Poisson resolver.

## Consequences

+ Played and simulated matches come from one model, so choosing to simulate is not a way to
  pick a better or worse result.
+ A simulated match still gives the full report (scorers, cards, minutes played).
− A headless match costs some milliseconds instead of microseconds; fine for one match a round.
− The engine's balance must stay close to the Poisson model, which the harness tests check.
