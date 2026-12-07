import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { matchInPlay as createMatch } from '../../testing.ts'
import type { MatchState, PlayerBody } from '../../model/state.ts'
import { GOAL_DEPTH_M, GOAL_HALF_WIDTH_M, PITCH_HALF_LENGTH_M } from '../../model/pitch.ts'
import { AFTERTOUCH_TICKS, DIVE_GUESS, DIVE_TICKS } from '../../model/tuning/physics.ts'
import { angleOf } from '../../math/angle.ts'
import { nextFloat } from '../../math/rng.ts'
import { heldDirection, type AftertouchStrategy } from './aftertouch.ts'
import { advanceBall } from './ball.ts'
import { advancePlayers } from './players.ts'

/** A match with every player standing out of the way down the left touchline. */
const emptyPitch = (): MatchState => {
  const state = createMatch(aSheet())
  state.players.forEach((p, i) => {
    p.x = -36
    p.y = -50 + i * 4
  })
  return state
}

const run = (state: MatchState, ticks: number, aftertouch: AftertouchStrategy = heldDirection) => {
  for (let t = 0; t < ticks; t++) {
    advancePlayers(state)
    advanceBall(state, aftertouch)
  }
}

/** Puts slot 0 behind the ball, facing `facing`, asking to kick with `power`. */
const kicker = (state: MatchState, facing: number, power: number): PlayerBody => {
  const p = state.players[0]!
  p.x = state.ball.x - Math.cos((facing / 1024) * 2 * Math.PI) * 0.5
  p.y = state.ball.y - Math.sin((facing / 1024) * 2 * Math.PI) * 0.5
  p.facing = facing
  p.kickPower = power
  return p
}

/**
 * Kicks up the pitch from the centre spot, then holds `held` while the ball flies. Holding a
 * direction also turns the player, so the kicker starts holding it only after the kick.
 */
const kickHolding = (power: number, held: number | null, ticks = 90) => {
  const state = emptyPitch()
  const p = kicker(state, 256, power)
  run(state, 1)
  p.intent = held
  let top = state.ball.z
  for (let t = 1; t < ticks; t++) {
    run(state, 1)
    top = Math.max(top, state.ball.z)
  }
  return { ball: state.ball, top }
}

const speedOf = (b: { vx: number; vy: number }) => Math.hypot(b.vx, b.vy)

describe('the ball in flight and on the ground', () => {
  it('rolls, slows and comes to rest: a 10 m/s pass travels about 20 m', () => {
    const state = emptyPitch()
    state.ball.vx = 10 / 60
    run(state, 60 * 20)
    expect([state.ball.vx, state.ball.vy]).toEqual([0, 0])
    expect(state.ball.x).toBeGreaterThan(15)
    expect(state.ball.x).toBeLessThan(25)
  })

  it('bounces lower each time when dropped, then settles on the grass', () => {
    const state = emptyPitch()
    state.ball.z = 3
    const peaks: number[] = []
    let rising = false
    let last = 3
    for (let t = 0; t < 600; t++) {
      run(state, 1)
      if (rising && state.ball.z < last) peaks.push(last)
      rising = state.ball.z > last
      last = state.ball.z
    }
    expect(peaks.length).toBeGreaterThan(1)
    for (let i = 1; i < peaks.length; i++) expect(peaks[i]).toBeLessThan(peaks[i - 1]!)
    expect([state.ball.z, state.ball.vz]).toEqual([0, 0])
  })
})

describe('kicking', () => {
  it('sends the ball the way the kicker faces, harder with more power', () => {
    const soft = emptyPitch()
    kicker(soft, 256, 0)
    run(soft, 1)
    const hard = emptyPitch()
    kicker(hard, 256, 1)
    run(hard, 1)
    expect(Math.abs(soft.ball.vx)).toBeLessThan(1e-12)
    expect(soft.ball.vy).toBeGreaterThan(0)
    expect(speedOf(hard.ball)).toBeGreaterThan(2 * speedOf(soft.ball))
    expect(soft.ball.lastTouch).toBe(0)
  })

  it('keeps a tap on the ground and lifts a full-power kick', () => {
    expect(kickHolding(0, null).top).toBe(0)
    expect(kickHolding(1, null).top).toBeGreaterThan(2)
  })

  it('wastes a kick when the ball is not at the player’s feet', () => {
    const state = emptyPitch()
    const p = kicker(state, 256, 1)
    p.y -= 2
    run(state, 1)
    expect(speedOf(state.ball)).toBe(0)
    expect(p.kickPower).toBe(-1)
  })
})

