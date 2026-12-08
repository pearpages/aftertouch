import { describe, expect, it } from 'vitest'
import { PITCH_HALF_WIDTH_M, TICKS_PER_SECOND } from '@aftertouch/engine'
import { refereeSpot, refereeTracker } from './referee.ts'

describe('the dummy referee', () => {
  it('stands behind the ball and to its left, on the pitch', () => {
    const spot = refereeSpot(0, 0)
    expect(spot.x).toBeLessThan(0)
    expect(spot.y).toBeLessThan(0)
    expect(refereeSpot(-PITCH_HALF_WIDTH_M, 0).x).toBeGreaterThan(-PITCH_HALF_WIDTH_M)
  })

  it('starts on their spot, then jogs after the ball no faster than a top speed, facing it', () => {
    const ref = refereeTracker()
    const start = ref.update(0, 0, 0)
    expect({ x: start.x, y: start.y }).toEqual(refereeSpot(0, 0))
    const before = { x: start.x, y: start.y }
    const moved = ref.update(0, 20, 1)
    const stepM = Math.hypot(moved.x - before.x, moved.y - before.y)
    expect(stepM).toBeGreaterThan(0)
    expect(stepM * TICKS_PER_SECOND).toBeLessThanOrEqual(6 + 1e-9)
    // The ball is up and to the right of them: they face between 0 (right) and 256 (up).
    expect(moved.facing).toBeGreaterThan(0)
    expect(moved.facing).toBeLessThan(256)
  })

  it('goes straight back to their spot when time jumps back, a scenario run again', () => {
    const ref = refereeTracker()
    ref.update(0, 0, 500)
    const again = ref.update(10, 30, 0)
    expect({ x: again.x, y: again.y }).toEqual(refereeSpot(10, 30))
  })
})
