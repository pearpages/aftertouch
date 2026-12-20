import { describe, expect, it } from 'vitest'
import { aPlayer, withAttributes } from '@aftertouch/contract/testing'
import { toParams } from '../model/attributes.ts'
import { hashState } from '../model/hash.ts'
import { kickOff } from '../model/kickoff.ts'
import { PITCH_HALF_WIDTH_M } from '../model/pitch.ts'
import { IN_POSITION_M, LANE_STEP_M } from '../model/tuning/ai.ts'
import { THROW_HOLD_HEIGHT_M } from '../model/tuning/physics.ts'
import { step } from '../pipeline/step.ts'
import { DRILLS } from './catalogue.ts'
import { placeDrill, drillEnd, slotOf, type Drill } from './drill.ts'
import { NO_PLAYER } from '../model/state.ts'

const pass: Drill = {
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

const at = (s: Drill, side: 'home' | 'away', n: number) => {
  const { state } = placeDrill(s)
  return state.players[slotOf({ side, n })]!
}

describe('placeDrill: a drill becomes a match state', () => {
  it('stands each listed player exactly where the drill says, still and facing as written', () => {
    const p = at(pass, 'away', 3)
    expect([p.x, p.y, p.vx, p.vy, p.facing, p.intent]).toEqual([4, -2, 0, 0, 768, null])
    expect(at(pass, 'home', 6).facing).toBe(256)
    expect(at(pass, 'home', 7).still).toBe(true)
    expect(at(pass, 'home', 6).still).toBe(false)
    expect(at(pass, 'away', 3).outOfPlay).toBe(false)
  })

  it('sets every unlisted player aside: out of play, beside the pitch', () => {
    const { state } = placeDrill(pass)
    const aside = state.players.filter((p) => p.setAside)
    expect(aside).toHaveLength(19)
    for (const p of aside) {
      expect(p.outOfPlay).toBe(true)
      expect(Math.abs(p.x)).toBeGreaterThan(PITCH_HALF_WIDTH_M)
    }
  })

  it('gives the human the player the drill names, and puts the ball at the carrier’s feet', () => {
    const { state } = placeDrill(pass)
    const me = slotOf({ side: 'home', n: 6 })
    expect(state.control).toMatchObject({ side: 'home', player: me })
    expect(state.ball).toMatchObject({ lastTouch: me, carrier: me, vx: 0, vy: 0, z: 0 })
    expect(state.ball.y).toBeGreaterThan(-10)
    expect(state.ball.y).toBeLessThan(-9)
  })

  it('puts the ball where the drill says when nobody has it', () => {
    const { name, group, tryThis, players, human } = pass
    const loose: Drill = { name, group, tryThis, players, human, ball: { x: 3, y: 5 } }
    const { state } = placeDrill(loose)
    expect(state.ball).toMatchObject({ x: 3, y: 5, lastTouch: NO_PLAYER, carrier: NO_PLAYER })
  })

  it('starts in play: no kickoff to wait for, nothing dead', () => {
    const { state } = placeDrill(pass)
    expect(state.restart).toMatchObject({ waiting: false, taker: NO_PLAYER, inTicks: 0 })
    expect(state.tick).toBe(0)
    expect(state.events).toEqual([])
  })

  it('passes attribute overrides through the attribute mapping (P4)', () => {
    const { sheet, state } = placeDrill(pass)
    const fast = toParams(withAttributes(aPlayer(), { pace: 95 }))
    expect(state.players[slotOf({ side: 'home', n: 7 })]!.params.topSpeedMPerTick).toBe(
      fast.topSpeedMPerTick,
    )
    expect(sheet.home.starters[7]!.attributes.pace).toBe(95)
  })

  it('lines up a kickoff for a side with one player in play, the taker alone, without a partner', () => {
    const { state } = placeDrill(pass)
    const taker = slotOf({ side: 'away', n: 3 })
    state.restart.side = 'away'
    expect(() => kickOff(state)).not.toThrow()
    expect(state.restart.taker).toBe(taker)
    expect(state.restart.waiting).toBe(true)
    // Facing the goal they attack, since there is nobody to pass to.
    expect(state.players[taker]!.facing).toBe(768)
  })

  it("makes each player's place in the block their starting spot, so the AI holds the layout (#104)", () => {
    const shortPass = DRILLS.find((s) => s.name === 'short-pass')!
    const { state } = placeDrill(shortPass)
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
      const { state } = placeDrill({ ...pass, seed })
      for (let t = 0; t < 300; t++) step(state, [])
      return hashState(state)
    }
    expect(run(7)).toBe(run(7))
  })

  it('refuses a drill it cannot place, saying which and why', () => {
    expect(() => placeDrill({ ...pass, human: { side: 'away', n: 3 } })).toThrow(
      /test-pass: the human plays home/,
    )
    expect(() => placeDrill({ ...pass, human: { side: 'home', n: 2 } })).toThrow(
      /test-pass: the human, home 2, is not in the drill/,
    )
    expect(() => placeDrill({ ...pass, ball: { x: 0, y: 0 } })).toThrow(
      /test-pass: give the ball a spot or a player, not both/,
    )
    expect(() =>
      placeDrill({ ...pass, players: [...pass.players, { side: 'away', n: 3, x: 0, y: 0 }] }),
    ).toThrow(/test-pass: away 3 is listed twice/)
    expect(() =>
      placeDrill({ ...pass, players: [...pass.players, { side: 'away', n: 11, x: 0, y: 0 }] }),
    ).toThrow(/test-pass: away 11 is not a player: n goes from 0 \(the keeper\) to 10/)
  })
})

