import { describe, expect, it } from 'vitest'
import { FORMATIONS } from '@aftertouch/contract'
import { TACTIC_KEYS, tacticBanner, tacticLabel } from './tactics.ts'

describe('the tactic keys (ADR-0021)', () => {
  it('has ten, from the most attacking to the most defensive, each a formation the manager has', () => {
    expect(TACTIC_KEYS).toHaveLength(10)
    for (const [i, key] of TACTIC_KEYS.entries()) {
      expect(key.formation in FORMATIONS).toBe(true)
      if (i > 0) expect(key.tactic).toBeLessThan(TACTIC_KEYS[i - 1]!.tactic)
    }
  })

  it('names a team’s tactic by its key number, formation and name, or by its slider when no key matches', () => {
    expect(tacticLabel({ formation: '4-4-2', tactic: 55 })).toBe('5: 4-4-2 Balanced, forward')
    expect(tacticLabel({ formation: '5-4-1', tactic: 0 })).toBe('0: 5-4-1 Park the bus')
    expect(tacticLabel({ formation: '4-4-2', tactic: 50 })).toBe('4-4-2 at 50')
  })

  it('puts the formation and name on the banner, in capitals like PAUSED', () => {
    expect(tacticBanner({ formation: '4-4-2', tactic: 55 })).toBe('4-4-2 BALANCED, FORWARD')
    expect(tacticBanner({ formation: '4-4-2', tactic: 50 })).toBe('4-4-2 AT 50')
  })
})
