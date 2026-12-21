import { describe, expect, it } from 'vitest'
import { radarPoint } from './radar.ts'

const centre = { x: 100, y: 60, radiusPx: 40 }

describe('radarPoint: where a value sits on its axis (#169)', () => {
  it('puts 1 at the centre and 99 on the rim', () => {
    expect(radarPoint(centre, 0, 8, 1)).toEqual({ x: 100, y: 60 })
    const rim = radarPoint(centre, 0, 8, 99)
    expect(rim.x).toBeCloseTo(100, 10)
    expect(rim.y).toBeCloseTo(20, 10)
  })

  it('starts the first axis at the top and goes round clockwise, one axis per attribute', () => {
    const right = radarPoint(centre, 2, 8, 99)
    expect(right.x).toBeCloseTo(140, 10)
    expect(right.y).toBeCloseTo(60, 10)
    const bottom = radarPoint(centre, 4, 8, 99)
    expect(bottom.x).toBeCloseTo(100, 10)
    expect(bottom.y).toBeCloseTo(100, 10)
  })

  it('places a value along its axis in proportion, so two players differ where they differ', () => {
    const half = radarPoint(centre, 2, 8, 50)
    expect(half.x).toBeCloseTo(120, 10)
    expect(radarPoint(centre, 2, 8, 93).x).toBeGreaterThan(radarPoint(centre, 2, 8, 62).x)
  })

  it('keeps a value outside 1–99 inside the chart', () => {
    expect(radarPoint(centre, 0, 8, 0)).toEqual({ x: 100, y: 60 })
    expect(radarPoint(centre, 0, 8, 150).y).toBeCloseTo(20, 10)
  })
})
