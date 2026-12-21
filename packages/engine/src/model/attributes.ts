/**
 * The only reader of raw attributes in the engine (P4). It turns a player's attributes into
 * the parameters the systems use, along the curves in docs/attribute-mapping.md. Those curves
 * are provisional and linear until #5.
 */
import { ATTRIBUTE_KEYS, type PlayerSheet } from '@aftertouch/contract'
import { TICKS_PER_SECOND } from './time.ts'

export interface PlayerParams {
  /** Top running speed, in metres per tick. */
  readonly topSpeedMPerTick: number
  /** Speed gained per tick when accelerating, in metres per tick per tick. */
  readonly accelerationMPerTick2: number
  /** How far ahead of the running carrier the ball stays (#68), in metres. */
  readonly dribbleLeadM: number
  /** How far ahead a tackle reaches the ball or the player, in metres. */
  readonly tackleReachM: number
  /** When a tackle reaches both ball and player, the chance it takes the ball cleanly, 0–1. */
  readonly cleanTackleChance: number
  /** How far from a keeper's body their hands reach the ball, diving or standing, in metres. */
  readonly diveReachM: number
  /** Ticks a keeper takes to dive at a shot coming at goal (#45). */
  readonly reactionTicks: number
  /** The chance a shot in a keeper's hands is caught, not parried, 0–1, before its pace (#45). */
  readonly catchChance: number
  /** The most a pass lands from its team-mate's feet (#69), in metres. */
  readonly passErrorM: number
  /** Added to the chance of a steal this player tries, 0–0.3 (`stealChance`). */
  readonly stealSkill: number
  /** Taken off the chance of a steal tried against this player, 0–0.3 (`stealChance`). */
  readonly holdSkill: number
  /** Energy a sprint uses each tick (#56): a full bar lasts 2 s at stamina 1 to 4 s at 99 (#132). */
  readonly sprintDrainPerTick: number
}

/** Where an attribute sits between 1 and 99, as 0–1. */
const unit = (a: number): number => (a - 1) / 98

/** Top speed: 7.5 m/s at pace 1 to 11.25 m/s at pace 99 (#132). */
const TOP_SPEED_MPS = { at1: 7.5, at99: 11.25 }
/** Seconds from standing to top speed: 1.6 at pace 1 to 0.96 at pace 99 (#132). */
const TIME_TO_TOP_SPEED_S = { at1: 1.6, at99: 0.96 }
/** Dribble lead: 0.7 m at dribbling 1 to 0.3 m at dribbling 99. */
const DRIBBLE_LEAD_M = { at1: 0.7, at99: 0.3 }
/** Tackle reach: 0.8 m at tackling 1 to 1.4 m at tackling 99. */
const TACKLE_REACH_M = { at1: 0.8, at99: 1.4 }
/** Clean-tackle chance when both are in reach: 0.5 at tackling 1 to 0.9 at tackling 99. */
const CLEAN_TACKLE_CHANCE = { at1: 0.5, at99: 0.9 }

/** Dive reach: 1.4 m at keeping 1 to 2.8 m at keeping 99; twice life size, like the goal's width (#109). */
const DIVE_REACH_M = { at1: 1.4, at99: 2.8 }
/** Reaction: 0.35 s at keeping 1 to 0.1 s at keeping 99 (#45). */
const REACTION_S = { at1: 0.35, at99: 0.1 }
/** Catch chance: 0.2 at keeping 1 to 0.7 at keeping 99 (#45). */
const CATCH_CHANCE = { at1: 0.2, at99: 0.7 }
/** Pass error: 4 m at passing 1 to 0.5 m at passing 99. */
const PASS_ERROR_M = { at1: 4, at99: 0.5 }
/** Steal and hold skill: 0 at 1 to 0.3 at 99, from tackling and dribbling. */
const STEAL_SKILL = { at1: 0, at99: 0.3 }
const HOLD_SKILL = { at1: 0, at99: 0.3 }
/** Seconds a full energy bar lasts sprinting: 2 at stamina 1 to 4 at stamina 99 (#132). */
const SPRINT_SECONDS = { at1: 2, at99: 4 }

const along = (curve: { at1: number; at99: number }, a: number): number =>
  curve.at1 + (curve.at99 - curve.at1) * unit(a)

/**
 * A player's engine parameters, read once at kickoff.
 *
 * @example toParams(sheet.home.starters[0]).topSpeedMPerTick // 0.13… at pace 62
 */
export function toParams(player: PlayerSheet): PlayerParams {
  const { pace, dribbling, tackling, keeping, passing, stamina } = player.attributes
  const topSpeedMPerTick = along(TOP_SPEED_MPS, pace) / TICKS_PER_SECOND
  const ticksToTop = along(TIME_TO_TOP_SPEED_S, pace) * TICKS_PER_SECOND
  return {
    topSpeedMPerTick,
    accelerationMPerTick2: topSpeedMPerTick / ticksToTop,
    dribbleLeadM: along(DRIBBLE_LEAD_M, dribbling),
    tackleReachM: along(TACKLE_REACH_M, tackling),
    cleanTackleChance: along(CLEAN_TACKLE_CHANCE, tackling),
    diveReachM: along(DIVE_REACH_M, keeping),
    reactionTicks: along(REACTION_S, keeping) * TICKS_PER_SECOND,
    catchChance: along(CATCH_CHANCE, keeping),
    passErrorM: along(PASS_ERROR_M, passing),
    stealSkill: along(STEAL_SKILL, tackling),
    holdSkill: along(HOLD_SKILL, dribbling),
    sprintDrainPerTick: 1 / (along(SPRINT_SECONDS, stamina) * TICKS_PER_SECOND),
  }
}

/** One of the eight attributes of Futbol Manager's model. */
export type AttributeName = (typeof ATTRIBUTE_KEYS)[number]

/** A player's eight attributes, 1–99, always in the same order: pace first, stamina last. */
export type AttributeProfile = readonly { readonly name: AttributeName; readonly value: number }[]

/**
 * A player's attributes as the sheet gives them, for a screen to show (#169): the one way
 * raw attributes leave the engine (P4). Not on the tick path: it allocates.
 *
 * @example attributeProfile(sheet.home.bench[0])[0] // { name: 'pace', value: 62 }
 */
export function attributeProfile(player: PlayerSheet): AttributeProfile {
  return ATTRIBUTE_KEYS.map((name) => ({ name, value: player.attributes[name] }))
}
