# 0018. The two nearest team-mates support the ball

- **Date:** 2026-12-08
- **Status:** Accepted
- **Builds on:** [ADR-0017](0017-off-ball-passing-angles.md)

## Context

After a pass, the passer ran up the pitch until they were level with the receiver. They lost
the angle for the return pass, the one-two (#107). Since #77 the block follows the ball's y in
full. When the ball goes up to the receiver, every place in the block goes up with it,
the passer's too. A step of 4 m around that place (ADR-0017) cannot win the angle back,
because the place itself is in the wrong spot.

The alternatives were:

- **The block follows the ball's y only in part.** It keeps triangles, but in a match the
  forward line falls 15 m behind the ball, which undoes #77.
- **The block follows the ball with a lag.** Short passes no longer drag the shape at once.
  After a few seconds the passer still ends up level with the receiver.
- **Support near the ball** (chosen).

## Decision

- **Who supports.** While their side has the ball, the two off-ball outfield team-mates
  nearest it are its support. The carrier, the receiver of a pass, the keeper and still
  players are never support.
- **Where a support stands.** There are 16 spots: 8 m (`SUPPORT_NEAR_M`) or 14 m
  (`SUPPORT_FAR_M`) from the ball, in each of 8 directions. A support takes the spot nearest
  to them that meets both of these:
  - no opponent is within 3 m of its lane from the ball;
  - no other team-mate is within 5 m of the spot (`SUPPORT_APART_M`).

  If no spot qualifies, they fall back to the passing angle of ADR-0017. The spots get the
  same clamps as the block.
- **When they choose.** On the same 0.25 s cadence as ADR-0017, kept in `PlayerBody.spot` (8–23).
  The spot follows the ball between choices.
- **Everyone else** keeps the block and ADR-0017.

## Consequences

+ The carrier always has one or two short options. The passer of a one-two stays where the
  ball can come back.
+ Nearest to themselves keeps a support in their own zone, so the shape holds.
− The two supports leave the block while they support, so the lines thin out around the ball.
− The recorded match changed again (3–0).
