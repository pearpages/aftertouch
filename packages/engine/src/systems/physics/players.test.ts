import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { matchInPlay } from '../../testing.ts'
import type { MatchState } from '../../model/state.ts'
import { SPRINT_BOOST, SPRINT_RESUME_ENERGY } from '../../model/tuning/physics.ts'
import { advancePlayers } from './players.ts'

/** Everyone standing far apart; home 5 and home 6 side by side on the halfway line. */
const scene = () => {
  const state = matchInPlay(aSheet())
  state.players.forEach((p, i) => Object.assign(p, { x: -30 + (i % 11) * 5, y: i < 11 ? -40 : 40 }))
  Object.assign(state.players[5]!, { x: -2, y: 0, intent: 256 })
  Object.assign(state.players[6]!, { x: 2, y: 0, intent: 256 })
  return state
}
const run = (state: MatchState, ticks: number) => {
  for (let t = 0; t < ticks; t++) advancePlayers(state)
}

describe('sprinting (#56)', () => {
  it('outruns a team-mate of the same pace running beside them', () => {
    const state = scene()
    state.players[5]!.sprinting = true
    run(state, 240)
    const sprinter = state.players[5]!
    const runner = state.players[6]!
    expect(sprinter.y).toBeGreaterThan(runner.y + 3)
    expect(Math.hypot(sprinter.vx, sprinter.vy)).toBeCloseTo(
      runner.params.topSpeedMPerTick * SPRINT_BOOST,
      9,
    )
  })

  it('spends energy while sprinting, and refills it afterwards, faster standing', () => {
    const state = scene()
    const p = state.players[5]!
    p.sprinting = true
    run(state, 60)
    expect(p.energy).toBeCloseTo(1 - 60 * p.params.sprintDrainPerTick, 9)
    p.sprinting = false
    p.energy = 0.3
    const after = p.energy
    run(state, 60)
    const moving = p.energy - after
    p.intent = null
    run(state, 60)
    expect(p.energy - after - moving).toBeCloseTo(2 * moving, 9)
  })

  it('does nothing with no energy, and starts again only from a fifth of the bar', () => {
    const state = scene()
    const p = state.players[5]!
    Object.assign(p, { sprinting: true, energy: 0 })
    run(state, 120)
    expect(p.boosting).toBe(false)
    expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(p.params.topSpeedMPerTick, 9)
    p.energy = SPRINT_RESUME_ENERGY
    run(state, 1)
    expect(p.boosting).toBe(true)
  })

  it('lasts longer for a player with more stamina', () => {
    const state = scene()
    const tired = state.players[5]!
    const fit = state.players[6]!
    Object.assign(fit, {
      params: { ...fit.params, sprintDrainPerTick: tired.params.sprintDrainPerTick / 2 },
    })
    tired.sprinting = true
    fit.sprinting = true
    run(state, 300)
    expect(tired.energy).toBeLessThan(fit.energy)
  })
})
