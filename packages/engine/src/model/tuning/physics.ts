/**
 * The feel of the ball: every physics constant, with its unit (P9) and reason. Values are a
 * first guess, tuned by playing (#5). The ball's speeds are 1.5× the first ones (#101), with
 * the rolling brake 2.25×, so it goes as far, only faster.
 */
import { TICKS_PER_SECOND } from '../time.ts'

const perTick = (mps: number): number => mps / TICKS_PER_SECOND
const perTick2 = (mps2: number): number => mps2 / (TICKS_PER_SECOND * TICKS_PER_SECOND)

/** The ball's radius (a size 5 ball). */
export const BALL_RADIUS_M = 0.11
export const GRAVITY_M_PER_TICK2 = perTick2(9.81)
/**
 * A rolling ball loses this much speed every tick, steadily, until it stops dead: a 30 m/s ball
 * rolls about 30 m and stops after about 2 s (#81, #101).
 */
export const ROLLING_BRAKE_M_PER_TICK2 = perTick2(15)
/** Share of speed a ball in the air keeps each tick. */
export const AIR_KEEP = 0.998
/** Share of its falling speed a ball keeps when it bounces. */
export const BOUNCE_KEEP = 0.5
/** Below this falling speed the ball stops bouncing and rolls. */
export const BOUNCE_MIN_M_PER_TICK = perTick(1)
/** Share of speed kept when the ball hits a post or the bar. */
export const WOODWORK_KEEP = 0.6
/** Share of its speed along the net a ball keeps when it hits the net; the rest is absorbed. */
export const NET_KEEP = 0.1
/** The posts and the bar are 12 cm thick. */
export const WOODWORK_RADIUS_M = 0.06
/** Collisions are checked this many times a tick, so a 45 m/s shot cannot pass through a post. */
export const SUBSTEPS = 4

/** A player touches the ball within this distance of it, when it is no higher than the knee. */
export const TOUCH_REACH_M = 0.7
export const TOUCH_HEIGHT_M = 0.6
/** A player can kick the ball within this distance, when it is no higher than the waist. */
export const KICK_REACH_M = 1
export const KICK_HEIGHT_M = 1
/** Below this speed a player counts as standing, with the ball right at their feet. */
export const STANDING_M_PER_TICK = perTick(0.5)
/** How far ahead of a standing carrier the ball sits (#68). */
export const STAND_LEAD_M = 0.3
/** The most the ball moves toward the carrier's feet in a tick, on top of their run: it catches up on a turn in a few ticks instead of jumping. */
export const CONTROL_CATCH_M_PER_TICK = 0.2
/** A ball arriving faster than this (a shot) bounces off a player instead of being controlled; a pass's own team-mate controls it at any pace (#79). */
export const CONTROL_BELOW_M_PER_TICK = perTick(30)
/** A ball bouncing off a player keeps this share of its speed, coming back the way it came. */
export const BLOCK_KEEP = 0.4

/** Ball speed at power 0 (a pass) and power 1 (a full shot). */
export const KICK_SPEED_M_PER_TICK = { min: perTick(18), max: perTick(45) }
/** Upward speed at power 1; it grows with power squared, so a tap stays on the ground. */
export const KICK_LIFT_M_PER_TICK = perTick(7.5)
/** Ticks after a kick when no player can touch the ball, so it leaves the kicker's feet. */
export const KICK_CLEAR_TICKS = 10

/** Ticks after a kick when the held direction steers the ball (ADR-0012). */
export const AFTERTOUCH_TICKS = 20
/** Sideways acceleration from aftertouch held at 90° to the kick; it bends a faster ball as much (#101). */
export const AFTERTOUCH_CURL_M_PER_TICK2 = perTick2(9)
/** Upward acceleration from aftertouch held against the kick (downward when held with it). */
export const AFTERTOUCH_LIFT_M_PER_TICK2 = perTick2(8)

/** A kick toward goal from within this distance of the goal line can be a shot. */
export const SHOT_RANGE_M = 35
/** A shot's line may pass this far wide of a post and still count as a shot (off target). */
export const SHOT_WIDE_M = 6

