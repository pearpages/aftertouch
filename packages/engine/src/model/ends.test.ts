import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { createMatch } from './create-match.ts'
import { defendedEnd, endsMirror, tossEnds } from './ends.ts'

const at = (homeEnd: -1 | 1, half: 1 | 2) => ({ homeEnd, clock: { half } })

describe('the toss decides the ends', () => {
  it('gives home the end the toss said in the first half, the other in the second', () => {
    expect(defendedEnd(at(-1, 1), 'home')).toBe(-1)
    expect(defendedEnd(at(-1, 1), 'away')).toBe(1)
    expect(defendedEnd(at(1, 1), 'home')).toBe(1)
    expect(defendedEnd(at(1, 2), 'home')).toBe(-1)
    expect(endsMirror(at(1, 1))).toBe(-1)
    expect(endsMirror(at(1, 2))).toBe(1)
  })

  it('tosses from the seeded PRNG: the same seed, the same ends; both ends across seeds (P2)', () => {
    expect(tossEnds(0.2)).toBe(-1)
    expect(tossEnds(0.7)).toBe(1)
    const ends = (seed: number) => createMatch(aSheet({ seed })).homeEnd
    expect(ends(1997)).toBe(ends(1997))
    const seen = new Set([1, 2, 3, 4, 5, 6, 7, 8].map(ends))
    expect(seen).toEqual(new Set([-1, 1]))
  })

  it('lines home up in the half it defends, facing the other way', () => {
    const state = createMatch(aSheet({ seed: 2 }))
    expect(state.homeEnd).toBe(1)
    // Everyone but the kickoff pair on the centre spot.
    const home = state.players.filter(
      (p) => p.side === 'home' && p.position !== 'GK' && Math.hypot(p.x, p.y) > 5,
    )
    expect(home).toHaveLength(8)
    expect(home.every((p) => p.y > 0 && p.facing === 768)).toBe(true)
    const keeper = state.players.find((p) => p.side === 'home' && p.position === 'GK')!
    expect(keeper.y).toBeGreaterThan(40)
  })
})
