import { step, type Command, type MatchState } from '@aftertouch/engine'
import { newBodies, rememberBodies, type Bodies } from '../loop/bodies.ts'
import { checkpointBefore, restore, type Recording } from './recording.ts'

/**
 * Plays a recording again on the real engine (#30): a second match, apart from the one being
 * played, that the renderer draws like any other. It only reads the recording.
 */
export interface Replayer {
  /** The match as it was at the replay's tick. A new object after each `seek`. */
  readonly state: MatchState
  /** Each body one tick earlier, for the renderer to interpolate. */
  readonly previous: Bodies
  /**
   * Goes to `tick`: from the latest checkpoint at or before it, re-running the ticks between
   * without drawing them. Earlier than the recording's start, it goes to the start; past its
   * end, to its end.
   */
  seek(tick: number): void
  /** One tick on, with the commands recorded for it; nothing at the recording's end. */
  step(): void
}

/**
 * A replayer at the start of `recording`, which must have played at least one tick.
 *
 * @example
 * const replayer = createReplayer(recorder.recording)
 * replayer.seek(goal.tick - 300)
 * replayer.step()
 * renderer.draw({ ...frame, state: replayer.state, previous: replayer.previous })
 */
export function createReplayer(recording: Recording): Replayer {
  const previous = newBodies()
  let state = restore(recording, recording.checkpoints[0]!)
  rememberBodies(state, previous)
  const stepOnce = () => step(state, recording.commands.get(state.tick) ?? NONE)
  return {
    get state() {
      return state
    },
    previous,
    seek(tick) {
      state = restore(recording, checkpointBefore(recording, tick))
      const to = Math.min(tick, recording.endTick)
      while (state.tick < to && state.clock.phase !== 'fullTime') stepOnce()
      rememberBodies(state, previous)
    },
    step() {
      rememberBodies(state, previous)
      if (state.tick < recording.endTick) stepOnce()
    },
  }
}

const NONE: readonly Command[] = []
