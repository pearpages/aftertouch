import { describe, expect, it } from 'vitest'
import { aPlayer, withAttributes } from '@aftertouch/contract/testing'
import { toParams } from '../model/attributes.ts'
import { hashState } from '../model/hash.ts'
import { kickOff } from '../model/kickoff.ts'
import { PITCH_HALF_WIDTH_M } from '../model/pitch.ts'
import { IN_POSITION_M, LANE_STEP_M } from '../model/tuning/ai.ts'
import { step } from '../pipeline/step.ts'
import { SCENARIOS } from './catalogue.ts'
import { placeScenario, scenarioEnd, slotOf, type Scenario } from './scenario.ts'

const pass: Scenario = {
  name: 'test-pass',
  group: 'Passing',
  tryThis: 'Pass to the free team-mate.',
  players: [
    { side: 'home', n: 6, x: 0, y: -10 },
    { side: 'home', n: 7, x: 8, y: 0, does: 'still', overrides: { pace: 95 } },
    { side: 'away', n: 3, x: 4, y: -2, facing: 768 },
  ],
  human: { side: 'home', n: 6 },
  withBall: { side: 'home', n: 6 },
}

const at = (s: Scenario, side: 'home' | 'away', n: number) => {
  const { state } = placeScenario(s)
  return state.players[slotOf({ side, n })]!
}

describe('placeScenario: a scenario becomes a match state', () => {
  it('stands each listed player exactly where the scenario says, still and facing as written', () => {
    const p = at(pass, 'away', 3)
    expect([p.x, p.y, p.vx, p.vy, p.facing, p.intent]).toEqual([4, -2, 0, 0, 768, null])
    expect(at(pass, 'home', 6).facing).toBe(256)
    expect(at(pass, 'home', 7).still).toBe(true)
    expect(at(pass, 'home', 6).still).toBe(false)
    expect(at(pass, 'away', 3).outOfPlay).toBe(false)
  })

  it('sets every unlisted player aside: out of play, beside the pitch', () => {
    const { state } = placeScenario(pass)
    const aside = state.players.filter((p) => p.setAside)
    expect(aside).toHaveLength(19)
    for (const p of aside) {
      expect(p.outOfPlay).toBe(true)
      expect(Math.abs(p.x)).toBeGreaterThan(PITCH_HALF_WIDTH_M)
    }
  })

  it('gives the human the player the scenario names, and puts the ball at the carrier’s feet', () => {
    const { state } = placeScenario(pass)
    const me = slotOf({ side: 'home', n: 6 })
    expect(state.control).toMatchObject({ side: 'home', player: me })
    expect(state.ball).toMatchObject({ lastTouch: me, carrier: me, vx: 0, vy: 0, z: 0 })
    expect(state.ball.y).toBeGreaterThan(-10)
    expect(state.ball.y).toBeLessThan(-9)
  })

  it('puts the ball where the scenario says when nobody has it', () => {
    const { name, group, tryThis, players, human } = pass
    const loose: Scenario = { name, group, tryThis, players, human, ball: { x: 3, y: 5 } }
    const { state } = placeScenario(loose)
    expect(state.ball).toMatchObject({ x: 3, y: 5, lastTouch: -1, carrier: -1 })
  })

  it('starts in play: no kickoff to wait for, nothing dead', () => {
    const { state } = placeScenario(pass)
    expect(state.restart).toMatchObject({ waiting: false, taker: -1, inTicks: 0 })
    expect(state.tick).toBe(0)
    expect(state.events).toEqual([])
  })

  it('passes attribute overrides through the attribute mapping (P4)', () => {
    const { sheet, state } = placeScenario(pass)
    const fast = toParams(withAttributes(aPlayer(), { pace: 95 }))
    expect(state.players[slotOf({ side: 'home', n: 7 })]!.params.topSpeedMPerTick).toBe(
      fast.topSpeedMPerTick,
    )
    expect(sheet.home.starters[7]!.attributes.pace).toBe(95)
  })

  it('lines up a kickoff for a side with one player in play, the taker alone, without a partner', () => {
    const { state } = placeScenario(pass)
    const taker = slotOf({ side: 'away', n: 3 })
    state.restart.side = 'away'
    expect(() => kickOff(state)).not.toThrow()
    expect(state.restart.taker).toBe(taker)
    expect(state.restart.waiting).toBe(true)
    // Facing the goal they attack, since there is nobody to pass to.
    expect(state.players[taker]!.facing).toBe(768)
  })

  it("makes each player's place in the block their starting spot, so the AI holds the layout (#104)", () => {
    const shortPass = SCENARIOS.find((s) => s.name === 'short-pass')!
    const { state } = placeScenario(shortPass)
    const mates = shortPass.players.filter((p) => p.side === 'home' && p.n !== shortPass.human.n)
    expect(mates.every((p) => p.does === undefined)).toBe(true)
    // Two seconds with the human standing on the ball: the AI's team-mates stay near their
    // spots, at most a passing-angle step away, and never run off to the touchlines.
    for (let t = 0; t < 120; t++) step(state, [])
    for (const m of mates) {
      const p = state.players[slotOf(m)]!
      expect(Math.hypot(p.x - m.x, p.y - m.y)).toBeLessThan(LANE_STEP_M + IN_POSITION_M)
    }
  })

  it('plays the same run from the same seed and the same commands (P2)', () => {
    const run = (seed: number) => {
      const { state } = placeScenario({ ...pass, seed })
      for (let t = 0; t < 300; t++) step(state, [])
      return hashState(state)
    }
    expect(run(7)).toBe(run(7))
  })

  it('refuses a scenario it cannot place, saying which and why', () => {
    expect(() => placeScenario({ ...pass, human: { side: 'away', n: 3 } })).toThrow(
      /test-pass: the human plays home/,
    )
    expect(() => placeScenario({ ...pass, human: { side: 'home', n: 2 } })).toThrow(
      /test-pass: the human, home 2, is not in the scenario/,
    )
    expect(() => placeScenario({ ...pass, ball: { x: 0, y: 0 } })).toThrow(
      /test-pass: give the ball a spot or a player, not both/,
    )
    expect(() =>
      placeScenario({ ...pass, players: [...pass.players, { side: 'away', n: 3, x: 0, y: 0 }] }),
    ).toThrow(/test-pass: away 3 is listed twice/)
    expect(() =>
      placeScenario({ ...pass, players: [...pass.players, { side: 'away', n: 11, x: 0, y: 0 }] }),
    ).toThrow(/test-pass: away 11 is not a player: n goes from 0 \(the keeper\) to 10/)
  })
})

