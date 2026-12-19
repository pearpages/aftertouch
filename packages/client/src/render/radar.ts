import type { AttributeName, AttributeProfile } from '@aftertouch/engine'
import { MARKER } from './markers.ts'
import { PALETTE, type Paint } from './pixel-screen.ts'

/** Where a radar chart sits, in view pixels: its centre and the rim's radius. */
export interface RadarLayout {
  readonly x: number
  readonly y: number
  readonly radiusPx: number
}

/** The two players' colours: the one picked, and the one under the cursor; apart on any kit. */
export const RADAR_COLOURS = { picked: MARKER, hovered: '#4fc3f7' } as const

/** Each attribute's label on its axis, three letters in the bitmap font. */
const LABELS: Record<AttributeName, string> = {
  pace: 'PAC',
  finishing: 'FIN',
  passing: 'PAS',
  dribbling: 'DRI',
  tackling: 'TAC',
  heading: 'HEA',
  keeping: 'KEE',
  stamina: 'STA',
}

/** Rings drawn at these values, as a scale to read the polygons against. */
const RINGS = [25, 50, 75, 99] as const

/**
 * Where `value` (1–99, clamped) sits on axis `axis` of `axes`, in view pixels (#169): 1 at the
 * centre, 99 on the rim. The first axis points up and the rest go round clockwise.
 *
 * @example radarPoint({ x: 100, y: 60, radiusPx: 40 }, 0, 8, 99) // { x: 100, y: 20 }
 */
export function radarPoint(
  layout: RadarLayout,
  axis: number,
  axes: number,
  value: number,
): { x: number; y: number } {
  const share = (Math.min(99, Math.max(1, value)) - 1) / 98
  const angle = -Math.PI / 2 + (2 * Math.PI * axis) / axes
  return {
    x: layout.x + Math.cos(angle) * layout.radiusPx * share,
    y: layout.y + Math.sin(angle) * layout.radiusPx * share,
  }
}

/**
 * A radar chart of the eight attributes (#169): rings and axes with their labels, the `picked`
 * player's polygon and, over it, the `hovered` one's, each in its `RADAR_COLOURS`. With
 * `hovered` null only the picked player shows; both null, just the empty chart.
 */
export function drawRadar(
  p: Paint,
  layout: RadarLayout,
  picked: AttributeProfile | null,
  hovered: AttributeProfile | null,
): void {
  const axes = (picked ?? hovered)?.length ?? 8
  const { ctx } = p
  ctx.save()
  ctx.lineWidth = 1
  ctx.strokeStyle = PALETTE.dim
  for (const ring of RINGS) {
    tracePolygon(ctx, layout, axes, () => ring)
    ctx.stroke()
  }
  for (let axis = 0; axis < axes; axis++) {
    const rim = radarPoint(layout, axis, axes, 99)
    ctx.beginPath()
    ctx.moveTo(layout.x, layout.y)
    ctx.lineTo(rim.x, rim.y)
    ctx.stroke()
  }
  if (picked !== null) drawProfile(ctx, layout, picked, RADAR_COLOURS.picked)
  if (hovered !== null) drawProfile(ctx, layout, hovered, RADAR_COLOURS.hovered)
  ctx.restore()
  const names = picked ?? hovered
  if (names === null) return
  for (let axis = 0; axis < axes; axis++) {
    // Labels sit just beyond the rim, centred on their axis.
    const at = radarPoint({ ...layout, radiusPx: layout.radiusPx + 7 }, axis, axes, 99)
    p.text(LABELS[names[axis]!.name], Math.round(at.x), Math.round(at.y) - 3, {
      align: 'center',
      colour: PALETTE.ink,
    })
  }
}

function drawProfile(
  ctx: CanvasRenderingContext2D,
  layout: RadarLayout,
  profile: AttributeProfile,
  colour: string,
): void {
  tracePolygon(ctx, layout, profile.length, (axis) => profile[axis]!.value)
  ctx.globalAlpha = 0.3
  ctx.fillStyle = colour
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.strokeStyle = colour
  ctx.stroke()
}

function tracePolygon(
  ctx: CanvasRenderingContext2D,
  layout: RadarLayout,
  axes: number,
  valueAt: (axis: number) => number,
): void {
  ctx.beginPath()
  for (let axis = 0; axis < axes; axis++) {
    const { x, y } = radarPoint(layout, axis, axes, valueAt(axis))
    if (axis === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
}
