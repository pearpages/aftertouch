import type { RestartKind } from '../../model/state.ts'

/**
 * The laws of the game the referee applies, as tables (#15, #16). A new restart (a penalty)
 * is a row here and a spot in `judge.ts`.
 */

/** Who touched the ball last, seen from the end it went out at: its attackers or defenders. */
export type Role = 'attackers' | 'defenders'
export type Line = 'touchline' | 'goalLine' | 'goal'

export interface BallOut {
  readonly line: Line
  readonly lastTouch: Role
  readonly restart: RestartKind
  readonly takenBy: Role
}

/** Where the ball went out and who touched it last decide the restart and who takes it. */
export const BALL_OUT: readonly BallOut[] = [
  { line: 'touchline', lastTouch: 'attackers', restart: 'throwIn', takenBy: 'defenders' },
  { line: 'touchline', lastTouch: 'defenders', restart: 'throwIn', takenBy: 'attackers' },
  { line: 'goalLine', lastTouch: 'attackers', restart: 'goalKick', takenBy: 'defenders' },
  { line: 'goalLine', lastTouch: 'defenders', restart: 'corner', takenBy: 'attackers' },
  { line: 'goal', lastTouch: 'attackers', restart: 'kickoff', takenBy: 'defenders' },
  { line: 'goal', lastTouch: 'defenders', restart: 'kickoff', takenBy: 'defenders' },
]

export interface RestartLaw {
  /** Opponents stay this far from the ball until the taker plays it. */
  readonly keepAwayM: number
  /** The taker: the side's outfield player nearest the spot, or its keeper. */
  readonly taker: 'nearest' | 'keeper'
}

export const LAWS: Readonly<Record<RestartKind, RestartLaw>> = {
  kickoff: { keepAwayM: 9.15, taker: 'nearest' },
  throwIn: { keepAwayM: 2, taker: 'nearest' },
  corner: { keepAwayM: 9.15, taker: 'nearest' },
  goalKick: { keepAwayM: 9.15, taker: 'keeper' },
  freeKick: { keepAwayM: 9.15, taker: 'nearest' },
}

/** Near their goal, the side that fouled lines up a wall at the distance, between ball and goal. */
export const WALL = { withinM: 30, players: 3, spacingM: 0.7 }

/** The first row of `BALL_OUT` for this line and last touch. */
export function ballOut(line: Line, lastTouch: Role): BallOut {
  for (let i = 0; i < BALL_OUT.length; i++) {
    const row = BALL_OUT[i]!
    if (row.line === line && row.lastTouch === lastTouch) return row
  }
  throw new Error(`referee: no law for the ball over the ${line} off the ${lastTouch}`)
}
