import { describe, expect, it } from 'vitest'
import { ANGLES, angleOf, cosOf, sinOf, toAngle } from './angle.ts'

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

describe('angleOf', () => {
  it('gives the binary angle of a vector, matching atan2 to the nearest step', () => {
    for (let k = 0; k < 4000; k++) {
      const dx = Math.cos(k * 1.7) * (1 + (k % 13))
      const dy = Math.sin(k * 2.3) * (1 + (k % 7))
      const exact = ((Math.atan2(dy, dx) / (2 * Math.PI)) * ANGLES + ANGLES) % ANGLES
      const diff = Math.abs(((angleOf(dx, dy) - exact + ANGLES * 1.5) % ANGLES) - ANGLES / 2)
      expect(diff).toBeLessThanOrEqual(0.5 + 1e-9)
    }
  })

  it('hits the axes exactly, and gives 0 for the zero vector', () => {
    expect([angleOf(1, 0), angleOf(0, 1), angleOf(-1, 0), angleOf(0, -1)]).toEqual([
      0, 256, 512, 768,
    ])
    expect(angleOf(3, 3)).toBe(128)
    expect(angleOf(0, 0)).toBe(0)
  })
})
