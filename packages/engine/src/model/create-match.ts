import type { MatchSheet, PlayerSheet, Position, Side, TeamSheet } from '@aftertouch/contract'
import { nextFloat, seedRng } from '../math/rng.ts'
import { toParams } from './attributes.ts'
import { tossEnds } from './ends.ts'
import { formationSpot } from './formation.ts'
import { kickOff } from './kickoff.ts'
import { nearestTo } from './nearest.ts'
import { NO_HOLD, type MatchState, type PlayerBody } from './state.ts'
import { TICKS_PER_SECOND } from './time.ts'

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
      lastTouch: -1,
      untouchableTicks: 0,
      carrier: -1,
      passTo: -1,
      passIntoSpace: false,
      hands: -1,
      handsTicks: 0,
      aftertouch: { by: -1, angle: 0, ticksLeft: 0 },
    },
    players,
    events: [],
    foul: { by: -1, on: -1, x: 0, y: 0, kind: 'standing' },
    drillBooking: null,
    restart: {
      inTicks: 0,
      kind: 'kickoff',
      side: 'home',
      x: 0,
      y: 0,
      waiting: false,
      taker: -1,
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
      player: -1,
      switchRequested: false,
      heldTouch: NO_HOLD,
      received: -1,
    },
    teams: {
      home: { formation: sheet.home.formation, tactic: sheet.home.tactic },
      away: { formation: sheet.away.formation, tactic: sheet.away.tactic },
    },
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
        : nearestTo(state, control.side, 0, 0, -1, false)
  }
  return state
}

function lineUp(team: TeamSheet, side: Side): PlayerBody[] {
  // Home defends −y and faces +y; away is the mirror image.
  const bank = (position: Position): readonly PlayerSheet[] =>
    team.starters.filter((p) => p.position === position)
  const spot = { x: 0, y: 0 }
  return team.starters.map((player) => {
    const mates = bank(player.position)
    formationSpot(side, player.position, mates.indexOf(player), mates.length, spot)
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
      lockedOn: -1,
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
