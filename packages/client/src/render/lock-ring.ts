/*
 * The lock-on ring (#57): when the human's player is close enough to steal from a rival with the
 * ball, a ring round that rival's feet says so. A pixel ellipse, its far half drawn behind the
 * rival and its near half in front, so it wraps round their legs; it pulses, one pixel wider
 * every other beat, to catch the eye.
 */

/** Half the ring's width and height in pixels, at rest; it pulses one pixel wider. */
export const RING_RX_PX = 10
export const RING_RY_PX = 4
/** Ticks the ring holds each size. */
export const RING_BEAT_TICKS = 10

/** A pixel of the ring, from the rival's feet, and whether it is on the near (lower) half. */
export interface RingPixel {
  readonly dx: number
  readonly dy: number
  readonly near: boolean
}

/**
 * The pixels of an ellipse `rx` by `ry` round (0, 0), one pixel thick and closed: for each
 * column its top and bottom pixel, then for each row its left and right one, without repeats.
 *
 * @example ringPixels(10, 4).length // about 50
 */
export function ringPixels(rx: number, ry: number): RingPixel[] {
  const seen = new Set<string>()
  const pixels: RingPixel[] = []
  const add = (dx: number, dy: number) => {
    const key = `${dx},${dy}`
    if (seen.has(key)) return
    seen.add(key)
    pixels.push({ dx, dy, near: dy > 0 })
  }
  for (let dx = -rx; dx <= rx; dx++) {
    const h = Math.round(ry * Math.sqrt(1 - (dx * dx) / (rx * rx)))
    add(dx, -h)
    add(dx, h)
  }
  for (let dy = -ry; dy <= ry; dy++) {
    const w = Math.round(rx * Math.sqrt(1 - (dy * dy) / (ry * ry)))
    add(-w, dy)
    add(w, dy)
  }
  return pixels
}

/** The ring's two sizes, worked out once: at rest and pulsed out. */
const RINGS = [ringPixels(RING_RX_PX, RING_RY_PX), ringPixels(RING_RX_PX + 1, RING_RY_PX + 1)]

/** The ring to draw at `tick`: the two sizes in turn, `RING_BEAT_TICKS` each. */
export function ringAt(tick: number): readonly RingPixel[] {
  return RINGS[Math.floor(tick / RING_BEAT_TICKS) % 2]!
}
