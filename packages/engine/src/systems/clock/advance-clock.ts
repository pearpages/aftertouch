import { matchMinute, ticksPerMatchMinute } from '../../model/clock.ts'
import { emit } from '../../model/events.ts'
import { awardRestart } from '../../model/restart.ts'
import type { MatchState } from '../../model/state.ts'
import { HALF_TIME_TICKS, MAX_STOPPAGE_MINUTES } from '../../model/tuning/clock.ts'

/**
 * Runs the match clock one tick, after the referee. In play it counts the half's time and
 * each side's possession, and the ticks the ball rests in the net after a goal. At the end of
 * regular time it announces stoppage time from those ticks, rounded up to whole match minutes
 * (+1 to +5, ADR-0006). At the end of a half it blows the whistle: `halfTime`, a 2 s break, ends
 * changed and away's kickoff; `fullTime`, and the ball can no longer be played.
 */
export function advanceClock(state: MatchState): void {
  const clock = state.clock
  if (clock.phase === 'fullTime') return
  if (clock.phase === 'halfTime') {
    if (state.restart.inTicks === 0) clock.phase = 'play'
    return
  }
  countPossession(state)
  if (state.restart.inTicks > 0 && state.restart.kind === 'kickoff') clock.deadTicks += 1
  clock.halfTick += 1
  const perMinute = ticksPerMatchMinute(clock)
  if (clock.halfTick === clock.halfTicks) {
    clock.stoppageMinutes = Math.min(MAX_STOPPAGE_MINUTES, Math.ceil(clock.deadTicks / perMinute))
  }
  if (clock.halfTick < clock.halfTicks + clock.stoppageMinutes * perMinute) return
  if (clock.half === 1) halfTime(state)
  else {
    emit(state, { type: 'fullTime', tick: state.tick, at: matchMinute(state) })
    clock.phase = 'fullTime'
  }
}

function countPossession(state: MatchState): void {
  if (state.restart.inTicks > 0) return
  const toucher = state.players[state.ball.lastTouch]
  if (toucher !== undefined) state.possession[toucher.side] += 1
}

function halfTime(state: MatchState): void {
  const clock = state.clock
  emit(state, { type: 'halfTime', tick: state.tick, at: matchMinute(state) })
  clock.half = 2
  clock.halfTick = 0
  clock.stoppageMinutes = 0
  clock.deadTicks = 0
  clock.phase = 'halfTime'
  // Home kicked off the first half, so away kicks off the second.
  awardRestart(state, 'kickoff', 'away', HALF_TIME_TICKS, 0, 0)
}
