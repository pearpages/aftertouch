import type { MatchState } from './state.ts'

/**
 * A step a system takes for one player slot. Write it once at module level, never inside the
 * tick: a function made there would be a new object each tick (P11).
 */
export type PlayerStep = (state: MatchState, slot: number) => void

/**
 * Runs `step` for each keeper still in play, in slot order. Allocates nothing (P11).
 *
 * @example forEachKeeper(state, reactKeeper)
 */
export function forEachKeeper(state: MatchState, step: PlayerStep): void {
  for (let slot = 0; slot < state.players.length; slot++) {
    const player = state.players[slot]!
    if (player.position === 'GK' && !player.outOfPlay) step(state, slot)
  }
}
