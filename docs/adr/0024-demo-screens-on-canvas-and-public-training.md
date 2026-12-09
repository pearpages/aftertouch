# 0024. Every demo screen on the canvas, and Training mode shipped through a public entry

- **Date:** 2026-12-09
- **Status:** Proposed

## Context

The demo opened straight into a match. It now gets an intro, a menu and Training mode
(#123): the drills, until now dev-only "scenarios" (#84), played online. Two choices follow.

**How the new screens are drawn.** [ADR-0009](0009-canvas-menus.md) puts the in-match menus
on the canvas, but says nothing of screens outside a match. The alternatives were:

- **HTML and CSS**, as the scenario list and band were. Accessible and quick to lay out, but a
  second look beside the pixel-art match, and the 90s feel is the point of an intro.
- **The canvas, in the game's pixel art** (chosen), drawn with the same palette and scaling as
  the match.

**How the drills reach production.** They came from `@aftertouch/engine/testing` and
`@aftertouch/client/testing`, entries named for tests and left out of the build. The
alternatives were:

- **Keep them in `testing`** and let the build include it. No moves, but a production feature
  would ship from an entry named for tests, beside helpers that should never ship.
- **A public `training` entry** in the engine and the client (chosen); `testing` keeps only
  test helpers and the dev-only sprite sheet.

## Decision

- Every screen of the demo is drawn on the canvas in pixel art: the intro, the menu, the
  Training list and the drill strip above the pitch. ADR-0009 now covers them too. Until
  their issues land, the full-time report (#129) and the drill list and band (#127) stay
  HTML; the dev-only sprite page stays HTML.
- The drills are `@aftertouch/engine/training` and `@aftertouch/client/training`. Only the
  client's `training.ts` may import the engine's; the demo imports the client's. Lint guards
  both (P7).
- "Scenario" is now "drill" everywhere in the code, and the mode is Training. Closed issues
  and accepted ADRs keep their words.

## Consequences

+ One 90s look from the intro to full time; the menus share the match's palette and scaling.
+ What ships comes from an entry named for what it is; `testing` stays out of the build.
+ Futbol Manager can offer the drills later through the same entry, if it wants them.
− Focus, keyboard, mouse and tap handling and text layout on the canvas are ours to write,
  as ADR-0009 already accepted for the match.
− Screen readers see nothing on these screens either.
− The drills build their teams with `@aftertouch/contract/testing`'s builders, which now
  ship in the demo's bundle: small, and pure data, but test code in production.
