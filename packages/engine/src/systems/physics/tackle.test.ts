import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { matchInPlay } from '../../testing.ts'
import type { MatchState } from '../../model/state.ts'
import { SLIDE_DOWN_TICKS, SLIDE_TICKS, STAND_TACKLE_TICKS } from '../../model/tuning/physics.ts'
import { advancePlayers } from './players.ts'
import { advanceTackles } from './tackle.ts'

/** Everyone far away, the ball at (bx, by); home 5 tackles from (x, y), running `vx` m/tick. */
const scene = (bx: number, by: number, x: number, y: number, vx = 0) => {
  const state = matchInPlay(aSheet())
  state.players.forEach((p, i) => Object.assign(p, { x: -30 + (i % 11) * 3, y: i < 11 ? -45 : 45 }))
  Object.assign(state.ball, { x: bx, y: by, z: 0, lastTouch: -1 })
  Object.assign(state.players[5]!, { x, y, vx, vy: 0, facing: 0, intent: vx > 0 ? 0 : null })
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
    const state = scene(30, 30, 0, 0, 0.08) // jogging, slower than a slide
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
    const state = scene(30, 30, 0, 0)
    state.players[5]!.tackleAsked = true
    advanceTackles(state)
    expect(state.players[5]).toMatchObject({ sliding: false, tackleTicks: STAND_TACKLE_TICKS - 1 })
  })

  it('takes the ball cleanly when only the ball is in reach, knocking it on', () => {
    const state = scene(1, 0, 0, 0)
    state.players[5]!.tackleAsked = true
    advanceTackles(state)
    expect(state.ball.lastTouch).toBe(5)
    expect(state.ball.vx).toBeGreaterThan(0)
    expect(state.events).toEqual([
      expect.objectContaining({ type: 'tackle', player: 5, won: true }),
    ])
    expect(state.foul.by).toBe(-1)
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

  it('leaves a sent-off player out: they neither tackle nor are fouled', () => {
    const state = scene(5, 0, 0, 0, 0.12)
    Object.assign(state.players[14]!, { x: 1.5, y: 0, sentOff: true })
    state.players[5]!.tackleAsked = true
    run(state, 6)
    expect(state.foul.by).toBe(-1)
    const off = scene(0.5, 0, 0, 0)
    Object.assign(off.players[5]!, { sentOff: true, tackleAsked: true })
    run(off, 1)
    expect(off.players[5]!.tackleTicks).toBe(0)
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
