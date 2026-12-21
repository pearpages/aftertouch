import type { MatchSheet } from '@aftertouch/contract'
import type { Frame, ReplayMark, SoundSettings } from '../ports.ts'
import type { Playback } from './playback.ts'

/**
 * The frame that draws `playback` (#30): its match, bodies and camera, marked as a replay, with
 * no menu, charge or toss over it, and the volume meter while `sound` is shown.
 *
 * @example renderer.draw(replayFrame(playback, alpha, sheet, { speed: 1, viewer: false }, null))
 */
export function replayFrame(
  playback: Playback,
  alpha: number,
  sheet: MatchSheet,
  mark: ReplayMark,
  sound: SoundSettings | null,
): Frame {
  const state = playback.replayer.state
  return {
    state,
    previous: playback.replayer.previous,
    alpha,
    camera: playback.camera,
    controlled: state.control.player,
    sheet,
    paused: false,
    lineups: false,
    canQuit: false,
    canSub: false,
    subs: null,
    charge: null,
    toss: null,
    sound,
    replay: mark,
  }
}
