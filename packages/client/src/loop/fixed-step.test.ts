import { describe, expect, it } from 'vitest'
import { MAX_STEPS_PER_FRAME, STEP_MS, stepsDue } from './fixed-step.ts'

describe('stepsDue: a fixed 60 Hz step with an accumulator', () => {
  it('steps once per 1/60 s of elapsed time and carries the remainder', () => {
    const due = stepsDue(0, STEP_MS * 2.5)
    expect(due.steps).toBe(2)
    expect(due.carryMs).toBeCloseTo(STEP_MS * 0.5, 9)
    expect(due.alpha).toBeCloseTo(0.5, 9)
  })

  it('does not step on a frame shorter than one tick, but keeps the time', () => {
    const first = stepsDue(0, STEP_MS / 2)
    expect(first.steps).toBe(0)
    const second = stepsDue(first.carryMs, STEP_MS / 2)
    expect(second.steps).toBe(1)
  })

  it('runs the same game speed on a 120 Hz screen: one step every two frames', () => {
    let carry = 0
    let steps = 0
    for (let frame = 0; frame < 120; frame++) {
      const due = stepsDue(carry, 1000 / 120)
      carry = due.carryMs
      steps += due.steps
    }
    expect(steps).toBe(60)
  })

  it('caps the steps after a long pause instead of fast-forwarding, and drops the backlog', () => {
    const due = stepsDue(0, 5000)
    expect(due.steps).toBe(MAX_STEPS_PER_FRAME)
    expect(due.carryMs).toBe(0)
  })
})
