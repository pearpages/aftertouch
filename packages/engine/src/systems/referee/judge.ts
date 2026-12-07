import { emit } from '../../model/events.ts'
import {
  GOAL_AREA_DEPTH_M,
  GOAL_HALF_WIDTH_M,
  GOAL_HEIGHT_M,
  PITCH_HALF_LENGTH_M,
  PITCH_HALF_WIDTH_M,
} from '../../model/pitch.ts'
import type { Ball, MatchState, Restart } from '../../model/state.ts'
import { BALL_RADIUS_M } from '../../model/tuning/physics.ts'
import { AFTER_GOAL_TICKS, AFTER_OUT_TICKS, THROW_IN_INSIDE_M } from '../../model/tuning/referee.ts'

/**
 * Watches the lines after the ball has moved. The whole ball over the goal line between the
 * posts and under the bar is a goal: it emits a `goal` event and, after the ball rests in the
 * net, puts it on the centre spot. Out anywhere else, the ball comes back after a short pause:
 * 1 m inside the touchline where it left, or on the goal-area line. Provisional until the
 * laws of the game arrive (#15): no throw-ins, corners or goal kicks yet, and players stay put.
 *
 * Home defends the goal at −y; halves and ends come with the clock (#13).
 */
export function judge(state: MatchState): void {
  const { ball, restart } = state
  if (restart.inTicks > 0) {
    restart.inTicks -= 1
    if (restart.inTicks === 0) place(ball, restart)
    return
  }
  const over = PITCH_HALF_LENGTH_M + BALL_RADIUS_M
  if (Math.abs(ball.y) > over) {
    const end = Math.sign(ball.y)
    if (Math.abs(ball.x) < GOAL_HALF_WIDTH_M && ball.z < GOAL_HEIGHT_M) goal(state, end)
    else deadBall(restart, AFTER_OUT_TICKS, 0, end * (PITCH_HALF_LENGTH_M - GOAL_AREA_DEPTH_M))
    return
  }
  if (Math.abs(ball.x) > PITCH_HALF_WIDTH_M + BALL_RADIUS_M) {
    const x = Math.sign(ball.x) * (PITCH_HALF_WIDTH_M - THROW_IN_INSIDE_M)
    deadBall(restart, AFTER_OUT_TICKS, x, ball.y)
  }
}

function goal(state: MatchState, end: number): void {
  const side = end < 0 ? 'away' : 'home'
  const scorer = state.ball.lastTouch
  const toucher = state.players[scorer]
  emit(state, {
    type: 'goal',
    tick: state.tick,
    side,
    scorer,
    ownGoal: toucher !== undefined && toucher.side !== side,
  })
  deadBall(state.restart, AFTER_GOAL_TICKS, 0, 0)
}

function deadBall(restart: Restart, inTicks: number, x: number, y: number): void {
  restart.inTicks = inTicks
  restart.x = x
  restart.y = y
}

function place(ball: Ball, at: Restart): void {
  ball.x = at.x
  ball.y = at.y
  ball.z = 0
  ball.vx = 0
  ball.vy = 0
  ball.vz = 0
  ball.lastTouch = -1
  ball.untouchableTicks = 0
  ball.aftertouch.ticksLeft = 0
}
