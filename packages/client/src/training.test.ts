import { describe, expect, it } from 'vitest'
import { DRILLS, slotOf, type Drill, type DrillEnd } from '@aftertouch/engine/training'
import { NO_INPUT, type Frame, type Renderer, type WallClock } from './ports.ts'
import { STEP_MS } from './loop/fixed-step.ts'
import { createDrillLoop } from './training.ts'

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

// The ball lies over the touchline: the first step calls a throw-in, and the run ends.
const { name, group, tryThis, players, human } = DRILLS[0]!
const drill: Drill = { name, group, tryThis, players, human, ball: { x: 40, y: 0 } }

const run = () => {
  const clock = fakeClock()
  const frames: Frame[] = []
  const renderer: Renderer = { draw: (f) => frames.push({ ...f }) }
  const ends: DrillEnd[] = []
  const loop = createDrillLoop(
    drill,
    { clock: clock.clock, input: { read: () => NO_INPUT, dispose: () => {} }, renderer },
    { onEnd: (end) => ends.push(end) },
  )
  return { clock, frames, ends, loop }
}

describe('createDrillLoop: a drill played in the match loop (#85)', () => {
  it('starts from the placed drill, with the human on the player it names', () => {
    const { loop } = run()
    const human = drill.players.find((p) => slotOf(p) === slotOf(drill.human))!
    expect(loop.state.tick).toBe(0)
    expect(loop.controlled).toBe(slotOf(drill.human))
    expect(loop.state.players[loop.controlled]).toMatchObject({ x: human.x, y: human.y })
  })

  it('freezes when the run ends, reporting how once, and draws the last frame', () => {
    const { clock, frames, ends, loop } = run()
    loop.start()
    for (let i = 0; i < 90; i++) clock.frame(STEP_MS)
    expect(ends).toEqual([{ kind: 'out', restart: 'throwIn' }])
    const frozenAt = loop.state.tick
    expect(frozenAt).toBe(1)
    const drawn = frames.length
    for (let i = 0; i < 10; i++) clock.frame(STEP_MS)
    expect(loop.state.tick).toBe(frozenAt)
    expect(frames).toHaveLength(drawn)
  })
})
