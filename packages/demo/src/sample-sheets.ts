import {
  CONTRACT_VERSION,
  FORMATIONS,
  POSITIONS,
  type Attributes,
  type Formation,
  type MatchSheet,
  type PlayerSheet,
  type Position,
  type TeamSheet,
} from '@aftertouch/contract'

/*
 * Two sides for friendlies in the demo, after the 1992-93 squads. Each name is a real player's
 * with one letter changed, in the order the sheet fills: starters by line (GK, DF, MF, FW), then
 * the bench (GK, DF, MF, FW, MF). Attributes are invented, spread across a first-division range
 * so the difference shows.
 */

const BARCELONA_NAMES = [
  'Zubizarrela',
  'Ferrel',
  'Koemam',
  'Nadel',
  'Juan Carlas',
  'Eusevio',
  'Guardiora',
  'Bakelo',
  'Laudrop',
  'Stoichkof',
  'Begiristaim',
  'Busquels',
  'Alexanco',
  'Amar',
  'Goikoetxia',
  'Witschke',
]

const MADRID_NAMES = [
  'Buyu',
  'Chenda',
  'Sanchiz',
  'Rocka',
  'Lasu',
  'Hierra',
  'Michal',
  'Mille',
  'Butragueñu',
  'Zamorana',
  'Luis Enrike',
  'Jaso',
  'Villarraya',
  'Prosinecky',
  'Alfanso',
  'Martín Vázques',
]

/** A position's typical shape around a level; `n` varies it a little from player to player. */
function attributesFor(position: Position, level: number, n: number): Attributes {
  const v = (base: number) => Math.max(1, Math.min(99, Math.round(base + ((n * 37) % 11) - 5)))
  const outfield = { keeping: v(8) }
  switch (position) {
    case 'GK':
      return {
        pace: v(level - 15),
        finishing: v(20),
        passing: v(level - 15),
        dribbling: v(30),
        tackling: v(30),
        heading: v(40),
        keeping: v(level + 5),
        stamina: v(level - 5),
      }
    case 'DF':
      return {
        pace: v(level - 2),
        finishing: v(level - 25),
        passing: v(level - 5),
        dribbling: v(level - 12),
        tackling: v(level + 6),
        heading: v(level + 4),
        ...outfield,
        stamina: v(level),
      }
    case 'MF':
      return {
        pace: v(level),
        finishing: v(level - 8),
        passing: v(level + 6),
        dribbling: v(level + 2),
        tackling: v(level - 4),
        heading: v(level - 10),
        ...outfield,
        stamina: v(level + 4),
      }
    case 'FW':
      return {
        pace: v(level + 4),
        finishing: v(level + 6),
        passing: v(level - 4),
        dribbling: v(level + 4),
        tackling: v(level - 30),
        heading: v(level),
        ...outfield,
        stamina: v(level - 2),
      }
  }
}

function team(
  id: string,
  name: string,
  kit: TeamSheet['kit'],
  formation: Formation,
  level: number,
  names: readonly string[],
): TeamSheet {
  let n = 0
  const player = (position: Position, shirtNumber: number): PlayerSheet => {
    const i = n++
    return {
      id: `${id}-${i}`,
      name: names[i] ?? `${id} ${i}`,
      shirtNumber,
      position,
      attributes: attributesFor(position, level, i),
    }
  }
  const starters = POSITIONS.flatMap((p) =>
    Array.from({ length: FORMATIONS[formation][p] }, () => p),
  ).map((p, i) => player(p, i + 1))
  const bench = (['GK', 'DF', 'MF', 'FW', 'MF'] as const).map((p, i) => player(p, 12 + i))
  return { id, name, kit, formation, tactic: 50, starters, bench }
}

export const sampleSheet: MatchSheet = {
  version: CONTRACT_VERSION,
  seed: 1993,
  halfLengthMinutes: 3,
  needsWinner: false,
  humanSide: 'home',
  home: team(
    'barcelona',
    'Barcelona',
    { shirt: '#1d4594', shorts: '#17306a', stripes: '#a5193f' },
    '4-4-2',
    78,
    BARCELONA_NAMES,
  ),
  away: team(
    'madrid',
    'Madrid',
    { shirt: '#f2f2f2', shorts: '#f2f2f2' },
    '4-3-3',
    74,
    MADRID_NAMES,
  ),
}
