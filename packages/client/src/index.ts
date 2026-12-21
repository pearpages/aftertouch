import type { MatchReport, MatchSheet, Side } from '@aftertouch/contract'
import type { TacticKey } from './input/tactics.ts'
import { browserClock } from './browser-clock.ts'
import { keyboardInput } from './input/keyboard.ts'
import { pointerInput } from './input/pointer.ts'
import { createMatchLoop, type MatchLoop } from './loop/match-loop.ts'
import { canvasRenderer } from './render/canvas-renderer.ts'
import type { Recording } from './replay/recording.ts'
import { createReplayViewer, type ReplayViewer } from './replay/viewer.ts'
import { browserSound } from './sound/browser-sound.ts'

/**
 * Plays a match in `host`: adds the screen, listens to the keyboard and runs the loop, after a
 * coin toss that shows which way each team plays, with sound unless `sound: false` (#27: the
 * referee, the ball and the crowd; M, − and + set it, and the settings are kept for the next
 * match). The
 * sheet must already be valid (`validateSheet`). `onFullTime` gets the match report once, at
 * full time; the screen stays until `stop`, which removes it and the listeners.
 *
 * @example
 * const match = startMatch(document.querySelector('main')!, sheet, {
 *   onFullTime: (report) => save(report),
 * })
 * match.stop()
 */
export function startMatch(
  host: HTMLElement,
  sheet: MatchSheet,
  options: {
    onFullTime?: (report: MatchReport) => void
    /** Lets Q on the pause screen quit (#126): called once, then the host stops the match. */
    onQuit?: () => void
    /** Watch mode: with a sheet whose `humanSide` is 'none', the number keys coach this side. */
    coachSide?: Side
    /** The tactic picked before kickoff for the side the number keys change (`kickoffState`). */
    kickoffTactic?: TacticKey
    /** Plays the match's sound; true unless the host turns it off. */
    sound?: boolean
  } = {},
): { stop(): void; loop: MatchLoop } {
  const { sound: withSound = true, ...rest } = options
  const renderer = canvasRenderer(host)
  const input = keyboardInput(window)
  const pointer = pointerInput(renderer.element, renderer.toView)
  const sound = browserSound(withSound)
  const loop = createMatchLoop(
    sheet,
    { clock: browserClock, input, renderer, audio: sound.audio, pointer },
    { ...rest, toss: true, sound: { crowd: true, ...sound.settings } },
  )
  loop.start()
  return {
    loop,
    stop() {
      loop.stop()
      input.dispose()
      pointer.dispose()
      renderer.dispose()
      sound.audio.dispose()
    },
  }
}

/**
 * Watches a recorded match again in `host` (#30): a match's `loop.recording`, once it has
 * reached full time. Space stands it still, Up and Down change the speed, Left and Right go
 * from goal to goal, and Esc calls `onBack`; the tick shows, to report a bug at an exact
 * moment. `stop` removes the screen and the listeners.
 *
 * @example
 * const replay = startReplay(element, match.loop.recording, { onBack: () => replay.stop() })
 */
export function startReplay(
  host: HTMLElement,
  recording: Recording,
  options: { onBack?: () => void; sound?: boolean } = {},
): { stop(): void; viewer: ReplayViewer } {
  const renderer = canvasRenderer(host)
  const input = keyboardInput(window)
  const sound = browserSound(options.sound ?? true)
  const viewer = createReplayViewer(
    recording,
    { clock: browserClock, input, renderer, audio: sound.audio },
    {
      ...(options.onBack && { onBack: options.onBack }),
      ...(sound.settings.settings && { sound: sound.settings.settings }),
    },
  )
  viewer.start()
  return {
    viewer,
    stop() {
      viewer.stop()
      input.dispose()
      renderer.dispose()
      sound.audio.dispose()
    },
  }
}

/**
 * Plays a match in `host` and resolves with the match report at full time: the call Futbol
 * Manager makes. The screen stays on the final score; remove `host`'s content to clear it.
 *
 * @example const report = await playMatch(element, sheet)
 */
export function playMatch(host: HTMLElement, sheet: MatchSheet): Promise<MatchReport> {
  return new Promise((resolve) => startMatch(host, sheet, { onFullTime: resolve }))
}

export { createMatchLoop, type MatchLoop } from './loop/match-loop.ts'
export type { Recording } from './replay/recording.ts'
export type { ReplayViewer } from './replay/viewer.ts'
export { playWelcome } from './sound/welcome.ts'
export {
  PALETTE,
  pixelScreen,
  viewPoint,
  type Paint,
  type PixelScreen,
  type TextOptions,
} from './render/pixel-screen.ts'
export { textWidthPx, type Align } from './render/pixel-font.ts'
export { drawLineups } from './render/lineup-view.ts'
export { kickoffState } from './render/lineup.ts'
export { TACTIC_KEYS, tacticOfCode, type TacticKey } from './input/tactics.ts'
export { VIEW_HEIGHT_PX, VIEW_WIDTH_PX } from './camera/camera.ts'
export type {
  AudioOut,
  Camera,
  Frame,
  InputSource,
  InputState,
  Renderer,
  ReplayMark,
  SoundCue,
  SoundSettings,
  WallClock,
} from './ports.ts'
