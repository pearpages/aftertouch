import type { MatchSheet } from '@aftertouch/contract'
import { createMatch } from './model/create-match.ts'
import { NO_PLAYER, type MatchState } from './model/state.ts'

/**
 * For tests of one system: a match lined up for the kickoff but with the ball already in play,
 * so any player may touch it. Not part of the engine's API.
 */
export function matchInPlay(sheet: MatchSheet): MatchState {
  const state = createMatch(sheet)
  state.restart.waiting = false
  state.restart.taker = NO_PLAYER
  return state
}
