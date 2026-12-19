import {
  drawLineups,
  kickoffState,
  pixelScreen,
  tacticOfCode,
  type TacticKey,
} from '@aftertouch/client'
import type { MatchSheet, Side } from '@aftertouch/contract'
import { drawBackdrop } from './backdrop-view.ts'
import { navKeyOf } from './nav.ts'

/**
 * Both starting line-ups before kickoff, over the floodlit backdrop. The number keys pick
 * `side`'s tactic, and the line-up shows it as the match will play it. Enter, Space, a click
 * or a tap kicks off with that tactic (`onKickOff`, null when none was picked); Esc goes back
 * (`onBack`); either once. Returns what removes it.
 */
export function mountLineups(
  host: HTMLElement,
  sheet: MatchSheet,
  side: Side,
  onKickOff: (tactic: TacticKey | null) => void,
  onBack: () => void,
): () => void {
  const screen = pixelScreen(host, { fine: true })
  let tactic: TacticKey | null = null
  let state = kickoffState(sheet, side, null)
  let frameId = 0
  let startMs = -1
  let left = false
  const leave = (then: () => void) => {
    if (left) return
    left = true
    dispose()
    then()
  }
  const onKey = (e: KeyboardEvent) => {
    const picked = tacticOfCode(e.code)
    if (picked !== null) {
      e.preventDefault()
      tactic = picked
      state = kickoffState(sheet, side, tactic)
      return
    }
    const key = navKeyOf(e.code)
    if (key !== 'choose' && key !== 'back') return
    e.preventDefault()
    leave(key === 'choose' ? () => onKickOff(tactic) : onBack)
  }
  const onPointer = () => leave(() => onKickOff(tactic))
  const draw = (now: number) => {
    if (startMs < 0) startMs = now
    const ms = now - startMs
    screen.draw((p) => {
      drawBackdrop(p, ms)
      const blinkOn = Math.floor(ms / 500) % 2 === 0
      drawLineups(
        p,
        sheet,
        state,
        blinkOn ? '1–0 TACTIC · ENTER TO KICK OFF · ESC FOR THE MENU' : '',
      )
    })
    frameId = requestAnimationFrame(draw)
  }
  const dispose = () => {
    cancelAnimationFrame(frameId)
    removeEventListener('keydown', onKey)
    screen.element.removeEventListener('pointerdown', onPointer)
    screen.dispose()
  }
  addEventListener('keydown', onKey)
  screen.element.addEventListener('pointerdown', onPointer)
  frameId = requestAnimationFrame(draw)
  return dispose
}
