/**
 * The pitch, in metres (P9). The origin is the centre spot; x runs across the pitch and y
 * along it. Home defends the goal at y = −52.5 in the first half.
 */
export const PITCH_LENGTH_M = 105
export const PITCH_WIDTH_M = 68
export const PITCH_HALF_LENGTH_M = PITCH_LENGTH_M / 2
export const PITCH_HALF_WIDTH_M = PITCH_WIDTH_M / 2
/** How far past the lines a player may run (a throw-in, a run around the goal). */
export const PLAYABLE_MARGIN_M = 3

/** The goal, in metres (Laws of the Game): posts 7.32 m apart, the bar 2.44 m up. */
export const GOAL_HALF_WIDTH_M = 3.66
export const GOAL_HEIGHT_M = 2.44
/** How deep the net runs behind the goal line. */
export const GOAL_DEPTH_M = 2
/** How far the goal-area line sits from the goal line. */
export const GOAL_AREA_DEPTH_M = 5.5
/** The centre circle, the penalty arc and how far opponents stand at a restart (9.15 m). */
export const CENTRE_CIRCLE_RADIUS_M = 9.15
export const PENALTY_AREA_DEPTH_M = 16.5
/** Half the penalty area's width: 16.5 m each side of the posts. */
export const PENALTY_AREA_HALF_WIDTH_M = GOAL_HALF_WIDTH_M + 16.5
export const PENALTY_SPOT_M = 11

/**
 * Whether (x, y) is inside the penalty area at `end` (−1 or 1, the goal at y = end × 52.5),
 * lines included.
 *
 * @example inPenaltyArea(0, 45, 1) // true: 7.5 m out in front of the +y goal
 */
export function inPenaltyArea(x: number, y: number, end: number): boolean {
  return (
    Math.abs(x) <= PENALTY_AREA_HALF_WIDTH_M &&
    end * y >= PITCH_HALF_LENGTH_M - PENALTY_AREA_DEPTH_M &&
    end * y <= PITCH_HALF_LENGTH_M
  )
}
