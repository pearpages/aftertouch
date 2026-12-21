import type { EngineEvent } from '@aftertouch/engine'
import { tacticBanner } from '../input/tactics.ts'

/** How long a foul, a card, a penalty or the stoppage board stays on screen (1.5 s). */
export const CALL_TICKS = 90

/**
 * The referee's latest call while it is fresh, as banner text, or null: a foul, a card or a
 * penalty with who fouled (`who`, their team and shirt number, #143), the fourth official's
 * stoppage board (+3), or a new tactic (ADR-0021). A card or a penalty comes in the same tick
 * as its foul, after it, so it shows instead.
 *
 * @example refereeCall(state.events, state.tick, who) // 'YELLOW CARD · MADRID 9'
 */
export function refereeCall(
  events: readonly EngineEvent[],
  tick: number,
  who: (slot: number) => string,
): string | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]!
    if (tick - event.tick > CALL_TICKS) return null
    if (event.type === 'penalty') return withFouler('PENALTY', events, i, who)
    if (event.type === 'redCard') return `RED CARD · ${who(event.player)}`
    if (event.type === 'yellowCard') return `YELLOW CARD · ${who(event.player)}`
    if (event.type === 'foul') return `FOUL · ${who(event.by)}`
    if (event.type === 'stoppageTime') return `+${event.minutes}`
    if (event.type === 'tacticChange') return tacticBanner(event)
  }
  return null
}

/** `call` and the player whose foul, logged in the same tick before event `i`, gave it. */
function withFouler(
  call: string,
  events: readonly EngineEvent[],
  i: number,
  who: (slot: number) => string,
): string {
  for (let j = i - 1; j >= 0 && events[j]!.tick === events[i]!.tick; j--) {
    const event = events[j]!
    if (event.type === 'foul') return `${call} · ${who(event.by)}`
  }
  return call
}
