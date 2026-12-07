import { cosOf, sinOf } from '../../math/angle.ts'
import { matchMinute } from '../../model/clock.ts'
import { emit } from '../../model/events.ts'
import { nextFloat } from '../../math/rng.ts'
import type { FoulKind, MatchState, PlayerBody } from '../../model/state.ts'
import { tackleOutcome } from '../../model/tackle.ts'
import {
  FROM_BEHIND_COS,
  KICK_CLEAR_TICKS,
  KICK_HEIGHT_M,
  SLIDE_DOWN_TICKS,
  SLIDE_SPEED_M_PER_TICK,
  SLIDE_TICKS,
  STAND_TACKLE_BELOW_M_PER_TICK,
  STAND_TACKLE_TICKS,
  TACKLE_KNOCK_M_PER_TICK,
} from '../../model/tuning/physics.ts'

/**
 * Tackles, once a tick after the players move (#16). A tackle asked for starts a slide (the
 * player was running: they shoot forward, then are down) or a standing tackle (they were not).
 * While it lasts, `tackleOutcome` decides each tick from what the tackler's reach (`tackling`)
 * gets: the ball, knocked on the way they face, with a `tackle` event; or an opponent, which
 * is a foul: a `tackle` and `foul` event, and `state.foul` (with how it happened, for the
 * referee's cards) for the referee. Either ends the
 * tackle. Nothing starts while the ball is dead or a restart waits. Allocates nothing but
 * those rare events (P11).
 */
export function advanceTackles(state: MatchState): void {
  const live = state.clock.phase === 'play' && state.restart.inTicks === 0 && !state.restart.waiting
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i]!
    const asked = p.tackleAsked
    p.tackleAsked = false
    if (!live || p.sentOff) {
      p.tackleTicks = 0
      continue
    }
    if (asked && p.tackleTicks === 0 && p.downTicks === 0) start(p)
    if (p.tackleTicks > 0) resolve(state, i)
  }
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
  const reachesBall = ball.z < KICK_HEIGHT_M && bx * bx + by * by <= reach * reach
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
    if (o.side === p.side || o.sentOff) continue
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
