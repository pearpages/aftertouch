import { describe, expect, it } from 'vitest'
import { BALL_GROUND_Y, BALL_REST_X, INTRO_MS, SUBTITLE, introFrame } from './intro.ts'
import {
  LETTER_H,
  LETTER_W,
  LOGO_LEFT_PX,
  LOGO_SCALE,
  LOGO_TEXT,
  LOGO_TOP_PX,
  LOGO_W_PX,
  letterHoles,
  letterMask,
  logoLetter,
} from './logo.ts'

const each = (stepMs: number) =>
  Array.from({ length: Math.ceil(INTRO_MS / stepMs) + 1 }, (_, i) => i * stepMs)

describe('the intro (#128)', () => {
  it('starts dark and empty', () => {
    const start = introFrame(0)
    expect(start.lights).toBe(0)
    expect(start.ball).toBe(null)
    expect(start.letters.every((l) => l.topPx < 0 && !l.settled)).toBe(true)
    expect(start.shineX).toBe(null)
    expect(start.subtitleChars).toBe(0)
    expect(start.pressOn).toBe(false)
    expect(start.done).toBe(false)
  })

  it('lasts five to six seconds, then hands over to the menu', () => {
    expect(INTRO_MS).toBeGreaterThanOrEqual(5000)
    expect(INTRO_MS).toBeLessThanOrEqual(6000)
    expect(introFrame(INTRO_MS - 1).done).toBe(false)
    expect(introFrame(INTRO_MS).done).toBe(true)
  })

  it('ends as the menu begins: lights on, the logo in place, the subtitle whole, the ball at rest', () => {
    const end = introFrame(INTRO_MS)
    expect(end.lights).toBe(2)
    expect(end.letters.every((l) => l.settled && l.topPx === LOGO_TOP_PX)).toBe(true)
    expect(end.subtitleChars).toBe(SUBTITLE.length)
    expect(end.ball).toEqual({ x: BALL_REST_X, y: BALL_GROUND_Y })
    expect(end.shineX).toBe(null)
  })

  it('drops the letters left to right, each one falling only down until it lands', () => {
    let landedAt = -1
    for (let i = 0; i < LOGO_TEXT.length; i++) {
      const tops = each(10).map((ms) => introFrame(ms).letters[i]!.topPx)
      const firstAtPlace = tops.indexOf(LOGO_TOP_PX)
      expect(firstAtPlace).toBeGreaterThan(landedAt)
      landedAt = firstAtPlace
      for (let k = 1; k <= firstAtPlace; k++) expect(tops[k]!).toBeGreaterThanOrEqual(tops[k - 1]!)
      // After landing it rebounds a little and settles; it never goes below its place.
      expect(Math.max(...tops)).toBe(LOGO_TOP_PX)
    }
  })

  it('bounces the ball lower each time, never under the ground, moving only forward', () => {
    const frames = each(10).map((ms) => introFrame(ms).ball)
    const shown = frames.filter((b) => b !== null)
    for (let k = 1; k < shown.length; k++)
      expect(shown[k]!.x).toBeGreaterThanOrEqual(shown[k - 1]!.x)
    expect(shown.every((b) => b.y <= BALL_GROUND_Y)).toBe(true)
    const highest = Math.min(...shown.map((b) => b.y))
    expect(BALL_GROUND_Y - highest).toBeGreaterThan(30)
  })

  it('sweeps the shine once across the logo, after the letters have landed', () => {
    const shines = each(10)
      .map((ms) => ({ ms, x: introFrame(ms).shineX }))
      .filter((s) => s.x !== null)
    expect(shines.length).toBeGreaterThan(10)
    const lastLanding = each(10).find((ms) => introFrame(ms).letters.every((l) => l.settled))!
    expect(shines[0]!.ms).toBeGreaterThan(lastLanding)
    expect(shines[0]!.x!).toBeLessThan(LOGO_LEFT_PX)
    expect(shines.at(-1)!.x!).toBeGreaterThan(LOGO_LEFT_PX + LOGO_W_PX)
  })

  it('types the subtitle out, then blinks PRESS SPACE', () => {
    const typed = each(10).map((ms) => introFrame(ms).subtitleChars)
    for (let k = 1; k < typed.length; k++) expect(typed[k]!).toBeGreaterThanOrEqual(typed[k - 1]!)
    const blinks = each(10).map((ms) => introFrame(ms).pressOn)
    const changes = blinks.filter((on, k) => k > 0 && on !== blinks[k - 1]).length
    expect(changes).toBeGreaterThanOrEqual(3)
  })
})

