import { PALETTE, type Paint } from '@aftertouch/client'
import { mix } from './colour.ts'

/*
 * The stadium at night, seen from the stand (#128, ADR-0025), on the fine 768 × 432 view:
 * a starry sky, two floodlight pylons, the far stand with its roof and crowd, the
 * advertising boards and the pitch running away from us. Drawn for this project (P1).
 */

/** Where things sit down the view, in fine pixels. */
const ROOF_TOP_PX = 150
const ROOF_PX = 14
const CROWD_TOP_PX = ROOF_TOP_PX + ROOF_PX
const BOARDS_TOP_PX = 250
const BOARDS_PX = 14
const BOARD_W_PX = 128
/** The far touchline: where the pitch begins. */
export const PITCH_TOP_PX = BOARDS_TOP_PX + BOARDS_PX + 2

/** The two pylons, one by each corner behind the stand: x, the lamps' top, their scale. */
const PYLONS: readonly (readonly [number, number, number])[] = [
  [34, 34, 2],
  [734, 34, 2],
]

const SKY_TOP = '#02030a'
const SKY_LOW = '#0d1638'
const ROOF = '#161a24'
const ROOF_EDGE = '#2c3242'
const STEEL = '#3b4252'
const STEEL_LIT = '#6b7385'
const LAMP_OFF = '#2a2d36'
const LAMP_ON = '#fffbe8'
const BOARDS = [
  ['#c62828', '#ffffff', 'AFTERTOUCH'],
  ['#1a237e', '#ffd54f', 'CLOSE CONTROL'],
  ['#f9a825', '#1a1a1a', 'NIGHT MATCH'],
  ['#2e7d32', '#ffffff', 'FULL TIME'],
] as const
/** What the crowd wears, from far to near: scarves, coats, shirts. */
const CROWD = [
  '#7a2433',
  '#283d78',
  '#5b5f6b',
  '#8a6d3b',
  '#3e5c3a',
  '#9b3d2a',
  '#46424f',
  '#b8a68a',
]
const SKIN = ['#c99a7a', '#a8775a', '#e0b896', '#7a5440']

/** A fixed pseudo-random number in 0–1 for `n`: the same stadium on every load. */
const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

/** The parts that never change, drawn once per view size. */
let still: { key: string; image: HTMLCanvasElement } | null = null

/**
 * The menus' backdrop: the stadium with `lights` of its two banks of floodlights on (the
 * intro brings them up; every other screen has both), stars twinkling and camera flashes
 * going off in the crowd with `ms`.
 */
export function drawBackdrop(p: Paint, ms = 0, lights = 2): void {
  const key = `${p.widthPx}x${p.heightPx}`
  if (still?.key !== key) still = { key, image: stillImage(p.widthPx, p.heightPx) }
  p.ctx.drawImage(still.image, 0, 0)
  for (let x = 0, k = 0; x < p.widthPx; x += BOARD_W_PX, k++) {
    const [, ink, word] = BOARDS[k % BOARDS.length]!
    p.text(word, x + BOARD_W_PX / 2 - 1, BOARDS_TOP_PX + 4, { align: 'center', colour: ink })
  }
  stars(p, ms)
  const on = lights / 2
  if (on > 0) {
    floodlit(p, on)
    flashes(p, ms)
  }
  // Unlit, the stadium is dark; each bank lifts it.
  if (on < 1)
    p.rect(0, ROOF_TOP_PX, p.widthPx, p.heightPx, `rgba(2, 3, 10, ${(0.72 * (1 - on)).toFixed(2)})`)
  PYLONS.forEach(([x, top, size], i) => lamps(p, x, top, size, i < lights))
}

