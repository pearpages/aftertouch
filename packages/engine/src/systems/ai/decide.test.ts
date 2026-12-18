import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { commandBuffer, type Command } from '../../model/command.ts'
import { matchInPlay as createMatch } from '../../testing.ts'
import { GOAL_HALF_WIDTH_M, PITCH_HALF_LENGTH_M } from '../../model/pitch.ts'
import { angleOf, cosOf, sinOf } from '../../math/angle.ts'
import { NO_PLAYER, type MatchState } from '../../model/state.ts'
import {
  AI_PENALTY_AIM_TICKS,
  AI_PENALTY_INSIDE_POST_M,
  AI_RESTART_DELAY_TICKS,
  AI_RESTART_POWER,
  ATTACK_PUSH_M,
  KEEPER_HOLD_TICKS,
  BLOCK_SIDEWAYS,
  DEEPEST_FROM_GOAL_LINE_M,
  LANE_CLEAR_M,
  LANE_EVERY_TICKS,
  LANE_STEP_M,
  SUPPORT_FAR_M,
  SUPPORT_NEAR_M,
} from '../../model/tuning/ai.ts'
import { decide } from './decide.ts'

/** A match the AI plays on both sides, everyone on their kickoff spot (the pair at the centre too), the ball in play. */
const aiMatch = () => {
  const state = createMatch(aSheet({ humanSide: 'none' }))
  for (const p of state.players) Object.assign(p, { x: p.kickoffX, y: p.kickoffY })
  return state
}

const decisions = (state: MatchState): Command[] => {
  const out = commandBuffer()
  decide(state, out)
  return out.items.slice(0, out.count)
}
const forSlot = (state: MatchState, slot: number) =>
  decisions(state).filter((c) => 'player' in c && c.player === slot)

describe('AI v0', () => {
  it('sends the outfield player nearest the ball after it', () => {
    const state = aiMatch()
    Object.assign(state.ball, { x: 20, y: 0 })
    Object.assign(state.players[9]!, { x: 10, y: 0 })
    expect(forSlot(state, 9)).toContainEqual({ type: 'move', player: 9, direction: 0 })
  })

  it('dribbles at goal and shoots in range when the ball is at their feet', () => {
    const state = aiMatch()
    const goalY = PITCH_HALF_LENGTH_M // home attacks +y in the first half
    Object.assign(state.players[9]!, { x: 0, y: goalY - 20, facing: 256 })
    Object.assign(state.ball, { x: 0, y: goalY - 19.5, carrier: 9, lastTouch: 9 })
    expect(forSlot(state, 9)).toEqual([
      { type: 'move', player: 9, direction: 256 },
      expect.objectContaining({ type: 'kick', player: 9 }),
    ])
    Object.assign(state.players[9]!, { y: -10 })
    Object.assign(state.ball, { y: -9.5 })
    expect(forSlot(state, 9).map((c) => c.type)).toEqual(['move'])
  })

  it('runs on at a loose ball just out of touching reach, not off towards goal', () => {
    const state = aiMatch()
    // 0.8 m behind them, away from the goal they attack (+y): nearer than it used to count as
    // "at their feet", but not yet theirs. They turn back for it, not on for goal.
    Object.assign(state.players[9]!, { x: 0, y: 10, facing: 256 })
    Object.assign(state.ball, { x: 0, y: 9.2, carrier: NO_PLAYER, lastTouch: 20 })
    const sent = forSlot(state, 9)
    expect(sent.map((c) => c.type)).not.toContain('kick')
    expect(sent).toContainEqual({ type: 'move', player: 9, direction: 768 })
  })

  it('keeps the others in their place in the team, sending nothing once there', () => {
    const state = aiMatch()
    const outfield = (c: Command) => c.type === 'move' && state.players[c.player]!.position !== 'GK'
    // At kickoff only each side's player nearest the ball moves: the chasers.
    expect(
      decisions(state)
        .filter(outfield)
        .map((c) => 'player' in c && c.player),
    ).toEqual([9, 20])
    // With the ball up the pitch the block follows it: the home midfield moves up.
    Object.assign(state.ball, { y: 30 })
    expect(forSlot(state, 5)).toEqual([{ type: 'move', player: 5, direction: 256 }])
  })

  it.each([1, 2] as const)(
    'never lets the back line drop to the keeper, however deep the ball is, in half %i (#58)',
    (half) => {
      const state = aiMatch()
      state.clock.half = half
      const own = half === 1 ? -1 : 1 // the end home defends
      const mirror = half === 1 ? 1 : -1
      // The ball in home's goal area, with a team-mate on it, so the defender below holds.
      Object.assign(state.ball, { x: 10, y: own * (PITCH_HALF_LENGTH_M - 2) })
      Object.assign(state.players[3]!, { x: 10, y: own * (PITCH_HALF_LENGTH_M - 3) })
      const defender = state.players[2]!
      const holdAt = own * (PITCH_HALF_LENGTH_M - DEEPEST_FROM_GOAL_LINE_M)
      // At the goal-area line they are in place: no deeper.
      const shifted = mirror * defender.kickoffX + BLOCK_SIDEWAYS * state.ball.x
      Object.assign(defender, { x: shifted, y: holdAt, intent: null })
      expect(forSlot(state, 2)).toEqual([])
      // On the line beside the keeper, they step back out.
      defender.y = own * (PITCH_HALF_LENGTH_M - 1)
      expect(forSlot(state, 2)).toEqual([
        { type: 'move', player: 2, direction: own < 0 ? 256 : 768 },
      ])
    },
  )
})

