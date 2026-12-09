# 0025. The demo's screens draw on a grid twice as fine as the match's

- **Date:** 2026-12-09
- **Status:** Accepted

## Context

Every demo screen ([ADR-0024](0024-demo-screens-on-canvas-and-public-training.md)) drew on
the match's 384 × 216 view, scaled up by a whole number. At the usual scale of 2, each art
pixel is a 2 × 2 block of screen pixels. Good for the match's sprites, but the intro's logo
and ball looked crude, and the 5 × 7 font could be no smaller than a quarter of the strip
above a drill. The alternatives were:

- **Keep the 384 grid** and draw better art within it. No new code, but the size of a pixel,
  not the drawing, is what made the art and the text coarse.
- **A 768 × 432 grid for the screens** (chosen), shown at the same size on screen: half-size
  pixels, so finer art and text half as tall where wanted. The match keeps its own grid.
- **Smooth vector art and a web font.** As sharp as the screen allows, but no longer pixel
  art, so a second look beside the match.

## Decision

- `pixelScreen` takes `fine: true`: its view is 768 × 432 (or the size given, in fine
  pixels), copied onto a canvas exactly the size a 384 × 216 screen would have. At an even
  scale every fine pixel is a whole number of screen pixels; at an odd one some are a
  pixel wider.
- Every demo screen is fine: the intro, the menu, the Training list, the drill strip and
  the report. The match and its pause screen stay on the 384 grid.

## Consequences

+ The intro and menu can carry detailed art (the stadium, a shaded ball, a bevelled logo),
  and secondary text can be half the size.
+ Screens keep the match's size on screen, so moving between them doesn't jump.
− Two pixel sizes are on screen at once in a drill: the strip's and the pitch's.
− At an odd scale (1 or 3), fine pixels are uneven; at scale 1, below 768 screen pixels
  wide, the finest text is hard to read.
− The art costs about 6 KB of JavaScript: the demo's built JS budget for #123 rises from
  110 KB to 120 KB (110.8 KB when accepted).
