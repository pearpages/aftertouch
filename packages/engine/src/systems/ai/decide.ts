import type { Side } from '@aftertouch/contract'
import { angleOf, toAngle, type BinaryAngle } from '../../math/angle.ts'
import { nextFloat } from '../../math/rng.ts'
import { pushCommand, type Command, type CommandBuffer } from '../../model/command.ts'
import { defendedEnd } from '../../model/ends.ts'
import { distanceTo } from '../../model/nearest.ts'
import {
  GOAL_HALF_WIDTH_M,
  inPenaltyArea,
  PITCH_HALF_LENGTH_M,
  PITCH_HALF_WIDTH_M,
} from '../../model/pitch.ts'
import type { MatchState } from '../../model/state.ts'
import {
  AI_DIRECTION_STEP,
  AI_PENALTY_AIM_TICKS,
  AI_PENALTY_INSIDE_POST_M,
  AI_RESTART_DELAY_TICKS,
  AI_RESTART_POWER,
  AT_FEET_M,
  ATTACK_PUSH_M,
  BLOCK_FROM_TOUCHLINE_M,
  BLOCK_SIDEWAYS,
  CHASE_LOOKAHEAD_TICKS,
  CARRIER_WITHIN_M,
  CLEARANCE_POWER,
  FREE_OF_M,
  KEEPER_PASS_FROM_M,
  KEEPER_PASS_UP_TO_M,
  DEEPEST_FROM_GOAL_LINE_M,
  IN_POSITION_M,
  KEEPER_FOLLOW,
  KEEPER_HOLD_TICKS,
  KEEPER_OFF_LINE_M,
  KEEPER_READS_M,
  KEEPER_READS_SPEED_M_PER_TICK,
  SHOOTING_RANGE_M,
  SHOT_POWER,
  SPRINT_FROM_M,
  TACKLE_FROM_M,
} from '../../model/tuning/ai.ts'
import {
  KICK_HEIGHT_M,
  PASS_CONE_ANGLE,
  STAND_TACKLE_BELOW_M_PER_TICK,
} from '../../model/tuning/physics.ts'

/**
 * AI v0: appends to `out` the commands for every player the human does not control, the same
 * `move`, `kick`, `steal` and `tackle` commands a human sends (P3). It sends a move only when a player's
 * direction changes, so most ticks it sends nothing. The commands come from a pool, one move
 * and one kick per slot, so deciding allocates nothing after the first ticks (P11): read them
 * before the next call.
 *
 * - The outfield player nearest the ball goes for it; locked on the carrier they try to steal
 *   it (#57), and otherwise tackle an opponent who has it within 2 m (once booked, only
 *   standing); with the ball at their feet they dribble at goal and shoot from 25 m. On
 *   the human's side the human is that player.
 * - The chaser sprints to a ball more than 5 m away, while their energy lasts (#56).
 * - The others hold their kickoff spot, with the block shifted up and down with the ball, but
 *   never deeper than the goal-area line: the keeper is always the last man.
 * - While the ball is dead (a restart pending, half-time) everyone stands. An AI taker
 *   takes the restart after 0.75 s, the way the referee set them facing; at a penalty they
 *   first turn to just inside a post, picked on the seeded PRNG.
 * - Players out of play (sent off, or set aside by a scenario) get nothing, and so do a
 *   scenario's still players (#85); the nearest player who is not still chases.
 * - The keeper stays just off the line, follows the ball across, runs to block a shot coming
 *   at goal; with the ball they pass to the nearest free team-mate 8 m away or more, or
 *   clear it long when nobody is free (#59).
 *
 * The tactic slider does not move the block yet (#19).
 *
 * @example
 * out.count = 0
 * decide(state, out)
 */
export function decide(state: MatchState, out: CommandBuffer): void {
  const { restart } = state
  // While a restart waits for its taker, everyone else stands too.
  const deadBall = state.clock.phase !== 'play' || restart.inTicks > 0 || restart.waiting
  const taker = restart.waiting ? restart.taker : -1
  if (taker !== -1 && taker !== state.control.player) {
    if (restart.kind === 'penalty' && restart.waitedTicks === AI_PENALTY_AIM_TICKS)
      aimPenalty(state, taker, out)
    if (restart.waitedTicks >= AI_RESTART_DELAY_TICKS)
      kick(taker, AI_RESTART_POWER[restart.kind], out)
  }
  decideSide(state, 'home', deadBall, out)
  decideSide(state, 'away', deadBall, out)
}

