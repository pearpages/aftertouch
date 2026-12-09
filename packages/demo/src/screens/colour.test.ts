import { describe, expect, it } from 'vitest'
import { mix } from './colour.ts'

describe('mix', () => {
  it('goes from one colour to the other', () => {
    expect(mix('#000000', '#ffffff', 0)).toBe('rgb(0, 0, 0)')
    expect(mix('#000000', '#ffffff', 0.5)).toBe('rgb(128, 128, 128)')
    expect(mix('#ff0000', '#0000ff', 1)).toBe('rgb(0, 0, 255)')
  })
})
