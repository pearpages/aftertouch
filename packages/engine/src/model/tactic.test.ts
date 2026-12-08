import { describe, expect, it } from 'vitest'
import { FORMATIONS } from '@aftertouch/contract'
import { aSheet } from '@aftertouch/contract/testing'
import { matchInPlay } from '../testing.ts'
import { buildReport } from './report.ts'
import { attackPushM, blockLineM, changeTactic, pressers } from './tactic.ts'
import { ATTACK_PUSH_M } from './tuning/ai.ts'

const homeOutfield = (state: ReturnType<typeof matchInPlay>) =>
  state.players.filter((p) => p.side === 'home' && p.position !== 'GK')

describe('the tactic slider (ADR-0021)', () => {
  it('moves the line 12 m up at 100 and back at 0, and the push by 4 m', () => {
    expect(blockLineM(50)).toBe(0)
    expect(blockLineM(100)).toBe(12)
    expect(blockLineM(0)).toBe(-12)
    expect(attackPushM(50)).toBe(ATTACK_PUSH_M)
    expect(attackPushM(100)).toBe(ATTACK_PUSH_M + 4)
    expect(attackPushM(0)).toBe(ATTACK_PUSH_M - 4)
  })

  it('presses a rival carrier with more players the more attacking it is', () => {
    expect(pressers(50, 80, false)).toBe(1)
    expect(pressers(70, 80, true)).toBe(2)
    expect(pressers(70, 30, false)).toBe(1) // below 80, the second presses in their half only
    expect(pressers(80, 30, false)).toBe(2)
    expect(pressers(90, 80, true)).toBe(3)
    expect(pressers(100, 30, false)).toBe(3)
  })

  it('waits below 50 until the carrier comes within its zone of our goal', () => {
    expect(pressers(0, 26, false)).toBe(0)
    expect(pressers(0, 24, false)).toBe(1)
    expect(pressers(45, 51, false)).toBe(0)
    expect(pressers(45, 49, false)).toBe(1)
  })
})

describe('changeTactic', () => {
  it('sets the team, re-forms it in the new banks and reports the change', () => {
    const state = matchInPlay(aSheet())
    changeTactic(state, 'home', '3-5-2', 70)
    expect(state.teams.home).toEqual({ formation: '3-5-2', tactic: 70 })
    const count = (pos: string) => homeOutfield(state).filter((p) => p.position === pos).length
    expect([count('DF'), count('MF'), count('FW')]).toEqual([
      FORMATIONS['3-5-2'].DF,
      FORMATIONS['3-5-2'].MF,
      FORMATIONS['3-5-2'].FW,
    ])
    const report = buildReport(state)
    expect(report.events).toContainEqual(
      expect.objectContaining({
        type: 'tacticChange',
        side: 'home',
        formation: '3-5-2',
        tactic: 70,
      }),
    )
  })

  it('keeps everyone in their bank, ordered across the pitch, and the keeper in goal', () => {
    const state = matchInPlay(aSheet())
    const keeper = state.players.find((p) => p.side === 'home' && p.position === 'GK')!
    const before = { x: keeper.kickoffX, y: keeper.kickoffY }
    changeTactic(state, 'home', '5-4-1', 10)
    expect({ x: keeper.kickoffX, y: keeper.kickoffY }).toEqual(before)
    const dfs = homeOutfield(state).filter((p) => p.position === 'DF')
    expect(dfs).toHaveLength(5)
    // Each bank stands on one line, deeper than the next.
    expect(new Set(dfs.map((p) => p.kickoffY)).size).toBe(1)
    const fw = homeOutfield(state).find((p) => p.position === 'FW')!
    expect(fw.kickoffY).toBeGreaterThan(dfs[0]!.kickoffY)
  })

  it('sends nobody across the pitch: each bank keeps its order from touchline to touchline', () => {
    const state = matchInPlay(aSheet())
    const before = new Map(homeOutfield(state).map((p) => [p, p.kickoffX]))
    changeTactic(state, 'home', '5-4-1', 10)
    for (const bank of ['DF', 'MF', 'FW']) {
      const players = homeOutfield(state).filter((p) => p.position === bank)
      const byNew = [...players].sort((a, b) => a.kickoffX - b.kickoffX)
      for (let k = 1; k < byNew.length; k++) {
        expect(before.get(byNew[k - 1]!)!).toBeLessThanOrEqual(before.get(byNew[k]!)!)
      }
    }
    // The fifth defender is a central midfielder, not one from a wing.
    const df = homeOutfield(state).filter((p) => p.position === 'DF')
    expect(df.every((p) => Math.abs(before.get(p)!) < 17)).toBe(true)
  })

  it('keeps the team as far up the pitch as it stood, as a scenario lays it out', () => {
    const state = matchInPlay(aSheet())
    for (const p of homeOutfield(state)) p.kickoffY += 10
    changeTactic(state, 'home', '4-3-3', 80)
    const fresh = matchInPlay(aSheet())
    changeTactic(fresh, 'home', '4-3-3', 80)
    const ys = (s: typeof state) => homeOutfield(s).map((p) => p.kickoffY)
    expect(ys(state)).toEqual(ys(fresh).map((y) => y + 10))
  })

  it('does nothing when nothing changes, and only the slider when the formation stays', () => {
    const state = matchInPlay(aSheet())
    const { formation, tactic } = state.teams.away
    const spots = state.players.map((p) => [p.kickoffX, p.kickoffY])
    changeTactic(state, 'away', formation, tactic)
    expect(buildReport(state).events.filter((e) => e.type === 'tacticChange')).toEqual([])
    changeTactic(state, 'away', formation, 0)
    expect(state.teams.away.tactic).toBe(0)
    expect(state.players.map((p) => [p.kickoffX, p.kickoffY])).toEqual(spots)
  })

  it("refuses a formation the manager doesn't have and a slider outside 0–100", () => {
    const state = matchInPlay(aSheet())
    expect(() => changeTactic(state, 'home', '2-3-5' as never, 50)).toThrow(/formation/)
    expect(() => changeTactic(state, 'home', '4-4-2', 101)).toThrow(/0 to 100/)
    expect(() => changeTactic(state, 'home', '4-4-2', 4.5)).toThrow(/0 to 100/)
  })
})
