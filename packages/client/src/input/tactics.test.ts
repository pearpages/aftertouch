import { describe, expect, it } from 'vitest'
import { FORMATIONS } from '@aftertouch/contract'
import { TACTIC_KEYS, tacticBanner, tacticLabel, tacticOfCode } from './tactics.ts'

describe('the tactic keys (ADR-0021, ADR-0029)', () => {
  it('has ten, from the most attacking to the most defensive, each a formation of the contract', () => {
    expect(TACTIC_KEYS).toHaveLength(10)
    for (const [i, key] of TACTIC_KEYS.entries()) {
      expect(key.formation in FORMATIONS).toBe(true)
      if (i > 0) expect(key.tactic).toBeLessThan(TACTIC_KEYS[i - 1]!.tactic)
    }
  })

  it('plays 4-2-3-1 Possession on key 5 and 4-4-2 Balanced on key 6', () => {
    expect(tacticOfCode('Digit5')).toEqual({ formation: '4-2-3-1', tactic: 60, name: 'Possession' })
    expect(tacticOfCode('Digit6')).toEqual({ formation: '4-4-2', tactic: 50, name: 'Balanced' })
  })

  it('names a team’s tactic by its key number, formation and name, or by its slider when no key matches', () => {
    expect(tacticLabel({ formation: '4-2-3-1', tactic: 60 })).toBe('5: 4-2-3-1 Possession')
    expect(tacticLabel({ formation: '5-4-1', tactic: 0 })).toBe('0: 5-4-1 Park the bus')
    expect(tacticLabel({ formation: '4-4-2', tactic: 55 })).toBe('4-4-2 at 55')
  })

  it('puts the formation and name on the banner, in capitals like PAUSED', () => {
    expect(tacticBanner({ formation: '4-2-3-1', tactic: 60 })).toBe('4-2-3-1 POSSESSION')
    expect(tacticBanner({ formation: '4-4-2', tactic: 55 })).toBe('4-4-2 AT 55')
  })
})

describe('tacticOfCode', () => {
  it('gives key 1 the first tactic and key 0 the tenth, and nothing to other keys', () => {
    expect(tacticOfCode('Digit1')).toBe(TACTIC_KEYS[0])
    expect(tacticOfCode('Digit3')?.name).toBe('Attacking')
    expect(tacticOfCode('Digit0')).toBe(TACTIC_KEYS[9])
    expect(tacticOfCode('KeyA')).toBeNull()
  })
})
