import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { createMatch } from '../model/create-match.ts'
import { matchInPlay } from '../testing.ts'
import { hashState } from '../model/hash.ts'
import { buildReport } from '../model/report.ts'
import { PITCH_HALF_LENGTH_M, PITCH_HALF_WIDTH_M, PLAYABLE_MARGIN_M } from '../model/pitch.ts'
import type { Command } from '../model/command.ts'
import { decide } from '../systems/ai/decide.ts'
import { NO_AI, step as stepWithAi, type Ai } from './step.ts'

/** These tests check the systems on their own: nobody moves unless a command says so. */
const step = (state: Parameters<typeof stepWithAi>[0], commands: readonly Command[]) =>
  stepWithAi(state, commands, NO_AI)

const NONE: readonly Command[] = []
const move = (player: number, direction: number | null): Command => ({
  type: 'move',
  player,
  direction,
})

const kick = (player: number, power: number): Command => ({ type: 'kick', player, power })

/** Steps a match for `ticks`, sending `script[tick]` at the ticks it names. */
const play = (ticks: number, script: Record<number, readonly Command[]> = {}) => {
  const state = createMatch(aSheet())
  for (let t = 0; t < ticks; t++) step(state, script[t] ?? NONE)
  return state
}

describe('step', () => {
  it('advances the tick by one', () => {
    expect(play(3).tick).toBe(3)
  })

  it('moves a player the way a move command points, and keeps the intent until it changes', () => {
    const before = createMatch(aSheet()).players[5]!
    const after = play(30, { 0: [move(5, 0)] }).players[5]!
    expect(after.x).toBeGreaterThan(before.x)
    expect(after.y).toBeCloseTo(before.y, 12)
    expect(after.facing).toBe(0)
  })

  it('accelerates to the player’s top speed and never past it', () => {
    const state = createMatch(aSheet())
    const top = state.players[5]!.params.topSpeedMPerTick
    step(state, [move(5, 256)])
    const speeds: number[] = []
    for (let t = 0; t < 200; t++) {
      step(state, NONE)
      const p = state.players[5]!
      speeds.push(Math.hypot(p.vx, p.vy))
    }
    expect(Math.max(...speeds)).toBeLessThanOrEqual(top + 1e-12)
    expect(speeds.at(-1)).toBeCloseTo(top, 12)
  })

  it('slows a player to a stop when the intent is cleared', () => {
    const state = play(60, { 0: [move(5, 256)], 30: [move(5, null)] })
    const p = state.players[5]!
    expect([p.vx, p.vy]).toEqual([0, 0])
  })

  it('keeps players within the playable area around the pitch', () => {
    const state = play(60 * 20, { 0: [move(5, 0), move(16, 768)] })
    for (const i of [5, 16]) {
      const p = state.players[i]!
      expect(Math.abs(p.x)).toBeLessThanOrEqual(PITCH_HALF_WIDTH_M + PLAYABLE_MARGIN_M)
      expect(Math.abs(p.y)).toBeLessThanOrEqual(PITCH_HALF_LENGTH_M + PLAYABLE_MARGIN_M)
    }
  })

  it('makes a substitution the command asks for, in the tick it is sent', () => {
    const state = createMatch(aSheet())
    step(state, [{ type: 'substitute', off: 9, on: 'home-sub-4' }])
    expect(state.players[9]!.id).toBe('home-sub-4')
    expect(state.events.some((e) => e.type === 'substitution')).toBe(true)
  })

  it('refuses a command for a player who is not on the pitch: that is a bug in the caller', () => {
    const state = createMatch(aSheet())
    expect(() => step(state, [move(22, 0)])).toThrow(/no player in slot 22/)
  })

  it('refuses a kick whose power is not a number', () => {
    const state = createMatch(aSheet())
    expect(() => step(state, [kick(9, Number.NaN)])).toThrow(/kick power must be a number/)
  })

  it('passes to a team-mate on a pass command, and refuses a pass whose power is not a number (#54)', () => {
    const state = createMatch(aSheet())
    state.players.forEach((p, i) => Object.assign(p, { x: -36, y: -50 + i * 4 }))
    Object.assign(state.players[9]!, { x: 0, y: -0.5, facing: 256 })
    Object.assign(state.players[7]!, { x: 7, y: 10 })
    Object.assign(state.ball, { x: 0, y: 0 })
    step(state, [{ type: 'pass', player: 9, power: 0.1 }])
    // Toward the team-mate up and to the right, not straight up the way the passer faces.
    expect(state.ball.vx).toBeGreaterThan(0.5 * state.ball.vy)
    expect(state.events.some((e) => e.type === 'shot')).toBe(false)
    expect(() => step(state, [{ type: 'pass', player: 9, power: Number.NaN }])).toThrow(
      /pass power must be a number/,
    )
  })

  it('scores when a player shoots past the keeper: the goal is in the event log', () => {
    const state = createMatch(aSheet())
    state.players.forEach((p, i) => {
      p.x = -36
      p.y = -50 + i * 4
    })
    const striker = state.players[9]!
    Object.assign(striker, { x: 0, y: 30, facing: 256 })
    Object.assign(state.ball, { x: 0, y: 30.5 })
    step(state, [kick(9, 0.4)])
    for (let t = 0; t < 120; t++) step(state, NONE)
    expect(state.events.filter((e) => e.type === 'goal')).toEqual([
      expect.objectContaining({ type: 'goal', side: 'home', scorer: 9, ownGoal: false }),
    ])
  })

  it('clamps a kick’s power to 0–1', () => {
    const shoot = (power: number) => {
      const state = createMatch(aSheet())
      Object.assign(state.players[9]!, { x: 0, y: -0.5, facing: 256 })
      step(state, [kick(9, power)])
      return state.ball.vy
    }
    expect(shoot(5)).toBe(shoot(1))
    expect(shoot(-3)).toBe(shoot(0))
  })
})

