# 0027. Grace for every ball won from a rival, a touch included

- **Date:** 2026-12-18
- **Status:** Accepted
- **Supersedes:** [ADR-0026](0026-grace-after-winning-the-ball.md)

## Context

[ADR-0026](0026-grace-after-winning-the-ball.md) gave 0.5 s of grace to whoever wins the ball
with a steal or a tackle. A third way to win it was left out: running into the carrier. A rival
within touching reach and nearer the ball than the carrier takes it
([ADR-0016](0016-close-control.md)). Played in the `win-it-back` drill, 3 of 6 runs at the
forward with D held ended the same way: the human took the ball with a touch, before letting D
go; on the next tick, 17 ms later, the forward, locked on them, stole at full force and fouled.
On screen it was one contact while the human was stealing, so it read as the human's foul given
the wrong way ([#144](https://github.com/pearpages/aftertouch/issues/144)). The alternatives were:

- **Keep ADR-0026 as it is.** A touch that wins the ball stays open to the same invisible foul.
- **Grace for every ball won from a rival** (chosen): a steal, a clean tackle, or a touch
  that takes the ball off a rival carrier.

## Decision

- What ADR-0026 decided stands: `graceTicks` = `WON_BALL_GRACE_TICKS` (0.5 s) puts the winner
  out of reach of every steal and tackle, both sides alike, and a dead ball clears it.
- A touch that takes the ball from a rival who had it under close control gives the same
  grace. Picking up a loose ball, receiving a pass, or a block (the ball bouncing off) does not.

## Consequences

+ No foul lands in the same moment as a ball won, however it was won.
− A little less pressure on any player who has just won the ball.
− The recorded match's hash changes again.