describe('shots', () => {
  /** Slot 0 kicks from (x, y) facing `facing`; returns the shot event, if any. */
  const shoot = (x: number, y: number, facing: number, half: 1 | 2 = 1) => {
    const state = emptyPitch()
    state.clock.half = half
    Object.assign(state.ball, { x, y })
    kicker(state, facing, 0.5)
    run(state, 1)
    return state.events.find((e) => e.type === 'shot')
  }

  it('records a kick at goal from within 35 m as a shot, on target between the posts', () => {
    expect(shoot(0, 30, 256)).toMatchObject({ side: 'home', player: 0, onTarget: true })
    expect(shoot(8, 30, 256)).toMatchObject({ onTarget: false })
  })

  it('does not count a kick from too far, too wide or the wrong way', () => {
    expect(shoot(0, 10, 256)).toBeUndefined()
    expect(shoot(25, 30, 256)).toBeUndefined()
    expect(shoot(0, 30, 768)).toBeUndefined()
  })

  it('counts shots at the other end after half-time', () => {
    expect(shoot(0, -30, 768, 2)).toMatchObject({ side: 'home', onTarget: true })
  })
})

describe('aftertouch (ADR-0012)', () => {
  it('curls the ball toward the direction held sideways after the kick', () => {
    const straight = kickHolding(0.5, null).ball
    const right = kickHolding(0.5, 0).ball
    const left = kickHolding(0.5, 512).ball
    expect(Math.abs(straight.x)).toBeLessThan(1e-9)
    expect(right.x).toBeGreaterThan(1)
    expect(left.x).toBeLessThan(-1)
  })

  it('lifts the ball when held against the kick, and keeps it low when held with it', () => {
    const plain = kickHolding(1, null).top
    expect(kickHolding(1, 768).top).toBeGreaterThan(plain + 1)
    expect(kickHolding(1, 256).top).toBeLessThan(plain - 1)
  })

  it('reads the steering from the strategy it is given, for a short window after the kick', () => {
    const state = emptyPitch()
    kicker(state, 256, 0.5)
    let asked = 0
    const alwaysRight: AftertouchStrategy = {
      name: 'test',
      steer: (_, by) => {
        asked += 1
        expect(by).toBe(0)
        return 0
      },
    }
    run(state, 90, alwaysRight)
    expect(asked).toBe(AFTERTOUCH_TICKS)
    expect(state.ball.x).toBeGreaterThan(1)
  })
})

describe('dribbling and trapping', () => {
  /** Slot 0 runs up the pitch onto a still ball; returns the largest gap between them. */
  const dribble = (pushMps: number) => {
    const state = emptyPitch()
    const p = state.players[0]!
    Object.assign(p, { params: { ...p.params, dribblePushMPerTick: pushMps / 60 } })
    p.x = 0
    p.y = -1
    p.intent = 256
    let widest = 0
    for (let t = 0; t < 180; t++) {
      run(state, 1)
      widest = Math.max(widest, state.ball.y - p.y)
    }
    return { state, widest }
  }

  it('pushes the ball ahead of a running player, who keeps catching up with it', () => {
    const { state, widest } = dribble(2.5)
    expect(state.ball.lastTouch).toBe(0)
    expect(state.ball.y).toBeGreaterThan(10)
    expect(widest).toBeLessThan(4)
  })

  it('keeps the ball closer to a better dribbler', () => {
    expect(dribble(1.5).widest).toBeLessThan(dribble(4).widest)
  })

  it('lets nobody play the ball once the clock has stopped', () => {
    const state = emptyPitch()
    state.clock.phase = 'fullTime'
    kicker(state, 256, 1)
    run(state, 1)
    expect(speedOf(state.ball)).toBe(0)
  })

  it('stops the ball at the feet of a standing player', () => {
    const state = emptyPitch()
    const p = state.players[3]!
    p.x = 0
    p.y = 5
    state.ball.vy = 6 / 60
    run(state, 120)
    expect(speedOf(state.ball)).toBe(0)
    expect(state.ball.lastTouch).toBe(3)
    expect(Math.hypot(state.ball.x - p.x, state.ball.y - p.y)).toBeLessThan(0.8)
  })

  it('ends the kicker’s aftertouch when another player touches the ball', () => {
    const state = emptyPitch()
    kicker(state, 256, 0)
    const other = state.players[14]!
    other.x = 0
    other.y = 1.5
    run(state, 12)
    expect(state.ball.lastTouch).toBe(14)
    expect(state.ball.aftertouch.ticksLeft).toBe(0)
  })
})

describe('the goal frame', () => {
  it('bounces the ball back off a post', () => {
    const state = emptyPitch()
    state.ball.x = GOAL_HALF_WIDTH_M
    state.ball.y = PITCH_HALF_LENGTH_M - 5
    state.ball.vy = 20 / 60
    run(state, 30)
    expect(state.ball.vy).toBeLessThan(0)
    expect(state.ball.y).toBeLessThan(PITCH_HALF_LENGTH_M)
  })

  it('bounces the ball back off the bar', () => {
    const state = emptyPitch()
    state.ball.y = PITCH_HALF_LENGTH_M - 0.3
    state.ball.z = 2.44
    state.ball.vy = 15 / 60
    run(state, 3)
    expect(state.ball.vy).toBeLessThan(0)
  })

  it('catches a shot in the net', () => {
    const state = emptyPitch()
    state.ball.y = PITCH_HALF_LENGTH_M - 5
    state.ball.vy = 30 / 60
    run(state, 120)
    expect(state.ball.y).toBeGreaterThan(PITCH_HALF_LENGTH_M)
    expect(state.ball.y).toBeLessThanOrEqual(PITCH_HALF_LENGTH_M + GOAL_DEPTH_M)
    expect(speedOf(state.ball)).toBeLessThan(0.01)
  })
})

