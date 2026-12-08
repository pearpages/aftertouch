/**
 * Goalkeepers' kits. The match sheet gives each team one kit; a keeper wears their own, picked
 * here from a fixed list so it stands apart from both teams' shirts, from the other keeper's
 * and from the referee's black. No green: it would sink into the pitch.
 */

export interface KitColours {
  readonly shirt: string
  readonly shorts: string
  /** The stripe colour of a striped shirt. Keepers and the referee wear plain shirts. */
  readonly stripes?: string
}

/** The referee's kit: all black, so no keeper wears black. */
export const REFEREE_KIT: KitColours = { shirt: '#161616', shorts: '#161616' }

/** Tried in order; the first far enough from every shirt already on the pitch wins. */
export const KEEPER_KITS: readonly KitColours[] = [
  { shirt: '#f2c230', shorts: '#232323' },
  { shirt: '#e8742a', shorts: '#232323' },
  { shirt: '#8a5cc4', shorts: '#2a2238' },
  { shirt: '#2fb8c8', shorts: '#1d3a40' },
  { shirt: '#e86aa8', shorts: '#3a2430' },
  { shirt: '#f2f2f2', shorts: '#3a3a3a' },
]

/** How far apart two shirts must be, as a straight-line distance in RGB (0–441). */
export const KEEPER_CLASH_DISTANCE = 150

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** The straight-line distance between two `#rrggbb` colours in RGB. */
export function colourDistance(a: string, b: string): number {
  const [ar, ag, ab] = rgb(a)
  const [br, bg, bb] = rgb(b)
  return Math.hypot(ar - br, ag - bg, ab - bb)
}

/** The first keeper kit far from every shirt in `taken`; the farthest one if none is. */
function pick(taken: readonly string[]): KitColours {
  const gap = (kit: KitColours) => Math.min(...taken.map((s) => colourDistance(kit.shirt, s)))
  const clear = KEEPER_KITS.find((kit) => gap(kit) >= KEEPER_CLASH_DISTANCE)
  if (clear !== undefined) return clear
  return KEEPER_KITS.reduce((best, kit) => (gap(kit) > gap(best) ? kit : best))
}

/** A kit's shirt colours: the shirt, and its stripes if it has any. */
const shirtColours = (kit: KitColours): string[] =>
  kit.stripes === undefined ? [kit.shirt] : [kit.shirt, kit.stripes]

/**
 * Each side's keeper kit: apart from both teams' shirts and stripes and the referee and, the
 * away one, from the home keeper.
 */
export function keeperKits(
  home: KitColours,
  away: KitColours,
): { home: KitColours; away: KitColours } {
  const taken = [...shirtColours(home), ...shirtColours(away), REFEREE_KIT.shirt]
  const homeKeeper = pick(taken)
  return { home: homeKeeper, away: pick([...taken, homeKeeper.shirt]) }
}
