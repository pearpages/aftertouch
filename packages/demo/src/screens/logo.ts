/*
 * The AFTERTOUCH logo (#128): chunky capitals 8 × 10 with two-pixel strokes, drawn for this
 * project (P1). `#` is ink. The intro drops them in one by one; the menu shows them still.
 */

// prettier-ignore
const LETTERS: Readonly<Record<string, readonly string[]>> = {
  A: ['..####..', '.######.', '###..###', '##....##', '##....##', '########', '########', '##....##', '##....##', '##....##'],
  F: ['########', '########', '##......', '##......', '######..', '######..', '##......', '##......', '##......', '##......'],
  T: ['########', '########', '...##...', '...##...', '...##...', '...##...', '...##...', '...##...', '...##...', '...##...'],
  E: ['########', '########', '##......', '##......', '######..', '######..', '##......', '##......', '########', '########'],
  R: ['#######.', '########', '##....##', '##....##', '########', '#######.', '##..##..', '##...##.', '##....##', '##....##'],
  O: ['.######.', '########', '##....##', '##....##', '##....##', '##....##', '##....##', '##....##', '########', '.######.'],
  U: ['##....##', '##....##', '##....##', '##....##', '##....##', '##....##', '##....##', '##....##', '########', '.######.'],
  C: ['.#######', '########', '##......', '##......', '##......', '##......', '##......', '##......', '########', '.#######'],
  H: ['##....##', '##....##', '##....##', '##....##', '########', '########', '##....##', '##....##', '##....##', '##....##'],
}

export const LOGO_TEXT = 'AFTERTOUCH'
/** A letter's size in logo pixels, each drawn `LOGO_SCALE` fine view pixels square (ADR-0025). */
export const LETTER_W = 8
export const LETTER_H = 10
export const LOGO_SCALE = 6
/** The gap between letters, in logo pixels. */
const GAP = 2
/** How much of each outer corner is cut away, in view pixels, so the letters read as cast, not built of blocks. */
const CHAMFER_PX = 4
/** The view's width: the fine grid. */
const VIEW_W_PX = 768

/** The logo's width and its top-left corner on the fine view, centred. */
export const LOGO_W_PX = (LOGO_TEXT.length * (LETTER_W + GAP) - GAP) * LOGO_SCALE
export const LOGO_LEFT_PX = Math.round((VIEW_W_PX - LOGO_W_PX) / 2)
export const LOGO_TOP_PX = 44

/** Letter `i` of the logo: its rows, and its left edge on the view. */
export function logoLetter(i: number): { rows: readonly string[]; leftPx: number } {
  return {
    rows: LETTERS[LOGO_TEXT[i]!]!,
    leftPx: LOGO_LEFT_PX + i * (LETTER_W + GAP) * LOGO_SCALE,
  }
}

/**
 * Letter `i` at view resolution: `LETTER_W × LOGO_SCALE` by `LETTER_H × LOGO_SCALE` cells,
 * true where it is inked, with every outer corner cut on the diagonal.
 *
 * @example letterMask(0)[0]![0] // false: the A's top-left corner is cut
 */
export function letterMask(i: number): boolean[][] {
  const rows = LETTERS[LOGO_TEXT[i]!]!
  const inked = (r: number, c: number) => rows[r]?.[c] === '#'
  const mask = Array.from({ length: LETTER_H * LOGO_SCALE }, (_, y) =>
    Array.from({ length: LETTER_W * LOGO_SCALE }, (_, x) =>
      inked(Math.floor(y / LOGO_SCALE), Math.floor(x / LOGO_SCALE)),
    ),
  )
  for (let r = 0; r < LETTER_H; r++)
    for (let c = 0; c < LETTER_W; c++) {
      if (!inked(r, c)) continue
      for (const [dr, dc] of [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ] as const) {
        if (inked(r + dr, c) || inked(r, c + dc)) continue
        // An outer corner: cut a triangle off it.
        for (let k = 0; k < CHAMFER_PX; k++)
          for (let j = 0; j < CHAMFER_PX - k; j++) {
            const y = dr < 0 ? r * LOGO_SCALE + k : (r + 1) * LOGO_SCALE - 1 - k
            const x = dc < 0 ? c * LOGO_SCALE + j : (c + 1) * LOGO_SCALE - 1 - j
            mask[y]![x] = false
          }
      }
    }
  return mask
}
