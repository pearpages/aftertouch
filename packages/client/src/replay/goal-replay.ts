import { TICKS_PER_SECOND, type MatchState } from '@aftertouch/engine'
import type { AudioOut, MenuKey } from '../ports.ts'
import { createPlayback, type Playback } from './playback.ts'
import type { Recording } from './recording.ts'

/**
 * The replay after each goal (#30), TV style: once the scorers have celebrated a moment, the
 * match stands still and the last seconds before the goal play again, with their sound, until
 * the ball is in the net; then the match goes on to its kickoff. Space, Enter or Esc skips it.
 */
export interface GoalReplay {
  /** The replay on screen, or null while the match plays. */
  readonly showing: Playback | null
  /** After each tick of the match: notices a goal, and starts its replay when it is due. */
  afterTick(match: Readonly<MatchState>): void
  /**
   * On each frame while `showing`: steps the replay by wall time and returns how far between
   * two ticks the screen is; the last frame, or `skip`, ends it (`showing` is null after).
   */
  frame(elapsedMs: number, skip: boolean): number
}

/**
 * Whether this frame's keys skip a goal's replay: Space or Esc pressed (the loop reads them as
 * presses of pause and quit), or Enter or Esc among the menu keys.
 */
export const skipsGoalReplay = (
  pausePressed: boolean,
  quitPressed: boolean,
  menuKeys: readonly MenuKey[],
): boolean =>
  pausePressed || quitPressed || menuKeys.some((key) => key === 'choose' || key === 'back')

/** How long after the goal the replay starts: the scorers celebrate first (the ball is dead 1.5 s). */
export const GOAL_REPLAY_DELAY_TICKS = TICKS_PER_SECOND
/** How much play before the goal the replay shows. */
export const GOAL_REPLAY_BEFORE_TICKS = 5 * TICKS_PER_SECOND
/** How long it runs on after the goal: the ball in the net. */
export const GOAL_REPLAY_AFTER_TICKS = TICKS_PER_SECOND

/**
 * Goal replays for the match `recording` records, with their sound into `audio`.
 *
 * @example
 * const replays = goalReplays(recorder.recording, audio, { crowd: true })
 * step(state, commands); replays.afterTick(state)
 * if (replays.showing) draw(replays.showing, replays.frame(elapsedMs, skipPressed))
 */
export function goalReplays(
  recording: Recording,
  audio: AudioOut,
  options: { crowd: boolean },
): GoalReplay {
  let eventsSeen = recording.events.length
  /** The goal waiting for its replay: the ticks it starts at and ends at. */
  let pending: { goalTick: number; fromTick: number } | null = null
  let showing: Playback | null = null
  let untilTick = 0
  return {
    get showing() {
      return showing
    },
    afterTick(match) {
      for (; eventsSeen < match.events.length; eventsSeen++) {
        const event = match.events[eventsSeen]!
        if (event.type !== 'goal') continue
        // From the start of the half at the earliest: never across half-time and its change of ends.
        const halfStart = match.tick - match.clock.halfTick
        pending = {
          goalTick: event.tick,
          fromTick: Math.max(halfStart, event.tick - GOAL_REPLAY_BEFORE_TICKS),
        }
      }
      if (pending === null || match.tick < pending.goalTick + GOAL_REPLAY_DELAY_TICKS) return
      // A whistle for half or full time came first: its screen takes over, so no replay.
      if (match.clock.phase === 'play') {
        showing = createPlayback(recording, audio, options)
        showing.seek(pending.fromTick)
        untilTick = pending.goalTick + GOAL_REPLAY_AFTER_TICKS
      }
      pending = null
    },
    frame(elapsedMs, skip) {
      if (showing === null) return 0
      const alpha = showing.advance(elapsedMs, 1, untilTick)
      if (skip || showing.replayer.state.tick >= untilTick) showing = null
      return alpha
    },
  }
}
