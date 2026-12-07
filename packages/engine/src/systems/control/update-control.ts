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
 * side has a restart, the human takes it (a goal kick is the keeper's, so the AI's). A player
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
  // The human's side has a restart: they take it, unless the taker is the keeper.
  const taker = state.players[restart.taker]
  if (
    restart.waiting &&
    taker !== undefined &&
    taker.side === control.side &&
    taker.position !== 'GK'
  ) {
    control.player = restart.taker
    control.heldTicks = 0
    return
  }
  const toucher = state.players[ball.lastTouch]
  const ours = toucher !== undefined && toucher.side === control.side
  // The keeper is always the AI's: a save of theirs keeps control where it was.
  const receivedBy = ours && toucher.position !== 'GK' ? ball.lastTouch : -1
  if (!ours) control.received = -1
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
