import { ANGLES, angleOf, cosOf, sinOf, toAngle, type BinaryAngle } from '../../math/angle.ts'
import { matchMinute } from '../../model/clock.ts'
import { defendedEnd } from '../../model/ends.ts'
import { emit } from '../../model/events.ts'
import { holdThrowIn, throwInHeld } from '../../model/restart.ts'
import { nextFloat } from '../../math/rng.ts'
import {
  GOAL_DEPTH_M,
  GOAL_HALF_WIDTH_M,
  GOAL_HEIGHT_M,
  inPenaltyArea,
  PITCH_HALF_LENGTH_M,
} from '../../model/pitch.ts'
import { NO_PLAYER, type Ball, type MatchState, type PlayerBody } from '../../model/state.ts'
import {
  DIVE_GUESS,
  DIVE_SPEED_M_PER_TICK,
  DIVE_TICKS,
  AFTERTOUCH_CURL_M_PER_TICK2,
  AFTERTOUCH_LIFT_M_PER_TICK2,
  AFTERTOUCH_TICKS,
  AIR_KEEP,
  BALL_RADIUS_M,
  BLOCK_KEEP,
  CONTROL_BELOW_M_PER_TICK,
  CONTROL_CATCH_M_PER_TICK,
  BOUNCE_KEEP,
  BOUNCE_MIN_M_PER_TICK,
  GRAVITY_M_PER_TICK2,
  KICK_CLEAR_TICKS,
  KICK_HEIGHT_M,
  KICK_LIFT_M_PER_TICK,
  KICK_REACH_M,
  KICK_SPEED_M_PER_TICK,
  THROW_LIFT_M_PER_TICK,
  THROW_SPEED_M_PER_TICK,
  NET_KEEP,
  PASS_AIM_ANGLE,
  PASS_CONE_ANGLE,
  PASS_SIDE_ANGLE,
  PASS_LOFT_FROM_M,
  PASS_LOFT_LIFT_M_PER_TICK,
  PASS_INTO_SPACE_FROM,
  PASS_INTO_SPACE_M,
  PASS_SPACE_ERRORS_AT_FULL,
  PASS_SPACE_EXACT_UP_TO_M,
  PASS_ARRIVES_M_PER_TICK,
  PASS_LEAVES_MIN_M_PER_TICK,
  ROLLING_BRAKE_M_PER_TICK2,
  SHOT_RANGE_M,
  SHOT_WIDE_M,
  STANDING_M_PER_TICK,
  STAND_LEAD_M,
  SUBSTEPS,
  TOUCH_HEIGHT_M,
  TOUCH_REACH_M,
  WOODWORK_KEEP,
  WOODWORK_RADIUS_M,
  WON_BALL_GRACE_TICKS,
} from '../../model/tuning/physics.ts'
import type { AftertouchStrategy } from './aftertouch.ts'
import { keeperHands } from './keeper.ts'

/**
 * Moves the ball one tick: the kicks asked for this tick, aftertouch from `aftertouch`,
 * gravity, bounces and friction, the posts, the bar and the net, then close control by the
 * carrier, or a block (#68). A kick toward goal emits a `shot` event.
 * While the ball is dead, or the clock is stopped, it still moves (it settles in the net) but
 * nobody can play it; while a restart waits, only its taker can (a throw-in's ball waits in the
 * taker's hands over their head, then is thrown in an arc toward a team-mate, never steered). A penalty kick makes the keeper dive. A keeper's hands catch or
 * parry a rival's ball in their box (#45); a ball in the hands stays there, at their feet, until
 * they kick it or carry it out of the box. Allocates nothing but that rare event (P11).
 */
