import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { toParams } from './attributes.ts'
import { createMatch } from './create-match.ts'
import { SUBS_PER_SIDE, substitute } from './substitute.ts'

/** aSheet's benches: `home-sub-0` … `home-sub-4` (GK, DF, MF, MF, FW), the same for away. */
const sheet = aSheet()
const sub = (side: 'home' | 'away', i: number) => `${side}-sub-${i}`

describe('substitute', () => {
  it('puts the newcomer in the slot, at the same spot and place, with their params and full energy', () => {
    const state = createMatch(sheet)
    const slot = state.players[9]!
    slot.x = 12
    slot.y = -7
    slot.energy = 0.2
    slot.yellowCards = 1
    slot.sprinting = true
    const position = slot.position
    substitute(state, 9, sub('home', 4))
    const p = state.players[9]!
    expect(p.id).toBe(sub('home', 4))
    expect(p.params).toEqual(toParams(sheet.home.bench[4]!))
    expect([p.x, p.y, p.position]).toEqual([12, -7, position])
    expect([p.energy, p.yellowCards, p.sprinting]).toEqual([1, 0, false])
  })

  it('logs a substitution with the side, the slot and both players', () => {
    const state = createMatch(sheet)
    const off = state.players[13]!.id
    substitute(state, 13, sub('away', 2))
    expect(state.events.at(-1)).toMatchObject({
      type: 'substitution',
      side: 'away',
      slot: 13,
      off,
      on: sub('away', 2),
    })
  })

  it('lets a side make five subs and refuses the sixth', () => {
    const state = createMatch(sheet)
    for (let i = 0; i < SUBS_PER_SIDE; i++) substitute(state, 1 + i, sub('home', i))
    const before = state.players[7]!.id
    const events = state.events.length
    substitute(state, 7, sub('home', 0))
    expect(state.players[7]!.id).toBe(before)
    expect(state.events.length).toBe(events)
    expect(SUBS_PER_SIDE).toBe(5)
  })

  it('counts each side’s subs apart', () => {
    const state = createMatch(sheet)
    for (let i = 0; i < SUBS_PER_SIDE; i++) substitute(state, 1 + i, sub('home', i))
    substitute(state, 12, sub('away', 0))
    expect(state.players[12]!.id).toBe(sub('away', 0))
  })

  it('refuses a bench player who has already come on', () => {
    const state = createMatch(sheet)
    substitute(state, 9, sub('home', 4))
    const before = state.players[10]!.id
    substitute(state, 10, sub('home', 4))
    expect(state.players[10]!.id).toBe(before)
    expect(state.benches.home.subsMade).toBe(1)
  })

  it('lets a player who came on be taken off again, but never brings back one who went off', () => {
    const state = createMatch(sheet)
    const first = state.players[9]!.id
    substitute(state, 9, sub('home', 4))
    substitute(state, 9, sub('home', 3))
    expect(state.players[9]!.id).toBe(sub('home', 3))
    expect(() => substitute(state, 9, first)).toThrow(/not on home's bench/)
  })

  it('refuses to take off a player who is out of play: a red card leaves the team a man down', () => {
    const state = createMatch(sheet)
    state.players[4]!.outOfPlay = true
    const before = state.players[4]!.id
    substitute(state, 4, sub('home', 1))
    expect(state.players[4]!.id).toBe(before)
    expect(state.benches.home.subsMade).toBe(0)
  })

  it('makes no sub after full time', () => {
    const state = createMatch(sheet)
    state.clock.phase = 'fullTime'
    const before = state.players[9]!.id
    substitute(state, 9, sub('home', 4))
    expect(state.players[9]!.id).toBe(before)
  })

  it('throws on a slot or a bench player that does not exist: that is a bug in the caller', () => {
    const state = createMatch(sheet)
    expect(() => substitute(state, 22, sub('home', 0))).toThrow(/no player in slot 22/)
    expect(() => substitute(state, 9, sub('away', 0))).toThrow(/not on home's bench/)
  })
})
