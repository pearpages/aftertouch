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
/** A chaser runs at where the ball will be this many ticks ahead. */
export const CHASE_LOOKAHEAD_TICKS = 10
/**
 * Attacking, the block carries its shape up with the ball and pushes this far beyond it, so the
 * forward line is level with the ball and the midfield some 12 m behind (#77). Defending, it
 * follows the ball with no push.
 */
export const ATTACK_PUSH_M = 8
/**
 * The tactic slider (ADR-0021), with t = (slider − 50) / 50 from −1 to +1: the block's line
 * moves up the pitch by this times t...
 */
export const TACTIC_LINE_M = 12
/** ...its push with the ball grows by this times t... */
export const TACTIC_PUSH_M = 4
/** ...and below 50 it narrows by this share times −t. */
export const TACTIC_NARROW = 0.15
/** From this slider a second player presses a rival carrier, from the next a third... */
export const PRESS_SECOND_FROM = 70
export const PRESS_THIRD_FROM = 90
/** ...in the rivals' half only, until this slider, from which they press anywhere. */
export const PRESS_ANYWHERE_FROM = 80
/**
 * Below 50, nobody presses a rival carrier further from our goal line than this: 25 m at
 * slider 0, and `PRESS_ZONE_M_PER_SLIDER` more per point of slider.
 */
export const PRESS_ZONE_M = 25
export const PRESS_ZONE_M_PER_SLIDER = 25 / 45
/** The block shifts toward the ball's side by this share of its x (#77). */
export const BLOCK_SIDEWAYS = 0.3
/** The block never holds a place nearer a touchline than this. */
export const BLOCK_FROM_TOUCHLINE_M = 2
/**
 * Holding their place, an outfield player never drops nearer their own goal line than this:
 * the goal-area line, well ahead of the keeper (#58). Only the chaser goes deeper.
 */
export const DEEPEST_FROM_GOAL_LINE_M = 5.5
/** The chaser sprints to a ball further than this (#56; 8 m since the bar is shorter, #132). */
export const SPRINT_FROM_M = 8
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
/**
 * They support only a carrier under pressure, a rival within 15 m of the ball; unpressed,
 * everyone holds the formation's shape (ADR-0021).
 */
export const SUPPORT_PRESSED_M = 15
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
