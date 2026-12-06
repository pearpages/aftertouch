import { describe, expect, it } from 'vitest'
import { nextFloat, nextUint32, seedRng } from './rng.ts'

const draws = (seed: number, n: number): number[] => {
  const rng = seedRng(seed)
  return Array.from({ length: n }, () => nextUint32(rng))
}

describe('the seeded PRNG (sfc32)', () => {
  it('gives the same sequence for the same seed', () => {
    expect(draws(42, 100)).toEqual(draws(42, 100))
  })

  it('gives a different sequence for a different seed, even a neighbouring one', () => {
    expect(draws(42, 10)).not.toEqual(draws(43, 10))
  })

  it('keeps its sequence from one release to the next', () => {
    // Pinned: a change here changes every replay and every simulated result.
    expect(draws(42, 3)).toMatchInlineSnapshot(`
      [
        1028872839,
        2516511472,
        400437680,
      ]
    `)
  })

  it('draws unsigned 32-bit integers and floats in [0, 1)', () => {
    const rng = seedRng(7)
    for (let i = 0; i < 10_000; i++) {
      const u = nextUint32(rng)
      expect(Number.isInteger(u) && u >= 0 && u <= 0xffffffff).toBe(true)
      const f = nextFloat(rng)
      expect(f >= 0 && f < 1).toBe(true)
    }
  })
})
