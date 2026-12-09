import { angleOf, cosOf, sinOf } from '../../math/angle.ts'
import { PITCH_HALF_LENGTH_M, PITCH_HALF_WIDTH_M, PLAYABLE_MARGIN_M } from '../../model/pitch.ts'
import type { MatchState, PlayerBody } from '../../model/state.ts'
import { defendedEnd } from '../../model/ends.ts'
import {
  ENERGY_REFILL_PER_TICK,
  LOCK_CLOSE_PER_TICK,
  LOCK_GOAL_SIDE_M,
  SLIDE_DOWN_TICKS,
  SPRINT_BOOST,
  SPRINT_RESUME_ENERGY,
} from '../../model/tuning/physics.ts'
import { SENT_OFF_BEYOND_M, WALK_OFF_M_PER_TICK } from '../../model/tuning/referee.ts'

const LIMIT_X = PITCH_HALF_WIDTH_M + PLAYABLE_MARGIN_M
const LIMIT_Y = PITCH_HALF_LENGTH_M + PLAYABLE_MARGIN_M
/** A sent-off player walks this far from the centre line, a metre past the playable area. */
const WALK_OFF_TO_M = LIMIT_X + 1
/** A slide keeps this share of its speed each tick (it is down to a third after 0.4 s). */
const SLIDE_KEEP = 0.955

/**
 * Moves every player one tick, then position follows, inside the playable area. Players are
 * not cars (#67): they run the way they intend at once, at the speed they had, gaining their
 * acceleration a tick up to top speed, and with no intent they stop dead. A player sprinting with energy left runs 25% faster, spending it; otherwise it
 * refills (#56). A player locked on the carrier and holding no direction shadows them, goal-side (#57);
 * the runner of a pass into space, holding no direction, runs onto it (#92).
 * A restart's taker, while it waits, only turns; a sliding player or a diving keeper goes
 * straight on, slowing, and then stays down for a moment. A sent-off player walks off to the
 * nearest touchline, then stays where they are parked. Allocates nothing (P11).
 */
export function advancePlayers(state: MatchState): void {
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.outOfPlay) {
      if (p.walkingOff) walkOff(p)
      continue
    }
    if (state.restart.waiting && i === state.restart.taker) {
      // A taker waiting to restart turns on the spot, and does not run.
      if (p.vx !== 0) p.vx = 0
      if (p.vy !== 0) p.vy = 0
      if (p.intent !== null) p.facing = p.intent
      continue
    }
    if (p.downTicks > 0) {
      // Down after a slide: no running until they are up.
      p.downTicks -= 1
      if (p.vx !== 0) p.vx = 0
      if (p.vy !== 0) p.vy = 0
      continue
    }
    if (p.sliding || p.diveTicks > 0) {
      // A slide or a dive goes straight on the way it started, slowing; the intent waits.
      p.vx *= SLIDE_KEEP
      p.vy *= SLIDE_KEEP
      p.x = Math.min(LIMIT_X, Math.max(-LIMIT_X, p.x + p.vx))
      p.y = Math.min(LIMIT_Y, Math.max(-LIMIT_Y, p.y + p.vy))
      if (p.diveTicks > 0) {
        // A keeper's dive ends on the ground.
        p.diveTicks -= 1
        if (p.diveTicks === 0) p.downTicks = SLIDE_DOWN_TICKS
      }
      continue
    }
    const top = p.params.topSpeedMPerTick * spend(p)
    const carrier = state.players[p.lockedOn]
    if (p.intent !== null) {
      // A direction is taken at once, at the speed they had; only speed builds up, by pace.
      const speed = Math.min(
        top,
        Math.sqrt(p.vx * p.vx + p.vy * p.vy) + p.params.accelerationMPerTick2,
      )
      p.vx = cosOf(p.intent) * speed
      p.vy = sinOf(p.intent) * speed
    } else if (carrier !== undefined) {
      // Locked and holding no direction: shadow the carrier, a step goal-side of them (#57).
      const goalSide = defendedEnd(state, p.side) * LOCK_GOAL_SIDE_M
      let vx = carrier.vx + (carrier.x - p.x) * LOCK_CLOSE_PER_TICK
      let vy = carrier.vy + (carrier.y + goalSide - p.y) * LOCK_CLOSE_PER_TICK
      const speed = Math.sqrt(vx * vx + vy * vy)
      if (speed > top) {
        vx = (vx * top) / speed
        vy = (vy * top) / speed
      }
      p.vx = vx
      p.vy = vy
    } else if (i === state.ball.passTo && state.ball.passIntoSpace) {
      // The runner of a pass into space, holding no direction, runs onto it (#92): where the
      // ball will be by the time they could get to where it is now.
      const { ball } = state
      const dx = ball.x - p.x
      const dy = ball.y - p.y
      const ahead = Math.sqrt(dx * dx + dy * dy) / top
      const to = angleOf(dx + ball.vx * ahead, dy + ball.vy * ahead)
      const speed = Math.min(
        top,
        Math.sqrt(p.vx * p.vx + p.vy * p.vy) + p.params.accelerationMPerTick2,
      )
      p.vx = cosOf(to) * speed
      p.vy = sinOf(to) * speed
      p.facing = to
    } else {
      // No direction: they stop dead (#67).
      if (p.vx !== 0) p.vx = 0
      if (p.vy !== 0) p.vy = 0
    }
    p.x = Math.min(LIMIT_X, Math.max(-LIMIT_X, p.x + p.vx))
    p.y = Math.min(LIMIT_Y, Math.max(-LIMIT_Y, p.y + p.vy))
    if (p.intent !== null) p.facing = p.intent
  }
}

/**
 * Spends or refills a player's sprint energy for this tick (#56), and returns their top-speed
 * factor: `SPRINT_BOOST` while sprinting on the move with energy (once empty, only from
 * `SPRINT_RESUME_ENERGY`), else 1.
 */
function spend(p: PlayerBody): number {
  const wants = p.sprinting && p.intent !== null
  const can = p.energy > 0 && (p.boosting || p.energy >= SPRINT_RESUME_ENERGY)
  p.boosting = wants && can
  if (p.boosting) {
    p.energy = Math.max(0, p.energy - p.params.sprintDrainPerTick)
    return SPRINT_BOOST
  }
  const refill = p.intent === null ? ENERGY_REFILL_PER_TICK.standing : ENERGY_REFILL_PER_TICK.moving
  if (p.energy < 1) p.energy = Math.min(1, p.energy + refill)
  return 1
}

/**
 * A sent-off player's walk off (#17): a tick straight towards the nearest touchline at
 * walking pace, then, once past the playable area, parked beyond it like before.
 */
function walkOff(p: PlayerBody): void {
  const out = p.x >= 0 ? 1 : -1
  if (out * p.x + WALK_OFF_M_PER_TICK >= WALK_OFF_TO_M) {
    p.walkingOff = false
    p.x = -(PITCH_HALF_WIDTH_M + SENT_OFF_BEYOND_M)
    p.y = 0
    p.vx = 0
    p.vy = 0
    return
  }
  p.vx = out * WALK_OFF_M_PER_TICK
  if (p.vy !== 0) p.vy = 0
  p.x += p.vx
}
