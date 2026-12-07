import { cosOf, sinOf } from '../../math/angle.ts'
import { PITCH_HALF_LENGTH_M, PITCH_HALF_WIDTH_M, PLAYABLE_MARGIN_M } from '../../model/pitch.ts'
import type { MatchState } from '../../model/state.ts'

const LIMIT_X = PITCH_HALF_WIDTH_M + PLAYABLE_MARGIN_M
const LIMIT_Y = PITCH_HALF_LENGTH_M + PLAYABLE_MARGIN_M
/**
 * Rounding slack when a player reaches the velocity they want. Without it, float error can
 * leave a gap a hair over one tick's acceleration, and a stopping player creeps forever.
 */
const ARRIVAL_SLACK_M_PER_TICK = 1e-12

/**
 * Moves every player one tick: velocity turns toward the player's intent (top speed that way,
 * or standing still) by at most their acceleration, then position follows, inside the playable
 * area. A restart's taker, while it waits, only turns. Allocates nothing (P11).
 */
export function advancePlayers(state: MatchState): void {
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (state.restart.waiting && i === state.restart.taker) {
      // A taker waiting to restart turns on the spot, and does not run.
      if (p.vx !== 0) p.vx = 0
      if (p.vy !== 0) p.vy = 0
      if (p.intent !== null) p.facing = p.intent
      continue
    }
    const top = p.params.topSpeedMPerTick
    const targetVx = p.intent === null ? 0 : cosOf(p.intent) * top
    const targetVy = p.intent === null ? 0 : sinOf(p.intent) * top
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
