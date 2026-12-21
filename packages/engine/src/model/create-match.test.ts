import { describe, expect, it } from 'vitest'
import { aSheet, aTeam } from '@aftertouch/contract/testing'
import { createMatch } from './create-match.ts'
import { KICKOFF_PARTNER_X_M } from './kickoff.ts'
import { PITCH_HALF_LENGTH_M, PITCH_HALF_WIDTH_M } from './pitch.ts'
import { NO_PLAYER } from './state.ts'

describe('createMatch', () => {
  it('puts the 22 starters on the pitch, home first, in the order of the sheet', () => {
    const sheet = aSheet()
    const state = createMatch(sheet)
    expect(state.players).toHaveLength(22)
    expect(state.players.slice(0, 11).map((p) => p.id)).toEqual(
      sheet.home.starters.map((p) => p.id),
    )
    expect(state.players.slice(11).map((p) => p.id)).toEqual(sheet.away.starters.map((p) => p.id))
    expect(state.players.every((p, i) => p.side === (i < 11 ? 'home' : 'away'))).toBe(true)
  })

  it('starts at tick 0 with the ball still on the centre spot', () => {
    const state = createMatch(aSheet())
    expect(state.tick).toBe(0)
    expect(state.ball).toMatchObject({
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      lastTouch: NO_PLAYER,
    })
    expect(state.ball.aftertouch.ticksLeft).toBe(0)
  })

  it('starts with the ball live and nothing in the event log', () => {
    const state = createMatch(aSheet())
    expect(state.restart.inTicks).toBe(0)
    expect(state.events).toEqual([])
  })

  it('lines each side up in its own half, standing, facing the other goal', () => {
    const { players, restart } = createMatch(aSheet())
    const pair = [restart.taker, players.findIndex((p) => p.x === KICKOFF_PARTNER_X_M)]
    for (const p of players.filter((_, i) => !pair.includes(i))) {
      expect(p.side === 'home' ? p.y < 0 : p.y > 0).toBe(true)
      expect(Math.abs(p.x)).toBeLessThan(PITCH_HALF_WIDTH_M)
      expect([p.vx, p.vy]).toEqual([0, 0])
      expect(p.facing).toBe(p.side === 'home' ? 256 : 768)
      expect(p.intent).toBe(null)
    }
  })

  it('has home kick off, with the human taking it when they play at home', () => {
    const state = createMatch(aSheet({ humanSide: 'home' }))
    expect(state.restart).toMatchObject({ kind: 'kickoff', side: 'home', waiting: true })
    expect(state.control.player).toBe(state.restart.taker)
    const away = createMatch(aSheet({ humanSide: 'away' }))
    expect(away.players[away.control.player]!.side).toBe('away')
  })

  it('puts each keeper nearest its own goal and the forwards furthest up', () => {
    const sheet = aSheet({ home: aTeam({ formation: '4-3-3' }) })
    const { players } = createMatch(sheet)
    const home = players.slice(0, 11)
    const depth = (pos: string) =>
      home.filter((_, i) => sheet.home.starters[i]?.position === pos).map((p) => p.y)
    const keeper = depth('GK')[0] ?? 0
    expect(keeper).toBeLessThan(Math.min(...depth('DF')))
    expect(Math.max(...depth('DF'))).toBeLessThan(Math.min(...depth('MF')))
    expect(Math.max(...depth('MF'))).toBeLessThan(Math.min(...depth('FW')))
    expect(keeper).toBeGreaterThan(-PITCH_HALF_LENGTH_M)
    expect(depth('FW')).toHaveLength(3)
  })

  it('seeds its PRNG from the sheet, so two sheets with different seeds start apart', () => {
    expect(createMatch(aSheet({ seed: 1 })).rng).not.toEqual(createMatch(aSheet({ seed: 2 })).rng)
  })
})
