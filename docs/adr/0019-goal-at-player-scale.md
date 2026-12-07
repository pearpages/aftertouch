# 0019. A goal at the players' scale

- **Date:** 2026-12-08
- **Status:** Accepted

## Context

The goal was drawn as a thin rectangle at the Laws of the Game's size: 7.32 m, 37 px at 5 px
a metre. The players are 13 × 22 px sprites, some 2.5 times life size, so a goal barely three
players wide looked tiny (#109). A pixel-art goal also needs a height: heights were drawn at
5 px a metre, which put the bar at 12 px, below a player's shoulders.

The alternatives were:

- **Draw it taller, keep the Laws' width.** Nothing changes in play, but the goal still looks
  small next to the players.
- **Draw it wider than the engine's goal.** What you see would no longer be what scores.
- **A bigger goal in the engine too** (chosen). The user chose it.

## Decision

- **The goal's size.** The posts are 14.64 m apart, twice the Laws' width. The bar is
  3.66 m up and the net 3 m deep, 1.5 times life size. The pitch and its markings keep the
  Laws' sizes. The goal area stays 5.5 m from each post.
- **The keepers scale with it,** so the score stays about what it was. In 20 AI-only matches
  there were 49 goals, against 38 before:
  - dive speed is 18 m/s, a dive of about 5.2 m;
  - dive reach is 1.4–2.8 m by `keeping`, twice what it was;
  - hands reach up to 3 m.
- **The client draws heights at 8 px a metre**, the ball's included, so a ball at the bar's
  height meets the bar.
- **The pixel art:** the posts and bar are 2 px thick, with a see-through net of a 3 px mesh.
  The net and the frame are drawn among the bodies by depth. The camera shows 10 m past each
  goal line, room for the top net.

## Consequences

+ The goal reads as a goal, in proportion to the players. What is drawn is exactly what scores.
+ Every proportion in and around the goal stays as it was.
− It is not a regulation goal, and a scaled-up keeper is less true to life.
− `keeping` now covers a wider range of reach, which changes how much the attribute matters.
