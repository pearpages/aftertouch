import type { Formation, HumanSide, Position, Side } from '@aftertouch/contract'
import type { BinaryAngle } from '../math/angle.ts'
import type { Rng } from '../math/rng.ts'
import type { End } from './ends.ts'
import type { PlayerParams } from './attributes.ts'
import type { Clock } from './clock.ts'
import type { EngineEvent } from './events.ts'

/**
 * No player: what a field that holds a player's slot (who last touched the ball, who fouled,
 * the nearest found) holds when there is nobody. Never a real slot, which runs 0–21.
 */
export const NO_PLAYER = -1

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
  /** A foul the physics saw this tick, for the referee to give: `NO_PLAYER` for none. */
  foul: Foul
  /**
   * The card a drill has the referee show for every foul instead of rolling one, so the drill
   * is sure to show it; null in a match, where cards are always rolled.
   */
  drillBooking: 'yellow' | null
  clock: Clock
  /** The end home defends in the first half, as the toss decided; the ends change at half-time. */
  homeEnd: End
  /** Ticks of live play each side was last to touch the ball, for possession. */
  possession: { home: number; away: number }
  control: Control
  /** Each side's formation and tactic slider: the sheet's, until a `tactic` command (ADR-0021). */
  teams: { home: TeamTactic; away: TeamTactic }
  /** Each side's bench from the sheet, and the substitutions made from it. */
  benches: { home: Bench; away: Bench }
}

/** A side's bench: who can come on, and how many have. */
export interface Bench {
  /** In the sheet's order, each with their params worked out at kickoff (P11). */
  readonly players: readonly BenchPlayer[]
  /** Substitutions made so far: at most `SUBS_PER_SIDE`. */
  subsMade: number
}

export interface BenchPlayer {
  readonly id: string
  readonly params: PlayerParams
  /** Has come on: they cannot come on twice. */
  used: boolean
}

/** How a side plays: one of the manager's formations, and the tactic slider, 0–100. */
export interface TeamTactic {
  formation: Formation
  tactic: number
}

/** `Control.heldTouch` when no switch holds control. */
export const NO_HOLD = -2

/** Which player the human controls; the AI plays everyone else. */
export interface Control {
  /** The human's side, or 'none' when the AI plays both (a simulated match). */
  readonly side: HumanSide
  /** The controlled player's slot, or `NO_PLAYER` with no human. */
  player: number
  /** A switch command asked to change player this tick. */
  switchRequested: boolean
  /**
   * After a switch, the ball's last touch when it was made (`NO_PLAYER` a loose ball): control stays
   * with the chosen player, not following the ball, until someone else touches it. −2 when no
   * switch holds control.
   */
  heldTouch: number
  /**
   * The team-mate whose touch last took control, or `NO_PLAYER` (#55): a touch hands control over once,
   * so a switch made while the side keeps the ball is not undone by the same touch.
   */
  received: number
}

/** A foul seen by the physics and given by the referee in the same tick. */
export interface Foul {
  /** The slot that fouled, or `NO_PLAYER` for none. */
  by: number
  on: number
  x: number
  y: number
  /** How it happened, which the referee books by. */
  kind: FoulKind
}

/**
 * How a foul happened, from mild to worst: the referee's cards follow it (#17). A full-force
 * tackle is reckless (ADR-0020).
 */
export type FoulKind = 'standing' | 'slide' | 'slideFromBehind' | 'reckless' | 'recklessFromBehind'

