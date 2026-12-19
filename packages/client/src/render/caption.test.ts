import { NO_PLAYER } from '@aftertouch/engine'
import { describe, expect, it } from 'vitest'
import {
  FADE_TICKS,
  LINGER_TICKS,
  MAX_NAME_CHARS,
  SLIDE_TICKS,
  captionName,
  captionWatch,
  inkOn,
} from './caption.ts'

const atFeet = (slot: number) => ({ carrier: slot, hands: NO_PLAYER })
const loose = { carrier: NO_PLAYER, hands: NO_PLAYER }

describe('captionWatch: who the caption names', () => {
  it('shows nothing before anyone has the ball', () => {
    const watch = captionWatch()
    watch.observe(loose, 1)
    expect(watch.look(1)).toBeNull()
  })

  it('names the player on the ball, sliding in over the first ticks', () => {
    const watch = captionWatch()
    watch.observe(atFeet(7), 10)
    expect(watch.look(10)).toEqual({ slot: 7, opacity: 1, slideIn: 0 })
    for (let t = 11; t <= 10 + SLIDE_TICKS; t++) watch.observe(atFeet(7), t)
    expect(watch.look(10 + SLIDE_TICKS)).toEqual({ slot: 7, opacity: 1, slideIn: 1 })
  })

  it('names the keeper holding it in their hands', () => {
    const watch = captionWatch()
    watch.observe({ carrier: NO_PLAYER, hands: 0 }, 5)
    expect(watch.look(5)?.slot).toBe(0)
  })

  it('stays a moment after the ball leaves, then fades and clears', () => {
    const watch = captionWatch()
    watch.observe(atFeet(3), 0)
    watch.observe(loose, 1)
    expect(watch.look(LINGER_TICKS)?.opacity).toBe(1)
    expect(watch.look(LINGER_TICKS + FADE_TICKS / 2)?.opacity).toBeCloseTo(0.5)
    expect(watch.look(LINGER_TICKS + FADE_TICKS)).toBeNull()
  })

  it('slides in again for a new player, but not for the same one taking it back', () => {
    const watch = captionWatch()
    watch.observe(atFeet(3), 0)
    watch.observe(atFeet(3), 20)
    expect(watch.look(20)?.slideIn).toBe(1)
    watch.observe(atFeet(14), 30)
    expect(watch.look(30)).toEqual({ slot: 14, opacity: 1, slideIn: 0 })
  })

  it('starts over when time goes back (a new run)', () => {
    const watch = captionWatch()
    watch.observe(atFeet(3), 100)
    watch.observe(loose, 0)
    expect(watch.look(0)).toBeNull()
  })
})

describe('captionName', () => {
  it('shows a short name whole, in capitals', () => {
    expect(captionName('Pau Roca')).toBe('PAU ROCA')
  })

  it('cuts a long name to fit, ending in a dot', () => {
    const shown = captionName('Bartholomew Featherstone')
    expect(shown).toBe('BARTHOLOMEW FEA.')
    expect(shown.length).toBe(MAX_NAME_CHARS)
  })
})

describe('inkOn', () => {
  it('writes dark on a light shirt and light on a dark one', () => {
    expect(inkOn('#ffffff')).toBe('#101010')
    expect(inkOn('#ffd400')).toBe('#101010')
    expect(inkOn('#0d47a1')).toBe('#ffffff')
    expect(inkOn('#c62828')).toBe('#ffffff')
  })
})