describe('the block moves with the play (#77)', () => {
  /** Whether slot `i`, put on (x, y), holds there: no move at all. Home attacks +y in half 1. */
  const holds = (state: MatchState, i: number, x: number, y: number) => {
    Object.assign(state.players[i]!, { x, y, intent: null })
    return forSlot(state, i).length === 0
  }
  /** Home has the ball 30 m up the pitch, at the feet of forward 10. */
  const attacking = (ballX = 0) => {
    const state = aiMatch()
    Object.assign(state.players[10]!, { x: ballX, y: 29.5 })
    Object.assign(state.ball, { x: ballX, y: 30, lastTouch: 10 })
    return state
  }

  it('attacking, carries midfield and attack with the ball, the forward line level with it', () => {
    const state = attacking()
    const fw = state.players[9]!
    const mf = state.players[5]!
    expect(fw.position).toBe('FW')
    expect(mf.position).toBe('MF')
    const fwY = fw.kickoffY + 30 + ATTACK_PUSH_M
    expect(fwY).toBeCloseTo(30, 0)
    expect(holds(state, 9, fw.kickoffX, fwY)).toBe(true)
    expect(holds(state, 9, fw.kickoffX, fwY - 3)).toBe(false)
    expect(holds(state, 5, mf.kickoffX, mf.kickoffY + 30 + ATTACK_PUSH_M)).toBe(true)
  })

  it('attacking, brings the defenders up too, but never past halfway', () => {
    const state = attacking()
    const df = state.players[2]!
    expect(df.position).toBe('DF')
    expect(df.kickoffY + 30 + ATTACK_PUSH_M).toBeGreaterThan(0)
    expect(holds(state, 2, df.kickoffX, 0)).toBe(true)
    Object.assign(state.ball, { y: 10 })
    Object.assign(state.players[10]!, { y: 9.5 })
    expect(holds(state, 2, df.kickoffX, df.kickoffY + 10 + ATTACK_PUSH_M)).toBe(true)
  })

  it('defending, follows the ball fully, a high press, with no push', () => {
    const state = attacking()
    Object.assign(state.ball, { lastTouch: 20 }) // away has it
    const mf = state.players[5]!
    expect(holds(state, 5, mf.kickoffX, mf.kickoffY + 30)).toBe(true)
  })

  it("shifts toward the ball's side by 30% of its x", () => {
    const state = attacking(20)
    const mf = state.players[5]!
    expect(holds(state, 5, mf.kickoffX + 6, mf.kickoffY + 30 + ATTACK_PUSH_M)).toBe(true)
    expect(holds(state, 5, mf.kickoffX, mf.kickoffY + 30 + ATTACK_PUSH_M)).toBe(false)
  })
})

