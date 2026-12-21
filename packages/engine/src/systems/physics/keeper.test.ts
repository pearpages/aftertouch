import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { matchInPlay as createMatch } from '../../testing.ts'
import { seedRng } from '../../math/rng.ts'
import { toParams } from '../../model/attributes.ts'
import { NO_PLAYER, type MatchState, type PlayerBody } from '../../model/state.ts'
import { GOAL_HALF_WIDTH_M, PITCH_HALF_LENGTH_M } from '../../model/pitch.ts'
import { HANDS_MAX_TICKS } from '../../model/tuning/physics.ts'
import { heldDirection } from './aftertouch.ts'
import { advanceBall } from './ball.ts'
import { advanceKeepers } from './keeper.ts'
import { advancePlayers } from './players.ts'
import { advanceTackles } from './tackle.ts'

/**
 * Home's keeper, slot 0, on their line at −y in half 1; everyone else down the left touchline.
 * The ball sits with away's slot 14, the shooter.
 */
const scene = (keeping = 62): MatchState => {
  const sheet = aSheet()
  const state = createMatch(sheet)
  state.players.forEach((p, i) => Object.assign(p, { x: -36, y: -50 + i * 4, vx: 0, vy: 0 }))
  const starter = sheet.home.starters[0]!
  const params = toParams({ ...starter, attributes: { ...starter.attributes, keeping } })
  Object.assign(keeper(state), { x: 0, y: -PITCH_HALF_LENGTH_M + 1, facing: 256, params })
  return state
}
const keeper = (state: MatchState): PlayerBody => state.players[0]!

/** Away's slot 14 shoots from `fromY` on the centre line at `aimX` on home's goal line. */
const shoot = (state: MatchState, aimX: number, mps: number, fromY = -36, fromX = 0) => {
  const dx = aimX - fromX
  const dy = -PITCH_HALF_LENGTH_M - fromY
  const d = Math.hypot(dx, dy)
  Object.assign(state.ball, {
    x: fromX,
    y: fromY,
    z: 0,
    vx: (dx / d) * (mps / 60),
    vy: (dy / d) * (mps / 60),
    vz: 0,
    lastTouch: 14,
    carrier: NO_PLAYER,
    passTo: NO_PLAYER,
    untouchableTicks: 0,
  })
}

const run = (state: MatchState, ticks: number) => {
  for (let t = 0; t < ticks; t++) {
    advanceKeepers(state)
    advancePlayers(state)
    advanceTackles(state)
    advanceBall(state, heldDirection)
  }
}
/** Runs until the keeper has the ball or it is past them, at most 2 s. */
const runShot = (state: MatchState) => {
  for (let t = 0; t < 120 && state.ball.lastTouch === 14; t++) {
    run(state, 1)
    if (state.ball.y < -PITCH_HALF_LENGTH_M) break
  }
}
const withCatch = (state: MatchState, catchChance: number): MatchState => {
  Object.assign(keeper(state), { params: { ...keeper(state).params, catchChance } })
  return state
}