export function advanceBall(state: MatchState, aftertouch: AftertouchStrategy): void {
  const { ball } = state
  const live = state.restart.inTicks === 0 && state.clock.phase === 'play'
  if (live && ball.untouchableTicks === 0) kick(state)
  for (let i = 0; i < state.players.length; i++) {
    state.players[i]!.kickPower = -1
    state.players[i]!.kickIsPass = false
  }
  if (throwInHeld(state)) {
    holdThrowIn(state)
    return
  }
  if (ball.hands !== NO_PLAYER && hold(state)) return
  // A ball at a carrier's feet moves as they move this tick, not as they moved the last: a
  // turn right round at a sprint would otherwise carry it out of their reach (#132).
  const held = carrier(state)
  if (held !== NO_PLAYER && ball.z === 0) {
    ball.vx = state.players[held]!.vx
    ball.vy = state.players[held]!.vy
  }
  steer(state, aftertouch)
  fly(ball)
  let homeKeeper = NO_PLAYER
  let awayKeeper = NO_PLAYER
  for (let i = 0; i < state.players.length; i++) {
    if (state.players[i]!.position !== 'GK') continue
    if (state.players[i]!.side === 'home') homeKeeper = i
    else awayKeeper = i
  }
  for (let s = 0; s < SUBSTEPS; s++) {
    ball.x += ball.vx / SUBSTEPS
    ball.y += ball.vy / SUBSTEPS
    if (live && !state.restart.waiting) {
      if (homeKeeper !== NO_PLAYER) keeperHands(state, homeKeeper)
      if (awayKeeper !== NO_PLAYER) keeperHands(state, awayKeeper)
    }
    for (let end = -1; end <= 1; end += 2) {
      bounceOffPost(ball, -GOAL_HALF_WIDTH_M, end * PITCH_HALF_LENGTH_M)
      bounceOffPost(ball, GOAL_HALF_WIDTH_M, end * PITCH_HALF_LENGTH_M)
      bounceOffBar(ball, end * PITCH_HALF_LENGTH_M)
    }
    catchInNet(ball)
  }
  // Just after a pass only its team-mate may take it, so a short pass reaches them (#79).
  const touchable = ball.untouchableTicks === 0 || ball.passTo !== NO_PLAYER
  if (live && touchable && !state.restart.waiting) touch(state)
  if (ball.untouchableTicks > 0) ball.untouchableTicks -= 1
}

