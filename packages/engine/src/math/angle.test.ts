import { describe, expect, it } from 'vitest'
import { ANGLES, cosOf, sinOf, toAngle } from './angle.ts'

// The tables are built from + − × ÷ only (ADR-0007); the test may compare with Math.sin.
const TOLERANCE = 1e-12

describe('binary angles', () => {
  it('has a quarter turn of 256 and a full turn of 1024', () => {
    expect(ANGLES).toBe(1024)
    expect(cosOf(0)).toBe(1)
    expect(sinOf(256)).toBe(1)
    expect(cosOf(512)).toBe(-1)
    expect(sinOf(768)).toBe(-1)
  })

  it('matches Math.sin and Math.cos at every angle within the stated tolerance', () => {
    for (let a = 0; a < ANGLES; a++) {
      const radians = (a * 2 * Math.PI) / ANGLES
      expect(Math.abs(sinOf(a) - Math.sin(radians))).toBeLessThan(TOLERANCE)
      expect(Math.abs(cosOf(a) - Math.cos(radians))).toBeLessThan(TOLERANCE)
    }
  })

  it('wraps any integer onto the circle', () => {
    expect(toAngle(1024)).toBe(0)
    expect(toAngle(-1)).toBe(1023)
    expect(toAngle(1300)).toBe(276)
    expect(sinOf(-256)).toBe(-1)
  })
})
