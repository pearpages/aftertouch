import { FORMATIONS, type Formation, type Position, type Side } from '@aftertouch/contract'
import { PITCH_HALF_LENGTH_M } from './pitch.ts'
import { NO_PLAYER, type MatchState, type PlayerBody } from './state.ts'

/** How deep each position lines up, as a share of the own half from the halfway line. */
const DEPTH: Readonly<Record<Position, number>> = { GK: 0.95, DF: 0.66, MF: 0.38, FW: 0.15 }
/** The width a bank spreads across, in metres. */
const SPREAD_M = 56
/** Outfield banks, from the back. */
const BANKS: readonly Position[] = ['DF', 'MF', 'FW']

/**
 * Where the player `place`-th of `count` in a bank of `position` stands at kickoff for `side`
 * (home defends −y): their formation place, into `out`.
 */
export function formationSpot(
  side: Side,
  position: Position,
  place: number,
  count: number,
  out: { x: number; y: number },
): void {
  const sign = side === 'home' ? -1 : 1
  out.x = sign * (-SPREAD_M / 2 + ((place + 1) * SPREAD_M) / (count + 1))
  out.y = sign * DEPTH[position] * PITCH_HALF_LENGTH_M
}

/**
 * Re-forms `side` in `formation` (ADR-0021). The player the human controls keeps a place in
 * their own bank when the new formation has one, the place nearest them, since they are off
 * the shape with the ball anyway. The other outfield players in play, ordered defenders first,
 * then the deepest, then the most central, fill the remaining places bank by bank; within a
 * bank they take its places from one touchline to the other as they stand, so nobody crosses
 * the pitch. Each gets the position and the place, kept as far up or back from the
 * formation's own places as the team stood (none in a match; a drill's layout sets one).
 * The keeper stays. A side a man down leaves its last bank short. A rare event: it may
 * allocate (P11, ADR-0013).
 *
 * @example reform(state, 'home', '3-5-2') // the fourth defender becomes a midfielder
 */
export function reform(state: MatchState, side: Side, formation: Formation): void {
  const sign = side === 'home' ? -1 : 1
  const rank = (p: PlayerBody) => BANKS.indexOf(p.position)
  const depthY = (p: PlayerBody) => sign * DEPTH[p.position] * PITCH_HALF_LENGTH_M
  const outfield = state.players.filter(
    (p) => p.side === side && !p.outOfPlay && p.position !== 'GK',
  )
  if (outfield.length === 0) return
  // How far the team stands from its formation's own places, up the pitch.
  let offsetY = 0
  for (const p of outfield) offsetY += p.kickoffY - depthY(p)
  offsetY /= outfield.length
  const counts = FORMATIONS[formation]
  // Every place, bank by bank, each bank from the touchline place 0 stands on (+x for home).
  const places: { position: Position; x: number; y: number }[] = []
  const spot = { x: 0, y: 0 }
  for (const position of BANKS) {
    for (let place = 0; place < counts[position]; place++) {
      formationSpot(side, position, place, counts[position], spot)
      places.push({ position, x: spot.x, y: spot.y + offsetY })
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
  // Deeper is towards the goal defended: −y for home, +y for away.
  others.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      -sign * (a.kickoffY - b.kickoffY) ||
      Math.abs(a.kickoffX) - Math.abs(b.kickoffX),
  )
  for (const position of BANKS) {
    const free = places.filter((q) => q.position === position).length
    const bank = others.splice(0, free)
    bank.sort((a, b) => sign * (a.kickoffX - b.kickoffX))
    for (const p of bank)
      take(
        p,
        places.findIndex((q) => q.position === position),
      )
  }
}