/** The first player in slot order who asked to kick and has the ball at their feet kicks it. */
function kick(state: MatchState): void {
  const { ball } = state
  const throwing = throwInHeld(state)
  if (ball.z > KICK_HEIGHT_M && !throwing) return
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.kickPower < 0) continue
    // A restart waiting for its taker: nobody else may play the ball.
    if (state.restart.waiting && i !== state.restart.taker) continue
    // A ball in a keeper's hands: only they may kick it (#45).
    if (ball.hands !== NO_PLAYER && i !== ball.hands) continue
    const dx = ball.x - p.x
    const dy = ball.y - p.y
    if (dx * dx + dy * dy > KICK_REACH_M * KICK_REACH_M) continue
    const power = p.kickPower
    ball.lastTouch = i
    ball.hands = NO_PLAYER
    ball.untouchableTicks = KICK_CLEAR_TICKS
    ball.carrier = NO_PLAYER
    ball.passTo = NO_PLAYER
    if (throwing) {
      throwIn(state, i, power)
      return
    }
    let angle = p.facing
    let passM = 0
    if (p.kickIsPass) {
      // A pass to the nearest team-mate in front or level (#69), or held past
      // PASS_INTO_SPACE_FROM into space (#70); with nobody in front or level, into space too.
      const mate = power < PASS_INTO_SPACE_FROM ? passTarget(state, i) : NO_PLAYER
      let aimX: number
      let aimY: number
      // How far past the exact range the spot is, 0 up to PASS_SPACE_EXACT_UP_TO_M and 1 at
      // the longest ball into space; 0 to a team-mate.
      let beyond = 0
      ball.passTo = mate
      ball.passIntoSpace = mate === NO_PLAYER
      if (mate !== NO_PLAYER) {
        aimX = state.players[mate]!.x
        aimY = state.players[mate]!.y
      } else {
        const into =
          (Math.max(power, PASS_INTO_SPACE_FROM) - PASS_INTO_SPACE_FROM) /
          (1 - PASS_INTO_SPACE_FROM)
        const spaceM =
          PASS_INTO_SPACE_M.min + (PASS_INTO_SPACE_M.max - PASS_INTO_SPACE_M.min) * into
        beyond =
          Math.max(0, spaceM - PASS_SPACE_EXACT_UP_TO_M) /
          (PASS_INTO_SPACE_M.max - PASS_SPACE_EXACT_UP_TO_M)
        aimX = ball.x + cosOf(p.facing) * spaceM
        aimY = ball.y + sinOf(p.facing) * spaceM
      }
      // To a team-mate, or into space up to PASS_SPACE_EXACT_UP_TO_M, it is exact; further, it
      // misses by more, up to PASS_SPACE_ERRORS_AT_FULL pass errors (`passing`) at the longest
      // (#100). Both rolls are made either way, so the PRNG moves on the same for every pass.
      const missM = nextFloat(state.rng) * p.params.passErrorM * PASS_SPACE_ERRORS_AT_FULL * beyond
      const missAngle = Math.floor(nextFloat(state.rng) * ANGLES)
      const dx = aimX + cosOf(missAngle) * missM - ball.x
      const dy = aimY + sinOf(missAngle) * missM - ball.y
      angle = angleOf(dx, dy)
      passM = Math.sqrt(dx * dx + dy * dy)
      // Into space, the team-mate who gets to the spot first runs onto it (#92).
      if (mate === NO_PLAYER) ball.passTo = runnerFor(state, i, ball.x + dx, ball.y + dy)
    }
    if (p.kickIsPass) pace(ball, angle, passM)
    else {
      const speed =
        KICK_SPEED_M_PER_TICK.min + (KICK_SPEED_M_PER_TICK.max - KICK_SPEED_M_PER_TICK.min) * power
      ball.vx = cosOf(angle) * speed
      ball.vy = sinOf(angle) * speed
      ball.vz = KICK_LIFT_M_PER_TICK * power * power
    }
    ball.aftertouch.by = i
    ball.aftertouch.angle = angle
    // A pass to a team-mate goes to their feet (#100): a direction still held does not bend it.
    ball.aftertouch.ticksLeft = p.kickIsPass && !ball.passIntoSpace ? 0 : AFTERTOUCH_TICKS
    if (!p.kickIsPass) judgeShot(state, i)
    if (state.restart.waiting && state.restart.kind === 'penalty') dive(state, p)
    return
  }
}

/**
 * A throw-in: by hand from over the head, toward the team-mate a pass would go to (else
 * where the taker faces), as far as `power` sends it, in a gravity arc; never steered. That
 * team-mate runs onto it.
 */
function throwIn(state: MatchState, taker: number, power: number): void {
  const { ball } = state
  const mate = passTarget(state, taker)
  const angle =
    mate === NO_PLAYER
      ? state.players[taker]!.facing
      : angleOf(state.players[mate]!.x - ball.x, state.players[mate]!.y - ball.y)
  const speed =
    THROW_SPEED_M_PER_TICK.min + (THROW_SPEED_M_PER_TICK.max - THROW_SPEED_M_PER_TICK.min) * power
  ball.vx = cosOf(angle) * speed
  ball.vy = sinOf(angle) * speed
  ball.vz = THROW_LIFT_M_PER_TICK
  ball.passTo = mate
  ball.passIntoSpace = true
  ball.aftertouch.ticksLeft = 0
}

/**
 * The runner of a pass into space (#92): the team-mate who reaches (x, y) first at top speed,
 * never the keeper; a drill's still player too, who runs onto it (#100); `NO_PLAYER` with nobody.
 */
function runnerFor(state: MatchState, passer: number, x: number, y: number): number {
  const p = state.players[passer]!
  let best = NO_PLAYER
  let bestTicks = Infinity
  for (let i = 0; i < state.players.length; i++) {
    const mate = state.players[i]!
    if (i === passer || mate.side !== p.side || mate.outOfPlay) continue
    if (mate.position === 'GK') continue
    const dx = x - mate.x
    const dy = y - mate.y
    const ticks = Math.sqrt(dx * dx + dy * dy) / mate.params.topSpeedMPerTick
    if (ticks < bestTicks) {
      best = i
      bestTicks = ticks
    }
  }
  return best
}

