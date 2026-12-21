import { describe, expect, it } from 'vitest'
import { buildReport, createMatch, hashState, step } from '@aftertouch/engine'
import { NONE, record, replay, SHEET, SUB_ON } from './support/recorded-match.ts'

/**
 * P2: a match is its sheet, its seed and its commands. Record one, replay it, and it must end
 * in the same state, bit for bit, with the same report.
 */

describe('a recorded match replays bit for bit (P2)', () => {
  const recorded = record()

  it('records a real match: kicks, shots and goals', () => {
    const types = recorded.state.events.map((e) => e.type)
    expect(types).toContain('shot')
    expect(types).toContain('goal')
    expect(types).toContain('substitution')
    expect(types.at(-1)).toBe('fullTime')
    expect(buildReport(recorded.state).minutesPlayed[SUB_ON]).toBeGreaterThan(0)
  })

  it('ends in the same state and gives the same report when replayed', () => {
    const replayed = replay(recorded.recording)
    expect(hashState(replayed)).toBe(hashState(recorded.state))
    expect(buildReport(replayed)).toEqual(buildReport(recorded.state))
  })

  it('replays the same from a copy of the state taken mid-match', () => {
    const half = createMatch(SHEET)
    while (half.clock.half === 1) step(half, recorded.recording.get(half.tick) ?? NONE)
    const resumed = replay(recorded.recording, structuredClone(half))
    expect(hashState(resumed)).toBe(hashState(recorded.state))
  })

  it('gives the same hash on every machine and every run', () => {
    // A known match's fingerprint. If you changed how the engine plays on purpose (physics,
    // rules, tuning), this changes too: run the test, check the new report looks right, and
    // paste the new hash. If you did not, the engine stopped being deterministic.
    expect({ hash: hashState(recorded.state), report: buildReport(recorded.state).score }).toEqual({
      hash: 'd4771288',
      report: { home: 0, away: 5 },
    })
  })
})
