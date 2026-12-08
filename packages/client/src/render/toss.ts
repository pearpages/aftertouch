import type { Side } from '@aftertouch/contract'

/** The share of the toss the coin spins for; it shows the result after. */
const SPIN_SHARE = 0.6
/** Half turns the coin makes before it lands: even lands home's face up, odd away's. */
const HALF_TURNS = 12
/** How high the coin rises at the top of its spin, in pixels. */
const LIFT_PX = 30

/**
 * The team the toss sends up the screen in the first half: home when it defends −y (the
 * engine's `homeEnd`), away otherwise.
 *
 * @example tossWinner(-1) // 'home'
 */
export const tossWinner = (homeEnd: -1 | 1): Side => (homeEnd === -1 ? 'home' : 'away')

/**
 * The coin at `progress` 0–1 through the toss: the face showing (home's or away's), its width
 * as a share of a full face (0 edge on, 1 flat), how high it is, and whether it has landed. It
 * spins fast and slows, over a rise and fall, to land flat on `lands`.
 *
 * @example tossCoin(1, 'away') // { face: 'away', width: 1, liftPx: 0, landed: true }
 */
export function tossCoin(
  progress: number,
  lands: Side,
): { face: Side; width: number; liftPx: number; landed: boolean } {
  if (progress >= SPIN_SHARE) return { face: lands, width: 1, liftPx: 0, landed: true }
  const s = progress / SPIN_SHARE
  const eased = 1 - (1 - s) * (1 - s)
  const halfTurns = HALF_TURNS + (lands === 'home' ? 0 : 1)
  const cos = Math.cos(eased * halfTurns * Math.PI)
  // Home's face is up while cos > 0: landing on away's takes an odd number of half turns.
  const face: Side = cos >= 0 ? 'home' : 'away'
  return { face, width: Math.abs(cos), liftPx: LIFT_PX * 4 * s * (1 - s), landed: false }
}
