import type { MatchState } from './state.ts'

/**
 * A short fingerprint of the whole match state, to check that a replay is bit-identical (P2).
 * FNV-1a over the state as JSON, whose number formatting is exact and the same everywhere.
 * Not for the hot path: it allocates.
 *
 * @example hashState(a) === hashState(b) // the two matches are in the same state
 */
export function hashState(state: MatchState): string {
  const text = JSON.stringify(state)
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}
