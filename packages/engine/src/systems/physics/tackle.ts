import { cosOf, sinOf } from '../../math/angle.ts'
import { matchMinute } from '../../model/clock.ts'
import { emit } from '../../model/events.ts'
import { nextFloat } from '../../math/rng.ts'
import type { FoulKind, MatchState, PlayerBody } from '../../model/state.ts'
import { stealChance, tackleOutcome } from '../../model/tackle.ts'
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
} from '../../model/tuning/physics.ts'

/**
 * Tackles, once a tick after the players move (#16). A tackle asked for starts a slide (the
 * player was running: they shoot forward, then are down) or a standing tackle (they were not).
 * While it lasts, `tackleOutcome` decides each tick from what the tackler's reach (`tackling`)
 * gets: the ball, knocked on the way they face, with a `tackle` event; or an opponent, which
 * is a foul: a `tackle` and `foul` event, and `state.foul` (with how it happened, for the
 * referee's cards) for the referee. Either ends the
 * tackle. A tackle starts only with an opponent within 4 m (#57): further away it does
 * nothing, and nobody goes to ground. A steal by a player locked on the carrier is a roll of
 * `stealChance`, never a foul. Nothing starts while the ball is dead or a restart waits. Allocates nothing but
 * those rare events (P11).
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
    if (!live || p.outOfPlay) {
      p.tackleTicks = 0
      continue
    }
    const ready = p.tackleTicks === 0 && p.downTicks === 0
    if (stealAsked && ready && p.lockedOn !== -1 && p.stealCooldownTicks === 0) steal(state, i)
    else if (asked && ready && opponentInReach(state, i, TACKLE_OPPONENT_WITHIN_M) !== -1) start(p)
    if (p.tackleTicks > 0) resolve(state, i)
  }
}

/**
 * A steal by a player locked on the carrier (#57): on the roll of `stealChance` the ball is
 * taken to the stealer's feet, rolling away from the carrier, with a won `tackle` event; otherwise the
 * stealer waits `STEAL_COOLDOWN_TICKS`. Never a foul.
 */
function steal(state: MatchState, i: number): void {
  const p = state.players[i]!
  const carrier = state.players[p.lockedOn]!
  // Nobody steals from a keeper's hands (#45).
  if (state.ball.hands !== -1 || nextFloat(state.rng) >= stealChance(p.params, carrier.params)) {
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
  ball.carrier = -1
  ball.passTo = -1
  ball.aftertouch.ticksLeft = 0
  p.lockedOn = -1
  emit(state, { type: 'tackle', tick: state.tick, at: matchMinute(state), player: i, won: true })
}

function start(p: PlayerBody): void {
  const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy)
  p.sliding = speed >= STAND_TACKLE_BELOW_M_PER_TICK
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
  const reach = p.params.tackleReachM
  const bx = ball.x - p.x
  const by = ball.y - p.y
  // A ball in a keeper's hands cannot be tackled away (#45).
  const reachesBall =
    ball.hands === -1 && ball.z < KICK_HEIGHT_M && bx * bx + by * by <= reach * reach
  const victim = opponentInReach(state, i, reach)
  // Roll only when it decides something, so the PRNG's sequence depends on real contests.
  const roll = reachesBall && victim !== -1 ? nextFloat(state.rng) : 0
  const outcome = tackleOutcome(reachesBall, victim !== -1, roll, p.params.cleanTackleChance)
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
    ball.carrier = -1
    ball.passTo = -1
    ball.aftertouch.ticksLeft = 0
  } else {
    const fouled = state.players[victim]!
    emit(state, {
      type: 'foul',
      tick: state.tick,
      at: matchMinute(state),
      side: p.side,
      by: i,
      on: victim,
    })
    state.foul.by = i
    state.foul.on = victim
    state.foul.x = fouled.x
    state.foul.y = fouled.y
    state.foul.kind = foulKind(p, fouled)
  }
  p.tackleTicks = 0
  end(p)
}

/** How a foul by `p` on `fouled` happened: standing, a slide, or a slide from behind. */
function foulKind(p: PlayerBody, fouled: PlayerBody): FoulKind {
  if (!p.sliding) return 'standing'
  const dx = p.x - fouled.x
  const dy = p.y - fouled.y
  const ahead = cosOf(fouled.facing) * dx + sinOf(fouled.facing) * dy
  const behind = ahead < -FROM_BEHIND_COS * Math.sqrt(dx * dx + dy * dy)
  return behind ? 'slideFromBehind' : 'slide'
}

/** A slide ends on the ground; a standing tackle just ends. */
function end(p: PlayerBody): void {
  if (p.sliding) p.downTicks = SLIDE_DOWN_TICKS
  p.sliding = false
}

/** The nearest opponent within `reach` of slot `i`, or −1. */
function opponentInReach(state: MatchState, i: number, reach: number): number {
  const p = state.players[i]!
  let best = -1
  let bestD2 = reach * reach
  for (let j = 0; j < state.players.length; j++) {
    const o = state.players[j]!
    if (o.side === p.side || o.outOfPlay) continue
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