describe('the keeper’s hands (#45)', () => {
  it('catches a slow shot straight at them: it stays in their hands', () => {
    const state = scene()
    shoot(state, 0, 21, -42)
    runShot(state)
    expect(state.ball.hands).toBe(0)
    expect(state.ball.carrier).toBe(0)
    run(state, 30)
    expect(Math.hypot(state.ball.vx, state.ball.vy)).toBe(0)
    expect(state.ball.hands).toBe(0)
  })

  it('dives at a shot heading for a corner, only after their reaction time', () => {
    const state = scene()
    shoot(state, 2.6, 37.5)
    let diveAt = -1
    for (let t = 1; t <= 60 && diveAt === -1; t++) {
      run(state, 1)
      if (keeper(state).diveTicks > 0) diveAt = t
    }
    expect(diveAt).toBeGreaterThanOrEqual(keeper(state).params.reactionTicks)
    expect(keeper(state).vx).toBeGreaterThan(0)
  })

  it('never dives when the drill stands them still (#85)', () => {
    const state = scene()
    keeper(state).still = true
    shoot(state, 2.6, 37.5)
    for (let t = 0; t < 60; t++) {
      run(state, 1)
      expect(keeper(state).diveTicks).toBe(0)
    }
  })

  it('catches it on a good roll, and parries it out to the side at half its pace otherwise', () => {
    const caught = withCatch(scene(), 2) // sure, even scaled down for pace
    shoot(caught, 2.6, 37.5)
    runShot(caught)
    expect(caught.ball.hands).toBe(0)

    const parried = withCatch(scene(), 0)
    shoot(parried, 2.6, 37.5)
    runShot(parried)
    const { ball } = parried
    expect(ball.lastTouch).toBe(0)
    expect(ball.hands).toBe(NO_PLAYER)
    expect(ball.carrier).toBe(NO_PLAYER)
    expect(ball.vx).toBeGreaterThan(0) // out the side the keeper dived
    expect(ball.vy).toBeGreaterThan(0) // away from the goal
    expect(Math.abs(ball.vx)).toBeGreaterThan(Math.abs(ball.vy))
    // It arrives at about 30 m/s (#101), and goes out at half that.
    expect(Math.hypot(ball.vx, ball.vy) * 60).toBeGreaterThan(13)
    expect(Math.hypot(ball.vx, ball.vy) * 60).toBeLessThan(18)
  })

  it('lets a hard shot into the corner from close in past a slow keeper', () => {
    const state = scene(1)
    shoot(state, GOAL_HALF_WIDTH_M - 0.3, 45, -42)
    run(state, 60)
    expect(state.ball.lastTouch).toBe(14)
    expect(state.ball.y).toBeLessThan(-PITCH_HALF_LENGTH_M)
  })

  it('reaches further and catches more often with better keeping, over a seeded sample', () => {
    const tally = (keeping: number) => {
      let saved = 0
      let caught = 0
      for (let n = 0; n < 40; n++) {
        const state = scene(keeping)
        Object.assign(state, { rng: seedRng(1000 + n) })
        const aimX =
          -GOAL_HALF_WIDTH_M + 0.3 + ((n * 7) % 40) * ((2 * GOAL_HALF_WIDTH_M - 0.6) / 40)
        shoot(state, aimX, 39, -38)
        runShot(state)
        if (state.ball.lastTouch === 0) saved += 1
        if (state.ball.hands === 0) caught += 1
      }
      return { saved, caught }
    }
    const poor = tally(1)
    const great = tally(99)
    expect(great.saved).toBeGreaterThan(poor.saved)
    expect(great.caught).toBeGreaterThan(poor.caught)
    expect(poor.saved).toBeLessThan(40)
  })

  it('never handles a team-mate’s ball: a back pass is played with the feet', () => {
    const state = scene()
    shoot(state, 0, 21, -42)
    state.ball.lastTouch = 3
    runShot(state)
    run(state, 60)
    expect(state.ball.hands).toBe(NO_PLAYER)
  })

  it('keeps it in their hands: no rival can take it, touching, tackling or kicking', () => {
    const state = scene()
    shoot(state, 0, 21, -42)
    runShot(state)
    expect(state.ball.hands).toBe(0)
    const rival = state.players[14]!
    Object.assign(rival, { x: keeper(state).x + 0.4, y: keeper(state).y + 0.6, facing: 768 })
    rival.tackleAsked = true
    run(state, 20)
    expect(state.ball.hands).toBe(0)
    expect(state.ball.carrier).toBe(0)
    // Nor kick it out of their hands.
    Object.assign(rival, { x: state.ball.x, y: state.ball.y + 0.3, kickPower: 1 })
    run(state, 2)
    expect(state.ball.hands).toBe(0)
  })

  it('lets go when they kick it, and drops it at their feet if they carry it out of the box', () => {
    const state = scene()
    shoot(state, 0, 21, -42)
    runShot(state)
    keeper(state).kickPower = 0.5
    run(state, 1)
    expect(state.ball.hands).toBe(NO_PLAYER)
    expect(state.ball.vy).toBeGreaterThan(0)

    const out = scene()
    shoot(out, 0, 21, -42)
    runShot(out)
    Object.assign(keeper(out), { y: -PITCH_HALF_LENGTH_M + 17, intent: 256 })
    run(out, 2)
    expect(out.ball.hands).toBe(NO_PLAYER)
  })

  it('never holds it past 6 s: then it is kicked long up the pitch', () => {
    const state = scene()
    shoot(state, 0, 21, -42)
    runShot(state)
    state.ball.handsTicks = HANDS_MAX_TICKS - 1
    run(state, 2)
    expect(state.ball.hands).toBe(NO_PLAYER)
    expect(state.ball.vy).toBeGreaterThan(0)
  })
})
