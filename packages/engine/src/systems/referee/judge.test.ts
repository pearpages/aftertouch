import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { createMatch } from '../../model/create-match.ts'
import {
  GOAL_AREA_DEPTH_M,
  GOAL_HALF_WIDTH_M,
  PITCH_HALF_LENGTH_M,
  PITCH_HALF_WIDTH_M,
} from '../../model/pitch.ts'
import { AFTER_GOAL_TICKS, AFTER_OUT_TICKS } from '../../model/tuning/referee.ts'
import { judge } from './judge.ts'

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
    for (const state of [ballAt(0, PAST, 2.6), ballAt(GOAL_HALF_WIDTH_M + 0.5, PAST)]) {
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
    expect(state.ball).toMatchObject({ x: 0, y: 0, z: 0, vx: 0, vy: 0, lastTouch: -1 })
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

describe('provisional restarts', () => {
  it('brings the ball back 1 m inside the touchline where it went out, after a pause', () => {
    const state = ballAt(PITCH_HALF_WIDTH_M + 0.3, 12)
    judgeFor(state, AFTER_OUT_TICKS)
    expect(state.ball.x).toBe(PITCH_HALF_WIDTH_M + 0.3)
    judge(state)
    expect(state.ball).toMatchObject({ x: PITCH_HALF_WIDTH_M - 1, y: 12 })
  })

  it('brings the ball back on the goal-area line when it goes over the goal line', () => {
    const state = ballAt(10, -PAST)
    judgeFor(state, AFTER_OUT_TICKS + 1)
    expect(state.ball).toMatchObject({ x: 0, y: -(PITCH_HALF_LENGTH_M - GOAL_AREA_DEPTH_M) })
    expect(state.events).toEqual([])
  })
})
