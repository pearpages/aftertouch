/**
 * Binary angles (P9): an integer 0–1023 for a full turn, counter-clockwise from +x, so a
 * quarter turn is 256. They index the trig tables directly.
 *
 * The tables are built from + − × ÷ only, never Math.sin or Math.cos, whose results may
 * differ between JavaScript engines (ADR-0007). They match Math.sin and Math.cos to 1e-12.
 */

/** A binary angle: an integer 0–1023. */
export type BinaryAngle = number

export const ANGLES = 1024
const QUARTER = ANGLES / 4
const PI = 3.141592653589793

/** sin(x) for 0 ≤ x ≤ π/2 by its Taylor series, to well past double precision. */
function sinQuarter(x: number): number {
  const x2 = x * x
  let term = x
  let sum = x
  for (let n = 1; n <= 12; n++) {
    term = (-term * x2) / (2 * n * (2 * n + 1))
    sum += term
  }
  return sum
}

const SIN = new Float64Array(ANGLES)
for (let k = 0; k <= QUARTER; k++) {
  const s = k === QUARTER ? 1 : sinQuarter((k * 2 * PI) / ANGLES)
  SIN[k] = s
  SIN[ANGLES / 2 - k] = s
  SIN[(ANGLES / 2 + k) % ANGLES] = -s
  SIN[(ANGLES - k) % ANGLES] = -s
}
SIN[0] = 0
SIN[ANGLES / 2] = 0

/** Wraps any integer onto the circle, 0–1023. */
export const toAngle = (a: number): BinaryAngle => a & (ANGLES - 1)

export const sinOf = (a: number): number => SIN[a & (ANGLES - 1)] as number

export const cosOf = (a: number): number => SIN[(a + QUARTER) & (ANGLES - 1)] as number

const EIGHTH = ANGLES / 8
const HALF = ANGLES / 2

/**
 * The binary angle of the vector (dx, dy), to the nearest step: an exact atan2 built on the
 * sine table, by bisection in the first octant then reflection. 0 for the zero vector.
 *
 * @example angleOf(0, 5) // 256
 */
export function angleOf(dx: number, dy: number): BinaryAngle {
  if (dx === 0 && dy === 0) return 0
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  const small = Math.min(ax, ay)
  const big = Math.max(ax, ay)
  // The angle t in 0–128 with tan t = small / big: tan k ≤ small / big ⇔ big·sin k ≤ small·cos k.
  let lo = 0
  let hi = EIGHTH
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (big * sinOf(mid) <= small * cosOf(mid)) lo = mid
    else hi = mid
  }
  const miss = (k: number) => Math.abs(small * cosOf(k) - big * sinOf(k))
  const t = miss(lo) <= miss(hi) ? lo : hi
  let a = ay > ax ? QUARTER - t : t
  if (dx < 0) a = HALF - a
  if (dy < 0) a = ANGLES - a
  return toAngle(a)
}
