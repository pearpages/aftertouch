import type { Side } from '@aftertouch/contract'
import { throwInHeld } from './restart.ts'
import { NO_PLAYER, type MatchState } from './state.ts'
import { KICK_HEIGHT_M, KICK_REACH_M } from './tuning/physics.ts'

/**
 * The slot of `side`'s player nearest (x, y), or `NO_PLAYER`. Skips the slot `except`
 * (`NO_PLAYER` skips none), the sent off, and the keeper unless `withKeeper`. A tie goes to the
 * lower slot. Allocates nothing (P11).
 *
 * @example nearestTo(state, 'home', state.ball.x, state.ball.y, NO_PLAYER, false)
 */
export function nearestTo(
  state: MatchState,
  side: Side,
  x: number,
  y: number,
  except: number,
  withKeeper: boolean,
): number {
  let best = NO_PLAYER
  let bestD2 = Infinity
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.side !== side || p.outOfPlay || i === except) continue
    if (!withKeeper && p.position === 'GK') continue
    const dx = p.x - x
    const dy = p.y - y
    const d2 = dx * dx + dy * dy
    if (d2 < bestD2) {
      best = i
      bestD2 = d2
    }
  }
  return best
}

/** Distance from slot `i` to (x, y). */
export function distanceTo(state: MatchState, i: number, x: number, y: number): number {
  const p = state.players[i]!
  const dx = p.x - x
  const dy = p.y - y
  return Math.sqrt(dx * dx + dy * dy)
}

/**
 * Whether slot `i` has the ball at their feet, near and low enough to kick it, or in their hands
 * over their head for a throw-in. The client uses it to turn fire into a kick or a throw or,
 * without the ball, a tackle.
 *
 * @example hasBall(state, state.control.player)
 */
export function hasBall(state: MatchState, i: number): boolean {
  const { ball } = state
  if (throwInHeld(state)) return i === state.restart.taker
  return ball.z < KICK_HEIGHT_M && distanceTo(state, i, ball.x, ball.y) <= KICK_REACH_M
}
