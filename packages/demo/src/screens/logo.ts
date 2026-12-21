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

/** The four diagonal directions, as row and column steps. */
const DIAGONALS = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
] as const

/**
 * Letter `i` at view resolution: `LETTER_W × LOGO_SCALE` by `LETTER_H × LOGO_SCALE` cells,
 * true where it is inked. Steps run on the diagonal (the A's shoulders, the R's leg, the O's
 * corners), every other outer corner is cut, and inside corners where strokes meet stay square.
 *
 * @example letterMask(0)[0]![0] // false: the A's top-left corner is sloped away
 */
export function letterMask(i: number): boolean[][] {
  const rows = LETTERS[LOGO_TEXT[i]!]!
  const inked = (r: number, c: number) => rows[r]?.[c] === '#'
  const mask = Array.from({ length: LETTER_H * LOGO_SCALE }, (_, y) =>
    Array.from({ length: LETTER_W * LOGO_SCALE }, (_, x) =>
      inked(Math.floor(y / LOGO_SCALE), Math.floor(x / LOGO_SCALE)),
    ),
  )
  // A cell in its view pixels, counted from its corner towards (dr, dc).
  const fromCorner = (r: number, c: number, dr: number, dc: number, k: number, j: number) => {
    const y = dr < 0 ? r * LOGO_SCALE + k : (r + 1) * LOGO_SCALE - 1 - k
    const x = dc < 0 ? c * LOGO_SCALE + j : (c + 1) * LOGO_SCALE - 1 - j
    return { y, x }
  }
  // The steps: an empty cell with ink on two sides that meet at a corner, where that ink is
  // the edge of a stair and not a stroke running on, is inked to the diagonal on that corner.
  const sloped = new Set<string>()
  for (let r = 0; r < LETTER_H; r++)
    for (let c = 0; c < LETTER_W; c++) {
      if (inked(r, c)) continue
      for (const [dr, dc] of DIAGONALS) {
        if (!inked(r + dr, c) || !inked(r, c + dc)) continue
        if (inked(r + dr, c - dc) && inked(r - dr, c + dc)) continue
        sloped.add(`${r},${c}`)
        for (let k = 0; k < LOGO_SCALE; k++)
          for (let j = 0; j < LOGO_SCALE - k; j++) {
            const { y, x } = fromCorner(r, c, dr, dc, k, j)
            mask[y]![x] = true
          }
      }
    }
  // The other outer corners: a triangle cut off each.
  for (let r = 0; r < LETTER_H; r++)
    for (let c = 0; c < LETTER_W; c++) {
      if (!inked(r, c)) continue
      for (const [dr, dc] of DIAGONALS) {
        if (inked(r + dr, c) || inked(r, c + dc)) continue
        if (sloped.has(`${r + dr},${c}`) || sloped.has(`${r},${c + dc}`)) continue
        for (let k = 0; k < CHAMFER_PX; k++)
          for (let j = 0; j < CHAMFER_PX - k; j++) {
            const { y, x } = fromCorner(r, c, dr, dc, k, j)
            mask[y]![x] = false
          }
      }
    }
  return mask
}

/**
 * The counters of a letter's mask: the empty pixels the outside cannot reach (the middle of
 * the O, the A's eye), where the letter's block must not show.
 *
 * @example letterHoles(letterMask(LOGO_TEXT.indexOf('O')))[30]![24] // true
 */
export function letterHoles(mask: readonly (readonly boolean[])[]): boolean[][] {
  const h = mask.length
  const w = mask[0]!.length
  const outside = mask.map((row) => row.map(() => false))
  const queue: [number, number][] = []
  const reach = (y: number, x: number) => {
    if (y < 0 || y >= h || x < 0 || x >= w || mask[y]![x] || outside[y]![x]) return
    outside[y]![x] = true
    queue.push([y, x])
  }
  for (let x = 0; x < w; x++) {
    reach(0, x)
    reach(h - 1, x)
  }
  for (let y = 0; y < h; y++) {
    reach(y, 0)
    reach(y, w - 1)
  }
  while (queue.length > 0) {
    const [y, x] = queue.pop()!
    reach(y - 1, x)
    reach(y + 1, x)
    reach(y, x - 1)
    reach(y, x + 1)
  }
  return mask.map((row, y) => row.map((ink, x) => !ink && !outside[y]![x]))
}
