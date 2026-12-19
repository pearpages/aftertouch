import { describe, expect, it } from 'vitest'
import { FORMATIONS, POSITIONS, type Formation } from '@aftertouch/contract'
import { aSheet, aTeam } from '@aftertouch/contract/testing'
import { matchInPlay } from '../testing.ts'
import { formationLines } from './formation.ts'
import { changeTactic } from './tactic.ts'
import type { MatchState, PlayerBody } from './state.ts'

const homeOutfield = (state: MatchState): PlayerBody[] =>
  state.players.filter((p) => p.side === 'home' && p.position !== 'GK')

/** How far up the pitch a home player stands at kickoff: home attacks +y. */
const upField = (p: PlayerBody): number => p.kickoffY

/** The distinct depths the home midfielders line up at, deepest first. */
const midfieldLines = (state: MatchState): number[] =>
  [
    ...new Set(
      homeOutfield(state)
        .filter((p) => p.position === 'MF')
        .map(upField),
    ),
  ].sort((a, b) => a - b)

describe('formation lines (ADR-0029)', () => {
  it('lines a 4-2-3-1 up with two holding midfielders behind three further up', () => {
    const sheet = aSheet({ version: 3, home: aTeam({ formation: '4-2-3-1' }) })
    const state = matchInPlay(sheet)
    const mfs = homeOutfield(state).filter((p) => p.position === 'MF')
    const [holding, advanced] = midfieldLines(state)
    expect(midfieldLines(state)).toHaveLength(2)
    expect(mfs.filter((p) => p.kickoffY === holding)).toHaveLength(2)
    expect(mfs.filter((p) => p.kickoffY === advanced)).toHaveLength(3)
    // Between the back four and the lone forward.
    const df = homeOutfield(state).find((p) => p.position === 'DF')!
    const fw = homeOutfield(state).find((p) => p.position === 'FW')!
    expect(upField(df)).toBeLessThan(holding!)
    expect(advanced!).toBeLessThan(upField(fw))
  })

  it('keeps one midfield line in every other formation', () => {
    const state = matchInPlay(aSheet({ home: aTeam({ formation: '4-5-1' }) }))
    expect(midfieldLines(state)).toHaveLength(1)
  })

  it('re-forms a 4-4-2 into a 4-2-3-1 with its deepest, most central players holding', () => {
    const state = matchInPlay(aSheet())
    const centralMidfielders = homeOutfield(state)
      .filter((p) => p.position === 'MF')
      .sort((a, b) => Math.abs(a.kickoffX) - Math.abs(b.kickoffX))
      .slice(0, 2)
    changeTactic(state, 'home', '4-2-3-1', 60)
    const [holding, advanced] = midfieldLines(state)
    expect(centralMidfielders.map((p) => p.kickoffY)).toEqual([holding, holding])
    const line = homeOutfield(state).filter((p) => p.position === 'MF' && p.kickoffY === advanced)
    expect(line).toHaveLength(3)
    expect(homeOutfield(state).filter((p) => p.position === 'FW')).toHaveLength(1)
  })

  it('sends nobody across the pitch: each line keeps its order from touchline to touchline', () => {
    const state = matchInPlay(aSheet())
    const before = new Map(homeOutfield(state).map((p) => [p, p.kickoffX]))
    changeTactic(state, 'home', '4-2-3-1', 60)
    const lines = new Set(homeOutfield(state).map(upField))
    for (const y of lines) {
      const line = homeOutfield(state)
        .filter((p) => p.kickoffY === y)
        .sort((a, b) => a.kickoffX - b.kickoffX)
      for (let k = 1; k < line.length; k++) {
        expect(before.get(line[k - 1]!)!).toBeLessThanOrEqual(before.get(line[k]!)!)
      }
    }
  })

  it('re-forms a 4-2-3-1 onto the new places, not off by its split midfield', () => {
    const state = matchInPlay(aSheet({ version: 3, home: aTeam({ formation: '4-2-3-1' }) }))
    changeTactic(state, 'home', '4-4-2', 50)
    const fresh = matchInPlay(aSheet())
    const ys = (s: MatchState) =>
      homeOutfield(s)
        .map(upField)
        .sort((a, b) => a - b)
    expect(ys(state)).toEqual(ys(fresh))
  })
})

describe('formation lines', () => {
  it("hold exactly each formation's players per position, the deeper line first", () => {
    for (const formation of Object.keys(FORMATIONS) as Formation[]) {
      const lines = formationLines(formation)
      for (const position of POSITIONS) {
        const ofPosition = lines.filter((l) => l.position === position)
        const players = ofPosition.reduce((sum, l) => sum + l.count, 0)
        expect(players, `${formation} ${position}`).toBe(FORMATIONS[formation][position])
        const depths = ofPosition.map((l) => l.depth)
        expect(depths, `${formation} ${position}`).toEqual([...depths].sort((a, b) => b - a))
      }
    }
  })
})
