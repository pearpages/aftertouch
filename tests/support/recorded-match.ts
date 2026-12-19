import { aSheet } from '@aftertouch/contract/testing'
import { ANGLES, createMatch, step, type Command, type MatchState } from '@aftertouch/engine'

/** A known match for the replay (P2) and heap (P11) tests. */
export const SHEET = aSheet({ seed: 1997, halfLengthMinutes: 2 })

/** The bot's one substitution: who comes on, and when (a tick the bot plays on). */
export const SUB_AT_TICK = 2400
export const SUB_ON = SHEET.home.bench.at(-1)!.id

/** A recording: the commands sent at each tick, by tick. */
export type Recording = Map<number, readonly Command[]>

/**
 * Plays a whole match with a simple bot standing in for the human at home, against the AI,
 * and records what it sends: every tenth of a second the controlled player runs at the ball;
 * with the ball at their feet they head for the goal they attack and shoot from 30 m, or kick at
 * once to take a restart, and clear it at full power when they have the keeper; every 10 seconds it asks to switch player, and at 40 s it brings on the last bench player for the number 9 (#168). The bot reads the state; the recording does not need it.
 */
export function record(): { recording: Recording; state: MatchState } {
  const state = createMatch(SHEET)
  const recording: Recording = new Map()
  while (state.clock.phase !== 'fullTime') {
    const commands = state.tick % 6 === 0 ? bot(state) : []
    if (commands.length > 0) recording.set(state.tick, commands)
    step(state, commands)
  }
  return { recording, state }
}

function bot(state: MatchState): Command[] {
  const slot = state.control.player
  const p = state.players[slot]!
  // Home attacks away from the end the toss gave it, and the ends change at half-time.
  const attacking = state.clock.half === 1 ? -state.homeEnd : state.homeEnd
  const towards = (x: number, y: number) =>
    Math.round((Math.atan2(y - p.y, x - p.x) / (2 * Math.PI)) * ANGLES + ANGLES) % ANGLES
  const commands: Command[] = []
  if (state.tick % 600 === 0) commands.push({ type: 'switch' })
  if (state.tick === SUB_AT_TICK) commands.push({ type: 'substitute', off: 9, on: SUB_ON })
  if (Math.hypot(p.x - state.ball.x, p.y - state.ball.y) < 0.9) {
    commands.push({ type: 'move', player: slot, direction: towards(0, attacking * 52.5) })
    if (p.position === 'GK') {
      commands.push({ type: 'kick', player: slot, power: 1 })
    } else if (state.restart.waiting || Math.abs(attacking * 52.5 - p.y) < 30) {
      commands.push({ type: 'kick', player: slot, power: 0.6 })
    }
  } else {
    commands.push({ type: 'move', player: slot, direction: towards(state.ball.x, state.ball.y) })
  }
  return commands
}

export const NONE: readonly Command[] = []

export function replay(recording: Recording, from: MatchState = createMatch(SHEET)): MatchState {
  const state = from
  while (state.clock.phase !== 'fullTime') step(state, recording.get(state.tick) ?? NONE)
  return state
}
