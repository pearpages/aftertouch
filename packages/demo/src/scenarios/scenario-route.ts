import type { ScenarioEnd } from '@aftertouch/client/testing'

/** What the page shows, read from the URL's hash (#84). */
export type Route =
  | { readonly page: 'match' }
  | { readonly page: 'list' }
  | { readonly page: 'scenario'; readonly index: number }
  | { readonly page: 'unknown'; readonly name: string }

const PREFIX = '#/scenarios'

/**
 * The route for `hash`, given the scenario names in list order: `#/scenarios` is the list,
 * `#/scenarios/<name>` one scenario, anything else the normal match.
 *
 * @example routeOf('#/scenarios/short-pass', ['short-pass']) // { page: 'scenario', index: 0 }
 */
export function routeOf(hash: string, names: readonly string[]): Route {
  if (hash !== PREFIX && !hash.startsWith(`${PREFIX}/`)) return { page: 'match' }
  const name = hash.slice(PREFIX.length + 1)
  if (name === '') return { page: 'list' }
  const index = names.indexOf(name)
  return index === -1 ? { page: 'unknown', name } : { page: 'scenario', index }
}

/** The hash of one scenario, or of the list. */
export const hashOf = (name?: string): string => (name === undefined ? PREFIX : `${PREFIX}/${name}`)

/** The index `by` places from `index` in a list of `count`, going round at the ends. */
export function stepThrough(index: number, by: number, count: number): number {
  return (((index + by) % count) + count) % count
}

const RESTARTS: Readonly<Record<string, string>> = {
  throwIn: 'throw-in',
  corner: 'corner',
  goalKick: 'goal kick',
  freeKick: 'free kick',
  penalty: 'penalty',
  kickoff: 'kickoff',
}

/** A slot as the scenarios name players: `home 6`, `away 3`. */
const who = (slot: number): string => (slot < 11 ? `home ${slot}` : `away ${slot - 11}`)

/**
 * How a run ended, in a few English words for the band.
 *
 * @example describeEnd({ kind: 'time', seconds: 10 }) // 'Time up: 10 s'
 */
export function describeEnd(end: ScenarioEnd): string {
  switch (end.kind) {
    case 'goal':
      return end.scorer === -1
        ? `Goal for ${end.side}`
        : `Goal for ${end.side} (${who(end.scorer)})`
    case 'foul':
      return `Foul by ${who(end.by)} on ${who(end.on)}`
    case 'out':
      return `Ball out: ${RESTARTS[end.restart] ?? end.restart}`
    case 'time':
      return `Time up: ${end.seconds} s`
  }
}