describe('the tactic moves the block and sets the press (ADR-0021)', () => {
  const holds = (state: MatchState, i: number, x: number, y: number) => {
    Object.assign(state.players[i]!, { x, y, intent: null })
    return forSlot(state, i).length === 0
  }

  it('lifts the line 12 m and the push 4 m at 100, the midfielder holding there', () => {
    const state = aiMatch()
    Object.assign(state.players[10]!, { x: 0, y: 29.5 })
    Object.assign(state.ball, { x: 0, y: 30, lastTouch: 10 })
    state.teams.home.tactic = 100
    const mf = state.players[5]!
    expect(holds(state, 5, mf.kickoffX, mf.kickoffY + 30 + ATTACK_PUSH_M + 4 + 12)).toBe(true)
    expect(holds(state, 5, mf.kickoffX, mf.kickoffY + 30 + ATTACK_PUSH_M)).toBe(false)
  })

  it('sends two at a carrier from 70 in their half, three from 90, and nobody far off below 50', () => {
    const state = aiMatch()
    const carrier = state.players.findIndex((p) => p.side === 'away' && p.position === 'FW')
    Object.assign(state.players[carrier]!, { x: 0, y: 20 })
    Object.assign(state.ball, { x: 0, y: 20.5, lastTouch: carrier, carrier })
    // Three home players close round the ball, everyone else on their place well behind.
    Object.assign(state.players[9]!, { x: -3, y: 16 })
    Object.assign(state.players[10]!, { x: 3, y: 15 })
    Object.assign(state.players[6]!, { x: 0, y: 12 })
    const home = [9, 10, 6]
    /** How many of the three nearest are sent straight at the ball. */
    const pressing = (tactic: number) => {
      state.teams.home.tactic = tactic
      return home.filter((i) => {
        const p = state.players[i]!
        const move = forSlot(state, i).find((c) => c.type === 'move')
        const toBall = angleOf(state.ball.x - p.x, state.ball.y - p.y)
        return (
          move?.type === 'move' &&
          move.direction !== null &&
          Math.abs(move.direction - toBall) <= 32
        )
      }).length
    }
    expect(pressing(50)).toBe(1)
    expect(pressing(70)).toBe(2) // y 20 is their half
    expect(pressing(90)).toBe(3)
    expect(pressing(0)).toBe(0) // 75 m from our line, beyond the 25 m zone
  })
})

