import type { Side } from '@aftertouch/contract'
import { distanceTo, hasBall, nearestTo } from '../../model/nearest.ts'
import { NO_HOLD, type MatchState } from '../../model/state.ts'
import { RECEIVE_WITHIN_M, SWITCH_AROUND_M, SWITCH_MARGIN_M } from '../../model/tuning/ai.ts'
import { NO_PLAYER } from '../../model/state.ts'

/**
 * Picks the player the human controls, before the AI decides for the rest (ADR-0006). A
 * team-mate who receives the ball takes control at once, and a pass hands it over as the ball
 * nears them (#75): to its receiver within 5 m; into space, to its runner at once (#92). Defending, control follows the outfield player nearest the rival with the ball (or the
 * loose ball), when they are 1 m nearer than the controlled one, so it does not flicker. A switch command moves it round the outfield players within 25 m of the ball, nearest first: to the next one farther than the controlled one, and past the last back to the nearest; control stays there until
 * someone else touches the ball; when attacking too (#55), but never off the player with the ball at their feet. When the human's
 * side has a restart, the human takes it, a goal kick with the keeper. The keeper is the
 * human's too once they win the ball (#59) or catch it (#45), to play it out like anyone, and
 * the AI's again the moment the other side has it; a parry stays the AI's. A player
 * sent off hands control to the team-mate nearest the ball. A match with no human changes
 * nothing.
 */
export function updateControl(state: MatchState): void {
  const control = state.control
  if (control.side === 'none') return
  const before = control.player
  pickControlled(state)
  // The player left behind drops the human's last move, so they do not run on by themselves:
  // the AI, or nothing for a drill's still player, decides for them from now on.
  const left = state.players[before]
  if (left !== undefined && control.player !== before) {
    left.intent = null
    left.sprinting = false
  }
}

function pickControlled(state: MatchState): void {
  const control = state.control
  if (control.side === 'none') return
  const requested = control.switchRequested
  control.switchRequested = false
  const { ball, restart } = state
  if (state.players[control.player]?.outOfPlay === true) {
    // Sent off: control goes at once to the team-mate nearest the ball.
    control.player = nearestTo(state, control.side, ball.x, ball.y, NO_PLAYER, false)
    control.heldTouch = NO_HOLD
  }
  // The human's side has a restart: they take it, a goal kick with the keeper (#59).
  const taker = state.players[restart.taker]
  if (restart.waiting && taker !== undefined && taker.side === control.side) {
    control.player = restart.taker
    control.heldTouch = NO_HOLD
    return
  }
  const toucher = state.players[ball.lastTouch]
  const ours = toucher !== undefined && toucher.side === control.side
  // A team-mate's touch takes control; the keeper's only once they have it, a catch too, not a
  // parry (#59, #45).
  const receivedBy =
    ours && (toucher.position !== 'GK' || ball.carrier === ball.lastTouch)
      ? ball.lastTouch
      : NO_PLAYER
  if (!ours) control.received = NO_PLAYER
  if (!ours && state.players[control.player]?.position === 'GK') {
    // The side lost the ball: the keeper goes back to the AI, to guard the goal (#59).
    const outfield = nearestTo(state, control.side, ball.x, ball.y, NO_PLAYER, false)
    if (outfield !== NO_PLAYER) control.player = outfield
    control.heldTouch = NO_HOLD
  }
  // A switch, defending or attacking (#55); never off the player with the ball at their feet.
  if (requested && !(ours && hasBall(state, control.player))) {
    const next = nextAround(state, control.side, control.player)
    if (next !== NO_PLAYER) control.player = next
    control.heldTouch = ball.lastTouch
    control.received = receivedBy
    return
  }
  if (receivedBy !== NO_PLAYER && receivedBy !== control.received) {
    control.player = receivedBy
    control.received = receivedBy
    control.heldTouch = NO_HOLD
    return
  }
  // A switch holds until someone else touches the ball: the human's choice is not undone.
  if (control.heldTouch !== NO_HOLD) {
    if (ball.lastTouch === control.heldTouch) return
    control.heldTouch = NO_HOLD
  }
  if (ours) {
    // The side has the ball. On its way, a pass hands control to who it is for, or into space
    // to the team-mate nearest it, once it is within RECEIVE_WITHIN_M of them (#75).
    if (ball.carrier !== NO_PLAYER) return
    // Into space, its runner takes control at once (#92), to be steered onto it.
    if (ball.passIntoSpace && ball.passTo !== NO_PLAYER) {
      control.player = ball.passTo
      return
    }
    const to =
      ball.passTo !== NO_PLAYER
        ? ball.passTo
        : nearestTo(state, control.side, ball.x, ball.y, NO_PLAYER, false)
    const receiver = state.players[to]
    if (receiver === undefined || receiver.position === 'GK' || to === control.player) return
    if (distanceTo(state, to, ball.x, ball.y) < RECEIVE_WITHIN_M) control.player = to
    return
  }
  // Defending: the player nearest the rival with the ball, or the loose ball (#75).
  const rival = state.players[ball.carrier]
  const x = rival !== undefined && rival.side !== control.side ? rival.x : ball.x
  const y = rival !== undefined && rival.side !== control.side ? rival.y : ball.y
  const nearest = nearestTo(state, control.side, x, y, NO_PLAYER, false)
  if (nearest === NO_PLAYER || nearest === control.player) return
  const gain = distanceTo(state, control.player, x, y) - distanceTo(state, nearest, x, y)
  if (gain > SWITCH_MARGIN_M) control.player = nearest
}

/**
 * The next player a switch goes to: of `side`'s outfield players within SWITCH_AROUND_M of the
 * ball, the nearest one farther from it than `current` (a tie goes by slot); past the farthest,
 * the nearest of all but `current`. So pressing switch goes round everyone near the ball, not
 * back and forth between two. Allocates nothing (P11).
 */
function nextAround(state: MatchState, side: Side, current: number): number {
  const { ball } = state
  const cur = state.players[current]
  const curD2 = cur === undefined ? -1 : d2(cur.x - ball.x, cur.y - ball.y)
  const around2 = SWITCH_AROUND_M * SWITCH_AROUND_M
  let best = NO_PLAYER
  let bestD2 = Infinity
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.side !== side || p.outOfPlay || p.position === 'GK' || i === current) continue
    const pd2 = d2(p.x - ball.x, p.y - ball.y)
    if (pd2 > around2) continue
    const farther = pd2 > curD2 || (pd2 === curD2 && i > current)
    if (farther && pd2 < bestD2) {
      best = i
      bestD2 = pd2
    }
  }
  if (best !== NO_PLAYER) return best
  return nearestTo(state, side, ball.x, ball.y, current, false)
}

const d2 = (dx: number, dy: number): number => dx * dx + dy * dy
