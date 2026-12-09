import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { matchInPlay } from '../../testing.ts'
import type { MatchState } from '../../model/state.ts'
import { SPRINT_BOOST, SPRINT_RESUME_ENERGY } from '../../model/tuning/physics.ts'
import { PITCH_HALF_WIDTH_M } from '../../model/pitch.ts'
import { SENT_OFF_BEYOND_M } from '../../model/tuning/referee.ts'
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

describe('players are not cars (#67)', () => {
  const speed = (state: MatchState, i: number) =>
    Math.hypot(state.players[i]!.vx, state.players[i]!.vy)

  it('stops dead the tick the direction is let go', () => {
    const state = scene()
    run(state, 120)
    const p = state.players[5]!
    expect(speed(state, 5)).toBeCloseTo(p.params.topSpeedMPerTick, 9)
    p.intent = null
    const y = p.y
    advancePlayers(state)
    expect(speed(state, 5)).toBe(0)
    expect(p.y).toBe(y)
  })

  it('turns at once, at the speed they had, even right round', () => {
    const state = scene()
    run(state, 120)
    const p = state.players[5]!
    const was = speed(state, 5)
    p.intent = 768 // straight back
    const y = p.y
    advancePlayers(state)
    expect(p.vy).toBeCloseTo(-was, 9)
    expect(p.vx).toBeCloseTo(0, 9)
    expect(p.y).toBeLessThan(y)
  })

  it('still takes time to reach top speed from standing, by pace', () => {
    const state = scene()
    const p = state.players[5]!
    advancePlayers(state)
    expect(speed(state, 5)).toBeCloseTo(p.params.accelerationMPerTick2, 12)
    run(state, 30)
    expect(speed(state, 5)).toBeLessThan(p.params.topSpeedMPerTick)
  })

  it('drops to top speed at once when a sprint ends', () => {
    const state = scene()
    const p = state.players[5]!
    p.sprinting = true
    run(state, 150)
    expect(speed(state, 5)).toBeGreaterThan(p.params.topSpeedMPerTick)
    p.sprinting = false
    advancePlayers(state)
    expect(speed(state, 5)).toBeCloseTo(p.params.topSpeedMPerTick, 9)
  })
})

describe('sprinting (#56)', () => {
  it('outruns a team-mate of the same pace running beside them', () => {
    const state = scene()
    state.players[5]!.sprinting = true
    // Within the bar: about 3.2 s at stamina 62 (#132).
    run(state, 150)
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
    p.energy = 0.1
    const after = p.energy
    run(state, 30)
    const moving = p.energy - after
    p.intent = null
    run(state, 30)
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

describe('the runner of a pass into space (#92)', () => {
  /** Home 5 is the runner of a pass rolling across them, 20 m off; home 6 is not. */
  const space = () => {
    const state = scene()
    Object.assign(state.players[5]!, { intent: null, vx: 0, vy: 0 })
    Object.assign(state.players[6]!, { intent: null, vx: 0, vy: 0 })
    Object.assign(state.ball, { x: -10, y: 20, vx: 0, vy: 18 / 60, passTo: 5, passIntoSpace: true })
    return state
  }
  it('runs onto the ball by themselves while holding no direction, ahead of where it is', () => {
    const state = space()
    run(state, 120)
    const p = state.players[5]!
    // Up the pitch, where the ball is going, more than across to where it is.
    expect(p.y).toBeGreaterThan(5)
    expect(p.x).toBeLessThan(-2)
    expect(p.y).toBeGreaterThan(4 * (-2 - p.x))
    expect(Math.hypot(p.vx, p.vy)).toBeGreaterThan(0)
    expect(state.players[6]).toMatchObject({ x: 2, y: 0 })
  })

  it('goes the way the human steers them instead', () => {
    const state = space()
    state.players[5]!.intent = 0
    run(state, 120)
    expect(state.players[5]!.y).toBe(0)
    expect(state.players[5]!.x).toBeGreaterThan(-2)
  })

  it('does not run for a pass to their feet, which comes to them', () => {
    const state = space()
    state.ball.passIntoSpace = false
    run(state, 120)
    expect(state.players[5]).toMatchObject({ x: -2, y: 0 })
  })
})

describe('a sent-off player walks off (#17)', () => {
  it('walks to the nearer touchline at walking pace, then is parked beyond it', () => {
    const state = scene()
    const p = state.players[6]!
    Object.assign(p, { x: 20, outOfPlay: true, walkingOff: true, facing: 0 })
    run(state, 60)
    // 2.5 m in a second, straight towards +x, and nobody else's system moves them.
    expect(p.x).toBeCloseTo(22.5, 6)
    expect([p.y, p.walkingOff]).toEqual([0, true])
    run(state, 60 * 10)
    expect(p.walkingOff).toBe(false)
    expect([p.x, p.vx, p.vy]).toEqual([-(PITCH_HALF_WIDTH_M + SENT_OFF_BEYOND_M), 0, 0])
  })
})
