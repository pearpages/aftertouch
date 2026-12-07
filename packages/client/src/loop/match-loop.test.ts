import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import {
  NO_INPUT,
  type Frame,
  type InputSource,
  type InputState,
  type Renderer,
  type WallClock,
} from '../ports.ts'
import { STEP_MS } from './fixed-step.ts'
import { createMatchLoop } from './match-loop.ts'

/** A wall clock the test drives: `frame(ms)` advances time and runs the frame callback. */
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
  return { clock, frame, running: () => callback !== null }
}

const fakeInput = () => {
  let state: InputState = NO_INPUT
  const input: InputSource = { read: () => state, dispose: () => {} }
  return { input, hold: (keys: Partial<InputState>) => (state = { ...NO_INPUT, ...keys }) }
}

const fakeRenderer = () => {
  const frames: Frame[] = []
  const renderer: Renderer = { draw: (f) => frames.push({ ...f }) }
  return { renderer, frames }
}

const setup = () => {
  const clock = fakeClock()
  const input = fakeInput()
  const render = fakeRenderer()
  const loop = createMatchLoop(aSheet(), {
    clock: clock.clock,
    input: input.input,
    renderer: render.renderer,
  })
  return { clock, input, render, loop }
}

describe('the match loop', () => {
  it('steps the engine at 60 Hz of wall time and draws once per frame', () => {
    const { clock, render, loop } = setup()
    loop.start()
    for (let i = 0; i < 30; i++) clock.frame(1000 / 30)
    expect(loop.state.tick).toBe(60)
    expect(render.frames).toHaveLength(30)
  })

  it('runs the human’s player the way the arrows point, sending a command only when they change', () => {
    const { clock, input, loop } = setup()
    loop.start()
    const slot = loop.controlled
    const startY = loop.state.players[slot]!.y
    input.hold({ up: true })
    for (let i = 0; i < 120; i++) clock.frame(STEP_MS)
    expect(loop.state.players[slot]!.y).toBeGreaterThan(startY + 3)
    expect(loop.state.players[slot]!.intent).toBe(256)
    expect(loop.commandsSent).toBe(1)
    input.hold({})
    clock.frame(STEP_MS)
    expect(loop.state.players[slot]!.intent).toBe(null)
    expect(loop.commandsSent).toBe(2)
  })

  it('controls a home player when the human plays at home', () => {
    const { loop } = setup()
    expect(loop.state.players[loop.controlled]!.side).toBe('home')
  })

  it('gives the renderer how far it is between two ticks, for interpolation', () => {
    const { clock, render, loop } = setup()
    loop.start()
    clock.frame(STEP_MS * 1.25)
    expect(render.frames.at(-1)!.alpha).toBeCloseTo(0.25, 9)
  })

  it('stops stepping and drawing when stopped', () => {
    const { clock, render, loop } = setup()
    loop.start()
    clock.frame(STEP_MS)
    loop.stop()
    expect(clock.running()).toBe(false)
    clock.frame(STEP_MS * 10)
    expect(loop.state.tick).toBe(1)
    expect(render.frames).toHaveLength(1)
  })
})
