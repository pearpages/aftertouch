import type { MatchSheet } from '@aftertouch/contract'
import type { Command, EngineEvent, MatchState } from '@aftertouch/engine'

/**
 * A match as it was played, to play again (#30): the sheet, every command sent, by tick, and
 * copies of the state on the way, so a replay starts near any tick without re-running the
 * whole match. The engine is deterministic (P2), so the same commands from a copy give the
 * same match, bit for bit.
 */
export interface Recording {
  readonly sheet: MatchSheet
  /** The commands sent with each tick, for the ticks that had any. */
  readonly commands: ReadonlyMap<number, readonly Command[]>
  /**
   * Copies of the state, oldest first, the first one before the first tick; see `Checkpoint`.
   * Empty until a tick has been played.
   */
  readonly checkpoints: readonly Checkpoint[]
  /**
   * The match's event log so far. The engine only ever appends to it, so a checkpoint's log
   * is its first `eventCount` events.
   */
  readonly events: readonly EngineEvent[]
  /** The tick after the last one recorded: where the match was when it was last stepped. */
  readonly endTick: number
}

/**
 * The state before the tick `state.tick` stepped, copied with an empty event log (the log
 * grows all match, so copying it each time would cost more and more); `eventCount` says how
 * much of the recording's log it had.
 */
export interface Checkpoint {
  readonly state: MatchState
  readonly eventCount: number
}

/** Records a match as the loop plays it. */
export interface Recorder {
  readonly recording: Recording
  /**
   * Called just before each `step(state, commands)`, with the same arguments: keeps the
   * commands and, on the first tick and every `everyTicks` after, a checkpoint. The first is
   * taken here, not when the recorder is made, so a state set up after that (a test, a host)
   * is the one recorded.
   */
  beforeStep(state: Readonly<MatchState>, commands: readonly Command[]): void
}

/**
 * How often a checkpoint is taken: every 20 s of play. A copy is about 27 KB, so a 90-minute
 * match keeps about 7 MB; and a replay that starts between two re-runs at most 20 s, a few
 * milliseconds of engine time.
 */
export const CHECKPOINT_TICKS = 1200

/**
 * A recorder for a match about to be played from `state` (a kickoff, or a drill set up mid
 * play).
 *
 * @example
 * const recorder = createRecorder(sheet, state)
 * recorder.beforeStep(state, commands)
 * step(state, commands)
 */
export function createRecorder(
  sheet: MatchSheet,
  state: Readonly<MatchState>,
  everyTicks = CHECKPOINT_TICKS,
): Recorder {
  const commands = new Map<number, readonly Command[]>()
  const checkpoints: Checkpoint[] = []
  let endTick = state.tick
  const recording: Recording = {
    sheet,
    commands,
    checkpoints,
    events: state.events,
    get endTick() {
      return endTick
    },
  }
  return {
    recording,
    beforeStep(now, sent) {
      endTick = now.tick + 1
      const last = checkpoints.at(-1)
      if (last === undefined || now.tick - last.state.tick >= everyTicks)
        checkpoints.push(checkpointOf(now))
      if (sent.length > 0) commands.set(now.tick, sent)
    },
  }
}

/**
 * A fresh state at `checkpoint`, ready to step on, with its event log rebuilt from the
 * recording's: the recording is left untouched, so it can be restored again.
 */
export function restore(recording: Recording, checkpoint: Checkpoint): MatchState {
  const state = structuredClone(checkpoint.state)
  state.events = recording.events.slice(0, checkpoint.eventCount)
  return state
}

/** The latest checkpoint at or before `tick` (the first one if `tick` is earlier still). */
export function checkpointBefore(recording: Recording, tick: number): Checkpoint {
  const { checkpoints } = recording
  for (let index = checkpoints.length - 1; index > 0; index--) {
    if (checkpoints[index]!.state.tick <= tick) return checkpoints[index]!
  }
  return checkpoints[0]!
}

const checkpointOf = (state: Readonly<MatchState>): Checkpoint => ({
  state: structuredClone({ ...state, events: [] }),
  eventCount: state.events.length,
})
