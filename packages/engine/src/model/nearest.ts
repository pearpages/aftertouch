import type { Side } from '@aftertouch/contract'
import type { MatchState } from './state.ts'

/**
 * The slot of `side`'s player nearest (x, y), or −1. Skips the slot `except` (−1 skips none),
 * and the keeper unless `withKeeper`. A tie goes to the lower slot. Allocates nothing (P11).
 *
 * @example nearestTo(state, 'home', state.ball.x, state.ball.y, -1, false)
 */
export function nearestTo(
  state: MatchState,
  side: Side,
  x: number,
  y: number,
  except: number,
  withKeeper: boolean,
): number {
  let best = -1
  let bestD2 = Infinity
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.side !== side || i === except || (!withKeeper && p.position === 'GK')) continue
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
