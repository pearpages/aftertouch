# 0006. Halves of 2–4 minutes, 3 + 3 by default; first-release rules and controls

- **Date:** 2026-12-06
- **Status:** Accepted

## Context

A manager season has dozens of matches. Two halves of 2 minutes leave too little time for a
tactic to show; two of 4 minutes take more than five hours over a 38-round season. The
classic games had many rules and controls; not all are worth building first.

## Decision

- Half length is set in the manager: 2, 3 or 4 minutes; 3 + 3 by default. The clock shows 90
  match minutes. Stoppages (goals, fouls, injuries, subs) add stoppage time, shown in match
  minutes and rounded like on TV (+1 to +5).
- A drawn match that needs a winner goes straight to penalties, played by the human. No
  extra time.
- First-release rules: throw-ins, corners, goal kicks, fouls and free kicks, yellow and red
  cards, penalties, up to five subs. Offside comes later.
- First-release controls: keyboard and gamepad on the desktop. The controlled player switches
  to the one nearest the ball, with a manual switch when defending. Touch controls come
  later; until then a phone offers only "simulate".
- Vertical pitch, camera following the ball with some lag, a minimap. Web Audio synth sound
  after the first playable match. UI in Catalan, Spanish and English.

## Consequences

+ About seven minutes a match with breaks, and the choice stays the player's.
+ A playable match sooner, without the hardest AI rule (offside).
− Phone players of the manager cannot play matches until touch controls land.
