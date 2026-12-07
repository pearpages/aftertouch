import type { Side } from '@aftertouch/contract'
import { angleOf } from '../../math/angle.ts'
import { matchMinute } from '../../model/clock.ts'
import { defendedEnd, type End } from '../../model/ends.ts'
import { emit } from '../../model/events.ts'
import { kickOff } from '../../model/kickoff.ts'
import { nearestTo } from '../../model/nearest.ts'
import {
  GOAL_AREA_DEPTH_M,
  GOAL_HALF_WIDTH_M,
  GOAL_HEIGHT_M,
  PENALTY_SPOT_M,
  PITCH_HALF_LENGTH_M,
  PITCH_HALF_WIDTH_M,
} from '../../model/pitch.ts'
import { awardRestart, keepAway, placeTaker } from '../../model/restart.ts'
import type { MatchState } from '../../model/state.ts'
import { BALL_RADIUS_M } from '../../model/tuning/physics.ts'
import {
  AFTER_GOAL_TICKS,
  AFTER_OUT_TICKS,
  CORNER_INSIDE_M,
  GOAL_KICK_X_M,
  THROW_IN_INSIDE_M,
} from '../../model/tuning/referee.ts'
import { ballOut, LAWS, type Line, type Role } from './laws.ts'

/**
 * The referee, once a tick (#15). While the ball is dead it counts down, then sets the restart
 * up: the ball still on its spot, the taker beside it (`LAWS`), opponents kept away. While the
 * restart waits, only the taker may play the ball, and opponents are kept away until they do.
 * In play it watches the lines: the whole ball over the goal line between the posts and under
 * the bar is a goal (a `goal` event, then the kickoff by the side that conceded); out anywhere
 * else, `BALL_OUT` gives the throw-in, corner (a `corner` event) or goal kick and who takes it.
 */
export function judge(state: MatchState): void {
  const { ball, restart } = state
  if (restart.inTicks > 0) {
    restart.inTicks -= 1
    if (restart.inTicks === 0) setUp(state)
    return
  }
  if (state.clock.phase !== 'play') return
  if (restart.waiting) {
    if (ball.lastTouch === restart.taker) {
      restart.waiting = false
      restart.taker = -1
      return
    }
    restart.waitedTicks += 1
    keepAway(state, other(restart.side), ball.x, ball.y, LAWS[restart.kind].keepAwayM)
    return
  }
  if (Math.abs(ball.y) > PITCH_HALF_LENGTH_M + BALL_RADIUS_M) {
    const end: End = ball.y < 0 ? -1 : 1
    const inGoal = Math.abs(ball.x) < GOAL_HALF_WIDTH_M && ball.z < GOAL_HEIGHT_M
    out(state, inGoal ? 'goal' : 'goalLine', end)
    return
  }
  if (Math.abs(ball.x) > PITCH_HALF_WIDTH_M + BALL_RADIUS_M) {
    out(state, 'touchline', ball.y < 0 ? -1 : 1)
  }
}

/** The ball crossed `line` at (or nearest) `end`: the restart from `BALL_OUT`. */
function out(state: MatchState, line: Line, end: End): void {
  const { ball } = state
  const defenders = sideDefending(state, end)
  const toucher = state.players[ball.lastTouch]
  // Nobody touched it (straight from a restart that was not played): the defenders' ball.
  const lastTouch: Role =
    toucher !== undefined && toucher.side === defenders ? 'defenders' : 'attackers'
  const law = ballOut(line, lastTouch)
  const side = law.takenBy === 'defenders' ? defenders : other(defenders)
  const sx = ball.x < 0 ? -1 : 1
  if (line === 'goal') {
    const scorer = ball.lastTouch
    emit(state, {
      type: 'goal',
      tick: state.tick,
      at: matchMinute(state),
      side: other(defenders),
      scorer,
      ownGoal: toucher !== undefined && toucher.side === defenders,
    })
    awardRestart(state, 'kickoff', side, AFTER_GOAL_TICKS, 0, 0)
  } else if (law.restart === 'throwIn') {
    const y = Math.min(PITCH_HALF_LENGTH_M - 1, Math.max(-PITCH_HALF_LENGTH_M + 1, ball.y))
    awardRestart(
      state,
      'throwIn',
      side,
      AFTER_OUT_TICKS,
      sx * (PITCH_HALF_WIDTH_M - THROW_IN_INSIDE_M),
      y,
    )
  } else if (law.restart === 'corner') {
    emit(state, { type: 'corner', tick: state.tick, at: matchMinute(state), side })
    const x = sx * (PITCH_HALF_WIDTH_M - CORNER_INSIDE_M)
    awardRestart(
      state,
      'corner',
      side,
      AFTER_OUT_TICKS,
      x,
      end * (PITCH_HALF_LENGTH_M - CORNER_INSIDE_M),
    )
  } else {
    const y = end * (PITCH_HALF_LENGTH_M - GOAL_AREA_DEPTH_M)
    awardRestart(state, 'goalKick', side, AFTER_OUT_TICKS, sx * GOAL_KICK_X_M, y)
  }
}

/** The dead ball's pause is over: the ball on its spot, the taker beside it, opponents away. */
function setUp(state: MatchState): void {
  const { ball, restart } = state
  if (restart.kind === 'kickoff') {
    kickOff(state)
    return
  }
  ball.x = restart.x
  ball.y = restart.y
  ball.z = 0
  ball.vx = 0
  ball.vy = 0
  ball.vz = 0
  ball.lastTouch = -1
  ball.untouchableTicks = 0
  ball.aftertouch.ticksLeft = 0
  const side = restart.side
  const taker =
    LAWS[restart.kind].taker === 'keeper'
      ? keeperOf(state, side)
      : nearestTo(state, side, restart.x, restart.y, -1, false)
  placeTaker(state, taker, aim(state))
  keepAway(state, other(side), restart.x, restart.y, LAWS[restart.kind].keepAwayM)
}

/**
 * Where the taker faces at first, so a kick with no aim is sensible: a throw-in into the pitch
 * and a little up it, a corner at the penalty spot, a goal kick straight up the pitch.
 */
function aim(state: MatchState): number {
  const { restart } = state
  const attacks = -defendedEnd(restart.side, state.clock.half)
  if (restart.kind === 'throwIn') return angleOf(-Math.sign(restart.x), attacks * 0.5)
  if (restart.kind === 'corner') {
    const end = Math.sign(restart.y)
    return angleOf(-restart.x, end * (PITCH_HALF_LENGTH_M - PENALTY_SPOT_M) - restart.y)
  }
  return angleOf(0, attacks)
}

function keeperOf(state: MatchState, side: Side): number {
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.side === side && p.position === 'GK') return i
  }
  return nearestTo(state, side, state.restart.x, state.restart.y, -1, false)
}

/** The side defending `end` in this half. */
function sideDefending(state: MatchState, end: End): Side {
  return defendedEnd('home', state.clock.half) === end ? 'home' : 'away'
}

const other = (side: Side): Side => (side === 'home' ? 'away' : 'home')
