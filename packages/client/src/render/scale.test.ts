import { describe, expect, it } from 'vitest'
import { integerScale } from './scale.ts'

describe('integerScale: the largest whole multiple of 384 × 216 that fits', () => {
  it.each([
    [1920, 1080, 5],
    [1280, 720, 3],
    [1440, 900, 3],
    [390, 844, 1],
    [300, 200, 1],
  ])('%i × %i fits ×%i', (w, h, scale) => {
    expect(integerScale(w, h)).toBe(scale)
  })
})
