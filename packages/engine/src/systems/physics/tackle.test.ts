import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { matchInPlay } from '../../testing.ts'
import { NO_PLAYER, type MatchState } from '../../model/state.ts'
import {
  SLIDE_DOWN_TICKS,
  SLIDE_TICKS,
  STAND_TACKLE_TICKS,
  STEAL_COOLDOWN_TICKS,
  WON_BALL_GRACE_TICKS,
} from '../../model/tuning/physics.ts'
import { FIRM, FULL, SOFT } from '../../model/tackle.ts'
import { advanceLocks } from './lock.ts'
import { advancePlayers } from './players.ts'
import { advanceTackles } from './tackle.ts'

/** Everyone far away, the ball at (bx, by); home 5 tackles from (x, y), running `vx` m/tick. */
const scene = (bx: number, by: number, x: number, y: number, vx = 0) => {
  const state = matchInPlay(aSheet())
  state.players.forEach((p, i) => Object.assign(p, { x: -30 + (i % 11) * 3, y: i < 11 ? -45 : 45 }))
  Object.assign(state.ball, { x: bx, y: by, z: 0, lastTouch: NO_PLAYER })
  Object.assign(state.players[5]!, { x, y, vx, vy: 0, facing: 0, intent: vx > 0 ? 0 : null })
  return state
}
/** An away player 3 m to the side: near enough to tackle at all (#57), out of reach. */
const opponentNear = (state: MatchState) => {
  Object.assign(state.players[14]!, { x: 0, y: 3 })
  return state
}
const run = (state: MatchState, ticks: number) => {
  for (let t = 0; t < ticks; t++) {
    advancePlayers(state)
    advanceTackles(state)
  }
}

