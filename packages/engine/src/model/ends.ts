import type { Side } from '@aftertouch/contract'

/** A goal line: −1 is the goal at y = −52.5, +1 the one at y = +52.5. */
export type End = -1 | 1

/**
 * The end a side defends now: home defends `homeEnd` in the first half, as the toss decided,
 * and the ends change at half-time. A side attacks the other end.
 *
 * @example defendedEnd(state, 'home') // −1 in the first half after a toss of −1
 */
export function defendedEnd(
  state: { readonly homeEnd: End; readonly clock: { readonly half: 1 | 2 } },
  side: Side,
): End {
  const firstHalf = side === 'home' ? state.homeEnd : -state.homeEnd
  return (state.clock.half === 1 ? firstHalf : -firstHalf) as End
}

/**
 * +1 while home defends −y, −1 while it defends +y: what kickoff places, written with home
 * defending −y, are multiplied by.
 */
export const endsMirror = (state: {
  readonly homeEnd: End
  readonly clock: { readonly half: 1 | 2 }
}): 1 | -1 => (defendedEnd(state, 'home') === -1 ? 1 : -1)

/**
 * The toss (P2: from the seeded PRNG): the end home defends in the first half.
 *
 * @example tossEnds(0.3) // −1: home attacks +y first
 */
export const tossEnds = (roll: number): End => (roll < 0.5 ? -1 : 1)
