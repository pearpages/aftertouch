import { validateSheet, type MatchSheet, type Side } from '@aftertouch/contract'
import {
  aSheet,
  aTeam,
  withAttributes,
  type AttributeOverrides,
} from '@aftertouch/contract/testing'
import { angleOf, cosOf, sinOf, type BinaryAngle } from '../math/angle.ts'
import { createMatch } from '../model/create-match.ts'
import { PITCH_HALF_WIDTH_M, PLAYABLE_MARGIN_M } from '../model/pitch.ts'
import { placeTaker } from '../model/restart.ts'
import { NO_PLAYER, type MatchState, type RestartKind } from '../model/state.ts'
import { TICKS_PER_SECOND } from '../model/time.ts'
import { BLOCK_SIDEWAYS, TACTIC_NARROW } from '../model/tuning/ai.ts'
import { THROW_IN_INSIDE_M } from '../model/tuning/referee.ts'
import { attackPushM, blockLineM } from '../model/tactic.ts'

/** A player in a drill: their side, and `n`, their place in the team sheet, 0 (the keeper) to 10. */
export interface PlayerRef {
  readonly side: Side
  readonly n: number
}

/** A player the drill uses, and where they stand when it starts. */
export interface DrillPlayer extends PlayerRef {
  /** Metres from the centre spot; home attacks +y. */
  readonly x: number
  readonly y: number
  /** Where they face; by default the end they attack (256 for home, 768 for away). */
  readonly facing?: BinaryAngle
  /**
   * `ai` (the default) plays them as in a match; `still` stands them like a cone, though a
   * team-mate still runs onto a pass into space when they are the one to get there first (#100).
   */
  readonly does?: 'ai' | 'still'
  /** What to change in the average player's attribute values; they reach the game through the mapping (P4). */
  readonly overrides?: AttributeOverrides
  /** They start on a yellow card, so the next one sends them off. */
  readonly booked?: boolean
}

/**
 * A prepared situation to play over and over (#84): who stands where, who has the ball, and
 * which player the human controls. The human plays home, attacking +y, in the first half.
 * Players not listed are set aside: out of play, beside the pitch.
 */
export interface Drill {
  /** Lower-case words joined by hyphens: the route, `#/training/<name>`. */
  readonly name: string
  /** The group it is listed under: Formation, Controls, Passing, Throw-ins, Winning the ball back, Fouls, Shots, The keeper. */
  readonly group: string
  /** One line on what to try. */
  readonly tryThis: string
  readonly players: readonly DrillPlayer[]
  /** The home player the human controls; they must be listed. */
  readonly human: PlayerRef
  /** The player with the ball at their feet; or give `ball` instead. */
  readonly withBall?: PlayerRef
  /** Where a loose ball lies, metres from the centre spot; or give `withBall` instead. */
  readonly ball?: { readonly x: number; readonly y: number }
  /** The PRNG seed; 1 by default. */
  readonly seed?: number
  /** Shift with a number key picks the rival's tactic, and both start on key 5 (ADR-0021); off by default. */
  readonly tacticKeys?: boolean
  /** The card the referee shows for every foul, instead of rolling one; rolled by default. */
  readonly booking?: 'yellow'
  /**
   * The run starts from this restart, taken by the human: a throw-in from `ball`'s spot, which
   * lies on a touchline, `THROW_IN_INSIDE_M` inside it. The ball is dead until they throw it;
   * opponents keep their distance. By default the ball is in play.
   */
  readonly restart?: 'throwIn'
}

/** The card a foul ended a run with: none, a yellow, a second yellow (a red), or a straight red. */
export type DrillCard = 'none' | 'yellow' | 'secondYellow' | 'red'

/** How a run ended: what `drillEnd` returns, read by the demo's band. */
export type DrillEnd =
  | { readonly kind: 'goal'; readonly side: Side; readonly scorer: number }
  | { readonly kind: 'foul'; readonly by: number; readonly on: number; readonly card: DrillCard }
  | { readonly kind: 'out'; readonly restart: RestartKind }

const STARTERS = 11
/** After a foul with a card, a run plays on this long (2 s, the card's flash) before it ends. */
const CARD_SHOWN_TICKS = 2 * TICKS_PER_SECOND
/** How far in front of the carrier the ball lies, in metres. */
const AT_FEET_M = 0.5
/** Set-aside players stand this far outside the touchline, one every `ASIDE_GAP_M` up it. */
const ASIDE_OUT_M = PITCH_HALF_WIDTH_M + PLAYABLE_MARGIN_M + 1
const ASIDE_GAP_M = 5

