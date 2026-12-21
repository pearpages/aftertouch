import { aSheet } from '@aftertouch/contract/testing'
import {
  ANGLES,
  createMatch,
  hashState,
  step,
  type Command,
  type MatchState,
} from '@aftertouch/engine'
import { createRecorder, type Recorder } from './recording.ts'

/** A short match for the replay tests: two 2-minute halves, the human at home. */
export const SHEET = aSheet({ seed: 1997, halfLengthMinutes: 2 })

/** Every this many ticks the test notes the state's hash, to compare a replay with. */
export const HASH_EVERY_TICKS = 457

/**
 * Plays `SHEET` to full time with a simple bot as the human, recording it as the match loop
 * does, and notes the state's hash every `HASH_EVERY_TICKS` (before that tick steps).
 * `afterStep` runs after each tick, with the recording so far.
 */
export function playRecorded(
  everyTicks?: number,
  afterStep?: (state: MatchState, recorder: Recorder) => void,
): {
  recorder: Recorder
  state: MatchState
  hashes: Map<number, string>
} {
  const state = createMatch(SHEET)
  const recorder = createRecorder(SHEET, state, everyTicks)
  const hashes = new Map<number, string>()
  while (state.clock.phase !== 'fullTime') {
    if (state.tick % HASH_EVERY_TICKS === 0) hashes.set(state.tick, hashState(state))
    const commands = state.tick % 6 === 0 ? bot(state) : []
    recorder.beforeStep(state, commands)
    step(state, commands)
    afterStep?.(state, recorder)
  }
  return { recorder, state, hashes }
}

/** Runs at the ball, and with it heads for goal and shoots from 30 m. */
function bot(state: MatchState): Command[] {
  const slot = state.control.player
  const player = state.players[slot]!
  const attacking = state.clock.half === 1 ? -state.homeEnd : state.homeEnd
  const towards = (x: number, y: number) =>
    Math.round((Math.atan2(y - player.y, x - player.x) / (2 * Math.PI)) * ANGLES + ANGLES) % ANGLES
  if (Math.hypot(player.x - state.ball.x, player.y - state.ball.y) >= 0.9)
    return [{ type: 'move', player: slot, direction: towards(state.ball.x, state.ball.y) }]
  const commands: Command[] = [
    { type: 'move', player: slot, direction: towards(0, attacking * 52.5) },
  ]
  if (state.restart.waiting || Math.abs(attacking * 52.5 - player.y) < 30)
    commands.push({ type: 'kick', player: slot, power: 0.6 })
  return commands
}
