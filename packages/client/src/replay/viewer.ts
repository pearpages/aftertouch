import type { EngineEvent } from '@aftertouch/engine'
import {
  SILENT,
  type AudioOut,
  type InputSource,
  type Renderer,
  type SoundSettings,
  type WallClock,
} from '../ports.ts'
import { DEFAULT_SOUND, gainOf } from '../sound/settings.ts'
import { GOAL_REPLAY_BEFORE_TICKS } from './goal-replay.ts'
import { createPlayback } from './playback.ts'
import type { Recording } from './recording.ts'

/** The replay viewer (#30): a whole recorded match to watch again. */
export interface ReplayViewer {
  /** The tick on screen. */
  readonly tick: number
  /** How fast it plays: 1, 2 or 4; 0 while it stands still. */
  readonly speed: number
  start(): void
  stop(): void
}

/** The speeds Up and Down go through. */
export const REPLAY_SPEEDS: readonly number[] = [1, 2, 4]

/**
 * Plays `recording` again from its start, drawn like the match was, with its sound: Space or
 * Enter stands it still and plays on; Up and Down go through the speeds (1, 2 and 4 times);
 * Right goes to the next goal and Left back to the last one, a few seconds before each; Esc
 * calls `onBack`. It stops on the last tick. Useful to see a bug again: the tick shows.
 *
 * @example
 * const viewer = createReplayViewer(match.loop.recording, { clock, input, renderer }, {
 *   onBack: () => showReport(),
 * })
 * viewer.start()
 */
export function createReplayViewer(
  recording: Recording,
  deps: { clock: WallClock; input: InputSource; renderer: Renderer; audio?: AudioOut },
  options: { onBack?: () => void; sound?: SoundSettings } = {},
): ReplayViewer {
  const audio = deps.audio ?? SILENT
  audio.volume(gainOf(options.sound ?? DEFAULT_SOUND))
  const playback = createPlayback(recording, audio, { crowd: true })
  const goals = recording.events.filter((event) => event.type === 'goal')
  let speedIndex = 0
  let still = false
  let pauseHeld = false
  let backCalled = false
  let lastMs = 0
  let cancel: (() => void) | null = null

  const speed = () => (still ? 0 : REPLAY_SPEEDS[speedIndex]!)

  const frame = (nowMs: number) => {
    const held = deps.input.read()
    if (held.pause && !pauseHeld) still = !still
    pauseHeld = held.pause
    for (const key of held.menuKeys) {
      if (key === 'choose') still = !still
      else if (key === 'up') speedIndex = Math.min(REPLAY_SPEEDS.length - 1, speedIndex + 1)
      else if (key === 'down') speedIndex = Math.max(0, speedIndex - 1)
      else if (key === 'right') seekGoal(nextGoalStart(goals, playback.replayer.state.tick))
      else if (key === 'left') seekGoal(lastGoalStart(goals, playback.replayer.state.tick))
      else if (key === 'back' && !backCalled) {
        backCalled = true
        options.onBack?.()
      }
    }
    const alpha = playback.advance(nowMs - lastMs, speed())
    lastMs = nowMs
    const state = playback.replayer.state
    deps.renderer.draw({
      state,
      previous: playback.replayer.previous,
      alpha,
      camera: playback.camera,
      controlled: state.control.player,
      sheet: recording.sheet,
      paused: false,
      lineups: false,
      canQuit: false,
      canSub: false,
      subs: null,
      charge: null,
      toss: null,
      sound: null,
      replay: { speed: speed(), viewer: true },
    })
  }

  const seekGoal = (tick: number | null) => {
    if (tick !== null) playback.seek(tick)
  }

  return {
    get tick() {
      return playback.replayer.state.tick
    },
    get speed() {
      return speed()
    },
    start() {
      if (cancel !== null) return
      lastMs = deps.clock.now()
      cancel = deps.clock.onFrame(frame)
    },
    stop() {
      cancel?.()
      cancel = null
      audio.crowd(0)
    },
  }
}

/**
 * Where Right goes: a few seconds before the first goal whose run-up starts after `tick`, or
 * null with none left.
 *
 * @example nextGoalStart(goals, 0) // the first goal's tick − 300
 */
export function nextGoalStart(goals: readonly EngineEvent[], tick: number): number | null {
  for (const goal of goals) {
    const start = goalStart(goal)
    if (start > tick) return start
  }
  return null
}

/**
 * Where Left goes: the run-up of the last goal that starts more than a second before `tick`,
 * so a second press goes one goal further back; the start of the match with none.
 */
export function lastGoalStart(goals: readonly EngineEvent[], tick: number): number {
  for (let index = goals.length - 1; index >= 0; index--) {
    const start = goalStart(goals[index]!)
    if (start < tick - BACK_AGAIN_TICKS) return start
  }
  return 0
}

/** Within this long of a goal's run-up, Left goes to the goal before it. */
const BACK_AGAIN_TICKS = 60

const goalStart = (goal: EngineEvent): number => Math.max(0, goal.tick - GOAL_REPLAY_BEFORE_TICKS)
