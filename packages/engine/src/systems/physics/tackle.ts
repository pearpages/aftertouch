import { cosOf, sinOf } from '../../math/angle.ts'
import { matchMinute } from '../../model/clock.ts'
import { emit } from '../../model/events.ts'
import { nextFloat } from '../../math/rng.ts'
import { NO_PLAYER, type FoulKind, type MatchState, type PlayerBody } from '../../model/state.ts'
import {
  FULL,
  SOFT,
  cleanChanceAt,
  stealChance,
  stealOutcome,
  tackleOutcome,
  tackleReachM,
} from '../../model/tackle.ts'
import {
  FROM_BEHIND_COS,
  KICK_CLEAR_TICKS,
  KICK_HEIGHT_M,
  SLIDE_DOWN_TICKS,
  SLIDE_SPEED_M_PER_TICK,
  SLIDE_TICKS,
  STAND_TACKLE_BELOW_M_PER_TICK,
  STAND_TACKLE_TICKS,
  STEAL_COOLDOWN_TICKS,
  STEAL_KNOCK_M_PER_TICK,
  STEAL_TAKES_TO_M,
  TACKLE_KNOCK_M_PER_TICK,
  TACKLE_OPPONENT_WITHIN_M,
  WON_BALL_GRACE_TICKS,
} from '../../model/tuning/physics.ts'

/**
 * Tackles, once a tick after the players move (#16). A tackle asked for starts a slide (the
 * player was running: they shoot forward, then are down) or a standing tackle (they were not).
 * While it lasts, `tackleOutcome` decides each tick from what the tackler's reach (`tackling`)
 * gets: the ball, knocked on the way they face, with a `tackle` event; or an opponent, which
 * is a foul: a `tackle` and `foul` event, and `state.foul` (with how it happened, for the
 * referee's cards) for the referee. Either ends the
 * tackle. The first foul of a tick stands: the ball is dead, so no later tackle or steal that
 * tick, by either side, counts. A tackle starts only with an opponent within 4 m (#57): further away it does
 * nothing, and nobody goes to ground. A steal by a player locked on the carrier is a roll of
 * `stealOutcome`. Each comes with a force band (ADR-0020) that scales its odds, its reach and
 * how it is booked. Nothing starts while the ball is dead or a restart waits. Allocates nothing
 * but those rare events (P11).
 */
export function advanceTackles(state: MatchState): void {
  const live = state.clock.phase === 'play' && state.restart.inTicks === 0 && !state.restart.waiting
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    const asked = p.tackleAsked
    const stealAsked = p.stealAsked
    p.tackleAsked = false
    p.stealAsked = false
    if (p.stealCooldownTicks > 0) p.stealCooldownTicks -= 1
    if (p.graceTicks > 0) p.graceTicks = live ? p.graceTicks - 1 : 0
    // A foul earlier this tick killed the ball: a later tackle, by either side, comes too late.
    if (!live || p.outOfPlay || state.foul.by !== NO_PLAYER) {
      p.tackleTicks = 0
      continue
    }
    const ready = p.tackleTicks === 0 && p.downTicks === 0
    if (stealAsked && ready && p.lockedOn !== NO_PLAYER && p.stealCooldownTicks === 0)
      steal(state, i)
    else if (asked && ready && opponentInReach(state, i, TACKLE_OPPONENT_WITHIN_M) !== NO_PLAYER)
      start(p)
    if (p.tackleTicks > 0) resolve(state, i)
  }
}

/**
 * A steal by a player locked on the carrier (#57), rolled by `stealOutcome` at its force: won,
 * the ball is taken to the stealer's feet, rolling away from the carrier, with a won `tackle`
 * event; a foul (only at full force) is booked as a standing one; a miss waits
 * `STEAL_COOLDOWN_TICKS`.
 */
function steal(state: MatchState, i: number): void {
  const p = state.players[i]!
  const victim = p.lockedOn
  const carrier = state.players[victim]!
  // Out of reach after winning the ball (ADR-0027): no try, so no roll and no cooldown.
  if (carrier.graceTicks > 0) return
  // Nobody steals from a keeper's hands (#45).
  const outcome =
    state.ball.hands !== NO_PLAYER
      ? 'none'
      : stealOutcome(stealChance(p.params, carrier.params), p.stealForce, nextFloat(state.rng))
  if (outcome === 'foul') {
    emit(state, { type: 'tackle', tick: state.tick, at: matchMinute(state), player: i, won: false })
    foul(state, i, victim, 'standing')
    p.lockedOn = NO_PLAYER
    return
  }
  if (outcome === 'none') {
    p.stealCooldownTicks = STEAL_COOLDOWN_TICKS
    return
  }
  const { ball } = state
  const dx = p.x - carrier.x
  const dy = p.y - carrier.y
  const d = Math.sqrt(dx * dx + dy * dy)
  const ux = d > 0 ? dx / d : cosOf(p.facing)
  const uy = d > 0 ? dy / d : sinOf(p.facing)
  // The ball comes to the stealer's feet, on the far side from the carrier, and rolls on.
  ball.x = p.x + ux * STEAL_TAKES_TO_M
  ball.y = p.y + uy * STEAL_TAKES_TO_M
  ball.vx = ux * STEAL_KNOCK_M_PER_TICK
  ball.vy = uy * STEAL_KNOCK_M_PER_TICK
  ball.vz = 0
  ball.lastTouch = i
  ball.carrier = NO_PLAYER
  ball.passTo = NO_PLAYER
  ball.aftertouch.ticksLeft = 0
  p.lockedOn = NO_PLAYER
  p.graceTicks = WON_BALL_GRACE_TICKS
  emit(state, { type: 'tackle', tick: state.tick, at: matchMinute(state), player: i, won: true })
}