describe('tackles', () => {
  it('slides when running: the player shoots forward, then is down', () => {
    const state = opponentNear(scene(30, 30, 0, 0, 0.08)) // jogging, slower than a slide
    state.players[5]!.tackleAsked = true
    advanceTackles(state)
    const p = state.players[5]!
    expect(p.sliding).toBe(true)
    expect(p.tackleTicks).toBe(SLIDE_TICKS - 1) // its first tick already counts
    expect(p.vx).toBeGreaterThan(0.08)
    run(state, SLIDE_TICKS)
    expect(p.sliding).toBe(false)
    expect(p.downTicks).toBeGreaterThan(0)
    expect(p.x).toBeGreaterThan(1.5)
    const x = p.x
    run(state, SLIDE_DOWN_TICKS - 2)
    expect(p.x).toBe(x)
  })

  it('tackles standing when still: a short poke, no slide', () => {
    const state = opponentNear(scene(30, 30, 0, 0))
    state.players[5]!.tackleAsked = true
    advanceTackles(state)
    expect(state.players[5]).toMatchObject({ sliding: false, tackleTicks: STAND_TACKLE_TICKS - 1 })
  })

  it('takes the ball cleanly when only the ball is in reach, knocking it on', () => {
    const state = opponentNear(scene(1, 0, 0, 0))
    state.players[5]!.tackleAsked = true
    advanceTackles(state)
    expect(state.ball.lastTouch).toBe(5)
    expect(state.ball.vx).toBeGreaterThan(0)
    expect(state.events).toEqual([
      expect.objectContaining({ type: 'tackle', player: 5, won: true }),
    ])
    expect(state.foul.by).toBe(NO_PLAYER)
  })

  it('fouls an opponent it reaches before the ball, for the referee to give', () => {
    const state = scene(5, 0, 0, 0, 0.12)
    Object.assign(state.players[14]!, { x: 1.5, y: 0 }) // between the slider and the ball
    state.players[5]!.tackleAsked = true
    run(state, 6)
    expect(state.events.map((e) => e.type)).toEqual(['tackle', 'foul'])
    expect(state.events[1]).toMatchObject({ side: 'home', by: 5, on: 14 })
    expect(state.foul).toMatchObject({ by: 5, on: 14, x: 1.5, y: 0 })
  })

  it('tells the referee how the foul happened: standing, a slide, or a slide from behind', () => {
    const kindOf = (vx: number, victimX: number, victimFacing: number) => {
      const state = scene(5, 0, 0, 0, vx)
      Object.assign(state.players[14]!, { x: victimX, y: 0, facing: victimFacing })
      state.players[5]!.tackleAsked = true
      run(state, 6)
      return state.foul.kind
    }
    expect(kindOf(0.12, 1.5, 0)).toBe('slideFromBehind') // running away from the slider
    expect(kindOf(0.12, 1.5, 512)).toBe('slide') // facing them
    expect(kindOf(0, 0.8, 0)).toBe('standing')
  })

  it('by force (ADR-0020): soft always stands, full always slides', () => {
    const softRunning = opponentNear(scene(30, 30, 0, 0, 0.08))
    Object.assign(softRunning.players[5]!, { tackleAsked: true, tackleForce: SOFT })
    advanceTackles(softRunning)
    expect(softRunning.players[5]).toMatchObject({
      sliding: false,
      tackleTicks: STAND_TACKLE_TICKS - 1,
    })
    const fullStill = opponentNear(scene(30, 30, 0, 0))
    Object.assign(fullStill.players[5]!, { tackleAsked: true, tackleForce: FULL })
    advanceTackles(fullStill)
    expect(fullStill.players[5]).toMatchObject({ sliding: true, tackleTicks: SLIDE_TICKS - 1 })
  })

  it('books a full-force foul as reckless, from behind or not', () => {
    const kindOf = (victimFacing: number) => {
      const state = scene(5, 0, 0, 0, 0.12)
      Object.assign(state.players[14]!, { x: 1.5, y: 0, facing: victimFacing })
      Object.assign(state.players[5]!, { tackleAsked: true, tackleForce: FULL })
      run(state, 6)
      return state.foul.kind
    }
    expect(kindOf(0)).toBe('recklessFromBehind')
    expect(kindOf(512)).toBe('reckless')
  })

  it('reaches less soft and further full', () => {
    // The ball 1.3 m ahead: past a soft tackle's reach, within a full one's.
    const reaches = (force: number) => {
      const state = opponentNear(scene(1.3, 0, 0, 0))
      const p = state.players[5]!
      Object.assign(p, {
        params: { ...p.params, tackleReachM: 1.2 },
        tackleAsked: true,
        tackleForce: force,
      })
      run(state, 1)
      return state.ball.lastTouch === 5
    }
    expect(reaches(SOFT)).toBe(false)
    expect(reaches(FULL)).toBe(true)
  })

  it('leaves a sent-off player out: they neither tackle nor are fouled', () => {
    const state = scene(5, 0, 0, 0, 0.12)
    Object.assign(state.players[14]!, { x: 1.5, y: 0, outOfPlay: true })
    state.players[5]!.tackleAsked = true
    run(state, 6)
    expect(state.foul.by).toBe(NO_PLAYER)
    const off = scene(0.5, 0, 0, 0)
    Object.assign(off.players[5]!, { outOfPlay: true, tackleAsked: true })
    run(off, 1)
    expect(off.players[5]!.tackleTicks).toBe(0)
  })

  it('gives the first foul of a tick: a later one that tick, by either side, does not count', () => {
    // Home 5 and away 14 tackle each other at once, both reaching the man and not the ball.
    // Home goes first in slot order, so home fouled: away's tackle came on a dead ball.
    const state = scene(30, 30, 0, 0)
    Object.assign(state.players[14]!, { x: 1.2, y: 0, vx: 0, vy: 0, facing: 512 })
    state.players[5]!.tackleAsked = true
    state.players[14]!.tackleAsked = true
    advanceTackles(state)
    expect(state.foul).toMatchObject({ by: 5, on: 14 })
    expect(state.events.filter((e) => e.type === 'foul')).toHaveLength(1)
    expect(state.players[14]!.tackleTicks).toBe(0)
  })

  it('rolls the seeded PRNG when both are in reach: a better tackler fouls less', () => {
    const fouls = (clean: number) => {
      let n = 0
      for (let seed = 1; seed <= 200; seed++) {
        const state = matchInPlay(aSheet({ seed }))
        state.players.forEach((p, i) =>
          Object.assign(p, { x: -30 + (i % 11) * 3, y: i < 11 ? -45 : 45 }),
        )
        Object.assign(state.ball, { x: 0.5, y: 0, z: 0 })
        Object.assign(state.players[5]!, {
          x: 0,
          y: 0,
          facing: 0,
          params: { ...state.players[5]!.params, cleanTackleChance: clean },
        })
        Object.assign(state.players[14]!, { x: 0.6, y: 0.3 })
        state.players[5]!.tackleAsked = true
        advanceTackles(state)
        if (state.foul.by === 5) n += 1
      }
      return n
    }
    expect(fouls(0.9)).toBeLessThan(fouls(0.5))
  })

  it('starts nothing while the ball is dead or a restart waits', () => {
    const state = scene(1, 0, 0, 0)
    state.restart.waiting = true
    state.players[5]!.tackleAsked = true
    advanceTackles(state)
    expect(state.players[5]!.tackleTicks).toBe(0)
    expect(state.players[5]!.tackleAsked).toBe(false)
  })
})