describe('the logo', () => {
  it('spells AFTERTOUCH in 8 × 10 letters, centred on the fine view', () => {
    expect(LOGO_TEXT).toBe('AFTERTOUCH')
    for (let i = 0; i < LOGO_TEXT.length; i++) {
      const { rows } = logoLetter(i)
      expect(rows).toHaveLength(10)
      for (const row of rows) expect(row).toMatch(new RegExp(`^[#.]{${LETTER_W}}$`))
    }
    expect(logoLetter(0).leftPx).toBe(LOGO_LEFT_PX)
    expect(LOGO_LEFT_PX * 2 + LOGO_W_PX).toBeGreaterThanOrEqual(767)
    expect(LOGO_LEFT_PX * 2 + LOGO_W_PX).toBeLessThanOrEqual(769)
  })

  it('cuts the outer corners on the diagonal, and only those', () => {
    const a = letterMask(0)
    expect(a).toHaveLength(LETTER_H * LOGO_SCALE)
    expect(a[0]).toHaveLength(LETTER_W * LOGO_SCALE)
    // The A's crossbar meets its legs on the left: no cut on the inside.
    expect(a[5 * LOGO_SCALE]![2 * LOGO_SCALE]).toBe(true)
    // Its feet are cut.
    expect(a[LETTER_H * LOGO_SCALE - 1]![0]).toBe(false)
    // The H's crossbar meets its uprights: no cut on the inside.
    const h = letterMask(LOGO_TEXT.indexOf('H'))
    expect(h[4 * LOGO_SCALE]![2 * LOGO_SCALE]).toBe(true)
  })

  it("runs steps on the diagonal: the A's shoulders, the R's leg, the O's corners", () => {
    const at = (letter: string, y: number, x: number) =>
      letterMask(LOGO_TEXT.indexOf(letter))[y]![x]
    // The A's shoulder: the cell left of its top bar is half inked, along the slope.
    expect(at('A', LOGO_SCALE - 1, 2 * LOGO_SCALE - 1)).toBe(true)
    expect(at('A', 0, LOGO_SCALE)).toBe(false)
    // The R's leg: the cell right of its knee is half inked.
    expect(at('R', 7 * LOGO_SCALE - 1, 6 * LOGO_SCALE)).toBe(true)
    // …and a notch, pointing in, where the bowl's slope meets the leg's.
    expect(at('R', 6 * LOGO_SCALE + 3, 7 * LOGO_SCALE - 1)).toBe(false)
    // The O's top-left corner is a slope, not a square.
    expect(at('O', LOGO_SCALE - 1, LOGO_SCALE - 1)).toBe(true)
    expect(at('O', 0, 0)).toBe(false)
  })

  it('keeps the inside corners square where strokes meet: the T under its bar', () => {
    const t = letterMask(LOGO_TEXT.indexOf('T'))
    for (let y = 2 * LOGO_SCALE; y < 3 * LOGO_SCALE; y++)
      for (let x = 2 * LOGO_SCALE; x < 3 * LOGO_SCALE; x++) expect(t[y]![x]).toBe(false)
  })

  it("finds the counters the outside cannot reach: the O's middle, not the C's mouth", () => {
    const middle = [5 * LOGO_SCALE, 4 * LOGO_SCALE] as const
    const o = letterHoles(letterMask(LOGO_TEXT.indexOf('O')))
    const c = letterHoles(letterMask(LOGO_TEXT.indexOf('C')))
    expect(o[middle[0]]![middle[1]]).toBe(true)
    expect(o[0]![0]).toBe(false)
    expect(c[middle[0]]![middle[1]]).toBe(false)
  })
})
