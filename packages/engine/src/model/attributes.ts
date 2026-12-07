/**
 * The only reader of raw attributes in the engine (P4). It turns a player's attributes into
 * the parameters the systems use, along the curves in docs/attribute-mapping.md. Those curves
 * are provisional and linear until #5.
 */
import type { PlayerSheet } from '@aftertouch/contract'
import { TICKS_PER_SECOND } from './time.ts'

export interface PlayerParams {
  /** Top running speed, in metres per tick. */
  readonly topSpeedMPerTick: number
  /** Speed gained per tick when accelerating, in metres per tick per tick. */
  readonly accelerationMPerTick2: number
  /** How much faster than the player the ball leaves a dribbling touch, in metres per tick. */
  readonly dribblePushMPerTick: number
}

/** Where an attribute sits between 1 and 99, as 0–1. */
const unit = (a: number): number => (a - 1) / 98

/** Top speed: 6 m/s at pace 1 to 9 m/s at pace 99. */
const TOP_SPEED_MPS = { at1: 6, at99: 9 }
/** Seconds from standing to top speed: 2.0 at pace 1 to 1.2 at pace 99. */
const TIME_TO_TOP_SPEED_S = { at1: 2.0, at99: 1.2 }
/** Dribble push: 4.0 m/s at dribbling 1 to 1.5 m/s at dribbling 99. */
const DRIBBLE_PUSH_MPS = { at1: 4.0, at99: 1.5 }

const along = (curve: { at1: number; at99: number }, a: number): number =>
  curve.at1 + (curve.at99 - curve.at1) * unit(a)

/**
 * A player's engine parameters, read once at kickoff.
 *
 * @example toParams(sheet.home.starters[0]).topSpeedMPerTick // 0.13… at pace 62
 */
export function toParams(player: PlayerSheet): PlayerParams {
  const { pace, dribbling } = player.attributes
  const topSpeedMPerTick = along(TOP_SPEED_MPS, pace) / TICKS_PER_SECOND
  const ticksToTop = along(TIME_TO_TOP_SPEED_S, pace) * TICKS_PER_SECOND
  return {
    topSpeedMPerTick,
    accelerationMPerTick2: topSpeedMPerTick / ticksToTop,
    dribblePushMPerTick: along(DRIBBLE_PUSH_MPS, dribbling) / TICKS_PER_SECOND,
  }
}