function stillImage(w: number, h: number): HTMLCanvasElement {
  const image = document.createElement('canvas')
  image.width = w
  image.height = h
  const g = image.getContext('2d')!
  const rect = (x: number, y: number, rw: number, rh: number, colour: string) => {
    g.fillStyle = colour
    g.fillRect(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh))
  }
  // The sky, banded rather than smooth, as a 90s palette would have it.
  const bands = 10
  for (let b = 0; b < bands; b++)
    rect(
      0,
      (b * ROOF_TOP_PX) / bands,
      w,
      ROOF_TOP_PX / bands + 1,
      mix(SKY_TOP, SKY_LOW, b / (bands - 1)),
    )
  // The pylons' masts: lattice towers behind the stand.
  for (const [x, top, size] of PYLONS) {
    const half = 3 * size
    const foot = CROWD_TOP_PX + 20
    for (let y = top + 18 * size; y < foot; y++) {
      const spread = half + Math.floor(((y - top) * size) / 40)
      rect(x - spread, y, 1, 1, STEEL)
      rect(x + spread, y, 1, 1, STEEL)
      // Cross-bracing: a zigzag between the legs.
      const step = (y - top) % (12 * size)
      const t = step / (12 * size)
      rect(
        x - spread + Math.round(2 * spread * (step < 6 * size ? 2 * t : 2 - 2 * t)),
        y,
        1,
        1,
        STEEL,
      )
    }
  }
  // The roof: its slab, its lit edge, the lamps under it and the posts holding it.
  rect(0, ROOF_TOP_PX, w, ROOF_PX, ROOF)
  rect(0, ROOF_TOP_PX, w, 2, ROOF_EDGE)
  for (let x = 12; x < w; x += 24) rect(x, ROOF_TOP_PX + ROOF_PX - 3, 4, 2, '#e9d99a')
  // The crowd: rows of fans, smaller and darker towards the back.
  rect(0, CROWD_TOP_PX, w, BOARDS_TOP_PX - CROWD_TOP_PX, '#0f1118')
  let row = 0
  for (let y = CROWD_TOP_PX + 2; y < BOARDS_TOP_PX - 6; y += 6, row++) {
    const shade = 0.55 + (0.45 * (y - CROWD_TOP_PX)) / (BOARDS_TOP_PX - CROWD_TOP_PX)
    for (let x = (row % 2) * 2; x < w; x += 4) {
      const n = row * 1000 + x
      if (hash(n) < 0.06) continue
      const jitter = Math.floor(hash(n + 0.5) * 2)
      rect(x, y + jitter + 3, 3, 4, dim(CROWD[Math.floor(hash(n + 0.25) * CROWD.length)]!, shade))
      rect(x, y + jitter, 3, 3, dim(SKIN[Math.floor(hash(n + 0.75) * SKIN.length)]!, shade))
    }
  }
  for (let x = 64; x < w; x += 128)
    rect(x, ROOF_TOP_PX + ROOF_PX, 3, BOARDS_TOP_PX - CROWD_TOP_PX - ROOF_PX + 14, ROOF)
  // The advertising boards along the far touchline.
  for (let x = 0, k = 0; x < w; x += BOARD_W_PX, k++) {
    const [back] = BOARDS[k % BOARDS.length]!
    rect(x, BOARDS_TOP_PX, BOARD_W_PX - 2, BOARDS_PX, back)
    rect(x, BOARDS_TOP_PX, BOARD_W_PX - 2, 1, 'rgba(255, 255, 255, 0.35)')
  }
  // The pitch, its mown bands widening as they come nearer: a band at distance `d` (1 at the
  // bottom of the view, `far` at the far touchline) sits at a height that falls as 1 / d.
  const far = 4
  const yAt = (d: number) => h - ((h - PITCH_TOP_PX) * (1 - 1 / d)) / (1 - 1 / far)
  const distance = (k: number) => far - ((far - 1) * k) / 12
  for (let k = 0; k < 12; k++) {
    const top = yAt(distance(k))
    rect(
      0,
      top,
      w,
      yAt(distance(k + 1)) - top + 1,
      k % 2 === 0 ? PALETTE.grass : PALETTE.grassLight,
    )
  }
  // Its lines: the far touchline, the halfway line, the centre circle in perspective.
  rect(0, PITCH_TOP_PX, w, 2, '#f1f8e9')
  const midX = w / 2
  rect(midX - 1, PITCH_TOP_PX, 2, h - PITCH_TOP_PX, '#f1f8e9')
  const cy = yAt(1.38)
  for (let a = 0; a < 720; a++) {
    const t = (a / 720) * Math.PI * 2
    rect(midX + Math.cos(t) * 150, cy + Math.sin(t) * 46, 2, 2, '#f1f8e9')
  }
  rect(midX - 3, cy - 1, 6, 3, '#f1f8e9')
  return image
}