/** How play starts again: the kickoff, after the ball went out, or after a foul. */
export type RestartKind = 'kickoff' | 'throwIn' | 'corner' | 'goalKick' | 'freeKick' | 'penalty'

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
  /**
   * The taker's slot while `waiting`, and after their kick until another player touches the
   * ball (so a goal straight from a penalty is known); otherwise `NO_PLAYER`.
   */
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
  /** The slot of the last player to touch it, or `NO_PLAYER`. */
  lastTouch: number
  /** Ticks left when no player can touch it, just after a kick. */
  untouchableTicks: number
  /**
   * The slot of the player with it under close control (#68), or `NO_PLAYER`. A touch sets it; a kick,
   * a pass, a block, a parry, a tackle, a steal or a restart frees it, so a passer has to reach
   * the ball again, nearest of all, to take it back.
   */
  carrier: number
  /** The team-mate a pass in flight is going to (#75), or `NO_PLAYER`: into space, or not a pass. A touch clears it. */
  passTo: number
  /**
   * The pass in flight went into space (#92): `passTo` is its runner, who has the human's
   * control at once and, holding no direction, runs onto it. Read only while `passTo` !== `NO_PLAYER`.
   */
  passIntoSpace: boolean
  /**
   * The keeper holding it in their hands (#45), or `NO_PLAYER`. No rival can take it until they kick or
   * pass it, or carry it out of their box.
   */
  hands: number
  /** Ticks the keeper in `hands` has held it. */
  handsTicks: number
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
  /** The player in this slot: a starter's id, or a bench player's after a substitution. */
  id: string
  readonly side: Side
  /** The sheet's position, until a new formation moves them to another bank (ADR-0021). */
  position: Position
  /** The slot's player's params: the newcomer's after a substitution. */
  params: PlayerParams
  /**
   * The player's place in the formation: their kickoff spot in the first half, mirrored in the
   * second, and the place the AI's block carries with the ball. A drill sets it from its
   * layout, so its players hold their shape around their starting spots (#104).
   */
  kickoffX: number
  kickoffY: number
  x: number
  y: number
  vx: number
  vy: number
  facing: BinaryAngle
  /** Where the player is trying to run, or null to stand. Set by move commands. */
  intent: BinaryAngle | null
  /** The player asks to sprint (#56), kept until the next sprint command. */
  sprinting: boolean
  /** Sprint energy, 0–1: a sprint uses it, and it refills otherwise. */
  energy: number
  /** Sprinting this tick: running with the sprint asked for and energy to spend. */
  boosting: boolean
  /** The power of a kick asked for this tick, 0–1, or −1 for none. Set by kick and pass commands. */
  kickPower: number
  /** The kick asked for this tick is a pass to a team-mate (#54). */
  kickIsPass: boolean
  /** A tackle asked for this tick. Set by tackle commands. */
  tackleAsked: boolean
  /** The force band of the tackle asked for or under way (ADR-0020): 0 soft, 1 firm, 2 full. */
  tackleForce: number
  /** A steal asked for this tick (#57). Set by steal commands. */
  stealAsked: boolean
  /** The force band of the steal asked for (ADR-0020). */
  stealForce: number
  /** Ticks before a failed steal can be tried again. */
  stealCooldownTicks: number
  /**
   * Ticks left out of reach of steals and tackles after winning the ball from a rival (ADR-0027):
   * nobody can steal from them, tackle them, or tackle the ball off them while > 0.
   */
  graceTicks: number
  /**
   * The opposing carrier this player is locked on (#57), or `NO_PLAYER`: within 1.5 m of them, kept
   * until 2.5 m. Locked and holding no direction, the player shadows the carrier, goal-side.
   */
  lockedOn: number
  /** Ticks left of a tackle under way: it can take the ball, or foul, while > 0. */
  tackleTicks: number
  /** The tackle under way is a slide (the player shoots forward, then is down). */
  sliding: boolean
  /** Ticks left on the ground after a slide or a dive: the player cannot move or tackle. */
  downTicks: number
  /** Ticks left of a keeper's dive: they fly sideways, their hands reaching for the ball (#17, #45). */
  diveTicks: number
  /** Ticks a keeper has seen a shot coming at their goal (#45): they dive after their reaction time. */
  readTicks: number
  /** Yellow cards so far: a second one is a red (#17). */
  yellowCards: number
  /**
   * Out of play: sent off, or set aside by a drill. Every system leaves them out; the team
   * plays a man down.
   */
  outOfPlay: boolean
  /**
   * Sent off and still walking off the pitch, to the nearest touchline: out of play, but on
   * screen until they reach it and are parked beyond it.
   */
  walkingOff: boolean
  /** Set aside by a drill (#85): out of play, standing greyed beside the pitch. */
  setAside: boolean
  /**
   * Stands still in a drill (#85): while the AI plays them they get no commands, and they
   * neither lock on nor dive. They still touch the ball, and the human may take them over.
   */
  still: boolean
  /**
   * The AI's passing angle for this player off the ball (#104): −1 for their place in the
   * block, or 0–7 for the spot `LANE_STEP_M` around it at that eighth of a turn. Chosen every
   * `LANE_EVERY_TICKS`, so the player does not flicker between spots.
   */
  spot: number
}
