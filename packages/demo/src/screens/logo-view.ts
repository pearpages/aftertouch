import { type Paint } from '@aftertouch/client'
import { mix } from './colour.ts'
import { SHINE_HALF_PX } from './intro.ts'
import {
  LETTER_H,
  LETTER_W,
  LOGO_SCALE,
  LOGO_TEXT,
  LOGO_TOP_PX,
  letterHoles,
  letterMask,
  logoLetter,
} from './logo.ts'

/** How deep the letters' block runs back, down and right, in view pixels. */
const DEPTH_PX = 7
/** A letter's image: the letter, its dark outline and its block, with room for both. */
const PAD_PX = 2
const IMAGE_W = LETTER_W * LOGO_SCALE + PAD_PX * 2 + DEPTH_PX
const IMAGE_H = LETTER_H * LOGO_SCALE + PAD_PX * 2 + DEPTH_PX

/** The face, top to bottom: sky chrome above the horizon, molten gold below. */
const FACE = [
  '#ffffff',
  '#f3f8ff',
  '#e2eeff',
  '#cfe2fb',
  '#b9d3f4',
  '#a3c2ea',
  '#8eb1df',
  '#7aa0d3',
  '#ffe27a',
  '#ffd04f',
  '#ffbd2e',
  '#ffa61f',
  '#ff8f1a',
  '#f7761a',
  '#ec5f1c',
  '#dd4a1f',
] as const
const OUTLINE = '#170b26'
const BLOCK_NEAR = '#a3214a'
const BLOCK_FAR = '#4a0f2c'
const BEVEL_LIGHT = 'rgba(255, 255, 255, 0.85)'
const BEVEL_DARK = 'rgba(70, 20, 10, 0.45)'

/** Each letter drawn once, as the face with everything around it, and as a white glint for the shine. */
let images: { letter: HTMLCanvasElement; glint: HTMLCanvasElement }[] | null = null

/**
 * The AFTERTOUCH logo (#128, ADR-0025): bevelled letters with a chrome-to-gold face, a dark
 * outline and a deep block behind. `tops` places each letter (the intro drops them in; the
 * menu leaves them at `LOGO_TOP_PX`), and `shineX`, when given, is a glint of light across
 * it, with a sparkle where it crosses the top.
 */
export function drawLogo(
  p: Paint,
  tops: readonly number[] = [...LOGO_TEXT].map(() => LOGO_TOP_PX),
  shineX: number | null = null,
): void {
  images ??= [...LOGO_TEXT].map((_, i) => letterImages(letterMask(i)))
  for (let i = 0; i < LOGO_TEXT.length; i++) {
    const left = logoLetter(i).leftPx - PAD_PX
    const top = tops[i]! - PAD_PX
    p.ctx.drawImage(images[i]!.letter, left, top)
    if (shineX === null) continue
    const from = shineX - SHINE_HALF_PX
    if (from > left + IMAGE_W || shineX + SHINE_HALF_PX < left) continue
    p.ctx.save()
    p.ctx.beginPath()
    // A slanted band, as light across a polished face.
    p.ctx.moveTo(from + 14, top)
    p.ctx.lineTo(from + 14 + SHINE_HALF_PX, top)
    p.ctx.lineTo(from + SHINE_HALF_PX, top + IMAGE_H)
    p.ctx.lineTo(from, top + IMAGE_H)
    p.ctx.clip()
    p.ctx.drawImage(images[i]!.glint, left, top)
    p.ctx.restore()
  }
  if (shineX !== null) sparkle(p, shineX + 10, LOGO_TOP_PX - 2)
}

/** A four-pointed star of light, 15 pixels across. */
function sparkle(p: Paint, x: number, y: number): void {
  const cx = Math.round(x)
  const cy = Math.round(y)
  p.rect(cx - 7, cy, 15, 1, 'rgba(255, 255, 255, 0.7)')
  p.rect(cx, cy - 7, 1, 15, 'rgba(255, 255, 255, 0.7)')
  p.rect(cx - 3, cy - 1, 7, 3, '#ffffff')
  p.rect(cx - 1, cy - 3, 3, 7, '#ffffff')
}

function letterImages(mask: readonly (readonly boolean[])[]): {
  letter: HTMLCanvasElement
  glint: HTMLCanvasElement
} {
  const at = (x: number, y: number) => mask[y]?.[x] === true
  // The block shows around the letter, never inside its counters: they stay open to the sky.
  const holes = letterHoles(mask)
  const hole = (x: number, y: number) => holes[y]?.[x] === true
  const letter = canvas()
  const g = letter.getContext('2d')!
  const dot = (x: number, y: number, colour: string) => {
    g.fillStyle = colour
    g.fillRect(x + PAD_PX, y + PAD_PX, 1, 1)
  }
  const h = mask.length
  const w = mask[0]!.length
  // The block, from the back forward, darkening with depth, each layer outlined.
  for (let d = DEPTH_PX; d >= 1; d--)
    for (let y = -1; y <= h; y++)
      for (let x = -1; x <= w; x++) {
        if (hole(x + d, y + d)) continue
        if (at(x, y))
          dot(x + d, y + d, d === DEPTH_PX ? OUTLINE : mix(BLOCK_NEAR, BLOCK_FAR, d / DEPTH_PX))
        else if (d === DEPTH_PX && near(at, x, y)) dot(x + d, y + d, OUTLINE)
      }
  // The outline around the face.
  for (let y = -1; y <= h; y++)
    for (let x = -1; x <= w; x++) if (!at(x, y) && near(at, x, y)) dot(x, y, OUTLINE)
  // The face, banded top to bottom, then the bevel on its edges.
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!at(x, y)) continue
      dot(x, y, FACE[Math.min(FACE.length - 1, Math.floor((y * FACE.length) / h))]!)
      if (!at(x, y - 1) || !at(x - 1, y)) dot(x, y, BEVEL_LIGHT)
      else if (!at(x, y + 1) || !at(x + 1, y)) dot(x, y, BEVEL_DARK)
    }
  const glint = canvas()
  const gg = glint.getContext('2d')!
  gg.fillStyle = 'rgba(255, 255, 255, 0.8)'
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (at(x, y)) gg.fillRect(x + PAD_PX, y + PAD_PX, 1, 1)
  return { letter, glint }
}

const near = (at: (x: number, y: number) => boolean, x: number, y: number): boolean =>
  at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)

function canvas(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = IMAGE_W
  c.height = IMAGE_H
  return c
}
