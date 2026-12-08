import { describe, expect, it } from 'vitest'
import { bookingFor, CARDS } from './laws.ts'

describe('bookingFor (#17)', () => {
  it('gives a red below the red chance, a yellow within the yellow chance above it, else none', () => {
    const { red, yellow } = CARDS.slideFromBehind
    expect(bookingFor('slideFromBehind', 0)).toBe('red')
    expect(bookingFor('slideFromBehind', red - 1e-9)).toBe('red')
    expect(bookingFor('slideFromBehind', red)).toBe('yellow')
    expect(bookingFor('slideFromBehind', red + yellow - 1e-9)).toBe('yellow')
    expect(bookingFor('slideFromBehind', red + yellow)).toBe('none')
  })

  it('books a worse foul more often: from behind over a slide over a standing tackle', () => {
    const cardChance = (kind: keyof typeof CARDS) => CARDS[kind].red + CARDS[kind].yellow
    expect(cardChance('slideFromBehind')).toBeGreaterThan(cardChance('slide'))
    expect(cardChance('slide')).toBeGreaterThan(cardChance('standing'))
    expect(CARDS.slideFromBehind.red).toBeGreaterThan(CARDS.slide.red)
    expect(CARDS.standing.red).toBe(0)
  })

  it('books a full-force tackle hardest of all (ADR-0020)', () => {
    const cardChance = (kind: keyof typeof CARDS) => CARDS[kind].red + CARDS[kind].yellow
    expect(cardChance('reckless')).toBeGreaterThan(cardChance('slide'))
    expect(cardChance('recklessFromBehind')).toBeGreaterThan(cardChance('slideFromBehind'))
    expect(CARDS.reckless.red).toBeGreaterThan(CARDS.slideFromBehind.red)
    expect(CARDS.recklessFromBehind.red).toBeGreaterThan(CARDS.reckless.red)
  })
})
