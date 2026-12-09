import { VIEW_HEIGHT_PX, VIEW_WIDTH_PX } from '../camera/camera.ts'
import { GLYPH_H, ADVANCE_PX, fontText, glyphOf, textLeftPx, type Align } from './pixel-font.ts'
import { GRASS, MARKER, RIVAL_MARKER } from './markers.ts'
import { integerScale } from './scale.ts'

/** The colours the screens share with the match. */
export const PALETTE = {
  /** The pitch lines and plain text. */
  ink: '#e8f5e9',
  /** Headings, the highlight and what to press. */
  marker: MARKER,
  /** Warnings and the rival. */
  rival: RIVAL_MARKER,
  /** Quiet text: hints and counts. */
  dim: '#8a8f8a',
  /** Group headings. */
  leaf: '#a5d6a7',
  /** Behind everything. */
  night: '#101010',
  grass: GRASS[0],
  grassLight: GRASS[1],
} as const

/** How text is drawn: its colour, size (a whole multiple of the 5 × 7 font), alignment and drop shadow. */
export interface TextOptions {
  readonly colour?: string
  readonly size?: number
  readonly align?: Align
  /** A colour to draw the text in one font pixel down and right, under it. */
  readonly shadow?: string
}

/**
 * What a screen draws with, in view pixels (0, 0 is the top left). `ctx` is the view's own
 * canvas, for anything the helpers don't cover.
 */
export interface Paint {
  readonly ctx: CanvasRenderingContext2D
  readonly widthPx: number
  readonly heightPx: number
  fill(colour: string): void
  rect(x: number, y: number, w: number, h: number, colour: string): void
  /** `text` in the bitmap font, its top at `y`. */
  text(text: string, x: number, y: number, options?: TextOptions): void
  /** A pixel-art picture: rows of `#` (ink) and anything else (left clear), each pixel `scale` square. */
  bitmap(rows: readonly string[], x: number, y: number, colour: string, scale?: number): void
}

/** A crisp pixel-art canvas in a host element: see `pixelScreen`. */
export interface PixelScreen {
  /** The visible canvas, scaled up from the view. */
  readonly element: HTMLCanvasElement
  /** Calls `paint` on the view, then copies it onto the visible canvas. */
  draw(paint: (p: Paint) => void): void
  /** The view pixel under a pointer at `clientX`, `clientY`, or null outside the screen. */
  toView(clientX: number, clientY: number): { readonly x: number; readonly y: number } | null
  /** Removes the canvas and stops listening to the window. */
  dispose(): void
}

/**
 * A pixel-art screen in `host` (#125): a `widthPx` × `heightPx` view (by default the match's
 * 384 × 216), copied onto a visible canvas at the largest whole-number scale that fits the
 * host, with smoothing off, so pixels stay square without CSS. It rescales with the window.
 * `scaleWith` takes the scale of another screen showing the 384-pixel-wide match view instead,
 * so a strip keeps the pitch's width (#127); it must be created after that screen, so it
 * rescales after it. `fine` draws on a grid twice as fine, 768 × 432 by default, shown at the
 * size the 384 grid would have (ADR-0025): sizes are then given in fine pixels.
 *
 * @example
 * const screen = pixelScreen(host)
 * screen.draw((p) => {
 *   p.fill(PALETTE.night)
 *   p.text('PRESS SPACE', p.widthPx / 2, 100, { align: 'center', colour: PALETTE.marker })
 * })
 */
