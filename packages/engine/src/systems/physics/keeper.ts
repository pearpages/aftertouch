import { nextFloat } from '../../math/rng.ts'
import { defendedEnd } from '../../model/ends.ts'
import { GOAL_HALF_WIDTH_M, inPenaltyArea, PITCH_HALF_LENGTH_M } from '../../model/pitch.ts'
import { NO_PLAYER, type MatchState } from '../../model/state.ts'
import {
  CATCH_BELOW_M_PER_TICK,
  CATCH_HALF_AT_M_PER_TICK,
  DIVE_HEIGHT_M,
  DIVE_SPEED_M_PER_TICK,
  DIVE_TICKS,
  DIVE_WITHIN_TICKS,
  HANDS_MAX_TICKS,
  HANDS_RELEASE_POWER,
  KICK_CLEAR_TICKS,
  PARRY_KEEP,
  PARRY_OUT,
  PARRY_SIDE,
  SHOT_READ_M_PER_TICK,
  SHOT_READ_WIDE_M,
} from '../../model/tuning/physics.ts'

/** Facing up the pitch (+y) and down it (−y), in binary angles. */
const UP = 256
const DOWN = 768

/**
 * The keepers' reflexes (#45), before the players move. A keeper reads a rival's ball coming at
 * the goal they defend; after their reaction time (`keeping`), once it will reach them within
 * `DIVE_WITHIN_TICKS` and they could not take it standing, they dive toward where it will
 * reach them. The dive is always this reflex, whoever controls the keeper; a drill's still
 * keeper never dives (#85). A keeper holding the
 * ball counts the ticks, and past `HANDS_MAX_TICKS` kicks it long up the pitch. Allocates
 * nothing (P11).
 */
export function advanceKeepers(state: MatchState): void {
  const { ball } = state
  const live = state.restart.inTicks === 0 && state.clock.phase === 'play' && !state.restart.waiting
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.position !== 'GK' || p.outOfPlay) continue
    const defends = defendedEnd(state, p.side)
    if (ball.hands === i) {
      p.readTicks = 0
      ball.handsTicks += 1
      if (ball.handsTicks >= HANDS_MAX_TICKS) {
        p.facing = defends < 0 ? UP : DOWN
        p.kickPower = HANDS_RELEASE_POWER
        p.kickIsPass = false
      }
      continue
    }
    const shooter = state.players[ball.lastTouch]
    const ticksToLine = (defends * PITCH_HALF_LENGTH_M - ball.y) / ball.vy
    const onTarget =
      live &&
      shooter !== undefined &&
      shooter.side !== p.side &&
      ball.vy * defends > SHOT_READ_M_PER_TICK &&
      Math.abs(ball.x + ball.vx * ticksToLine) <= GOAL_HALF_WIDTH_M + SHOT_READ_WIDE_M
    if (!onTarget || p.still || p.diveTicks > 0 || p.downTicks > 0 || p.sliding) {
      p.readTicks = 0
      continue
    }
    p.readTicks += 1
    const ticks = (p.y - ball.y) / ball.vy
    if (p.readTicks < p.params.reactionTicks || ticks <= 0 || ticks > DIVE_WITHIN_TICKS) continue
    const gap = ball.x + ball.vx * ticks - p.x
    if (Math.abs(gap) <= p.params.diveReachM) continue
    p.vx = gap > 0 ? DIVE_SPEED_M_PER_TICK : -DIVE_SPEED_M_PER_TICK
    p.vy = 0
    p.diveTicks = DIVE_TICKS
    p.readTicks = 0
  }
}

/**
 * Keeper `k`'s hands (#45), each substep of the ball's flight. A rival's ball in their own box,
 * below `DIVE_HEIGHT_M`, coming within their dive reach, standing or diving, is theirs: a slow
 * one they did not dive for is always caught; otherwise it is caught on the roll of their catch
 * chance, scaled down to half as its pace rises to `CATCH_HALF_AT_M_PER_TICK`, and parried out
 * to the side at `PARRY_KEEP` of its pace if not. A caught ball stays in their hands.
 */
export function keeperHands(state: MatchState, k: number): void {
  const { ball } = state
  const p = state.players[k]!
  if (ball.hands !== NO_PLAYER || p.outOfPlay || p.downTicks > 0 || p.sliding) return
  if (ball.z >= DIVE_HEIGHT_M) return
  const shooter = state.players[ball.lastTouch]
  if (shooter === undefined || shooter.side === p.side) return
  const defends = defendedEnd(state, p.side)
  if (!inPenaltyArea(ball.x, ball.y, defends)) return
  const dx = p.x - ball.x
  const dy = p.y - ball.y
  const reach = p.params.diveReachM
  if (dx * dx + dy * dy > reach * reach || ball.vx * dx + ball.vy * dy <= 0) return
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy)
  const diving = p.diveTicks > 0
  let caught = !diving && speed < CATCH_BELOW_M_PER_TICK
  if (!caught) {
    const over = Math.min(
      1,
      Math.max(
        0,
        (speed - CATCH_BELOW_M_PER_TICK) / (CATCH_HALF_AT_M_PER_TICK - CATCH_BELOW_M_PER_TICK),
      ),
    )
    caught = nextFloat(state.rng) < p.params.catchChance * (1 - 0.5 * over)
  }
  ball.lastTouch = k
  ball.carrier = NO_PLAYER
  ball.passTo = NO_PLAYER
  ball.aftertouch.ticksLeft = 0
  ball.vz = 0
  if (caught) {
    ball.x = p.x
    ball.y = p.y
    ball.z = 0
    ball.vx = 0
    ball.vy = 0
    ball.hands = k
    ball.handsTicks = 0
    ball.carrier = k
    ball.untouchableTicks = 0
    return
  }
  const side = diving ? (p.vx >= 0 ? 1 : -1) : ball.x >= p.x ? 1 : -1
  const out = PARRY_KEEP * speed
  ball.vx = side * PARRY_SIDE * out
  ball.vy = -defends * PARRY_OUT * out
  ball.untouchableTicks = KICK_CLEAR_TICKS
}
