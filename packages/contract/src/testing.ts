/**
 * Builders for valid match sheets, for tests in any package: `@aftertouch/contract/testing`.
 * Each takes overrides for the fields a test cares about and fills the rest with valid values.
 *
 * @example
 * const sheet = aSheet({ home: aTeam({ formation: '4-3-3', tactic: 80 }) })
 */
import {
  CONTRACT_VERSION,
  FORMATIONS,
  POSITIONS,
  type Attributes,
  type MatchSheet,
  type PlayerSheet,
  type TeamSheet,
} from './sheet.ts'

const AVERAGE: Attributes = {
  pace: 70,
  finishing: 70,
  passing: 70,
  dribbling: 70,
  tackling: 70,
  heading: 70,
  keeping: 10,
  stamina: 70,
}

/** A valid outfield player with every attribute at 70 (keeping 10). */
export function aPlayer(overrides: Partial<PlayerSheet> = {}): PlayerSheet {
  return {
    id: 'player',
    name: 'Player',
    shirtNumber: 1,
    position: 'MF',
    attributes: AVERAGE,
    ...overrides,
  }
}

/**
 * A valid team with the id `home` by default. Its starters fit its formation (keeper first,
 * then defenders, midfielders and forwards, shirts 1–11) and its bench has five players.
 * Player ids derive from the team id (`home-0`, `home-sub-0`), so two teams with different
 * ids never clash.
 */
export function aTeam(overrides: Partial<TeamSheet> = {}): TeamSheet {
  const id = overrides.id ?? 'home'
  const formation = overrides.formation ?? '4-4-2'
  const positions = POSITIONS.flatMap((p) =>
    Array.from({ length: FORMATIONS[formation][p] }, () => p),
  )
  const starters = positions.map((position, i) =>
    aPlayer({
      id: `${id}-${i}`,
      name: `${position} ${i + 1}`,
      shirtNumber: i + 1,
      position,
      attributes: position === 'GK' ? { ...AVERAGE, keeping: 70 } : AVERAGE,
    }),
  )
  const bench = (['GK', 'DF', 'MF', 'MF', 'FW'] as const).map((position, i) =>
    aPlayer({ id: `${id}-sub-${i}`, name: `Sub ${i + 1}`, shirtNumber: 12 + i, position }),
  )
  return {
    id,
    name: 'Home',
    kit: { shirt: '#c62828', shorts: '#ffffff' },
    formation,
    tactic: 50,
    starters,
    bench,
    ...overrides,
  }
}

/** A valid friendly: the current version, seed 42, 3 + 3 minutes, the human at home, `home` against `away`. */
export function aSheet(overrides: Partial<MatchSheet> = {}): MatchSheet {
  return {
    version: CONTRACT_VERSION,
    seed: 42,
    halfLengthMinutes: 3,
    needsWinner: false,
    humanSide: 'home',
    home: aTeam(),
    away: aTeam({ id: 'away', name: 'Away', kit: { shirt: '#1565c0', shorts: '#ffffff' } }),
    ...overrides,
  }
}

/** Some of a player's attributes, for a builder to change and leave the rest. */
export type AttributeOverrides = Partial<Attributes>

/**
 * `player` with some attributes changed: what a test or a scenario uses to make one player
 * faster, a better keeper, a worse passer.
 *
 * @example withAttributes(aPlayer(), { pace: 95 })
 */
export function withAttributes(player: PlayerSheet, overrides: AttributeOverrides): PlayerSheet {
  return { ...player, attributes: { ...player.attributes, ...overrides } }
}
