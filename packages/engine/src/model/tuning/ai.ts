import type { RestartKind } from '../state.ts'

/** How the AI and player switching behave: first guesses, tuned by playing (#5). */

/** The AI runs in 32 directions (every 11.25°), so a small drift sends no new command. */
export const AI_DIRECTION_STEP = 32
/** A player with the ball shoots from within this distance of the goal line. */
export const SHOOTING_RANGE_M = 25
export const SHOT_POWER = 0.75
/** A keeper with the ball passes to a team-mate at least this far away (#59)... */
export const KEEPER_PASS_FROM_M = 8
/** ...and no further than this. */
export const KEEPER_PASS_UP_TO_M = 45
/** A keeper who caught the ball holds it this long before playing it out (#45). */
export const KEEPER_HOLD_TICKS = 60
/** ...who has no opponent within this distance. */
export const FREE_OF_M = 8
/** With nobody free, a keeper with the ball clears it long. */
export const CLEARANCE_POWER = 0.9
/** The ball is at a player's feet within this distance, low enough to kick. */
export const AT_FEET_M = 0.9
/** A chaser runs at where the ball will be this many ticks ahead. */
export const CHASE_LOOKAHEAD_TICKS = 10
/**
 * Attacking, the block carries its shape up with the ball and pushes this far beyond it, so the
 * forward line is level with the ball and the midfield some 12 m behind (#77). Defending, it
 * follows the ball with no push.
 */
export const ATTACK_PUSH_M = 8
/** The block shifts toward the ball's side by this share of its x (#77). */
export const BLOCK_SIDEWAYS = 0.3
/** The block never holds a place nearer a touchline than this. */
export const BLOCK_FROM_TOUCHLINE_M = 2
/**
 * Holding their place, an outfield player never drops nearer their own goal line than this:
 * the goal-area line, well ahead of the keeper (#58). Only the chaser goes deeper.
 */
export const DEEPEST_FROM_GOAL_LINE_M = 5.5
/** The chaser sprints to a ball further than this (#56). */
export const SPRINT_FROM_M = 5
/**
 * Off the ball, a player of the side with it looks for a passing angle (#104): besides their
 * place in the block, they weigh 8 spots this far around it...
 */
export const LANE_STEP_M = 4
/** ...and take the first whose lane from the ball has no opponent within this distance. */
export const LANE_CLEAR_M = 3
/**
 * The two off-ball team-mates nearest the ball are its support (#107): instead of a spot around
 * their place, they take the nearest to them of 16 spots this near and this far from the ball,
 * 8 ways, whose lane is clear, so the carrier keeps a pass, and the passer of a one-two a
 * return. They lose the block's shape only while they support.
 */
export const SUPPORT_NEAR_M = 8
export const SUPPORT_FAR_M = 14
/** A support spot this near another team-mate is left to them. */
export const SUPPORT_APART_M = 5
/** They choose again this often (0.25 s), each slot on its own tick. */
export const LANE_EVERY_TICKS = 15
/** A player within this distance of their spot in the block stands still. */
export const IN_POSITION_M = 1.5
/** The keeper stands this far off the goal line, and follows the ball across by this share. */
export const KEEPER_OFF_LINE_M = 1
export const KEEPER_FOLLOW = 0.3
/** The keeper reads a shot coming at goal from within this distance, faster than this. */
export const KEEPER_READS_M = 25
export const KEEPER_READS_SPEED_M_PER_TICK = 8 / 60

/** Defending, auto-switching moves control only to a player this much nearer the rival with the ball, so it does not flicker. */
export const SWITCH_MARGIN_M = 1
/** A pass hands control to its receiver once the ball is this near them (#75). */
export const RECEIVE_WITHIN_M = 5
/** A switch goes round the outfield players within this distance of the ball, nearest first. */
export const SWITCH_AROUND_M = 25
/** After a switch, control stays with the chosen player this long before following the ball again. */
export const SWITCH_HOLD_TICKS = 60

/** The AI takes a restart after this pause (0.75 s), with this power, the way its taker faces. */
export const AI_RESTART_DELAY_TICKS = 45
export const AI_RESTART_POWER: Readonly<Record<RestartKind, number>> = {
  kickoff: 0,
  throwIn: 0.5,
  corner: 0.6,
  goalKick: 0.9,
  freeKick: 0.7,
  penalty: 0.8,
}
/** An AI penalty taker picks a side (seeded) a third of a second in, and aims this far inside the post. */
export const AI_PENALTY_AIM_TICKS = 20
export const AI_PENALTY_INSIDE_POST_M = 0.9

/** The chaser tackles an opponent with the ball when the ball is this near (a slide covers about 2 m). */
export const TACKLE_FROM_M = 2
/** …and the opponent has it: within this distance of the ball. */
export const CARRIER_WITHIN_M = 1.5
