import { describe, expect, it } from 'vitest'
import { GOAL_DEPTH_M, GOAL_HALF_WIDTH_M, GOAL_HEIGHT_M } from '@aftertouch/engine'
import { PIXELS_PER_METRE } from '../camera/camera.ts'
import {
  GOAL_SPRITE,
  HEIGHT_PX_PER_METRE,
  goalLineRow,
  paintGoalFrame,
  paintGoalNet,
} from './goal.ts'

/** Records every pixel a painter fills, by "x,y", with its colour. */
function painted(paint: (ctx: { fillStyle: string; fillRect: (...a: number[]) => void }) => void) {
  const pixels = new Map<string, string>()
  const target = {
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) pixels.set(`${x + i},${y + j}`, this.fillStyle)
    },
  }
  paint(target)
  return pixels
}

describe('the goals (#109)', () => {
  const bar = (end: number) => goalLineRow(end) - Math.round(GOAL_HEIGHT_M * HEIGHT_PX_PER_METRE)

  it('is as wide as the goal on the pitch, post to post, so what you see is what scores', () => {
    expect(GOAL_SPRITE.width).toBe(2 * Math.round(GOAL_HALF_WIDTH_M * PIXELS_PER_METRE) + 1)
  })

  it('stands the bar up the screen on the ball’s height scale, so a ball at bar height meets it', () => {
    for (const end of [1, -1]) {
      const frame = painted((ctx) => paintGoalFrame(ctx, end))
      const row = Math.round(GOAL_HEIGHT_M * HEIGHT_PX_PER_METRE)
      expect(frame.has(`${GOAL_SPRITE.width >> 1},${goalLineRow(end) - row}`)).toBe(true)
      // Both posts reach from the goal line up to the bar.
      for (const col of [0, GOAL_SPRITE.width - 1]) {
        expect(frame.has(`${col},${goalLineRow(end)}`)).toBe(true)
        expect(frame.has(`${col},${bar(end)}`)).toBe(true)
      }
      // Nothing of the frame below the goal line or between the posts under the bar.
      expect(frame.has(`${GOAL_SPRITE.width >> 1},${goalLineRow(end)}`)).toBe(false)
    }
  })

  it('runs the net back behind the goal line: up the screen at the top end, down it at the bottom', () => {
    const depth = Math.round(GOAL_DEPTH_M * PIXELS_PER_METRE)
    const top = painted((ctx) => paintGoalNet(ctx, 1))
    const bottom = painted((ctx) => paintGoalNet(ctx, -1))
    const rows = (pixels: Map<string, string>) =>
      [...pixels.keys()].map((k) => Number(k.split(',')[1]))
    // Top end: nothing below the goal line. Bottom end: the net reaches `depth` below it.
    expect(Math.max(...rows(top))).toBeLessThanOrEqual(goalLineRow(1))
    expect(Math.max(...rows(bottom))).toBe(goalLineRow(-1) + depth)
    // Both fit the sprite.
    for (const pixels of [top, bottom]) {
      for (const key of pixels.keys()) {
        const [x, y] = key.split(',').map(Number) as [number, number]
        expect(x >= 0 && x < GOAL_SPRITE.width && y >= 0 && y < GOAL_SPRITE.height).toBe(true)
      }
    }
  })

  it('leaves the mesh see-through: gaps between the cords', () => {
    const net = painted((ctx) => paintGoalNet(ctx, 1))
    const inside = [...net.entries()].filter(([k]) => {
      const [x, y] = k.split(',').map(Number) as [number, number]
      return x > 3 && x < GOAL_SPRITE.width - 4 && y > 3 && y < bar(1)
    })
    const area = (GOAL_SPRITE.width - 8) * (bar(1) - 4)
    expect(inside.length).toBeLessThan(area * 0.7)
    expect(inside.length).toBeGreaterThan(area * 0.2)
  })
})
