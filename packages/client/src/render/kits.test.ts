import { describe, expect, it } from 'vitest'
import {
  KEEPER_CLASH_DISTANCE,
  KEEPER_KITS,
  REFEREE_KIT,
  colourDistance,
  keeperKits,
} from './kits.ts'

const RED = { shirt: '#c62828', shorts: '#ffffff' }
const BLUE = { shirt: '#1e5bc6', shorts: '#14213d' }
const YELLOW = { shirt: '#f5c518', shorts: '#232323' }

describe('colourDistance', () => {
  it('is 0 for the same colour and the full diagonal for black and white', () => {
    expect(colourDistance('#123456', '#123456')).toBe(0)
    expect(colourDistance('#000000', '#ffffff')).toBeCloseTo(441.67, 1)
  })
})

describe('keeperKits', () => {
  it('dresses each keeper apart from both teams and from each other', () => {
    for (const [home, away] of [
      [RED, BLUE],
      [YELLOW, BLUE],
      [RED, YELLOW],
    ] as const) {
      const keepers = keeperKits(home, away)
      for (const keeper of [keepers.home, keepers.away]) {
        expect(colourDistance(keeper.shirt, home.shirt)).toBeGreaterThanOrEqual(
          KEEPER_CLASH_DISTANCE,
        )
        expect(colourDistance(keeper.shirt, away.shirt)).toBeGreaterThanOrEqual(
          KEEPER_CLASH_DISTANCE,
        )
      }
      expect(colourDistance(keepers.home.shirt, keepers.away.shirt)).toBeGreaterThanOrEqual(
        KEEPER_CLASH_DISTANCE,
      )
    }
  })

  it('dresses keepers apart from a team’s stripes as well as its shirt', () => {
    // Yellow stripes on a blue shirt: the first keeper kit, yellow, would clash.
    const striped = { ...BLUE, stripes: YELLOW.shirt }
    const keepers = keeperKits(striped, RED)
    for (const keeper of [keepers.home, keepers.away]) {
      expect(colourDistance(keeper.shirt, YELLOW.shirt)).toBeGreaterThanOrEqual(
        KEEPER_CLASH_DISTANCE,
      )
    }
  })

  it('skips the first keeper kit when a team already wears it', () => {
    expect(keeperKits(RED, BLUE).home).toBe(KEEPER_KITS[0])
    expect(keeperKits(YELLOW, BLUE).home).not.toBe(KEEPER_KITS[0])
  })

  it('never dresses a keeper in black, the referee’s colour, whatever the teams wear', () => {
    for (const kit of KEEPER_KITS) {
      expect(colourDistance(kit.shirt, REFEREE_KIT.shirt)).toBeGreaterThanOrEqual(
        KEEPER_CLASH_DISTANCE,
      )
    }
    const BLACK = { shirt: '#101010', shorts: '#101010' }
    const WHITE = { shirt: '#ffffff', shorts: '#ffffff' }
    for (const keeper of Object.values(keeperKits(BLACK, WHITE))) {
      expect(colourDistance(keeper.shirt, REFEREE_KIT.shirt)).toBeGreaterThanOrEqual(
        KEEPER_CLASH_DISTANCE,
      )
    }
  })

  it('never picks a green keeper shirt, which would sink into the pitch', () => {
    for (const kit of KEEPER_KITS) {
      const n = parseInt(kit.shirt.slice(1), 16)
      const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
      expect(g).toBeLessThanOrEqual(Math.max(r, b))
    }
  })
})
