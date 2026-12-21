import { followTarget, newCamera } from '../camera/camera.ts'
import { stepsDue } from '../loop/fixed-step.ts'
import type { AudioOut, Camera } from '../ports.ts'
import { soundDirector, type SoundDirector } from '../sound/director.ts'
import type { Recording } from './recording.ts'
import { createReplayer, type Replayer } from './replayer.ts'

/**
 * A recording playing on screen (#30): the replayed match, a camera on its ball and its own
 * sound, stepped by wall time at a chosen speed. What a goal's replay and the replay viewer
 * share; neither touches the match being played.
 */
export interface Playback {
  /** The replayed match and its bodies one tick earlier, to draw. */
  readonly replayer: Replayer
  readonly camera: Camera
  /** Goes to `tick`, puts the camera on the ball, and starts the sound afresh there. */
  seek(tick: number): void
  /**
   * Steps the ticks `elapsedMs` of wall time owe at `speed` (0 stands still, 2 is twice as
   * fast), never past `untilTick` or full time, and sets the crowd's murmur. Returns how far
   * between two ticks the screen is, 0–1, for the renderer.
   */
  advance(elapsedMs: number, speed: number, untilTick?: number): number
}

/**
 * A playback of `recording`, at its start until a `seek`. Its sound goes to `audio`: with
 * `crowd: false` the stands are empty, as in the match.
 *
 * @example
 * const playback = createPlayback(recording, audio, { crowd: true })
 * playback.seek(goalTick - 300)
 * const alpha = playback.advance(16.7, 1)
 */
export function createPlayback(
  recording: Recording,
  audio: AudioOut,
  options: { crowd: boolean },
): Playback {
  const replayer = createReplayer(recording)
  const camera = newCamera(replayer.state.ball.x, replayer.state.ball.y)
  let sound: SoundDirector = soundDirector(replayer.state, audio, options)
  let carryMs = 0
  return {
    replayer,
    camera,
    seek(tick) {
      replayer.seek(tick)
      camera.x = replayer.state.ball.x
      camera.y = replayer.state.ball.y
      followTarget(camera, camera.x, camera.y)
      sound = soundDirector(replayer.state, audio, options)
      carryMs = 0
    },
    advance(elapsedMs, speed, untilTick = Infinity) {
      const due = stepsDue(carryMs, elapsedMs * speed)
      carryMs = due.carryMs
      let alpha = due.alpha
      for (let count = 0; count < due.steps; count++) {
        const state = replayer.state
        const end = Math.min(untilTick, recording.endTick)
        if (state.tick >= end || state.clock.phase === 'fullTime') {
          carryMs = 0
          alpha = 1
          break
        }
        replayer.step()
        sound.afterTick(replayer.state)
        followTarget(camera, replayer.state.ball.x, replayer.state.ball.y)
      }
      sound.frame(replayer.state, speed === 0)
      return alpha
    },
  }
}