/** A throw-in is held over the head, its hands this high, until it is thrown. */
export const THROW_HOLD_HEIGHT_M = 2.4
/**
 * A throw-in leaves the hands at 6 m/s (power 0) to 16 m/s (power 1), rising at 4 m/s: gravity
 * brings it down 1.2 s later, 7 to 19 m away.
 */
export const THROW_SPEED_M_PER_TICK = { min: perTick(6), max: perTick(16) }
export const THROW_LIFT_M_PER_TICK = perTick(4)

/** A slide tackle: the player shoots forward at 11 m/s (#132), slowing over 0.4 s, then is down 0.6 s. */
export const SLIDE_SPEED_M_PER_TICK = perTick(11)
export const SLIDE_TICKS = 24
export const SLIDE_DOWN_TICKS = 36
/** A player slower than this tackles standing: a short poke, for 0.15 s. */
export const STAND_TACKLE_BELOW_M_PER_TICK = perTick(2)
export const STAND_TACKLE_TICKS = 9
/**
 * A sprint runs this much over top speed (#56, #132): up to about 16.9 m/s, under the softest
 * pass's 18 m/s, so nobody outruns a pass.
 */
export const SPRINT_BOOST = 1.5
/** Energy back per tick when not sprinting: a full bar in 4 s on the move, 2 s standing (#132). */
export const ENERGY_REFILL_PER_TICK = { moving: 1 / 240, standing: 1 / 120 }
/** Once empty, a sprint starts again only from this much energy, so it does not flicker. */
export const SPRINT_RESUME_ENERGY = 0.2
/**
 * A steal's or a tackle's force (ADR-0020), 0–1, falls in a band: soft below this, then firm...
 */
export const FORCE_FIRM_FROM = 0.4
/** ...then full from this. */
export const FORCE_FULL_FROM = 0.8
/** A steal's chance is `stealChance` times this, by band: soft, firm, full. */
export const STEAL_FORCE_SHARE: readonly number[] = [0.4, 0.7, 1]
/** A full-force steal fouls the carrier on a roll in this top share. */
export const STEAL_FOUL_SHARE_FULL = 0.05
/** A tackle reaches this times the player's reach, by band. */
export const TACKLE_REACH_SHARE: readonly number[] = [0.8, 1, 1.25]
/** Added to the player's clean-tackle chance, by band (the sum kept within 0–1). */
export const TACKLE_CLEAN_SHIFT: readonly number[] = [0.1, 0, -0.25]
/** A tackle starts only with an opponent this near, a slide's length (#57); else nothing. */
export const TACKLE_OPPONENT_WITHIN_M = 4
/** A defender this near the opposing carrier locks on (#57)... */
export const LOCK_M = 1.5
/** ...and stays locked until this far. */
export const LOCK_BREAK_M = 2.5
/** A locked defender holding no direction shadows the carrier this far goal-side of them. */
export const LOCK_GOAL_SIDE_M = 0.8
/** How hard a locked defender closes on their shadow spot: this share of the gap per tick. */
export const LOCK_CLOSE_PER_TICK = 0.1
/** Ticks a failed steal waits before the next (0.5 s). */
export const STEAL_COOLDOWN_TICKS = 30
/**
 * Ticks a player who won the ball with a steal or a tackle is out of reach of steals and tackles
 * (0.5 s, ADR-0027): long enough that a foul by the player robbed can no longer land in the same
 * moment on screen as the win.
 */
export const WON_BALL_GRACE_TICKS = 30
/** A steal takes the ball this far beyond the stealer, away from the carrier... */
export const STEAL_TAKES_TO_M = 0.4
/** ...rolling on that way this fast. */
export const STEAL_KNOCK_M_PER_TICK = perTick(4.5)
/** A clean tackle knocks the ball on the way the tackler faces, at 9 m/s. */
export const TACKLE_KNOCK_M_PER_TICK = perTick(9)
/**
 * A foul is from behind when the tackler came from within 60° of straight behind the player
 * they fouled (the cosine of that angle, against the way that player faced).
 */
