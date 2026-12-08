import { describe, expect, it } from 'vitest'
import { KEEPER_KITS, REFEREE_KIT, colourDistance } from './kits.ts'
import {
  BAR_STEP,
  CARD_YELLOW,
  CONTROLLED_ARROW,
  FIRST_BAR_ABOVE_HEAD,
  FORCE_BANDS,
  GRASS,
  MARKER,
  PASS_POWER,
  RIVAL_MARKER,
  SHOT_POWER,
  arrowRows,
  cardRect,
  type Rect,
} from './markers.ts'
import { SPRITE_WIDTH_PX } from './sprites.ts'

/** Kits a player under the arrow may wear: the demo's, and the ones the client picks. */
const KIT_COLOURS = [
  '#1d4594', // Barcelona's shirt
  '#a5193f', // its stripes
  '#f2f2f2', // Madrid
  REFEREE_KIT.shirt,
  ...KEEPER_KITS.map((k) => k.shirt),
]

/** What the arrow is seen against or beside. */
const AROUND_THE_ARROW = {
  grass: GRASS,
  card: [CARD_YELLOW],
  'energy bar and lock ring': [MARKER],
  'rival arrow': [RIVAL_MARKER],
  'power bars': [SHOT_POWER, PASS_POWER, ...FORCE_BANDS],
}

describe('the controlled player’s arrow', () => {
  it('stands far apart from the grass, the card, the rival arrow and every bar', () => {
    for (const [what, colours] of Object.entries(AROUND_THE_ARROW)) {
      for (const colour of colours) {
        expect(
          colourDistance(CONTROLLED_ARROW, colour),
          `${what} ${colour}`,
        ).toBeGreaterThanOrEqual(200)
      }
    }
  })

  it('stands apart from every kit under it, keepers and referee included', () => {
    for (const colour of KIT_COLOURS) {
      expect(colourDistance(CONTROLLED_ARROW, colour), colour).toBeGreaterThanOrEqual(130)
    }
  })

  it('is no longer the yellow the energy bar and lock ring keep', () => {
    expect(CONTROLLED_ARROW).not.toBe(MARKER)
  })
})

describe('the booking card', () => {
  it('is yellow and stands out on the grass', () => {
    for (const grass of GRASS) expect(colourDistance(CARD_YELLOW, grass)).toBeGreaterThan(200)
  })

  const overlaps = (a: Rect, b: Rect) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

  it('never overlaps the arrow, the energy bar or the power bar over the same head', () => {
    const sx = 100
    const head = 60
    const { face, edge } = cardRect(sx, head)
    const bars = [0, 1].map((n) => ({
      x: sx - Math.floor(SPRITE_WIDTH_PX / 2),
      y: head - FIRST_BAR_ABOVE_HEAD - n * BAR_STEP,
      w: SPRITE_WIDTH_PX,
      h: 2,
    }))
    for (const part of [face, ...edge]) {
      for (const other of [...arrowRows(sx, head), ...bars]) {
        expect(overlaps(part, other), JSON.stringify({ part, other })).toBe(false)
      }
    }
  })

  it('sits over the head, within the sprite’s width', () => {
    const { face, edge } = cardRect(100, 60)
    for (const part of [face, ...edge]) {
      expect(part.y + part.h).toBeLessThanOrEqual(60)
      expect(part.x + part.w).toBeLessThanOrEqual(100 + Math.ceil(SPRITE_WIDTH_PX / 2))
    }
  })
})
