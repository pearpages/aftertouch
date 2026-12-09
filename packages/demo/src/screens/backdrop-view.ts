import { PALETTE, type Paint } from '@aftertouch/client'

/** Where the pitch starts down the view, under the night sky. */
export const PITCH_TOP_PX = 156

/**
 * The menus' backdrop (#126): a night sky over the end of a mown pitch with its touchline,
 * the floodlit stripes scrolling past by `scrollPx`.
 */
export function drawBackdrop(p: Paint, scrollPx = 0): void {
  p.fill(PALETTE.night)
  const stripe = 24
  const offset = Math.floor(scrollPx) % (stripe * 2)
  for (let x = -offset; x < p.widthPx; x += stripe * 2) {
    p.rect(x, PITCH_TOP_PX, stripe, p.heightPx - PITCH_TOP_PX, PALETTE.grass)
    p.rect(x + stripe, PITCH_TOP_PX, stripe, p.heightPx - PITCH_TOP_PX, PALETTE.grassLight)
  }
  p.rect(0, PITCH_TOP_PX + 6, p.widthPx, 1, PALETTE.ink)
}