/**
 * Who a pass goes to (#69): the nearest team-mate within 22.5° of the passer's facing, its own
 * eighth of the turn (#105); else the nearest within 45°; else the nearest within 90°, level
 * beside them; never one behind: `NO_PLAYER` with nobody in front or level, and the pass goes into space.
 */
function passTarget(state: MatchState, passer: number): number {
  const p = state.players[passer]!
  let aimed = NO_PLAYER
  let aimedD2 = Infinity
  let inFront = NO_PLAYER
  let inFrontD2 = Infinity
  let level = NO_PLAYER
  let levelD2 = Infinity
  for (let i = 0; i < state.players.length; i++) {
    const mate = state.players[i]!
    if (i === passer || mate.side !== p.side || mate.outOfPlay) continue
    const dx = mate.x - p.x
    const dy = mate.y - p.y
    const d2 = dx * dx + dy * dy
    let off = toAngle(angleOf(dx, dy) - p.facing)
    if (off > 512) off = 1024 - off
    if (off <= PASS_AIM_ANGLE && d2 < aimedD2) {
      aimed = i
      aimedD2 = d2
    }
    if (off <= PASS_CONE_ANGLE && d2 < inFrontD2) {
      inFront = i
      inFrontD2 = d2
    }
    if (off <= PASS_SIDE_ANGLE && d2 < levelD2) {
      level = i
      levelD2 = d2
    }
  }
  return aimed !== NO_PLAYER ? aimed : inFront !== NO_PLAYER ? inFront : level
}

/**
 * How far a lofted pass carries per unit of speed. Gravity comes off before each move, so it
 * lands after 2 × lift / g − 1 ticks; the air keeps AIR_KEEP of its speed each tick, so it
 * carries speed × Σ k^n over them.
 */
const LOFT_CARRY = ((): number => {
  const flightTicks = Math.floor((2 * PASS_LOFT_LIFT_M_PER_TICK) / GRAVITY_M_PER_TICK2) - 1
  let carry = 0
  let keep = 1
  for (let t = 0; t < flightTicks; t++) {
    keep *= AIR_KEEP
    carry += keep
  }
  return carry
})()

/**
 * Gives a pass the pace to reach `distanceM`: along the ground, arriving at
 * `PASS_ARRIVES_M_PER_TICK` (never leaving slower than `PASS_LEAVES_MIN_M_PER_TICK`); lofted beyond `PASS_LOFT_FROM_M`, dropping there, low enough to take. A lofted ball too far for
 * the usual lift at the hardest kick flies higher, and longer, to carry it.
 */
function pace(ball: Ball, angle: BinaryAngle, distanceM: number): void {
  let speed: number
  if (distanceM > PASS_LOFT_FROM_M) {
    ball.vz = PASS_LOFT_LIFT_M_PER_TICK
    speed = distanceM / LOFT_CARRY
    if (speed > KICK_SPEED_M_PER_TICK.max) {
      speed = KICK_SPEED_M_PER_TICK.max
      let carry = 0
      let keep = 1
      let ticks = 0
      while (speed * carry < distanceM) {
        keep *= AIR_KEEP
        carry += keep
        ticks += 1
      }
      // It lands after ⌊2 × lift / g⌋ − 1 ticks: lift for `ticks` of flight.
      ball.vz = ((ticks + 1.5) * GRAVITY_M_PER_TICK2) / 2
    }
  } else {
    ball.vz = 0
    // Braking steadily by b a tick, a ball at v rolls v² / 2b before stopping, so it reaches
    // `distanceM` at the arrival pace when it leaves at √(arrive² + 2b × distance).
    // Never slower than the floor, so even a short pass outruns the players.
    const arrive = PASS_ARRIVES_M_PER_TICK
    speed = Math.max(
      PASS_LEAVES_MIN_M_PER_TICK,
      Math.sqrt(arrive * arrive + 2 * ROLLING_BRAKE_M_PER_TICK2 * distanceM),
    )
  }
  speed = Math.min(KICK_SPEED_M_PER_TICK.max, speed)
  ball.vx = cosOf(angle) * speed
  ball.vy = sinOf(angle) * speed
}

