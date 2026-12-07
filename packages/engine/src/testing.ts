import type { MatchSheet } from '@aftertouch/contract'
import { createMatch } from './model/create-match.ts'
import type { MatchState } from './model/state.ts'

// The scenarios (#84): `@aftertouch/engine/testing`, for the client's scenario runner and tests.
export {
  placeScenario,
  scenarioEnd,
  slotOf,
  type PlayerRef,
  type Scenario,
  type ScenarioEnd,
  type ScenarioPlayer,
} from './scenarios/scenario.ts'
export { SCENARIOS } from './scenarios/catalogue.ts'

/**
 * For tests of one system: a match lined up for the kickoff but with the ball already in play,
 * so any player may touch it. Not part of the engine's API.
 */
export function matchInPlay(sheet: MatchSheet): MatchState {
  const state = createMatch(sheet)
  state.restart.waiting = false
  state.restart.taker = -1
  return state
}
