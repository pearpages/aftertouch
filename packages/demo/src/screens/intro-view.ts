import { PALETTE, pixelScreen, textWidthPx } from '@aftertouch/client'
import { drawBackdrop } from './backdrop-view.ts'
import { BALL_RADIUS_PX, drawBall } from './ball-view.ts'
import { BALL_GROUND_Y, SUBTITLE, introFrame } from './intro.ts'
import { drawLogo } from './logo-view.ts'

/** Where the subtitle sits, as on the menu, in fine pixels. */
export const SUBTITLE_Y = 124
/** Where PRESS SPACE sits. */
const PRESS_Y = 296

/**
 * The intro on the canvas (#128), played on every load under the welcome tune: see `introFrame`. It calls
 * `onDone` once, at its end or as soon as any key, click or tap skips it. Returns what
 * removes it.
 */
export function mountIntro(host: HTMLElement, onDone: () => void): () => void {
  const screen = pixelScreen(host, { fine: true })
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
      drawBackdrop(p, ms, f.lights)
      drawLogo(
        p,
        f.letters.map((l) => l.topPx),
        f.shineX,
      )
      // Typed from the left edge it will have once whole, centred.
      p.text(SUBTITLE.slice(0, f.subtitleChars), mid - textWidthPx(SUBTITLE, 2) / 2, SUBTITLE_Y, {
        size: 2,
        colour: PALETTE.leaf,
        shadow: PALETTE.night,
      })
      if (f.ball !== null) drawBall(p, f.ball.x, f.ball.y, f.ball.x / BALL_RADIUS_PX, BALL_GROUND_Y)
      if (f.pressOn)
        p.text('PRESS SPACE', mid, PRESS_Y, {
          size: 3,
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