describe('drillEnd: how a run ended, from the state and the event log', () => {
  it('runs on while nothing has happened', () => {
    const { state } = placeDrill(pass)
    expect(drillEnd(state)).toBe(null)
  })

  it('has no time limit: the clock is stopped, so no half ends however long it runs', () => {
    const { state } = placeDrill(pass)
    expect(state.clock.stopped).toBe(true)
    for (let t = 0; t < 600; t++) step(state, [])
    expect(state.clock).toMatchObject({ halfTick: 0, phase: 'play' })
    const fresh = placeDrill(pass).state
    fresh.tick = 60 * 60 * 60
    expect(drillEnd(fresh)).toBe(null)
  })

  it('ends on a goal, a foul, or the ball going out, in that order', () => {
    const { state } = placeDrill(pass)
    const when = { tick: 5, at: { minute: 0, stoppage: 0 } }
    state.restart.inTicks = 60
    state.restart.kind = 'corner'
    expect(drillEnd(state)).toEqual({ kind: 'out', restart: 'corner' })
    state.events.push({ ...when, type: 'foul', side: 'away', by: 14, on: 6 })
    expect(drillEnd(state)).toMatchObject({ kind: 'foul', by: 14, on: 6 })
    state.events.push({
      ...when,
      type: 'goal',
      side: 'home',
      scorer: 6,
      ownGoal: false,
      penalty: false,
    })
    expect(drillEnd(state)).toEqual({ kind: 'goal', side: 'home', scorer: 6 })
  })
})

