import { toAngle } from '../math/angle.ts'
import type { Command } from '../model/command.ts'
import type { MatchState } from '../model/state.ts'
import { advancePlayers } from '../systems/physics/players.ts'

/**
 * Advances the match one tick (1/60 s): applies this tick's commands, then each system in
 * order. Changes `state` in place and allocates nothing (P11). The same state and commands
 * always give the same next state (P2).
 *
 * Throws only on a bug in the caller: a command for a slot with no player.
 *
 * @example
 * step(state, [{ type: 'move', player: 9, direction: 256 }]) // slot 9 runs up the pitch
 */
export function step(state: MatchState, commands: readonly Command[]): void {
  for (const command of commands) applyCommand(state, command)
  advancePlayers(state)
  state.tick += 1
}

function applyCommand(state: MatchState, command: Command): void {
  const player = state.players[command.player]
  if (player === undefined) {
    throw new Error(
      `step: no player in slot ${command.player}; slots are 0–${state.players.length - 1}`,
    )
  }
  player.intent = command.direction === null ? null : toAngle(command.direction)
}
