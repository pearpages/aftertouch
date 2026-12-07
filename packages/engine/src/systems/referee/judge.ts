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
  AFTER_FOUL_TICKS,
  AFTER_GOAL_TICKS,
  AFTER_OUT_TICKS,
  CORNER_INSIDE_M,
  FREE_KICK_SHOOTS_WITHIN_M,
  GOAL_KICK_X_M,
  THROW_IN_INSIDE_M,
} from '../../model/tuning/referee.ts'
import { ballOut, LAWS, WALL, type Line, type Role } from './laws.ts'

/**
 * The referee, once a tick (#15). While the ball is dead it counts down, then sets the restart
 * up: the ball still on its spot, the taker beside it (`LAWS`), opponents kept away. While the
 * restart waits, only the taker may play the ball, and opponents are kept away until they do.
 * In play it watches the lines: the whole ball over the goal line between the posts and under
 * the bar is a goal (a `goal` event, then the kickoff by the side that conceded); out anywhere
 * else, `BALL_OUT` gives the throw-in, corner (a `corner` event) or goal kick and who takes it.
 * A foul the physics saw gives the other side a free kick where it happened, with a wall of
 * three at the distance when it is within 30 m of the goal.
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
  if (state.foul.by !== -1) {
    freeKickFor(state)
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

/** A foul: a free kick to the other side where it happened, just inside the pitch. */
function freeKickFor(state: MatchState): void {
  const { foul } = state
  const side = other(state.players[foul.by]!.side)
  const x = Math.min(PITCH_HALF_WIDTH_M - 1, Math.max(-PITCH_HALF_WIDTH_M + 1, foul.x))
  const y = Math.min(PITCH_HALF_LENGTH_M - 1, Math.max(-PITCH_HALF_LENGTH_M + 1, foul.y))
  awardRestart(state, 'freeKick', side, AFTER_FOUL_TICKS, x, y)
  foul.by = -1
  foul.on = -1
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
  if (restart.kind === 'freeKick') wall(state)
  keepAway(state, other(side), restart.x, restart.y, LAWS[restart.kind].keepAwayM)
}

/** The wall's slots, chosen afresh for each free kick near goal; reused, so it allocates nothing. */
const WALL_SLOTS: number[] = []

/**
 * Near their goal, the side that fouled puts its outfield players nearest the ball in a wall:
 * side by side, at the distance, on the line from the ball to the middle of their goal.
 */
function wall(state: MatchState): void {
  const { restart } = state
  const defenders = other(restart.side)
  const goalY = defendedEnd(defenders, state.clock.half) * PITCH_HALF_LENGTH_M
  const dx = -restart.x
  const dy = goalY - restart.y
  const toGoal = Math.sqrt(dx * dx + dy * dy)
  if (toGoal > WALL.withinM || toGoal <= LAWS.freeKick.keepAwayM) return
  const ux = dx / toGoal
  const uy = dy / toGoal
  const cx = restart.x + ux * LAWS.freeKick.keepAwayM
  const cy = restart.y + uy * LAWS.freeKick.keepAwayM
  WALL_SLOTS.length = 0
  for (let n = 0; n < WALL.players; n++) {
    const slot = nearestOutfield(state, defenders, restart.x, restart.y)
    if (slot === -1) return
    WALL_SLOTS.push(slot)
    const across = (n - (WALL.players - 1) / 2) * WALL.spacingM
    const p = state.players[slot]!
    p.x = cx - uy * across
    p.y = cy + ux * across
    p.vx = 0
    p.vy = 0
  }
}

/** The outfield player of `side` nearest (x, y) not yet in the wall, or −1. */
function nearestOutfield(state: MatchState, side: Side, x: number, y: number): number {
  let best = -1
  let bestD2 = Infinity
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.side !== side || p.position === 'GK' || WALL_SLOTS.indexOf(i) !== -1) continue
    const d2 = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y)
    if (d2 < bestD2) {
      best = i
      bestD2 = d2
    }
  }
  return best
}

/**
 * Where the taker faces at first, so a kick with no aim is sensible: a throw-in into the pitch
 * and a little up it, a corner at the penalty spot, a free kick within 30 m at goal, a goal
 * kick or any other free kick straight up the pitch.
 */
function aim(state: MatchState): number {
  const { restart } = state
  const attacks = -defendedEnd(restart.side, state.clock.half)
  if (restart.kind === 'throwIn') return angleOf(-Math.sign(restart.x), attacks * 0.5)
  if (restart.kind === 'corner') {
    const end = Math.sign(restart.y)
    return angleOf(-restart.x, end * (PITCH_HALF_LENGTH_M - PENALTY_SPOT_M) - restart.y)
  }
  if (restart.kind === 'freeKick') {
    const goalY = attacks * PITCH_HALF_LENGTH_M
    const toGoal = Math.sqrt(restart.x * restart.x + (goalY - restart.y) * (goalY - restart.y))
    if (toGoal < FREE_KICK_SHOOTS_WITHIN_M) return angleOf(-restart.x, goalY - restart.y)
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