export const FROM_BEHIND_COS = 0.5

/**
 * A keeper's dive: sideways at 18 m/s, slowing over 0.5 s (about 5.2 m), then down 0.6 s; as
 * fast as the ball is (#101) and as far as the goal is wide (#109), so they still reach the
 * shots they did.
 */
export const DIVE_SPEED_M_PER_TICK = perTick(18)
export const DIVE_TICKS = 30
/** A keeper's hands reach a ball below this height, the goal's 1.5 times too (#109). */
export const DIVE_HEIGHT_M = 3
/** At a penalty, the keeper's guess as the kick is taken: their left, their right, or stay. */
export const DIVE_GUESS = { left: 0.4, right: 0.4 }
/** A parry (#45) sends the ball out to the side, away from goal, with this share of its speed. */
export const PARRY_KEEP = 0.5
/** A parried ball's direction: this share across the goal, the side the keeper went… */
export const PARRY_SIDE = 0.95
/** …and this share out, away from the goal line. */
export const PARRY_OUT = 0.3
/** A ball slower than this, in the hands of a keeper who did not dive for it, is always caught (#45). */
export const CATCH_BELOW_M_PER_TICK = perTick(22.5)
/** At this pace a keeper's catch chance is down to half, and stays there for harder shots. */
export const CATCH_HALF_AT_M_PER_TICK = perTick(45)
/** A keeper reads a ball coming at their goal faster than this, from a rival, as a shot (#45). */
export const SHOT_READ_M_PER_TICK = perTick(12)
/** …and only one headed no further than this outside a post. */
export const SHOT_READ_WIDE_M = 1
/** A keeper dives once the ball will reach them within a dive's length, and they could not take it standing. */
export const DIVE_WITHIN_TICKS = 30
/** A keeper holds the ball at most 6 s; then it is kicked long, at this power, up the pitch. */
export const HANDS_MAX_TICKS = 360
export const HANDS_RELEASE_POWER = 1

/**
 * A pass (#54) looks first for a team-mate within this angle of the passer's facing (22.5°):
 * the facing's own eighth of the turn, so a pass to the side goes to the side, not to a nearer
 * team-mate on the diagonal (#105)...
 */
export const PASS_AIM_ANGLE = 64
/** ...then within this angle (45°)... */
export const PASS_CONE_ANGLE = 128
/**
 * ...then within this one (90°): in front or level beside, never behind. With nobody there,
 * the pass goes into space the way the passer faces.
 */
export const PASS_SIDE_ANGLE = 256
/**
 * From this power up, half the pass bar (D held about 0.4 s, #100), a pass goes into space, not
 * to a team-mate (#70).
 */
export const PASS_INTO_SPACE_FROM = 0.5
/** How far a ball into space goes, from `PASS_INTO_SPACE_FROM` to full power. */
export const PASS_INTO_SPACE_M = { min: 10, max: 55 }
/** A pass into space to a spot up to this far off is exact (#100), as is one to a team-mate. */
export const PASS_SPACE_EXACT_UP_TO_M = 32.5
/**
 * How many pass errors a full-power ball into space can miss by (#100): the miss grows from 0
 * at `PASS_SPACE_EXACT_UP_TO_M` to this many at `PASS_INTO_SPACE_M.max`.
 */
export const PASS_SPACE_ERRORS_AT_FULL = 2
/** A pass to a team-mate further off than this is a lofted long ball (#69). */
export const PASS_LOFT_FROM_M = 25
/**
 * The lift of a lofted pass: a low, fast path, about 1 s before landing at the team-mate
 * (#79, #101), peaking near 1.3 m, over most players' reach for most of its flight.
 */
export const PASS_LOFT_LIFT_M_PER_TICK = perTick(5)
/** A ground pass reaches its team-mate, or its spot in space, still this fast (#79). */
export const PASS_ARRIVES_M_PER_TICK = perTick(27)
/** A ground pass never leaves slower than this, so the ball always outruns the players (#79). */
export const PASS_LEAVES_MIN_M_PER_TICK = perTick(33)
