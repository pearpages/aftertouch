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
/** A letter's size in logo pixels, each drawn `LOGO_SCALE` view pixels square. */
export const LETTER_W = 8
export const LETTER_H = 10
export const LOGO_SCALE = 3
/** The gap between letters, in logo pixels. */
const GAP = 2

/** The logo's width and its top-left corner on the 384-pixel-wide view, centred. */
export const LOGO_W_PX = (LOGO_TEXT.length * (LETTER_W + GAP) - GAP) * LOGO_SCALE
export const LOGO_LEFT_PX = Math.round((384 - LOGO_W_PX) / 2)
export const LOGO_TOP_PX = 30

/** Letter `i` of the logo: its rows, and its left edge on the view. */
export function logoLetter(i: number): { rows: readonly string[]; leftPx: number } {
  return {
    rows: LETTERS[LOGO_TEXT[i]!]!,
    leftPx: LOGO_LEFT_PX + i * (LETTER_W + GAP) * LOGO_SCALE,
  }
}