/**
 * A kick is a shot when it heads for the goal the kicker attacks from within 35 m and its
 * straight line passes within 6 m of the posts; on target when it passes between them. Curl
 * and height are not counted: the line is the kick's direction as it leaves the foot.
 */
function judgeShot(state: MatchState, kicker: number): void {
  const { ball } = state
  const p = state.players[kicker]!
  const attacking = -defendedEnd(state, p.side)
  const toLine = attacking * PITCH_HALF_LENGTH_M - ball.y
  if (ball.vy * attacking <= 0 || Math.abs(toLine) > SHOT_RANGE_M) return
  const xAtLine = ball.x + ball.vx * (toLine / ball.vy)
  if (Math.abs(xAtLine) > GOAL_HALF_WIDTH_M + SHOT_WIDE_M) return
  emit(state, {
    type: 'shot',
    tick: state.tick,
    at: matchMinute(state),
    side: p.side,
    player: kicker,
    onTarget: Math.abs(xAtLine) < GOAL_HALF_WIDTH_M,
  })
}

/** Aftertouch: the steering direction relative to the kick curls the ball and lifts or dips it. */
function steer(state: MatchState, aftertouch: AftertouchStrategy): void {
  const { ball } = state
  const window = ball.aftertouch
  if (window.ticksLeft === 0) return
  window.ticksLeft -= 1
  const direction = aftertouch.steer(state, window.by)
  if (direction === null) return
  const relative = toAngle(direction - window.angle)
  const sideways = sinOf(relative) // +1 is 90° to the kick's left
  const along = cosOf(relative) // +1 with the kick, −1 against it
  ball.vx -= sinOf(window.angle) * sideways * AFTERTOUCH_CURL_M_PER_TICK2
  ball.vy += cosOf(window.angle) * sideways * AFTERTOUCH_CURL_M_PER_TICK2
  ball.vz -= along * AFTERTOUCH_LIFT_M_PER_TICK2
}

/** Gravity and bounces in the air; friction on the ground, until the ball stops. */
function fly(ball: Ball): void {
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= GRAVITY_M_PER_TICK2
    ball.z += ball.vz
    if (ball.z <= 0) {
      ball.z = 0
      ball.vz = -ball.vz > BOUNCE_MIN_M_PER_TICK ? -ball.vz * BOUNCE_KEEP : 0
    }
    ball.vx *= AIR_KEEP
    ball.vy *= AIR_KEEP
    return
  }
  ball.vz = 0
  // Rolling brakes steadily, the same amount each tick, until it stops dead (#81).
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy)
  if (speed <= ROLLING_BRAKE_M_PER_TICK2) {
    ball.vx = 0
    ball.vy = 0
  } else {
    const keep = (speed - ROLLING_BRAKE_M_PER_TICK2) / speed
    ball.vx *= keep
    ball.vy *= keep
  }
}

/**
 * A penalty is taken: the keeper facing it guesses a side as the ball is struck, with the
 * match's seeded PRNG, and dives that way (or stays up in the middle), parrying what comes
 * within their dive reach (`keeping`).
 */
function dive(state: MatchState, taker: PlayerBody): void {
  let keeper: PlayerBody | undefined
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (p.side !== taker.side && p.position === 'GK' && !p.outOfPlay) keeper = p
  }
  if (keeper === undefined) return
  const roll = nextFloat(state.rng)
  const guess = roll < DIVE_GUESS.left ? -1 : roll < DIVE_GUESS.left + DIVE_GUESS.right ? 1 : 0
  keeper.vx = guess * DIVE_SPEED_M_PER_TICK
  keeper.vy = 0
  keeper.diveTicks = DIVE_TICKS
}

