/** How the referee restarts play (#15): pauses and spots. The laws themselves are in `systems/referee/laws.ts`. */

/** Ticks the ball rests in the net before the kickoff (1.5 s). */
export const AFTER_GOAL_TICKS = 90
/** Ticks before the ball is set down for a throw-in, corner or goal kick (0.5 s). */
export const AFTER_OUT_TICKS = 30
/** How far inside the touchline the ball is set down for a throw-in. */
export const THROW_IN_INSIDE_M = 0.3
/** How far inside both lines the ball is set down for a corner. */
export const CORNER_INSIDE_M = 0.5
/** A goal kick is taken from the goal-area line, this far across on the side the ball went out. */
export const GOAL_KICK_X_M = 5
/** Ticks before the ball is set down for a free kick (0.75 s). */
export const AFTER_FOUL_TICKS = 45
/** A free kick this near the goal it attacks is aimed at goal; further out, up the pitch. */
export const FREE_KICK_SHOOTS_WITHIN_M = 30
