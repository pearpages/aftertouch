import { defendedEnd } from './ends.ts'
import type { MatchState } from './state.ts'

/**
 * Lines the match up for a kickoff: every player back on their kickoff spot in their own half
 * (mirrored in the second half, when the ends change), still and facing the other goal; the
 * ball still on the centre spot, nobody on it. Players keep what they were asked to do.
 */
export function kickOff(state: MatchState): void {
  const mirror = state.clock.half === 1 ? 1 : -1
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    p.x = mirror * p.kickoffX
    p.y = mirror * p.kickoffY
    p.vx = 0
    p.vy = 0
    p.facing = defendedEnd(p.side, state.clock.half) === -1 ? 256 : 768
    p.kickPower = -1
  }
  const { ball } = state
  ball.x = 0
  ball.y = 0
  ball.z = 0
  ball.vx = 0
  ball.vy = 0
  ball.vz = 0
  ball.lastTouch = -1
  ball.untouchableTicks = 0
  ball.aftertouch.ticksLeft = 0
}
