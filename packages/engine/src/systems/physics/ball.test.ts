import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { matchInPlay as createMatch } from '../../testing.ts'
import { NO_PLAYER, type MatchState, type PlayerBody } from '../../model/state.ts'
import {
  GOAL_DEPTH_M,
  GOAL_HALF_WIDTH_M,
  GOAL_HEIGHT_M,
  PITCH_HALF_LENGTH_M,
} from '../../model/pitch.ts'
import {
  AFTERTOUCH_TICKS,
  DIVE_GUESS,
  DIVE_TICKS,
  KICK_REACH_M,
  THROW_HOLD_HEIGHT_M,
  WON_BALL_GRACE_TICKS,
} from '../../model/tuning/physics.ts'
import { placeTaker } from '../../model/restart.ts'
import { hasBall } from '../../model/nearest.ts'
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
  it('rolls, braking steadily, and stops dead: a 30 m/s ball stops after about 30 m and 2 s (#81, #101)', () => {
    const state = emptyPitch()
    state.ball.vx = 30 / 60
    run(state, 40)
    expect(speedOf(state.ball) * 60).toBeCloseTo(20, 0)
    let ticks = 40
    while (state.ball.vx !== 0 && ticks < 600) {
      run(state, 1)
      ticks += 1
    }
    expect(state.ball.vy).toBe(0)
    expect(ticks).toBeGreaterThan(115)
    expect(ticks).toBeLessThan(125)
    expect(state.ball.x).toBeCloseTo(30, 0)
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

describe('close control (#68, ADR-0016)', () => {
  const gap = (state: MatchState, i: number) =>
    Math.hypot(state.ball.x - state.players[i]!.x, state.ball.y - state.players[i]!.y)
  /** Slot 0 runs up the pitch onto a still ball, with the given dribble lead. */
  const dribble = (leadM: number, ticks: number) => {
    const state = emptyPitch()
    const p = state.players[0]!
    Object.assign(p, { params: { ...p.params, dribbleLeadM: leadM }, x: 0, y: -1, intent: 256 })
    run(state, ticks)
    return state
  }

  it('keeps the ball just ahead of a running carrier, at their dribble lead', () => {
    const state = dribble(0.5, 180)
    const p = state.players[0]!
    expect(state.ball.lastTouch).toBe(0)
    expect(p.y).toBeGreaterThan(10)
    expect(state.ball.y).toBeGreaterThan(p.y)
    expect(gap(state, 0)).toBeCloseTo(0.5, 1)
  })

  it('keeps the ball closer to a better dribbler', () => {
    expect(gap(dribble(0.3, 180), 0)).toBeLessThan(gap(dribble(0.7, 180), 0))
  })

  it('keeps the ball within kicking reach when a poor dribbler turns right round at a sprint (#132)', () => {
    const state = dribble(0.7, 1)
    const p = state.players[0]!
    p.sprinting = true
    run(state, 89)
    p.intent = 768
    for (let t = 0; t < 30; t++) {
      run(state, 1)
      expect(gap(state, 0)).toBeLessThanOrEqual(KICK_REACH_M)
    }
    expect(state.ball.lastTouch).toBe(0)
    expect(state.ball.y).toBeLessThan(p.y)
  })

  it('never leaves the ball behind on a turn or a stop', () => {
    const state = dribble(0.7, 90)
    const p = state.players[0]!
    p.intent = 768 // right round
    for (let t = 0; t < 30; t++) {
      run(state, 1)
      expect(gap(state, 0)).toBeLessThanOrEqual(1)
    }
    expect(state.ball.lastTouch).toBe(0)
    expect(state.ball.y).toBeLessThan(p.y)
    p.intent = null
    for (let t = 0; t < 30; t++) {
      run(state, 1)
      expect(gap(state, 0)).toBeLessThanOrEqual(1)
    }
    expect(speedOf(state.ball)).toBe(0)
    expect(gap(state, 0)).toBeCloseTo(0.3, 6)
  })

  it('loses the ball to a rival who gets nearer to it, never to a team-mate', () => {
    const state = dribble(0.7, 90)
    const mate = state.players[1]!
    Object.assign(mate, { x: state.ball.x + 0.1, y: state.ball.y + 0.4, intent: null })
    run(state, 1)
    expect(state.ball.lastTouch).toBe(0)
    Object.assign(mate, { x: -36 })
    const rival = state.players[14]!
    Object.assign(rival, { x: state.ball.x + 0.1, y: state.ball.y + 0.4, intent: null })
    run(state, 1)
    expect(state.ball.lastTouch).toBe(14)
  })

  it('gives a rival who takes the ball off the carrier with a touch the grace of a ball won (ADR-0027)', () => {
    const state = dribble(0.7, 90)
    expect(state.players[0]!.graceTicks).toBe(0) // picking up a loose ball wins nothing
    const mate = state.players[1]!
    Object.assign(mate, { x: state.ball.x + 0.1, y: state.ball.y + 0.4, intent: null })
    run(state, 1)
    expect(mate.graceTicks).toBe(0) // nor does a team-mate near it
    Object.assign(mate, { x: -36 })
    const rival = state.players[14]!
    Object.assign(rival, { x: state.ball.x + 0.1, y: state.ball.y + 0.4, intent: null })
    run(state, 1)
    expect(state.ball.lastTouch).toBe(14)
    expect(rival.graceTicks).toBe(WON_BALL_GRACE_TICKS)
  })

  it('controls a pass at once, but a shot faster than 30 m/s bounces off (#101)', () => {
    const state = emptyPitch()
    const p = state.players[3]!
    Object.assign(p, { x: 0, y: 5 })
    state.ball.vy = 12 / 60
    run(state, 60)
    expect(state.ball.lastTouch).toBe(3)
    expect(speedOf(state.ball)).toBe(0)
    expect(gap(state, 3)).toBeCloseTo(0.3, 6)
    const shot = emptyPitch()
    Object.assign(shot.players[3]!, { x: 0, y: 5 })
    shot.ball.vy = 37 / 60
    run(shot, 30)
    expect(gap(shot, 3)).toBeGreaterThan(1)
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
    state.ball.vy = 15 / 60 // braking, it would roll about 7.5 m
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
    other.y = 3.5 // where the ball is once it may be touched (#101)
    run(state, 14)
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
    state.ball.z = GOAL_HEIGHT_M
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

  /**
   * A throw-in from the right touchline, by slot 9 facing straight in (−x), with a team-mate
   * (slot 6) `offAngle` binary degrees to the right of that facing, 15 m away, and everyone else away.
   */
  const throwInWith = (offAngle: number) => {
    const state = emptyPitch()
    Object.assign(state.restart, { kind: 'throwIn', side: 'home', x: 33.7, y: 0, inTicks: 0 })
    state.ball.lastTouch = NO_PLAYER
    state.ball.carrier = NO_PLAYER
    placeTaker(state, 9, 512)
    const towards = ((512 + offAngle) / 1024) * 2 * Math.PI
    Object.assign(state.players[6]!, {
      x: 33.7 + Math.cos(towards) * 15,
      y: Math.sin(towards) * 15,
    })
    return state
  }

  it("holds a throw-in over the taker's head, still, until they throw it", () => {
    const state = throwInWith(0)
    run(state, 60)
    const taker = state.players[9]!
    expect(state.ball).toMatchObject({ x: taker.x, y: taker.y, z: THROW_HOLD_HEIGHT_M, vz: 0 })
    expect(state.ball.lastTouch).toBe(NO_PLAYER)
    // The taker has it, so the client sends their fire as a throw, not a steal.
    expect(hasBall(state, 9)).toBe(true)
    expect(hasBall(state, 6)).toBe(false)
  })

  it('throws toward the team-mate in front, in an arc from over the head, as far as the power says', () => {
    const landing = (power: number) => {
      const state = throwInWith(60)
      state.players[9]!.kickPower = power
      advanceBall(state, heldDirection)
      expect(state.ball.lastTouch).toBe(9)
      expect(state.ball.passTo).toBe(6)
      let top = state.ball.z
      for (let t = 0; t < 200 && state.ball.z > 0; t++) {
        advanceBall(state, heldDirection)
        top = Math.max(top, state.ball.z)
      }
      expect(top).toBeGreaterThan(THROW_HOLD_HEIGHT_M)
      const mate = state.players[6]!
      const dx = state.ball.x - 33.7
      const dy = state.ball.y
      // Straight at the team-mate, though the taker faced 21° off them.
      expect(Math.abs(Math.atan2(dy, dx) - Math.atan2(mate.y, mate.x - 33.7))).toBeLessThan(0.01)
      return Math.hypot(dx, dy)
    }
    const soft = landing(0)
    const hard = landing(1)
    expect(soft).toBeGreaterThan(6)
    expect(soft).toBeLessThan(9)
    expect(hard).toBeGreaterThan(17)
    expect(hard).toBeLessThan(21)
  })
})

describe('a penalty kick (#17)', () => {
  const SPOT_Y = -(PITCH_HALF_LENGTH_M - 11)
  /** Away's slot 14 takes a penalty at home's goal (−y), aimed at x on the line; slot 0 keeps. */
  const penalty = (aimX: number, guess: 'left' | 'right' | 'stay') => {
    const state = emptyPitch()
    Object.assign(state.restart, { waiting: true, taker: 14, kind: 'penalty', x: 0, y: SPOT_Y })
    Object.assign(state.ball, { x: 0, y: SPOT_Y, z: 0, vx: 0, vy: 0, vz: 0, lastTouch: NO_PLAYER })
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

describe('a pass (#69)', () => {
  /**
   * Slot 0 on the centre spot facing up the pitch, asking to pass with `power`; a perfect
   * passer unless the test says otherwise.
   */
  const passer = (state: MatchState, power: number) => {
    Object.assign(state.ball, { x: 0, y: 0 })
    const p = kicker(state, 256, power)
    p.kickIsPass = true
    Object.assign(p, { params: { ...p.params, passErrorM: 0 } })
    return p
  }
  const place = (state: MatchState, slot: number, x: number, y: number) =>
    Object.assign(state.players[slot]!, { x, y })
  /** The first player after the passer to touch the ball, within `ticks`. */
  const reached = (state: MatchState, ticks = 300) => {
    if (state.ball.lastTouch === NO_PLAYER) run(state, 1)
    for (let t = 0; t < ticks && state.ball.lastTouch === 0; t++) run(state, 1)
    return state.ball.lastTouch
  }

  it('goes to the nearest team-mate within 45° of the facing, from a tap to just under 0.5, half the pass bar (#100)', () => {
    for (const power of [0, 0.25, 0.49]) {
      const state = emptyPitch()
      passer(state, power)
      place(state, 5, 1, 9)
      place(state, 6, -2, 30)
      expect(reached(state)).toBe(5)
    }
  })

  it('goes to the team-mate the facing points at before a nearer one on the diagonal (#105)', () => {
    for (const facing of [0, 512]) {
      const side = facing === 0 ? 1 : -1
      const state = emptyPitch()
      passer(state, 0).facing = facing
      place(state, 5, side * 8, 7) // nearer, 41° off: on the diagonal
      place(state, 6, side * 20, 2) // further, 6° off: to the side
      expect(reached(state)).toBe(6)
    }
    // With nobody to the side, the diagonal team-mate still gets it.
    const state = emptyPitch()
    passer(state, 0).facing = 0
    place(state, 5, 8, 7)
    expect(reached(state)).toBe(5)
  })

  it('gets there fast and is controlled: 20 m in about 2/3 s, arriving at 27 m/s (#79, #101)', () => {
    const state = emptyPitch()
    passer(state, 0)
    place(state, 5, 0, 20)
    let ticks = 0
    let arriving = 0
    while (state.ball.carrier !== 5 && ticks < 300) {
      arriving = speedOf(state.ball) * 60
      run(state, 1)
      ticks += 1
    }
    expect(state.ball.carrier).toBe(5)
    expect(ticks).toBeLessThan(44)
    expect(arriving).toBeGreaterThan(26)
    expect(arriving).toBeLessThan(29)
  })

  it('stops about 25 m past a team-mate who misses it (#81)', () => {
    const state = emptyPitch()
    passer(state, 0)
    place(state, 5, 0, 20)
    run(state, 2)
    expect(state.ball.passTo).toBe(5)
    place(state, 5, 30, 20) // they step out of its way
    for (let t = 0; t < 600 && state.ball.vy !== 0; t++) run(state, 1)
    expect(state.ball.vy).toBe(0)
    expect(state.ball.y).toBeGreaterThan(42)
    expect(state.ball.y).toBeLessThan(47)
  })

  it('leaves at 33 m/s or more, far faster than a sprinting player (#79, #101)', () => {
    for (const d of [3, 10]) {
      const state = emptyPitch()
      passer(state, 0)
      place(state, 5, 0, d)
      run(state, 1)
      // 33 m/s, less a hair for the binary angle's rounding.
      expect(speedOf(state.ball) * 60).toBeGreaterThan(32.5)
    }
  })

  it('is controlled by its team-mate however fast it comes, even right beside the passer (#79)', () => {
    const state = emptyPitch()
    passer(state, 0)
    place(state, 5, 0, 2.5)
    for (let t = 0; t < 60 && state.ball.carrier !== 5; t++) run(state, 1)
    expect(state.ball.carrier).toBe(5)
  })

  it('cannot be taken back by the passer running after it, even when short', () => {
    for (const d of [3, 8]) {
      const state = emptyPitch()
      const p = passer(state, 0)
      Object.assign(p, { intent: 256, vy: p.params.topSpeedMPerTick })
      place(state, 5, 0, d)
      for (let t = 0; t < 120 && state.ball.carrier !== 5; t++) run(state, 1)
      expect(state.ball.carrier).toBe(5)
    }
  })

  it('goes to the nearest one even when they are right beside the passer', () => {
    const state = emptyPitch()
    passer(state, 0)
    place(state, 5, 0.5, 2.5)
    place(state, 6, 0, 10)
    expect(reached(state)).toBe(5)
  })

  it('reaches a team-mate off to one side, within 45° of the facing', () => {
    const state = emptyPitch()
    passer(state, 0.2)
    place(state, 5, 10, 12)
    expect(reached(state)).toBe(5)
  })

  it('goes to a team-mate level beside the passer when nobody is in front, never one behind', () => {
    const state = emptyPitch()
    passer(state, 0.2)
    place(state, 5, 0, -10) // behind, and nearer
    place(state, 6, 25, 2) // off to the side, slightly in front
    place(state, 15, 1, 5) // an opponent in front
    run(state, 1)
    expect(state.ball.passTo).toBe(6)
    expect(state.ball.vx).toBeGreaterThan(0)
    const level = emptyPitch()
    passer(level, 0.2)
    place(level, 5, 0, -10)
    place(level, 6, -20, 0) // exactly level
    run(level, 1)
    expect(level.ball.passTo).toBe(6)
  })

  it('goes 10 m into space ahead when every team-mate is behind the passer', () => {
    const state = emptyPitch()
    passer(state, 0.2)
    place(state, 5, 0, -10)
    place(state, 6, -6, -2)
    run(state, 1)
    expect(state.ball.passIntoSpace).toBe(true)
    expect(state.ball.vy).toBeGreaterThan(0)
    expect(state.ball.vx).toBeCloseTo(0, 6)
  })

  it('rolls along the ground up to 25 m, and is lofted to a team-mate further off', () => {
    const ground = emptyPitch()
    passer(ground, 0)
    place(ground, 5, 0, 24)
    run(ground, 1)
    expect(ground.ball.vz).toBe(0)
    expect(reached(ground)).toBe(5)
    const lofted = emptyPitch()
    passer(lofted, 0)
    place(lofted, 6, 0, 40)
    let top = 0
    for (let t = 0; t < 60; t++) {
      run(lofted, 1)
      top = Math.max(top, lofted.ball.z)
    }
    expect(top).toBeGreaterThan(1.1) // over the knee, where players touch it (#101)
    expect(reached(lofted)).toBe(6)
  })

  it('lofts a long pass on a low, fast path: it lands after about 1 s (#79, #101)', () => {
    const state = emptyPitch()
    passer(state, 0)
    place(state, 6, 0, 30)
    run(state, 1)
    let ticks = 1
    while (state.ball.z > 0 && ticks < 300) {
      run(state, 1)
      ticks += 1
    }
    expect(ticks).toBeGreaterThan(54)
    expect(ticks).toBeLessThan(66)
  })

  it('goes into space the way the passer faces when held past 0.5, further the longer (#70, #100)', () => {
    /** Where the ball is, and how fast, as it reaches `spotM` up the pitch, with a team-mate off to the side in the cone. */
    const atSpot = (power: number, spotM: number) => {
      const state = emptyPitch()
      passer(state, power)
      place(state, 5, 8, 10)
      for (let t = 0; t < 600 && state.ball.y < spotM; t++) run(state, 1)
      expect(state.ball.lastTouch).toBe(0)
      return { x: state.ball.x, speedMps: Math.hypot(state.ball.vx, state.ball.vy) * 60 }
    }
    for (const [power, spotM] of [
      [0.5, 10],
      [0.6, 19],
    ] as const) {
      const at = atSpot(power, spotM)
      expect(at.x).toBeCloseTo(0, 6)
      // At least 27 m/s at the spot; faster for a short one, which leaves at the 33 m/s floor.
      expect(at.speedMps).toBeGreaterThan(26)
      expect(at.speedMps).toBeLessThan(30)
    }
    const state = emptyPitch()
    passer(state, 0.45)
    place(state, 5, 8, 10)
    expect(reached(state)).toBe(5)
  })

  it('lands a full-power ball into space about 55 m away, in the air', () => {
    const state = emptyPitch()
    Object.assign(state.ball, { x: 0, y: -40 })
    const p = kicker(state, 256, 1)
    p.kickIsPass = true
    Object.assign(p, { params: { ...p.params, passErrorM: 0 } })
    let top = 0
    let landedY = Infinity
    for (let t = 0; t < 300 && landedY === Infinity; t++) {
      run(state, 1)
      top = Math.max(top, state.ball.z)
      if (top > 1 && state.ball.z <= 0.05) landedY = state.ball.y
    }
    expect(top).toBeGreaterThan(2)
    // Within a tick's travel (0.75 m at 45 m/s, #101) of 55 m.
    expect(landedY + 40).toBeGreaterThan(54)
    expect(landedY + 40).toBeLessThan(56.5)
  })

  it('picks a runner for a pass into space: the team-mate who gets to the spot first, never the keeper (#92)', () => {
    const state = emptyPitch()
    passer(state, 0.6) // into space, 19 m up the pitch
    place(state, 1, 2, 17) // a defender 2 m from the spot, but slow
    Object.assign(state.players[1]!, {
      params: { ...state.players[1]!.params, topSpeedMPerTick: 1 / 60 },
    })
    place(state, 9, 8, 12) // a forward 9.9 m off, at 7+ m/s: there first
    place(state, 10, 30, 19)
    run(state, 1)
    expect(state.ball.passTo).toBe(9)
    expect(state.ball.passIntoSpace).toBe(true)
  })

  it("runs a drill's still team-mate onto a pass into space when they get there first (#100)", () => {
    const state = emptyPitch()
    passer(state, 0.6) // into space, 19 m up the pitch
    place(state, 9, 4, 12)
    state.players[9]!.still = true
    run(state, 1)
    expect(state.ball.passTo).toBe(9)
    for (let t = 0; t < 600 && state.ball.lastTouch === 0; t++) run(state, 1)
    expect(state.ball.lastTouch).toBe(9)
  })

  it('marks a pass to a team-mate as not into space (#92)', () => {
    const state = emptyPitch()
    passer(state, 0.3)
    place(state, 5, 1, 9)
    run(state, 1)
    expect(state.ball.passTo).toBe(5)
    expect(state.ball.passIntoSpace).toBe(false)
  })

  it('goes into space even from a tap when there is no team-mate left', () => {
    const state = emptyPitch()
    passer(state, 0)
    for (let i = 1; i < 11; i++) state.players[i]!.outOfPlay = true
    for (let t = 0; t < 600 && state.ball.y < 10; t++) run(state, 1)
    expect(state.ball.x).toBeCloseTo(0, 6)
    expect(Math.hypot(state.ball.vx, state.ball.vy) * 60).toBeGreaterThan(26)
  })

  it('is not a shot, even toward goal', () => {
    const state = emptyPitch()
    Object.assign(state.ball, { x: 0, y: PITCH_HALF_LENGTH_M - 15 })
    const p = kicker(state, 256, 0.3)
    p.kickIsPass = true
    run(state, 1)
    expect(state.events.some((e) => e.type === 'shot')).toBe(false)
  })

  /**
   * How near the ball passes (x, y) after slot 0 passes with `power` and pass error `errorM`,
   * for each of 40 seeds; everyone else stands far off, so nobody plays it meanwhile.
   */
  const misses = (power: number, errorM: number, x: number, y: number) => {
    const out: number[] = []
    for (let seed = 1; seed <= 40; seed++) {
      const state = createMatch(aSheet({ seed }))
      state.players.forEach((p, i) => Object.assign(p, { x: -36, y: -50 + i * 4 }))
      const p = passer(state, power)
      Object.assign(p, { params: { ...p.params, passErrorM: errorM } })
      if (power < 0.5) place(state, 5, x, y)
      run(state, 1)
      if (power < 0.5) place(state, 5, -36, -30) // out of the way, so nobody controls it
      // The nearest the ball's path comes, between ticks too: it moves about 0.4 m a tick.
      let nearest = Infinity
      for (let t = 0; t < 150; t++) {
        const [ax, ay] = [state.ball.x, state.ball.y]
        run(state, 1)
        const [bx, by] = [state.ball.x - ax, state.ball.y - ay]
        const along = bx * bx + by * by
        const k =
          along === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by) / along))
        nearest = Math.min(nearest, Math.hypot(ax + k * bx - x, ay + k * by - y))
      }
      out.push(nearest)
    }
    return out
  }
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  /** A ball sent 55 m along a binary angle (a step is 0.35°) can be 0.17 m off its spot. */
  const ROUNDING_M = 0.2

  it('takes no aftertouch to a team-mate: a direction still held does not bend it off their feet (#100)', () => {
    // The team-mate up and to the right; the passer still holding up the pitch, which would
    // curl it away (in the short-pass drill it passed them by 0.75 m, out of their reach).
    const up: AftertouchStrategy = { name: 'up', steer: () => 256 }
    const state = emptyPitch()
    passer(state, 0)
    place(state, 5, 10, 9)
    run(state, 1, up)
    expect(state.ball.passTo).toBe(5)
    place(state, 5, -36, -30) // out of the way, to see where the ball goes
    let nearest = Infinity
    for (let t = 0; t < 120; t++) {
      run(state, 1, up)
      nearest = Math.min(nearest, Math.hypot(state.ball.x - 10, state.ball.y - 9))
    }
    expect(nearest).toBeLessThan(0.25)
  })

  it('still takes aftertouch into space', () => {
    const xAfter = (steer: AftertouchStrategy) => {
      const state = emptyPitch()
      passer(state, 0.6)
      run(state, 40, steer)
      return state.ball.x
    }
    const curled = xAfter({ name: 'right', steer: () => 0 })
    const straight = xAfter({ name: 'none', steer: () => null })
    expect(curled - straight).toBeGreaterThan(0.3)
  })

  it("arrives exactly at the team-mate's feet, however poor the passer (#100)", () => {
    for (const power of [0, 0.3, 0.49]) {
      expect(Math.max(...misses(power, 4, 0, 15))).toBeLessThan(0.05)
    }
  })

  it('into space, is exact up to 32.5 m, then misses more the further, up to twice the pass error at 55 m (#100)', () => {
    // The spot it aims at: 10 m up at 0.5, 19 m at 0.6, 32.5 m at 0.75, 43.75 m at 0.875,
    // 55 m at full power.
    expect(Math.max(...misses(0.5, 4, 0, 10))).toBeLessThan(ROUNDING_M)
    expect(Math.max(...misses(0.6, 4, 0, 19))).toBeLessThan(ROUNDING_M)
    expect(Math.max(...misses(0.75, 4, 0, 32.5))).toBeLessThan(ROUNDING_M)
    const further = misses(0.875, 4, 0, 43.75)
    const full = misses(1, 4, 0, 55)
    expect(Math.max(...further)).toBeLessThanOrEqual(4 + ROUNDING_M)
    expect(Math.max(...full)).toBeLessThanOrEqual(8 + ROUNDING_M)
    expect(mean(further)).toBeGreaterThan(0.5)
    expect(mean(full)).toBeGreaterThan(1.5 * mean(further))
  })

  it('into space, misses less for a better passer, from the seeded PRNG', () => {
    const good = misses(1, 0.5, 0, 55)
    const poor = misses(1, 4, 0, 55)
    expect(Math.max(...good)).toBeLessThanOrEqual(1 + ROUNDING_M)
    expect(mean(poor)).toBeGreaterThan(2.5 * mean(good))
  })
})
