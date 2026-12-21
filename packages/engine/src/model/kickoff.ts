import { defendedEnd, endsMirror } from './ends.ts'
import { nearestTo } from './nearest.ts'
import { CENTRE_CIRCLE_RADIUS_M } from './pitch.ts'
import { keepAway, placeTaker } from './restart.ts'
import { NO_PLAYER, type MatchState } from './state.ts'

/** Where the taker's team-mate waits beside the ball for the first pass, along the halfway line. */
export const KICKOFF_PARTNER_X_M = 4
/** Opponents wait this far from the centre spot: just outside the circle. */
const OUTSIDE_CIRCLE_M = CENTRE_CIRCLE_RADIUS_M + 0.5

/**
 * Lines the match up for a kickoff by `state.restart.side` (#15): every player back on their
 * kickoff spot in their own half (mirrored in the second half, when the ends change), still and
 * facing the other goal; the ball still on the centre spot. The side's two outfield players
 * nearest the centre take it: the taker behind the ball, facing their partner 4 m along the
 * halfway line, so a kick with no aim is the first pass; a side with one outfield player in
 * play (a drill's) kicks off alone, facing up the pitch. The other side waits outside the
 * centre circle. Players keep what they were asked to do. Allocates nothing (P11).
 */
export function kickOff(state: MatchState): void {
  const mirror = endsMirror(state)
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    // A sent-off player stays parked; their team kicks off a man down.
    if (p.outOfPlay) continue
    p.x = mirror * p.kickoffX
    p.y = mirror * p.kickoffY
    p.vx = 0
    p.vy = 0
    p.facing = defendedEnd(state, p.side) === -1 ? 256 : 768
    p.kickPower = -1
    p.kickIsPass = false
  }
  const { ball, restart } = state
  ball.x = 0
  ball.y = 0
  ball.z = 0
  ball.vx = 0
  ball.vy = 0
  ball.vz = 0
  ball.lastTouch = NO_PLAYER
  ball.untouchableTicks = 0
  ball.carrier = NO_PLAYER
  ball.passTo = NO_PLAYER
  ball.hands = NO_PLAYER
  ball.handsTicks = 0
  ball.aftertouch.ticksLeft = 0
  restart.x = 0
  restart.y = 0
  const side = restart.side
  const taker = nearestTo(state, side, 0, 0, NO_PLAYER, false)
  const partner = nearestTo(state, side, 0, 0, taker, false)
  const mate = state.players[partner]
  if (mate === undefined) {
    // A drill's lone player (#85): no partner, so they face the goal they attack.
    if (taker !== NO_PLAYER) placeTaker(state, taker, state.players[taker]!.facing)
  } else {
    mate.x = KICKOFF_PARTNER_X_M
    mate.y = 0
    placeTaker(state, taker, 0)
  }
  keepAway(state, side === 'home' ? 'away' : 'home', 0, 0, OUTSIDE_CIRCLE_M)
}
