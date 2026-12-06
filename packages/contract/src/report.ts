/**
 * The match report: what Aftertouch gives back to Futbol Manager after one match.
 * docs/match-contract.md is the spec. The engine builds it; nothing validates it.
 */
import type { CONTRACT_VERSION, Formation, PlayerId, Side } from './sheet.ts'

/** When something happened, in match minutes: 45+2 is `{ minute: 45, stoppage: 2 }`. */
export interface MatchMinute {
  readonly minute: number
  /** Minutes into stoppage time; 0 outside it. */
  readonly stoppage: number
}

interface EventBase {
  readonly at: MatchMinute
  /** The side the event belongs to: the scoring side for a goal, own goals included. */
  readonly side: Side
}

export type MatchEvent =
  | (EventBase & {
      readonly type: 'goal'
      readonly scorer: PlayerId
      readonly assist: PlayerId | null
      readonly ownGoal: boolean
      readonly penalty: boolean
    })
  | (EventBase & { readonly type: 'yellowCard'; readonly player: PlayerId })
  | (EventBase & {
      readonly type: 'redCard'
      readonly player: PlayerId
      readonly secondYellow: boolean
    })
  | (EventBase & { readonly type: 'injury'; readonly player: PlayerId })
  | (EventBase & { readonly type: 'substitution'; readonly off: PlayerId; readonly on: PlayerId })
  | (EventBase & {
      readonly type: 'tacticChange'
      readonly formation: Formation
      readonly tactic: number
    })

export interface Score {
  readonly home: number
  readonly away: number
}

export interface SideStats {
  readonly shots: number
  readonly shotsOnTarget: number
  /** Percent of the match, 0–100; the two sides add up to 100. */
  readonly possession: number
  readonly corners: number
  readonly fouls: number
}

export interface MatchReport {
  readonly version: typeof CONTRACT_VERSION
  readonly score: Score
  /** The shoot-out score when a match that needed a winner was drawn; otherwise null. */
  readonly shootout: Score | null
  /** In the order they happened. */
  readonly events: readonly MatchEvent[]
  /** Match minutes each player was on the pitch; players who never came on are absent. */
  readonly minutesPlayed: Readonly<Record<PlayerId, number>>
  readonly stats: { readonly home: SideStats; readonly away: SideStats }
  /** True when the match was simulated rather than played. */
  readonly simulated: boolean
}
