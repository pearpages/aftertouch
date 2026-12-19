import type { Formation, MatchMinute, PlayerId, Side } from '@aftertouch/contract'
import type { MatchState } from './state.ts'

/** Every event has the tick and the match minute it happened at. */
interface At {
  readonly tick: number
  readonly at: MatchMinute
}

/**
 * What happened in a match, in the order it happened: the source of truth for the report, the
 * sound and the score on screen. More kinds come with the referee's laws.
 */
export type EngineEvent =
  | (At & {
      readonly type: 'goal'
      /** The side the goal counts for, own goals included. */
      readonly side: Side
      /** The slot of the last player to touch the ball, or `NO_PLAYER` if nobody had. */
      readonly scorer: number
      readonly ownGoal: boolean
      /** Straight from a penalty kick. */
      readonly penalty: boolean
    })
  | (At & {
      readonly type: 'shot'
      readonly side: Side
      readonly player: number
      /** Heading between the posts when kicked. */
      readonly onTarget: boolean
    })
  | (At & {
      readonly type: 'tackle'
      readonly player: number
      /** Took the ball cleanly; otherwise it is also a `foul`. */
      readonly won: boolean
    })
  | (At & {
      readonly type: 'foul'
      /** The side that fouled. */
      readonly side: Side
      readonly by: number
      readonly on: number
    })
  | (At & { readonly type: 'yellowCard'; readonly side: Side; readonly player: number })
  | (At & {
      readonly type: 'redCard'
      readonly side: Side
      readonly player: number
      readonly secondYellow: boolean
    })
  | (At & {
      readonly type: 'penalty'
      /** The side that takes it. */
      readonly side: Side
    })
  | (At & {
      readonly type: 'corner'
      /** The side that takes it. */
      readonly side: Side
    })
  | (At & {
      readonly type: 'stoppageTime'
      /** Minutes added at the end of regular time, +1 to +5, as the fourth official shows them. */
      readonly minutes: number
    })
  | (At & {
      /** A side changed its formation or tactic slider in play (ADR-0021). */
      readonly type: 'tacticChange'
      readonly side: Side
      readonly formation: Formation
      readonly tactic: number
    })
  | (At & {
      /** A bench player came on in a slot (#168): the slot's player before and after. */
      readonly type: 'substitution'
      readonly side: Side
      readonly slot: number
      readonly off: PlayerId
      readonly on: PlayerId
    })
  | (At & { readonly type: 'halfTime' })
  | (At & { readonly type: 'fullTime' })

/**
 * Appends an event to the match's log. The one allocation `step` allows, since events are
 * rare: a few dozen in a match (P11, ADR-0013).
 */
export function emit(state: MatchState, event: EngineEvent): void {
  state.events.push(event)
}
