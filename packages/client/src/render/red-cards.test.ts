import { describe, expect, it } from 'vitest'
import {
  FLASH_TICKS,
  RED_CARD_H,
  RED_CARD_W,
  STACK_STEP,
  flashesWhite,
  redCardStack,
  stackWidth,
} from './red-cards.ts'

describe('red cards in the score bar', () => {
  it('takes no room without a card', () => {
    expect(stackWidth(0)).toBe(0)
    expect(redCardStack(0, 10, 5)).toEqual([])
  })

  it('draws one card, edge included, at the given corner', () => {
    expect(redCardStack(1, 10, 5)).toEqual([
      {
        face: { x: 10, y: 5, w: RED_CARD_W, h: RED_CARD_H },
        edge: { x: 10 + RED_CARD_W, y: 5, w: 1, h: RED_CARD_H },
      },
    ])
    expect(stackWidth(1)).toBe(RED_CARD_W + 1)
  })

  it('stacks more than one, each a step right of the one before, so the stack stays narrow', () => {
    const cards = redCardStack(3, 10, 5)
    // Back to front: the rightmost first, the front one leftmost and drawn last.
    expect(cards.map((c) => c.face.x)).toEqual([10 + 2 * STACK_STEP, 10 + STACK_STEP, 10])
    expect(stackWidth(3)).toBe(stackWidth(1) + 2 * STACK_STEP)
    expect(stackWidth(3)).toBeLessThan(3 * stackWidth(1))
    const back = cards[0]!
    expect(back.edge.x + back.edge.w - 10).toBe(stackWidth(3))
  })

  it('shows every card: each one’s edge lands on the card behind, not under the next', () => {
    const cards = redCardStack(3, 10, 5)
    for (let n = 1; n < cards.length; n++) {
      const front = cards[n]!
      const behind = cards[n - 1]!
      expect(front.edge.x).toBeGreaterThanOrEqual(behind.face.x)
      expect(front.edge.x).toBeLessThan(behind.face.x + behind.face.w)
    }
  })

  it('leaves a sliver of each card behind showing', () => {
    expect(STACK_STEP).toBeGreaterThanOrEqual(2)
    expect(STACK_STEP).toBeLessThan(RED_CARD_W)
  })

  it('fits the 11-pixel score bar, a pixel inside it top and bottom', () => {
    expect(RED_CARD_H).toBeLessThanOrEqual(11 - 2)
  })

  it('flashes a new card white and red for two seconds, then leaves it red', () => {
    expect([0, 7, 8, 15, 16].map(flashesWhite)).toEqual([true, true, false, false, true])
    expect(FLASH_TICKS).toBe(120)
    expect(flashesWhite(FLASH_TICKS)).toBe(false)
    expect(flashesWhite(FLASH_TICKS + 16)).toBe(false)
  })
})
