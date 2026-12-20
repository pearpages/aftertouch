import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { matchInPlay as createMatch } from '../../testing.ts'
import {
  GOAL_HALF_WIDTH_M,
  GOAL_HEIGHT_M,
  PITCH_HALF_LENGTH_M,
  PITCH_HALF_WIDTH_M,
} from '../../model/pitch.ts'
import {
  AFTER_FOUL_TICKS,
  AFTER_GOAL_TICKS,
  AFTER_OUT_TICKS,
  AFTER_PENALTY_TICKS,
} from '../../model/tuning/referee.ts'
import { nextFloat } from '../../math/rng.ts'
import { NO_PLAYER, type MatchState } from '../../model/state.ts'
import { KICK_REACH_M, THROW_HOLD_HEIGHT_M } from '../../model/tuning/physics.ts'
import { THROW_IN_INSIDE_M } from '../../model/tuning/referee.ts'
import { KICKOFF_PARTNER_X_M } from '../../model/kickoff.ts'
import { cosOf } from '../../math/angle.ts'
import { judge } from './judge.ts'
import { bookingFor, LAWS, type Booking } from './laws.ts'

/** A match with the ball at (x, y, z), last touched by `slot` (home 0–10, away 11–21). */
const ballAt = (x: number, y: number, z = 0, slot = 9) => {
  const state = createMatch(aSheet())
  Object.assign(state.ball, { x, y, z, lastTouch: slot })
  return state
}

const judgeFor = (state: ReturnType<typeof createMatch>, ticks: number) => {
  for (let t = 0; t < ticks; t++) judge(state)
}

/** Just past the line: the whole ball is over. */
const PAST = PITCH_HALF_LENGTH_M + 0.2

describe('goals', () => {
  it('gives a goal when the whole ball crosses the line between the posts and under the bar', () => {
    const state = ballAt(1, PAST, 1, 9)
    state.tick = 300
    judge(state)
    expect(state.events).toEqual([
      {
        type: 'goal',
        tick: 300,
        at: { minute: 1, stoppage: 0 },
        side: 'home',
        scorer: 9,
        ownGoal: false,
        penalty: false,
      },
    ])
  })

  it('gives the away side a goal at the home end, and marks an own goal', () => {
    const state = ballAt(0, -PAST, 0, 4)
    judge(state)
    expect(state.events[0]).toMatchObject({ side: 'away', scorer: 4, ownGoal: true })
  })

  it('gives no goal while part of the ball is still on the line', () => {
    const state = ballAt(0, PITCH_HALF_LENGTH_M + 0.05)
    judge(state)
    expect(state.events).toEqual([])
  })

  it('gives no goal over the bar or wide of a post', () => {
    for (const state of [
      ballAt(0, PAST, GOAL_HEIGHT_M + 0.2),
      ballAt(GOAL_HALF_WIDTH_M + 0.5, PAST),
    ]) {
      judge(state)
      expect(state.events).toEqual([])
    }
  })

  it('counts a goal once, then lines both sides up for the kickoff after the ball rests in the net', () => {
    const state = ballAt(0, PAST)
    const striker = state.players[9]!
    Object.assign(striker, { x: 5, y: 40, vx: 0.1 })
    judgeFor(state, AFTER_GOAL_TICKS)
    expect(state.events).toHaveLength(1)
    expect(state.ball.y).toBe(PAST)
    judge(state)
    expect(state.ball).toMatchObject({ x: 0, y: 0, z: 0, vx: 0, vy: 0, lastTouch: NO_PLAYER })
    expect(striker).toMatchObject({ x: striker.kickoffX, y: striker.kickoffY, vx: 0 })
    expect(state.restart.inTicks).toBe(0)
  })

  it('changes ends in the second half: the home side scores at the −y end', () => {
    const state = ballAt(0, -PAST, 0, 9)
    state.clock.half = 2
    judge(state)
    expect(state.events[0]).toMatchObject({ side: 'home', ownGoal: false })
  })

  it('watches no lines while the clock is stopped', () => {
    const state = ballAt(0, PAST)
    state.clock.phase = 'fullTime'
    judge(state)
    expect(state.events).toEqual([])
  })
})

/** Steps the referee until the restart is set up, and returns it with its taker. */
const setUp = (state: ReturnType<typeof createMatch>) => {
  judgeFor(state, AFTER_OUT_TICKS + 1)
  return { restart: state.restart, taker: state.players[state.restart.taker]! }
}
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y)

