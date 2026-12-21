import type { EngineEvent } from '@aftertouch/engine'
import { describe, expect, it } from 'vitest'
import { CALL_TICKS, refereeCall } from './calls.ts'

const at = { minute: 10, stoppage: 0 }
const foul = (tick: number, by: number): EngineEvent => ({
  type: 'foul',
  tick,
  at,
  side: 'away',
  by,
  on: 0,
})
const yellow = (tick: number, player: number): EngineEvent => ({
  type: 'yellowCard',
  tick,
  at,
  side: 'away',
  player,
})
const red = (tick: number, player: number): EngineEvent => ({
  type: 'redCard',
  tick,
  at,
  side: 'away',
  player,
  secondYellow: true,
})
const penalty = (tick: number): EngineEvent => ({ type: 'penalty', tick, at, side: 'home' })
/** Slot 20 is Madrid's 9; anyone else, Barcelona's slot number. */
const who = (slot: number): string => (slot === 20 ? 'MADRID 9' : `BARCELONA ${slot}`)

describe('refereeCall: the banner names who fouled (#143)', () => {
  it('a foul with no card: FOUL and the fouler', () => {
    expect(refereeCall([foul(100, 20)], 110, who)).toBe('FOUL · MADRID 9')
  })

  it('a card after a foul: the card and the player booked', () => {
    expect(refereeCall([foul(100, 20), yellow(100, 20)], 110, who)).toBe('YELLOW CARD · MADRID 9')
    expect(refereeCall([foul(100, 20), red(100, 20)], 110, who)).toBe('RED CARD · MADRID 9')
  })

  it('a penalty: PENALTY and who fouled in the box', () => {
    expect(refereeCall([foul(100, 3), yellow(100, 3), penalty(100)], 110, who)).toBe(
      'PENALTY · BARCELONA 3',
    )
  })

  it('shows for a while, then goes', () => {
    expect(refereeCall([foul(100, 20)], 100 + CALL_TICKS, who)).toBe('FOUL · MADRID 9')
    expect(refereeCall([foul(100, 20)], 101 + CALL_TICKS, who)).toBeNull()
  })

  it('the stoppage board and a new tactic, as before', () => {
    expect(refereeCall([{ type: 'stoppageTime', tick: 5, at, minutes: 3 }], 6, who)).toBe('+3')
  })
})
