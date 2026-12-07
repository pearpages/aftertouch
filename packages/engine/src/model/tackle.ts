import type { PlayerParams } from './attributes.ts'

/**
 * The chance a steal by a defender locked on the carrier takes the ball (#57): 0.5, plus the
 * stealer's `tackling`, less the carrier's `dribbling`: 0.2 to 0.8.
 *
 * @example stealChance(defender.params, carrier.params) // 0.5 when they are equal
 */
export const stealChance = (stealer: PlayerParams, carrier: PlayerParams): number =>
  0.5 + stealer.stealSkill - carrier.holdSkill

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
