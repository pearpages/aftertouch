import { toAngle } from '../math/angle.ts'
import type { Command } from '../model/command.ts'
import type { MatchState } from '../model/state.ts'
import { heldDirection, type AftertouchStrategy } from '../systems/physics/aftertouch.ts'
import { advanceClock } from '../systems/clock/advance-clock.ts'
import { advanceBall } from '../systems/physics/ball.ts'
import { advancePlayers } from '../systems/physics/players.ts'
import { judge } from '../systems/referee/judge.ts'

/** Where aftertouch steering comes from (ADR-0012). Another scheme is one line here. */
const AFTERTOUCH: AftertouchStrategy = heldDirection

/**
 * Advances the match one tick (1/60 s): applies this tick's commands, then each system in
 * order. Changes `state` in place and allocates nothing (P11). The same state and commands
 * always give the same next state (P2).
 *
 * Throws only on a bug in the caller: a command for a slot with no player, or a kick whose
 * power is not a number.
 *
 * @example
 * step(state, [{ type: 'move', player: 9, direction: 256 }]) // slot 9 runs up the pitch
 */
export function step(state: MatchState, commands: readonly Command[]): void {
  for (let i = 0; i < commands.length; i++) applyCommand(state, commands[i]!)
  advancePlayers(state)
  advanceBall(state, AFTERTOUCH)
  judge(state)
  advanceClock(state)
  state.tick += 1
}

function applyCommand(state: MatchState, command: Command): void {
  const player = state.players[command.player]
  if (player === undefined) {
    throw new Error(
      `step: no player in slot ${command.player}; slots are 0–${state.players.length - 1}`,
    )
  }
  if (command.type === 'move') {
    player.intent = command.direction === null ? null : toAngle(command.direction)
    return
  }
  if (!Number.isFinite(command.power)) {
    throw new Error(`step: kick power must be a number from 0 to 1, got ${command.power}`)
  }
  player.kickPower = Math.min(1, Math.max(0, command.power))
}
