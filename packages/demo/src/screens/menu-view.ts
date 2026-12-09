import { PALETTE, pixelScreen } from '@aftertouch/client'
import { drawBackdrop } from './backdrop-view.ts'
import { SUBTITLE } from './intro.ts'
import { SUBTITLE_Y } from './intro-view.ts'
import { drawLogo } from './logo-view.ts'
import type { FlowEvent } from './flow.ts'
import {
  MENU_ITEMS,
  MENU_ROWS,
  MENU_START,
  menuAfterKey,
  menuAfterPointer,
  type MenuState,
} from './menu.ts'

/**
 * The menu on the canvas (#126): PLAY MATCH or TRAINING, by the keys, the mouse or a tap.
 * Calls `onChoose` once with the chosen item's event. Returns what removes it.
 */
export function mountMenu(host: HTMLElement, onChoose: (event: FlowEvent) => void): () => void {
  const screen = pixelScreen(host)
  let menu: MenuState = MENU_START
  let frameId = 0
  let startMs = -1
  const update = (next: MenuState) => {
    menu = next
    if (menu.chosen !== null) {
      const chosen = menu.chosen
      dispose()
      onChoose(chosen)
    }
  }
  const onKey = (e: KeyboardEvent) => {
    const next = menuAfterKey(menu, e.code)
    if (next === menu) return
    e.preventDefault()
    update(next)
  }
  const onPointer = (pressed: boolean) => (e: PointerEvent) => {
    const at = screen.toView(e.clientX, e.clientY)
    if (at !== null) update(menuAfterPointer(menu, at.y, pressed))
  }
  const onMove = onPointer(false)
  const onDown = onPointer(true)
  const draw = (now: number) => {
    if (startMs < 0) startMs = now
    const ms = now - startMs
    screen.draw((p) => {
      drawBackdrop(p, ms / 40, 2, ms)
      const mid = p.widthPx / 2
      drawLogo(p)
      p.text(SUBTITLE, mid, SUBTITLE_Y, { align: 'center', colour: PALETTE.leaf })
      const blinkOn = Math.floor(ms / 400) % 2 === 0
      MENU_ITEMS.forEach((item, i) => {
        const y = MENU_ROWS.topPx + i * MENU_ROWS.rowPx + 2
        const selected = i === menu.selected
        p.text(item.label, mid, y, {
          size: 2,
          align: 'center',
          colour: selected ? PALETTE.marker : PALETTE.ink,
          shadow: PALETTE.night,
        })
        if (selected && blinkOn) {
          p.text('>', mid - 78, y, { size: 2, colour: PALETTE.marker })
          p.text('<', mid + 68, y, { size: 2, colour: PALETTE.marker })
        }
      })
      p.text('ARROWS TO MOVE · ENTER TO CHOOSE', mid, p.heightPx - 14, {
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
    screen.element.removeEventListener('pointermove', onMove)
    screen.element.removeEventListener('pointerdown', onDown)
    screen.dispose()
  }
  addEventListener('keydown', onKey)
  screen.element.addEventListener('pointermove', onMove)
  screen.element.addEventListener('pointerdown', onDown)
  frameId = requestAnimationFrame(draw)
  return dispose
}
