import type { MatchSheet, PlayerId, PlayerSheet } from '@aftertouch/contract'
import { attributeProfile } from '@aftertouch/engine'
import { PALETTE, type Paint } from './pixel-screen.ts'
import { drawRadar, RADAR_COLOURS } from './radar.ts'
import { SUBS_LAYOUT, subsCompared, type SubsPlayer, type SubsState } from './subs.ts'

/** What to press, at the foot of the screen. */
const FOOTER = 'I J K L MOVE · ENTER PICK · ESC BACK'

/**
 * The subs screen (#170) over whatever is drawn, on the match's grid: a dark panel, the
 * players on the pitch and the bench, the cursor and the player picked to go off, the subs
 * left, and the radar comparing the picked player with the one under the cursor, named
 * underneath in their colours.
 */
export function drawSubs(p: Paint, sheet: MatchSheet, subs: SubsState): void {
  const { rows, pitch, bench, radar } = SUBS_LAYOUT
  p.rect(4, 4, p.widthPx - 8, p.heightPx - 8, 'rgba(8, 10, 16, 0.9)')
  p.text('SUBSTITUTIONS', p.widthPx / 2, 9, {
    size: 2,
    align: 'center',
    colour: PALETTE.marker,
    shadow: PALETTE.rival,
  })
  p.text(`SUBS LEFT ${subs.subsLeft}`, p.widthPx - 12, 28, { align: 'right', colour: PALETTE.leaf })
  p.text('ON THE PITCH', pitch.leftPx, 28, { colour: PALETTE.leaf })
  p.text('BENCH', bench.leftPx, 28, { colour: PALETTE.leaf })
  const rowTop = (row: number) => rows.topPx + row * rows.rowPx
  const highlight = (column: 'pitch' | 'bench', row: number, colour: string) => {
    const { leftPx, widthPx } = SUBS_LAYOUT[column]
    p.rect(leftPx - 2, rowTop(row) - 1, widthPx, rows.heightPx, colour)
  }
  if (subs.picked !== null) highlight('pitch', subs.picked, 'rgba(255, 235, 59, 0.25)')
  highlight(subs.cursor.column, subs.cursor.row, 'rgba(79, 195, 247, 0.3)')
  const queued = new Set(subs.queue.map((q) => q.on))
  subs.pitch.forEach((player, row) =>
    drawRow(p, player, pitch.leftPx, rowTop(row), queued.has(player.id)),
  )
  subs.bench.forEach((player, row) => drawRow(p, player, bench.leftPx, rowTop(row), false))
  if (subs.bench.length === 0)
    p.text('Nobody on the bench', bench.leftPx, rowTop(0), { colour: PALETTE.dim })

  const byId = new Map<PlayerId, PlayerSheet>(
    [...sheet[subs.side].starters, ...sheet[subs.side].bench].map((pl) => [pl.id, pl]),
  )
  const compared = subsCompared(subs)
  const profileOf = (id: PlayerId | null) => {
    const player = id === null ? undefined : byId.get(id)
    return player === undefined ? null : attributeProfile(player)
  }
  drawRadar(p, radar, profileOf(compared.picked), profileOf(compared.hovered))
  const legendTop = radar.y + radar.radiusPx + 18
  const nameOf = (id: PlayerId | null) => (id === null ? '' : (byId.get(id)?.name ?? id))
  p.text(nameOf(compared.picked), radar.x, legendTop, {
    align: 'center',
    colour: RADAR_COLOURS.picked,
  })
  p.text(nameOf(compared.hovered), radar.x, legendTop + 10, {
    align: 'center',
    colour: RADAR_COLOURS.hovered,
  })
  p.text(FOOTER, p.widthPx / 2, 200, {
    align: 'center',
    colour: PALETTE.ink,
    shadow: PALETTE.night,
  })
}

/** A row: the shirt number, the name, and a note when the player cannot be picked or is new. */
function drawRow(p: Paint, player: SubsPlayer, left: number, top: number, cameOn: boolean): void {
  const ready = player.status === 'ready'
  p.text(player.number, left + 12, top, { align: 'right', colour: PALETTE.dim })
  p.text(player.name, left + 16, top, {
    colour: !ready ? PALETTE.dim : cameOn ? PALETTE.leaf : PALETTE.ink,
    shadow: PALETTE.night,
  })
  const note =
    player.status === 'sentOff' ? 'OFF' : player.status === 'used' ? 'ON' : cameOn ? 'NEW' : ''
  if (note !== '')
    p.text(note, left + 106, top, {
      align: 'right',
      colour: player.status === 'sentOff' ? PALETTE.rival : PALETTE.dim,
    })
}