/** Where the ball lies for a throw-in from a touchline: this far across from the centre. */
const THROW_IN_X_M = PITCH_HALF_WIDTH_M - THROW_IN_INSIDE_M

/** The engine's slot for a drill player: home are 0–10, away 11–21. */
export function slotOf(ref: PlayerRef): number {
  return ref.side === 'home' ? ref.n : STARTERS + ref.n
}

const named = (ref: PlayerRef): string => `${ref.side} ${ref.n}`

/**
 * Turns a drill into a match ready to step: an average team on each side, with the
 * drill's attribute overrides, run through `validateSheet` and the attribute mapping (P4);
 * every listed player on their spot; the rest set aside; the ball at the carrier's feet or on
 * its spot; and the ball in play, with no kickoff to wait for. Throws, naming the drill,
 * when it cannot be placed: the drills are written by hand, so that is a bug to fix.
 *
 * @example
 * const { sheet, state } = placeDrill(DRILLS[0]!)
 * step(state, [])
 */
export function placeDrill(drill: Drill): { sheet: MatchSheet; state: MatchState } {
  check(drill)
  const sheet = sheetFor(drill)
  const state = createMatch(sheet)
  // A drill is written with home attacking +y, whatever the toss said.
  state.homeEnd = -1
  state.clock.stopped = true
  state.restart.waiting = false
  state.restart.taker = NO_PLAYER
  state.restart.inTicks = 0
  const aside = { home: 0, away: 0 }
  state.players.forEach((p, slot) => {
    const listed = drill.players.find((s) => slotOf(s) === slot)
    p.vx = 0
    p.vy = 0
    p.intent = null
    if (listed === undefined) {
      const k = aside[p.side]++
      p.outOfPlay = true
      p.setAside = true
      p.x = p.side === 'home' ? -ASIDE_OUT_M : ASIDE_OUT_M
      p.y = (k - (STARTERS - 1) / 2) * ASIDE_GAP_M
      p.facing = p.side === 'home' ? 0 : 512
      return
    }
    p.x = listed.x
    p.y = listed.y
    p.yellowCards = listed.booked === true ? 1 : 0
    p.facing = listed.facing ?? (p.side === 'home' ? 256 : 768)
    p.still = listed.does === 'still'
  })
  state.drillBooking = drill.booking ?? null
  const { ball, control } = state
  ball.vx = 0
  ball.vy = 0
  ball.vz = 0
  ball.z = 0
  if (drill.withBall !== undefined) {
    const slot = slotOf(drill.withBall)
    const carrier = state.players[slot]!
    ball.x = carrier.x + AT_FEET_M * cosOf(carrier.facing)
    ball.y = carrier.y + AT_FEET_M * sinOf(carrier.facing)
    ball.lastTouch = slot
    ball.carrier = slot
  } else {
    ball.x = drill.ball!.x
    ball.y = drill.ball!.y
    ball.lastTouch = NO_PLAYER
    ball.carrier = NO_PLAYER
  }
  if (drill.restart === 'throwIn') throwIn(state, slotOf(drill.human))
  anchorToLayout(state, drill.restart === 'throwIn' ? slotOf(drill.human) : ball.lastTouch)
  control.player = slotOf(drill.human)
  return { sheet, state }
}

/**
 * Sets a throw-in up for `taker`, home, from where the ball lies, as the referee would: the
 * taker just behind it facing into the pitch and a little up it, and the ball waiting for them.
 */
function throwIn(state: MatchState, taker: number): void {
  const { restart, ball } = state
  restart.kind = 'throwIn'
  restart.side = 'home'
  restart.x = ball.x
  restart.y = ball.y
  // Home attacks +y in a drill: into the pitch, and half as much up it.
  placeTaker(state, taker, angleOf(-Math.sign(ball.x), 0.5))
}

/**
 * Makes each player's place in the formation their starting spot (#104). The AI's block
 * carries those places with the ball, a share of its x and all of its y, pushed up for the
 * side with it (`withBall`'s, the taker's at a throw-in), so the places are set back by where the ball starts: at the start, each
 * player's place in the block is exactly where they stand.
 */
