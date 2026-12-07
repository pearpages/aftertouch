import { describe, expect, it } from 'vitest'
import {
  BALL_FRAMES,
  BALL_FRAME_M,
  BALL_SIZE_PX,
  ballFrameOf,
  ballShadowOf,
  paintBallFrames,
} from './ball.ts'

describe('the ball', () => {
  it('has four frames, outlined bottom and right, each 7 × 7', () => {
    expect(BALL_FRAMES).toHaveLength(4)
    for (const rows of BALL_FRAMES) {
      expect(rows).toHaveLength(BALL_SIZE_PX)
      for (const row of rows) expect(row).toHaveLength(BALL_SIZE_PX)
      // Outlined on the shaded bottom and right only.
      expect([rows[0]![3], rows[6]![3], rows[3]![0], rows[3]![6]]).toEqual(['.', 'o', '.', 'o'])
    }
  })

  it('every frame differs from the next, so the panels turn', () => {
    for (let k = 0; k < BALL_FRAMES.length; k++) {
      expect(BALL_FRAMES[k]).not.toEqual(BALL_FRAMES[(k + 1) % BALL_FRAMES.length])
    }
  })

  it('turns a frame every BALL_FRAME_M rolled, and wraps', () => {
    expect([0, 1, 2, 3, 4].map((k) => ballFrameOf(k * BALL_FRAME_M + 0.01))).toEqual([
      0, 1, 2, 3, 0,
    ])
  })

  it('paints every frame side by side, in its colours', () => {
    const painted: string[] = []
    const target = {
      fillStyle: '' as string | CanvasGradient | CanvasPattern,
      fillRect(x: number, y: number) {
        painted.push(`${x},${y}:${this.fillStyle as string}`)
      },
    }
    paintBallFrames(target)
    expect(painted).toContain('2,1:#ffffff')
    const xs = painted.map((p) => Number(p.split(',')[0]))
    expect(Math.max(...xs)).toBeLessThan(BALL_SIZE_PX * 4)
    expect(Math.max(...xs)).toBeGreaterThanOrEqual(BALL_SIZE_PX * 3)
  })

  it('casts a shadow the size of the ball on the grass, smaller the higher it flies', () => {
    expect(ballShadowOf(0)).toEqual([7, 2])
    expect(ballShadowOf(1)[0]).toBe(5)
    expect(ballShadowOf(10)).toEqual([3, 1])
  })
})
