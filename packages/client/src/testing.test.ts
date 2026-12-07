import { describe, expect, it } from 'vitest'
import { SCENARIOS, slotOf, type Scenario, type ScenarioEnd } from '@aftertouch/engine/testing'
import { NO_INPUT, type Frame, type Renderer, type WallClock } from './ports.ts'
import { STEP_MS } from './loop/fixed-step.ts'
import { createScenarioLoop } from './testing.ts'

const fakeClock = () => {
  let now = 0
  let callback: ((ms: number) => void) | null = null
  const clock: WallClock = {
    now: () => now,
    onFrame: (cb) => {
      callback = cb
      return () => (callback = null)
    },
  }
  const frame = (ms: number) => {
    now += ms
    callback?.(now)
  }
  return { clock, frame }
}

const scenario: Scenario = { ...SCENARIOS[0]!, limitSeconds: 1 }

const run = () => {
  const clock = fakeClock()
  const frames: Frame[] = []
  const renderer: Renderer = { draw: (f) => frames.push({ ...f }) }
  const ends: ScenarioEnd[] = []
  const loop = createScenarioLoop(
    scenario,
    { clock: clock.clock, input: { read: () => NO_INPUT, dispose: () => {} }, renderer },
    { onEnd: (end) => ends.push(end) },
  )
  return { clock, frames, ends, loop }
}

describe('createScenarioLoop: a scenario played in the match loop (#85)', () => {
  it('starts from the placed scenario, with the human on the player it names', () => {
    const { loop } = run()
    const human = scenario.players.find((p) => slotOf(p) === slotOf(scenario.human))!
    expect(loop.state.tick).toBe(0)
    expect(loop.controlled).toBe(slotOf(scenario.human))
    expect(loop.state.players[loop.controlled]).toMatchObject({ x: human.x, y: human.y })
  })

  it('freezes when the run ends, reporting how once, and draws the last frame', () => {
    const { clock, frames, ends, loop } = run()
    loop.start()
    for (let i = 0; i < 90; i++) clock.frame(STEP_MS)
    expect(ends).toEqual([{ kind: 'time', seconds: 1 }])
    const frozenAt = loop.state.tick
    expect(frozenAt).toBe(60)
    const drawn = frames.length
    for (let i = 0; i < 10; i++) clock.frame(STEP_MS)
    expect(loop.state.tick).toBe(frozenAt)
    expect(frames).toHaveLength(drawn)
  })
})
