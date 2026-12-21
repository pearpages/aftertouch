# 0026. Half a second of grace for whoever wins the ball

- **Date:** 2026-12-18
- **Status:** Superseded by [ADR-0027](0027-grace-for-every-ball-won-from-a-rival.md)

## Context

A steal leaves the ball 0.4 m beyond the stealer, and the player robbed is still beside them
and locks on at once. The AI steals at full force ([ADR-0020](0020-force-on-steal-and-tackle.md)),
and a full-force steal fouls one time in twenty. Measured over 60 matches, 7 of the 8 rival
fouls within 2 s of a human's won steal came on the very next tick, 17 ms later. On screen that
is a single contact, the human's, yet the referee rightly gives the free kick to them: players
read it as their own foul given the wrong way ([#144](https://github.com/pearpages/aftertouch/issues/144)).
The alternatives were:

- **Leave it.** The engine is right, but a foul nobody can see is no rule a player can learn.
- **Only the player who lost the ball waits** (0.5 s with no steal or tackle). Closer to real
  football, but a team-mate of theirs nearby could still foul on the next tick.
- **Grace for the winner** (chosen): for 0.5 s after winning the ball with a steal or a
  tackle, nobody can steal from them, tackle them, or tackle the ball off them.

## Decision

- Winning the ball with a steal or a clean tackle gives the winner `graceTicks` =
  `WON_BALL_GRACE_TICKS` (30, 0.5 s), counted down once a tick.
- While it lasts, the winner is out of reach of every steal and tackle: a steal on them is no
  try (no roll, no cooldown), a tackle neither fouls them nor takes the ball while they were the
  last to touch it, and no tackle starts for want of them as the opponent near.
- Both sides alike (P3). A dead ball clears it.

## Consequences

+ A won ball is the winner's for a moment: no invisible foul right after a steal.
+ One number to tune, in the physics tuning.
− Less pressure on whoever just won the ball; drills that win it back are a little easier.
− A new field in the state, so the recorded match's hash changes.
