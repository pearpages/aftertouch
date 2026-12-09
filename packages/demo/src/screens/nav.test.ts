import { describe, expect, it } from 'vitest'
import { navKeyOf, rowAt, wrapIndex } from './nav.ts'

describe('navKeyOf: the keys on a menu (#126)', () => {
  it.each([
    ['ArrowUp', 'up'],
    ['KeyW', 'up'],
    ['KeyI', 'up'],
    ['ArrowDown', 'down'],
    ['KeyS', 'down'],
    ['KeyK', 'down'],
    ['Enter', 'choose'],
    ['NumpadEnter', 'choose'],
    ['Space', 'choose'],
    ['Escape', 'back'],
  ])('reads %s as %s', (code, key) => {
    expect(navKeyOf(code)).toBe(key)
  })

  it('leaves other keys alone', () => {
    expect(navKeyOf('KeyF')).toBe(null)
  })
})

describe('wrapIndex', () => {
  it('steps through the list and goes round at both ends', () => {
    expect(wrapIndex(0, 1, 3)).toBe(1)
    expect(wrapIndex(2, 1, 3)).toBe(0)
    expect(wrapIndex(0, -1, 3)).toBe(2)
    expect(wrapIndex(0, 1, 1)).toBe(0)
  })
})

describe('rowAt: the row under a point', () => {
  const rows = { topPx: 60, rowPx: 20, heightPx: 14, count: 3 }
  it('finds the row the point is on', () => {
    expect(rowAt(60, rows)).toBe(0)
    expect(rowAt(73, rows)).toBe(0)
    expect(rowAt(80, rows)).toBe(1)
    expect(rowAt(113, rows)).toBe(2)
  })

  it('is null above, between and below the rows', () => {
    expect(rowAt(59, rows)).toBe(null)
    expect(rowAt(75, rows)).toBe(null)
    expect(rowAt(120, rows)).toBe(null)
  })
})
