import { describe, expect, it } from 'vitest'
import { canvasSize, viewPoint } from './pixel-screen.ts'

describe('canvasSize: the visible canvas for a view (ADR-0025)', () => {
  it('scales the match grid by whole numbers', () => {
    expect(canvasSize(384, 216, 3, 1)).toEqual({ width: 1152, height: 648 })
  })

  it('shows a fine view at the size the match grid would have', () => {
    expect(canvasSize(768, 432, 2, 2)).toEqual({ width: 768, height: 432 })
    expect(canvasSize(768, 432, 3, 2)).toEqual({ width: 1152, height: 648 })
    expect(canvasSize(768, 77, 1, 2)).toEqual({ width: 384, height: 39 })
  })
})

describe('viewPoint: the view pixel under a pointer (#125)', () => {
  it('scales the point down to the view', () => {
    expect(viewPoint(0, 0, 768, 432, 384, 216)).toEqual({ x: 0, y: 0 })
    expect(viewPoint(200, 100, 768, 432, 384, 216)).toEqual({ x: 100, y: 50 })
    expect(viewPoint(767, 431, 768, 432, 384, 216)).toEqual({ x: 383, y: 215 })
  })

  it('works for a view of another size, such as a strip', () => {
    expect(viewPoint(30, 9, 1152, 72, 384, 24)).toEqual({ x: 10, y: 3 })
  })

  it('is null outside the screen, or for a screen with no size', () => {
    expect(viewPoint(-1, 10, 768, 432, 384, 216)).toBe(null)
    expect(viewPoint(768, 10, 768, 432, 384, 216)).toBe(null)
    expect(viewPoint(10, 432, 768, 432, 384, 216)).toBe(null)
    expect(viewPoint(0, 0, 0, 0, 384, 216)).toBe(null)
  })
})
