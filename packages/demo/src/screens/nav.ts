/** What a key does on a menu or a list (#126): move, choose, or go back. */
export type NavKey = 'up' | 'down' | 'choose' | 'back'

const KEYS: Readonly<Record<string, NavKey>> = {
  ArrowUp: 'up',
  KeyW: 'up',
  KeyI: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  KeyK: 'down',
  Enter: 'choose',
  NumpadEnter: 'choose',
  Space: 'choose',
  Escape: 'back',
}

/**
 * What the key with `code` does on a menu, or null: the arrows, W and S, or I and K (the
 * game's own up and down) move; Enter and Space choose; Esc goes back.
 *
 * @example navKeyOf('KeyS') // 'down'
 */
export const navKeyOf = (code: string): NavKey | null => KEYS[code] ?? null

/**
 * The index `by` places from `index` in a list of `count`, going round at the ends.
 *
 * @example wrapIndex(0, -1, 3) // 2
 */
export const wrapIndex = (index: number, by: number, count: number): number =>
  (((index + by) % count) + count) % count

/**
 * The row of a list under a point `y` pixels down the screen, or null between or beyond the
 * rows: rows start at `topPx`, one every `rowPx`, each `heightPx` tall.
 *
 * @example rowAt(70, { topPx: 60, rowPx: 20, heightPx: 14, count: 2 }) // 0
 */
export function rowAt(
  y: number,
  rows: { topPx: number; rowPx: number; heightPx: number; count: number },
): number | null {
  if (y < rows.topPx) return null
  const row = Math.floor((y - rows.topPx) / rows.rowPx)
  if (row >= rows.count) return null
  return y - rows.topPx - row * rows.rowPx < rows.heightPx ? row : null
}
