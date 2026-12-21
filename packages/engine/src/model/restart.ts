import type { Side } from '@aftertouch/contract'
import { cosOf, sinOf, type BinaryAngle } from '../math/angle.ts'
import { NO_PLAYER, type MatchState, type RestartKind } from './state.ts'
import { THROW_HOLD_HEIGHT_M } from './tuning/physics.ts'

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
 * At a throw-in they stand on the spot with the ball in their hands, over their head. The
 * restart then waits for their kick or throw.
 */
export function placeTaker(state: MatchState, slot: number, facing: BinaryAngle): void {
  const p = state.players[slot]!
  const restart = state.restart
  const behindM = restart.kind === 'throwIn' ? 0 : TAKER_BEHIND_M
  p.x = restart.x - behindM * cosOf(facing)
  p.y = restart.y - behindM * sinOf(facing)
  p.vx = 0
  p.vy = 0
  p.facing = facing
  restart.taker = slot
  restart.waiting = true
  restart.waitedTicks = 0
  if (restart.kind === 'throwIn') holdThrowIn(state)
}

/** How far behind the ball a taker stands: within kicking reach. */
export const TAKER_BEHIND_M = 0.6

/** Whether a throw-in's taker still holds the ball over their head, not yet thrown. */
export function throwInHeld(state: MatchState): boolean {
  const { restart } = state
  return (
    restart.kind === 'throwIn' &&
    restart.waiting &&
    restart.inTicks === 0 &&
    state.ball.lastTouch === NO_PLAYER
  )
}

/** Keeps a throw-in's ball in its taker's hands, over their head and still. Allocates nothing (P11). */
export function holdThrowIn(state: MatchState): void {
  const { ball } = state
  const p = state.players[state.restart.taker]!
  ball.x = p.x
  ball.y = p.y
  ball.z = THROW_HOLD_HEIGHT_M
  ball.vx = 0
  ball.vy = 0
  ball.vz = 0
}
