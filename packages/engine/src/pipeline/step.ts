import { toAngle } from '../math/angle.ts'
import { commandBuffer, type Command, type CommandBuffer } from '../model/command.ts'
import type { MatchState } from '../model/state.ts'
import { forceBand } from '../model/tackle.ts'
import { substitute } from '../model/substitute.ts'
import { changeTactic } from '../model/tactic.ts'
import { heldDirection, type AftertouchStrategy } from '../systems/physics/aftertouch.ts'
import { decide } from '../systems/ai/decide.ts'
import { advanceClock } from '../systems/clock/advance-clock.ts'
import { updateControl } from '../systems/control/update-control.ts'
import { advanceBall } from '../systems/physics/ball.ts'
import { advanceKeepers } from '../systems/physics/keeper.ts'
import { advancePlayers } from '../systems/physics/players.ts'
import { advanceLocks } from '../systems/physics/lock.ts'
import { advanceTackles } from '../systems/physics/tackle.ts'
import { judge } from '../systems/referee/judge.ts'

/** Where aftertouch steering comes from (ADR-0012). Another scheme is one line here. */
const AFTERTOUCH: AftertouchStrategy = heldDirection

/**
 * Who decides for the players the human does not control: AI v0 by default. Tests of one
 * system pass `NO_AI` so nobody else moves; a later AI version is another function.
 */
export type Ai = (state: MatchState, out: CommandBuffer) => void
export const NO_AI: Ai = () => {}

/** The AI's commands for this tick: one buffer, emptied each tick, so it grows once (P11). */
const AI_COMMANDS: CommandBuffer = commandBuffer()

/**
 * Advances the match one tick (1/60 s): applies this tick's commands (the human's), picks the
 * human's player, applies the AI's commands for everyone else, then runs each system in order. Changes `state`
 * in place and allocates nothing (P11). The same state and commands
 * always give the same next state (P2).
 *
 * Throws only on a bug in the caller: a command for a slot with no player, a kick whose power
 * is not a number, or a switch in a match with no human.
 *
 * @example
 * step(state, [{ type: 'move', player: 9, direction: 256 }]) // slot 9 runs up the pitch
 */
export function step(state: MatchState, commands: readonly Command[], ai: Ai = decide): void {
  for (let i = 0; i < commands.length; i++) applyCommand(state, commands[i]!)
  updateControl(state)
  AI_COMMANDS.count = 0
  ai(state, AI_COMMANDS)
  for (let i = 0; i < AI_COMMANDS.count; i++) applyCommand(state, AI_COMMANDS.items[i]!)
  advanceLocks(state)
  advanceKeepers(state)
  advancePlayers(state)
  advanceTackles(state)
  advanceBall(state, AFTERTOUCH)
  judge(state)
  advanceClock(state)
  state.tick += 1
}

function applyCommand(state: MatchState, command: Command): void {
  if (command.type === 'switch') {
    if (state.control.side === 'none') {
      throw new Error('step: a switch command needs a human side; this match has none')
    }
    state.control.switchRequested = true
    return
  }
  if (command.type === 'tactic') {
    changeTactic(state, command.side, command.formation, command.tactic)
    return
  }
  if (command.type === 'substitute') {
    substitute(state, command.off, command.on)
    return
  }
  const player = state.players[command.player]
  if (player === undefined) {
    throw new Error(
      `step: no player in slot ${command.player}; slots are 0–${state.players.length - 1}`,
    )
  }
  if (command.type === 'sprint') {
    player.sprinting = command.on
    return
  }
  if (command.type === 'move') {
    player.intent = command.direction === null ? null : toAngle(command.direction)
    return
  }
  if (!Number.isFinite(command.power)) {
    throw new Error(
      `step: ${command.type} power must be a number from 0 to 1, got ${command.power}`,
    )
  }
  if (command.type === 'tackle') {
    player.tackleAsked = true
    player.tackleForce = forceBand(command.power)
    return
  }
  if (command.type === 'steal') {
    player.stealAsked = true
    player.stealForce = forceBand(command.power)
    return
  }
  player.kickPower = Math.min(1, Math.max(0, command.power))
  player.kickIsPass = command.type === 'pass'
}
