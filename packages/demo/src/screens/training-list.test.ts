import { describe, expect, it } from 'vitest'
import {
  LIST,
  drillAt,
  listAfterKey,
  listAfterPointer,
  listRows,
  listStart,
  shownRows,
  wrapWords,
} from './training-list.ts'

const drills = [
  { name: 'short-pass', group: 'Passing' },
  { name: 'win-it-back', group: 'Winning the ball back' },
  { name: 'one-two', group: 'Passing' },
]
const rows = listRows(drills)

/** Forty drills in eight groups: more than one screen. */
const many = listRows(
  Array.from({ length: 40 }, (_, i) => ({ name: `drill-${i}`, group: `Group ${i % 8}` })),
)

describe('the Training list (#127)', () => {
  it('lists each group once, in the order its first drill comes, with its drills under it', () => {
    expect(rows).toEqual([
      { kind: 'group', label: 'Passing' },
      { kind: 'drill', drill: 0, label: 'short-pass' },
      { kind: 'drill', drill: 2, label: 'one-two' },
      { kind: 'group', label: 'Winning the ball back' },
      { kind: 'drill', drill: 1, label: 'win-it-back' },
    ])
  })

  it('moves through the drills in the order shown, skipping headings and going round', () => {
    let list = listStart(rows)
    list = listAfterKey(list, 'ArrowDown', rows).state
    expect(list.selected).toBe(2)
    list = listAfterKey(list, 'KeyS', rows).state
    expect(list.selected).toBe(1)
    list = listAfterKey(list, 'ArrowDown', rows).state
    expect(list.selected).toBe(0)
    expect(listAfterKey(list, 'ArrowUp', rows).state.selected).toBe(1)
  })

  it('plays the highlighted drill on Enter, leaves on Esc, and ignores other keys', () => {
    const list = listStart(rows, 2)
    expect(listAfterKey(list, 'Enter', rows).action).toEqual({ kind: 'play', drill: 2 })
    expect(listAfterKey(list, 'Escape', rows).action).toEqual({ kind: 'back' })
    expect(listAfterKey(list, 'KeyF', rows)).toEqual({ state: list, action: { kind: 'none' } })
  })

  it('scrolls past one screen to keep the highlight on it, and back round to the top', () => {
    let list = listStart(many)
    for (let i = 0; i < 39; i++) {
      list = listAfterKey(list, 'ArrowDown', many).state
      const row = many.findIndex((r) => r.kind === 'drill' && r.drill === list.selected)
      expect(row).toBeGreaterThanOrEqual(list.firstRow)
      expect(row).toBeLessThan(list.firstRow + LIST.visibleRows)
    }
    expect(list.firstRow).toBe(many.length - LIST.visibleRows)
    list = listAfterKey(list, 'ArrowDown', many).state
    expect(list.firstRow).toBe(0)
    expect(shownRows(list, many)).toHaveLength(LIST.visibleRows)
  })

  it('opens on the drill last played, its heading in view', () => {
    const last = many.findLast((r) => r.kind === 'drill')!
    const drill = last.kind === 'drill' ? last.drill : -1
    const list = listStart(many, drill)
    expect(list.selected).toBe(drill)
    expect(list.firstRow).toBe(many.length - LIST.visibleRows)
    expect(listStart(rows, 1).firstRow).toBe(0)
  })

  it('highlights the drill under the pointer, plays it on a press, and ignores headings', () => {
    const list = listStart(rows)
    const rowY = (i: number) => LIST.topPx + i * LIST.rowPx + 1
    expect(drillAt(list, rowY(0), rows)).toBe(null)
    expect(drillAt(list, rowY(4), rows)).toBe(1)
    expect(drillAt(list, rowY(5), rows)).toBe(null)
    expect(drillAt(list, LIST.topPx - 1, rows)).toBe(null)
    expect(drillAt(list, rowY(LIST.visibleRows), rows)).toBe(null)
    expect(listAfterPointer(list, rowY(2), false, rows)).toEqual({
      state: { ...list, selected: 2 },
      action: { kind: 'none' },
    })
    expect(listAfterPointer(list, rowY(4), true, rows).action).toEqual({ kind: 'play', drill: 1 })
    expect(listAfterPointer(list, rowY(0), true, rows).action).toEqual({ kind: 'none' })
  })

  it('finds the drill under the pointer on a scrolled list', () => {
    // Group 0 holds drills 0, 8, 16, 24 and 32: its fourth row is drill 16.
    expect(drillAt({ selected: 0, firstRow: 3 }, LIST.topPx + 1, many)).toBe(16)
  })
})

describe('wrapWords: a description in lines', () => {
  it('breaks at spaces within the width', () => {
    expect(wrapWords('Pass to one of your two free team-mates', 16, 5)).toEqual([
      'Pass to one of',
      'your two free',
      'team-mates',
    ])
  })

  it('ends the last line in ... when the text goes on', () => {
    expect(wrapWords('Pass to a free team-mate', 10, 2)).toEqual(['Pass to a', 'free...'])
  })

  it('cuts a word longer than a line', () => {
    expect(wrapWords('abcdefghijkl', 5, 3)).toEqual(['abcde'])
    expect(wrapWords('', 5, 3)).toEqual([])
  })
})
