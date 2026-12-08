import { describe, expect, it } from 'vitest'
import { FLAG_SPRITE, paintCornerFlag } from './flag.ts'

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

describe('the corner flag', () => {
  const flag = painted(paintCornerFlag)

  it('stands its pole on the foot pixel, up to the top of the sprite', () => {
    for (let row = 0; row <= FLAG_SPRITE.footY; row++)
      expect(flag.has(`${FLAG_SPRITE.footX},${row}`)).toBe(true)
  })

  it('flies the pennant from the top of the pole, out to one side', () => {
    expect(flag.has(`${FLAG_SPRITE.footX + 1},0`)).toBe(true)
    expect(flag.has(`${FLAG_SPRITE.footX - 1},0`)).toBe(false)
  })

  it('fits its sprite', () => {
    for (const key of flag.keys()) {
      const [x, y] = key.split(',').map(Number) as [number, number]
      expect(x >= 0 && x < FLAG_SPRITE.width && y >= 0 && y < FLAG_SPRITE.height).toBe(true)
    }
  })
})
