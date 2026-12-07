import { describe, expect, it } from 'vitest'
import { PITCH_HALF_LENGTH_M } from '@aftertouch/engine'
import { CAMERA_LAG, VIEW_HEIGHT_M, followTarget, newCamera } from './camera.ts'

describe('the camera', () => {
  it('moves part of the way toward its target each tick, so it lags behind', () => {
    const camera = newCamera()
    followTarget(camera, 0, 10)
    expect(camera.y).toBeCloseTo(10 * CAMERA_LAG, 12)
    for (let t = 0; t < 300; t++) followTarget(camera, 0, 10)
    expect(camera.y).toBeCloseTo(10, 6)
  })

  it('stops at the end of the pitch rather than showing empty space beyond it', () => {
    const camera = newCamera()
    for (let t = 0; t < 600; t++) followTarget(camera, 0, PITCH_HALF_LENGTH_M + 20)
    const viewTop = camera.y + VIEW_HEIGHT_M / 2
    expect(viewTop).toBeLessThanOrEqual(PITCH_HALF_LENGTH_M + 6 + 1e-9)
    expect(viewTop).toBeGreaterThan(PITCH_HALF_LENGTH_M)
  })

  it('keeps the whole width of the pitch in view, so it never pans sideways', () => {
    const camera = newCamera()
    for (let t = 0; t < 600; t++) followTarget(camera, 30, 0)
    expect(camera.x).toBe(0)
  })
})