function decideSide(state: MatchState, side: Side, deadBall: boolean, out: CommandBuffer): void {
  const { ball, control } = state
  const human = control.side === side ? control.player : -1
  // Its own pass into space has a runner, who runs onto it (#92); nobody else chases it.
  const runner = ball.passIntoSpace && state.players[ball.passTo]?.side === side ? ball.passTo : -1
  const chaser = human === -1 && runner === -1 ? nearestMover(state, side, ball.x, ball.y) : -1
  const defends = defendedEnd(side, state.clock.half)
  const attacksY = -defends * PITCH_HALF_LENGTH_M
  const mirror = state.clock.half === 1 ? 1 : -1
  // The block carries its shape with the ball (#77): pushed beyond it when we have it.
  const owner = ball.lastTouch === -1 ? undefined : state.players[ball.lastTouch]
  const push = owner !== undefined && owner.side === side ? -defends * ATTACK_PUSH_M : 0
  const widest = PITCH_HALF_WIDTH_M - BLOCK_FROM_TOUCHLINE_M
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.side !== side || p.outOfPlay || p.still || i === human) continue
    if (deadBall || i === runner) {
      // The runner holds no direction, so they run onto the ball (#92).
      stand(state, i, out)
      continue
    }
    const atFeet = distanceTo(state, i, ball.x, ball.y) < AT_FEET_M && ball.z < KICK_HEIGHT_M
    // The chaser sprints to a ball more than 5 m away (#56); nobody else does.
    const sprint = i === chaser && !atFeet && distanceTo(state, i, ball.x, ball.y) > SPRINT_FROM_M
    if (p.sprinting !== sprint) pushCommand(out, sprintCommand(i, sprint))
    if (p.position === 'GK') {
      keeper(state, i, defends, atFeet, attacksY, out)
    } else if (i === chaser) {
      if (atFeet) {
        runTo(state, i, 0, attacksY, out)
        if (Math.abs(attacksY - p.y) < SHOOTING_RANGE_M) kick(i, SHOT_POWER, out)
      } else {
        const ahead = CHASE_LOOKAHEAD_TICKS
        runTo(state, i, ball.x + ball.vx * ahead, ball.y + ball.vy * ahead, out)
        // Locked on the carrier, try to steal (#57); further off, tackle.
        if (p.lockedOn !== -1) {
          if (p.stealCooldownTicks === 0) steal(i, out)
        } else if (shouldTackle(state, i)) tackle(i, out)
      }
    } else {
      const shifted = mirror * p.kickoffX + BLOCK_SIDEWAYS * ball.x
      const x = Math.max(-widest, Math.min(widest, shifted))
      let y = blockY(mirror * p.kickoffY + ball.y + push, defends)
      // Defenders never cross halfway.
      if (p.position === 'DF' && y * defends < 0) y = 0
      if (distanceTo(state, i, x, y) < IN_POSITION_M) stand(state, i, out)
      else runTo(state, i, x, y, out)
    }
  }
}

/**
 * A place in the block, kept on the pitch: up to 2 m from the goal line it attacks, and no
 * deeper than `DEEPEST_FROM_GOAL_LINE_M` from its own, so the back line never drops to the
 * keeper (#58).
 */
function blockY(y: number, defends: number): number {
  const deepest = defends * (PITCH_HALF_LENGTH_M - DEEPEST_FROM_GOAL_LINE_M)
  const furthest = -defends * (PITCH_HALF_LENGTH_M - 2)
  return defends > 0
    ? Math.max(furthest, Math.min(deepest, y))
    : Math.max(deepest, Math.min(furthest, y))
}

/** The taker turns to just inside a post, the side picked on the match's seeded PRNG. */
function aimPenalty(state: MatchState, taker: number, out: CommandBuffer): void {
  const p = state.players[taker]!
  const goalY = -defendedEnd(p.side, state.clock.half) * PITCH_HALF_LENGTH_M
  const post = nextFloat(state.rng) < 0.5 ? -1 : 1
  const x = post * (GOAL_HALF_WIDTH_M - AI_PENALTY_INSIDE_POST_M)
  pushCommand(out, move(taker, angleOf(x - p.x, goalY - p.y)))
}