describe('the ball out of play (first half: home defends −y)', () => {
  const HW = PITCH_HALF_WIDTH_M
  const HL = PITCH_HALF_LENGTH_M
  it.each([
    ['the touchline, off home', HW + 0.3, 12, 9, 'throwIn', 'away', HW - 0.3, 12],
    ['the touchline, off away', -HW - 0.3, -20, 14, 'throwIn', 'home', -HW + 0.3, -20],
    ['home’s goal line, off home', 10, -PAST, 9, 'corner', 'away', HW - 0.5, -HL + 0.5],
    ['home’s goal line, off away', -10, -PAST, 14, 'goalKick', 'home', -5, -HL + 5.5],
    ['away’s goal line, off home', 10, PAST, 9, 'goalKick', 'away', 5, HL - 5.5],
    ['away’s goal line, off away', -10, PAST, 14, 'corner', 'home', -HW + 0.5, HL - 0.5],
  ] as const)('over %s: a %s for %s, from its spot', (_, x, y, slot, kind, side, bx, by) => {
    const state = ballAt(x, y, 0, slot)
    const { restart, taker } = setUp(state)
    expect(restart).toMatchObject({ kind, side, waiting: true })
    expect(state.ball.x).toBeCloseTo(bx, 9)
    expect(state.ball.y).toBeCloseTo(by, 9)
    expect(taker.side).toBe(side)
    expect(taker.position === 'GK').toBe(kind === 'goalKick')
    expect(distance(taker, state.ball)).toBeLessThan(KICK_REACH_M)
    const keepAway = LAWS[kind].keepAwayM
    for (const p of state.players) {
      if (p.side !== side) expect(distance(p, state.ball)).toBeGreaterThanOrEqual(keepAway - 1e-9)
    }
    expect(state.events.filter((e) => e.type === 'corner')).toHaveLength(kind === 'corner' ? 1 : 0)
  })

  it('stands the thrower on the spot by the touchline, the ball over their head, facing into the pitch', () => {
    const state = ballAt(PITCH_HALF_WIDTH_M + 0.3, 12, 0, 9)
    const { taker } = setUp(state)
    expect(taker.x).toBeCloseTo(PITCH_HALF_WIDTH_M - THROW_IN_INSIDE_M, 9)
    expect(state.ball).toMatchObject({ x: taker.x, y: taker.y, z: THROW_HOLD_HEIGHT_M })
    expect(cosOf(taker.facing)).toBeLessThan(0)
  })

  it('keeps opponents away while the restart waits, and ends the wait when the taker plays it', () => {
    const state = ballAt(10, -PAST, 0, 9) // a corner for away
    setUp(state)
    const intruder = state.players[3]!
    Object.assign(intruder, { x: state.ball.x - 1, y: state.ball.y + 1 })
    judge(state)
    expect(distance(intruder, state.ball)).toBeCloseTo(LAWS.corner.keepAwayM, 9)
    expect(state.restart.waitedTicks).toBe(1)
    const taker = state.restart.taker
    state.ball.lastTouch = taker
    judge(state)
    // Play is on; the taker is still known until someone else touches the ball.
    expect(state.restart).toMatchObject({ waiting: false, taker })
    state.ball.lastTouch = 3
    judge(state)
    expect(state.restart.taker).toBe(NO_PLAYER)
  })
})

describe('the kickoff', () => {
  it('goes to the side that conceded, with two of its players at the centre spot', () => {
    const state = ballAt(1, PAST, 1, 9) // home scores at the +y end
    judgeFor(state, AFTER_GOAL_TICKS + 1)
    const { restart } = state
    expect(restart).toMatchObject({ kind: 'kickoff', side: 'away', waiting: true })
    const taker = state.players[restart.taker]!
    expect(taker.side).toBe('away')
    expect(distance(taker, { x: 0, y: 0 })).toBeLessThan(KICK_REACH_M)
    const partner = state.players.find(
      (p, i) =>
        p.side === 'away' && i !== restart.taker && p.x === KICKOFF_PARTNER_X_M && p.y === 0,
    )
    expect(partner).toBeDefined()
    // Facing the partner: a kick with no aim is the first pass.
    expect(taker.facing).toBe(0)
    for (const p of state.players) {
      if (p.side === 'home')
        expect(distance(p, { x: 0, y: 0 })).toBeGreaterThan(LAWS.kickoff.keepAwayM)
    }
  })
})

