# 0003. TypeScript, Canvas 2D, no engine; a pure deterministic engine at 60 Hz

- **Date:** 2026-12-06
- **Status:** Accepted

## Context

The alternatives were a game engine (Phaser, PixiJS) or a hand-written Canvas 2D renderer. The
game is 2D, low resolution and has few sprites. Futbol Manager needs to simulate a match
without drawing it ("simulate instead", balance harnesses), and replays and tests need the
same match from the same inputs.

## Decision

- TypeScript, Canvas 2D drawn by hand, no game engine. Toolchain as in Futbol Manager: mise,
  pnpm workspace, Vite, Vitest.
- The engine is a pure package, separate from rendering, input and audio. It steps at a fixed
  60 Hz and takes randomness only from an injected seeded PRNG, so the same match sheet, seed
  and input stream give the same match.
- The renderer draws at a low fixed resolution, scaled by whole numbers so the pixel art stays
  sharp.

## Consequences

+ Headless simulation, replay tests and harnesses run on the real engine.
+ No engine dependency to learn, update or ship.
− Camera, sprites, input and the game loop are ours to write.
− Determinism forbids `Math.random`, wall-clock time and floating-point shortcuts that differ
  between runs inside the engine.
