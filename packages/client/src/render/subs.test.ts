import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { createMatch, step } from '@aftertouch/engine'
import {
  SUBS_LAYOUT,
  openSubs,
  subsAfterKey,
  subsAfterPointer,
  subsCompared,
  subsKeyOf,
  type SubsKey,
  type SubsState,
} from './subs.ts'

/**
 * aSheet: home's starters `home-0` (GK) … `home-10`, slots 0–10; its bench `home-sub-0` …
 * `home-sub-4`. A fake input is a list of keys pressed in order.
 */
const sheet = aSheet()
const open = (state = createMatch(sheet)) => openSubs(sheet, state, 'home')
const press = (subs: SubsState, ...keys: SubsKey[]) => keys.reduce(subsAfterKey, subs)

/** The centre of a row, in view pixels, for a pointer. */
const rowCentre = (column: 'pitch' | 'bench', row: number) => {
  const c = SUBS_LAYOUT[column]
  return {
    x: c.leftPx + 10,
    y: SUBS_LAYOUT.rows.topPx + row * SUBS_LAYOUT.rows.rowPx + SUBS_LAYOUT.rows.heightPx / 2,
  }
}

describe('openSubs', () => {
  it('lists the side’s players on the pitch, in slot order, and its bench, with five subs left', () => {
    const subs = open()
    expect(subs.pitch.map((p) => p.id)).toEqual(Array.from({ length: 11 }, (_, i) => `home-${i}`))
    expect(subs.pitch[0]).toMatchObject({ number: '1', name: 'GK 1', position: 'GK', slot: 0 })
    expect(subs.bench.map((p) => p.id)).toEqual(
      Array.from({ length: 5 }, (_, i) => `home-sub-${i}`),
    )
    expect(subs.subsLeft).toBe(5)
    expect(subs.cursor).toEqual({ column: 'pitch', row: 0 })
    expect([subs.picked, subs.queue, subs.closed]).toEqual([null, [], false])
  })

  it('opens on the away side’s players for an away human', () => {
    const subs = openSubs(sheet, createMatch(sheet), 'away')
    expect(subs.pitch[0]).toMatchObject({ id: 'away-0', slot: 11 })
  })

  it('shows who the engine already brought on, the bench players used and the subs left', () => {
    const state = createMatch(sheet)
    step(state, [{ type: 'substitute', off: 9, on: 'home-sub-4' }])
    const subs = open(state)
    expect(subs.pitch[9]).toMatchObject({ id: 'home-sub-4', status: 'ready', slot: 9 })
    expect(subs.bench[4]!.status).toBe('used')
    expect(subs.subsLeft).toBe(4)
  })

  it('marks a sent-off player', () => {
    const state = createMatch(sheet)
    state.players[4]!.outOfPlay = true
    expect(open(state).pitch[4]!.status).toBe('sentOff')
  })
})

describe('subsKeyOf', () => {
  it('reads the arrows and I J K L to move, Enter to choose and Esc to go back', () => {
    expect(['ArrowUp', 'KeyI', 'ArrowLeft', 'KeyJ', 'KeyK', 'KeyL'].map(subsKeyOf)).toEqual([
      'up',
      'up',
      'left',
      'left',
      'down',
      'right',
    ])
    expect([subsKeyOf('Enter'), subsKeyOf('Escape'), subsKeyOf('KeyF')]).toEqual([
      'choose',
      'back',
      null,
    ])
  })
})

