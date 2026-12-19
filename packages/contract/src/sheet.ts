/**
 * The match sheet: what Futbol Manager sends Aftertouch to play one match.
 * docs/match-contract.md is the spec; a change goes there first and bumps the version (P5).
 */

/** The contract version this package writes and reads. */
export const CONTRACT_VERSION = 3

/**
 * A version `validateSheet` accepts. A version 2 sheet is a version 3 sheet without the
 * 4-2-3-1; a version 1 sheet is also without stripes.
 */
export type SheetVersion = 1 | 2 | 3

/** Versions `validateSheet` accepts. A new version is added here when it is supported. */
export const SUPPORTED_VERSIONS: readonly SheetVersion[] = [1, 2, CONTRACT_VERSION]

export type Position = 'GK' | 'DF' | 'MF' | 'FW'

export const POSITIONS: readonly Position[] = ['GK', 'DF', 'MF', 'FW']

/**
 * The formations: Futbol Manager's eight, with the same names, and the 4-2-3-1, since
 * version 3 (ADR-0029).
 */
export type Formation =
  '4-4-2' | '4-3-3' | '5-3-2' | '3-5-2' | '4-5-1' | '5-4-1' | '3-4-3' | '4-2-4' | '4-2-3-1'

/**
 * How many starters each formation puts in each position. Every formation has one keeper, and
 * a formation is only its bank counts, as in the manager. The 4-2-3-1 counts as a 4-5-1: how
 * its midfield splits into two lines is the engine's to lay out.
 */
export const FORMATIONS: Readonly<Record<Formation, Readonly<Record<Position, number>>>> = {
  '4-4-2': { GK: 1, DF: 4, MF: 4, FW: 2 },
  '4-3-3': { GK: 1, DF: 4, MF: 3, FW: 3 },
  '5-3-2': { GK: 1, DF: 5, MF: 3, FW: 2 },
  '3-5-2': { GK: 1, DF: 3, MF: 5, FW: 2 },
  '4-5-1': { GK: 1, DF: 4, MF: 5, FW: 1 },
  '5-4-1': { GK: 1, DF: 5, MF: 4, FW: 1 },
  '3-4-3': { GK: 1, DF: 3, MF: 4, FW: 3 },
  '4-2-4': { GK: 1, DF: 4, MF: 2, FW: 4 },
  '4-2-3-1': { GK: 1, DF: 4, MF: 5, FW: 1 },
}

/** Formations a sheet may name only from version 3. */
export const VERSION_3_FORMATIONS: readonly Formation[] = ['4-2-3-1']

/** The eight attributes of the manager's attribute model, each an integer from 1 to 99. */
export interface Attributes {
  readonly pace: number
  readonly finishing: number
  readonly passing: number
  readonly dribbling: number
  readonly tackling: number
  readonly heading: number
  readonly keeping: number
  readonly stamina: number
}

export const ATTRIBUTE_KEYS = [
  'pace',
  'finishing',
  'passing',
  'dribbling',
  'tackling',
  'heading',
  'keeping',
  'stamina',
] as const satisfies readonly (keyof Attributes)[]

export const STARTERS = 11
export const MAX_BENCH = 12
export const HALF_LENGTHS = [2, 3, 4] as const

export type HalfLengthMinutes = (typeof HALF_LENGTHS)[number]

/** Which side the human controls; `none` is a simulated match. */
export type HumanSide = 'home' | 'away' | 'none'

export type Side = 'home' | 'away'

/** A player id from the manager. Unique across the whole match. */
export type PlayerId = string

export interface PlayerSheet {
  readonly id: PlayerId
  readonly name: string
  /** 1–99, unique within the team. */
  readonly shirtNumber: number
  readonly position: Position
  readonly attributes: Attributes
}

export interface Kit {
  /** `#rrggbb` */
  readonly shirt: string
  /** `#rrggbb` */
  readonly shorts: string
  /** `#rrggbb`: vertical stripes of this colour on the shirt; none when absent. Since version 2. */
  readonly stripes?: string
}

export interface TeamSheet {
  readonly id: string
  readonly name: string
  readonly kit: Kit
  readonly formation: Formation
  /** The manager's tactic slider: 0 is a low block, 50 balanced, 100 all-out attack. */
  readonly tactic: number
  /** Exactly 11, in the positions the formation implies. */
  readonly starters: readonly PlayerSheet[]
  /** 0 to 12. */
  readonly bench: readonly PlayerSheet[]
}

export interface MatchSheet {
  readonly version: SheetVersion
  /** Seeds the engine's PRNG: an unsigned 32-bit integer. */
  readonly seed: number
  readonly halfLengthMinutes: HalfLengthMinutes
  /** When true, a draw goes straight to a penalty shoot-out. */
  readonly needsWinner: boolean
  readonly humanSide: HumanSide
  readonly home: TeamSheet
  readonly away: TeamSheet
}
