/**
 * Training mode (#123): the drill runner, as `@aftertouch/client/training`. Public, and shipped
 * in the demo's Training mode (ADR-0024); the one door to the engine's drills.
 */
import { placeDrill, drillEnd, type Drill, type DrillEnd } from '@aftertouch/engine/training'
import type { Side } from '@aftertouch/contract'
import { browserClock } from './browser-clock.ts'
import { keyboardInput } from './input/keyboard.ts'
import type { TacticKey } from './input/tactics.ts'
import { createMatchLoop, type MatchLoop } from './loop/match-loop.ts'
import type { AudioOut, InputSource, Renderer, SoundSettings, WallClock } from './ports.ts'
import { canvasRenderer } from './render/canvas-renderer.ts'
import { browserSound } from './sound/browser-sound.ts'

/**
 * Plays `drill` in the match loop: the engine places it, the loop runs it like a match,
 * and once it ends (a goal, a foul, the ball out, the time limit) the loop stops, leaving the
 * last frame on screen, and `onEnd` gets how it ended. To play it again, make a new loop.
 *
 * @example
 * const loop = createDrillLoop(drill, { clock, input, renderer }, { onEnd: show })
 * loop.start()
 */
export function createDrillLoop(
  drill: Drill,
  deps: { clock: WallClock; input: InputSource; renderer: Renderer; audio?: AudioOut },
  options: {
    onEnd?: (end: DrillEnd) => void
    onTactic?: (side: Side, key: TacticKey) => void
    /** The sound settings kept, and where to keep a change; a drill has no crowd (#27). */
    sound?: { settings?: SoundSettings; onSettings?: (settings: SoundSettings) => void }
  } = {},
): MatchLoop {
  const { sheet, state } = placeDrill(drill)
  let ended = false
  const renderer: Renderer = {
    draw(frame) {
      if (ended) return
      deps.renderer.draw(frame)
      const end = drillEnd(state)
      if (end === null) return
      ended = true
      loop.stop()
      options.onEnd?.(end)
    },
  }
  const loop = createMatchLoop(
    sheet,
    { ...deps, renderer },
    {
      from: state,
      tacticKeys: drill.tacticKeys === true,
      subs: false,
      goalReplays: false,
      ...(options.onTactic && { onTactic: options.onTactic }),
      sound: { ...options.sound, crowd: false },
    },
  )
  return loop
}

/**
 * Plays `drill` in `host` with the keyboard and sound, the way `startMatch` plays a match, to
 * empty stands. `stop` removes the screen, the listeners and the sound.
 *
 * @example
 * const run = startDrill(host, DRILLS[0]!, { onEnd: (end) => band.show(end) })
 * run.stop()
 */
export function startDrill(
  host: HTMLElement,
  drill: Drill,
  options: {
    onEnd?: (end: DrillEnd) => void
    onTactic?: (side: Side, key: TacticKey) => void
  } = {},
): { stop(): void; loop: MatchLoop } {
  const renderer = canvasRenderer(host)
  const input = keyboardInput(window)
  const sound = browserSound(true)
  const loop = createDrillLoop(
    drill,
    { clock: browserClock, input, renderer, audio: sound.audio },
    { ...options, sound: sound.settings },
  )
  loop.start()
  return {
    loop,
    stop() {
      loop.stop()
      input.dispose()
      renderer.dispose()
      sound.audio.dispose()
    },
  }
}

export {
  DRILLS,
  slotOf,
  type Drill,
  type DrillCard,
  type DrillEnd,
} from '@aftertouch/engine/training'
export { NO_PLAYER } from '@aftertouch/engine'

export { TACTIC_KEYS, tacticLabel, type TacticKey } from './input/tactics.ts'
