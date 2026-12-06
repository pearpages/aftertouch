/**
 * The seeded PRNG: sfc32, as in Futbol Manager. Its whole state is four unsigned 32-bit
 * integers, kept in the match state so a match can be hashed, cloned and replayed (P2).
 */
export interface Rng {
  a: number
  b: number
  c: number
  d: number
}

/** A PRNG seeded from an unsigned 32-bit integer, warmed up so neighbouring seeds diverge. */
export function seedRng(seed: number): Rng {
  let s = seed >>> 0
  // splitmix32 spreads one 32-bit seed over the four words.
  const next = (): number => {
    s = (s + 0x9e3779b9) >>> 0
    let z = s
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0
    return (z ^ (z >>> 16)) >>> 0
  }
  const rng: Rng = { a: next(), b: next(), c: next(), d: next() }
  for (let i = 0; i < 12; i++) nextUint32(rng)
  return rng
}

/** The next unsigned 32-bit integer. Advances `rng` in place. */
export function nextUint32(rng: Rng): number {
  const t = (((rng.a + rng.b) >>> 0) + rng.d) >>> 0
  rng.d = (rng.d + 1) >>> 0
  rng.a = rng.b ^ (rng.b >>> 9)
  rng.b = (rng.c + (rng.c << 3)) >>> 0
  rng.c = ((rng.c << 21) | (rng.c >>> 11)) >>> 0
  rng.c = (rng.c + t) >>> 0
  return t
}

/** The next float in [0, 1). Advances `rng` in place. */
export const nextFloat = (rng: Rng): number => nextUint32(rng) / 4294967296
