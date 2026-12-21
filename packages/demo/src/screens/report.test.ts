import { describe, expect, it } from 'vitest'
import { CONTRACT_VERSION, type MatchEvent, type MatchReport } from '@aftertouch/contract'
import { aSheet } from '@aftertouch/contract/testing'
import { MAX_GOAL_LINES, leavesReport, opensReplay, reportText } from './report.ts'

const sheet = aSheet()
const scorer = sheet.home.starters[9]!

const goal = (minute: number, side: 'home' | 'away', id: string, ownGoal = false): MatchEvent => ({
  type: 'goal',
  at: { minute, stoppage: minute === 90 ? 2 : 0 },
  side,
  scorer: id,
  assist: null,
  ownGoal,
  penalty: false,
})

const stats = { shots: 9, shotsOnTarget: 4, possession: 55, fouls: 0, corners: 0 }
const report = (...events: MatchEvent[]): MatchReport => ({
  version: CONTRACT_VERSION,
  score: { home: events.filter((e) => e.type === 'goal' && e.side === 'home').length, away: 0 },
  shootout: null,
  events,
  minutesPlayed: {},
  stats: { home: stats, away: { ...stats, shots: 3, shotsOnTarget: 1, possession: 45 } },
  simulated: false,
})

describe('the full-time report on the canvas (#129)', () => {
  it('gives the score, the goals with minute, scorer and team, and the stats', () => {
    const text = reportText(report(goal(12, 'home', scorer.id), goal(90, 'home', 'x', true)), sheet)
    expect(text.score).toBe(`${sheet.home.name} 2 - 0 ${sheet.away.name}`)
    expect(text.goals).toEqual([
      `12' ${scorer.name}, ${sheet.home.name}`,
      `90+2' x (own goal), ${sheet.home.name}`,
    ])
    expect(text.stats).toEqual([
      ['9', 'Shots', '3'],
      ['4', 'On target', '1'],
      ['55%', 'Possession', '45%'],
    ])
  })

  it('says so when nobody scored', () => {
    expect(reportText(report(), sheet).goals).toEqual(['No goals'])
  })

  it('keeps the latest goals and counts the rest, in as many lines', () => {
    const many = Array.from({ length: 9 }, (_, i) => goal(i * 10, 'home', `p${i}`))
    const { goals } = reportText(report(...many), sheet)
    expect(goals).toHaveLength(MAX_GOAL_LINES)
    expect(goals[0]).toBe('4 earlier goals')
    expect(goals.at(-1)).toContain('p8')
  })

  it('cuts a goal line too long for the screen', () => {
    const { goals } = reportText(report(goal(5, 'home', 'x'.repeat(80))), sheet)
    expect(goals[0]!.length).toBeLessThanOrEqual(56)
    expect(goals[0]!.endsWith('...')).toBe(true)
  })

  it('leaves for the menu on Enter, Space or Esc, not on other keys', () => {
    expect(leavesReport('Enter')).toBe(true)
    expect(leavesReport('Space')).toBe(true)
    expect(leavesReport('Escape')).toBe(true)
    expect(leavesReport('KeyF')).toBe(false)
    expect(leavesReport('ArrowDown')).toBe(false)
  })

  it('opens the replay on R, and only on R', () => {
    expect(opensReplay('KeyR')).toBe(true)
    expect(opensReplay('Enter')).toBe(false)
    expect(leavesReport('KeyR')).toBe(false)
  })
})
