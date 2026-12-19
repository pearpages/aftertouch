import type { Result } from './result.ts'
import {
  ATTRIBUTE_KEYS,
  FORMATIONS,
  HALF_LENGTHS,
  MAX_BENCH,
  POSITIONS,
  STARTERS,
  SUPPORTED_VERSIONS,
  VERSION_3_FORMATIONS,
  type Formation,
  type MatchSheet,
  type Position,
  type SheetVersion,
} from './sheet.ts'

/** One problem in a match sheet: where it is, as a path like `home.starters[3].attributes.pace`, and what is wrong. */
export interface SheetError {
  readonly path: string
  readonly message: string
}

/**
 * Checks that `input` is a match sheet this Aftertouch can play, and returns it typed.
 *
 * It never throws. On failure it returns every problem at once, in the order of the sheet,
 * each with its path and what to do. A sheet of an unsupported version gets only the version
 * error, so a newer sheet is not reported field by field.
 *
 * @example
 * const result = validateSheet(JSON.parse(text))
 * if (!result.ok) return showErrors(result.errors) // [{ path: 'home.tactic', message: '…' }]
 * play(result.value)
 */
export function validateSheet(input: unknown): Result<MatchSheet, readonly SheetError[]> {
  if (!isObject(input)) {
    return fail([{ path: '', message: `must be a match sheet object, got ${shown(input)}` }])
  }
  if (!SUPPORTED_VERSIONS.includes(input['version'] as SheetVersion)) {
    const supported = SUPPORTED_VERSIONS.join(' or ')
    return fail([
      {
        path: 'version',
        message:
          `this sheet follows contract version ${shown(input['version'])}, but this Aftertouch ` +
          `supports ${supported}: update Aftertouch, or have the manager send version ${supported}`,
      },
    ])
  }

  const errors: SheetError[] = []
  const check = (ok: boolean, path: string, message: string): void => {
    if (!ok) errors.push({ path, message })
  }

  const seed = input['seed']
  check(
    Number.isInteger(seed) && (seed as number) >= 0 && (seed as number) <= 0xffffffff,
    'seed',
    `must be an unsigned 32-bit integer (0 to ${0xffffffff}), got ${shown(seed)}`,
  )
  check(
    (HALF_LENGTHS as readonly unknown[]).includes(input['halfLengthMinutes']),
    'halfLengthMinutes',
    `must be ${HALF_LENGTHS.join(', ')} minutes, got ${shown(input['halfLengthMinutes'])}`,
  )
  check(
    typeof input['needsWinner'] === 'boolean',
    'needsWinner',
    `must be true or false, got ${shown(input['needsWinner'])}`,
  )
  check(
    ['home', 'away', 'none'].includes(input['humanSide'] as string),
    'humanSide',
    `must be "home", "away" or "none", got ${shown(input['humanSide'])}`,
  )

  // Player ids must be unique across the match: the report keys minutes played by them.
  const playerIds = new Map<string, string>()
  let homeId: unknown
  for (const side of ['home', 'away'] as const) {
    const team = input[side]
    if (!isObject(team)) {
      check(false, side, `must be a team object, got ${shown(team)}`)
      continue
    }
    if (side === 'home') homeId = team['id']
    checkTeam(team, side, check, playerIds, input['version'] as SheetVersion)
    if (side === 'away' && isText(team['id']) && team['id'] === homeId) {
      check(false, 'away.id', `must differ from the home team's id, both are ${shown(team['id'])}`)
    }
  }

  return errors.length === 0 ? { ok: true, value: input as unknown as MatchSheet } : fail(errors)
}

type Check = (ok: boolean, path: string, message: string) => void

