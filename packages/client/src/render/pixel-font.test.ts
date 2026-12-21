import { describe, expect, it } from 'vitest'
import { GLYPH_H, GLYPH_W, fontText, glyphOf, textLeftPx, textWidthPx } from './pixel-font.ts'

const CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,:;!?-+=_\'"/%()<>·#&'

describe('the bitmap font (#125)', () => {
  it('draws every character it has on a 5 × 7 grid of ink and paper', () => {
    for (const char of CHARSET) {
      const rows = glyphOf(char)
      expect(rows, char).toHaveLength(GLYPH_H)
      for (const row of rows) expect(row, char).toMatch(new RegExp(`^[#.]{${GLYPH_W}}$`))
    }
  })

  it('gives every letter and digit its own glyph', () => {
    const drawn = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].map((c) => glyphOf(c).join())
    expect(new Set(drawn).size).toBe(drawn.length)
  })

  it('draws lower case as capitals, and stands in for quotes, dashes and the ellipsis', () => {
    expect(fontText('Time up… “Goal” – it’s 2×')).toBe('TIME UP... "GOAL" - IT\'S 2X')
    expect(fontText('Aragó, Muñoz, Çaval · Gil')).toBe('ARAGO, MUNOZ, CAVAL · GIL')
  })

  it('draws a character it lacks as ?', () => {
    expect(glyphOf('@')).toEqual(glyphOf('?'))
  })
})

describe('textWidthPx and textLeftPx: where text goes', () => {
  it('is six pixels a character, less the gap after the last, times the size', () => {
    expect(textWidthPx('')).toBe(0)
    expect(textWidthPx('A')).toBe(5)
    expect(textWidthPx('GOAL')).toBe(23)
    expect(textWidthPx('GOAL', 2)).toBe(46)
    expect(textWidthPx('…')).toBe(textWidthPx('...'))
  })

  it('puts the left edge at x, around x or ending at x', () => {
    expect(textLeftPx('GOAL', 100, 'left')).toBe(100)
    expect(textLeftPx('GOAL', 100, 'center')).toBe(89)
    expect(textLeftPx('GOAL', 100, 'right')).toBe(77)
    expect(textLeftPx('GOAL', 100, 'center', 2)).toBe(77)
  })
})
