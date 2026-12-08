import type { PlayerParams } from './attributes.ts'
import {
  FORCE_FIRM_FROM,
  FORCE_FULL_FROM,
  STEAL_FORCE_SHARE,
  STEAL_FOUL_SHARE_FULL,
  TACKLE_CLEAN_SHIFT,
  TACKLE_REACH_SHARE,
} from './tuning/physics.ts'

/** A steal's or a tackle's force band (ADR-0020): an index into the tuning's tables. */
export const SOFT = 0
export const FIRM = 1
export const FULL = 2

/**
 * The band of a force, 0–1: soft below 0.4, full from 0.8, firm between.
 *
 * @example forceBand(0.5) // FIRM
 */
export const forceBand = (power: number): number =>
  power >= FORCE_FULL_FROM ? FULL : power >= FORCE_FIRM_FROM ? FIRM : SOFT

/**
 * The chance a steal by a defender locked on the carrier takes the ball (#57): 0.5, plus the
 * stealer's `tackling`, less the carrier's `dribbling`: 0.2 to 0.8.
 *
 * @example stealChance(defender.params, carrier.params) // 0.5 when they are equal
 */
export const stealChance = (stealer: PlayerParams, carrier: PlayerParams): number =>
  0.5 + stealer.stealSkill - carrier.holdSkill

/**
 * What a steal at force band `band` does with `roll` (0–1, from the match's seeded PRNG): under
 * `chance` (`stealChance`) times the band's share it takes the ball; at full force, a roll in
 * the top 5% fouls the carrier; anything else misses.
 *
 * @example stealOutcome(0.5, SOFT, 0.3) // 'none': a soft steal wins only under 0.2
 */
export function stealOutcome(chance: number, band: number, roll: number): TackleOutcome {
  if (roll < chance * STEAL_FORCE_SHARE[band]!) return 'ball'
  if (band === FULL && roll >= 1 - STEAL_FOUL_SHARE_FULL) return 'foul'
  return 'none'
}

/** How far a tackle at force band `band` reaches, in metres. */
export const tackleReachM = (params: PlayerParams, band: number): number =>
  params.tackleReachM * TACKLE_REACH_SHARE[band]!

/** A tackle's clean chance at force band `band`, within 0–1. */
export const cleanChanceAt = (params: PlayerParams, band: number): number =>
  Math.min(1, Math.max(0, params.cleanTackleChance + TACKLE_CLEAN_SHIFT[band]!))

/** What a tackle did this tick: nothing yet, took the ball, or fouled the player. */
export type TackleOutcome = 'none' | 'ball' | 'foul'

/**
 * Is this tackle a foul? A pure decision (#16): a tackle that reaches the ball but no opponent
 * is clean; one that reaches an opponent but not the ball is a foul; one that reaches both
 * takes the ball when `roll` (0–1, from the match's seeded PRNG) is under `cleanChance`, and
 * is a foul otherwise. Reaching neither does nothing yet.
 *
 * @example tackleOutcome(true, true, 0.3, 0.75) // 'ball'
 */
export function tackleOutcome(
  reachesBall: boolean,
  reachesPlayer: boolean,
  roll: number,
  cleanChance: number,
): TackleOutcome {
  if (!reachesBall) return reachesPlayer ? 'foul' : 'none'
  if (!reachesPlayer) return 'ball'
  return roll < cleanChance ? 'ball' : 'foul'
}
