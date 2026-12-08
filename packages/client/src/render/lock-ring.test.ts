import { describe, expect, it } from 'vitest'
import { RING_BEAT_TICKS, RING_RX_PX, RING_RY_PX, ringAt, ringPixels } from './lock-ring.ts'

describe('the lock-on ring', () => {
  const ring = ringPixels(RING_RX_PX, RING_RY_PX)

  it('reaches its full width and height, and no further', () => {
    const xs = ring.map((p) => p.dx)
    const ys = ring.map((p) => p.dy)
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([-RING_RX_PX, RING_RX_PX])
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([-RING_RY_PX, RING_RY_PX])
  })

  it('is closed: every pixel touches another, so there are no gaps', () => {
    for (const p of ring) {
      const touching = ring.some(
        (q) => q !== p && Math.abs(q.dx - p.dx) <= 1 && Math.abs(q.dy - p.dy) <= 1,
      )
      expect(touching).toBe(true)
    }
  })

  it('splits into a far half behind the feet and a near half in front', () => {
    expect(ring.filter((p) => p.near).every((p) => p.dy > 0)).toBe(true)
    expect(ring.some((p) => p.near)).toBe(true)
    expect(ring.some((p) => !p.near)).toBe(true)
  })

  it('pulses: one pixel wider every other beat', () => {
    const width = (tick: number) => Math.max(...ringAt(tick).map((p) => p.dx))
    expect(width(0)).toBe(RING_RX_PX)
    expect(width(RING_BEAT_TICKS)).toBe(RING_RX_PX + 1)
    expect(width(2 * RING_BEAT_TICKS)).toBe(RING_RX_PX)
  })
})