export function pixelScreen(
  host: HTMLElement,
  options: {
    widthPx?: number
    heightPx?: number
    scaleWith?: HTMLCanvasElement
    fine?: boolean
  } = {},
): PixelScreen {
  const density = options.fine === true ? 2 : 1
  const widthPx = options.widthPx ?? VIEW_WIDTH_PX * density
  const heightPx = options.heightPx ?? VIEW_HEIGHT_PX * density
  const element = document.createElement('canvas')
  element.className = 'aftertouch-screen'
  host.append(element)
  const screenCtx = context(element)

  const view = document.createElement('canvas')
  view.width = widthPx
  view.height = heightPx
  const ctx = context(view)
  const glyphs = glyphCache()

  let scale = 1
  const resize = () => {
    const other = options.scaleWith
    scale =
      other !== undefined
        ? Math.max(1, Math.round(other.width / VIEW_WIDTH_PX))
        : integerScale(host.clientWidth || innerWidth, host.clientHeight || innerHeight)
    const size = canvasSize(widthPx, heightPx, scale, density)
    element.width = size.width
    element.height = size.height
    screenCtx.imageSmoothingEnabled = false
  }
  resize()
  addEventListener('resize', resize)

  const paint: Paint = {
    ctx,
    widthPx,
    heightPx,
    fill(colour) {
      ctx.fillStyle = colour
      ctx.fillRect(0, 0, widthPx, heightPx)
    },
    rect(x, y, w, h, colour) {
      ctx.fillStyle = colour
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
    },
    text(text, x, y, o = {}) {
      const size = o.size ?? 1
      const shown = fontText(text)
      const left = textLeftPx(shown, Math.round(x), o.align ?? 'left', size)
      const top = Math.round(y)
      if (o.shadow !== undefined) write(ctx, glyphs, shown, left + size, top + size, o.shadow, size)
      write(ctx, glyphs, shown, left, top, o.colour ?? PALETTE.ink, size)
    },
    bitmap(rows, x, y, colour, s = 1) {
      ctx.fillStyle = colour
      const left = Math.round(x)
      const top = Math.round(y)
      rows.forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
          if (row[c] === '#') ctx.fillRect(left + c * s, top + r * s, s, s)
        }
      })
    },
  }

  return {
    element,
    draw(painter) {
      painter(paint)
      screenCtx.drawImage(view, 0, 0, element.width, element.height)
    },
    toView(clientX, clientY) {
      const box = element.getBoundingClientRect()
      return viewPoint(
        clientX - box.left,
        clientY - box.top,
        box.width,
        box.height,
        widthPx,
        heightPx,
      )
    },
    dispose() {
      removeEventListener('resize', resize)
      element.remove()
    },
  }
}

/**
 * The visible canvas's size for a `widthPx` × `heightPx` view, at `scale` screen pixels per
 * pixel of the match's grid, with `density` view pixels to each of those (1, or 2 when fine).
 *
 * @example canvasSize(768, 432, 2, 2) // { width: 768, height: 432 }
 */
export function canvasSize(
  widthPx: number,
  heightPx: number,
  scale: number,
  density: number,
): { readonly width: number; readonly height: number } {
  return {
    width: Math.round((widthPx * scale) / density),
    height: Math.round((heightPx * scale) / density),
  }
}

/**
 * The view pixel at `x`, `y` within a box `boxW` × `boxH` showing a `widthPx` × `heightPx`
 * view, or null outside it.
 *
 * @example viewPoint(200, 100, 768, 432, 384, 216) // { x: 100, y: 50 }
 */
export function viewPoint(
  x: number,
  y: number,
  boxW: number,
  boxH: number,
  widthPx: number,
  heightPx: number,
): { readonly x: number; readonly y: number } | null {
  if (boxW <= 0 || boxH <= 0 || x < 0 || y < 0 || x >= boxW || y >= boxH) return null
  return { x: Math.floor((x * widthPx) / boxW), y: Math.floor((y * heightPx) / boxH) }
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('pixelScreen: this browser gives no 2D canvas context')
  ctx.imageSmoothingEnabled = false
  return ctx
}

type GlyphCache = (char: string, colour: string, size: number) => HTMLCanvasElement

/** Each glyph drawn once per colour and size, then copied: text is drawn every frame. */
function glyphCache(): GlyphCache {
  const cache = new Map<string, HTMLCanvasElement>()
  return (char, colour, size) => {
    const key = `${char}|${colour}|${size}`
    let image = cache.get(key)
    if (image === undefined) {
      image = document.createElement('canvas')
      image.width = ADVANCE_PX * size
      image.height = GLYPH_H * size
      const g = context(image)
      g.fillStyle = colour
      glyphOf(char).forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
          if (row[c] === '#') g.fillRect(c * size, r * size, size, size)
        }
      })
      cache.set(key, image)
    }
    return image
  }
}

function write(
  ctx: CanvasRenderingContext2D,
  glyphs: GlyphCache,
  text: string,
  left: number,
  top: number,
  colour: string,
  size: number,
): void {
  let x = left
  for (const char of text) {
    if (char !== ' ') ctx.drawImage(glyphs(char, colour, size), x, top)
    x += ADVANCE_PX * size
  }
}
