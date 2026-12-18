import type { Side } from '@aftertouch/contract'
import { angleOf, cosOf, sinOf, toAngle, type BinaryAngle } from '../../math/angle.ts'
import { nextFloat } from '../../math/rng.ts'
import { pushCommand, type Command, type CommandBuffer } from '../../model/command.ts'
import { defendedEnd, endsMirror } from '../../model/ends.ts'
import { distanceTo } from '../../model/nearest.ts'
import {
  GOAL_HALF_WIDTH_M,
  inPenaltyArea,
  PITCH_HALF_LENGTH_M,
  PITCH_HALF_WIDTH_M,
} from '../../model/pitch.ts'
import { NO_PLAYER, type MatchState } from '../../model/state.ts'
import { attackPushM, blockLineM, pressers } from '../../model/tactic.ts'
import {
  AI_DIRECTION_STEP,
  AI_PENALTY_AIM_TICKS,
  AI_PENALTY_INSIDE_POST_M,
  AI_RESTART_DELAY_TICKS,
  AI_RESTART_POWER,
  BLOCK_FROM_TOUCHLINE_M,
  BLOCK_SIDEWAYS,
  TACTIC_NARROW,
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
  LANE_CLEAR_M,
  LANE_EVERY_TICKS,
  LANE_STEP_M,
  SUPPORT_APART_M,
  SUPPORT_FAR_M,
  SUPPORT_NEAR_M,
  SUPPORT_PRESSED_M,
  SHOOTING_RANGE_M,
  SHOT_POWER,
  SPRINT_FROM_M,
  TACKLE_FROM_M,
} from '../../model/tuning/ai.ts'
import { PASS_CONE_ANGLE, STAND_TACKLE_BELOW_M_PER_TICK } from '../../model/tuning/physics.ts'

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
 * - The chaser sprints to a ball more than 8 m away, while their energy lasts (#56).
 * - The others hold their place in the formation (their kickoff spot, or a drill's starting
 *   spot), with the block shifted up and down with the ball, but never deeper than the
 *   goal-area line: the keeper is always the last man. When their side has the ball they
 *   look for a passing angle: a spot 4 m around their place whose lane from the ball is clear
 *   of opponents, their place first (#104).
 * - While the ball is dead (a restart pending, half-time) everyone stands. An AI taker
 *   takes the restart after 0.75 s, the way the referee set them facing; at a penalty they
 *   first turn to just inside a post, picked on the seeded PRNG.
 * - The receiver of the side's own pass stands, holding no direction: the physics runs them
 *   onto a pass into space (#92), and a pass to their feet arrives where they stand (#106).
 * - Players out of play (sent off, or set aside by a drill) get nothing, and so do a
 *   drill's still players (#85); the nearest player who is not still chases.
 * - The keeper stays just off the line, follows the ball across, runs to block a shot coming
 *   at goal; with the ball they pass to the nearest free team-mate 8 m away or more, or
 *   clear it long when nobody is free (#59).
 *
 * - The tactic slider (ADR-0021) moves the block's line and its push with the ball, narrows
 *   it below 50, and sets who presses a rival carrier: nobody beyond a zone near our goal
 *   below 50, up to three from 90. On the human's side the human presses alone.
 *
 * @example
 * out.count = 0
 * decide(state, out)
 */
export function decide(state: MatchState, out: CommandBuffer): void {
  const { restart } = state
  // While a restart waits for its taker, everyone else stands too.
  const deadBall = state.clock.phase !== 'play' || restart.inTicks > 0 || restart.waiting
  const taker = restart.waiting ? restart.taker : NO_PLAYER
  if (taker !== NO_PLAYER && taker !== state.control.player) {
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
  const human = control.side === side ? control.player : NO_PLAYER
  // Its own pass has a receiver, who nobody else chases (#92). Into space they run onto it; to
  // their feet they wait for it where it was aimed, not carried off by the block (#106).
  const runner = state.players[ball.passTo]?.side === side ? ball.passTo : NO_PLAYER
  const defends = defendedEnd(state, side)
  const attacksY = -defends * PITCH_HALF_LENGTH_M
  const mirror = endsMirror(state)
  const tactic = state.teams[side].tactic
  // A rival carrier is pressed by the tactic (ADR-0021): defensive, only once near our goal;
  // attacking, by two or three. A loose ball is always chased.
  const rivalCarries = ball.carrier !== NO_PLAYER && state.players[ball.carrier]!.side !== side
  const fromOurLine = Math.abs(ball.y - defends * PITCH_HALF_LENGTH_M)
  const pressing = rivalCarries ? pressers(tactic, fromOurLine, ball.y * defends < 0) : 1
  const free = human === NO_PLAYER && runner === NO_PLAYER
  const chaser =
    free && pressing >= 1 ? nearestMover(state, side, ball.x, ball.y, NO_PLAYER) : NO_PLAYER
  const press2 =
    chaser !== NO_PLAYER && pressing >= 2
      ? nearestMover(state, side, ball.x, ball.y, chaser)
      : NO_PLAYER
  const press3 =
    press2 !== NO_PLAYER && pressing >= 3
      ? nearestMover(state, side, ball.x, ball.y, chaser, press2)
      : NO_PLAYER
  // The block carries its shape with the ball (#77): pushed beyond it when we have it, its
  // line moved and, defensive, narrowed by the tactic (ADR-0021).
  const owner = ball.lastTouch === NO_PLAYER ? undefined : state.players[ball.lastTouch]
  const push = owner !== undefined && owner.side === side ? -defends * attackPushM(tactic) : 0
  const line = -defends * blockLineM(tactic)
  const width = tactic < 50 ? 1 + (TACTIC_NARROW * (tactic - 50)) / 50 : 1
  const widest = PITCH_HALF_WIDTH_M - BLOCK_FROM_TOUCHLINE_M
  // With the ball under pressure, its two nearest off-ball team-mates support it (#107);
  // unpressed, everyone holds the shape.
  let support = NO_PLAYER
  let support2 = NO_PLAYER
  let pressed = false
  if (push !== 0) {
    for (let j = 0; j < state.players.length && !pressed; j++) {
      const q = state.players[j]!
      if (q.side === side || q.outOfPlay) continue
      const dx = q.x - ball.x
      const dy = q.y - ball.y
      pressed = dx * dx + dy * dy < SUPPORT_PRESSED_M * SUPPORT_PRESSED_M
    }
  }
  if (pressed) {
    let nearestD2 = Infinity
    let nextD2 = Infinity
    for (let j = 0; j < state.players.length; j++) {
      const q = state.players[j]!
      if (q.side !== side || q.outOfPlay || q.still || q.position === 'GK') continue
      if (j === human || j === chaser || j === runner) continue
      const dx = q.x - ball.x
      const dy = q.y - ball.y
      const d2 = dx * dx + dy * dy
      if (d2 < nearestD2) {
        support2 = support
        nextD2 = nearestD2
        support = j
        nearestD2 = d2
      } else if (d2 < nextD2) {
        support2 = j
        nextD2 = d2
      }
    }
  }
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.side !== side || p.outOfPlay || p.still || i === human) continue
    if (deadBall || i === runner) {
      // The receiver holds no direction: into space they run onto the ball (#92), to their
      // feet they stand where it was aimed (#106).
      stand(state, i, out)
      continue
    }
    // At their feet only once the physics gives it to them (close control, or a keeper's
    // hands): judged by distance, a player just out of touching reach thought they had it,
    // turned for goal, left it, and turned back, running on the spot in front of it.
    const atFeet = ball.carrier === i
    // The chaser sprints to a ball more than 8 m away (#56); nobody else does.
    const sprint = i === chaser && !atFeet && distanceTo(state, i, ball.x, ball.y) > SPRINT_FROM_M
    if (p.sprinting !== sprint) pushCommand(out, sprintCommand(i, sprint))
    if (p.position === 'GK') {
      keeper(state, i, defends, atFeet, attacksY, out)
    } else if (i === chaser || i === press2 || i === press3) {
      if (atFeet) {
        runTo(state, i, 0, attacksY, out)
        if (Math.abs(attacksY - p.y) < SHOOTING_RANGE_M) kick(i, SHOT_POWER, out)
      } else {
        const ahead = CHASE_LOOKAHEAD_TICKS
        runTo(state, i, ball.x + ball.vx * ahead, ball.y + ball.vy * ahead, out)
        // Locked on the carrier, try to steal (#57); further off, tackle.
        if (p.lockedOn !== NO_PLAYER) {
          if (p.stealCooldownTicks === 0) steal(i, out)
        } else if (shouldTackle(state, i)) tackle(i, out)
      }
    } else {
      let x = mirror * p.kickoffX * width + BLOCK_SIDEWAYS * ball.x
      let y = mirror * p.kickoffY + ball.y + push + line
      // With the ball, look for a passing angle around the place (#104), every 0.25 s.
      if (push === 0) {
        if (p.spot !== -1) p.spot = -1
      } else if ((state.tick + i) % LANE_EVERY_TICKS === 0) {
        let spot = i === support || i === support2 ? supportSpot(state, i, widest, defends) : -1
        if (spot === -1) spot = openSpot(state, i, x, y, widest, defends)
        if (p.spot !== spot) p.spot = spot
      }
      if (p.spot >= 8) {
        const r = p.spot < 16 ? SUPPORT_NEAR_M : SUPPORT_FAR_M
        x = ball.x + r * cosOf((p.spot % 8) * 128)
        y = ball.y + r * sinOf((p.spot % 8) * 128)
      } else if (p.spot !== -1) {
        x += LANE_STEP_M * cosOf(p.spot * 128)
        y += LANE_STEP_M * sinOf(p.spot * 128)
      }
      x = Math.max(-widest, Math.min(widest, x))
      y = blockY(y, defends)
      // Defenders never cross halfway.
      if (p.position === 'DF' && y * defends < 0) y = 0
      if (distanceTo(state, i, x, y) < IN_POSITION_M) stand(state, i, out)
      else runTo(state, i, x, y, out)
    }
  }
}

/**
 * Where player `i`, supporting the ball (#107), offers a pass: of the 16 spots `SUPPORT_NEAR_M`
 * and `SUPPORT_FAR_M` from the ball, 8 ways (8–15 near, 16–23 far), the nearest to them whose
 * lane from the ball has no opponent within `LANE_CLEAR_M` and no other team-mate within
 * `SUPPORT_APART_M`; −1 when none is. Spots get the same clamps as a place in the block.
 */
function supportSpot(state: MatchState, i: number, widest: number, defends: number): number {
  const { ball, players } = state
  const me = players[i]!
  const defender = me.position === 'DF'
  const deepest = defends * (PITCH_HALF_LENGTH_M - DEEPEST_FROM_GOAL_LINE_M)
  const furthest = -defends * (PITCH_HALF_LENGTH_M - 2)
  const lowY = defends > 0 ? furthest : deepest
  const highY = defends > 0 ? deepest : furthest
  let best = -1
  let bestD2 = Infinity
  for (let k = 8; k < 24; k++) {
    const r = k < 16 ? SUPPORT_NEAR_M : SUPPORT_FAR_M
    let x = ball.x + r * cosOf((k % 8) * 128)
    let y = ball.y + r * sinOf((k % 8) * 128)
    x = x < -widest ? -widest : x > widest ? widest : x
    y = y < lowY ? lowY : y > highY ? highY : y
    if (defender && y * defends < 0) y = 0
    const fromMeX = x - me.x
    const fromMeY = y - me.y
    const d2 = fromMeX * fromMeX + fromMeY * fromMeY
    if (d2 >= bestD2) continue
    const dx = x - ball.x
    const dy = y - ball.y
    const length2 = dx * dx + dy * dy
    let open = true
    for (let o = 0; o < players.length && open; o++) {
      const q = players[o]!
      if (o === i || q.outOfPlay) continue
      if (q.side === me.side) {
        const ax = q.x - x
        const ay = q.y - y
        if (ax * ax + ay * ay < SUPPORT_APART_M * SUPPORT_APART_M) open = false
        continue
      }
      let t = length2 > 0 ? ((q.x - ball.x) * dx + (q.y - ball.y) * dy) / length2 : 0
      t = t < 0 ? 0 : t > 1 ? 1 : t
      const ox = ball.x + t * dx - q.x
      const oy = ball.y + t * dy - q.y
      if (ox * ox + oy * oy < LANE_CLEAR_M * LANE_CLEAR_M) open = false
    }
    if (open) {
      best = k
      bestD2 = d2
    }
  }
  return best
}

/**
 * Where player `i`, off the ball, finds a passing angle (#104): their place (−1) if its lane from
 * the ball is clear, else the first of the 8 spots around it whose lane is, else the one whose
 * lane is clearest. A lane is clear with no opponent within `LANE_CLEAR_M` of it. Spots are
 * weighed after the same clamps as the place.
 *
 * Each player weighs up to 9 lanes against every opponent, so it runs every
 * `LANE_EVERY_TICKS` rather than every tick: the floats V8 boxes here stay within the heap
 * test's caps (P11, ADR-0015).
 */
function openSpot(
  state: MatchState,
  i: number,
  placeX: number,
  placeY: number,
  widest: number,
  defends: number,
): number {
  const { ball, players } = state
  const me = players[i]!
  const defender = me.position === 'DF'
  const deepest = defends * (PITCH_HALF_LENGTH_M - DEEPEST_FROM_GOAL_LINE_M)
  const furthest = -defends * (PITCH_HALF_LENGTH_M - 2)
  const lowY = defends > 0 ? furthest : deepest
  const highY = defends > 0 ? deepest : furthest
  let best = -1
  let bestClear = -1
  for (let k = -1; k < 8 && bestClear < LANE_CLEAR_M; k++) {
    let x = k === -1 ? placeX : placeX + LANE_STEP_M * cosOf(k * 128)
    let y = k === -1 ? placeY : placeY + LANE_STEP_M * sinOf(k * 128)
    x = x < -widest ? -widest : x > widest ? widest : x
    y = y < lowY ? lowY : y > highY ? highY : y
    if (defender && y * defends < 0) y = 0
    const dx = x - ball.x
    const dy = y - ball.y
    const length2 = dx * dx + dy * dy
    let clear = LANE_CLEAR_M
    for (let o = 0; o < players.length; o++) {
      const q = players[o]!
      if (q.side === me.side || q.outOfPlay) continue
      let t = length2 > 0 ? ((q.x - ball.x) * dx + (q.y - ball.y) * dy) / length2 : 0
      t = t < 0 ? 0 : t > 1 ? 1 : t
      const ox = ball.x + t * dx - q.x
      const oy = ball.y + t * dy - q.y
      const d = Math.sqrt(ox * ox + oy * oy)
      if (d < clear) clear = d
    }
    if (clear > bestClear) {
      best = k
      bestClear = clear
    }
  }
  return best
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
  const goalY = -defendedEnd(state, p.side) * PITCH_HALF_LENGTH_M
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
    if (mate === NO_PLAYER) {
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
  const careful = p.yellowCards > 0 || inPenaltyArea(p.x, p.y, defendedEnd(state, p.side))
  if (careful && p.vx * p.vx + p.vy * p.vy >= slow * slow) return false
  return (
    distanceTo(state, i, ball.x, ball.y) < TACKLE_FROM_M &&
    distanceTo(state, ball.lastTouch, ball.x, ball.y) < CARRIER_WITHIN_M
  )
}

interface PooledTackle {
  readonly type: 'tackle'
  readonly player: number
  readonly power: number
}
const TACKLES: PooledTackle[] = []

/** The AI tackles firm, never at full force (ADR-0020), for both sides alike (P3). */
const AI_TACKLE_POWER = 0.6
/** The AI steals at full force (ADR-0020). */
const AI_STEAL_POWER = 1

function tackle(i: number, out: CommandBuffer): void {
  while (TACKLES.length <= i) {
    TACKLES.push({ type: 'tackle', player: TACKLES.length, power: AI_TACKLE_POWER })
  }
  pushCommand(out, TACKLES[i]!)
}

/**
 * The keeper's nearest outfield team-mate at least `KEEPER_PASS_FROM_M` away with no
 * opponent within `FREE_OF_M` of them, and no nearer team-mate within the pass cone toward them
 * (a pass goes to the nearest one there, #69), or `NO_PLAYER`.
 */
function freeMate(state: MatchState, keeper: number): number {
  const k = state.players[keeper]!
  let best = NO_PLAYER
  let bestD = Infinity
  for (let j = 0; j < state.players.length; j++) {
    const m = state.players[j]!
    if (j === keeper || m.side !== k.side || m.outOfPlay || m.position === 'GK') continue
    const d = distanceTo(state, keeper, m.x, m.y)
    if (d < KEEPER_PASS_FROM_M || d > KEEPER_PASS_UP_TO_M || d >= bestD) continue
    if (markedBy(state, j) !== NO_PLAYER || nearerInCone(state, keeper, j, d)) continue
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

/** An opponent within `FREE_OF_M` of slot `j`, or `NO_PLAYER`. */
function markedBy(state: MatchState, j: number): number {
  const m = state.players[j]!
  for (let o = 0; o < state.players.length; o++) {
    const p = state.players[o]!
    if (p.side === m.side || p.outOfPlay) continue
    if (distanceTo(state, o, m.x, m.y) < FREE_OF_M) return o
  }
  return NO_PLAYER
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
  readonly power: number
}
const STEALS: PooledSteal[] = []

function steal(i: number, out: CommandBuffer): void {
  while (STEALS.length <= i) {
    STEALS.push({ type: 'steal', player: STEALS.length, power: AI_STEAL_POWER })
  }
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

/** Like `nearestTo` without the keeper, but skipping a drill's still players (#85). */
function nearestMover(
  state: MatchState,
  side: Side,
  x: number,
  y: number,
  skip: number,
  skip2 = NO_PLAYER,
): number {
  let best = NO_PLAYER
  let bestD2 = Infinity
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.side !== side || p.outOfPlay || p.still || p.position === 'GK') continue
    if (i === skip || i === skip2) continue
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
