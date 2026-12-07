import type { Side } from '@aftertouch/contract'
import type { MatchState } from './state.ts'

/**
 * What happened in a match, in the order it happened: the source of truth for the report, the
 * sound and the score on screen. More kinds come with the referee and the clock.
 */
export type EngineEvent = {
  readonly type: 'goal'
  readonly tick: number
  /** The side the goal counts for, own goals included. */
  readonly side: Side
  /** The slot of the last player to touch the ball, or −1 if nobody had. */
  readonly scorer: number
  readonly ownGoal: boolean
}

/**
 * Appends an event to the match's log. The one allocation `step` allows, since events are
 * rare: a few dozen in a match (P11, ADR-0013).
 */
export function emit(state: MatchState, event: EngineEvent): void {
  state.events.push(event)
}