function keeper(
  state: MatchState,
  i: number,
  defends: number,
  atFeet: boolean,
  attacksY: number,
  out: CommandBuffer,
): void {
  const { ball } = state
  const lineY = defends * (PITCH_HALF_LENGTH_M - KEEPER_OFF_LINE_M)
  // A caught ball is held a moment before it is played out (#45).
  if (ball.hands === i && ball.handsTicks < KEEPER_HOLD_TICKS) {
    stand(state, i, out)
    return
  }
  if (atFeet) {
    // Play it out to a free team-mate (#59); with nobody free, clear it long.
    const mate = freeMate(state, i)
    if (mate === -1) {
      runTo(state, i, ball.x, attacksY, out)
      kick(i, CLEARANCE_POWER, out)
      return
    }
    const m = state.players[mate]!
    runTo(state, i, m.x, m.y, out)
    pass(i, 0, out)
    return
  }
  let x = ball.x * KEEPER_FOLLOW
  const toLine = lineY - ball.y
  const coming = ball.vy * defends > KEEPER_READS_SPEED_M_PER_TICK
  if (coming && Math.abs(toLine) < KEEPER_READS_M) x = ball.x + ball.vx * (toLine / ball.vy)
  x = clamp(x, GOAL_HALF_WIDTH_M)
  if (distanceTo(state, i, x, lineY) < 0.3) stand(state, i, out)
  else runTo(state, i, x, lineY, out)
}

/** Commands the AI reuses, by slot. They are `Command`s; only this module writes them. */
interface PooledMove {
  readonly type: 'move'
  player: number
  direction: BinaryAngle | null
}
interface PooledKick {
  readonly type: 'kick'
  player: number
  power: number
}
const MOVES: PooledMove[] = []
const KICKS: PooledKick[] = []

function move(i: number, direction: BinaryAngle | null): Command {
  while (MOVES.length <= i) MOVES.push({ type: 'move', player: MOVES.length, direction: null })
  const command = MOVES[i]!
  command.direction = direction
  return command
}

/**
 * An opponent has the ball close to them, and the ball is within a slide of player `i`. A
 * booked player no longer slides: they tackle only standing, when they have slowed.
 */
function shouldTackle(state: MatchState, i: number): boolean {
  const p = state.players[i]!
  if (p.tackleTicks > 0 || p.downTicks > 0) return false
  const { ball } = state
  const carrier = state.players[ball.lastTouch]
  if (carrier === undefined || carrier.side === p.side) return false
  // Booked: no more slides, only a standing tackle (the mildest foul) or none.
  const slow = STAND_TACKLE_BELOW_M_PER_TICK
  // In their own box too, where a foul is a penalty (#67).
  const careful =
    p.yellowCards > 0 || inPenaltyArea(p.x, p.y, defendedEnd(p.side, state.clock.half))
  if (careful && p.vx * p.vx + p.vy * p.vy >= slow * slow) return false
  return (
    distanceTo(state, i, ball.x, ball.y) < TACKLE_FROM_M &&
    distanceTo(state, ball.lastTouch, ball.x, ball.y) < CARRIER_WITHIN_M
  )
}

interface PooledTackle {
  readonly type: 'tackle'
  readonly player: number
}
const TACKLES: PooledTackle[] = []

function tackle(i: number, out: CommandBuffer): void {
  while (TACKLES.length <= i) TACKLES.push({ type: 'tackle', player: TACKLES.length })
  pushCommand(out, TACKLES[i]!)
}

/**
 * The keeper's nearest outfield team-mate at least `KEEPER_PASS_FROM_M` away with no
 * opponent within `FREE_OF_M` of them, and no nearer team-mate within the pass cone toward them
 * (a pass goes to the nearest one there, #69), or −1.
 */
function freeMate(state: MatchState, keeper: number): number {
  const k = state.players[keeper]!
  let best = -1
  let bestD = Infinity
  for (let j = 0; j < state.players.length; j++) {
    const m = state.players[j]!
    if (j === keeper || m.side !== k.side || m.outOfPlay || m.position === 'GK') continue
    const d = distanceTo(state, keeper, m.x, m.y)
    if (d < KEEPER_PASS_FROM_M || d > KEEPER_PASS_UP_TO_M || d >= bestD) continue
    if (markedBy(state, j) !== -1 || nearerInCone(state, keeper, j, d)) continue
    best = j
    bestD = d
  }
  return best
}