describe('fouls (first half: home defends −y)', () => {
  /** A foul by `by` on `on` at (x, y), seen by the physics this tick. */
  const fouled = (by: number, on: number, x: number, y: number) => {
    const state = ballAt(x, y, 0, on)
    state.players.forEach((p, i) =>
      Object.assign(p, { x: -30 + (i % 11) * 6, y: i < 11 ? -20 : 20 }),
    )
    Object.assign(state.foul, { by, on, x, y })
    return state
  }

  it('gives the other side a free kick where it happened, after a pause', () => {
    const state = fouled(14, 5, 10, -5)
    judge(state)
    expect(state.foul.by).toBe(NO_PLAYER)
    expect(state.restart).toMatchObject({
      kind: 'freeKick',
      side: 'home',
      inTicks: AFTER_FOUL_TICKS,
    })
    judgeFor(state, AFTER_FOUL_TICKS)
    expect(state.restart.waiting).toBe(true)
    expect([state.ball.x, state.ball.y]).toEqual([10, -5])
    const taker = state.players[state.restart.taker]!
    expect(taker.side).toBe('home')
    for (const p of state.players) {
      if (p.side === 'away') expect(distance(p, state.ball)).toBeGreaterThanOrEqual(9.15 - 1e-9)
    }
  })

  it('lines up a wall of three at 9.15 m between the ball and the goal, near goal', () => {
    const state = fouled(3, 18, 5, -30) // home fouls 22.5 m from its own goal
    judgeFor(state, AFTER_FOUL_TICKS + 1)
    const goal = { x: 0, y: -PITCH_HALF_LENGTH_M }
    const wall = state.players.filter(
      (p) => p.side === 'home' && Math.abs(distance(p, state.ball) - 9.15) < 0.2,
    )
    expect(wall.length).toBeGreaterThanOrEqual(3)
    for (const p of wall) expect(distance(p, goal)).toBeLessThan(distance(state.ball, goal))
    // The away taker faces the goal: within 30 m, a free kick is aimed at goal.
    const taker = state.players[state.restart.taker]!
    expect(Math.sin((taker.facing / 1024) * 2 * Math.PI)).toBeLessThan(-0.5)
  })

  it('has no wall far from goal', () => {
    const state = fouled(3, 18, 0, 10)
    judgeFor(state, AFTER_FOUL_TICKS + 1)
    const near = state.players.filter((p) => p.side === 'home' && distance(p, state.ball) < 9.3)
    expect(near.length).toBeLessThan(3)
  })

  it('keeps a free kick inside the pitch', () => {
    const state = fouled(14, 5, PITCH_HALF_WIDTH_M + 1, 0)
    judge(state)
    expect(state.restart.x).toBe(PITCH_HALF_WIDTH_M - 1)
  })
})

/** Advances the match's PRNG until its next roll books a foul of `kind` as `booking`. */
const nextRollBooks = (state: MatchState, kind: MatchState['foul']['kind'], booking: Booking) => {
  for (let n = 0; n < 1000; n++) {
    if (bookingFor(kind, nextFloat({ ...state.rng })) === booking) return
    nextFloat(state.rng)
  }
  throw new Error(`no roll books ${kind} as ${booking}`)
}

/** A foul by `by` on `on` at (x, y), every player well away from both penalty areas. */
const foulAt = (by: number, on: number, x: number, y: number, kind: MatchState['foul']['kind']) => {
  const state = ballAt(x, y, 0, on)
  state.players.forEach((p, i) => Object.assign(p, { x: -30 + (i % 11) * 6, y: i < 11 ? -20 : 20 }))
  Object.assign(state.foul, { by, on, x, y, kind })
  return state
}

describe('cards (#17)', () => {
  it('books a yellow, and a second yellow is a red that sends the player off', () => {
    const state = foulAt(3, 18, 0, 0, 'slide')
    nextRollBooks(state, 'slide', 'yellow')
    judge(state)
    expect(state.events.at(-1)).toMatchObject({ type: 'yellowCard', side: 'home', player: 3 })
    expect(state.players[3]!.outOfPlay).toBe(false)
    Object.assign(state.foul, { by: 3, on: 18, x: 0, y: 0, kind: 'slide' })
    state.restart.inTicks = 0
    nextRollBooks(state, 'slide', 'yellow')
    judge(state)
    const cards = state.events.filter((e) => e.type === 'yellowCard' || e.type === 'redCard')
    expect(cards).toMatchObject([
      { type: 'yellowCard', player: 3 },
      { type: 'yellowCard', player: 3 },
      { type: 'redCard', side: 'home', player: 3, secondYellow: true },
    ])
    const p = state.players[3]!
    expect(p.outOfPlay).toBe(true)
    // They walk off from where they were, towards the nearer touchline (the physics walks them).
    expect([p.walkingOff, p.x, p.facing]).toEqual([true, -12, 512])
  })

  it('sends a player off with a straight red, and leaves an unbooked foul at a free kick', () => {
    const red = foulAt(14, 5, 0, 0, 'slideFromBehind')
    nextRollBooks(red, 'slideFromBehind', 'red')
    judge(red)
    expect(red.events.at(-1)).toMatchObject({ type: 'redCard', player: 14, secondYellow: false })
    expect(red.players[14]!.outOfPlay).toBe(true)
    const none = foulAt(14, 5, 0, 0, 'standing')
    nextRollBooks(none, 'standing', 'none')
    judge(none)
    expect(none.events).toEqual([])
    expect(none.restart.kind).toBe('freeKick')
  })

  it('leaves a sent-off player out of the next kickoff: the team plays a man down', () => {
    const state = foulAt(14, 5, 0, 0, 'slideFromBehind')
    nextRollBooks(state, 'slideFromBehind', 'red')
    judge(state)
    const parked = { x: state.players[14]!.x, y: state.players[14]!.y }
    Object.assign(state.ball, { x: 0, y: PAST, z: 0, lastTouch: 9 }) // home scores: away kicks off
    state.restart.inTicks = 0
    judge(state)
    judgeFor(state, AFTER_GOAL_TICKS)
    expect(state.restart.kind).toBe('kickoff')
    expect(state.restart.taker).not.toBe(14)
    expect({ x: state.players[14]!.x, y: state.players[14]!.y }).toEqual(parked)
  })
})