describe('off the ball, looking for a passing angle (#104)', () => {
  /** Home forward 10 has the ball 30 m up; forward 9 stands on their place in the block. */
  const attacking = () => {
    const state = aiMatch()
    Object.assign(state.players[10]!, { x: 0, y: 29.5 })
    Object.assign(state.ball, { x: 0, y: 30, lastTouch: 10 })
    const fw = state.players[9]!
    Object.assign(fw, { x: fw.kickoffX, y: fw.kickoffY + 30 + ATTACK_PUSH_M, intent: null })
    // Everyone else away from the play, so only the opponents placed here cut a lane.
    for (const p of state.players) if (p.side === 'away') Object.assign(p, { x: 30, y: -40 })
    // Two midfielders nearer the ball are its support (#107), so 9 keeps to the block.
    Object.assign(state.players[7]!, { x: -4, y: 26 })
    Object.assign(state.players[8]!, { x: 4, y: 26 })
    // Forward 9 chooses on the ticks when (tick + slot) is a multiple of LANE_EVERY_TICKS.

    state.tick = LANE_EVERY_TICKS - 9
    return state
  }
  /** Away 20 stands 1.5 m in front of forward 9, on the lane from the ball: the usual marking. */
  const cutLane = (state: MatchState) => {
    const fw = state.players[9]!
    const length = Math.hypot(fw.x, fw.y - 30)
    Object.assign(state.players[20]!, {
      x: fw.x - (1.5 * fw.x) / length,
      y: fw.y - (1.5 * (fw.y - 30)) / length,
    })
  }
  /** The nearest opponent to the lane from the ball to (x, y). */
  const clearance = (state: MatchState, x: number, y: number) => {
    const { ball } = state
    let nearest = Infinity
    for (const q of state.players) {
      if (q.side !== 'away') continue
      for (let t = 0; t <= 1; t += 0.01) {
        const d = Math.hypot(ball.x + t * (x - ball.x) - q.x, ball.y + t * (y - ball.y) - q.y)
        nearest = Math.min(nearest, d)
      }
    }
    return nearest
  }

  it('holds their place while its lane from the ball is clear', () => {
    const state = attacking()
    decisions(state)
    expect(state.players[9]!.spot).toBe(-1)
  })

  it('steps to a spot 4 m around their place, out of the lane, when an opponent stands in it', () => {
    const state = attacking()
    const fw = state.players[9]!
    cutLane(state)
    expect(clearance(state, fw.x, fw.y)).toBeLessThan(LANE_CLEAR_M)
    const moves = forSlot(state, 9)
    expect(fw.spot).not.toBe(-1)
    const x = fw.x + LANE_STEP_M * cosOf(fw.spot * 128)
    const y = fw.y + LANE_STEP_M * sinOf(fw.spot * 128)
    expect(clearance(state, x, y)).toBeGreaterThan(LANE_CLEAR_M - 0.05)
    expect(moves).toContainEqual(expect.objectContaining({ type: 'move', player: 9 }))
  })

  it('chooses only every 0.25 s, and goes back to their place once the side loses the ball', () => {
    const state = attacking()
    const fw = state.players[9]!
    cutLane(state)
    state.tick += 1
    decisions(state)
    expect(fw.spot).toBe(-1)
    state.tick -= 1
    decisions(state)
    expect(fw.spot).not.toBe(-1)
    Object.assign(state.ball, { lastTouch: 20 })
    decisions(state)
    expect(fw.spot).toBe(-1)
  })
})