describe('scenarioEnd: how a run ended, from the state and the event log', () => {
  it('runs on while nothing has happened', () => {
    const { state } = placeScenario(pass)
    expect(scenarioEnd(state, pass)).toBe(null)
  })

  it('ends at the time limit, 10 s unless the scenario says otherwise', () => {
    const { state } = placeScenario(pass)
    state.tick = 599
    expect(scenarioEnd(state, pass)).toBe(null)
    state.tick = 600
    expect(scenarioEnd(state, pass)).toEqual({ kind: 'time', seconds: 10 })
    expect(scenarioEnd(state, { ...pass, limitSeconds: 20 })).toBe(null)
  })

  it('ends on a goal, a foul, or the ball going out, in that order', () => {
    const { state } = placeScenario(pass)
    const when = { tick: 5, at: { minute: 0, stoppage: 0 } }
    state.restart.inTicks = 60
    state.restart.kind = 'corner'
    expect(scenarioEnd(state, pass)).toEqual({ kind: 'out', restart: 'corner' })
    state.events.push({ ...when, type: 'foul', side: 'away', by: 14, on: 6 })
    expect(scenarioEnd(state, pass)).toEqual({ kind: 'foul', by: 14, on: 6 })
    state.events.push({
      ...when,
      type: 'goal',
      side: 'home',
      scorer: 6,
      ownGoal: false,
      penalty: false,
    })
    expect(scenarioEnd(state, pass)).toEqual({ kind: 'goal', side: 'home', scorer: 6 })
  })
})