describe('a whole match, headless', () => {
  const BREAK = 120

  it.each([2, 3, 4] as const)('ends at the right tick for halves of %i minutes', (minutes) => {
    const state = createMatch(aSheet({ halfLengthMinutes: minutes }))
    // Nobody takes either kickoff, so each half's long wait adds the most, +5 (#18).
    const half = minutes * 60 * 60
    const end = 2 * (half + (5 * half) / 45) + BREAK
    for (let t = 0; t < end - 1; t++) step(state, NONE)
    expect(state.clock.phase).toBe('play')
    step(state, NONE)
    expect(state.clock.phase).toBe('fullTime')
    expect(state.events.map((e) => e.type)).toEqual([
      'stoppageTime',
      'halfTime',
      'stoppageTime',
      'fullTime',
    ])
  })

  it('reports what happened: a goal with its scorer and minute, the shot, possession', () => {
    const state = createMatch(aSheet({ halfLengthMinutes: 2 }))
    state.players.forEach((p, i) => {
      if (i !== 9) Object.assign(p, { x: -36, y: -50 + i * 4 })
    })
    Object.assign(state.players[9]!, { x: 0, y: 30, facing: 256 })
    Object.assign(state.ball, { x: 0, y: 30.5 })
    for (let t = 0; t < 1000; t++) step(state, NONE)
    step(state, [kick(9, 0.4)])
    while (state.clock.phase !== 'fullTime') step(state, NONE)
    const report = buildReport(state)
    expect(report.score).toEqual({ home: 1, away: 0 })
    expect(report.events).toEqual([
      expect.objectContaining({
        type: 'goal',
        scorer: state.players[9]!.id,
        at: { minute: 7, stoppage: 0 },
      }),
    ])
    expect(report.stats.home).toMatchObject({ shots: 1, shotsOnTarget: 1, possession: 100 })
    // Nobody takes the kickoff after the goal, so the long wait adds the most (#18).
    expect(state.events.find((e) => e.type === 'halfTime')).toMatchObject({
      at: { minute: 45, stoppage: 5 },
    })
  })

  it('lines both sides up for the second half at the other ends', () => {
    const state = createMatch(aSheet({ halfLengthMinutes: 2 }))
    const keeper = state.players[0]!
    while (state.clock.half === 1 || state.clock.phase !== 'play') step(state, NONE)
    expect(keeper.y).toBe(-keeper.kickoffY)
    expect(keeper.facing).toBe(768)
  })
})

