import type { MatchEvent, MatchReport, MatchSheet, SideStats } from '@aftertouch/contract'
import { navKeyOf } from './nav.ts'

/** The goals the report lists, the latest ones; older ones fold into a count. */
export const MAX_GOAL_LINES = 6
/** The longest goal line, in characters of the font, so it fits the view with a margin. */
const GOAL_CHARS = 56

/** What the full-time report says, line by line (#129). */
export interface ReportText {
  readonly score: string
  readonly goals: readonly string[]
  /** Each stat: the home value, its name, the away value. */
  readonly stats: readonly (readonly [string, string, string])[]
}

/**
 * The full-time report as lines for the canvas: the score, the goals with their minute and
 * scorer (the latest `MAX_GOAL_LINES`, older ones counted), and each side's shots, shots on
 * target and possession. Player names come from the sheet.
 *
 * @example reportText(report, sheet).score // 'Barcelona 2 - 1 Madrid'
 */
export function reportText(report: MatchReport, sheet: MatchSheet): ReportText {
  const names = new Map(
    [...sheet.home.starters, ...sheet.home.bench, ...sheet.away.starters, ...sheet.away.bench].map(
      (p) => [p.id, p.name],
    ),
  )
  const scored = report.events.filter((e) => e.type === 'goal')
  const goals: string[] = []
  if (scored.length === 0) goals.push('No goals')
  if (scored.length > MAX_GOAL_LINES)
    goals.push(`${scored.length - MAX_GOAL_LINES + 1} earlier goals`)
  const shown = scored.length > MAX_GOAL_LINES ? scored.slice(-(MAX_GOAL_LINES - 1)) : scored
  for (const event of shown) {
    if (event.type !== 'goal') continue
    const team = event.side === 'home' ? sheet.home.name : sheet.away.name
    const own = event.ownGoal ? ' (own goal)' : ''
    goals.push(fit(`${minute(event)} ${names.get(event.scorer) ?? event.scorer}${own}, ${team}`))
  }
  const stat = (label: string, pick: (s: SideStats) => number | string) =>
    [String(pick(report.stats.home)), label, String(pick(report.stats.away))] as const
  return {
    score: `${sheet.home.name} ${report.score.home} - ${report.score.away} ${sheet.away.name}`,
    goals,
    stats: [
      stat('Shots', (s) => s.shots),
      stat('On target', (s) => s.shotsOnTarget),
      stat('Possession', (s) => `${s.possession}%`),
    ],
  }
}

/** The keys that leave the report for the menu: Enter, Space and Esc. */
export const leavesReport = (code: string): boolean => {
  const key = navKeyOf(code)
  return key === 'choose' || key === 'back'
}

/** R on the report watches the match again (#30). */
export const opensReplay = (code: string): boolean => code === 'KeyR'

const minute = (event: MatchEvent): string =>
  event.at.stoppage > 0 ? `${event.at.minute}+${event.at.stoppage}'` : `${event.at.minute}'`

const fit = (line: string): string =>
  line.length <= GOAL_CHARS ? line : `${line.slice(0, GOAL_CHARS - 3)}...`
