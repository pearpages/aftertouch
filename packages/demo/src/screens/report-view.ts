import { PALETTE, pixelScreen } from '@aftertouch/client'
import { drawBackdrop } from './backdrop-view.ts'
import { leavesReport, type ReportText } from './report.ts'

/** Where the stats' three columns sit: the home value's right edge, the name's middle, the away value's left edge. */
const STAT_HOME_X = 132
const STAT_AWAY_X = 252

/**
 * The full-time report on the canvas (#129): FULL TIME, the score, the goals, and each side's
 * stats, over the floodlit backdrop. Enter, Space, Esc, a click or a tap goes back to the menu
 * (`onBack`, once). Returns what removes it.
 */
export function mountReport(host: HTMLElement, text: ReportText, onBack: () => void): () => void {
  const screen = pixelScreen(host)
  let frameId = 0
  let startMs = -1
  let left = false
  const leave = () => {
    if (left) return
    left = true
    dispose()
    onBack()
  }
  const onKey = (e: KeyboardEvent) => {
    if (!leavesReport(e.code)) return
    e.preventDefault()
    leave()
  }
  const draw = (now: number) => {
    if (startMs < 0) startMs = now
    const ms = now - startMs
    screen.draw((p) => {
      const mid = p.widthPx / 2
      drawBackdrop(p, ms / 40, 2, ms)
      p.text('FULL TIME', mid, 10, {
        size: 2,
        align: 'center',
        colour: PALETTE.marker,
        shadow: PALETTE.rival,
      })
      p.text(text.score, mid, 34, { size: 2, align: 'center', shadow: PALETTE.night })
      text.goals.forEach((line, i) =>
        p.text(line, mid, 58 + i * 9, { align: 'center', colour: PALETTE.leaf }),
      )
      const statsTop = 58 + Math.max(1, text.goals.length) * 9 + 8
      text.stats.forEach(([home, label, away], i) => {
        const y = statsTop + i * 10
        p.text(home, STAT_HOME_X, y, { align: 'right', shadow: PALETTE.night })
        p.text(label, mid, y, { align: 'center', colour: PALETTE.dim })
        p.text(away, STAT_AWAY_X, y, { shadow: PALETTE.night })
      })
      if (Math.floor(ms / 500) % 2 === 0)
        p.text('ENTER FOR THE MENU', mid, p.heightPx - 14, {
          align: 'center',
          colour: PALETTE.ink,
          shadow: PALETTE.night,
        })
    })
    frameId = requestAnimationFrame(draw)
  }
  const dispose = () => {
    cancelAnimationFrame(frameId)
    removeEventListener('keydown', onKey)
    screen.dispose()
  }
  addEventListener('keydown', onKey)
  screen.element.addEventListener('pointerdown', leave)
  frameId = requestAnimationFrame(draw)
  return dispose
}