describe('subsAfterKey', () => {
  it('moves the cursor down a column, going round, and across to the bench and back', () => {
    expect(press(open(), 'down', 'down').cursor).toEqual({ column: 'pitch', row: 2 })
    expect(press(open(), 'up').cursor).toEqual({ column: 'pitch', row: 10 })
    expect(press(open(), 'right').cursor).toEqual({ column: 'bench', row: 0 })
    // The bench has five: from row 9 on the pitch, across lands on its last.
    const across = press(open(), 'up', 'up', 'right')
    expect(across.cursor).toEqual({ column: 'bench', row: 4 })
    expect(press(across, 'left').cursor).toEqual({ column: 'pitch', row: 4 })
  })

  it('picks a player to go off, then a bench player to come on, and queues the sub', () => {
    let subs = press(open(), 'up', 'up', 'choose')
    expect(subs.picked).toBe(9)
    expect(subs.cursor.column).toBe('bench')
    subs = press(subs, 'down', 'choose')
    expect(subs.queue).toEqual([{ off: 9, on: 'home-sub-1' }])
    expect(subs.pitch[9]).toMatchObject({ id: 'home-sub-1', slot: 9 })
    expect(subs.bench[1]!.status).toBe('used')
    expect(subs.subsLeft).toBe(4)
    expect(subs.picked).toBeNull()
    expect(subs.cursor).toEqual({ column: 'pitch', row: 9 })
  })

  it('counts down from five and then picks nobody', () => {
    let subs = open()
    for (let i = 0; i < 5; i++) {
      subs = { ...subs, cursor: { column: 'pitch', row: 1 + i } }
      subs = press(subs, 'choose')
      subs = { ...subs, cursor: { column: 'bench', row: i } }
      subs = press(subs, 'choose')
    }
    expect(subs.subsLeft).toBe(0)
    expect(subs.queue).toHaveLength(5)
    expect(press({ ...subs, cursor: { column: 'pitch', row: 8 } }, 'choose').picked).toBeNull()
  })

  it('refuses a bench player already used and a player sent off', () => {
    const state = createMatch(sheet)
    state.players[4]!.outOfPlay = true
    let subs = press(open(state), 'down', 'down', 'down', 'down', 'choose')
    expect(subs.picked).toBeNull()
    subs = press(subs, 'down', 'choose', 'choose')
    expect(subs.queue).toEqual([{ off: 5, on: 'home-sub-0' }])
    subs = press(subs, 'choose', 'up', 'choose')
    expect(subs.picked).toBe(5)
    expect(subs.queue).toHaveLength(1)
  })

  it('does nothing on the bench with nobody picked', () => {
    const subs = press(open(), 'right', 'choose')
    expect(subs.queue).toEqual([])
  })

  it('goes back: first unpicks, then closes, keeping the queue', () => {
    let subs = press(open(), 'choose', 'down', 'choose', 'down', 'choose')
    expect(subs.picked).not.toBeNull()
    subs = press(subs, 'back')
    expect([subs.picked, subs.closed]).toEqual([null, false])
    subs = press(subs, 'back')
    expect(subs.closed).toBe(true)
    expect(subs.queue).toEqual([{ off: 0, on: 'home-sub-1' }])
  })
})

describe('subsCompared', () => {
  it('compares the picked player with the one under the cursor', () => {
    const subs = press(open(), 'up', 'up', 'choose', 'down', 'down')
    expect(subsCompared(subs)).toEqual({ picked: 'home-9', hovered: 'home-sub-2' })
  })

  it('with nobody picked, shows only the player under the cursor', () => {
    expect(subsCompared(press(open(), 'down'))).toEqual({ picked: 'home-1', hovered: null })
  })

  it('shows one player when the cursor is on the one picked', () => {
    const subs = press(open(), 'choose', 'left')
    expect(subsCompared(subs)).toEqual({ picked: 'home-0', hovered: null })
  })
})

describe('subsAfterPointer', () => {
  it('moves the cursor to the row under the pointer, and a press chooses it', () => {
    const over = rowCentre('pitch', 7)
    let subs = subsAfterPointer(open(), over.x, over.y, false)
    expect(subs.cursor).toEqual({ column: 'pitch', row: 7 })
    expect(subs.picked).toBeNull()
    subs = subsAfterPointer(subs, over.x, over.y, true)
    expect(subs.picked).toBe(7)
    const bench = rowCentre('bench', 3)
    subs = subsAfterPointer(subs, bench.x, bench.y, false)
    expect(subsCompared(subs)).toEqual({ picked: 'home-7', hovered: 'home-sub-3' })
    subs = subsAfterPointer(subs, bench.x, bench.y, true)
    expect(subs.queue).toEqual([{ off: 7, on: 'home-sub-3' }])
  })

  it('leaves everything as it was off the rows, or past the bench’s last', () => {
    const subs = open()
    expect(subsAfterPointer(subs, 0, 0, true)).toBe(subs)
    const pastBench = rowCentre('bench', 6)
    expect(subsAfterPointer(subs, pastBench.x, pastBench.y, true)).toBe(subs)
  })
})
