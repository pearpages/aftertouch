import type { MatchSheet } from '@aftertouch/contract'
import { browserClock } from './browser-clock.ts'
import { keyboardInput } from './input/keyboard.ts'
import { createMatchLoop, type MatchLoop } from './loop/match-loop.ts'
import { canvasRenderer } from './render/canvas-renderer.ts'

/**
 * Plays a match in `host`: adds the screen, listens to the keyboard and runs the loop. The
 * sheet must already be valid (`validateSheet`). Returns a handle to stop it, which removes
 * the screen and the listeners. `playMatch`, resolving to the match report, comes with #13.
 *
 * @example
 * const match = startMatch(document.querySelector('main')!, sheet)
 * match.stop()
 */
export function startMatch(
  host: HTMLElement,
  sheet: MatchSheet,
): { stop(): void; loop: MatchLoop } {
  const renderer = canvasRenderer(host)
  const input = keyboardInput(window)
  const loop = createMatchLoop(sheet, { clock: browserClock, input, renderer })
  loop.start()
  return {
    loop,
    stop() {
      loop.stop()
      input.dispose()
      renderer.dispose()
    },
  }
}

export { createMatchLoop, type MatchLoop } from './loop/match-loop.ts'
export type { Camera, Frame, InputSource, InputState, Renderer, WallClock } from './ports.ts'