describe('determinism (P2)', () => {
  const recorded: Record<number, readonly Command[]> = {
    0: [move(5, 100), move(16, 600)],
    40: [move(5, 300), move(9, 0)],
    60: [kick(9, 0.7)],
    90: [move(5, null)],
    120: [move(16, 1023)],
  }

  it('gives the same state hash when the same recorded commands are played twice', () => {
    expect(hashState(play(240, recorded))).toBe(hashState(play(240, recorded)))
  })

  it('gives a different hash when one command differs', () => {
    const changed = { ...recorded, 40: [move(5, 301), move(9, 0)] }
    expect(hashState(play(240, changed))).not.toBe(hashState(play(240, recorded)))
  })
})

describe('the AI and the human, together', () => {
  it('lets the AI play a whole match: both sides go for goal', () => {
    const state = createMatch(aSheet({ humanSide: 'none', halfLengthMinutes: 2 }))
    while (state.clock.phase !== 'fullTime') stepWithAi(state, NONE)
    const shots = state.events.filter((e) => e.type === 'shot')
    expect(shots.some((e) => e.side === 'home')).toBe(true)
    expect(shots.some((e) => e.side === 'away')).toBe(true)
  })

  it('the AI sends only the commands a human can send, for players the human does not control (P3)', () => {
    const state = createMatch(aSheet({ halfLengthMinutes: 2 }))
    const types = new Set<string>()
    let forHuman = 0
    const watched: Ai = (s, out) => {
      decide(s, out)
      for (let i = 0; i < out.count; i++) {
        const c = out.items[i]!
        types.add(c.type)
        if ('player' in c && c.player === s.control.player) forHuman += 1
      }
    }
    while (state.clock.phase !== 'fullTime') stepWithAi(state, NONE, watched)
    const human = ['kick', 'move', 'pass', 'tackle', 'steal', 'sprint']
    expect(human).toEqual(expect.arrayContaining([...types]))
    expect(types.has('move') && types.has('kick')).toBe(true)
    expect(forHuman).toBe(0)
  })

  it('takes a switch from the human, and refuses one in a match with no human', () => {
    const state = matchInPlay(aSheet())
    const before = state.control.player
    stepWithAi(state, [{ type: 'switch' }])
    expect(state.control.player).not.toBe(before)
    const none = createMatch(aSheet({ humanSide: 'none' }))
    expect(() => stepWithAi(none, [{ type: 'switch' }])).toThrow(/needs a human side/)
  })

  it('kicks off with a pass: the taker’s first touch, then the partner’s', () => {
    const state = createMatch(aSheet({ humanSide: 'none' }))
    const taker = state.restart.taker
    const touches: number[] = []
    for (let t = 0; t < 120 && touches.length < 2; t++) {
      stepWithAi(state, NONE)
      const last = state.ball.lastTouch
      if (last !== -1 && last !== touches.at(-1)) touches.push(last)
    }
    expect(touches[0]).toBe(taker)
    expect(state.players[touches[1]!]!.x).toBeGreaterThan(2)
    expect(state.players[touches[1]!]!.side).toBe('home')
  })

  it('lets the human take their side’s restart, aiming with the arrows', () => {
    const state = createMatch(aSheet({ humanSide: 'home' }))
    const taker = state.restart.taker
    stepWithAi(state, [{ type: 'move', player: taker, direction: 256 }])
    const p = state.players[taker]!
    expect([p.vx, p.vy, p.facing]).toEqual([0, 0, 256])
    for (let t = 0; t < 200; t++) stepWithAi(state, NONE)
    expect(state.restart.waiting).toBe(true)
    stepWithAi(state, [{ type: 'kick', player: taker, power: 0.3 }])
    expect(state.restart.waiting).toBe(false)
    expect(state.ball.vy).toBeGreaterThan(0)
  })
})
