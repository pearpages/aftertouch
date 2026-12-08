import { PITCH_HALF_LENGTH_M, PITCH_HALF_WIDTH_M, TICKS_PER_SECOND } from '@aftertouch/engine'

/*
 * A dummy referee: drawn only, never in the engine, so they change nothing in the match (P2).
 * They keep a diagonal behind the play: a few metres back from the ball, towards the home
 * goal, and to its left, jogging there at a fixed top speed and always facing the ball.
 */

/** Where the referee stands from the ball, in metres. */
const BEHIND_M = 8
const ASIDE_M = 10
/** Their top speed, metres per tick. */
const SPEED_M_PER_TICK = 6 / TICKS_PER_SECOND
/** A jump in time larger than this (a scenario run again, a new match) puts them back on their spot. */
const SNAP_TICKS = 30

/** The referee as drawn: where, how fast (metres per tick, like a player) and facing what. */
export interface RefereeBody {
  x: number
  y: number
  vx: number
  vy: number
  /** A binary angle, 0–1023, as players face. */
  facing: number
}

/** The spot the referee heads for with the ball at (x, y): behind it and aside, on the pitch. */
export function refereeSpot(ballX: number, ballY: number): { x: number; y: number } {
  const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v))
  return {
    x: clamp(ballX - ASIDE_M, PITCH_HALF_WIDTH_M - 2),
    y: clamp(ballY - BEHIND_M, PITCH_HALF_LENGTH_M - 2),
  }
}

/**
 * A referee that follows the ball. `update` moves them for the time since the last call, `time`
 * being the tick, fractional between two, and returns them.
 *
 * @example const ref = refereeTracker(); ref.update(state.ball.x, state.ball.y, state.tick + alpha)
 */
export function refereeTracker() {
  const body: RefereeBody = { x: 0, y: 0, vx: 0, vy: 0, facing: 256 }
  let last = Number.NaN
  return {
    update(ballX: number, ballY: number, time: number): RefereeBody {
      const spot = refereeSpot(ballX, ballY)
      const elapsed = time - last
      last = time
      if (!(elapsed >= 0 && elapsed <= SNAP_TICKS)) {
        body.x = spot.x
        body.y = spot.y
        body.vx = 0
        body.vy = 0
      } else if (elapsed > 0) {
        const dx = spot.x - body.x
        const dy = spot.y - body.y
        const gap = Math.hypot(dx, dy)
        const step = Math.min(gap, SPEED_M_PER_TICK * elapsed)
        const along = gap === 0 ? 0 : step / gap
        body.x += dx * along
        body.y += dy * along
        body.vx = (dx * along) / elapsed
        body.vy = (dy * along) / elapsed
      }
      const angle = Math.atan2(ballY - body.y, ballX - body.x)
      body.facing = Math.round((angle / (2 * Math.PI)) * 1024) & 1023
      return body
    },
  }
}
