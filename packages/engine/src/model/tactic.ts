import { FORMATIONS, type Formation, type Side } from '@aftertouch/contract'
import {
  ATTACK_PUSH_M,
  PRESS_ANYWHERE_FROM,
  PRESS_SECOND_FROM,
  PRESS_THIRD_FROM,
  PRESS_ZONE_M,
  PRESS_ZONE_M_PER_SLIDER,
  TACTIC_LINE_M,
  TACTIC_PUSH_M,
} from './tuning/ai.ts'
import { matchMinute } from './clock.ts'
import { emit } from './events.ts'
import { reform } from './formation.ts'
import type { MatchState } from './state.ts'

/** How far the tactic slider moves a block's line up the pitch, in metres (ADR-0021). */
export const blockLineM = (tactic: number): number => (TACTIC_LINE_M * (tactic - 50)) / 50

/** How far a block steps up beyond the ball when its side has it, in metres (ADR-0021). */
export const attackPushM = (tactic: number): number =>
  ATTACK_PUSH_M + (TACTIC_PUSH_M * (tactic - 50)) / 50

/**
 * How many press a rival carrier at this tactic (ADR-0021), the carrier `fromOurLineM` from
 * our goal line, in the rivals' half or not: none below 50 until they come within the zone
 * (25 m at 0, 50 m at 45); one; two from 70 and three from 90, in the rivals' half only
 * below 80.
 *
 * @example pressers(100, 80, false) // 3
 */
export function pressers(tactic: number, fromOurLineM: number, inTheirHalf: boolean): number {
  if (tactic < 50 && fromOurLineM > PRESS_ZONE_M + PRESS_ZONE_M_PER_SLIDER * tactic) return 0
  if (tactic < PRESS_SECOND_FROM || !(tactic >= PRESS_ANYWHERE_FROM || inTheirHalf)) return 1
  return tactic >= PRESS_THIRD_FROM ? 3 : 2
}

/**
 * Sets `side`'s formation and tactic slider (ADR-0021): a new formation re-forms the team
 * (`reform`), and any change is a `tacticChange` event. Nothing changes, nothing happens.
 * Throws on a formation the manager does not have, or a slider outside 0–100.
 *
 * @example changeTactic(state, 'home', '4-3-3', 80)
 */
export function changeTactic(
  state: MatchState,
  side: Side,
  formation: Formation,
  tactic: number,
): void {
  if (!(formation in FORMATIONS)) {
    throw new Error(`step: no formation '${formation}'; it must be one of the manager's eight`)
  }
  if (!Number.isInteger(tactic) || tactic < 0 || tactic > 100) {
    throw new Error(`step: a tactic is a whole number from 0 to 100, got ${tactic}`)
  }
  const team = state.teams[side]
  if (team.formation === formation && team.tactic === tactic) return
  if (team.formation !== formation) reform(state, side, formation)
  team.formation = formation
  team.tactic = tactic
  emit(state, {
    type: 'tacticChange',
    tick: state.tick,
    at: matchMinute(state),
    side,
    formation,
    tactic,
  })
}
