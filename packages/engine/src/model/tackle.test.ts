import { describe, expect, it } from 'vitest'
import { stealChance, tackleOutcome } from './tackle.ts'
import { aPlayer } from '@aftertouch/contract/testing'
import { toParams } from './attributes.ts'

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

describe('the chance a steal takes the ball (#57)', () => {
  const params = (tackling: number, dribbling: number) =>
    toParams(aPlayer({ attributes: { ...aPlayer().attributes, tackling, dribbling } }))

  it('is even between equals, and runs from 0.2 to 0.8 with tackling against dribbling', () => {
    expect(stealChance(params(62, 62), params(62, 62))).toBeCloseTo(0.5, 12)
    expect(stealChance(params(99, 1), params(1, 1))).toBeCloseTo(0.8, 12)
    expect(stealChance(params(1, 99), params(99, 99))).toBeCloseTo(0.2, 12)
    expect(stealChance(params(80, 50), params(50, 40))).toBeGreaterThan(0.5)
  })
})
