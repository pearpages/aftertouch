import { cosOf, sinOf } from '../../math/angle.ts'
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

const LIMIT_X = PITCH_HALF_WIDTH_M + PLAYABLE_MARGIN_M
const LIMIT_Y = PITCH_HALF_LENGTH_M + PLAYABLE_MARGIN_M
/**
 * Rounding slack when a player reaches the velocity they want. Without it, float error can
 * leave a gap a hair over one tick's acceleration, and a stopping player creeps forever.
 */
const ARRIVAL_SLACK_M_PER_TICK = 1e-12
/** A slide keeps this share of its speed each tick (it is down to a third after 0.4 s). */
const SLIDE_KEEP = 0.955

/**
 * Moves every player one tick: velocity turns toward the player's intent (top speed that way,
 * or standing still) by at most their acceleration, then position follows, inside the playable
 * area. A player sprinting with energy left runs 25% faster, spending it; otherwise it
 * refills (#56). A player locked on the carrier and holding no direction shadows them, goal-side (#57).
 * A restart's taker, while it waits, only turns; a sliding player or a diving keeper goes
 * straight on, slowing, and then stays down for a moment. A sent-off player stays where they
 * were parked. Allocates nothing (P11).
 */
export function advancePlayers(state: MatchState): void {
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.sentOff) continue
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
    let targetVx = p.intent === null ? 0 : cosOf(p.intent) * top
    let targetVy = p.intent === null ? 0 : sinOf(p.intent) * top
    const carrier = state.players[p.lockedOn]
    if (p.intent === null && carrier !== undefined) {
      // Locked and holding no direction: shadow the carrier, a step goal-side of them (#57).
      const goalSide = defendedEnd(p.side, state.clock.half) * LOCK_GOAL_SIDE_M
      targetVx = carrier.vx + (carrier.x - p.x) * LOCK_CLOSE_PER_TICK
      targetVy = carrier.vy + (carrier.y + goalSide - p.y) * LOCK_CLOSE_PER_TICK
      const speed = Math.sqrt(targetVx * targetVx + targetVy * targetVy)
      if (speed > top) {
        targetVx = (targetVx * top) / speed
        targetVy = (targetVy * top) / speed
      }
    }
    const dx = targetVx - p.vx
    const dy = targetVy - p.vy
    const gap = Math.sqrt(dx * dx + dy * dy)
    const accel = p.params.accelerationMPerTick2
    if (gap <= accel + ARRIVAL_SLACK_M_PER_TICK) {
      p.vx = targetVx
      p.vy = targetVy
    } else {
      p.vx += (dx / gap) * accel
      p.vy += (dy / gap) * accel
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
