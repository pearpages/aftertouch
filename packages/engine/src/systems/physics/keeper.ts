import { nextFloat, type Rng } from '../../math/rng.ts'
import { forEachKeeper } from '../../model/each.ts'
import { defendedEnd, type End } from '../../model/ends.ts'
import { GOAL_HALF_WIDTH_M, inPenaltyArea, PITCH_HALF_LENGTH_M } from '../../model/pitch.ts'
import { NO_PLAYER, type Ball, type MatchState, type PlayerBody } from '../../model/state.ts'
import {
  CATCH_BELOW_M_PER_TICK,
  CATCH_HALF_AT_M_PER_TICK,
  DIVE_HEIGHT_M,
  DIVE_SPEED_M_PER_TICK,
  DIVE_TICKS,
  DIVE_WITHIN_TICKS,
  HANDS_MAX_TICKS,
  HANDS_RELEASE_POWER,
  KICK_CLEAR_TICKS,
  PARRY_KEEP,
  PARRY_OUT,
  PARRY_SIDE,
  SHOT_READ_M_PER_TICK,
  SHOT_READ_WIDE_M,
} from '../../model/tuning/physics.ts'

/** Facing up the pitch (+y) and down it (−y), in binary angles. */
const UP = 256
const DOWN = 768

/**
 * The keepers' reflexes (#45), before the players move. A keeper reads a rival's ball coming at
 * the goal they defend; after their reaction time (`keeping`), once it will reach them within
 * `DIVE_WITHIN_TICKS` and they could not take it standing, they dive toward where it will
 * reach them. The dive is always this reflex, whoever controls the keeper; a drill's still
 * keeper never dives (#85). A keeper holding the
 * ball counts the ticks, and past `HANDS_MAX_TICKS` kicks it long up the pitch. Allocates
 * nothing (P11).
 */
export function advanceKeepers(state: MatchState): void {
  forEachKeeper(state, reactKeeper)
}

/** One keeper's reflex this tick: hold the ball, or read a shot and dive for it. */
function reactKeeper(state: MatchState, slot: number): void {
  const { ball } = state
  const keeper = state.players[slot]!
  const defends = defendedEnd(state, keeper.side)
  if (ball.hands === slot) {
    holdBall(ball, keeper, defends)
    return
  }
  if (!canRead(keeper) || !rivalBallInPlay(state, keeper) || !headsAtGoal(ball, defends)) {
    keeper.readTicks = 0
    return
  }
  keeper.readTicks += 1
  diveIfNeeded(ball, keeper)
}

/** A keeper with the ball in their hands counts the ticks; past `HANDS_MAX_TICKS` they kick it long. */
function holdBall(ball: Ball, keeper: PlayerBody, defends: End): void {
  keeper.readTicks = 0
  ball.handsTicks += 1
  if (ball.handsTicks < HANDS_MAX_TICKS) return
  keeper.facing = defends < 0 ? UP : DOWN
  keeper.kickPower = HANDS_RELEASE_POWER
  keeper.kickIsPass = false
}

/** Whether a keeper is free to read a shot: not a drill's still keeper, nor diving, down or sliding. */
function canRead(keeper: Readonly<PlayerBody>): boolean {
  return !keeper.still && keeper.diveTicks === 0 && keeper.downTicks === 0 && !keeper.sliding
}

/** Whether the ball is in open play and a rival of `keeper` touched it last. */
function rivalBallInPlay(state: Readonly<MatchState>, keeper: Readonly<PlayerBody>): boolean {
  const live = state.restart.inTicks === 0 && state.clock.phase === 'play' && !state.restart.waiting
  const shooter = state.players[state.ball.lastTouch]
  return live && shooter !== undefined && shooter.side !== keeper.side
}

/** Whether the ball is coming fast at the goal at end `defends`, and will cross the line inside it. */
function headsAtGoal(ball: Readonly<Ball>, defends: End): boolean {
  if (ball.vy * defends <= SHOT_READ_M_PER_TICK) return false
  const ticksToLine = (defends * PITCH_HALF_LENGTH_M - ball.y) / ball.vy
  return Math.abs(ball.x + ball.vx * ticksToLine) <= GOAL_HALF_WIDTH_M + SHOT_READ_WIDE_M
}

/**
 * Once their reaction time is up, a keeper dives toward where the ball will reach them, if it
 * does within `DIVE_WITHIN_TICKS` and beyond what they can take standing.
 */
