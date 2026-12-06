# 0007. Deterministic floats, with transcendental Math banned in the engine

- **Date:** 2026-12-06
- **Status:** Accepted

## Context

The engine must give the same match from the same sheet, seed and inputs, on any browser
(ADR-0003). JavaScript numbers are IEEE 754 doubles: `+ − × ÷` and `Math.sqrt` are exactly
specified and give the same bits everywhere, but `Math.sin`, `cos`, `atan2`, `exp`, `pow` and
friends may differ between engines. The alternative, fixed-point integers, is fully safe but
makes every physics formula heavier to write and read.

## Decision

The engine uses floats. Inside it, only `+ − × ÷`, `Math.sqrt`, `Math.abs`, `Math.min`,
`Math.max`, `Math.floor`, `Math.round` and `Math.sign` are allowed. Trigonometry comes from our
own lookup tables in the engine's math module. ESLint bans the rest, and `Math.random`, in the
engine.

## Consequences

+ Physics reads like physics.
+ Replay tests with a state hash catch any slip.
− Angles go through tables, so precision is the table's; fine for a pixel-art game.
