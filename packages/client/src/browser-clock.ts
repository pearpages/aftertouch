import type { WallClock } from './ports.ts'

/** The browser's clock and its animation frames. */
export const browserClock: WallClock = {
  now: () => performance.now(),
  onFrame(callback) {
    let id = 0
    const loop = (nowMs: number) => {
      callback(nowMs)
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  },
}