/** A soft tackle is always standing, a full one always a slide; a firm one slides if running. */
function start(p: PlayerBody): void {
  const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy)
  p.sliding =
    p.tackleForce === FULL || (p.tackleForce !== SOFT && speed >= STAND_TACKLE_BELOW_M_PER_TICK)
  p.tackleTicks = p.sliding ? SLIDE_TICKS : STAND_TACKLE_TICKS
  if (p.sliding) {
    const slide = Math.max(speed, SLIDE_SPEED_M_PER_TICK)
    p.vx = cosOf(p.facing) * slide
    p.vy = sinOf(p.facing) * slide
  }
}

function resolve(state: MatchState, i: number): void {
  const p = state.players[i]!
  const { ball } = state
  const reach = tackleReachM(p.params, p.tackleForce)
  const bx = ball.x - p.x
  const by = ball.y - p.y
  // A ball in a keeper's hands cannot be tackled away (#45), nor one an opponent just won (ADR-0027).
  const owner = state.players[ball.lastTouch]
  const ownerInGrace = owner !== undefined && owner.side !== p.side && owner.graceTicks > 0
  const reachesBall =
    ball.hands === NO_PLAYER &&
    !ownerInGrace &&
    ball.z < KICK_HEIGHT_M &&
    bx * bx + by * by <= reach * reach
  const victim = opponentInReach(state, i, reach)
  // Roll only when it decides something, so the PRNG's sequence depends on real contests.
  const roll = reachesBall && victim !== NO_PLAYER ? nextFloat(state.rng) : 0
  const outcome = tackleOutcome(
    reachesBall,
    victim !== NO_PLAYER,
    roll,
    cleanChanceAt(p.params, p.tackleForce),
  )
  if (outcome === 'none') {
    p.tackleTicks -= 1
    if (p.tackleTicks === 0) end(p)
    return
  }
  emit(state, {
    type: 'tackle',
    tick: state.tick,
    at: matchMinute(state),
    player: i,
    won: outcome === 'ball',
  })
  if (outcome === 'ball') {
    ball.vx = cosOf(p.facing) * TACKLE_KNOCK_M_PER_TICK
    ball.vy = sinOf(p.facing) * TACKLE_KNOCK_M_PER_TICK
    ball.vz = 0
    ball.lastTouch = i
    ball.untouchableTicks = KICK_CLEAR_TICKS
    ball.carrier = NO_PLAYER
    ball.passTo = NO_PLAYER
    ball.aftertouch.ticksLeft = 0
    p.graceTicks = WON_BALL_GRACE_TICKS
  } else {
    foul(state, i, victim, foulKind(p, state.players[victim]!))
  }
  p.tackleTicks = 0
  end(p)
}

/** Slot `i` fouled slot `victim`: a `foul` event, and `state.foul` for the referee. */
function foul(state: MatchState, i: number, victim: number, kind: FoulKind): void {
  const fouled = state.players[victim]!
  emit(state, {
    type: 'foul',
    tick: state.tick,
    at: matchMinute(state),
    side: state.players[i]!.side,
    by: i,
    on: victim,
  })
  state.foul.by = i
  state.foul.on = victim
  state.foul.x = fouled.x
  state.foul.y = fouled.y
  state.foul.kind = kind
}

/**
 * How a foul by `p` on `fouled` happened: standing, a slide, or a slide from behind; at full
 * force (always a slide), reckless, from behind or not.
 */
function foulKind(p: PlayerBody, fouled: PlayerBody): FoulKind {
  if (!p.sliding) return 'standing'
  const dx = p.x - fouled.x
  const dy = p.y - fouled.y
  const ahead = cosOf(fouled.facing) * dx + sinOf(fouled.facing) * dy
  const behind = ahead < -FROM_BEHIND_COS * Math.sqrt(dx * dx + dy * dy)
  if (p.tackleForce === FULL) return behind ? 'recklessFromBehind' : 'reckless'
  return behind ? 'slideFromBehind' : 'slide'
}

/** A slide ends on the ground; a standing tackle just ends. */
function end(p: PlayerBody): void {
  if (p.sliding) p.downTicks = SLIDE_DOWN_TICKS
  p.sliding = false
}

/** The nearest opponent within `reach` of slot `i`, or `NO_PLAYER`. */
function opponentInReach(state: MatchState, i: number, reach: number): number {
  const p = state.players[i]!
  let best = NO_PLAYER
  let bestD2 = reach * reach
  for (let j = 0; j < state.players.length; j++) {
    const o = state.players[j]!
    // An opponent in grace after winning the ball is out of reach (ADR-0027).
    if (o.side === p.side || o.outOfPlay || o.graceTicks > 0) continue
    const dx = o.x - p.x
    const dy = o.y - p.y
    const d2 = dx * dx + dy * dy
    if (d2 <= bestD2) {
      best = j
      bestD2 = d2
    }
  }
  return best
}
