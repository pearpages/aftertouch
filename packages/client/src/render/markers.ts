/**
 * What is drawn over the players (#120): the arrow over the human's player, the arrow over the
 * rival with the ball, the bars and the booking card, their colours and where each sits over
 * the head. Kept apart so a test can check the colours stand out and the shapes never overlap.
 */

/** The grass the markers are seen against, both stripes. */
export const GRASS = ['#2e7d32', '#338a37'] as const

/** The arrow over the human's player: magenta, far from the grass, the card and every bar. */
export const CONTROLLED_ARROW = '#ff00ff'

/** The sprint energy bar and the lock-on ring. */
export const MARKER = '#ffeb3b'

/** The arrow over the rival with the ball: the one to win it back from. */
export const RIVAL_MARKER = '#ff3d3d'

/** The power bar's fill (#98): orange for a shot, cyan for a pass. */
export const SHOT_POWER = '#ff7a1a'
export const PASS_POWER = '#4dd0e1'

/** A tackle's or steal's force by band (ADR-0020): soft, firm, full. */
export const FORCE_BANDS = ['#66bb6a', '#ffca28', '#ef3b2c'] as const

/** The booking card, and its edge on the shaded side, like the sprites' outline. */
export const CARD_YELLOW = '#ffd400'
export const CARD_EDGE = '#7a5c00'

/** A rectangle in screen pixels. */
export interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/**
 * The 5-pixel arrow pointing down at the head of the player standing at `sx`, `head` being the
 * sprite's top row: its rows, widest first.
 */
export function arrowRows(sx: number, head: number): readonly Rect[] {
  return [
    { x: sx - 2, y: head - 4, w: 5, h: 1 },
    { x: sx - 1, y: head - 3, w: 3, h: 1 },
    { x: sx, y: head - 2, w: 1, h: 1 },
  ]
}

/** The top row of the first bar over the head (the energy, else the power), and the gap up to the next. */
export const FIRST_BAR_ABOVE_HEAD = 7
export const BAR_STEP = 3

/**
 * The card over a booked player, at the top right of the head: beside the arrow and under the
 * bars, so on the human's own booked player none hides another. 3 × 4 px, with an edge a
 * pixel wide on the right and bottom.
 */
export function cardRect(sx: number, head: number): { face: Rect; edge: readonly Rect[] } {
  const face = { x: sx + 4, y: head - 5, w: 3, h: 4 }
  return {
    face,
    edge: [
      { x: face.x + face.w, y: face.y + 1, w: 1, h: face.h },
      { x: face.x + 1, y: face.y + face.h, w: face.w, h: 1 },
    ],
  }
}
