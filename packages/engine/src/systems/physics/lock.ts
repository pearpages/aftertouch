import { hasBall } from '../../model/nearest.ts'
import type { MatchState } from '../../model/state.ts'
import { LOCK_BREAK_M, LOCK_M } from '../../model/tuning/physics.ts'

/**
 * Locks defenders on the opposing carrier, once a tick before the players move (#57). A player
 * within `LOCK_M` of an opponent with the ball at their feet locks on, and stays locked until
 * `LOCK_BREAK_M` or the carrier loses the ball. Down, sliding, out of play, or with the ball dead,
 * nobody is locked; nor is a scenario's still player while the AI plays them (#85). A locked player may steal; holding no direction, they shadow the carrier.
 * Allocates nothing (P11).
 */
export function advanceLocks(state: MatchState): void {
  const live = state.clock.phase === 'play' && state.restart.inTicks === 0 && !state.restart.waiting
  const last = state.ball.lastTouch
  const carrier = live && last !== -1 && hasBall(state, last) ? last : -1
  const c = state.players[carrier]
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    const cone = p.still && i !== state.control.player
    if (
      c === undefined ||
      c.side === p.side ||
      p.outOfPlay ||
      cone ||
      p.downTicks > 0 ||
      p.sliding
    ) {
      p.lockedOn = -1
      continue
    }
    const dx = c.x - p.x
    const dy = c.y - p.y
    const within = p.lockedOn === carrier ? LOCK_BREAK_M : LOCK_M
    p.lockedOn = dx * dx + dy * dy <= within * within ? carrier : -1
  }
}
