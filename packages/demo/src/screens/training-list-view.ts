import { PALETTE, pixelScreen } from '@aftertouch/client'
import {
  LIST,
  listAfterKey,
  listAfterPointer,
  listStart,
  shownRows,
  wrapWords,
  type ListAction,
  type ListRow,
  type ListState,
} from './training-list.ts'

/** A drill as the list shows it. */
interface ListedDrill {
  readonly name: string
  readonly tryThis: string
}

/** The longest line of a description, in characters of the font, and how many lines it gets. */
const TRY_CHARS = 60
const TRY_LINES = 3

/** Up and down arrows for a list that goes on beyond the screen. */
const MORE_ABOVE = ['..#..', '.###.', '#####']
const MORE_BELOW = ['#####', '.###.', '..#..']

/**
 * The Training list on the canvas (#127): each group's heading with its drills under it, the
 * highlighted drill's description at the bottom. The keys, the mouse or a tap move and pick;
 * `onPlay` gets the chosen drill, `onBack` is Esc. `notice`, when given, replaces the
 * description: a drill route that named no drill. Returns what removes it.
 */
export function mountTrainingList(
  host: HTMLElement,
  drills: readonly ListedDrill[],
  rows: readonly ListRow[],
  options: {
    selected: number
    notice: string | null
    onPlay: (drill: number) => void
    onBack: () => void
  },
): () => void {
  const screen = pixelScreen(host, { fine: true })
  let list: ListState = listStart(rows, options.selected)
  let frameId = 0
  let done = false
  const act = (next: { state: ListState; action: ListAction }) => {
    list = next.state
    if (next.action.kind === 'none' || done) return
    done = true
    if (next.action.kind === 'play') options.onPlay(next.action.drill)
    else options.onBack()
  }
  const onKey = (e: KeyboardEvent) => {
    const next = listAfterKey(list, e.code, rows)
    if (next.state === list && next.action.kind === 'none') return
    e.preventDefault()
    act(next)
  }
  const onPointer = (pressed: boolean) => (e: PointerEvent) => {
    const at = screen.toView(e.clientX, e.clientY)
    if (at !== null) act(listAfterPointer(list, at.y, pressed, rows))
  }
  const onMove = onPointer(false)
  const onDown = onPointer(true)

  const draw = (ms: number) => {
    screen.draw((p) => {
      const mid = p.widthPx / 2
      p.fill(PALETTE.night)
      p.text('TRAINING', mid, 18, {
        size: 3,
        align: 'center',
        colour: PALETTE.marker,
        shadow: PALETTE.rival,
      })
      const blinkOn = Math.floor(ms / 400) % 2 === 0
      shownRows(list, rows).forEach((row, i) => {
        const y = LIST.topPx + i * LIST.rowPx + 3
        if (row.kind === 'group') {
          p.text(row.label, 32, y, { size: 2, colour: PALETTE.leaf })
          return
        }
        const selected = row.drill === list.selected
        if (selected) {
          p.rect(44, y - 4, 600, LIST.rowPx - 2, PALETTE.grass)
          if (blinkOn) p.text('>', 48, y, { size: 2, colour: PALETTE.marker })
        }
        p.text(row.label, 68, y, { size: 2, colour: selected ? PALETTE.marker : PALETTE.ink })
      })
      if (list.firstRow > 0) p.bitmap(MORE_ABOVE, 724, LIST.topPx, PALETTE.dim, 4)
      if (list.firstRow + LIST.visibleRows < rows.length)
        p.bitmap(MORE_BELOW, 724, LIST.topPx + LIST.visibleRows * LIST.rowPx - 16, PALETTE.dim, 4)
      const bottom = LIST.topPx + LIST.visibleRows * LIST.rowPx + 8
      p.rect(32, bottom, p.widthPx - 64, 2, PALETTE.dim)
      const lines =
        options.notice !== null
          ? [options.notice]
          : wrapWords(drills[list.selected]?.tryThis ?? '', TRY_CHARS, TRY_LINES)
      const colour = options.notice !== null ? PALETTE.rival : PALETTE.ink
      lines.forEach((line, i) => p.text(line, 32, bottom + 12 + i * 18, { size: 2, colour }))
      p.text('ENTER PLAY · ESC MENU', mid, p.heightPx - 20, {
        size: 2,
        align: 'center',
        colour: PALETTE.dim,
      })
    })
    frameId = requestAnimationFrame(draw)
  }
  addEventListener('keydown', onKey)
  screen.element.addEventListener('pointermove', onMove)
  screen.element.addEventListener('pointerdown', onDown)
  frameId = requestAnimationFrame(draw)
  return () => {
    cancelAnimationFrame(frameId)
    removeEventListener('keydown', onKey)
    screen.dispose()
  }
}
