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
