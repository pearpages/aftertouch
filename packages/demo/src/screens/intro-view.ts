import { PALETTE, pixelScreen, textWidthPx } from '@aftertouch/client'
import { drawBackdrop } from './backdrop-view.ts'
import { BALL_GROUND_Y, SUBTITLE, introFrame } from './intro.ts'
import { drawLogo } from './logo-view.ts'

/** The ball, 7 × 7: a white leather ball with dark patches. */
const BALL = ['..###..', '.#####.', '#######', '#######', '#######', '.#####.', '..###..']
const PATCHES = ['.......', '...#...', '.#...#.', '...#...', '.#...#.', '...#...', '.......']

/** Where the subtitle sits, as on the menu. */
export const SUBTITLE_Y = 72

/**
 * The intro on the canvas (#128), silent, played on every load: see `introFrame`. It calls
 * `onDone` once, at its end or as soon as any key, click or tap skips it. Returns what
 * removes it.
 */
export function mountIntro(host: HTMLElement, onDone: () => void): () => void {
  const screen = pixelScreen(host)
  let startMs = -1
  let frameId = 0
  let over = false
  const finish = () => {
    if (over) return
    over = true
    dispose()
    onDone()
  }
  const draw = (now: number) => {
    if (startMs < 0) startMs = now
    const ms = now - startMs
    const f = introFrame(ms)
    if (f.done) {
      finish()
      return
    }
    screen.draw((p) => {
      const mid = p.widthPx / 2
      // The stripes hold still: the menu sets them moving as it takes over.
      drawBackdrop(p, 0, f.lights, ms)
      drawLogo(
        p,
        f.letters.map((l) => l.topPx),
        f.shineX,
      )
      // Typed from the left edge it will have once whole, centred.
      p.text(SUBTITLE.slice(0, f.subtitleChars), mid - textWidthPx(SUBTITLE) / 2, SUBTITLE_Y, {
        colour: PALETTE.leaf,
      })
      if (f.ball !== null) {
        const { x, y } = f.ball
        p.rect(x - 3, BALL_GROUND_Y + 1, 7, 2, 'rgba(0, 0, 0, 0.35)')
        p.bitmap(BALL, x - 3, y - 6, PALETTE.ink)
        p.bitmap(PATCHES, x - 3, y - 6, PALETTE.night)
      }
      if (f.pressOn)
        p.text('PRESS SPACE', mid, 120, {
          size: 2,
          align: 'center',
          colour: PALETTE.ink,
          shadow: PALETTE.night,
        })
    })
    frameId = requestAnimationFrame(draw)
  }
  const skip = (e: Event) => {
    e.preventDefault()
    finish()
  }
  const dispose = () => {
    cancelAnimationFrame(frameId)
    removeEventListener('keydown', skip)
    removeEventListener('pointerdown', skip)
    screen.dispose()
  }
  addEventListener('keydown', skip)
  addEventListener('pointerdown', skip)
  frameId = requestAnimationFrame(draw)
  return dispose
}
