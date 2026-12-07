import { outline } from './sprites.ts'

/*
 * The ball's pixel art (#97), drawn for Aftertouch (P1): 5 × 5 px, 7 × 7 with its outline, lit
 * from the top left, its dark panels turning as it rolls. Letters:
 *
 *   W  white       G  white, shaded       D  dark panel
 *   o  outline, on the shaded bottom and right only (added by `outline`)
 */

/** Four frames of a roll: the panels move a step each. */
const FRAMES: readonly (readonly string[])[] = [
  ['.WWW.', 'WDWWW', 'DDDWG', 'WDWWG', '.GGG.'],
  ['.WWW.', 'WWDWW', 'WDDDG', 'WWDWG', '.GGG.'],
  ['.WWW.', 'WWWDW', 'WWDDD', 'WWWDG', '.GGG.'],
  ['.WDW.', 'WWWWW', 'WWWWG', 'DWWWG', '.GDG.'],
]

/** The ball's frames, outlined: 7 × 7 px each. */
export const BALL_FRAMES: readonly (readonly string[])[] = FRAMES.map(outline)

export const BALL_SIZE_PX = 7

const COLOURS: Readonly<Record<string, string>> = {
  W: '#ffffff',
  G: '#c4ccc4',
  D: '#2a2f2a',
  o: '#3a423a',
}

/** How far the ball rolls for one frame of its turn, in metres. */
export const BALL_FRAME_M = 0.18

/** The frame, 0–3, after the ball has rolled `distanceM` metres. */
export const ballFrameOf = (distanceM: number): number =>
  Math.floor(distanceM / BALL_FRAME_M) % FRAMES.length

/** The canvas calls painting the ball needs. */
interface PixelTarget {
  fillStyle: string | CanvasGradient | CanvasPattern
  fillRect(x: number, y: number, w: number, h: number): void
}

/** Paints the four frames side by side into a target `BALL_SIZE_PX` × 4 wide. */
export function paintBallFrames(ctx: PixelTarget): void {
  BALL_FRAMES.forEach((rows, frame) => {
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const colour = COLOURS[row[x]!]
        if (colour === undefined) continue
        ctx.fillStyle = colour
        ctx.fillRect(frame * BALL_SIZE_PX + x, y, 1, 1)
      }
    })
  })
}

/**
 * The ball's shadow on the grass, as [width, height] in px: an oval the ball's size on the
 * ground, shrinking as it rises, never under 3 × 1.
 */
export function ballShadowOf(heightM: number): [number, number] {
  const width = Math.max(3, 7 - Math.floor(heightM * 2))
  return [width, heightM < 1 ? 2 : 1]
}