/**
 * The ball in a keeper's hands (#45): it stays at their feet, still, and nobody else plays it.
 * Carried out of their box, or once they are sent off, it drops at their feet as a ball under
 * close control. Says whether it is still held.
 */
function hold(state: MatchState): boolean {
  const { ball } = state
  const p = state.players[ball.hands]!
  if (p.outOfPlay || !inPenaltyArea(p.x, p.y, defendedEnd(state, p.side))) {
    ball.hands = NO_PLAYER
    return false
  }
  ball.x = p.x
  ball.y = p.y
  ball.z = 0
  ball.vx = 0
  ball.vy = 0
  ball.vz = 0
  ball.carrier = ball.hands
  ball.lastTouch = ball.hands
  if (ball.untouchableTicks > 0) ball.untouchableTicks -= 1
  return true
}

const HIT_M = WOODWORK_RADIUS_M + BALL_RADIUS_M

/** A post, seen from above: a circle the ball bounces off, below the bar. */
function bounceOffPost(ball: Ball, postX: number, postY: number): void {
  if (ball.z >= GOAL_HEIGHT_M) return
  const dx = ball.x - postX
  const dy = ball.y - postY
  const d2 = dx * dx + dy * dy
  if (d2 >= HIT_M * HIT_M || d2 === 0) return
  const d = Math.sqrt(d2)
  const nx = dx / d
  const ny = dy / d
  ball.x = postX + nx * HIT_M
  ball.y = postY + ny * HIT_M
  const vn = ball.vx * nx + ball.vy * ny
  if (vn >= 0) return
  ball.vx -= (1 + WOODWORK_KEEP) * vn * nx
  ball.vy -= (1 + WOODWORK_KEEP) * vn * ny
}

/** The bar, seen from the side: a circle in (y, z) between the posts. */
function bounceOffBar(ball: Ball, lineY: number): void {
  if (Math.abs(ball.x) >= GOAL_HALF_WIDTH_M) return
  const dy = ball.y - lineY
  const dz = ball.z - GOAL_HEIGHT_M
  const d2 = dy * dy + dz * dz
  if (d2 >= HIT_M * HIT_M || d2 === 0) return
  const d = Math.sqrt(d2)
  const ny = dy / d
  const nz = dz / d
  ball.y = lineY + ny * HIT_M
  ball.z = GOAL_HEIGHT_M + nz * HIT_M
  const vn = ball.vy * ny + ball.vz * nz
  if (vn >= 0) return
  ball.vy -= (1 + WOODWORK_KEEP) * vn * ny
  ball.vz -= (1 + WOODWORK_KEEP) * vn * nz
}

/** Inside a goal, the side nets, the back and the roof absorb the ball: it drops and rests. */
function catchInNet(ball: Ball): void {
  const ay = Math.abs(ball.y)
  if (ay <= PITCH_HALF_LENGTH_M + BALL_RADIUS_M || ball.z >= GOAL_HEIGHT_M) return
  if (Math.abs(ball.x) > GOAL_HALF_WIDTH_M + BALL_RADIUS_M) return
  const side = GOAL_HALF_WIDTH_M - BALL_RADIUS_M
  if (Math.abs(ball.x) > side) {
    ball.x = Math.sign(ball.x) * side
    ball.vx = 0
    ball.vy *= NET_KEEP
  }
  const back = PITCH_HALF_LENGTH_M + GOAL_DEPTH_M - BALL_RADIUS_M
  if (ay > back) {
    ball.y = Math.sign(ball.y) * back
    ball.vy = 0
    ball.vx *= NET_KEEP
  }
  const roof = GOAL_HEIGHT_M - BALL_RADIUS_M
  if (ball.z > roof) {
    ball.z = roof
    if (ball.vz > 0) ball.vz = 0
  }
}

