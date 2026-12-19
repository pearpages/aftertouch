import { describe, expect, it } from 'vitest'
import { CONTRACT_VERSION } from '@aftertouch/contract'
import { aSheet } from '@aftertouch/contract/testing'
import { createMatch } from './create-match.ts'
import { emit } from './events.ts'
import { buildReport } from './report.ts'
import type { MatchState } from './state.ts'
import { substitute } from './substitute.ts'

const minute = (m: number) => ({ minute: m, stoppage: 0 })

describe('buildReport', () => {
  it('folds the event log into the score, the goals and the shots', () => {
    const state = createMatch(aSheet())
    emit(state, { type: 'shot', tick: 10, at: minute(3), side: 'home', player: 9, onTarget: true })
    emit(state, {
      type: 'goal',
      tick: 50,
      at: minute(3),
      side: 'home',
      scorer: 9,
      ownGoal: false,
      penalty: false,
    })
    emit(state, {
      type: 'shot',
      tick: 90,
      at: minute(30),
      side: 'away',
      player: 20,
      onTarget: false,
    })
    emit(state, {
      type: 'goal',
      tick: 99,
      at: minute(31),
      side: 'away',
      scorer: 3,
      ownGoal: true,
      penalty: false,
    })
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

  it('reports both cards of a second yellow, and the minutes until the red (#17)', () => {
    const state = createMatch(aSheet())
    emit(state, { type: 'yellowCard', tick: 5, at: minute(20), side: 'home', player: 4 })
    emit(state, { type: 'yellowCard', tick: 9, at: minute(61), side: 'home', player: 4 })
    emit(state, {
      type: 'redCard',
      tick: 9,
      at: minute(61),
      side: 'home',
      player: 4,
      secondYellow: true,
    })
    emit(state, {
      type: 'goal',
      tick: 20,
      at: minute(70),
      side: 'away',
      scorer: 15,
      ownGoal: false,
      penalty: true,
    })
    state.clock.phase = 'fullTime'
    const report = buildReport(state)
    const id = state.players[4]!.id
    expect(report.events).toMatchObject([
      { type: 'yellowCard', at: minute(20), side: 'home', player: id },
      { type: 'yellowCard', at: minute(61), side: 'home', player: id },
      { type: 'redCard', at: minute(61), side: 'home', player: id, secondYellow: true },
      { type: 'goal', side: 'away', penalty: true },
    ])
    expect(report.minutesPlayed[id]).toBe(61)
    expect(report.minutesPlayed[state.players[5]!.id]).toBe(90)
  })

  describe('with substitutions', () => {
    /** Moves the clock to `m` minutes into the match (aSheet: 240 ticks a match minute). */
    const at = (state: MatchState, m: number) => {
      Object.assign(
        state.clock,
        m < 45 ? { half: 1, halfTick: m * 240 } : { half: 2, halfTick: (m - 45) * 240 },
      )
    }
    const goal = (state: MatchState, scorer: number) =>
      emit(state, {
        type: 'goal',
        tick: state.tick,
        at: minute(1),
        side: 'home',
        scorer,
        ownGoal: false,
        penalty: false,
      })

    it('reports the sub, and splits the minutes between the player who left and the one who came on', () => {
      const state = createMatch(aSheet())
      const off = state.players[9]!.id
      at(state, 60)
      substitute(state, 9, 'home-sub-4')
      const minuteOff = state.events.at(-1)!.at
      state.clock.phase = 'fullTime'
      const report = buildReport(state)
      expect(report.events).toEqual([
        { type: 'substitution', at: minuteOff, side: 'home', off, on: 'home-sub-4' },
      ])
      expect(report.minutesPlayed[off]).toBe(minuteOff.minute)
      expect(report.minutesPlayed['home-sub-4']).toBe(90 - minuteOff.minute)
      expect(Object.keys(report.minutesPlayed)).toHaveLength(23)
      expect(report.minutesPlayed['home-sub-3']).toBeUndefined()
    })

    it('credits a goal to whoever was in the slot when it was scored', () => {
      const state = createMatch(aSheet())
      const first = state.players[9]!.id
      goal(state, 9)
      at(state, 50)
      substitute(state, 9, 'home-sub-4')
      goal(state, 9)
      const scorers = buildReport(state).events.flatMap((e) =>
        e.type === 'goal' ? [e.scorer] : [],
      )
      expect(scorers).toEqual([first, 'home-sub-4'])
    })

    it('counts a newcomer’s minutes until they are taken off or sent off', () => {
      const state = createMatch(aSheet())
      at(state, 30)
      substitute(state, 9, 'home-sub-4')
      substitute(state, 8, 'home-sub-3')
      const on = state.events.at(-1)!.at.minute
      at(state, 70)
      substitute(state, 9, 'home-sub-2')
      const off = state.events.at(-1)!.at.minute
      emit(state, {
        type: 'redCard',
        tick: state.tick,
        at: minute(80),
        side: 'home',
        player: 8,
        secondYellow: false,
      })
      state.clock.phase = 'fullTime'
      const played = buildReport(state).minutesPlayed
      expect(played['home-sub-4']).toBe(off - on)
      expect(played['home-sub-3']).toBe(80 - on)
      expect(played['home-sub-2']).toBe(90 - off)
    })
  })
})
