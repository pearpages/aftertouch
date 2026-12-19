import { describe, expect, it } from 'vitest'
import { aPlayer, aSheet, aTeam } from '@aftertouch/contract/testing'
import { createMatch, step } from '@aftertouch/engine'
import type { MatchSheet } from '@aftertouch/contract'
import { TACTIC_KEYS } from '../input/tactics.ts'
import {
  BENCH_CHARS,
  BENCH_LINES,
  LINEUP_NAME_CHARS,
  kickoffState,
  lineups as lineupsOf,
  numberColourOn,
} from './lineup.ts'

const lineups = (sheet: MatchSheet) => lineupsOf(sheet, createMatch(sheet))

describe('the starting line-ups', () => {
  const sheet = aSheet({ away: aTeam({ id: 'away', name: 'Away', formation: '4-3-3' }) })

  it('lists the eleven starters by line, naming each line once', () => {
    const { home } = lineups(sheet)
    expect(home.name).toBe('Home')
    expect(home.formation).toBe('4-4-2')
    // The sheet's 4-4-2 at 50 is key 6's.
    expect(home.tacticName).toBe('Balanced')
    expect(home.rows).toHaveLength(11)
    expect(home.rows[0]).toEqual({ position: 'GK', number: '1', name: 'GK 1' })
    expect(home.rows.map((r) => r.position)).toEqual([
      'GK',
      'DF',
      '',
      '',
      '',
      'MF',
      '',
      '',
      '',
      'FW',
      '',
    ])
  })

  it('puts the home side in the left half and the away side in the right, by line', () => {
    const { home, away } = lineups(sheet)
    expect(home.shirts.every((s) => s.x > 0 && s.x < 0.5)).toBe(true)
    expect(away.shirts.every((s) => s.x > 0.5 && s.x < 1)).toBe(true)
    // The keeper deepest, the forwards nearest halfway.
    expect(home.shirts[0]!.x).toBeLessThan(home.shirts[1]!.x)
    expect(home.shirts[10]!.x).toBeGreaterThan(home.shirts[5]!.x)
    expect(away.shirts[0]!.x).toBeGreaterThan(away.shirts[10]!.x)
    // A line spreads evenly across the pitch: three forwards at a quarter, half, three quarters.
    expect(away.shirts.slice(8).map((s) => s.y)).toEqual([0.25, 0.5, 0.75])
  })

  it('shows a 4-2-3-1 in four lines: the holding pair behind the three further up', () => {
    const { home } = lineups(aSheet({ version: 3, home: aTeam({ formation: '4-2-3-1' }) }))
    expect(home.rows.map((r) => r.position)).toEqual([
      'GK',
      'DF',
      '',
      '',
      '',
      'MF',
      '',
      'MF',
      '',
      '',
      'FW',
    ])
    const across = home.shirts.map((s) => s.x)
    // Back four, holding pair, three further up, the forward: each line further up than the last.
    expect(across[1]!).toBeLessThan(across[5]!)
    expect(across[5]!).toBeLessThan(across[7]!)
    expect(across[7]!).toBeLessThan(across[10]!)
    expect(home.shirts.slice(5, 7).map((s) => s.y)).toEqual([1 / 3, 2 / 3])
  })

  it('cuts a long name to fit its row', () => {
    const starters = aTeam().starters.map((p, i) =>
      i === 0 ? { ...p, name: 'Bartomeu Fontanals' } : p,
    )
    const { home } = lineups(aSheet({ home: aTeam({ starters }) }))
    expect(home.rows[0]!.name).toHaveLength(LINEUP_NAME_CHARS)
    expect(home.rows[0]!.name.endsWith('.')).toBe(true)
  })

  it('wraps the bench and folds what does not fit into a count', () => {
    expect(lineups(sheet).home.bench).toEqual([
      '12 Sub 1  13 Sub 2  14 Sub 3',
      '15 Sub 4  16 Sub 5',
    ])
    const bench = Array.from({ length: 12 }, (_, i) =>
      aPlayer({ id: `b${i}`, name: `Substitute ${i}`, shirtNumber: 12 + i }),
    )
    const lines = lineups(aSheet({ home: aTeam({ bench }) })).home.bench
    expect(lines).toHaveLength(BENCH_LINES)
    expect(lines.every((l) => l.length <= BENCH_CHARS)).toBe(true)
    const shown = lines
      .join('  ')
      .split('  ')
      .filter((e) => !e.startsWith('+')).length
    expect(lines.at(-1)).toMatch(new RegExp(`\\+${12 - shown}$`))
    expect(lineups(aSheet({ home: aTeam({ bench: [] }) })).home.bench).toEqual(['None'])
  })

  it('shows the tactic a number key picks before kickoff, played the way the engine plays it', () => {
    const attacking = TACTIC_KEYS[2]! // key 3: 4-3-3 Attacking
    const { home, away } = lineupsOf(sheet, kickoffState(sheet, 'home', attacking))
    expect(home.formation).toBe('4-3-3')
    expect(home.tacticName).toBe('Attacking')
    expect(home.rows.filter((r) => r.position !== '').map((r) => r.position)).toEqual([
      'GK',
      'DF',
      'MF',
      'FW',
    ])
    // Three midfielders and three forwards: each line has a player a quarter of the way down.
    expect(home.shirts.filter((s) => s.y === 0.25)).toHaveLength(2)
    expect(new Set(home.rows.map((r) => r.number)).size).toBe(11)
    expect(away.formation).toBe('4-3-3') // the away side's own, untouched
    expect(lineupsOf(sheet, kickoffState(sheet, 'home', null)).home.formation).toBe('4-4-2')
  })

  it('writes the number dark on a light shirt and light on a dark one', () => {
    expect(numberColourOn('#ffffff')).toBe('#101010')
    expect(numberColourOn('#ffeb3b')).toBe('#101010')
    expect(numberColourOn('#1565c0')).toBe('#e8f5e9')
  })
})

describe('the line-ups after a substitution (#171)', () => {
  it('lists the newcomer in the slot and leaves them off the bench', () => {
    const sheet = aSheet()
    const state = createMatch(sheet)
    step(state, [{ type: 'substitute', off: 10, on: 'home-sub-4' }])
    const { home } = lineupsOf(sheet, state)
    expect(home.rows.map((r) => r.name)).toContain('Sub 5')
    expect(home.rows.map((r) => r.name)).not.toContain('FW 11')
    expect(home.bench.join(' ')).not.toContain('Sub 5')
    expect(home.bench.join(' ')).toContain('Sub 4')
  })
})