/**
 * Close control (#68, ADR-0016). The carrier, who last took the ball under control and still has
 * it within kicking reach, keeps it at their feet: each tick it moves toward a spot just ahead of them,
 * their dribble lead running and `STAND_LEAD_M` standing, catching up by at most
 * `CONTROL_CATCH_M_PER_TICK`, so a turn or a stop never leaves it behind. A rival within touching
 * reach and nearer the ball than the carrier takes it; a team-mate does not. A ball arriving
 * faster than `CONTROL_BELOW_M_PER_TICK` (a shot) bounces back off the player instead, unless it is
 * a pass to them. Players sliding, down or diving play no part, nor anyone but the pass's
 * team-mate while the ball is still leaving the passer's feet. Another player's touch ends the
 * kicker's aftertouch. A rival who takes it off the carrier has the grace of a ball won (ADR-0027).
 */
function touch(state: MatchState): void {
  const { ball } = state
  if (ball.z > TOUCH_HEIGHT_M) return
  let nearest = NO_PLAYER
  let best = TOUCH_REACH_M * TOUCH_REACH_M
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    if (!canPlay(p) || (ball.untouchableTicks > 0 && i !== ball.passTo)) continue
    const dx = ball.x - p.x
    const dy = ball.y - p.y
    const d2 = dx * dx + dy * dy
    if (d2 <= best && (nearest === NO_PLAYER || d2 < best)) {
      nearest = i
      best = d2
    }
  }
  const had = carrier(state)
  let owner = had
  if (
    nearest !== NO_PLAYER &&
    (owner === NO_PLAYER || state.players[nearest]!.side !== state.players[owner]!.side)
  ) {
    owner = nearest
  }
  if (owner === NO_PLAYER) return
  const p = state.players[owner]!
  if (
    owner !== ball.lastTouch &&
    owner !== ball.passTo &&
    ball.vx * ball.vx + ball.vy * ball.vy > CONTROL_BELOW_M_PER_TICK * CONTROL_BELOW_M_PER_TICK
  ) {
    // Too fast to control: it bounces back off them, a block.
    ball.vx = -ball.vx * BLOCK_KEEP
    ball.vy = -ball.vy * BLOCK_KEEP
    ball.lastTouch = owner
    ball.untouchableTicks = KICK_CLEAR_TICKS
    ball.carrier = NO_PLAYER
    ball.passTo = NO_PLAYER
    ball.aftertouch.ticksLeft = 0
    return
  }
  const running = p.vx * p.vx + p.vy * p.vy >= STANDING_M_PER_TICK * STANDING_M_PER_TICK
  const lead = running ? p.params.dribbleLeadM : STAND_LEAD_M
  let dx = p.x + cosOf(p.facing) * lead - ball.x
  let dy = p.y + sinOf(p.facing) * lead - ball.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d > CONTROL_CATCH_M_PER_TICK) {
    dx = (dx / d) * CONTROL_CATCH_M_PER_TICK
    dy = (dy / d) * CONTROL_CATCH_M_PER_TICK
  }
  ball.x += dx
  ball.y += dy
  ball.z = 0
  ball.vx = p.vx
  ball.vy = p.vy
  ball.vz = 0
  if (ball.aftertouch.by !== owner) ball.aftertouch.ticksLeft = 0
  // Taken off a rival carrier: the grace of a ball won (ADR-0027).
  if (had !== NO_PLAYER && state.players[had]!.side !== p.side) p.graceTicks = WON_BALL_GRACE_TICKS
  ball.lastTouch = owner
  ball.carrier = owner
  ball.passTo = NO_PLAYER
}

/** The player with the ball under close control, while it is still within their kicking reach and they can play it; else `NO_PLAYER`. */
function carrier(state: MatchState): number {
  const { ball } = state
  const p = state.players[ball.carrier]
  if (p === undefined || !canPlay(p)) return NO_PLAYER
  const dx = ball.x - p.x
  const dy = ball.y - p.y
  return dx * dx + dy * dy <= KICK_REACH_M * KICK_REACH_M ? ball.carrier : NO_PLAYER
}

/** On their feet: not sent off, sliding, down or diving. */
function canPlay(p: PlayerBody): boolean {
  return !p.outOfPlay && !p.sliding && p.downTicks === 0 && p.diveTicks === 0
}
