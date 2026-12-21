import type { PlayerId } from '@aftertouch/contract'
import { matchMinute } from './clock.ts'
import { emit } from './events.ts'
import { NO_PLAYER, type BenchPlayer, type MatchState } from './state.ts'

/** Substitutions a side may make in a match (architecture: first-release rules). */
export const SUBS_PER_SIDE = 5

/**
 * The bench player `on` takes the place of the player in slot `off` (#168): the slot keeps
 * its spot, place and side, and gets the newcomer's id and params, fresh (full energy, no
 * card, standing, nothing under way). Logs a `substitution`. A rare event: only the log
 * allocates (P11, ADR-0013).
 *
 * Does nothing, as the laws refuse it, when the side has made `SUBS_PER_SIDE` subs, `off` is
 * out of play (sent off), `on` has already come on, or the match is over. Throws on a slot
 * with no player or an `on` not on that side's bench: a bug in the caller.
 *
 * @example substitute(state, 9, 'home-sub-4') // home's number 9 off, their fifth sub on
 */
export function substitute(state: MatchState, off: number, on: PlayerId): void {
  const slot = state.players[off]
  if (slot === undefined) {
    throw new Error(`step: no player in slot ${off}; slots are 0–${state.players.length - 1}`)
  }
  const bench = state.benches[slot.side]
  const newcomer = findBenchPlayer(bench.players, on)
  if (newcomer === undefined) {
    throw new Error(
      `step: '${on}' is not on ${slot.side}'s bench; a sub comes from the sheet's bench`,
    )
  }
  if (
    bench.subsMade >= SUBS_PER_SIDE ||
    newcomer.used ||
    slot.outOfPlay ||
    state.clock.phase === 'fullTime'
  ) {
    return
  }
  const leaving = slot.id
  newcomer.used = true
  bench.subsMade += 1
  slot.id = newcomer.id
  slot.params = newcomer.params
  slot.vx = 0
  slot.vy = 0
  slot.intent = null
  slot.sprinting = false
  slot.energy = 1
  slot.boosting = false
  slot.kickPower = -1
  slot.kickIsPass = false
  slot.tackleAsked = false
  slot.stealAsked = false
  slot.stealCooldownTicks = 0
  slot.graceTicks = 0
  slot.lockedOn = NO_PLAYER
  slot.tackleTicks = 0
  slot.sliding = false
  slot.downTicks = 0
  slot.diveTicks = 0
  slot.readTicks = 0
  slot.yellowCards = 0
  emit(state, {
    type: 'substitution',
    tick: state.tick,
    at: matchMinute(state),
    side: slot.side,
    slot: off,
    off: leaving,
    on: newcomer.id,
  })
}

function findBenchPlayer(players: readonly BenchPlayer[], id: PlayerId): BenchPlayer | undefined {
  for (let i = 0; i < players.length; i++) if (players[i]!.id === id) return players[i]
  return undefined
}