describe('the win-it-back drill', () => {
  const winItBack = DRILLS.find((s) => s.name === 'win-it-back')!
  const rival = slotOf(winItBack.withBall!)

  it('lets the blue forward score when nobody chases', () => {
    const { state } = placeDrill(winItBack)
    let end = null
    while (end === null) {
      step(state, [])
      end = drillEnd(state)
    }
    expect(end).toMatchObject({ kind: 'goal', side: 'away' })
  })

  it('can be won: chasing at a sprint and stealing up close wins the ball back', () => {
    const { state } = placeDrill(winItBack)
    let wonAtTick = -1
    while (wonAtTick === -1 && drillEnd(state) === null) {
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

describe('the switch-cycle drill', () => {
  it('takes S round all ten outfield players along the spiral, then back to the nearest', () => {
    const { state } = placeDrill(DRILLS.find((s) => s.name === 'switch-cycle')!)
    const seen: number[] = [state.control.player]
    for (let k = 0; k < 10; k++) {
      step(state, [{ type: 'switch' }])
      seen.push(state.control.player)
    }
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1])
  })
})

describe('the tactics drill (ADR-0021)', () => {
  const tactics = DRILLS.find((s) => s.name === 'tactics')!

  it('has the home eleven alone, the forward with the ball on the centre spot, and the keys on', () => {
    const { state } = placeDrill(tactics)
    expect(state.players.filter((p) => !p.outOfPlay).every((p) => p.side === 'home')).toBe(true)
    expect(state.players.filter((p) => !p.outOfPlay)).toHaveLength(11)
    expect(state.control.player).toBe(9)
    expect(Math.abs(state.ball.x) + Math.abs(state.ball.y)).toBeLessThan(1)
    expect(tactics.tacticKeys).toBe(true)
  })

  it('re-forms the eleven when a tactic command comes', () => {
    const { state } = placeDrill(tactics)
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
      const { state } = placeDrill(DRILLS.find((s) => s.name === 'team-layout')!)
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

describe('the drill catalogue', () => {
  it('has names fit for a route, each once, and every drill places', () => {
    const names = DRILLS.map((s) => s.name)
    expect(new Set(names).size).toBe(names.length)
    for (const s of DRILLS) {
      expect(s.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(() => placeDrill(s)).not.toThrow()
    }
  })
})

describe('the second-yellow drill (a booked player fouls again)', () => {
  const drill = DRILLS.find((d) => d.name === 'second-yellow')!

  it('starts the human on a yellow, with every foul booked', () => {
    const { state } = placeDrill(drill)
    expect(state.players[slotOf(drill.human)]!.yellowCards).toBe(1)
    expect(state.drillBooking).toBe('yellow')
    expect(placeDrill(pass).state.drillBooking).toBe(null)
    expect(at(pass, 'home', 6).yellowCards).toBe(0)
  })

  it('ends on the foul with a second yellow: a red card, and the human sent off', () => {
    const { state } = placeDrill(drill)
    const me = slotOf(drill.human)
    const forward = slotOf({ side: 'away', n: 9 })
    let end = drillEnd(state)
    for (let t = 0; t < 20 * 60 && end === null; t++) {
      const p = state.players[me]!
      const f = state.players[forward]!
      const towards =
        Math.round((Math.atan2(f.y - p.y, f.x - p.x) / (2 * Math.PI)) * 1024 + 1024) % 1024
      const near = Math.hypot(f.x - p.x, f.y - p.y) < 1.2
      step(state, [
        { type: 'move', player: me, direction: towards },
        { type: 'sprint', player: me, on: true },
        ...(near && p.tackleTicks === 0 ? [{ type: 'tackle' as const, player: me, power: 1 }] : []),
      ])
      end = drillEnd(state)
    }
    expect(end).toMatchObject({ kind: 'foul', by: me, on: forward, card: 'secondYellow' })
    // The run went on after the foul: the card was shown, and the player walked off.
    const foul = state.events.find((e) => e.type === 'foul')!
    expect(state.tick - foul.tick).toBeGreaterThanOrEqual(120)
    expect(state.players[me]!.walkingOff).toBe(false)
    expect(state.events.filter((e) => e.type === 'redCard')).toMatchObject([
      { type: 'redCard', side: 'home', player: me, secondYellow: true },
    ])
    expect(state.players[me]!.outOfPlay).toBe(true)
  })
})

describe('the throw-in drill (a drill that starts from a throw-in)', () => {
  const drill = DRILLS.find((d) => d.name === 'throw-in')!
  const me = slotOf(drill.human)
  const presser = slotOf({ side: 'away', n: 7 })
  const mates = drill.players.filter((p) => p.side === 'home' && p.n !== drill.human.n)

  it('starts with the ball dead on the touchline, the human its taker, facing into the pitch', () => {
    const { state } = placeDrill(drill)
    expect(state.restart).toMatchObject({
      kind: 'throwIn',
      side: 'home',
      waiting: true,
      taker: me,
      inTicks: 0,
      x: drill.ball!.x,
      y: drill.ball!.y,
    })
    const p = state.players[me]!
    // On the spot, the ball in their hands over their head, facing in (−x from the right
    // touchline) and up it.
    expect(state.ball).toMatchObject({
      lastTouch: NO_PLAYER,
      carrier: NO_PLAYER,
      x: p.x,
      y: p.y,
      z: THROW_HOLD_HEIGHT_M,
    })
    expect(Math.cos((p.facing / 1024) * 2 * Math.PI)).toBeLessThan(0)
    expect(Math.sin((p.facing / 1024) * 2 * Math.PI)).toBeGreaterThan(0)
    expect(mates).toHaveLength(3)
    expect(drillEnd(state)).toBe(null)
  })

  it('waits for the throw: nobody moves, and the rival keeps 2 m off the ball', () => {
    const { state } = placeDrill(drill)
    for (let t = 0; t < 120; t++) step(state, [])
    expect(state.restart.waiting).toBe(true)
    const r = state.players[presser]!
    expect(Math.hypot(r.x - state.ball.x, r.y - state.ball.y)).toBeGreaterThanOrEqual(2)
    for (const m of mates) {
      const p = state.players[slotOf(m)]!
      expect([p.x, p.y]).toEqual([m.x, m.y])
    }
    expect(drillEnd(state)).toBe(null)
  })

  it('throws to a team-mate with a pass, and the rival comes to press', () => {
    const { state } = placeDrill(drill)
    // Turn on the spot to the midfielder in the middle, then throw.
    const mid = state.players[slotOf({ side: 'home', n: 6 })]!
    const ball = state.ball
    const towards =
      Math.round((Math.atan2(mid.y - ball.y, mid.x - ball.x) / (2 * Math.PI)) * 1024 + 1024) % 1024
    step(state, [{ type: 'move', player: me, direction: towards }])
    step(state, [{ type: 'move', player: me, direction: null }])
    step(state, [{ type: 'pass', player: me, power: 0.7 }])
    for (let t = 0; t < 180 && state.players[state.ball.carrier]?.side !== 'home'; t++) {
      step(state, [])
    }
    expect(state.restart.waiting).toBe(false)
    expect(state.players[state.ball.carrier]?.side).toBe('home')
    expect(state.ball.carrier).toBe(slotOf({ side: 'home', n: 6 }))
    const start = drill.players.find((p) => slotOf(p) === presser)!
    const r = state.players[presser]!
    expect(Math.hypot(r.x - start.x, r.y - start.y)).toBeGreaterThan(1)
  })

  it('refuses a throw-in whose ball is not on a touchline', () => {
    expect(() => placeDrill({ ...drill, ball: { x: 10, y: -10 } })).toThrow(
      /throw-in: a throw-in is taken from a touchline/,
    )
    const { name, group, tryThis, players, human } = drill
    const carried: Drill = {
      name,
      group,
      tryThis,
      players,
      human,
      restart: 'throwIn',
      withBall: human,
    }
    expect(() => placeDrill(carried)).toThrow(
      /throw-in: a throw-in needs the ball's spot, not a carrier/,
    )
  })
})
