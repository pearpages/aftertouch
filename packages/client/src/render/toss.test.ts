import { describe, expect, it } from 'vitest'
import { tossCoin, tossWinner } from './toss.ts'

describe('the coin toss', () => {
  it('sends home up when the engine has it defend −y, away otherwise', () => {
    expect(tossWinner(-1)).toBe('home')
    expect(tossWinner(1)).toBe('away')
  })

  it('spins through both faces, then lands flat on the winner', () => {
    for (const lands of ['home', 'away'] as const) {
      const faces = new Set(Array.from({ length: 60 }, (_, i) => tossCoin(i / 100, lands).face))
      expect(faces).toEqual(new Set(['home', 'away']))
      // Just before it lands it already shows the winner, nearly flat and back down.
      const last = tossCoin(0.599, lands)
      expect(last.face).toBe(lands)
      expect(last.width).toBeGreaterThan(0.99)
      expect(last.liftPx).toBeLessThan(1)
      expect(tossCoin(0.8, lands)).toEqual({ face: lands, width: 1, liftPx: 0, landed: true })
    }
  })

  it('rises and falls while it spins', () => {
    expect(tossCoin(0, 'home').liftPx).toBe(0)
    expect(tossCoin(0.3, 'home').liftPx).toBeCloseTo(30)
  })
})
