import { describe, expect, it } from 'vitest'
import { tackleOutcome } from './tackle.ts'

describe('is this tackle a foul? (#16)', () => {
  it.each([
    [false, false, 0, 'none'],
    [true, false, 0.99, 'ball'],
    [false, true, 0.01, 'foul'],
    [true, true, 0.74, 'ball'],
    [true, true, 0.75, 'foul'],
  ] as const)('ball %s, player %s, roll %s → %s', (ball, player, roll, outcome) => {
    expect(tackleOutcome(ball, player, roll, 0.75)).toBe(outcome)
  })
})
