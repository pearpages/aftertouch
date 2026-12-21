import { hashState, type MatchState } from '@aftertouch/engine'
import { describe, expect, it } from 'vitest'
import { STEP_MS } from '../loop/fixed-step.ts'
import type { AudioOut, SoundCue } from '../ports.ts'
import {
  GOAL_REPLAY_AFTER_TICKS,
  GOAL_REPLAY_BEFORE_TICKS,
  GOAL_REPLAY_DELAY_TICKS,
  goalReplays,
  skipsGoalReplay,
  type GoalReplay,
} from './goal-replay.ts'
import { playRecorded } from './played-match.test-support.ts'

/** What one goal's replay showed. */
interface Shown {
  readonly goalTick: number
  /** The match's tick when the replay started. */
  readonly startedAt: number
  readonly firstTick: number
  readonly lastTick: number
  readonly frames: number
  /** The replay showed the goal: the log had it by its last frame. */
  readonly sawGoal: boolean
}

/** Plays the test match as the loop would: while a replay shows, the match stands still. */
function watch(options: { skipAfterFrames?: number } = {}) {
  const cues: SoundCue[] = []
  const audio: AudioOut = {
    play: (cue) => cues.push(cue),
    crowd: () => {},
    volume: () => {},
    dispose: () => {},
  }
  const shown: Shown[] = []
  let replays: GoalReplay | null = null
  let hashBefore = ''
  const played = playRecorded(undefined, (state: MatchState, recorder) => {
    replays ??= goalReplays(recorder.recording, audio, { crowd: true })
    replays.afterTick(state)
    const playback = replays.showing
    if (playback === null) return
    hashBefore = hashState(state)
    const goal = state.events.findLast((event) => event.type === 'goal')!
    const firstTick = playback.replayer.state.tick
    let frames = 0
    while (replays.showing !== null) {
      frames += 1
      replays.frame(STEP_MS, frames === options.skipAfterFrames)
    }
    const last = playback.replayer.state
    shown.push({
      goalTick: goal.tick,
      startedAt: state.tick,
      firstTick,
      lastTick: last.tick,
      frames,
      sawGoal: last.events.some((event) => event.type === 'goal' && event.tick === goal.tick),
    })
    expect(hashState(state)).toBe(hashBefore)
  })
  return { played, shown, cues }
}

describe('goalReplays', () => {
  const { played, shown, cues } = watch()
  const goals = played.state.events.filter((event) => event.type === 'goal')

  it('replays every goal of the match', () => {
    expect(goals.length).toBeGreaterThan(0)
    expect(shown.map((replay) => replay.goalTick)).toEqual(goals.map((goal) => goal.tick))
  })

  it('starts a moment after the goal, while the ball is dead', () => {
    for (const replay of shown)
      expect(replay.startedAt).toBe(replay.goalTick + GOAL_REPLAY_DELAY_TICKS)
  })

  it('shows the seconds before the goal until the ball is in the net', () => {
    for (const replay of shown) {
      expect(replay.firstTick).toBeLessThanOrEqual(replay.goalTick)
      expect(replay.firstTick).toBeGreaterThanOrEqual(replay.goalTick - GOAL_REPLAY_BEFORE_TICKS)
      expect(replay.lastTick).toBe(replay.goalTick + GOAL_REPLAY_AFTER_TICKS)
      expect(replay.sawGoal).toBe(true)
    }
  })

  it('plays the goal again with its sound', () => {
    // The test plays the match silent: every roar is a replay's.
    expect(cues.filter((cue) => cue === 'roar').length).toBe(goals.length)
  })

  it('leaves the match untouched: it ends as it would with no replays', () => {
    expect(hashState(played.state)).toBe(hashState(playRecorded().state))
  })

  it('ends at once when skipped', () => {
    const skipped = watch({ skipAfterFrames: 3 })
    expect(skipped.shown.length).toBe(shown.length)
    expect(skipped.shown.every((replay) => replay.frames === 3)).toBe(true)
  })
})

describe('skipsGoalReplay', () => {
  it('skips on Space, Esc or Enter, and on no other key', () => {
    expect(skipsGoalReplay(true, false, [])).toBe(true)
    expect(skipsGoalReplay(false, true, [])).toBe(true)
    expect(skipsGoalReplay(false, false, ['choose'])).toBe(true)
    expect(skipsGoalReplay(false, false, ['back'])).toBe(true)
    expect(skipsGoalReplay(false, false, ['up', 'left'])).toBe(false)
  })
})
