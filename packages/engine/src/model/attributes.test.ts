import { describe, expect, it } from 'vitest'
import { aPlayer } from '@aftertouch/contract/testing'
import { toParams } from './attributes.ts'
import { TICKS_PER_SECOND } from './time.ts'

const withPace = (pace: number) =>
  toParams(aPlayer({ attributes: { ...aPlayer().attributes, pace } }))

describe('toParams: pace (docs/attribute-mapping.md, provisional linear curves)', () => {
  it('gives a top speed from 6 m/s at pace 1 to 9 m/s at pace 99', () => {
    expect(withPace(1).topSpeedMPerTick * TICKS_PER_SECOND).toBeCloseTo(6, 10)
    expect(withPace(99).topSpeedMPerTick * TICKS_PER_SECOND).toBeCloseTo(9, 10)
  })

  it('takes 2.0 s to reach top speed at pace 1 and 1.2 s at pace 99', () => {
    const seconds = (p: ReturnType<typeof toParams>) =>
      p.topSpeedMPerTick / p.accelerationMPerTick2 / TICKS_PER_SECOND
    expect(seconds(withPace(1))).toBeCloseTo(2.0, 10)
    expect(seconds(withPace(99))).toBeCloseTo(1.2, 10)
  })

  it('makes a faster player faster and quicker off the mark', () => {
    const slow = withPace(62)
    const fast = withPace(93)
    expect(fast.topSpeedMPerTick).toBeGreaterThan(slow.topSpeedMPerTick)
    expect(fast.accelerationMPerTick2).toBeGreaterThan(slow.accelerationMPerTick2)
  })
})