function checkTeam(
  team: Record<string, unknown>,
  side: string,
  check: Check,
  playerIds: Map<string, string>,
  version: SheetVersion,
): void {
  check(isText(team['id']), `${side}.id`, `must be a non-empty string, got ${shown(team['id'])}`)
  check(
    isText(team['name']),
    `${side}.name`,
    `must be a non-empty string, got ${shown(team['name'])}`,
  )

  const kit = team['kit']
  if (isObject(kit)) {
    for (const part of ['shirt', 'shorts'] as const) {
      check(
        typeof kit[part] === 'string' && /^#[0-9a-f]{6}$/i.test(kit[part]),
        `${side}.kit.${part}`,
        `must be a colour as #rrggbb, got ${shown(kit[part])}`,
      )
    }
    if (kit['stripes'] !== undefined) {
      check(
        typeof kit['stripes'] === 'string' && /^#[0-9a-f]{6}$/i.test(kit['stripes']),
        `${side}.kit.stripes`,
        `must be a colour as #rrggbb, or left out for a plain shirt, got ${shown(kit['stripes'])}`,
      )
      check(
        version !== 1,
        `${side}.kit.stripes`,
        'stripes need contract version 2: send version 2, or leave stripes out',
      )
    }
  } else {
    check(
      false,
      `${side}.kit`,
      `must be an object with shirt and shorts colours, got ${shown(kit)}`,
    )
  }

  const formation = team['formation']
  const isFormation = typeof formation === 'string' && Object.hasOwn(FORMATIONS, formation)
  check(
    isFormation,
    `${side}.formation`,
    `must be one of ${Object.keys(FORMATIONS).join(', ')}, got ${shown(formation)}`,
  )
  if (isFormation && VERSION_3_FORMATIONS.includes(formation as Formation)) {
    check(
      version === 3,
      `${side}.formation`,
      `${formation} needs contract version 3: send version 3, or pick another formation`,
    )
  }

  const tactic = team['tactic']
  check(
    Number.isInteger(tactic) && (tactic as number) >= 0 && (tactic as number) <= 100,
    `${side}.tactic`,
    `must be an integer from 0 to 100, got ${shown(tactic)}`,
  )

  const shirtNumbers = new Set<unknown>()
  const starters = team['starters']
  if (!Array.isArray(starters)) {
    check(
      false,
      `${side}.starters`,
      `must be a list of ${STARTERS} players, got ${shown(starters)}`,
    )
  } else {
    check(
      starters.length === STARTERS,
      `${side}.starters`,
      `must have exactly ${STARTERS} starters, got ${starters.length}`,
    )
    starters.forEach((player, i) =>
      checkPlayer(player, `${side}.starters[${i}]`, check, playerIds, shirtNumbers),
    )
    if (starters.length === STARTERS && isFormation) {
      checkShape(starters, formation as Formation, `${side}.starters`, check)
    }
  }

  const bench = team['bench']
  if (!Array.isArray(bench)) {
    check(
      false,
      `${side}.bench`,
      `must be a list of up to ${MAX_BENCH} players, got ${shown(bench)}`,
    )
  } else {
    check(
      bench.length <= MAX_BENCH,
      `${side}.bench`,
      `must have at most ${MAX_BENCH} players, got ${bench.length}`,
    )
    bench.forEach((player, i) =>
      checkPlayer(player, `${side}.bench[${i}]`, check, playerIds, shirtNumbers),
    )
  }
}

function checkPlayer(
  player: unknown,
  path: string,
  check: Check,
  playerIds: Map<string, string>,
  shirtNumbers: Set<unknown>,
): void {
  if (!isObject(player)) {
    check(false, path, `must be a player object, got ${shown(player)}`)
    return
  }

  const id = player['id']
  if (!isText(id)) {
    check(false, `${path}.id`, `must be a non-empty string, got ${shown(id)}`)
  } else {
    const first = playerIds.get(id)
    check(
      first === undefined,
      `${path}.id`,
      `must be unique in the match: ${id} is also at ${first}`,
    )
    if (first === undefined) playerIds.set(id, path)
  }

  check(
    isText(player['name']),
    `${path}.name`,
    `must be a non-empty string, got ${shown(player['name'])}`,
  )

  const shirt = player['shirtNumber']
  if (!Number.isInteger(shirt) || (shirt as number) < 1 || (shirt as number) > 99) {
    check(false, `${path}.shirtNumber`, `must be an integer from 1 to 99, got ${shown(shirt)}`)
  } else {
    check(
      !shirtNumbers.has(shirt),
      `${path}.shirtNumber`,
      `must be unique in the team: another player wears ${shirt}`,
    )
    shirtNumbers.add(shirt)
  }

  check(
    POSITIONS.includes(player['position'] as Position),
    `${path}.position`,
    `must be one of ${POSITIONS.join(', ')}, got ${shown(player['position'])}`,
  )

  const attributes = player['attributes']
  if (!isObject(attributes)) {
    check(
      false,
      `${path}.attributes`,
      `must be an object with the eight attributes, got ${shown(attributes)}`,
    )
    return
  }
  for (const key of ATTRIBUTE_KEYS) {
    const value = attributes[key]
    check(
      Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 99,
      `${path}.attributes.${key}`,
      `must be an integer from 1 to 99, got ${shown(value)}`,
    )
  }
}

/** The starters must be in the positions their formation implies: one keeper and its banks. */
function checkShape(
  starters: readonly unknown[],
  formation: Formation,
  path: string,
  check: Check,
): void {
  const counts: Record<Position, number> = { GK: 0, DF: 0, MF: 0, FW: 0 }
  for (const player of starters) {
    const position = isObject(player) ? player['position'] : undefined
    if (POSITIONS.includes(position as Position)) counts[position as Position] += 1
  }
  const shape = FORMATIONS[formation]
  const describe = (c: Readonly<Record<Position, number>>): string =>
    POSITIONS.map((p) => `${c[p]} ${p}`).join(', ')
  check(
    POSITIONS.every((p) => counts[p] === shape[p]),
    path,
    `${formation} needs ${describe(shape)}; these starters are ${describe(counts)}`,
  )
}

const fail = (errors: readonly SheetError[]): Result<MatchSheet, readonly SheetError[]> => ({
  ok: false,
  errors,
})

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

/** A value as it should read in an error message. */
const shown = (value: unknown): string =>
  typeof value === 'string'
    ? JSON.stringify(value)
    : value === undefined
      ? 'undefined'
      : (JSON.stringify(value) ?? String(value))
