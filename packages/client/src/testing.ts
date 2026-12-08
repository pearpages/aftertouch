/**
 * The scenario runner (#84, #85) and the sprite sheet (#95): `@aftertouch/client/testing`, for
 * the demo's dev-only routes. Not part of what Futbol Manager embeds; the published demo leaves it out.
 */
import {
  placeScenario,
  scenarioEnd,
  type Scenario,
  type ScenarioEnd,
} from '@aftertouch/engine/testing'
import type { Side } from '@aftertouch/contract'
import { browserClock } from './browser-clock.ts'
import { keyboardInput } from './input/keyboard.ts'
import type { TacticKey } from './input/tactics.ts'
import { createMatchLoop, type MatchLoop } from './loop/match-loop.ts'
import type { InputSource, Renderer, WallClock } from './ports.ts'
import { canvasRenderer } from './render/canvas-renderer.ts'

/**
 * Plays `scenario` in the match loop: the engine places it, the loop runs it like a match,
 * and once it ends (a goal, a foul, the ball out, the time limit) the loop stops, leaving the
 * last frame on screen, and `onEnd` gets how it ended. To play it again, make a new loop.
 *
 * @example
 * const loop = createScenarioLoop(scenario, { clock, input, renderer }, { onEnd: show })
 * loop.start()
 */
export function createScenarioLoop(
  scenario: Scenario,
  deps: { clock: WallClock; input: InputSource; renderer: Renderer },
  options: {
    onEnd?: (end: ScenarioEnd) => void
    onTactic?: (side: Side, key: TacticKey) => void
  } = {},
): MatchLoop {
  const { sheet, state } = placeScenario(scenario)
  let ended = false
  const renderer: Renderer = {
    draw(frame) {
      if (ended) return
      deps.renderer.draw(frame)
      const end = scenarioEnd(state, scenario)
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
      tacticKeys: scenario.tacticKeys === true,
      ...(options.onTactic && { onTactic: options.onTactic }),
    },
  )
  return loop
}

/**
 * Plays `scenario` in `host` with the keyboard, the way `startMatch` plays a match. `stop`
 * removes the screen and the listeners.
 *
 * @example
 * const run = startScenario(host, SCENARIOS[0]!, { onEnd: (end) => band.show(end) })
 * run.stop()
 */
export function startScenario(
  host: HTMLElement,
  scenario: Scenario,
  options: {
    onEnd?: (end: ScenarioEnd) => void
    onTactic?: (side: Side, key: TacticKey) => void
  } = {},
): { stop(): void; loop: MatchLoop } {
  const renderer = canvasRenderer(host)
  const input = keyboardInput(window)
  const loop = createScenarioLoop(scenario, { clock: browserClock, input, renderer }, options)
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

export { SCENARIOS, slotOf, type Scenario, type ScenarioEnd } from '@aftertouch/engine/testing'

export { TACTIC_KEYS, tacticLabel, type TacticKey } from './input/tactics.ts'

export { SHEET_FACINGS, SHEET_ROWS, SPRITE_SHEET, spriteSheet } from './render/sprite-sheet.ts'
