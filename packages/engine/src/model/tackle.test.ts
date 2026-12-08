import { describe, expect, it } from 'vitest'
import {
  FIRM,
  FULL,
  SOFT,
  cleanChanceAt,
  forceBand,
  stealChance,
  stealOutcome,
  tackleOutcome,
  tackleReachM,
} from './tackle.ts'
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

describe('force (ADR-0020)', () => {
  it('falls in a band: soft below 0.4, firm to 0.8, full from there', () => {
    expect([0, 0.39, 0.4, 0.79, 0.8, 1].map(forceBand)).toEqual([
      SOFT,
      SOFT,
      FIRM,
      FIRM,
      FULL,
      FULL,
    ])
  })

  it('makes a steal likelier the harder it is, and only a full one can foul', () => {
    // Between equals the chance is 0.5: 0.2 soft, 0.35 firm, 0.5 full.
    expect(stealOutcome(0.5, SOFT, 0.19)).toBe('ball')
    expect(stealOutcome(0.5, SOFT, 0.21)).toBe('none')
    expect(stealOutcome(0.5, FIRM, 0.34)).toBe('ball')
    expect(stealOutcome(0.5, FIRM, 0.36)).toBe('none')
    expect(stealOutcome(0.5, FULL, 0.49)).toBe('ball')
    expect(stealOutcome(0.5, FULL, 0.9)).toBe('none')
    expect(stealOutcome(0.5, FULL, 0.96)).toBe('foul')
    expect(stealOutcome(0.5, FIRM, 0.99)).toBe('none')
  })

  it('makes a tackle reach further and less cleanly the harder it is', () => {
    const p = toParams(aPlayer())
    expect(tackleReachM(p, SOFT)).toBeCloseTo(p.tackleReachM * 0.8, 12)
    expect(tackleReachM(p, FIRM)).toBe(p.tackleReachM)
    expect(tackleReachM(p, FULL)).toBeCloseTo(p.tackleReachM * 1.25, 12)
    expect(cleanChanceAt(p, SOFT)).toBeCloseTo(p.cleanTackleChance + 0.1, 12)
    expect(cleanChanceAt(p, FIRM)).toBe(p.cleanTackleChance)
    expect(cleanChanceAt(p, FULL)).toBeCloseTo(p.cleanTackleChance - 0.25, 12)
    expect(cleanChanceAt({ ...p, cleanTackleChance: 0.95 }, SOFT)).toBe(1)
  })
})
