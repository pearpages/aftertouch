import type { MatchMinute } from '@aftertouch/contract'
import type { MatchState } from './state.ts'

/** A half is 45 match minutes, whatever its real length (ADR-0006). */
export const MATCH_MINUTES_PER_HALF = 45

/** The match clock: which half, how far into it, and whether the ball can be played. */
export interface Clock {
  half: 1 | 2
  /** Ticks played in this half, stoppage time included; the half-time break does not count. */
  halfTick: number
  /** Ticks in a half's regular time: the sheet's real minutes × 3,600. */
  readonly halfTicks: number
  /** `play`; `halfTime` during the break; `fullTime` once the match is over. */
  phase: 'play' | 'halfTime' | 'fullTime'
  /** Stoppage minutes announced at the end of regular time; 0 before. */
  stoppageMinutes: number
  /** Match seconds this half's stoppages added: goals, fouls, cards, penalties. */
  stoppageSeconds: number
  /** Ticks this half's restarts waited beyond `LONG_WAIT_TICKS`, which also add stoppage. */
  longWaitTicks: number
  /** How many of the event log's events the clock has already counted. */
  eventsCounted: number
  /** Stopped in a drill: no time passes, so no half ever ends; false in a match. */
  stopped: boolean
}

/** Ticks per match minute: 160, 240 or 320 for halves of 2, 3 or 4 real minutes. */
export const ticksPerMatchMinute = (clock: Clock): number =>
  clock.halfTicks / MATCH_MINUTES_PER_HALF

/**
 * The match minute, as TV shows it: the first minute is 1', and 45+2 is two minutes into
 * stoppage. At a whistle it is the last minute of the half, 45' or 45+3.
 *
 * @example matchMinute(state) // { minute: 23, stoppage: 0 }
 */
export function matchMinute(state: MatchState): MatchMinute {
  const clock = state.clock
  const perMinute = ticksPerMatchMinute(clock)
  const base = (clock.half - 1) * MATCH_MINUTES_PER_HALF
  if (clock.halfTick < clock.halfTicks) {
    return { minute: base + Math.floor(clock.halfTick / perMinute) + 1, stoppage: 0 }
  }
  const into = Math.floor((clock.halfTick - clock.halfTicks) / perMinute) + 1
  return {
    minute: base + MATCH_MINUTES_PER_HALF,
    stoppage: Math.min(clock.stoppageMinutes, into),
  }
}
