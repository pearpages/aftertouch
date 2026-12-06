import type { Side } from '@aftertouch/contract'
import type { BinaryAngle } from '../math/angle.ts'
import type { Rng } from '../math/rng.ts'
import type { PlayerParams } from './attributes.ts'

/**
 * Everything about a match in progress: plain data that can be cloned, hashed and replayed
 * (P2, P10). The systems change it in place inside `step`; nothing else does.
 */
export interface MatchState {
  /** Ticks since kickoff, at 60 a second. */
  tick: number
  rng: Rng
  ball: Ball
  /** 22 players: slots 0–10 home, 11–21 away, in the order of the sheet's starters. */
  players: PlayerBody[]
}

/** The ball, in metres and metres per tick. `z` is its height above the grass. */
export interface Ball {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
}

export interface PlayerBody {
  readonly id: string
  readonly side: Side
  readonly params: PlayerParams
  x: number
  y: number
  vx: number
  vy: number
  facing: BinaryAngle
  /** Where the player is trying to run, or null to stand. Set by move commands. */
  intent: BinaryAngle | null
}