describe('penalties (#17; first half: home defends −y)', () => {
  const SPOT_Y = -(PITCH_HALF_LENGTH_M - 11)

  it('gives a penalty for a foul in the fouling side’s penalty area, and a free kick outside it', () => {
    const inside = foulAt(3, 18, 15, -40, 'standing') // 12.5 m out, 15 m across: inside
    nextRollBooks(inside, 'standing', 'none')
    judge(inside)
    expect(inside.events.at(-1)).toMatchObject({ type: 'penalty', side: 'away' })
    expect(inside.restart).toMatchObject({
      kind: 'penalty',
      side: 'away',
      inTicks: AFTER_PENALTY_TICKS,
      x: 0,
      y: SPOT_Y,
    })
    const outside = foulAt(3, 18, 0, -35.5, 'standing') // 17 m out: outside
    nextRollBooks(outside, 'standing', 'none')
    judge(outside)
    expect(outside.restart.kind).toBe('freeKick')
    // The away side's own area is not the place for home's penalty.
    const theirArea = foulAt(14, 5, 0, 45, 'standing')
    nextRollBooks(theirArea, 'standing', 'none')
    judge(theirArea)
    expect(theirArea.restart).toMatchObject({ kind: 'penalty', side: 'home', y: -SPOT_Y })
  })

  it('sets the ball on the spot, the keeper on the line, and everyone else out of the area and arc', () => {
    const state = foulAt(3, 18, 0, -45, 'standing')
    nextRollBooks(state, 'standing', 'none')
    state.players[7]!.y = -50 // a home player deep in the area
    judge(state)
    judgeFor(state, AFTER_PENALTY_TICKS)
    expect([state.ball.x, state.ball.y]).toEqual([0, SPOT_Y])
    const { taker } = state.restart
    expect(state.players[taker]!.side).toBe('away')
    const keeper = state.players[0]!
    expect(keeper.position).toBe('GK')
    expect(keeper.x).toBe(0)
    expect(keeper.y).toBeCloseTo(-PITCH_HALF_LENGTH_M + 0.2, 9)
    state.players.forEach((p, i) => {
      if (i === taker || i === 0) return
      const inArea = Math.abs(p.x) <= 20.16 && p.y < -PITCH_HALF_LENGTH_M + 16.5
      expect(inArea).toBe(false)
      expect(distance(p, state.ball)).toBeGreaterThanOrEqual(9.15 - 1e-9)
    })
    // The taker faces the middle of the goal.
    expect(state.players[taker]!.facing).toBe(768)
  })

  it('marks a goal straight from the penalty kick, and not one after someone else touched it', () => {
    const state = foulAt(3, 18, 0, -45, 'standing')
    nextRollBooks(state, 'standing', 'none')
    judge(state)
    judgeFor(state, AFTER_PENALTY_TICKS)
    const { taker } = state.restart
    state.ball.lastTouch = taker
    judge(state) // taken
    Object.assign(state.ball, { x: 1, y: -PAST, z: 0.5 })
    judge(state)
    expect(state.events.at(-1)).toMatchObject({ type: 'goal', side: 'away', penalty: true })

    const saved = foulAt(3, 18, 0, -45, 'standing')
    nextRollBooks(saved, 'standing', 'none')
    judge(saved)
    judgeFor(saved, AFTER_PENALTY_TICKS)
    const kicker = saved.restart.taker
    saved.ball.lastTouch = kicker
    judge(saved)
    saved.ball.lastTouch = 0 // the keeper parries
    judge(saved)
    saved.ball.lastTouch = kicker // and the taker scores the rebound
    Object.assign(saved.ball, { x: 1, y: -PAST, z: 0.5 })
    judge(saved)
    expect(saved.events.at(-1)).toMatchObject({ type: 'goal', side: 'away', penalty: false })
  })
})
