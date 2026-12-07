import { distanceTo, hasBall, nearestTo } from '../../model/nearest.ts'
import type { MatchState } from '../../model/state.ts'
import { SWITCH_HOLD_TICKS, SWITCH_MARGIN_M } from '../../model/tuning/ai.ts'

/**
 * Picks the player the human controls, before the AI decides for the rest (ADR-0006). A
 * team-mate who receives the ball takes control at once. Otherwise control follows the
 * outfield player nearest the ball, when they are 3 m nearer than the controlled one, so it
 * does not flicker; while the side has the ball, control stays put until a team-mate receives
 * it. A switch command moves it to the next one nearest the ball, and control stays there for
 * a second; when attacking too (#55), but never off the player with the ball at their feet. When the human's
 * side has a restart, the human takes it, a goal kick with the keeper. The keeper is the
 * human's too once they win the ball (#59), to play it out like anyone, and the AI's again
 * the moment the other side has it (a save at a penalty stays the AI's: the keeper is not the
 * taker). A player
 * sent off hands control to the team-mate nearest the ball. A match with no human changes
 * nothing.
 */
export function updateControl(state: MatchState): void {
  const control = state.control
  if (control.side === 'none') return
  const requested = control.switchRequested
  control.switchRequested = false
  const { ball, restart } = state
  if (state.players[control.player]?.sentOff === true) {
    // Sent off: control goes at once to the team-mate nearest the ball.
    control.player = nearestTo(state, control.side, ball.x, ball.y, -1, false)
    control.heldTicks = 0
  }
  // The human's side has a restart: they take it, a goal kick with the keeper (#59).
  const taker = state.players[restart.taker]
  if (restart.waiting && taker !== undefined && taker.side === control.side) {
    control.player = restart.taker
    control.heldTicks = 0
    return
  }
  const toucher = state.players[ball.lastTouch]
  const ours = toucher !== undefined && toucher.side === control.side
  // A team-mate's touch takes control, the keeper's too (#59).
  const receivedBy = ours ? ball.lastTouch : -1
  if (!ours) control.received = -1
  if (!ours && state.players[control.player]?.position === 'GK') {
    // The side lost the ball: the keeper goes back to the AI, to guard the goal (#59).
    const outfield = nearestTo(state, control.side, ball.x, ball.y, -1, false)
    if (outfield !== -1) control.player = outfield
    control.heldTicks = 0
  }
  // A switch, defending or attacking (#55); never off the player with the ball at their feet.
  if (requested && !(ours && hasBall(state, control.player))) {
    const next = nearestTo(state, control.side, ball.x, ball.y, control.player, false)
    if (next !== -1) control.player = next
    control.heldTicks = SWITCH_HOLD_TICKS
    control.received = receivedBy
    return
  }
  if (receivedBy !== -1 && receivedBy !== control.received) {
    control.player = receivedBy
    control.received = receivedBy
    control.heldTicks = 0
    return
  }
  if (ours) {
    // The side has the ball: control stays put until a team-mate receives it.
    if (control.heldTicks > 0) control.heldTicks -= 1
    return
  }
  if (control.heldTicks > 0) {
    control.heldTicks -= 1
    return
  }
  const nearest = nearestTo(state, control.side, ball.x, ball.y, -1, false)
  if (nearest === -1 || nearest === control.player) return
  const gain =
    distanceTo(state, control.player, ball.x, ball.y) - distanceTo(state, nearest, ball.x, ball.y)
  if (gain > SWITCH_MARGIN_M) control.player = nearest
}