describe('AI v0, the keeper', () => {
  it('keeps the keeper on the line, and sends them across to meet a shot', () => {
    const state = aiMatch()
    const keeper = state.players[0]!
    Object.assign(keeper, { x: 0, y: -PITCH_HALF_LENGTH_M + 1 })
    expect(forSlot(state, 0)).toEqual([])
    Object.assign(state.ball, { x: 0, y: -30, vx: 4 / 60, vy: -20 / 60 })
    expect(forSlot(state, 0)).toEqual([{ type: 'move', player: 0, direction: expect.any(Number) }])
    const [move] = forSlot(state, 0)
    // Toward +x along the line: a direction within a quarter turn of 0.
    const d = (move as { direction: number }).direction
    expect(d < 256 || d > 768).toBe(true)
  })

  it('has the keeper with the ball pass to the nearest free team-mate, or clear it when nobody is free (#59)', () => {
    const state = aiMatch()
    const keeperY = -PITCH_HALF_LENGTH_M + 3
    // Everyone else far away; two home team-mates in front of the keeper.
    state.players.forEach((p, i) => Object.assign(p, { x: -30 + (i % 11) * 5, y: i < 11 ? 0 : 45 }))
    Object.assign(state.players[0]!, { x: 0, y: keeperY, facing: 256, intent: null })
    Object.assign(state.ball, { x: 0, y: keeperY + 0.5, lastTouch: 0, carrier: 0 })
    Object.assign(state.players[2]!, { x: 10, y: keeperY + 12 }) // free, 15.6 m off
    Object.assign(state.players[3]!, { x: -4, y: keeperY + 4 }) // too near: under 8 m
    const sent = forSlot(state, 0)
    expect(sent).toContainEqual({ type: 'move', player: 0, direction: expect.any(Number) })
    const pass = sent.find((c) => c.type === 'pass')
    expect(pass).toMatchObject({ type: 'pass', player: 0 })
    expect((pass as { power: number }).power).toBe(0)
    expect(sent.map((c) => c.type)).not.toContain('kick')
    // A nearer team-mate in the way, inside the pass cone: the pass would go to them, so it clears.
    const inTheWay = { x: state.players[4]!.x, y: state.players[4]!.y }
    Object.assign(state.players[4]!, { x: 4, y: keeperY + 5 })
    expect(forSlot(state, 0).map((c) => c.type)).toContain('kick')
    Object.assign(state.players[4]!, inTheWay)
    // Marked: an opponent beside the only free team-mate, so the keeper clears it.
    Object.assign(state.players[14]!, { x: 11, y: keeperY + 12 })
    const cleared = forSlot(state, 0).map((c) => c.type)
    expect(cleared).toContain('kick')
    expect(cleared).not.toContain('pass')
  })

  it('has the keeper hold a caught ball a second before playing it out (#45)', () => {
    const state = aiMatch()
    const keeperY = -PITCH_HALF_LENGTH_M + 3
    state.players.forEach((p, i) => Object.assign(p, { x: -30 + (i % 11) * 5, y: i < 11 ? 0 : 45 }))
    Object.assign(state.players[0]!, { x: 0, y: keeperY, facing: 256, intent: null })
    Object.assign(state.ball, { x: 0, y: keeperY, lastTouch: 0, carrier: 0, hands: 0 })
    state.ball.handsTicks = KEEPER_HOLD_TICKS - 1
    expect(forSlot(state, 0).map((c) => c.type)).not.toContain('kick')
    expect(forSlot(state, 0).map((c) => c.type)).not.toContain('pass')
    state.ball.handsTicks = KEEPER_HOLD_TICKS
    const out = forSlot(state, 0).map((c) => c.type)
    expect(out.includes('kick') || out.includes('pass')).toBe(true)
  })

  it('never decides for the player the human controls', () => {
    const state = createMatch(aSheet({ humanSide: 'home' }))
    Object.assign(state.ball, { x: 20, y: 0 })
    expect(forSlot(state, state.control.player)).toEqual([])
  })

  it('stands everyone still while the ball is dead', () => {
    const state = aiMatch()
    state.players[9]!.intent = 0
    state.restart.inTicks = 30
    expect(decisions(state)).toEqual([{ type: 'move', player: 9, direction: null }])
  })

  it('takes its restart after a short pause, and has everyone else stand meanwhile', () => {
    const state = createMatch(aSheet({ humanSide: 'none' }))
    state.restart.waiting = true
    state.restart.taker = 9
    state.restart.waitedTicks = AI_RESTART_DELAY_TICKS - 1
    expect(decisions(state).filter((c) => c.type === 'kick')).toEqual([])
    state.restart.waitedTicks = AI_RESTART_DELAY_TICKS
    expect(decisions(state).filter((c) => c.type === 'kick')).toEqual([
      { type: 'kick', player: 9, power: AI_RESTART_POWER.kickoff },
    ])
  })

  it('tackles an opponent who has the ball close by', () => {
    const state = aiMatch()
    Object.assign(state.ball, { x: 0, y: 10, lastTouch: 20 })
    Object.assign(state.players[20]!, { x: 0, y: 10.8 })
    Object.assign(state.players[9]!, { x: 0, y: 8.5 })
    expect(forSlot(state, 9)).toContainEqual({ type: 'tackle', player: 9, power: 0.6 })
    state.players[9]!.downTicks = 10
    expect(forSlot(state, 9).map((c) => c.type)).not.toContain('tackle')
    // Booked, they no longer slide in; slowed down, they still tackle standing.
    Object.assign(state.players[9]!, { downTicks: 0, yellowCards: 1, vx: 0.12, vy: 0 })
    expect(forSlot(state, 9).map((c) => c.type)).not.toContain('tackle')
    Object.assign(state.players[9]!, { vx: 0 })
    expect(forSlot(state, 9)).toContainEqual({ type: 'tackle', player: 9, power: 0.6 })
  })

  it('never slides in their own box, where a foul is a penalty, only tackles standing (#67)', () => {
    const state = aiMatch() // home defends −y in the first half
    Object.assign(state.ball, { x: 0, y: -45, lastTouch: 20 })
    Object.assign(state.players[20]!, { x: 0, y: -44.2 })
    Object.assign(state.players[9]!, { x: 0, y: -46.5, vx: 0.12, vy: 0 })
    expect(forSlot(state, 9).map((c) => c.type)).not.toContain('tackle')
    Object.assign(state.players[9]!, { vx: 0 })
    expect(forSlot(state, 9)).toContainEqual({ type: 'tackle', player: 9, power: 0.6 })
  })

  it('steals instead of tackling once locked on the carrier, and waits after a failed steal (#57)', () => {
    const state = aiMatch()
    Object.assign(state.ball, { x: 0, y: 10, lastTouch: 20 })
    Object.assign(state.players[20]!, { x: 0, y: 10.8 })
    Object.assign(state.players[9]!, { x: 0, y: 8.8, lockedOn: 20 })
    const types = forSlot(state, 9).map((c) => c.type)
    expect(types).toContain('steal')
    expect(types).not.toContain('tackle')
    state.players[9]!.stealCooldownTicks = 10
    expect(forSlot(state, 9).map((c) => c.type)).not.toContain('steal')
  })

  it('sprints the chaser to a ball more than 5 m away, and stops near it (#56)', () => {
    const state = aiMatch()
    Object.assign(state.ball, { x: 20, y: 0 })
    Object.assign(state.players[9]!, { x: 10, y: 0 })
    expect(forSlot(state, 9)).toContainEqual({ type: 'sprint', player: 9, on: true })
    state.players[9]!.sprinting = true
    expect(forSlot(state, 9).map((c) => c.type)).not.toContain('sprint')
    Object.assign(state.players[9]!, { x: 17 })
    expect(forSlot(state, 9)).toContainEqual({ type: 'sprint', player: 9, on: false })
  })

  it('aims a penalty just inside a post before taking it (#17)', () => {
    const state = createMatch(aSheet({ humanSide: 'none' }))
    const goalY = PITCH_HALF_LENGTH_M // home attacks +y
    Object.assign(state.restart, { waiting: true, taker: 9, kind: 'penalty', waitedTicks: 0 })
    Object.assign(state.players[9]!, { x: 0, y: goalY - 11.6 })
    state.restart.waitedTicks = AI_PENALTY_AIM_TICKS
    const aim = decisions(state).find((c) => c.type === 'move' && c.player === 9)
    const inside = GOAL_HALF_WIDTH_M - AI_PENALTY_INSIDE_POST_M
    expect([angleOf(-inside, 11.6), angleOf(inside, 11.6)]).toContain(
      aim?.type === 'move' ? aim.direction : undefined,
    )
    state.restart.waitedTicks = AI_RESTART_DELAY_TICKS
    expect(decisions(state).filter((c) => c.type === 'kick')).toEqual([
      { type: 'kick', player: 9, power: AI_RESTART_POWER.penalty },
    ])
  })

  it('decides nothing for a sent-off player', () => {
    const state = aiMatch()
    Object.assign(state.ball, { x: 20, y: 0 })
    Object.assign(state.players[9]!, { x: 10, y: 0, outOfPlay: true })
    expect(forSlot(state, 9)).toEqual([])
  })

  it('sends a still player nothing, and the next nearest goes for the ball instead (#85)', () => {
    const state = aiMatch()
    Object.assign(state.ball, { x: 20, y: 0 })
    Object.assign(state.players[9]!, { x: 10, y: 0, still: true })
    Object.assign(state.players[10]!, { x: 5, y: 0 })
    expect(forSlot(state, 9)).toEqual([])
    expect(forSlot(state, 10)).toContainEqual({ type: 'move', player: 10, direction: 0 })
  })

  it('leaves the runner of its own pass into space to run onto it, and sends nobody else after it (#92)', () => {
    const state = aiMatch()
    Object.assign(state.ball, {
      x: 10,
      y: 5,
      vx: 0,
      vy: 0.3,
      lastTouch: 6,
      passTo: 9,
      passIntoSpace: true,
    })
    Object.assign(state.players[9]!, { x: 20, y: 15, intent: 0 })
    // Home 10 is nearest the ball and 10 m off it: without a runner they would chase, sprinting.
    Object.assign(state.players[10]!, { x: 10, y: -5 })
    expect(forSlot(state, 9)).toContainEqual({ type: 'move', player: 9, direction: null })
    expect(forSlot(state, 10)).not.toContainEqual({ type: 'sprint', player: 10, on: true })
  })
  it('stands the receiver of its own pass to their feet where it was aimed, the block moving on (#106)', () => {
    const state = aiMatch()
    // Home has the ball and passes up the pitch: the block, pushed on, would carry 9 off.
    Object.assign(state.ball, {
      x: 0,
      y: 10,
      vx: 0.3,
      vy: 0,
      lastTouch: 6,
      passTo: 9,
      passIntoSpace: false,
    })
    Object.assign(state.players[9]!, { x: 15, y: 10, intent: 256 })
    expect(forSlot(state, 9)).toContainEqual({ type: 'move', player: 9, direction: null })
  })
})