/** The floodlights' work: beams through the night air, a glow over the stand, light on the grass. */
function floodlit(p: Paint, on: number): void {
  const g = p.ctx
  for (const [x, top, size] of PYLONS) {
    const beam = g.createLinearGradient(x, top, x, p.heightPx)
    beam.addColorStop(0, `rgba(255, 246, 214, ${(0.16 * on).toFixed(3)})`)
    beam.addColorStop(1, 'rgba(255, 246, 214, 0)')
    g.fillStyle = beam
    g.beginPath()
    g.moveTo(x - 10 * size, top + 6 * size)
    g.lineTo(x + 10 * size, top + 6 * size)
    g.lineTo(p.widthPx / 2 + (x - p.widthPx / 2) * 0.1 + 140, p.heightPx)
    g.lineTo(p.widthPx / 2 + (x - p.widthPx / 2) * 0.1 - 140, p.heightPx)
    g.fill()
    const glow = g.createRadialGradient(x, top + 6 * size, 0, x, top + 6 * size, 46 * size)
    glow.addColorStop(0, `rgba(255, 250, 225, ${(0.55 * on).toFixed(3)})`)
    glow.addColorStop(1, 'rgba(255, 250, 225, 0)')
    g.fillStyle = glow
    g.fillRect(x - 46 * size, top + 6 * size - 46 * size, 92 * size, 92 * size)
  }
}

/** A pylon's head: a frame of lamps, `size` times the near ones' scale, lit or not. */
function lamps(p: Paint, x: number, top: number, size: number, lit: boolean): void {
  const cols = 4
  const rows = 3
  const lamp = 3 * size
  const gap = size
  const w = cols * (lamp + gap) + gap
  const h = rows * (lamp + gap) + gap
  p.rect(x - w / 2 - 1, top - 1, w + 2, h + 2, '#0b0d12')
  p.rect(x - w / 2, top, w, h, lit ? STEEL_LIT : STEEL)
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      p.rect(
        x - w / 2 + gap + c * (lamp + gap),
        top + gap + r * (lamp + gap),
        lamp,
        lamp,
        lit ? LAMP_ON : LAMP_OFF,
      )
}

/** Stars above the stand, a few twinkling at a time. */
function stars(p: Paint, ms: number): void {
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(hash(i + 0.1) * p.widthPx)
    const y = Math.floor(hash(i + 0.2) * (ROOF_TOP_PX - 12))
    const bright = hash(i + 0.3) > 0.85
    const twinkle = Math.floor(ms / 260 + i * 5) % 13 === 0
    if (twinkle) continue
    p.rect(x, y, 1, 1, bright ? '#ffffff' : '#7c87a8')
    if (bright) {
      p.rect(x - 1, y, 3, 1, 'rgba(255, 255, 255, 0.5)')
      p.rect(x, y - 1, 1, 3, 'rgba(255, 255, 255, 0.5)')
    }
  }
}

/** Camera flashes in the crowd: a few at a time, each lasting a moment. */
function flashes(p: Paint, ms: number): void {
  const beat = Math.floor(ms / 140)
  for (let k = 0; k < 3; k++) {
    const n = beat * 3 + k
    if (hash(n + 0.9) < 0.45) continue
    const x = Math.floor(hash(n + 0.15) * p.widthPx)
    const y = CROWD_TOP_PX + 4 + Math.floor(hash(n + 0.35) * (BOARDS_TOP_PX - CROWD_TOP_PX - 10))
    p.rect(x - 1, y - 1, 3, 3, '#ffffff')
    p.rect(x - 3, y, 7, 1, 'rgba(255, 255, 255, 0.6)')
    p.rect(x, y - 3, 1, 7, 'rgba(255, 255, 255, 0.6)')
  }
}

function dim(hex: string, by: number): string {
  return mix('#000000', hex, by)
}
