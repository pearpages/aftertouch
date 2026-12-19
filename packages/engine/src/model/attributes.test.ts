import { describe, expect, it } from 'vitest'
import { aPlayer } from '@aftertouch/contract/testing'
import { attributeProfile, toParams } from './attributes.ts'
import { TICKS_PER_SECOND } from './time.ts'

const withPace = (pace: number) =>
  toParams(aPlayer({ attributes: { ...aPlayer().attributes, pace } }))

describe('toParams: pace (docs/attribute-mapping.md, provisional linear curves)', () => {
  it('gives a top speed from 7.5 m/s at pace 1 to 11.25 m/s at pace 99 (#132)', () => {
    expect(withPace(1).topSpeedMPerTick * TICKS_PER_SECOND).toBeCloseTo(7.5, 10)
    expect(withPace(99).topSpeedMPerTick * TICKS_PER_SECOND).toBeCloseTo(11.25, 10)
  })

  it('takes 1.6 s to reach top speed at pace 1 and 0.96 s at pace 99 (#132)', () => {
    const seconds = (p: ReturnType<typeof toParams>) =>
      p.topSpeedMPerTick / p.accelerationMPerTick2 / TICKS_PER_SECOND
    expect(seconds(withPace(1))).toBeCloseTo(1.6, 10)
    expect(seconds(withPace(99))).toBeCloseTo(0.96, 10)
  })

  it('makes a faster player faster and quicker off the mark', () => {
    const slow = withPace(62)
    const fast = withPace(93)
    expect(fast.topSpeedMPerTick).toBeGreaterThan(slow.topSpeedMPerTick)
    expect(fast.accelerationMPerTick2).toBeGreaterThan(slow.accelerationMPerTick2)
  })
})

const withDribbling = (dribbling: number) =>
  toParams(aPlayer({ attributes: { ...aPlayer().attributes, dribbling } }))

describe('toParams: dribbling (docs/attribute-mapping.md, provisional linear curve)', () => {
  it('keeps the ball 0.7 m ahead of a running carrier at dribbling 1 and 0.3 m at 99 (#68)', () => {
    expect(withDribbling(1).dribbleLeadM).toBeCloseTo(0.7, 10)
    expect(withDribbling(99).dribbleLeadM).toBeCloseTo(0.3, 10)
  })

  it('keeps the ball closer for a better dribbler', () => {
    expect(withDribbling(93).dribbleLeadM).toBeLessThan(withDribbling(62).dribbleLeadM)
  })
})

const withTackling = (tackling: number) =>
  toParams(aPlayer({ attributes: { ...aPlayer().attributes, tackling } }))

describe('toParams: tackling (docs/attribute-mapping.md, provisional linear curve)', () => {
  it('reaches 0.8 m at tackling 1 and 1.4 m at 99', () => {
    expect(withTackling(1).tackleReachM).toBeCloseTo(0.8, 10)
    expect(withTackling(99).tackleReachM).toBeCloseTo(1.4, 10)
  })

  it('takes the ball cleanly half the time at tackling 1 and nine times in ten at 99', () => {
    expect(withTackling(1).cleanTackleChance).toBeCloseTo(0.5, 10)
    expect(withTackling(99).cleanTackleChance).toBeCloseTo(0.9, 10)
  })
})

const withPassing = (passing: number) =>
  toParams(aPlayer({ attributes: { ...aPlayer().attributes, passing } }))

describe('toParams: passing (docs/attribute-mapping.md, provisional linear curve)', () => {
  it('lands a pass up to 4 m from the team-mate at passing 1 and 0.5 m at 99 (#69)', () => {
    expect(withPassing(1).passErrorM).toBeCloseTo(4, 10)
    expect(withPassing(99).passErrorM).toBeCloseTo(0.5, 10)
  })
})

describe('toParams: sprint (#56, #132)', () => {
  const withStamina = (stamina: number) =>
    toParams(aPlayer({ attributes: { ...aPlayer().attributes, stamina } }))
  it('empties a full bar in 2 s at stamina 1 and 4 s at stamina 99', () => {
    expect(1 / withStamina(1).sprintDrainPerTick / TICKS_PER_SECOND).toBeCloseTo(2, 10)
    expect(1 / withStamina(99).sprintDrainPerTick / TICKS_PER_SECOND).toBeCloseTo(4, 10)
  })
})

describe('attributeProfile: the eight attributes for a screen to show (P4, #169)', () => {
  it('gives each attribute as the sheet has it, always in the same order', () => {
    const player = aPlayer({
      attributes: {
        pace: 91,
        finishing: 12,
        passing: 45,
        dribbling: 67,
        tackling: 3,
        heading: 80,
        keeping: 1,
        stamina: 99,
      },
    })
    expect(attributeProfile(player)).toEqual([
      { name: 'pace', value: 91 },
      { name: 'finishing', value: 12 },
      { name: 'passing', value: 45 },
      { name: 'dribbling', value: 67 },
      { name: 'tackling', value: 3 },
      { name: 'heading', value: 80 },
      { name: 'keeping', value: 1 },
      { name: 'stamina', value: 99 },
    ])
  })
})
