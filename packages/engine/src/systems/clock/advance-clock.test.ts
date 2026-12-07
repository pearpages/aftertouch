import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { matchInPlay as createMatch } from '../../testing.ts'
import type { MatchState } from '../../model/state.ts'
import { HALF_TIME_TICKS, MAX_STOPPAGE_MINUTES } from '../../model/tuning/clock.ts'
import { advanceClock } from './advance-clock.ts'

const PER_MINUTE = 160 // halves of 2 real minutes
const HALF = 45 * PER_MINUTE

const match = () => createMatch(aSheet({ halfLengthMinutes: 2 }))
const runClock = (state: MatchState, ticks: number) => {
  for (let t = 0; t < ticks; t++) {
    // The referee runs first in a step: it counts a dead ball down.
    if (state.restart.inTicks > 0) state.restart.inTicks -= 1
    advanceClock(state)
    state.tick += 1
  }
}

describe('advanceClock', () => {
  it('blows for half-time after 45 match minutes, then pauses for the break and changes ends', () => {
    const state = match()
    runClock(state, HALF - 1)
    expect(state.clock).toMatchObject({ half: 1, phase: 'play' })
    runClock(state, 1)
    expect(state.clock).toMatchObject({ half: 2, phase: 'halfTime', halfTick: 0 })
    expect(state.events).toEqual([
      { type: 'halfTime', tick: HALF - 1, at: { minute: 45, stoppage: 0 } },
    ])
    expect(state.restart).toMatchObject({ inTicks: HALF_TIME_TICKS, kind: 'kickoff', side: 'away' })
    runClock(state, HALF_TIME_TICKS)
    expect(state.clock).toMatchObject({ phase: 'play', halfTick: 0 })
  })

  it('blows for full time after the second half, and then stops', () => {
    const state = match()
    runClock(state, 2 * HALF + HALF_TIME_TICKS)
    expect(state.clock.phase).toBe('fullTime')
    expect(state.events.at(-1)).toMatchObject({ type: 'fullTime', at: { minute: 90, stoppage: 0 } })
    const tick = state.clock.halfTick
    runClock(state, 100)
    expect(state.clock.halfTick).toBe(tick)
  })

  it('adds the time the ball rested in the net as stoppage time, rounded up to whole minutes', () => {
    const state = match()
    Object.assign(state.restart, { inTicks: PER_MINUTE + 2, kind: 'kickoff' })
    runClock(state, HALF)
    expect(state.clock).toMatchObject({ half: 1, stoppageMinutes: 2 })
    runClock(state, 2 * PER_MINUTE - 1)
    expect(state.clock.phase).toBe('play')
    runClock(state, 1)
    expect(state.events.at(-1)).toMatchObject({ type: 'halfTime', at: { minute: 45, stoppage: 2 } })
  })

  it('never adds more than 5 minutes', () => {
    const state = match()
    Object.assign(state.restart, { inTicks: 20 * PER_MINUTE, kind: 'kickoff' })
    runClock(state, HALF)
    expect(state.clock.stoppageMinutes).toBe(MAX_STOPPAGE_MINUTES)
  })

  it('does not count a ball out of play as stoppage', () => {
    const state = match()
    Object.assign(state.restart, { inTicks: PER_MINUTE * 3, kind: 'throwIn' })
    runClock(state, HALF)
    expect(state.clock.stoppageMinutes).toBe(0)
  })

  it('counts possession for the side that last touched the live ball', () => {
    const state = match()
    state.ball.lastTouch = 14
    runClock(state, 30)
    state.ball.lastTouch = 2
    runClock(state, 10)
    expect(state.possession).toEqual({ home: 10, away: 30 })
  })
})
