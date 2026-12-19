import { describe, expect, it } from 'vitest'
import { validateSheet } from './validate-sheet.ts'
import { aPlayer, aSheet, aTeam } from './testing.ts'
import type { SheetError } from './validate-sheet.ts'

/** Runs the sheet through JSON, as it arrives from the manager, and returns the errors. */
const errorsOf = (input: unknown): readonly SheetError[] => {
  const result = validateSheet(JSON.parse(JSON.stringify(input)))
  return result.ok ? [] : result.errors
}

const pathsOf = (input: unknown): string[] => errorsOf(input).map((e) => e.path)

/** A sheet as loose JSON, so a test can break it in ways the types forbid. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type LooseSheet = any

/** Deep-copies a sheet and lets the test break one thing in it. */
const breaking = (change: (sheet: LooseSheet) => void): unknown => {
  const sheet = JSON.parse(JSON.stringify(aSheet()))
  change(sheet)
  return sheet
}

describe('validateSheet', () => {
  it('accepts a valid sheet and returns it typed', () => {
    const sheet = aSheet()
    const result = validateSheet(sheet)
    expect(result).toEqual({ ok: true, value: sheet })
  })

  it('accepts every formation the manager offers, with the starters it implies', () => {
    for (const formation of [
      '4-4-2',
      '4-3-3',
      '5-3-2',
      '3-5-2',
      '4-5-1',
      '5-4-1',
      '3-4-3',
      '4-2-4',
    ] as const) {
      expect(errorsOf(aSheet({ home: aTeam({ formation }) }))).toEqual([])
    }
  })

  it('refuses something that is not a sheet at all, saying what it expected', () => {
    expect(errorsOf(null)).toEqual([
      { path: '', message: 'must be a match sheet object, got null' },
    ])
    expect(pathsOf('a string')).toEqual([''])
  })

  describe('the contract version', () => {
    it('refuses a version this Aftertouch does not support, and says what to do', () => {
      const errors = errorsOf(aSheet({ version: 4 as 3 }))
      expect(errors).toHaveLength(1)
      expect(errors[0]?.path).toBe('version')
      expect(errors[0]?.message).toContain('version 4')
      expect(errors[0]?.message).toContain('supports 1 or 2 or 3')
    })

    it('still accepts version 1 and 2 sheets, which have no 4-2-3-1 (and version 1 no stripes)', () => {
      expect(errorsOf(aSheet({ version: 1 }))).toEqual([])
      expect(errorsOf(aSheet({ version: 2 }))).toEqual([])
    })

    it('checks the version before anything else, so a newer sheet is not reported field by field', () => {
      const newer = breaking((s) => {
        s.version = 4
        s.home.starters = []
        s.seed = -1
      })
      expect(pathsOf(newer)).toEqual(['version'])
    })
  })

  describe('the match settings', () => {
    it('needs a 32-bit unsigned integer seed', () => {
      expect(pathsOf(aSheet({ seed: -1 }))).toEqual(['seed'])
      expect(pathsOf(aSheet({ seed: 2 ** 32 }))).toEqual(['seed'])
      expect(pathsOf(aSheet({ seed: 1.5 }))).toEqual(['seed'])
      expect(pathsOf(aSheet({ seed: 2 ** 32 - 1 }))).toEqual([])
    })

    it('allows halves of 2, 3 or 4 minutes only', () => {
      expect(pathsOf(aSheet({ halfLengthMinutes: 5 as 3 }))).toEqual(['halfLengthMinutes'])
      for (const halfLengthMinutes of [2, 3, 4] as const) {
        expect(pathsOf(aSheet({ halfLengthMinutes }))).toEqual([])
      }
    })

    it('needs needsWinner to be a boolean', () => {
      expect(pathsOf(breaking((s) => (s.needsWinner = 'yes')))).toEqual(['needsWinner'])
    })

    it('lets the human play home, away or neither', () => {
      expect(pathsOf(aSheet({ humanSide: 'both' as 'home' }))).toEqual(['humanSide'])
      for (const humanSide of ['home', 'away', 'none'] as const) {
        expect(pathsOf(aSheet({ humanSide }))).toEqual([])
      }
    })
  })

  describe('a team', () => {
    it('needs an id and a name', () => {
      expect(pathsOf(aSheet({ home: aTeam({ id: '' }) }))).toContain('home.id')
      expect(pathsOf(aSheet({ away: aTeam({ id: 'away-team', name: '  ' }) }))).toEqual([
        'away.name',
      ])
    })

    it('needs kit colours as #rrggbb', () => {
      const sheet = aSheet({ home: aTeam({ kit: { shirt: 'red', shorts: '#FFFFFF' } }) })
      expect(pathsOf(sheet)).toEqual(['home.kit.shirt'])
    })

    it('takes an optional stripes colour, as #rrggbb', () => {
      const striped = { shirt: '#9b1c3c', shorts: '#1d3f8f', stripes: '#1d3f8f' }
      expect(errorsOf(aSheet({ home: aTeam({ kit: striped }) }))).toEqual([])
      const bad = { ...striped, stripes: 'blue' }
      expect(pathsOf(aSheet({ home: aTeam({ kit: bad }) }))).toEqual(['home.kit.stripes'])
    })

    it('refuses stripes on a version 1 sheet, which had none', () => {
      const striped = { shirt: '#9b1c3c', shorts: '#1d3f8f', stripes: '#1d3f8f' }
      const errors = errorsOf(aSheet({ version: 1, away: aTeam({ id: 'b', kit: striped }) }))
      expect(errors.map((e) => e.path)).toEqual(['away.kit.stripes'])
      expect(errors[0]?.message).toContain('version 2')
    })

    it('plays one of the manager’s formations', () => {
      expect(pathsOf(breaking((s) => (s.home.formation = '4-1-4-1')))).toEqual(['home.formation'])
    })

    it('takes a 4-2-3-1 on a version 3 sheet: four defenders, five midfielders, one forward', () => {
      const sheet = aSheet({ version: 3, away: aTeam({ id: 'b', formation: '4-2-3-1' }) })
      expect(errorsOf(sheet)).toEqual([])
    })

    it('refuses a 4-2-3-1 on a version 1 or 2 sheet, and says to send version 3', () => {
      for (const version of [1, 2] as const) {
        const sheet = aSheet({ version, home: aTeam({ formation: '4-2-3-1' }) })
        const errors = errorsOf(sheet)
        expect(errors.map((e) => e.path)).toEqual(['home.formation'])
        expect(errors[0]?.message).toContain('version 3')
      }
    })

    it('needs the tactic slider as an integer from 0 to 100', () => {
      expect(pathsOf(aSheet({ home: aTeam({ tactic: 101 }) }))).toEqual(['home.tactic'])
      expect(pathsOf(aSheet({ home: aTeam({ tactic: 49.5 }) }))).toEqual(['home.tactic'])
      expect(pathsOf(aSheet({ home: aTeam({ tactic: 0 }) }))).toEqual([])
    })

    it('fields exactly eleven starters', () => {
      const ten = breaking((s) => s.home.starters.pop())
      expect(errorsOf(ten)).toContainEqual({
        path: 'home.starters',
        message: 'must have exactly 11 starters, got 10',
      })
    })

    it('fields the starters its formation implies: one keeper and the right banks', () => {
      const twoKeepers = breaking((s) => (s.home.starters[1].position = 'GK'))
      expect(errorsOf(twoKeepers)).toContainEqual({
        path: 'home.starters',
        message: '4-4-2 needs 1 GK, 4 DF, 4 MF, 2 FW; these starters are 2 GK, 3 DF, 4 MF, 2 FW',
      })
    })

    it('has a bench of at most 12', () => {
      const thirteen = Array.from({ length: 13 }, (_, i) =>
        aPlayer({ id: `home-sub-${i}`, shirtNumber: 30 + i }),
      )
      expect(pathsOf(aSheet({ home: aTeam({ bench: thirteen }) }))).toEqual(['home.bench'])
    })

    it('gives each player in it a different shirt number', () => {
      const clash = breaking(
        (s) => (s.home.starters[2].shirtNumber = s.home.starters[1].shirtNumber),
      )
      expect(pathsOf(clash)).toEqual(['home.starters[2].shirtNumber'])
    })
  })

  describe('a player', () => {
    it('needs every attribute as an integer from 1 to 99', () => {
      const sheet = breaking((s) => {
        s.home.starters[3].attributes.pace = 104
        s.away.bench[0].attributes.keeping = 0
        delete s.away.starters[0].attributes.stamina
      })
      expect(errorsOf(sheet)).toEqual([
        {
          path: 'home.starters[3].attributes.pace',
          message: 'must be an integer from 1 to 99, got 104',
        },
        {
          path: 'away.starters[0].attributes.stamina',
          message: 'must be an integer from 1 to 99, got undefined',
        },
        {
          path: 'away.bench[0].attributes.keeping',
          message: 'must be an integer from 1 to 99, got 0',
        },
      ])
    })

    it('needs an id, a name, a shirt number from 1 to 99 and a position', () => {
      const sheet = breaking((s) => {
        const p = s.home.starters[5]
        p.id = ''
        p.name = ''
        p.shirtNumber = 100
        p.position = 'ST'
      })
      expect(pathsOf(sheet)).toEqual([
        'home.starters[5].id',
        'home.starters[5].name',
        'home.starters[5].shirtNumber',
        'home.starters[5].position',
        // An unknown position also breaks the formation's count.
        'home.starters',
      ])
    })
  })

  describe('across the match', () => {
    it('gives every player a different id, because the report keys minutes played by it', () => {
      const clash = breaking((s) => (s.away.starters[4].id = s.home.starters[4].id))
      expect(errorsOf(clash)).toContainEqual({
        path: 'away.starters[4].id',
        message: 'must be unique in the match: home-4 is also at home.starters[4]',
      })
    })

    it('gives the two teams different ids', () => {
      const same = breaking((s) => (s.away.id = s.home.id))
      expect(pathsOf(same)).toEqual(['away.id'])
    })
  })

  it('reports every problem at once, in the order of the sheet', () => {
    const sheet = breaking((s) => {
      s.seed = -1
      s.home.tactic = 200
      s.away.kit.shorts = 'blue'
    })
    expect(pathsOf(sheet)).toEqual(['seed', 'home.tactic', 'away.kit.shorts'])
  })
})
