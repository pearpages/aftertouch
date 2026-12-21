import type { MenuKey } from '../ports.ts'

const KEYS: Readonly<Record<string, MenuKey>> = {
  ArrowUp: 'up',
  KeyI: 'up',
  ArrowDown: 'down',
  KeyK: 'down',
  ArrowLeft: 'left',
  KeyJ: 'left',
  ArrowRight: 'right',
  KeyL: 'right',
  Enter: 'choose',
  NumpadEnter: 'choose',
  Escape: 'back',
}

/**
 * What the key with `code` does on a menu (#171), or null: the arrows or I J K L move, Enter
 * chooses, Esc goes back.
 *
 * @example menuKeyOf('KeyL') // 'right'
 */
export const menuKeyOf = (code: string): MenuKey | null => KEYS[code] ?? null
