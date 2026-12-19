import {
  FORMATIONS,
  POSITIONS,
  type Formation,
  type Position,
  type Side,
} from '@aftertouch/contract'
import { PITCH_HALF_LENGTH_M } from './pitch.ts'
import { NO_PLAYER, type MatchState, type PlayerBody } from './state.ts'

/** How deep each position lines up, as a share of the own half from the halfway line. */
const DEPTH: Readonly<Record<Position, number>> = { GK: 0.95, DF: 0.66, MF: 0.38, FW: 0.15 }
/**
 * Banks a formation splits into several lines, from the back: `[count, depth]` per line, with
 * depth as `DEPTH` measures. The 4-2-3-1 plays its five MF as 2 holding and 3 further up
 * (ADR-0029).
 */
const SPLIT_BANKS: Readonly<
  Partial<Record<Formation, Partial<Record<Position, readonly (readonly [number, number])[]>>>>
> = {
  '4-2-3-1': {
    MF: [
      [2, 0.5],
      [3, 0.27],
    ],
  },
}
/** The width a line spreads across, in metres. */
const SPREAD_M = 56
/** Outfield banks, from the back. */
const BANKS: readonly Position[] = ['DF', 'MF', 'FW']

/** One line of a formation: `count` players of `position`, side by side at `depth`. */
export interface FormationLine {
  readonly position: Position
  readonly count: number
  /** A share of the own half from the halfway line, as `DEPTH`. */
  readonly depth: number
}

/**
 * A formation's lines, from the keeper up: one per position at its `DEPTH`, except the banks
 * `SPLIT_BANKS` splits.
 */
function linesOf(formation: Formation): readonly FormationLine[] {
  const counts = FORMATIONS[formation]
  const lines: FormationLine[] = []
  for (const position of POSITIONS) {
    const split = SPLIT_BANKS[formation]?.[position]
    if (split === undefined) {
      lines.push({ position, count: counts[position], depth: DEPTH[position] })
      continue
    }
    for (const [count, depth] of split) lines.push({ position, count, depth })
  }
  return lines
}

/** Each formation's lines, built once. */
const LINES = Object.fromEntries(
  (Object.keys(FORMATIONS) as Formation[]).map((f) => [f, linesOf(f)]),
) as Readonly<Record<Formation, readonly FormationLine[]>>

/**
 * A formation's lines from the keeper up: one per position, except the 4-2-3-1's midfield,
 * which is two (ADR-0029). A position's players fill its lines deepest first.
 *
 * @example formationLines('4-2-3-1').map((l) => l.count) // [1, 4, 2, 3, 1]
 */
export function formationLines(formation: Formation): readonly FormationLine[] {
  return LINES[formation]
}

/** The `place`-th of `count` across a line at `depth`, for `side` (home defends −y), into `out`. */
function lineSpot(
  side: Side,
  depth: number,
  place: number,
  count: number,
  out: { x: number; y: number },
): void {
  const sign = side === 'home' ? -1 : 1
  out.x = sign * (-SPREAD_M / 2 + ((place + 1) * SPREAD_M) / (count + 1))
  out.y = sign * depth * PITCH_HALF_LENGTH_M
}

/**
 * Where the `place`-th player of `position` in `formation` stands at kickoff for `side`
 * (home defends −y): their formation place, into `out`. Places run line by line from the
 * back, each line from one touchline to the other, so in a 4-2-3-1 the MF places 0 and 1 hold
 * and 2 to 4 play further up. Throws for a place the formation does not have.
 *
 * @example formationSpot('home', '4-2-3-1', 'MF', 2, out) // the first of the three further up
 */
export function formationSpot(
  side: Side,
  formation: Formation,
  position: Position,
  place: number,
  out: { x: number; y: number },
): void {
  let first = 0
  for (const line of LINES[formation]) {
    if (line.position !== position) continue
    if (place < first + line.count) {
      lineSpot(side, line.depth, place - first, line.count, out)
      return
    }
    first += line.count
  }
  throw new Error(`a ${formation} has no ${position} place ${place}`)
}

