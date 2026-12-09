import { PALETTE, type Paint } from '@aftertouch/client'
import { SHINE_HALF_PX } from './intro.ts'
import { LETTER_H, LETTER_W, LOGO_SCALE, LOGO_TEXT, LOGO_TOP_PX, logoLetter } from './logo.ts'

/** How far the logo's shadow falls, down and right, in view pixels. */
const SHADOW_PX = 3

/**
 * The AFTERTOUCH logo (#128): yellow letters on a red drop shadow. `tops` places each letter
 * (the intro drops them in; the menu leaves them at `LOGO_TOP_PX`), and `shineX`, when given,
 * is a white band of light across it.
 */
export function drawLogo(
  p: Paint,
  tops: readonly number[] = [...LOGO_TEXT].map(() => LOGO_TOP_PX),
  shineX: number | null = null,
): void {
  for (let i = 0; i < LOGO_TEXT.length; i++) {
    const { rows, leftPx } = logoLetter(i)
    const top = tops[i]!
    p.bitmap(rows, leftPx + SHADOW_PX, top + SHADOW_PX, PALETTE.rival, LOGO_SCALE)
    p.bitmap(rows, leftPx, top, PALETTE.marker, LOGO_SCALE)
    if (shineX === null) continue
    const from = shineX - SHINE_HALF_PX
    if (from > leftPx + LETTER_W * LOGO_SCALE || shineX + SHINE_HALF_PX < leftPx) continue
    p.ctx.save()
    p.ctx.beginPath()
    p.ctx.rect(from, top, SHINE_HALF_PX * 2, LETTER_H * LOGO_SCALE)
    p.ctx.clip()
    p.bitmap(rows, leftPx, top, '#ffffff', LOGO_SCALE)
    p.ctx.restore()
  }
}
