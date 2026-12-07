import { aSheet } from '@aftertouch/contract/testing'
import { ANGLES, createMatch, step, type Command, type MatchState } from '@aftertouch/engine'

/** A known match for the replay (P2) and heap (P11) tests. */
export const SHEET = aSheet({ seed: 1993, halfLengthMinutes: 2 })

/** A recording: the commands sent at each tick, by tick. */
export type Recording = Map<number, readonly Command[]>

/**
 * Plays a whole match with a simple bot standing in for both humans, and records what it
 * sends: every half-second, each side's player nearest the ball runs at it, and kicks toward
 * the goal it attacks when the ball is at their feet. The bot reads the state; the recording
 * does not need it.
 */
export function record(): { recording: Recording; state: MatchState } {
  const state = createMatch(SHEET)
  const recording: Recording = new Map()
  while (state.clock.phase !== 'fullTime') {
    const commands = state.tick % 30 === 0 ? bot(state) : []
    if (commands.length > 0) recording.set(state.tick, commands)
    step(state, commands)
  }
  return { recording, state }
}

function bot(state: MatchState): Command[] {
  const commands: Command[] = []
  for (const side of ['home', 'away'] as const) {
    let nearest = -1
    let best = Infinity
    state.players.forEach((p, i) => {
      const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y)
      if (p.side === side && d < best) {
        nearest = i
        best = d
      }
    })
    const p = state.players[nearest]!
    const attacking = (side === 'home') === (state.clock.half === 1) ? 1 : -1
    const towards = (x: number, y: number) =>
      Math.round((Math.atan2(y - p.y, x - p.x) / (2 * Math.PI)) * ANGLES + ANGLES) % ANGLES
    if (best < 0.9) {
      commands.push({ type: 'move', player: nearest, direction: towards(0, attacking * 52.5) })
      commands.push({ type: 'kick', player: nearest, power: 0.6 })
    } else {
      commands.push({
        type: 'move',
        player: nearest,
        direction: towards(state.ball.x, state.ball.y),
      })
    }
  }
  return commands
}

export const NONE: readonly Command[] = []

export function replay(recording: Recording, from: MatchState = createMatch(SHEET)): MatchState {
  const state = from
  while (state.clock.phase !== 'fullTime') step(state, recording.get(state.tick) ?? NONE)
  return state
}
