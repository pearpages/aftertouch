import type { Side } from '@aftertouch/contract'
import { angleOf } from '../../math/angle.ts'
import { nextFloat } from '../../math/rng.ts'
import { matchMinute } from '../../model/clock.ts'
import { defendedEnd, type End } from '../../model/ends.ts'
import { emit } from '../../model/events.ts'
import { kickOff } from '../../model/kickoff.ts'
import { nearestTo } from '../../model/nearest.ts'
import {
  GOAL_AREA_DEPTH_M,
  GOAL_HALF_WIDTH_M,
  GOAL_HEIGHT_M,
  inPenaltyArea,
  PENALTY_AREA_DEPTH_M,
  PENALTY_AREA_HALF_WIDTH_M,
  PENALTY_SPOT_M,
  PITCH_HALF_LENGTH_M,
  PITCH_HALF_WIDTH_M,
} from '../../model/pitch.ts'
import { awardRestart, keepAway, placeTaker } from '../../model/restart.ts'
import { NO_PLAYER, type MatchState, type PlayerBody } from '../../model/state.ts'
import { BALL_RADIUS_M } from '../../model/tuning/physics.ts'
import {
  AFTER_FOUL_TICKS,
  AFTER_GOAL_TICKS,
  AFTER_OUT_TICKS,
  AFTER_PENALTY_TICKS,
  CORNER_INSIDE_M,
  FREE_KICK_SHOOTS_WITHIN_M,
  GOAL_KICK_X_M,
  PENALTY_KEEPER_OFF_LINE_M,
  PENALTY_WAIT_OUTSIDE_M,
  THROW_IN_INSIDE_M,
} from '../../model/tuning/referee.ts'
import { ballOut, bookingFor, LAWS, WALL, type Line, type Role } from './laws.ts'

/**
 * The referee, once a tick (#15). While the ball is dead it counts down, then sets the restart
 * up: the ball still on its spot, the taker beside it (`LAWS`), opponents kept away. While the
 * restart waits, only the taker may play the ball, and opponents are kept away until they do.
 * In play it watches the lines: the whole ball over the goal line between the posts and under
 * the bar is a goal (a `goal` event, then the kickoff by the side that conceded); out anywhere
 * else, `BALL_OUT` gives the throw-in, corner (a `corner` event) or goal kick and who takes it.
 * A foul the physics saw may be booked (`CARDS`, by how it happened; a second yellow is a red,
 * and a red sends the player off). It gives the other side a penalty when it happened in the
 * fouling side's penalty area, and otherwise a free kick where it happened, with a wall of
 * three at the distance when it is within 30 m of the goal. A goal straight from a penalty
 * kick is marked as one.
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
      // Taken: play is on, and the taker is known until someone else touches the ball.
      restart.waiting = false
      return
    }
    restart.waitedTicks += 1
    keepAway(state, other(restart.side), ball.x, ball.y, LAWS[restart.kind].keepAwayM)
    return
  }
  if (restart.taker !== NO_PLAYER && ball.lastTouch !== restart.taker) restart.taker = NO_PLAYER
  if (state.foul.by !== NO_PLAYER) {
    book(state)
    restartAfterFoul(state)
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
      penalty:
        state.restart.kind === 'penalty' && scorer !== NO_PLAYER && scorer === state.restart.taker,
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

/**
 * A foul: a penalty to the other side when it happened in the fouling side's penalty area,
 * otherwise a free kick where it happened, just inside the pitch.
 */
function restartAfterFoul(state: MatchState): void {
  const { foul } = state
  const fouling = state.players[foul.by]!.side
  const side = other(fouling)
  const end = defendedEnd(state, fouling)
  if (inPenaltyArea(foul.x, foul.y, end)) {
    emit(state, { type: 'penalty', tick: state.tick, at: matchMinute(state), side })
    const y = end * (PITCH_HALF_LENGTH_M - PENALTY_SPOT_M)
    awardRestart(state, 'penalty', side, AFTER_PENALTY_TICKS, 0, y)
  } else {
    const x = Math.min(PITCH_HALF_WIDTH_M - 1, Math.max(-PITCH_HALF_WIDTH_M + 1, foul.x))
    const y = Math.min(PITCH_HALF_LENGTH_M - 1, Math.max(-PITCH_HALF_LENGTH_M + 1, foul.y))
    awardRestart(state, 'freeKick', side, AFTER_FOUL_TICKS, x, y)
  }
  foul.by = NO_PLAYER
  foul.on = NO_PLAYER
}

/**
 * The card for the foul, by how it happened (`CARDS`, rolled on the match's seeded PRNG, or
 * the one a drill sets, `drillBooking`): a
 * `yellowCard` event, a `redCard` one for a second yellow or a straight red, and a red sends
 * the player off.
 */