function anchorToLayout(state: MatchState, withBall: number): void {
  const { ball } = state
  const owner = withBall === NO_PLAYER ? undefined : state.players[withBall]
  for (const p of state.players) {
    if (p.outOfPlay) continue
    // First half: home attacks +y, the formation is not mirrored.
    const { tactic } = state.teams[p.side]
    const push =
      owner !== undefined && owner.side === p.side ? attacking(p.side) * attackPushM(tactic) : 0
    const line = attacking(p.side) * blockLineM(tactic)
    const width = tactic < 50 ? 1 + (TACTIC_NARROW * (tactic - 50)) / 50 : 1
    p.kickoffX = (p.x - BLOCK_SIDEWAYS * ball.x) / width
    p.kickoffY = p.y - ball.y - push - line
  }
}

const attacking = (side: Side): number => (side === 'home' ? 1 : -1)

/**
 * How a run of a drill ended, or null while it goes on: a goal, then a foul, then the ball
 * going out (a restart called). There is no time limit: the clock is stopped. A foul with a card ends it only once the
 * card has been seen for `CARD_SHOWN_TICKS` and any sent-off player has walked off.
 *
 * @example
 * const end = drillEnd(state) // { kind: 'out', restart: 'corner' }
 */
export function drillEnd(state: MatchState): DrillEnd | null {
  const goal = state.events.find((e) => e.type === 'goal')
  if (goal?.type === 'goal') return { kind: 'goal', side: goal.side, scorer: goal.scorer }
  const foul = state.events.find((e) => e.type === 'foul')
  if (foul?.type === 'foul') {
    const card = cardFor(state)
    // A card is shown, and a sent-off player walks off, before the run ends.
    if (card !== 'none' && state.tick - foul.tick < CARD_SHOWN_TICKS) return null
    if (state.players.some((p) => p.walkingOff)) return null
    return { kind: 'foul', by: foul.by, on: foul.on, card }
  }
  if (state.restart.inTicks > 0) return { kind: 'out', restart: state.restart.kind }
  return null
}

/** The card the referee showed for a run's foul: the red outranks the yellow it came with. */
function cardFor(state: MatchState): DrillCard {
  const red = state.events.find((e) => e.type === 'redCard')
  if (red?.type === 'redCard') return red.secondYellow ? 'secondYellow' : 'red'
  return state.events.some((e) => e.type === 'yellowCard') ? 'yellow' : 'none'
}

function check(s: Drill): void {
  const fail = (why: string): never => {
    throw new Error(`Drill ${s.name}: ${why}`)
  }
  const seen = new Set<number>()
  for (const p of s.players) {
    if (!Number.isInteger(p.n) || p.n < 0 || p.n >= STARTERS)
      fail(`${named(p)} is not a player: n goes from 0 (the keeper) to 10`)
    if (seen.has(slotOf(p))) fail(`${named(p)} is listed twice`)
    seen.add(slotOf(p))
  }
  if (s.human.side !== 'home') fail('the human plays home')
  if (!seen.has(slotOf(s.human))) fail(`the human, ${named(s.human)}, is not in the drill`)
  if ((s.withBall === undefined) === (s.ball === undefined))
    fail('give the ball a spot or a player, not both')
  if (s.withBall !== undefined && !seen.has(slotOf(s.withBall)))
    fail(`the carrier, ${named(s.withBall)}, is not in the drill`)
  if (s.restart === 'throwIn') {
    if (s.ball === undefined) fail("a throw-in needs the ball's spot, not a carrier")
    else if (Math.abs(s.ball.x) !== THROW_IN_X_M)
      fail(`a throw-in is taken from a touchline: the ball's x is ±${THROW_IN_X_M}`)
  }
}

function sheetFor(s: Drill): MatchSheet {
  const team = (side: Side) => {
    const base = side === 'home' ? aTeam() : aSheet().away
    const starters = base.starters.map((player, n) => {
      const overrides = s.players.find((p) => p.side === side && p.n === n)?.overrides
      return overrides === undefined ? player : withAttributes(player, overrides)
    })
    return { ...base, starters }
  }
  const sheet = aSheet({ seed: s.seed ?? 1, home: team('home'), away: team('away') })
  const result = validateSheet(sheet)
  if (!result.ok) {
    const why = result.errors.map((e) => `${e.path}: ${e.message}`).join('; ')
    throw new Error(`Drill ${s.name}: its match sheet is not valid: ${why}`)
  }
  return result.value
}
