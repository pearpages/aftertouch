import { describe, expect, it } from 'vitest'
import { CONTRACT_VERSION } from '@aftertouch/contract'
import { aSheet } from '@aftertouch/contract/testing'
import { createMatch } from './create-match.ts'
import { emit } from './events.ts'
import { buildReport } from './report.ts'

const minute = (m: number) => ({ minute: m, stoppage: 0 })

describe('buildReport', () => {
  it('folds the event log into the score, the goals and the shots', () => {
    const state = createMatch(aSheet())
    emit(state, { type: 'shot', tick: 10, at: minute(3), side: 'home', player: 9, onTarget: true })
    emit(state, { type: 'goal', tick: 50, at: minute(3), side: 'home', scorer: 9, ownGoal: false })
    emit(state, {
      type: 'shot',
      tick: 90,
      at: minute(30),
      side: 'away',
      player: 20,
      onTarget: false,
    })
    emit(state, { type: 'goal', tick: 99, at: minute(31), side: 'away', scorer: 3, ownGoal: true })
    emit(state, { type: 'halfTime', tick: 120, at: minute(45) })
    state.clock.phase = 'fullTime'
    const report = buildReport(state)
    expect(report.version).toBe(CONTRACT_VERSION)
    expect(report.score).toEqual({ home: 1, away: 1 })
    expect(report.events).toEqual([
      {
        type: 'goal',
        at: minute(3),
        side: 'home',
        scorer: state.players[9]!.id,
        assist: null,
        ownGoal: false,
        penalty: false,
      },
      {
        type: 'goal',
        at: minute(31),
        side: 'away',
        scorer: state.players[3]!.id,
        assist: null,
        ownGoal: true,
        penalty: false,
      },
    ])
    expect(report.stats.home).toMatchObject({ shots: 1, shotsOnTarget: 1 })
    expect(report.stats.away).toMatchObject({ shots: 1, shotsOnTarget: 0 })
    expect(report.shootout).toBeNull()
    expect(report.simulated).toBe(false)
  })

  it('counts each side’s corners and fouls, and keeps tackles out of the report’s events', () => {
    const state = createMatch(aSheet())
    emit(state, { type: 'corner', tick: 5, at: minute(1), side: 'home' })
    emit(state, { type: 'corner', tick: 9, at: minute(2), side: 'home' })
    emit(state, { type: 'tackle', tick: 20, at: minute(4), player: 14, won: false })
    emit(state, { type: 'foul', tick: 20, at: minute(4), side: 'away', by: 14, on: 5 })
    const report = buildReport(state)
    expect(report.stats.home).toMatchObject({ corners: 2, fouls: 0 })
    expect(report.stats.away).toMatchObject({ corners: 0, fouls: 1 })
    expect(report.events).toEqual([])
  })

  it('splits possession into percents that add up to 100, or 50–50 when nobody touched the ball', () => {
    const state = createMatch(aSheet())
    expect(buildReport(state).stats.home.possession).toBe(50)
    state.possession.home = 2
    state.possession.away = 1
    const { home, away } = buildReport(state).stats
    expect([home.possession, away.possession]).toEqual([67, 33])
  })

  it('gives every starter 90 minutes at full time, and the minutes so far before it', () => {
    const state = createMatch(aSheet())
    Object.assign(state.clock, { half: 2, halfTick: 10 * 240 })
    expect(Object.values(buildReport(state).minutesPlayed)).toEqual(Array(22).fill(55))
    state.clock.phase = 'fullTime'
    const played = buildReport(state).minutesPlayed
    expect(Object.keys(played)).toHaveLength(22)
    expect(played[state.players[0]!.id]).toBe(90)
  })

  it('marks a simulated match', () => {
    expect(buildReport(createMatch(aSheet()), { simulated: true }).simulated).toBe(true)
  })
})
