import type { FlowEvent } from './flow.ts'
import { navKeyOf, rowAt, wrapIndex } from './nav.ts'

/** The menu's items, top to bottom, and the event each sends. */
export const MENU_ITEMS: readonly { readonly label: string; readonly event: FlowEvent }[] = [
  { label: 'PLAY MATCH', event: 'playMatch' },
  { label: 'WATCH MATCH', event: 'watchMatch' },
  { label: 'TRAINING', event: 'training' },
]

/** Where the items sit on the 768 × 432 fine view (ADR-0025): their top, the step between them and their height, in pixels. */
export const MENU_ROWS = { topPx: 272, rowPx: 44, heightPx: 36, count: MENU_ITEMS.length } as const

/** The highlighted item, and the item chosen, if one was. */
export interface MenuState {
  readonly selected: number
  readonly chosen: FlowEvent | null
}

export const MENU_START: MenuState = { selected: 0, chosen: null }

/**
 * The menu after a key: up and down move the highlight, going round; choose picks the
 * highlighted item. Other keys, Esc included, leave it.
 *
 * @example menuAfterKey(MENU_START, 'Enter') // { selected: 0, chosen: 'playMatch' }
 */
export function menuAfterKey(menu: MenuState, code: string): MenuState {
  const key = navKeyOf(code)
  if (key === 'up' || key === 'down')
    return { ...menu, selected: wrapIndex(menu.selected, key === 'up' ? -1 : 1, MENU_ITEMS.length) }
  if (key === 'choose') return { ...menu, chosen: MENU_ITEMS[menu.selected]!.event }
  return menu
}

/**
 * The menu after the pointer moved to, or pressed at, `y` view pixels down: over an item it
 * highlights it, and a press chooses it.
 *
 * @example menuAfterPointer(MENU_START, 320, true) // { selected: 1, chosen: 'watchMatch' }
 */
export function menuAfterPointer(menu: MenuState, y: number, pressed: boolean): MenuState {
  const row = rowAt(y, MENU_ROWS)
  if (row === null) return menu
  return { selected: row, chosen: pressed ? MENU_ITEMS[row]!.event : menu.chosen }
}