function book(state: MatchState): void {
  const slot = state.foul.by
  const p = state.players[slot]!
  // Rolled even when a drill sets the card, so the PRNG's sequence is the same either way.
  const rolled = bookingFor(state.foul.kind, nextFloat(state.rng))
  const booking = state.drillBooking ?? rolled
  if (booking === 'none') return
  if (booking === 'yellow') {
    p.yellowCards += 1
    emit(state, {
      type: 'yellowCard',
      tick: state.tick,
      at: matchMinute(state),
      side: p.side,
      player: slot,
    })
    if (p.yellowCards < 2) return
  }
  emit(state, {
    type: 'redCard',
    tick: state.tick,
    at: matchMinute(state),
    side: p.side,
    player: slot,
    secondYellow: booking === 'yellow',
  })
  sendOff(p)
}

/**
 * A sent-off player leaves: out of every system's way at once, they walk off to the nearest
 * touchline from where they were (the physics walks them), then are parked beyond it.
 */
function sendOff(p: PlayerBody): void {
  p.outOfPlay = true
  p.walkingOff = true
  p.facing = p.x >= 0 ? 0 : 512
  p.vx = 0
  p.vy = 0
  p.intent = null
  p.kickPower = -1
  p.kickIsPass = false
  p.tackleTicks = 0
  p.sliding = false
  p.downTicks = 0
  p.diveTicks = 0
  p.readTicks = 0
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
  ball.lastTouch = NO_PLAYER
  ball.untouchableTicks = 0
  ball.carrier = NO_PLAYER
  ball.passTo = NO_PLAYER
  ball.hands = NO_PLAYER
  ball.handsTicks = 0
  ball.aftertouch.ticksLeft = 0
  const side = restart.side
  const taker =
    LAWS[restart.kind].taker === 'keeper'
      ? keeperOf(state, side)
      : nearestTo(state, side, restart.x, restart.y, NO_PLAYER, false)
  placeTaker(state, taker, aim(state))
  if (restart.kind === 'freeKick') wall(state)
  if (restart.kind === 'penalty') clearArea(state)
  keepAway(state, other(side), restart.x, restart.y, LAWS[restart.kind].keepAwayM)
}

/**
 * At a penalty, the keeper facing it stands in the middle of their goal line, and everyone
 * else but the taker waits outside the penalty area and the arc.
 */
function clearArea(state: MatchState): void {
  const { restart } = state
  const end = restart.y < 0 ? -1 : 1
  const keeper = keeperOf(state, other(restart.side))
  const outside = PITCH_HALF_LENGTH_M - PENALTY_AREA_DEPTH_M - PENALTY_WAIT_OUTSIDE_M
  const arc = LAWS.penalty.keepAwayM
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (i === restart.taker || p.outOfPlay) continue
    p.vx = 0
    p.vy = 0
    if (i === keeper) {
      p.x = 0
      p.y = end * (PITCH_HALF_LENGTH_M - PENALTY_KEEPER_OFF_LINE_M)
      p.facing = angleOf(0, -end)
      continue
    }
    if (Math.abs(p.x) <= PENALTY_AREA_HALF_WIDTH_M && end * p.y > outside) p.y = end * outside
    const dx = p.x - restart.x
    const dy = p.y - restart.y
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d < arc) {
      p.x = restart.x + (dx / d) * arc
      p.y = restart.y + (dy / d) * arc
    }
  }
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
  const goalY = defendedEnd(state, defenders) * PITCH_HALF_LENGTH_M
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
    if (slot === NO_PLAYER) return
    WALL_SLOTS.push(slot)
    const across = (n - (WALL.players - 1) / 2) * WALL.spacingM
    const p = state.players[slot]!
    p.x = cx - uy * across
    p.y = cy + ux * across
    p.vx = 0
    p.vy = 0
  }
}

/** The outfield player of `side` nearest (x, y) not yet in the wall, or `NO_PLAYER`. */
function nearestOutfield(state: MatchState, side: Side, x: number, y: number): number {
  let best = NO_PLAYER
  let bestD2 = Infinity
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.side !== side || p.outOfPlay || p.position === 'GK' || WALL_SLOTS.indexOf(i) !== -1)
      continue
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
 * and a little up it, a corner at the penalty spot, a penalty or a free kick within 30 m at goal, a goal
 * kick or any other free kick straight up the pitch.
 */
function aim(state: MatchState): number {
  const { restart } = state
  const attacks = -defendedEnd(state, restart.side)
  if (restart.kind === 'throwIn') return angleOf(-Math.sign(restart.x), attacks * 0.5)
  if (restart.kind === 'corner') {
    const end = Math.sign(restart.y)
    return angleOf(-restart.x, end * (PITCH_HALF_LENGTH_M - PENALTY_SPOT_M) - restart.y)
  }
  if (restart.kind === 'penalty')
    return angleOf(-restart.x, attacks * PITCH_HALF_LENGTH_M - restart.y)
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
    if (p.side === side && p.position === 'GK' && !p.outOfPlay) return i
  }
  return nearestTo(state, side, state.restart.x, state.restart.y, NO_PLAYER, false)
}

/** The side defending `end` in this half. */
function sideDefending(state: MatchState, end: End): Side {
  return defendedEnd(state, 'home') === end ? 'home' : 'away'
}

const other = (side: Side): Side => (side === 'home' ? 'away' : 'home')
