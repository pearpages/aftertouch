import type { Rect } from './markers.ts'

/*
 * A team's red cards in the score bar (#121), beside its name: one card, or several stacked,
 * each overlapping the one before, so three take little more room than one.
 */

export const RED_CARD = '#e53935'
/** The edge on each card's right, so where one card overlaps another still shows. */
export const RED_CARD_EDGE = '#5c0f0f'

/** One card's face, in pixels: a portrait card nearly the 11-pixel score bar's height. */
export const RED_CARD_W = 6
export const RED_CARD_H = 9
/** How far each card in a stack sits right of the one before. */
export const STACK_STEP = 3

/** A new red card flashes this long (2 s), so it is seen, then stays. */
export const FLASH_TICKS = 120
/** Ticks the card shows white, then red, as it flashes. */
const FLASH_HALF_TICKS = 8

/**
 * Whether a side's cards show white this tick, `ageTicks` after its newest one: they flash
 * white and red for `FLASH_TICKS`, starting white, then stay red.
 *
 * @example flashesWhite(0) // true
 */
export function flashesWhite(ageTicks: number): boolean {
  return ageTicks < FLASH_TICKS && Math.floor(ageTicks / FLASH_HALF_TICKS) % 2 === 0
}

/** The width of `count` stacked cards, edges included: 0 for none. */
export function stackWidth(count: number): number {
  return count <= 0 ? 0 : RED_CARD_W + 1 + (count - 1) * STACK_STEP
}

/**
 * The `count` cards stacked with their top left at (`left`, `top`): back to front, so drawing
 * them in order leaves the front card whole. The front card is the leftmost: each card's edge,
 * a pixel wide on its right, then falls on the card behind it, so every card shows.
 */
export function redCardStack(
  count: number,
  left: number,
  top: number,
): readonly { readonly face: Rect; readonly edge: Rect }[] {
  const cards: { face: Rect; edge: Rect }[] = []
  for (let n = 0; n < count; n++) {
    const x = left + (count - 1 - n) * STACK_STEP
    cards.push({
      face: { x, y: top, w: RED_CARD_W, h: RED_CARD_H },
      edge: { x: x + RED_CARD_W, y: top, w: 1, h: RED_CARD_H },
    })
  }
  return cards
}
