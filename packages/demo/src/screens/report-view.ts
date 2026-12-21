import { PALETTE, pixelScreen } from '@aftertouch/client'
import { drawBackdrop } from './backdrop-view.ts'
import { leavesReport, opensReplay, type ReportText } from './report.ts'

/** Where the stats' three columns sit: the home value's right edge, the name's middle, the away value's left edge. */
const STAT_HOME_X = 264
const STAT_AWAY_X = 504

/**
 * The full-time report on the canvas (#129): FULL TIME, the score, the goals, and each side's
 * stats, over the floodlit backdrop. Enter, Space, Esc, a click or a tap goes back to the menu
 * (`onBack`, once); R watches the match again (`onReplay`, #30). Returns what removes it.
 */
export function mountReport(
  host: HTMLElement,
  text: ReportText,
  onBack: () => void,
  onReplay: () => void,
): () => void {
  const screen = pixelScreen(host, { fine: true })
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
    if (opensReplay(e.code) && !left) {
      e.preventDefault()
      left = true
      dispose()
      onReplay()
      return
    }
    if (!leavesReport(e.code)) return
    e.preventDefault()
    leave()
  }
  const draw = (now: number) => {
    if (startMs < 0) startMs = now
    const ms = now - startMs
    screen.draw((p) => {
      const mid = p.widthPx / 2
      drawBackdrop(p, ms)
      p.rect(64, 8, p.widthPx - 128, p.heightPx - 16, 'rgba(8, 10, 16, 0.78)')
      p.text('FULL TIME', mid, 20, {
        size: 4,
        align: 'center',
        colour: PALETTE.marker,
        shadow: PALETTE.rival,
      })
      p.text(text.score, mid, 68, { size: 4, align: 'center', shadow: PALETTE.night })
      text.goals.forEach((line, i) =>
        p.text(line, mid, 116 + i * 18, { size: 2, align: 'center', colour: PALETTE.leaf }),
      )
      const statsTop = 116 + Math.max(1, text.goals.length) * 18 + 16
      text.stats.forEach(([home, label, away], i) => {
        const y = statsTop + i * 20
        p.text(home, STAT_HOME_X, y, { size: 2, align: 'right', shadow: PALETTE.night })
        p.text(label, mid, y, { size: 2, align: 'center', colour: PALETTE.dim })
        p.text(away, STAT_AWAY_X, y, { size: 2, shadow: PALETTE.night })
      })
      if (Math.floor(ms / 500) % 2 === 0)
        p.text('ENTER FOR THE MENU  R FOR THE REPLAY', mid, p.heightPx - 36, {
          size: 2,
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