/** Whether a team-mate of `passer` nearer than `d` stands within the pass cone toward slot `j`. */
function nearerInCone(state: MatchState, passer: number, j: number, d: number): boolean {
  const p = state.players[passer]!
  const toJ = angleOf(state.players[j]!.x - p.x, state.players[j]!.y - p.y)
  for (let o = 0; o < state.players.length; o++) {
    const m = state.players[o]!
    if (o === passer || o === j || m.side !== p.side || m.outOfPlay) continue
    if (distanceTo(state, passer, m.x, m.y) >= d) continue
    let off = toAngle(angleOf(m.x - p.x, m.y - p.y) - toJ)
    if (off > 512) off = 1024 - off
    if (off <= PASS_CONE_ANGLE) return true
  }
  return false
}

/** An opponent within `FREE_OF_M` of slot `j`, or −1. */
function markedBy(state: MatchState, j: number): number {
  const m = state.players[j]!
  for (let o = 0; o < state.players.length; o++) {
    const p = state.players[o]!
    if (p.side === m.side || p.outOfPlay) continue
    if (distanceTo(state, o, m.x, m.y) < FREE_OF_M) return o
  }
  return -1
}

interface PooledPass {
  readonly type: 'pass'
  readonly player: number
  power: number
}
const PASSES: PooledPass[] = []

function pass(i: number, power: number, out: CommandBuffer): void {
  while (PASSES.length <= i) PASSES.push({ type: 'pass', player: PASSES.length, power: 0 })
  const command = PASSES[i]!
  if (command.power !== power) command.power = power
  pushCommand(out, command)
}

interface PooledSprint {
  readonly type: 'sprint'
  readonly player: number
  on: boolean
}
const SPRINTS: PooledSprint[] = []

function sprintCommand(i: number, on: boolean): Command {
  while (SPRINTS.length <= i) SPRINTS.push({ type: 'sprint', player: SPRINTS.length, on: false })
  const command = SPRINTS[i]!
  command.on = on
  return command
}

interface PooledSteal {
  readonly type: 'steal'
  readonly player: number
}
const STEALS: PooledSteal[] = []

function steal(i: number, out: CommandBuffer): void {
  while (STEALS.length <= i) STEALS.push({ type: 'steal', player: STEALS.length })
  pushCommand(out, STEALS[i]!)
}

const clamp = (v: number, limit: number): number => Math.min(limit, Math.max(-limit, v))

/** Sends a move toward (x, y), snapped to the AI's 32 directions, if it changes. */
function runTo(state: MatchState, i: number, x: number, y: number, out: CommandBuffer): void {
  const p = state.players[i]!
  const tx = clamp(x, PITCH_HALF_WIDTH_M)
  const raw = angleOf(tx - p.x, y - p.y)
  const half = AI_DIRECTION_STEP / 2
  const direction: BinaryAngle =
    (Math.floor((raw + half) / AI_DIRECTION_STEP) * AI_DIRECTION_STEP) & 1023
  if (p.intent !== direction) pushCommand(out, move(i, direction))
}

function stand(state: MatchState, i: number, out: CommandBuffer): void {
  if (state.players[i]!.intent !== null) pushCommand(out, move(i, null))
}

function kick(i: number, power: number, out: CommandBuffer): void {
  while (KICKS.length <= i) KICKS.push({ type: 'kick', player: KICKS.length, power: 0 })
  const command = KICKS[i]!
  // Writing a float field boxes it (ADR-0014): write only a new power.
  if (command.power !== power) command.power = power
  pushCommand(out, command)
}

/** Like `nearestTo` without the keeper, but skipping a scenario's still players (#85). */
function nearestMover(state: MatchState, side: Side, x: number, y: number): number {
  let best = -1
  let bestD2 = Infinity
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.side !== side || p.outOfPlay || p.still || p.position === 'GK') continue
    const dx = p.x - x
    const dy = p.y - y
    const d2 = dx * dx + dy * dy
    if (d2 < bestD2) {
      best = i
      bestD2 = d2
    }
  }
  return best
}
