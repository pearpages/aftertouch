/** The match clock's constants (ADR-0006). */

/** Ticks of the half-time break before the second-half kickoff (2 s). */
export const HALF_TIME_TICKS = 120
/** Stoppage time is shown as +1 to +5, like on TV. */
export const MAX_STOPPAGE_MINUTES = 5

/**
 * Match seconds each stoppage adds, the way a referee reckons it (#18). Stoppage time is in
 * match minutes, so it keeps the same proportion whatever the halves' real length. A foul that
 * gives a card or a penalty adds its own row and the foul's. Substitutions (#22) and injuries
 * (#33) add a row when they come.
 */
export const STOPPAGE_SECONDS = {
  goal: 45,
  foul: 15,
  yellowCard: 30,
  redCard: 30,
  penalty: 30,
} as const

/** A restart whose taker waits longer than this (3 s) adds the extra wait to stoppage time. */
export const LONG_WAIT_TICKS = 180
