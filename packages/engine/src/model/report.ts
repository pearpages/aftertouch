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
 * log; possession comes from the clock's count. At full time every starter has played 90
 * minutes, but a player sent off played until their red card; earlier, the minutes so far.
 * Not on the hot path: it allocates.
 *
 * Not yet in it, until their slices land: assists, injuries, substitutions and the shoot-out
 * (null).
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
  /** The match minute each sent-off player left at. */
  const sentOffAt: Record<PlayerId, number> = {}
  for (const event of state.events) {
    if (event.type === 'goal') {
      score[event.side] += 1
      events.push({
        type: 'goal',
        at: event.at,
        side: event.side,
        // A goal always follows a touch: the ball only moves when kicked or pushed.
        scorer: state.players[event.scorer]?.id ?? '',
        assist: null,
        ownGoal: event.ownGoal,
        penalty: event.penalty,
      })
    } else if (event.type === 'yellowCard') {
      const player = state.players[event.player]!.id
      events.push({ type: 'yellowCard', at: event.at, side: event.side, player })
    } else if (event.type === 'redCard') {
      const player = state.players[event.player]!.id
      const { secondYellow } = event
      events.push({ type: 'redCard', at: event.at, side: event.side, player, secondYellow })
      sentOffAt[player] = event.at.minute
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
  for (const p of state.players) minutesPlayed[p.id] = Math.min(minutes, sentOffAt[p.id] ?? minutes)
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

function minutesSoFar(state: MatchState): number {
  const clock = state.clock
  if (clock.phase === 'fullTime') return 2 * MATCH_MINUTES_PER_HALF
  const inHalf = Math.min(
    MATCH_MINUTES_PER_HALF,
    Math.floor(clock.halfTick / ticksPerMatchMinute(clock)),
  )
  return (clock.half - 1) * MATCH_MINUTES_PER_HALF + inHalf
}
