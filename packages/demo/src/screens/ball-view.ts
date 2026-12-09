import { type Paint } from '@aftertouch/client'

/** The ball's radius, in fine view pixels. */
export const BALL_RADIUS_PX = 11

/** The middle of each of the ball's twelve dark panels: an icosahedron's corners, on the unit sphere. */
const PANELS: readonly (readonly [number, number, number])[] = (() => {
  const phi = (1 + Math.sqrt(5)) / 2
  const raw: [number, number, number][] = []
  for (const a of [-1, 1]) for (const b of [-phi, phi]) raw.push([0, a, b], [a, b, 0], [b, 0, a])
  return raw.map(([x, y, z]) => {
    const n = Math.hypot(x, y, z)
    return [x / n, y / n, z / n] as const
  })
})()
/** How close to a panel's middle a point is dark: the cosine of its angular radius. */
const PANEL_COS = 0.955

/** Leather lit from the top left, in four tones, light to dark; the panels likewise. */
const WHITE = ['#ffffff', '#e6eaf0', '#bcc3cd', '#858d9a'] as const
const DARK = ['#4a505c', '#2f343e', '#1e2129', '#121419'] as const
const LIGHT = (() => {
  const [x, y, z] = [-0.55, -0.65, 0.52]
  const n = Math.hypot(x, y, z)
  return [x / n, y / n, z / n] as const
})()

/**
 * A shaded leather ball with its centre at `x`, `y`, turned `turn` radians about its axle (it
 * rolls: pass the distance run over the radius), its shadow on the ground at `groundY`,
 * smaller and fainter the higher the ball is.
 */
export function drawBall(p: Paint, x: number, y: number, turn: number, groundY: number): void {
  const r = BALL_RADIUS_PX
  const lift = Math.max(0, groundY - y)
  const shadowW = Math.max(6, Math.round(r * 2.2 - lift / 5))
  p.ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0.12, 0.45 - lift / 200).toFixed(2)})`
  p.ctx.beginPath()
  p.ctx.ellipse(Math.round(x) + 2, groundY + r - 1, shadowW / 2, 2.5, 0, 0, Math.PI * 2)
  p.ctx.fill()

  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  const cx = Math.round(x)
  const cy = Math.round(y)
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const nx = (dx + 0.5) / (r + 0.5)
      const ny = (dy + 0.5) / (r + 0.5)
      const d2 = nx * nx + ny * ny
      if (d2 > 1) continue
      const nz = Math.sqrt(1 - d2)
      // Seen from the stand, a ball rolling along the pitch turns about the axis into the
      // screen: the surface point under this pixel, turned back into the ball's own frame.
      const bx = nx * cos + ny * sin
      const by = -nx * sin + ny * cos
      const bz = nz
      let dark = false
      for (const [px, py, pz] of PANELS)
        if (bx * px + by * py + bz * pz > PANEL_COS) {
          dark = true
          break
        }
      const lit = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]
      const tone = d2 > 0.82 ? 3 : lit > 0.75 ? 0 : lit > 0.4 ? 1 : lit > 0.05 ? 2 : 3
      p.rect(cx + dx, cy + dy, 1, 1, (dark ? DARK : WHITE)[tone]!)
    }
  // The spot of light where the floodlights catch it.
  p.rect(cx - 5, cy - 6, 3, 1, '#ffffff')
  p.rect(cx - 6, cy - 5, 1, 3, '#ffffff')
}
