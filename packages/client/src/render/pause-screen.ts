import type { MatchEvent, MatchReport, MatchSheet, SideStats } from '@aftertouch/contract'

/** The longest line a column of the pause screen holds, in characters of the 8 px font. */
export const PAUSE_COLUMN_CHARS = 36
/** The goals the summary lists, the latest ones; older ones fold into a count. */
const MAX_GOALS = 6

/** The controls, as the pause screen lists them: key, then what it does. */
export const KEY_BINDINGS: readonly (readonly [string, string])[] = [
  ['I J K L', 'Run'],
  ['F', 'Shoot · tackle'],
  ['D', 'Pass · steal'],
  ['W', 'Sprint'],
  ['S', 'Switch player'],
  ['1–0', 'Tactic'],
  ['M · − +', 'Sound · volume'],
  ['Tab', 'Line-ups'],
  ['Space', 'Resume'],
]

/** The line the keys gain when the human can make subs (#171). */
export const SUBS_BINDING: readonly [string, string] = ['B', 'Substitutions']

/** The controls in watch mode, where the AI plays both sides and the player only coaches. */
export const WATCH_BINDINGS: readonly (readonly [string, string])[] = [
  ['1–0', 'Tactic'],
  ['M · − +', 'Sound · volume'],
  ['Tab', 'Line-ups'],
  ['Space', 'Resume'],
]

/** The line the keys gain when the host lets the player quit (#126). */
export const QUIT_BINDING: readonly [string, string] = ['Esc · Q', 'Quit to menu']

/**
 * What the pause screen says: the same summary as the report at full time (the score, the
 * goals with their minute and scorer, shots, on target and possession), and the keys, with
 * Esc or Q to quit when `canQuit`, B for the subs screen when `canSub`; when `watching` (no
 * human side), only the coach's keys.
 * Each line fits a column of `PAUSE_COLUMN_CHARS`.
 *
 * @example pauseScreen(buildReport(state), sheet).summary[0] // 'Barcelona 1 - 0 Madrid'
 */
export function pauseScreen(
  report: MatchReport,
  sheet: MatchSheet,
  canQuit = false,
  watching = false,
  canSub = false,
): { summary: string[]; keys: string[] } {
  const names = new Map(
    [...sheet.home.starters, ...sheet.home.bench, ...sheet.away.starters, ...sheet.away.bench].map(
      (p) => [p.id, p.name],
    ),
  )
  const summary = [
    `${sheet.home.name} ${report.score.home} - ${report.score.away} ${sheet.away.name}`,
    '',
  ]
  const goals = report.events.filter((e) => e.type === 'goal')
  if (goals.length === 0) summary.push('No goals')
  if (goals.length > MAX_GOALS) summary.push(`${goals.length - MAX_GOALS} earlier goals`)
  for (const event of goals.slice(-MAX_GOALS)) {
    if (event.type !== 'goal') continue
    const team = event.side === 'home' ? sheet.home.name : sheet.away.name
    const own = event.ownGoal ? ' (og)' : ''
    summary.push(`${minute(event)} ${names.get(event.scorer) ?? event.scorer}${own}, ${team}`)
  }
  summary.push('')
  const row = (label: string, pick: (s: SideStats) => number | string) =>
    `${String(pick(report.stats.home)).padStart(4)}  ${label.padEnd(10)}  ${pick(report.stats.away)}`
  summary.push(
    row('Shots', (s) => s.shots),
    row('On target', (s) => s.shotsOnTarget),
    row('Possession', (s) => `${s.possession}%`),
  )
  const own = watching ? WATCH_BINDINGS : KEY_BINDINGS
  const bindings = [...own, ...(canSub ? [SUBS_BINDING] : []), ...(canQuit ? [QUIT_BINDING] : [])]
  const keys = bindings.map(([key, does]) => `${key.padEnd(9)}${does}`)
  return { summary: summary.map(fit), keys: keys.map(fit) }
}

const minute = (event: MatchEvent): string =>
  event.at.stoppage > 0 ? `${event.at.minute}+${event.at.stoppage}'` : `${event.at.minute}'`

/** A line cut to the column, with an ellipsis when it was longer. */
const fit = (line: string): string =>
  line.length <= PAUSE_COLUMN_CHARS ? line : `${line.slice(0, PAUSE_COLUMN_CHARS - 1)}…`
