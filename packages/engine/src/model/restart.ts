import type { Side } from '@aftertouch/contract'
import { cosOf, sinOf, type BinaryAngle } from '../math/angle.ts'
import { NO_PLAYER, type MatchState, type RestartKind } from './state.ts'

/**
 * Calls a restart: the ball is dead for `inTicks`, then the referee sets up `kind` for `side`
 * with the ball at (x, y). Used by the referee when the ball goes out or a goal is scored, and
 * by the clock at half-time. Allocates nothing (P11).
 *
 * @example awardRestart(state, 'corner', 'home', 30, 33.5, 52)
 */
export function awardRestart(
  state: MatchState,
  kind: RestartKind,
  side: Side,
  inTicks: number,
  x: number,
  y: number,
): void {
  const restart = state.restart
  restart.inTicks = inTicks
  restart.kind = kind
  restart.side = side
  restart.x = x
  restart.y = y
  restart.waiting = false
  restart.taker = NO_PLAYER
  restart.waitedTicks = 0
}

/**
 * Keeps `side`'s players at least `radiusM` from (x, y): anyone nearer is moved straight out to
 * that distance (one standing right on the spot goes toward +y). Allocates nothing (P11).
 */
export function keepAway(
  state: MatchState,
  side: Side,
  x: number,
  y: number,
  radiusM: number,
): void {
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.side !== side || p.outOfPlay) continue
    let dx = p.x - x
    let dy = p.y - y
    const d2 = dx * dx + dy * dy
    if (d2 >= radiusM * radiusM) continue
    if (d2 === 0) {
      dx = 0
      dy = 1
    } else {
      const d = Math.sqrt(d2)
      dx /= d
      dy /= d
    }
    p.x = x + dx * radiusM
    p.y = y + dy * radiusM
  }
}

/**
 * Makes `slot` the taker: just behind the ball at the restart's spot, facing `facing`, still.
 * The restart then waits for their kick.
 */
export function placeTaker(state: MatchState, slot: number, facing: BinaryAngle): void {
  const p = state.players[slot]!
  const restart = state.restart
  p.x = restart.x - TAKER_BEHIND_M * cosOf(facing)
  p.y = restart.y - TAKER_BEHIND_M * sinOf(facing)
  p.vx = 0
  p.vy = 0
  p.facing = facing
  restart.taker = slot
  restart.waiting = true
  restart.waitedTicks = 0
}

/** How far behind the ball a taker stands: within kicking reach. */
export const TAKER_BEHIND_M = 0.6