/**
 * Re-forms `side` from the formation it plays in `formation` (ADR-0021, ADR-0029). The player
 * the human controls keeps a place in their own bank when the new formation has one, the place
 * nearest them, since they are off the shape with the ball anyway. The other outfield players
 * in play, ordered defenders first, then the deepest, then the most central, fill the remaining
 * places line by line from the back, so a 4-2-3-1's deepest midfielders hold; within a line
 * they take its places from one touchline to the other as they stand, so nobody crosses the
 * pitch. Each gets the position and the place, kept as far up or back from the formation's
 * own places as the team stood (none in a match; a drill's layout sets one). The keeper stays.
 * A side a man down leaves its last line short. A rare event: it may allocate (P11, ADR-0013).
 *
 * @example reform(state, 'home', '3-5-2') // the fourth defender becomes a midfielder
 */
export function reform(state: MatchState, side: Side, formation: Formation): void {
  const sign = side === 'home' ? -1 : 1
  const rank = (p: PlayerBody) => BANKS.indexOf(p.position)
  // Deeper is towards the goal defended: −y for home, +y for away.
  const deeperFirst = (a: PlayerBody, b: PlayerBody) => -sign * (a.kickoffY - b.kickoffY)
  const outfield = state.players.filter(
    (p) => p.side === side && !p.outOfPlay && p.position !== 'GK',
  )
  if (outfield.length === 0) return
  // How far the team stands from its formation's own places, up the pitch. Each bank's
  // players, deepest first, stand on the current formation's lines for it in order.
  let offsetY = 0
  for (const position of BANKS) {
    const bank = outfield.filter((p) => p.position === position).sort(deeperFirst)
    let k = 0
    for (const line of LINES[state.teams[side].formation]) {
      if (line.position !== position) continue
      for (let i = 0; i < line.count && k < bank.length; i++, k++) {
        offsetY += bank[k]!.kickoffY - sign * line.depth * PITCH_HALF_LENGTH_M
      }
    }
    for (; k < bank.length; k++) {
      offsetY += bank[k]!.kickoffY - sign * DEPTH[position] * PITCH_HALF_LENGTH_M
    }
  }
  offsetY /= outfield.length
  const counts = FORMATIONS[formation]
  // Every place, line by line from the back, each line from the touchline place 0 stands on
  // (+x for home).
  const lines = LINES[formation]
  const places: { position: Position; line: number; x: number; y: number }[] = []
  const spot = { x: 0, y: 0 }
  for (let line = 0; line < lines.length; line++) {
    const { position, count, depth } = lines[line]!
    if (position === 'GK') continue
    for (let place = 0; place < count; place++) {
      lineSpot(side, depth, place, count, spot)
      places.push({ position, line, x: spot.x, y: spot.y + offsetY })
    }
  }
  const take = (p: PlayerBody, k: number) => {
    const place = places.splice(k, 1)[0]!
    p.position = place.position
    p.kickoffX = place.x
    p.kickoffY = place.y
  }
  const human = state.control.player === NO_PLAYER ? null : state.players[state.control.player]!
  const others = outfield.filter((p) => p !== human)
  if (human !== null && outfield.includes(human) && counts[human.position] > 0) {
    let nearest = -1
    for (let k = 0; k < places.length; k++) {
      if (places[k]!.position !== human.position) continue
      const d = Math.abs(places[k]!.x - human.kickoffX)
      if (nearest === -1 || d < Math.abs(places[nearest]!.x - human.kickoffX)) nearest = k
    }
    take(human, nearest)
  } else if (human !== null && outfield.includes(human)) {
    others.push(human)
  }
  others.sort(
    (a, b) => rank(a) - rank(b) || deeperFirst(a, b) || Math.abs(a.kickoffX) - Math.abs(b.kickoffX),
  )
  for (let line = 0; line < lines.length; line++) {
    const free = places.filter((q) => q.line === line).length
    const row = others.splice(0, free)
    row.sort((a, b) => sign * (a.kickoffX - b.kickoffX))
    for (const p of row)
      take(
        p,
        places.findIndex((q) => q.line === line),
      )
  }
}
