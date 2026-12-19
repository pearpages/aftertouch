import {
  CONTRACT_VERSION,
  type MatchEvent,
  type MatchReport,
  type PlayerId,
  type SideStats,
} from '@aftertouch/contract'
import { MATCH_MINUTES_PER_HALF, ticksPerMatchMinute } from './clock.ts'
import type { MatchState } from './state.ts'

/**
 * The match report Futbol Manager gets back (docs/match-contract.md), folded from the event
 * log; possession comes from the clock's count. A player's minutes run from kickoff, or the
 * minute they came on, to full time (or the minutes so far), their red card or the minute they
 * went off; a bench player who never came on is absent. An event names whoever was in the slot
 * when it happened, so a goal before a substitution stays the starter's.
 * Not on the hot path: it allocates.
 *
 * Not yet in it, until their slices land: assists, injuries and the shoot-out (null).
 *
 * @example
 * while (state.clock.phase !== 'fullTime') step(state, commands)
 * const report = buildReport(state)
 */
export function buildReport(state: MatchState, options: { simulated?: boolean } = {}): MatchReport {
  const score = { home: 0, away: 0 }
  const shots = { home: 0, away: 0 }
  const onTarget = { home: 0, away: 0 }
  const corners = { home: 0, away: 0 }
  const fouls = { home: 0, away: 0 }
  const events: MatchEvent[] = []
  /** The match minute each player came on (kickoff for starters) and left at, if they left. */
  const cameOnAt: Record<PlayerId, number> = {}
  const leftAt: Record<PlayerId, number> = {}
  const inSlot = startingIds(state)
  for (const id of inSlot) cameOnAt[id] = 0
  for (const event of state.events) {
    if (event.type === 'goal') {
      score[event.side] += 1
      events.push({
        type: 'goal',
        at: event.at,
        side: event.side,
        // A goal always follows a touch: the ball only moves when kicked or pushed.
        scorer: inSlot[event.scorer] ?? '',
        assist: null,
        ownGoal: event.ownGoal,
        penalty: event.penalty,
      })
    } else if (event.type === 'yellowCard') {
      const player = inSlot[event.player]!
      events.push({ type: 'yellowCard', at: event.at, side: event.side, player })
    } else if (event.type === 'redCard') {
      const player = inSlot[event.player]!
      const { secondYellow } = event
      events.push({ type: 'redCard', at: event.at, side: event.side, player, secondYellow })
      leftAt[player] = event.at.minute
    } else if (event.type === 'substitution') {
      const { side, off, on } = event
      events.push({ type: 'substitution', at: event.at, side, off, on })
      leftAt[off] = event.at.minute
      cameOnAt[on] = event.at.minute
      inSlot[event.slot] = on
    } else if (event.type === 'tacticChange') {
      const { side, formation, tactic } = event
      events.push({ type: 'tacticChange', at: event.at, side, formation, tactic })
    } else if (event.type === 'foul') {
      fouls[event.side] += 1
    } else if (event.type === 'corner') {
      corners[event.side] += 1
    } else if (event.type === 'shot') {
      shots[event.side] += 1
      if (event.onTarget) onTarget[event.side] += 1
    }
  }
  const minutes = minutesSoFar(state)
  const minutesPlayed: Record<PlayerId, number> = {}
  for (const id in cameOnAt) {
    minutesPlayed[id] = Math.min(minutes, leftAt[id] ?? minutes) - cameOnAt[id]!
  }
  const { home, away } = state.possession
  const homeShare = home + away === 0 ? 50 : Math.round((100 * home) / (home + away))
  const stats = (side: 'home' | 'away', possession: number): SideStats => ({
    shots: shots[side],
    shotsOnTarget: onTarget[side],
    possession,
    corners: corners[side],
    fouls: fouls[side],
  })
  return {
    version: CONTRACT_VERSION,
    score,
    shootout: null,
    events,
    minutesPlayed,
    stats: { home: stats('home', homeShare), away: stats('away', 100 - homeShare) },
    simulated: options.simulated ?? false,
  }
}

/** Who was in each slot at kickoff: today's line-up with every substitution undone. */
function startingIds(state: MatchState): string[] {
  const ids = state.players.map((p) => p.id)
  for (let i = state.events.length - 1; i >= 0; i--) {
    const event = state.events[i]!
    if (event.type === 'substitution') ids[event.slot] = event.off
  }
  return ids
}

function minutesSoFar(state: MatchState): number {
  const clock = state.clock
  if (clock.phase === 'fullTime') return 2 * MATCH_MINUTES_PER_HALF
  const inHalf = Math.min(
    MATCH_MINUTES_PER_HALF,
    Math.floor(clock.halfTick / ticksPerMatchMinute(clock)),
  )
  return (clock.half - 1) * MATCH_MINUTES_PER_HALF + inHalf
}
