import type { HumanSide, Position, Side } from '@aftertouch/contract'
import type { BinaryAngle } from '../math/angle.ts'
import type { Rng } from '../math/rng.ts'
import type { PlayerParams } from './attributes.ts'
import type { Clock } from './clock.ts'
import type { EngineEvent } from './events.ts'

/**
 * Everything about a match in progress: plain data that can be cloned, hashed and replayed
 * (P2, P10). The systems change it in place inside `step`; nothing else does.
 */
export interface MatchState {
  /** Ticks since kickoff, at 60 a second. */
  tick: number
  rng: Rng
  ball: Ball
  /** 22 players: slots 0–10 home, 11–21 away, in the order of the sheet's starters. */
  players: PlayerBody[]
  /** Everything that happened, in order. Only `emit` appends to it. */
  events: EngineEvent[]
  /** A dead ball waiting to come back into play. */
  restart: Restart
  clock: Clock
  /** Ticks of live play each side was last to touch the ball, for possession. */
  possession: { home: number; away: number }
  control: Control
}

/** Which player the human controls; the AI plays everyone else. */
export interface Control {
  /** The human's side, or 'none' when the AI plays both (a simulated match). */
  readonly side: HumanSide
  /** The controlled player's slot, or −1 with no human. */
  player: number
  /** A switch command asked to change player this tick. */
  switchRequested: boolean
  /** Ticks left in which control stays where a switch put it, not following the ball. */
  heldTicks: number
}

/** How play starts again: the kickoff, or after the ball went out. Free kicks come with #16. */
export type RestartKind = 'kickoff' | 'throwIn' | 'corner' | 'goalKick'

/**
 * The next or current restart (#15). While `inTicks` > 0 the ball is dead. At 0 the referee
 * sets it up: the ball still at `x`, `y` (the kickoff lines everyone up), the taker beside it,
 * opponents kept away. Then it `waiting`s: only `taker` may play it, turning on the spot until
 * they kick. Their kick restarts play.
 */
export interface Restart {
  inTicks: number
  kind: RestartKind
  /** The side that takes it. */
  side: Side
  x: number
  y: number
  waiting: boolean
  /** The taker's slot while `waiting`, otherwise −1. */
  taker: number
  /** Ticks the ball has waited for its taker (the AI's takes it after a short delay). */
  waitedTicks: number
}

/** The ball, in metres and metres per tick. `z` is its height above the grass. */
export interface Ball {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  /** The slot of the last player to touch it, or −1. */
  lastTouch: number
  /** Ticks left when no player can touch it, just after a kick. */
  untouchableTicks: number
  aftertouch: Aftertouch
}

/** The kick that aftertouch can still steer (ADR-0012). */
export interface Aftertouch {
  /** The kicker's slot. */
  by: number
  /** The direction the ball was kicked. */
  angle: BinaryAngle
  /** Ticks left to steer it; 0 when the window has closed. */
  ticksLeft: number
}

export interface PlayerBody {
  readonly id: string
  readonly side: Side
  readonly position: Position
  readonly params: PlayerParams
  /** The player's kickoff spot in the first half; mirrored in the second. */
  readonly kickoffX: number
  readonly kickoffY: number
  x: number
  y: number
  vx: number
  vy: number
  facing: BinaryAngle
  /** Where the player is trying to run, or null to stand. Set by move commands. */
  intent: BinaryAngle | null
  /** The power of a kick asked for this tick, 0–1, or −1 for none. Set by kick commands. */
  kickPower: number
}
