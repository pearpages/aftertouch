import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { matchInPlay as createMatch } from '../../testing.ts'
import { matchMinute } from '../../model/clock.ts'
import { emit } from '../../model/events.ts'
import { buildReport } from '../../model/report.ts'
import type { MatchState } from '../../model/state.ts'
import { HALF_TIME_TICKS, LONG_WAIT_TICKS, MAX_STOPPAGE_MINUTES } from '../../model/tuning/clock.ts'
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

/** Logs a stoppage as the referee or the physics would; the clock reads only its type. */
const stop = (state: MatchState, type: 'goal' | 'foul' | 'yellowCard' | 'penalty' | 'shot') =>
  state.events.push({ type, tick: state.tick, at: { minute: 1, stoppage: 0 } } as never)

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

  it('adds each stoppage in the event log, rounded up to whole minutes, and announces it at 45', () => {
    const state = match()
    // 2 goals (90 s) + 3 fouls (45 s) + a yellow card (30 s) = 165 s, so +3.
    for (const type of ['goal', 'goal', 'foul', 'foul', 'foul', 'yellowCard', 'shot'] as const) {
      stop(state, type)
    }
    runClock(state, HALF)
    expect(state.clock).toMatchObject({ half: 1, stoppageMinutes: 3 })
    expect(state.events.at(-1)).toEqual({
      type: 'stoppageTime',
      tick: HALF - 1,
      at: { minute: 45, stoppage: 0 },
      minutes: 3,
    })
    runClock(state, 3 * PER_MINUTE - 1)
    expect(state.clock.phase).toBe('play')
    runClock(state, 1)
    expect(state.events.at(-1)).toMatchObject({ type: 'halfTime', at: { minute: 45, stoppage: 3 } })
  })

  it('gives the same stoppage minutes whatever the halves real length', () => {
    for (const halfLengthMinutes of [2, 3, 4] as const) {
      const state = createMatch(aSheet({ halfLengthMinutes }))
      stop(state, 'goal')
      stop(state, 'penalty')
      runClock(state, state.clock.halfTicks)
      expect(state.clock.stoppageMinutes).toBe(2)
    }
  })

  it('announces nothing and plays no stoppage time when nothing stopped play', () => {
    const state = match()
    runClock(state, HALF)
    expect(state.events.map((e) => e.type)).toEqual(['halfTime'])
  })

  it('never adds more than 5 minutes', () => {
    const state = match()
    for (let i = 0; i < 10; i++) stop(state, 'goal')
    runClock(state, HALF)
    expect(state.clock.stoppageMinutes).toBe(MAX_STOPPAGE_MINUTES)
  })

  it('adds a restart that waits longer than 3 s, beyond those 3 s', () => {
    const state = match()
    Object.assign(state.restart, { waiting: true, kind: 'freeKick', waitedTicks: 0 })
    for (let t = 0; t < LONG_WAIT_TICKS + PER_MINUTE / 4; t++) {
      state.restart.waitedTicks += 1
      advanceClock(state)
    }
    state.restart.waiting = false
    runClock(state, HALF - state.clock.halfTick)
    expect(state.clock.longWaitTicks).toBe(PER_MINUTE / 4)
    expect(state.clock.stoppageMinutes).toBe(1)
  })

  it('does not count a ball out of play as stoppage', () => {
    const state = match()
    Object.assign(state.restart, { inTicks: PER_MINUTE * 3, kind: 'throwIn' })
    runClock(state, HALF)
    expect(state.clock.stoppageMinutes).toBe(0)
  })

  it('counts each half on its own, and nothing that stops play in stoppage time', () => {
    const state = match()
    stop(state, 'goal')
    runClock(state, HALF + 10)
    stop(state, 'goal')
    stop(state, 'goal')
    runClock(state, PER_MINUTE + HALF_TIME_TICKS)
    expect(state.clock).toMatchObject({ half: 2, phase: 'play', stoppageMinutes: 0 })
    runClock(state, HALF)
    expect(state.clock.stoppageMinutes).toBe(0)
  })

  it('dates a goal in stoppage time as 45+2 and 90+3 in the report', () => {
    const state = match()
    const goalNow = () =>
      emit(state, {
        type: 'goal',
        tick: state.tick,
        at: matchMinute(state),
        side: 'home',
        scorer: 9,
        ownGoal: false,
        penalty: false,
      })
    for (let i = 0; i < 12; i++) stop(state, 'foul') // 180 s: +3
    runClock(state, HALF + PER_MINUTE + PER_MINUTE / 2)
    goalNow()
    runClock(state, 2 * PER_MINUTE + HALF_TIME_TICKS)
    for (let i = 0; i < 12; i++) stop(state, 'foul')
    runClock(state, HALF + 2 * PER_MINUTE + 1)
    goalNow()
    runClock(state, PER_MINUTE)
    expect(state.clock.phase).toBe('fullTime')
    const goals = buildReport(state).events.filter((e) => e.type === 'goal')
    expect(goals).toHaveLength(2)
    expect(goals[0]?.at).toEqual({ minute: 45, stoppage: 2 })
    expect(goals[1]?.at).toEqual({ minute: 90, stoppage: 3 })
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
