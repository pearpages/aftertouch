/*
 * The corner flags' pixel art, drawn for Aftertouch (P1). Like the goals, the view is top
 * down with heights drawn straight up the screen: a pole standing on the corner, a pennant at
 * its top blowing out of the pitch. Painted once, pointing right; a flag on the left of the
 * pitch is the same canvas mirrored.
 */

/** The pole's height in pixels, a little over half a player's sprite. */
const POLE_PX = 15
const PENNANT = { width: 6, height: 4 }

/** The flag's size, and the pixel the pole stands on, which goes on the corner. */
export const FLAG_SPRITE = {
  width: 1 + PENNANT.width + 1,
  height: POLE_PX + 1,
  footX: 0,
  footY: POLE_PX,
} as const

const COLOURS = {
  pole: '#f7f9f7',
  poleShade: '#aeb8ae',
  pennant: '#ff5a36',
  pennantShade: '#c23a1f',
  ground: 'rgba(0, 0, 0, 0.25)',
}

/** The canvas calls painting the flag needs. */
interface PixelTarget {
  fillStyle: string | CanvasGradient | CanvasPattern
  fillRect(x: number, y: number, w: number, h: number): void
}

/**
 * Paints a corner flag: a shadow at the foot, the pole from the foot up, banded for the
 * look of a real one, and a pennant at the top, tapering, its lower edge shaded.
 */
export function paintCornerFlag(ctx: PixelTarget): void {
  const { footX, footY } = FLAG_SPRITE
  ctx.fillStyle = COLOURS.ground
  ctx.fillRect(footX + 1, footY, 2, 1)
  for (let row = 0; row <= footY; row++) {
    ctx.fillStyle = Math.floor(row / 3) % 2 === 0 ? COLOURS.pole : COLOURS.poleShade
    ctx.fillRect(footX, row, 1, 1)
  }
  // The pennant: full height at the pole, a pixel shorter every two columns out.
  for (let col = 0; col < PENNANT.width; col++) {
    const h = PENNANT.height - Math.floor(col / 2)
    ctx.fillStyle = COLOURS.pennant
    ctx.fillRect(footX + 1 + col, 0, 1, h - 1)
    ctx.fillStyle = COLOURS.pennantShade
    ctx.fillRect(footX + 1 + col, h - 1, 1, 1)
  }
}