describe('lock, steal and reach (#57)', () => {
  /** Away 14 carries the ball at the centre, running up; home 5 is `d` m goal-side of them. */
  const duel = (d: number) => {
    const state = scene(0, 0.5, 0, -d)
    Object.assign(state.players[14]!, { x: 0, y: 0, vx: 0, vy: 0, facing: 256 })
    state.ball.lastTouch = 14
    return state
  }
  const tick = (state: MatchState, ticks = 1) => {
    for (let t = 0; t < ticks; t++) {
      advanceLocks(state)
      advancePlayers(state)
      advanceTackles(state)
    }
  }
  const sure = (state: MatchState, slot: number, skill: number) => {
    const p = state.players[slot]!
    Object.assign(p, { params: { ...p.params, stealSkill: skill } })
  }

  it('does nothing on a tackle with no opponent within 4 m: nobody goes to ground', () => {
    const state = scene(30, 30, 0, 0, 0.12)
    state.players[5]!.tackleAsked = true
    tick(state, 40)
    expect(state.players[5]).toMatchObject({ sliding: false, downTicks: 0, tackleTicks: 0 })
  })

  it('locks on a carrier within 1.5 m, keeps the lock to 2.5 m, and lets go beyond', () => {
    const state = duel(1.4)
    tick(state)
    expect(state.players[5]!.lockedOn).toBe(14)
    state.players[5]!.y = -2.4
    advanceLocks(state)
    expect(state.players[5]!.lockedOn).toBe(14)
    state.players[5]!.y = -2.6
    advanceLocks(state)
    expect(state.players[5]!.lockedOn).toBe(NO_PLAYER)
    // Not from 2 m: the lock is taken at 1.5.
    state.players[5]!.y = -2
    advanceLocks(state)
    expect(state.players[5]!.lockedOn).toBe(NO_PLAYER)
  })

  it('locks no still player (#85), unless the human has taken them over', () => {
    const state = duel(1.4)
    state.players[5]!.still = true
    state.control.player = 6
    tick(state)
    expect(state.players[5]!.lockedOn).toBe(NO_PLAYER)
    state.control.player = 5
    advanceLocks(state)
    expect(state.players[5]!.lockedOn).toBe(14)
  })

  it('locks on nobody when the opponent near them has not got the ball', () => {
    const state = duel(1)
    state.ball.x = 10
    advanceLocks(state)
    expect(state.players[5]!.lockedOn).toBe(NO_PLAYER)
  })

  it('shadows the carrier goal-side while locked and holding no direction', () => {
    const state = duel(1.2)
    const carrier = state.players[14]!
    const defender = state.players[5]!.params.topSpeedMPerTick
    // Running at home's goal (−y), a little slower than the defender can run.
    Object.assign(carrier, {
      intent: 768,
      params: { ...carrier.params, topSpeedMPerTick: 0.8 * defender },
    })
    for (let t = 0; t < 180; t++) {
      tick(state)
      Object.assign(state.ball, { x: carrier.x, y: carrier.y - 0.5, vx: 0, vy: 0 })
    }
    const p = state.players[5]!
    expect(p.lockedOn).toBe(14)
    expect(carrier.y).toBeLessThan(-10) // they ran
    expect(p.y).toBeLessThan(carrier.y) // still goal-side
    expect(Math.hypot(p.x - carrier.x, p.y - carrier.y)).toBeLessThan(1.5)
  })

  it('steals the ball when locked and the roll favours them: never a foul', () => {
    const state = duel(1)
    sure(state, 5, 1)
    tick(state)
    state.players[5]!.stealAsked = true
    tick(state)
    expect(state.ball.lastTouch).toBe(5)
    expect(state.events).toEqual([
      expect.objectContaining({ type: 'tackle', player: 5, won: true }),
    ])
    expect(state.foul.by).toBe(NO_PLAYER)
    // The ball is at the stealer's feet, on the far side from the carrier.
    expect(state.ball.y).toBeLessThan(state.players[5]!.y)
  })

  it('waits half a second after a failed steal before the next', () => {
    const state = duel(1)
    sure(state, 5, -1)
    tick(state)
    state.players[5]!.stealAsked = true
    tick(state)
    expect(state.players[5]!.stealCooldownTicks).toBe(STEAL_COOLDOWN_TICKS)
    expect(state.ball.lastTouch).toBe(14)
    sure(state, 5, 1)
    state.players[5]!.stealAsked = true
    tick(state)
    expect(state.ball.lastTouch).toBe(14)
    tick(state, STEAL_COOLDOWN_TICKS)
    state.players[5]!.stealAsked = true
    tick(state)
    expect(state.ball.lastTouch).toBe(5)
  })

  it('fouls now and then with a full-force steal, booked as standing; never softer (ADR-0020)', () => {
    const tries = (force: number) => {
      const state = duel(1)
      sure(state, 5, -1) // a steal that never wins the ball
      tick(state)
      for (let t = 0; t < 200 && state.foul.by === NO_PLAYER; t++) {
        Object.assign(state.players[5]!, {
          stealAsked: true,
          stealForce: force,
          stealCooldownTicks: 0,
        })
        advanceTackles(state)
      }
      return state
    }
    const full = tries(FULL)
    expect(full.foul).toMatchObject({ by: 5, on: 14, kind: 'standing' })
    expect(full.events.map((e) => e.type)).toEqual(['tackle', 'foul'])
    expect(full.ball.lastTouch).toBe(14)
    expect(tries(FIRM).foul.by).toBe(NO_PLAYER)
  })

  it('gives whoever wins the ball half a second of grace, with a steal or a clean tackle (ADR-0027)', () => {
    const stolen = duel(1)
    sure(stolen, 5, 1)
    tick(stolen)
    stolen.players[5]!.stealAsked = true
    tick(stolen)
    expect(stolen.ball.lastTouch).toBe(5)
    expect(stolen.players[5]!.graceTicks).toBe(WON_BALL_GRACE_TICKS)
    tick(stolen, WON_BALL_GRACE_TICKS)
    expect(stolen.players[5]!.graceTicks).toBe(0)

    const tackled = scene(1, 0, 0, 0) // the ball 1 m ahead, nobody in the way
    opponentNear(tackled)
    tackled.players[5]!.tackleAsked = true
    run(tackled, 6)
    expect(tackled.ball.lastTouch).toBe(5)
    expect(tackled.players[5]!.graceTicks).toBeGreaterThan(0)
  })

  it('in grace, the winner is out of reach: no steal tried, no foul, no tackle taking the ball', () => {
    // Away 14 took the ball from home 5, who is still locked on them at full force.
    const state = duel(1)
    Object.assign(state.players[14]!, { graceTicks: WON_BALL_GRACE_TICKS })
    sure(state, 5, -1)
    for (let t = 0; t < WON_BALL_GRACE_TICKS - 1; t++) {
      Object.assign(state.players[5]!, { lockedOn: 14, stealAsked: true, stealForce: FULL })
      advanceTackles(state)
    }
    expect(state.events).toEqual([])
    expect(state.players[5]!.stealCooldownTicks).toBe(0)
    // A tackle reaching both the ball and them does nothing either.
    Object.assign(state.players[5]!, { tackleAsked: true, tackleForce: FULL })
    advanceTackles(state)
    expect(state.events).toEqual([])
    expect(state.foul.by).toBe(NO_PLAYER)
    expect(state.ball.lastTouch).toBe(14)
  })

  it('ignores a steal from a player who is not locked', () => {
    const state = duel(2)
    sure(state, 5, 1)
    state.players[5]!.stealAsked = true
    tick(state)
    expect(state.ball.lastTouch).toBe(14)
    expect(state.events).toEqual([])
  })
})