describe('supporting the ball (#107)', () => {
  /**
   * Home 10 has the ball 30 m up, pressed by away 21 from in front; home 9 is the nearest
   * off-ball team-mate, back-left of it.
   */
  const supporting = () => {
    const state = aiMatch()
    Object.assign(state.players[10]!, { x: 0, y: 29.5 })
    Object.assign(state.ball, { x: 0, y: 30, lastTouch: 10 })
    Object.assign(state.players[9]!, { x: -9, y: 21, intent: null })
    for (const p of state.players) if (p.side === 'away') Object.assign(p, { x: 30, y: -40 })
    Object.assign(state.players[21]!, { x: 0, y: 36 })
    state.tick = LANE_EVERY_TICKS - 9
    return state
  }
  /** Where spot `k` (8–23) of a support lies around the ball. */
  const supportAt = (state: MatchState, k: number) => {
    const r = k < 16 ? SUPPORT_NEAR_M : SUPPORT_FAR_M
    return {
      x: state.ball.x + r * cosOf((k % 8) * 128),
      y: state.ball.y + r * sinOf((k % 8) * 128),
    }
  }

  it('takes the spot near or far from the ball nearest them, whatever the block says', () => {
    const state = supporting()
    decisions(state)
    const fw = state.players[9]!
    expect(fw.spot).toBeGreaterThanOrEqual(8)
    const at = supportAt(state, fw.spot)
    // The nearest of the 16 spots to (-9, 21) is 14 m back-left of the ball.
    expect(Math.hypot(at.x - fw.x, at.y - fw.y)).toBeLessThan(3)
  })

  it('holds the shape instead when no rival presses the carrier', () => {
    const state = supporting()
    Object.assign(state.players[21]!, { x: 30, y: -40 })
    decisions(state)
    expect(state.players[9]!.spot).toBeLessThan(8)
  })

  it('leaves a spot whose lane an opponent cuts, or that a team-mate already holds', () => {
    const state = supporting()
    const first = supportAt(state, (decisions(state), state.players[9]!.spot))
    // An opponent on the lane to that spot.
    Object.assign(state.players[20]!, { x: first.x / 2, y: (first.y + 30) / 2 })
    decisions(state)
    expect(supportAt(state, state.players[9]!.spot)).not.toEqual(first)
    // A team-mate standing on it.
    Object.assign(state.players[20]!, { x: 30, y: -40 })
    Object.assign(state.players[6]!, { x: first.x, y: first.y })
    decisions(state)
    expect(supportAt(state, state.players[9]!.spot)).not.toEqual(first)
  })
})