function diveIfNeeded(ball: Readonly<Ball>, keeper: PlayerBody): void {
  const ticks = (keeper.y - ball.y) / ball.vy
  if (keeper.readTicks < keeper.params.reactionTicks || ticks <= 0 || ticks > DIVE_WITHIN_TICKS)
    return
  const gap = ball.x + ball.vx * ticks - keeper.x
  if (Math.abs(gap) <= keeper.params.diveReachM) return
  keeper.vx = gap > 0 ? DIVE_SPEED_M_PER_TICK : -DIVE_SPEED_M_PER_TICK
  keeper.vy = 0
  keeper.diveTicks = DIVE_TICKS
  keeper.readTicks = 0
}

/**
 * The hands of the keeper in `slot` (#45), each substep of the ball's flight. A rival's ball in
 * their own box, below `DIVE_HEIGHT_M`, coming within their dive reach, standing or diving, is
 * theirs: a slow one they did not dive for is always caught; otherwise it is caught on the roll
 * of their catch chance, scaled down to half as its pace rises to `CATCH_HALF_AT_M_PER_TICK`,
 * and parried out to the side at `PARRY_KEEP` of its pace if not. A caught ball stays in their
 * hands.
 */
export function keeperHands(state: MatchState, slot: number): void {
  const { ball } = state
  const keeper = state.players[slot]!
  if (ball.hands !== NO_PLAYER || keeper.outOfPlay || keeper.downTicks > 0 || keeper.sliding) return
  if (ball.z >= DIVE_HEIGHT_M) return
  const shooter = state.players[ball.lastTouch]
  if (shooter === undefined || shooter.side === keeper.side) return
  const defends = defendedEnd(state, keeper.side)
  if (!inPenaltyArea(ball.x, ball.y, defends) || !withinReach(ball, keeper)) return
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy)
  const slowAndStanding = keeper.diveTicks === 0 && speed < CATCH_BELOW_M_PER_TICK
  const caught = slowAndStanding || rollsCatch(state.rng, keeper, speed)
  touchBall(ball, slot)
  if (caught) catchBall(ball, keeper, slot)
  else parry(ball, keeper, speed, defends)
}

/** Whether the ball is within the keeper's dive reach and coming toward them. */
function withinReach(ball: Readonly<Ball>, keeper: Readonly<PlayerBody>): boolean {
  const dx = keeper.x - ball.x
  const dy = keeper.y - ball.y
  const reach = keeper.params.diveReachM
  return dx * dx + dy * dy <= reach * reach && ball.vx * dx + ball.vy * dy > 0
}

/** The roll of a keeper's catch chance, scaled down to half as the pace rises. */
function rollsCatch(rng: Rng, keeper: Readonly<PlayerBody>, speed: number): boolean {
  const over = Math.min(
    1,
    Math.max(
      0,
      (speed - CATCH_BELOW_M_PER_TICK) / (CATCH_HALF_AT_M_PER_TICK - CATCH_BELOW_M_PER_TICK),
    ),
  )
  return nextFloat(rng) < keeper.params.catchChance * (1 - 0.5 * over)
}

/** The keeper in `slot` touches the ball: it is no one's carrier or pass, and loses aftertouch. */
function touchBall(ball: Ball, slot: number): void {
  ball.lastTouch = slot
  ball.carrier = NO_PLAYER
  ball.passTo = NO_PLAYER
  ball.aftertouch.ticksLeft = 0
  ball.vz = 0
}

/** The ball stops in the hands of the keeper in `slot`, at their feet. */
function catchBall(ball: Ball, keeper: Readonly<PlayerBody>, slot: number): void {
  ball.x = keeper.x
  ball.y = keeper.y
  ball.z = 0
  ball.vx = 0
  ball.vy = 0
  ball.hands = slot
  ball.handsTicks = 0
  ball.carrier = slot
  ball.untouchableTicks = 0
}

/** The ball is pushed out to the side, away from the goal at end `defends`, at `PARRY_KEEP` of its pace. */
function parry(ball: Ball, keeper: Readonly<PlayerBody>, speed: number, defends: End): void {
  const diving = keeper.diveTicks > 0
  const side = diving ? (keeper.vx >= 0 ? 1 : -1) : ball.x >= keeper.x ? 1 : -1
  const out = PARRY_KEEP * speed
  ball.vx = side * PARRY_SIDE * out
  ball.vy = -defends * PARRY_OUT * out
  ball.untouchableTicks = KICK_CLEAR_TICKS
}
