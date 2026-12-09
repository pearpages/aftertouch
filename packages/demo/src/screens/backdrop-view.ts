import { PALETTE, type Paint } from '@aftertouch/client'

/** Where the pitch starts down the view, under the night sky. */
export const PITCH_TOP_PX = 156

/** Stars in the sky, as x, y on the view: fixed, so every screen has the same night. */
const STARS: readonly (readonly [number, number])[] = [
  [18, 14],
  [57, 92],
  [96, 8],
  [131, 120],
  [170, 20],
  [214, 132],
  [251, 11],
  [288, 98],
  [322, 24],
  [349, 128],
  [372, 70],
  [8, 66],
  [140, 4],
  [300, 140],
]

/** The floodlight towers, by the corners, and the lamp heads' size. */
const TOWERS_X = [22, 362] as const
const TOWER_TOP_PX = 96
const LAMP_W = 14
const LAMP_H = 6

/**
 * The menus' backdrop (#126, #128): a starry night over the end of a mown pitch with its
 * touchline, two floodlight towers with `lights` of them on, the stripes scrolling past by
 * `scrollPx`, and the stars twinkling with `ms`.
 */
export function drawBackdrop(p: Paint, scrollPx = 0, lights = 2, ms = 0): void {
  p.fill(PALETTE.night)
  STARS.forEach(([x, y], i) => {
    const twinkle = Math.floor(ms / 300 + i * 7) % 11 === 0
    p.rect(x, y, 1, 1, twinkle ? PALETTE.night : PALETTE.dim)
  })
  TOWERS_X.forEach((x, i) => {
    const on = i < lights
    if (on) {
      // A cone of light falling on the pitch.
      p.ctx.fillStyle = 'rgba(255, 245, 200, 0.08)'
      p.ctx.beginPath()
      p.ctx.moveTo(x - LAMP_W / 2, TOWER_TOP_PX + LAMP_H)
      p.ctx.lineTo(x + LAMP_W / 2, TOWER_TOP_PX + LAMP_H)
      p.ctx.lineTo(x + 60, PITCH_TOP_PX + 30)
      p.ctx.lineTo(x - 60, PITCH_TOP_PX + 30)
      p.ctx.fill()
    }
    p.rect(x - 1, TOWER_TOP_PX, 2, PITCH_TOP_PX - TOWER_TOP_PX, PALETTE.dim)
    p.rect(x - LAMP_W / 2, TOWER_TOP_PX, LAMP_W, LAMP_H, on ? PALETTE.ink : '#3a3d3a')
    for (let k = 0; k < 3; k++)
      p.rect(
        x - LAMP_W / 2 + 1 + k * 5,
        TOWER_TOP_PX + 1,
        2,
        LAMP_H - 2,
        on ? PALETTE.marker : PALETTE.night,
      )
  })
  const stripe = 24
  const offset = Math.floor(scrollPx) % (stripe * 2)
  for (let x = -offset; x < p.widthPx; x += stripe * 2) {
    p.rect(x, PITCH_TOP_PX, stripe, p.heightPx - PITCH_TOP_PX, PALETTE.grass)
    p.rect(x + stripe, PITCH_TOP_PX, stripe, p.heightPx - PITCH_TOP_PX, PALETTE.grassLight)
  }
  p.rect(0, PITCH_TOP_PX + 6, p.widthPx, 1, PALETTE.ink)
}
