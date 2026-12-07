import type { Side } from '@aftertouch/contract'

/** A goal line: −1 is the goal at y = −52.5, +1 the one at y = +52.5. */
export type End = -1 | 1

/**
 * The end a side defends in a half: home defends −1 in the first half, and the ends change at
 * half-time. A side attacks the other end.
 *
 * @example defendedEnd('home', 2) // 1
 */
export function defendedEnd(side: Side, half: 1 | 2): End {
  const firstHalf: End = side === 'home' ? -1 : 1
  return half === 1 ? firstHalf : (-firstHalf as End)
}
