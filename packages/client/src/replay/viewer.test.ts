import { describe, expect, it } from 'vitest'
import { STEP_MS } from '../loop/fixed-step.ts'
import {
  NO_INPUT,
  type Frame,
  type InputSource,
  type InputState,
  type MenuKey,
  type WallClock,
} from '../ports.ts'
import { GOAL_REPLAY_BEFORE_TICKS } from './goal-replay.ts'
import { playRecorded } from './played-match.test-support.ts'
import { createReplayViewer, lastGoalStart, nextGoalStart } from './viewer.ts'

const played = playRecorded()
const { recording } = played.recorder
const goals = recording.events.filter((event) => event.type === 'goal')

const setup = () => {
  let now = 0
  let callback: ((ms: number) => void) | null = null
  const clock: WallClock = {
    now: () => now,
    onFrame: (cb) => {
      callback = cb
      return () => (callback = null)
    },
  }
  let held: InputState = NO_INPUT
  const input: InputSource = { read: () => held, dispose: () => {} }
  const frames: Frame[] = []
  let backs = 0
  const viewer = createReplayViewer(
    recording,
    { clock, input, renderer: { draw: (frame) => frames.push(frame) } },
    { onBack: () => (backs += 1) },
  )
  viewer.start()
  const frame = (count = 1) => {
    for (let index = 0; index < count; index++) {
      now += STEP_MS
      callback?.(now)
      held = { ...held, menuKeys: [] }
    }
  }
  /** One press of a menu key (or Space, `pause`), read on the next frame. */
  const press = (key: MenuKey | 'pause') => {
    held = key === 'pause' ? { ...NO_INPUT, pause: true } : { ...NO_INPUT, menuKeys: [key] }
    frame()
    held = NO_INPUT
  }
  return { viewer, frames, frame, press, backs: () => backs }
}

describe('createReplayViewer', () => {
  it('plays the match from its start at normal speed, marked as the viewer', () => {
    const { viewer, frames, frame } = setup()
    frame(60)
    expect(viewer.tick).toBe(60)
    expect(frames.at(-1)!.replay).toEqual({ speed: 1, viewer: true })
  })

  it('goes faster with Up, up to four times, and slower with Down', () => {
    const { viewer, frame, press } = setup()
    press('up')
    press('up')
    press('up')
    expect(viewer.speed).toBe(4)
    const from = viewer.tick
    frame(10)
    expect(viewer.tick).toBe(from + 40)
    press('down')
    expect(viewer.speed).toBe(2)
  })

  it('stands still on Space, and plays on with Space or Enter', () => {
    const { viewer, frames, frame, press } = setup()
    frame(10)
    press('pause')
    const stood = viewer.tick
    frame(30)
    expect(viewer.tick).toBe(stood)
    expect(frames.at(-1)!.replay!.speed).toBe(0)
    press('choose')
    frame(10)
    expect(viewer.tick).toBeGreaterThan(stood)
  })

  it('goes to the run-up of the next goal with Right, and back with Left', () => {
    expect(goals.length).toBeGreaterThan(1)
    const { viewer, frames, press } = setup()
    press('right')
    const first = goals[0]!.tick - GOAL_REPLAY_BEFORE_TICKS
    expect(viewer.tick).toBeGreaterThanOrEqual(first)
    expect(viewer.tick).toBeLessThanOrEqual(first + 1)
    press('right')
    expect(viewer.tick).toBeGreaterThanOrEqual(goals[1]!.tick - GOAL_REPLAY_BEFORE_TICKS)
    press('left')
    press('left')
    expect(viewer.tick).toBeLessThanOrEqual(first + 1)
    // The score it shows is the score at that moment.
    expect(frames.at(-1)!.state.events.filter((event) => event.type === 'goal')).toHaveLength(0)
  })

  it('goes back on Esc, once', () => {
    const { press, backs } = setup()
    press('back')
    press('back')
    expect(backs()).toBe(1)
  })

  it('stops on the last tick, at full time', () => {
    const { viewer, frame, press } = setup()
    press('up')
    press('up')
    for (let tick = 0; tick < played.state.tick; tick += 1000) frame(250)
    frame(50)
    expect(viewer.tick).toBe(played.state.tick)
  })
})

describe('nextGoalStart and lastGoalStart', () => {
  it('find the goals’ run-ups after and before a tick', () => {
    const starts = goals.map((goal) => goal.tick - GOAL_REPLAY_BEFORE_TICKS)
    expect(nextGoalStart(goals, 0)).toBe(starts[0])
    expect(nextGoalStart(goals, starts[0]!)).toBe(starts[1])
    expect(nextGoalStart(goals, played.state.tick)).toBeNull()
    expect(lastGoalStart(goals, starts[1]! + 30)).toBe(starts[0])
    expect(lastGoalStart(goals, starts[0]! + 30)).toBe(0)
  })
})
