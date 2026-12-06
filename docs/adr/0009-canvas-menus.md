# 0009. In-match menus are drawn on the canvas, not in HTML or React

- **Date:** 2026-12-06
- **Status:** Accepted

## Context

The pause menu (tactic, subs) and the other in-match screens could be drawn on the canvas, or
built as an HTML overlay, perhaps in React like Futbol Manager.

## Decision

They are drawn on the canvas in the game's pixel art, with no React and no HTML overlay. The
client package has no UI framework.

## Consequences

+ One look, true to a 90s game; the manager mounts a single element.
+ The client stays light, with no framework version to keep in step with the manager.
− Focus, keyboard and gamepad navigation, and text layout in three languages are ours to
  write. Keyboard and gamepad navigation was needed anyway.
− Screen readers see nothing inside the canvas; the manager's own screens around the match
  stay accessible.