describe('the win-it-back scenario', () => {
  const winItBack = SCENARIOS.find((s) => s.name === 'win-it-back')!
  const rival = slotOf(winItBack.withBall!)

  it('lets the blue forward score when nobody chases', () => {
    const { state } = placeScenario(winItBack)
    let end = null
    while (end === null) {
      step(state, [])
      end = scenarioEnd(state, winItBack)
    }
    expect(end).toMatchObject({ kind: 'goal', side: 'away' })
  })

  it('can be won: chasing at a sprint and stealing up close wins the ball back', () => {
    const { state } = placeScenario(winItBack)
    let wonAtTick = -1
    while (wonAtTick === -1 && scenarioEnd(state, winItBack) === null) {
      const me = state.control.player
      const dx = state.players[rival]!.x - state.players[me]!.x
      const dy = state.players[rival]!.y - state.players[me]!.y
      const direction = Math.round((Math.atan2(dy, dx) / (2 * Math.PI)) * 1024) & 1023
      step(state, [
        { type: 'move', player: me, direction },
        { type: 'sprint', player: me, on: true },
        ...(Math.hypot(dx, dy) < 2 ? [{ type: 'steal' as const, player: me, power: 1 }] : []),
      ])
      const carrier = state.players[state.ball.carrier]
      if (carrier?.side === 'home') wonAtTick = state.tick
    }
    expect(wonAtTick).toBeGreaterThan(0)
  })
})

describe('the switch-cycle scenario', () => {
  it('takes S round all ten outfield players along the spiral, then back to the nearest', () => {
    const { state } = placeScenario(SCENARIOS.find((s) => s.name === 'switch-cycle')!)
    const seen: number[] = [state.control.player]
    for (let k = 0; k < 10; k++) {
      step(state, [{ type: 'switch' }])
      seen.push(state.control.player)
    }
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1])
  })
})

describe('the tactics scenario (ADR-0021)', () => {
  const tactics = SCENARIOS.find((s) => s.name === 'tactics')!

  it('has the home eleven alone, the forward with the ball on the centre spot, and the keys on', () => {
    const { state } = placeScenario(tactics)
    expect(state.players.filter((p) => !p.outOfPlay).every((p) => p.side === 'home')).toBe(true)
    expect(state.players.filter((p) => !p.outOfPlay)).toHaveLength(11)
    expect(state.control.player).toBe(9)
    expect(Math.abs(state.ball.x) + Math.abs(state.ball.y)).toBeLessThan(1)
    expect(tactics.tacticKeys).toBe(true)
  })

  it('re-forms the eleven when a tactic command comes', () => {
    const { state } = placeScenario(tactics)
    step(state, [{ type: 'tactic', side: 'home', formation: '5-4-1', tactic: 0 }])
    expect(state.teams.home).toEqual({ formation: '5-4-1', tactic: 0 })
    expect(state.players.filter((p) => p.side === 'home' && p.position === 'DF')).toHaveLength(5)
  })
})

describe('every tactic holds its formation in team-layout (ADR-0021)', () => {
  const KEYS = [
    ['4-2-4', 100],
    ['3-4-3', 90],
    ['4-3-3', 80],
    ['3-5-2', 70],
    ['4-4-2', 55],
    ['4-4-2', 45],
    ['4-5-1', 30],
    ['5-3-2', 20],
    ['5-4-1', 10],
    ['5-4-1', 0],
  ] as const

  it.each(KEYS)(
    '%s at %i: each line level and as many as the formation says',
    (formation, tactic) => {
      const { state } = placeScenario(SCENARIOS.find((s) => s.name === 'team-layout')!)
      step(state, [{ type: 'tactic', side: 'home', formation, tactic }])
      for (let k = 0; k < 600; k++) step(state, [])
      const human = state.control.player
      const counts = formation.split('-').map(Number)
      ;(['DF', 'MF', 'FW'] as const).forEach((position, bank) => {
        const line = state.players.filter((p) => p.side === 'home' && p.position === position)
        expect(line).toHaveLength(counts[bank]!)
        // Everyone but the human, who stands with the ball, on one line across the pitch.
        const ys = line.filter((p) => p !== state.players[human]).map((p) => p.y)
        expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1.5)
      })
    },
  )
})

describe('the scenario catalogue', () => {
  it('has names fit for a route, each once, and every scenario places', () => {
    const names = SCENARIOS.map((s) => s.name)
    expect(new Set(names).size).toBe(names.length)
    for (const s of SCENARIOS) {
      expect(s.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(() => placeScenario(s)).not.toThrow()
    }
  })
})
