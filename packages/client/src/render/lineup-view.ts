import type { Kit, MatchSheet } from '@aftertouch/contract'
import type { MatchState } from '@aftertouch/engine'
import { VIEW_WIDTH_PX } from '../camera/camera.ts'
import { lineups, numberColourOn, type LineupSide } from './lineup.ts'
import { PALETTE, type Paint } from './pixel-screen.ts'

/*
 * Where everything sits, in pixels of the match's 384 × 216 grid; a fine screen doubles them.
 */
const PITCH = { x: 128, y: 50, w: 128, h: 98 } as const
const ROWS_TOP = 50
const ROW_PX = 9
const BENCH_TOP = 160
/** Each side's columns: the position, the number's right edge, the name, and the bench. */
const COLUMNS = {
  home: { position: 10, number: 38, name: 44, bench: 10 },
  away: { position: 262, number: 290, name: 296, bench: 200 },
} as const
const SHIRT = { w: 13, h: 9 } as const

/** The line-ups last drawn, so a frame does not work them out again while nothing moved. */
let cached: {
  sheet: MatchSheet
  state: MatchState
  tick: number
  shape: string
  sides: ReturnType<typeof lineups>
} | null = null

/**
 * Both line-ups as `state` has them, over whatever is already drawn: a dark panel, LINE-UPS,
 * each team's name, kit, formation and tactic, its players listed by line and standing on a
 * little pitch (home on the left), its bench below, and `footer` (what to press) at the
 * bottom when not empty. Works on the match's grid and on a fine one.
 */
export function drawLineups(p: Paint, sheet: MatchSheet, state: MatchState, footer: string): void {
  const { home, away } = state.teams
  const shape = `${home.formation} ${home.tactic} ${away.formation} ${away.tactic}`
  if (
    cached === null ||
    cached.sheet !== sheet ||
    cached.state !== state ||
    cached.tick !== state.tick ||
    cached.shape !== shape
  )
    cached = { sheet, state, tick: state.tick, shape, sides: lineups(sheet, state) }
  const u = p.widthPx / VIEW_WIDTH_PX
  const mid = p.widthPx / 2
  p.rect(4 * u, 4 * u, p.widthPx - 8 * u, p.heightPx - 8 * u, 'rgba(8, 10, 16, 0.86)')
  p.text('LINE-UPS', mid, 8 * u, {
    size: 2 * u,
    align: 'center',
    colour: PALETTE.marker,
    shadow: PALETTE.rival,
  })
  drawPitch(p, u)
  drawSide(p, u, cached.sides.home, COLUMNS.home)
  drawSide(p, u, cached.sides.away, COLUMNS.away)
  if (footer !== '')
    p.text(footer, mid, 200 * u, {
      size: u,
      align: 'center',
      colour: PALETTE.ink,
      shadow: PALETTE.night,
    })
}

function drawSide(
  p: Paint,
  u: number,
  side: LineupSide,
  at: (typeof COLUMNS)[keyof typeof COLUMNS],
): void {
  drawShirt(p, u, at.position + 6, 28, side.kit, '')
  p.text(side.name, (at.position + 16) * u, 23 * u, {
    size: u,
    colour: PALETTE.marker,
    shadow: PALETTE.night,
  })
  p.text(side.formation, (at.position + 16) * u, 32 * u, { size: u, colour: PALETTE.dim })
  p.text(side.tacticName, at.position * u, 41 * u, { size: u, colour: PALETTE.leaf })
  side.rows.forEach((row, i) => {
    const y = (ROWS_TOP + i * ROW_PX) * u
    p.text(row.position, at.position * u, y, { size: u, colour: PALETTE.leaf })
    p.text(row.number, at.number * u, y, { size: u, align: 'right', colour: PALETTE.dim })
    p.text(row.name, at.name * u, y, { size: u, colour: PALETTE.ink, shadow: PALETTE.night })
  })
  for (const shirt of side.shirts)
    drawShirt(
      p,
      u,
      PITCH.x + shirt.x * PITCH.w,
      PITCH.y + shirt.y * PITCH.h,
      side.kit,
      shirt.number,
    )
  p.text('BENCH', at.bench * u, BENCH_TOP * u, { size: u, colour: PALETTE.leaf })
  side.bench.forEach((line, i) =>
    p.text(line, at.bench * u, (BENCH_TOP + (i + 1) * ROW_PX) * u, {
      size: u,
      colour: PALETTE.dim,
    }),
  )
}

/** The little pitch: striped grass, its outline, halfway line, centre circle and boxes. */
function drawPitch(p: Paint, u: number): void {
  const { x, y, w, h } = PITCH
  const stripes = 8
  for (let i = 0; i < stripes; i++)
    p.rect(
      (x + (i * w) / stripes) * u,
      y * u,
      (w / stripes) * u,
      h * u,
      i % 2 === 0 ? PALETTE.grass : PALETTE.grassLight,
    )
  const { ctx } = p
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = u
  const line = (lx: number, ly: number, lw: number, lh: number) =>
    ctx.strokeRect((lx + 0.5) * u, (ly + 0.5) * u, (lw - 1) * u, (lh - 1) * u)
  line(x, y, w, h)
  p.rect((x + w / 2 - 0.5) * u, y * u, u, h * u, PALETTE.ink)
  ctx.beginPath()
  ctx.arc((x + w / 2) * u, (y + h / 2) * u, 12 * u, 0, Math.PI * 2)
  ctx.stroke()
  const boxH = 40
  const boxW = 16
  line(x, y + (h - boxH) / 2, boxW, boxH)
  line(x + w - boxW, y + (h - boxH) / 2, boxW, boxH)
}

/** A shirt centred on `cx`, `cy` in the team's colours (stripes too), its number on it. */
function drawShirt(p: Paint, u: number, cx: number, cy: number, kit: Kit, number: string): void {
  const left = Math.round(cx - SHIRT.w / 2)
  const top = Math.round(cy - SHIRT.h / 2)
  p.rect((left - 1) * u, (top - 1) * u, (SHIRT.w + 2) * u, (SHIRT.h + 2) * u, PALETTE.night)
  p.rect(left * u, top * u, SHIRT.w * u, SHIRT.h * u, kit.shirt)
  if (kit.stripes !== undefined)
    for (let sx = 2; sx < SHIRT.w; sx += 4)
      p.rect((left + sx) * u, top * u, u, SHIRT.h * u, kit.stripes)
  if (number !== '')
    p.text(number, (left + SHIRT.w / 2) * u, (top + 1) * u, {
      size: u,
      align: 'center',
      colour: numberColourOn(kit.shirt),
    })
}
