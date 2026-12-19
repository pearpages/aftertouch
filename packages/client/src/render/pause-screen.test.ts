import { describe, expect, it } from 'vitest'
import type { MatchEvent, MatchReport } from '@aftertouch/contract'
import { aSheet } from '@aftertouch/contract/testing'
import { buildReport, createMatch } from '@aftertouch/engine'
import { KEY_BINDINGS, PAUSE_COLUMN_CHARS, WATCH_BINDINGS, pauseScreen } from './pause-screen.ts'

const sheet = aSheet()
const goal = (minute: number, scorer: string, side: 'home' | 'away'): MatchEvent => ({
  type: 'goal',
  at: { minute, stoppage: 0 },
  side,
  scorer,
  assist: null,
  ownGoal: false,
  penalty: false,
})
const withGoals = (...goals: MatchEvent[]): MatchReport => {
  const report = buildReport(createMatch(sheet))
  return { ...report, events: [...report.events, ...goals] }
}

describe('the pause screen', () => {
  it('sums up the match as the report does at full time: score, goals, shots, on target, possession', () => {
    const report = withGoals(goal(12, 'home-9', 'home'))
    const { summary } = pauseScreen({ ...report, score: { home: 1, away: 0 } }, sheet)
    expect(summary[0]).toBe('Home 1 - 0 Away')
    expect(summary).toContain("12' FW 10, Home")
    expect(summary.some((l) => l.includes('Shots'))).toBe(true)
    expect(summary.some((l) => l.includes('On target'))).toBe(true)
    expect(summary.some((l) => l.includes('Possession'))).toBe(true)
  })

  it('says when there are no goals, and lists only the latest six', () => {
    expect(pauseScreen(withGoals(), sheet).summary).toContain('No goals')
    const many = Array.from({ length: 8 }, (_, i) => goal(i + 1, 'away-9', 'away'))
    const { summary } = pauseScreen(withGoals(...many), sheet)
    expect(summary).toContain('2 earlier goals')
    expect(summary.filter((l) => l.endsWith(', Away'))).toHaveLength(6)
  })

  it('lists every key, and keeps each line within its column', () => {
    const { summary, keys } = pauseScreen(withGoals(goal(3, 'x'.repeat(60), 'home')), sheet)
    expect(keys).toHaveLength(KEY_BINDINGS.length)
    expect(keys[0]).toBe('I J K L  Run')
    for (const line of [...summary, ...keys])
      expect(line.length).toBeLessThanOrEqual(PAUSE_COLUMN_CHARS)
  })

  it('lists Esc and Q to quit only when the host lets the player quit (#126)', () => {
    expect(pauseScreen(withGoals(), sheet).keys.some((k) => k.startsWith('Esc'))).toBe(false)
    const { keys } = pauseScreen(withGoals(), sheet, true)
    expect(keys).toHaveLength(KEY_BINDINGS.length + 1)
    expect(keys.at(-1)).toBe('Esc · Q  Quit to menu')
  })

  it('in watch mode lists only the coach’s keys', () => {
    const { keys } = pauseScreen(withGoals(), sheet, true, true)
    expect(keys).toHaveLength(WATCH_BINDINGS.length + 1)
    expect(keys[0]).toBe('1–0      Tactic')
    expect(keys.some((k) => k.includes('Run'))).toBe(false)
  })
})
