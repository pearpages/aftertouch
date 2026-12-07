import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { matchMinute, ticksPerMatchMinute } from './clock.ts'
import { createMatch } from './create-match.ts'

const at = (
  half: 1 | 2,
  halfTick: number,
  stoppageMinutes = 0,
  halfLengthMinutes: 2 | 3 | 4 = 3,
) => {
  const state = createMatch(aSheet({ halfLengthMinutes }))
  Object.assign(state.clock, { half, halfTick, stoppageMinutes })
  return matchMinute(state)
}

describe('matchMinute', () => {
  it('maps a half of 2, 3 or 4 real minutes onto 45 match minutes', () => {
    for (const [half, perMinute] of [
      [2, 160],
      [3, 240],
      [4, 320],
    ] as const) {
      const state = createMatch(aSheet({ halfLengthMinutes: half }))
      expect(ticksPerMatchMinute(state.clock)).toBe(perMinute)
    }
  })

  it('counts minutes as TV does: the first minute is 1′, the last of a half 45′', () => {
    expect(at(1, 0)).toEqual({ minute: 1, stoppage: 0 })
    expect(at(1, 239)).toEqual({ minute: 1, stoppage: 0 })
    expect(at(1, 240)).toEqual({ minute: 2, stoppage: 0 })
    expect(at(1, 45 * 240 - 1)).toEqual({ minute: 45, stoppage: 0 })
    expect(at(2, 0)).toEqual({ minute: 46, stoppage: 0 })
    expect(at(2, 22 * 160, 0, 2)).toEqual({ minute: 68, stoppage: 0 })
  })

  it('shows stoppage time as 45+n and 90+n, never past what was announced', () => {
    expect(at(1, 45 * 240, 2)).toEqual({ minute: 45, stoppage: 1 })
    expect(at(1, 46 * 240 + 10, 2)).toEqual({ minute: 45, stoppage: 2 })
    expect(at(1, 47 * 240, 2)).toEqual({ minute: 45, stoppage: 2 })
    expect(at(2, 45 * 240, 0)).toEqual({ minute: 90, stoppage: 0 })
  })
})
