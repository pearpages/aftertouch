import { describe, expect, it } from 'vitest'
import { MENU_ROWS, MENU_START, menuAfterKey, menuAfterPointer } from './menu.ts'

describe('the menu (#126)', () => {
  it('moves the highlight with the keys, going round', () => {
    expect(menuAfterKey(MENU_START, 'ArrowDown').selected).toBe(1)
    expect(menuAfterKey(MENU_START, 'ArrowUp').selected).toBe(2)
    expect(menuAfterKey({ selected: 2, chosen: null }, 'KeyS').selected).toBe(0)
  })

  it('chooses the highlighted item with Enter or Space', () => {
    expect(menuAfterKey(MENU_START, 'Enter').chosen).toBe('playMatch')
    expect(menuAfterKey({ selected: 1, chosen: null }, 'Space').chosen).toBe('watchMatch')
    expect(menuAfterKey({ selected: 2, chosen: null }, 'Space').chosen).toBe('training')
  })

  it('ignores other keys, Esc included', () => {
    expect(menuAfterKey(MENU_START, 'Escape')).toEqual(MENU_START)
    expect(menuAfterKey(MENU_START, 'KeyF')).toEqual(MENU_START)
  })

  it('highlights the item under the pointer, and a press chooses it', () => {
    const second = MENU_ROWS.topPx + MENU_ROWS.rowPx + 1
    expect(menuAfterPointer(MENU_START, second, false)).toEqual({ selected: 1, chosen: null })
    expect(menuAfterPointer(MENU_START, second, true)).toEqual({
      selected: 1,
      chosen: 'watchMatch',
    })
    expect(menuAfterPointer(MENU_START, MENU_ROWS.topPx, true).chosen).toBe('playMatch')
  })

  it('does nothing for a pointer off the items', () => {
    expect(menuAfterPointer(MENU_START, 10, true)).toEqual(MENU_START)
  })
})
