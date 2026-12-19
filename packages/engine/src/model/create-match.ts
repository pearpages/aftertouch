import type { MatchSheet, PlayerSheet, Position, Side, TeamSheet } from '@aftertouch/contract'
import { nextFloat, seedRng } from '../math/rng.ts'
import { toParams } from './attributes.ts'
import { tossEnds } from './ends.ts'
import { formationSpot } from './formation.ts'
import { kickOff } from './kickoff.ts'
import { nearestTo } from './nearest.ts'
import { NO_HOLD, type Bench, type MatchState, type PlayerBody } from './state.ts'
import { TICKS_PER_SECOND } from './time.ts'
import { NO_PLAYER } from './state.ts'

/**
 * A match at kickoff: the PRNG seeded from the sheet, a toss of it deciding the ends, both
 * elevens lined up in their own halves by position, the ball on the centre spot and home to
 * kick off (the human's taker when the human plays at home). The sheet must already be valid (`validateSheet`).
 *
 * @example
 * const state = createMatch(sheet)
 * step(state, [{ type: 'move', player: 9, direction: 256 }])
 */
export function createMatch(sheet: MatchSheet): MatchState {
  const players = [...lineUp(sheet.home, 'home'), ...lineUp(sheet.away, 'away')]
  const state: MatchState = {
    tick: 0,
    rng: seedRng(sheet.seed),
    ball: {
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      lastTouch: NO_PLAYER,
      untouchableTicks: 0,
      carrier: NO_PLAYER,
      passTo: NO_PLAYER,
      passIntoSpace: false,
      hands: NO_PLAYER,
      handsTicks: 0,
      aftertouch: { by: NO_PLAYER, angle: 0, ticksLeft: 0 },
    },
    players,
    events: [],
    foul: { by: NO_PLAYER, on: NO_PLAYER, x: 0, y: 0, kind: 'standing' },
    drillBooking: null,
    restart: {
      inTicks: 0,
      kind: 'kickoff',
      side: 'home',
      x: 0,
      y: 0,
      waiting: false,
      taker: NO_PLAYER,
      waitedTicks: 0,
    },
    clock: {
      half: 1,
      halfTick: 0,
      halfTicks: sheet.halfLengthMinutes * 60 * TICKS_PER_SECOND,
      phase: 'play',
      stoppageMinutes: 0,
      stoppageSeconds: 0,
      longWaitTicks: 0,
      eventsCounted: 0,
      stopped: false,
    },
    possession: { home: 0, away: 0 },
    control: {
      side: sheet.humanSide,
      player: NO_PLAYER,
      switchRequested: false,
      heldTouch: NO_HOLD,
      received: NO_PLAYER,
    },
    teams: {
      home: { formation: sheet.home.formation, tactic: sheet.home.tactic },
      away: { formation: sheet.away.formation, tactic: sheet.away.tactic },
    },
    benches: { home: bench(sheet.home), away: bench(sheet.away) },
    homeEnd: -1,
  }
  // The toss, the PRNG's first roll, decides the ends.
  state.homeEnd = tossEnds(nextFloat(state.rng))
  kickOff(state)
  const { control } = state
  if (control.side !== 'none') {
    control.player =
      control.side === state.restart.side
        ? state.restart.taker
        : nearestTo(state, control.side, 0, 0, NO_PLAYER, false)
  }
  return state
}

function bench(team: TeamSheet): Bench {
  return {
    players: team.bench.map((player) => ({ id: player.id, params: toParams(player), used: false })),
    subsMade: 0,
  }
}

function lineUp(team: TeamSheet, side: Side): PlayerBody[] {
  // Home defends −y and faces +y; away is the mirror image.
  const bank = (position: Position): readonly PlayerSheet[] =>
    team.starters.filter((p) => p.position === position)
  const spot = { x: 0, y: 0 }
  return team.starters.map((player) => {
    const mates = bank(player.position)
    formationSpot(side, team.formation, player.position, mates.indexOf(player), spot)
    const { x, y } = spot
    return {
      id: player.id,
      side,
      position: player.position,
      params: toParams(player),
      kickoffX: x,
      kickoffY: y,
      x,
      y,
      vx: 0,
      vy: 0,
      facing: side === 'home' ? 256 : 768,
      intent: null,
      sprinting: false,
      energy: 1,
      boosting: false,
      kickPower: -1,
      kickIsPass: false,
      tackleAsked: false,
      tackleForce: 1,
      stealAsked: false,
      stealForce: 1,
      stealCooldownTicks: 0,
      graceTicks: 0,
      lockedOn: NO_PLAYER,
      tackleTicks: 0,
      sliding: false,
      downTicks: 0,
      diveTicks: 0,
      readTicks: 0,
      yellowCards: 0,
      outOfPlay: false,
      walkingOff: false,
      setAside: false,
      still: false,
      spot: -1,
    }
  })
}