describe('a restart waiting for its taker', () => {
  it('lets only the taker play the ball: nobody else kicks or dribbles it', () => {
    const state = createMatch(aSheet())
    Object.assign(state.restart, { waiting: true, taker: 9, kind: 'corner' })
    Object.assign(state.ball, { x: 0, y: 0 })
    Object.assign(state.players[5]!, { x: -0.3, y: 0, vx: 0.1, facing: 0, kickPower: 1 })
    Object.assign(state.players[9]!, { x: 30, y: 0 })
    advanceBall(state, heldDirection)
    expect([state.ball.vx, state.ball.vy, state.ball.lastTouch]).toEqual([0, 0, -1])
    Object.assign(state.players[9]!, { x: 0.3, y: 0, facing: 512, kickPower: 0 })
    advanceBall(state, heldDirection)
    expect(state.ball.lastTouch).toBe(9)
    expect(state.ball.vx).toBeLessThan(0)
  })

  it('makes a throw-in a softer, lofted throw that cannot be steered', () => {
    const throwAt = (kind: 'throwIn' | 'corner') => {
      const state = createMatch(aSheet())
      Object.assign(state.restart, { waiting: true, taker: 9, kind })
      Object.assign(state.ball, { x: 0, y: 0 })
      Object.assign(state.players[9]!, { x: -0.5, y: 0, facing: 0, kickPower: 1 })
      advanceBall(state, heldDirection)
      return state.ball
    }
    const thrown = throwAt('throwIn')
    const kicked = throwAt('corner')
    expect(thrown.vx).toBeLessThan(kicked.vx)
    expect(thrown.vz).toBeGreaterThan(0)
    expect(thrown.aftertouch.ticksLeft).toBe(0)
  })
})

describe('a penalty kick (#17)', () => {
  const SPOT_Y = -(PITCH_HALF_LENGTH_M - 11)
  /** Away's slot 14 takes a penalty at home's goal (−y), aimed at x on the line; slot 0 keeps. */
  const penalty = (aimX: number, guess: 'left' | 'right' | 'stay') => {
    const state = emptyPitch()
    Object.assign(state.restart, { waiting: true, taker: 14, kind: 'penalty', x: 0, y: SPOT_Y })
    Object.assign(state.ball, { x: 0, y: SPOT_Y, z: 0, vx: 0, vy: 0, vz: 0, lastTouch: -1 })
    const facing = angleOf(aimX, -PITCH_HALF_LENGTH_M - SPOT_Y)
    Object.assign(state.players[14]!, {
      x: 0,
      y: SPOT_Y + 0.6,
      vx: 0,
      vy: 0,
      facing,
      kickPower: 0.8,
    })
    Object.assign(state.players[0]!, { x: 0, y: -PITCH_HALF_LENGTH_M + 0.2, vx: 0, vy: 0 })
    // The next roll is the keeper's guess.
    const wanted = (roll: number) =>
      guess === 'left'
        ? roll < DIVE_GUESS.left
        : guess === 'right'
          ? roll >= DIVE_GUESS.left && roll < DIVE_GUESS.left + DIVE_GUESS.right
          : roll >= DIVE_GUESS.left + DIVE_GUESS.right
    while (!wanted(nextFloat({ ...state.rng }))) nextFloat(state.rng)
    advanceBall(state, heldDirection)
    state.restart.waiting = false
    return state
  }

  it('makes the keeper dive as the kick is taken, then lie down', () => {
    const state = penalty(0, 'right')
    const keeper = state.players[0]!
    expect(keeper.diveTicks).toBe(DIVE_TICKS)
    expect(keeper.vx).toBeGreaterThan(0)
    run(state, DIVE_TICKS)
    expect(keeper.diveTicks).toBe(0)
    expect(keeper.downTicks).toBeGreaterThan(0)
    expect(keeper.x).toBeGreaterThan(1.5)
  })

  it('parries a kick that comes within the keeper’s dive reach', () => {
    const state = penalty(0, 'stay')
    run(state, 40)
    expect(state.ball.lastTouch).toBe(0)
    expect(state.ball.y).toBeGreaterThan(-PITCH_HALF_LENGTH_M)
  })

  it('lets a kick into the other corner past a keeper who guessed wrong', () => {
    const state = penalty(GOAL_HALF_WIDTH_M - 0.9, 'left')
    run(state, 40)
    expect(state.ball.lastTouch).toBe(14)
    expect(state.ball.y).toBeLessThan(-PITCH_HALF_LENGTH_M)
  })
})
