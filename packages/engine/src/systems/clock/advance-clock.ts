import { matchMinute, ticksPerMatchMinute } from '../../model/clock.ts'
import { emit, type EngineEvent } from '../../model/events.ts'
import { awardRestart } from '../../model/restart.ts'
import type { MatchState } from '../../model/state.ts'
import {
  HALF_TIME_TICKS,
  LONG_WAIT_TICKS,
  MAX_STOPPAGE_MINUTES,
  STOPPAGE_SECONDS,
} from '../../model/tuning/clock.ts'

/** Match seconds in a match minute. */
const SECONDS_PER_MINUTE = 60

/**
 * Runs the match clock one tick, after the referee. In play it counts the half's time and
 * each side's possession, and the stoppages: each goal, foul, card and penalty in the event
 * log adds its `STOPPAGE_SECONDS`, and a restart waiting longer than `LONG_WAIT_TICKS` adds the
 * extra wait. At the end of regular time it announces stoppage time from them, rounded up to
 * whole match minutes, +1 to +5 (ADR-0006), with a `stoppageTime` event; stoppages during it
 * add nothing more. At the end of a half it blows the whistle: `halfTime`, a 2 s break, ends
 * changed and away's kickoff; `fullTime`, and the ball can no longer be played. A stopped
 * clock (a drill's) does nothing.
 */
export function advanceClock(state: MatchState): void {
  const clock = state.clock
  if (clock.phase === 'fullTime' || clock.stopped) return
  if (clock.phase === 'halfTime') {
    clock.eventsCounted = state.events.length
    if (state.restart.inTicks === 0) clock.phase = 'play'
    return
  }
  countPossession(state)
  countStoppages(state)
  const perMinute = ticksPerMatchMinute(clock)
  // Announced in the last tick of regular time, so it reads 45' or 90'.
  if (clock.halfTick + 1 === clock.halfTicks) announceStoppage(state, perMinute)
  clock.halfTick += 1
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

/** Adds the stoppages since the last tick, until stoppage time is announced. */
function countStoppages(state: MatchState): void {
  const clock = state.clock
  const events = state.events
  for (let i = clock.eventsCounted; i < events.length; i++) {
    clock.stoppageSeconds += stoppageSecondsOf(events[i]!)
  }
  clock.eventsCounted = events.length
  const restart = state.restart
  if (restart.waiting && restart.waitedTicks > LONG_WAIT_TICKS) clock.longWaitTicks += 1
}

function stoppageSecondsOf(event: EngineEvent): number {
  switch (event.type) {
    case 'goal':
      return STOPPAGE_SECONDS.goal
    case 'foul':
      return STOPPAGE_SECONDS.foul
    case 'yellowCard':
      return STOPPAGE_SECONDS.yellowCard
    case 'redCard':
      return STOPPAGE_SECONDS.redCard
    case 'penalty':
      return STOPPAGE_SECONDS.penalty
    default:
      return 0
  }
}

function announceStoppage(state: MatchState, perMinute: number): void {
  const clock = state.clock
  const seconds = clock.stoppageSeconds + (clock.longWaitTicks * SECONDS_PER_MINUTE) / perMinute
  clock.stoppageMinutes = Math.min(MAX_STOPPAGE_MINUTES, Math.ceil(seconds / SECONDS_PER_MINUTE))
  if (clock.stoppageMinutes === 0) return
  emit(state, {
    type: 'stoppageTime',
    tick: state.tick,
    at: matchMinute(state),
    minutes: clock.stoppageMinutes,
  })
}

function halfTime(state: MatchState): void {
  const clock = state.clock
  emit(state, { type: 'halfTime', tick: state.tick, at: matchMinute(state) })
  clock.half = 2
  clock.halfTick = 0
  clock.stoppageMinutes = 0
  clock.stoppageSeconds = 0
  clock.longWaitTicks = 0
  clock.phase = 'halfTime'
  // Home kicked off the first half, so away kicks off the second.
  awardRestart(state, 'kickoff', 'away', HALF_TIME_TICKS, 0, 0)
}
