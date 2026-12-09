import type { MatchEvent, MatchReport, MatchSheet, SideStats } from '@aftertouch/contract'

/**
 * The match report as a small HTML card for the demo page: the score, the goals with their
 * minute and scorer, and each side's stats, then a button back to the menu (#126). Player
 * names come from the sheet.
 */
export function reportView(
  report: MatchReport,
  sheet: MatchSheet,
  onBack: () => void,
): HTMLElement {
  const names = new Map(
    [...sheet.home.starters, ...sheet.home.bench, ...sheet.away.starters, ...sheet.away.bench].map(
      (p) => [p.id, p.name],
    ),
  )
  const card = element('section', 'demo__report')
  card.append(
    element(
      'h2',
      'demo__report-score',
      `${sheet.home.name} ${report.score.home} - ${report.score.away} ${sheet.away.name}`,
    ),
  )
  const goals = element('ul', 'demo__report-goals')
  for (const event of report.events) {
    if (event.type !== 'goal') continue
    const team = event.side === 'home' ? sheet.home.name : sheet.away.name
    const own = event.ownGoal ? ' (own goal)' : ''
    goals.append(
      element(
        'li',
        '',
        `${minute(event)} ${names.get(event.scorer) ?? event.scorer}${own}, ${team}`,
      ),
    )
  }
  if (goals.childElementCount === 0) goals.append(element('li', '', 'No goals'))
  card.append(goals)
  const table = element('table', 'demo__report-stats')
  const row = (label: string, pick: (s: SideStats) => number | string) => {
    const tr = element('tr', '')
    tr.append(
      element('td', '', String(pick(report.stats.home))),
      element('th', '', label),
      element('td', '', String(pick(report.stats.away))),
    )
    table.append(tr)
  }
  row('Shots', (s) => s.shots)
  row('On target', (s) => s.shotsOnTarget)
  row('Possession', (s) => `${s.possession}%`)
  card.append(table)
  const back = element('button', 'demo__report-back', 'Back to menu')
  back.addEventListener('click', onBack)
  card.append(back)
  return card
}

const minute = (event: MatchEvent): string =>
  event.at.stoppage > 0 ? `${event.at.minute}+${event.at.stoppage}'` : `${event.at.minute}'`

function element(tag: string, className: string, text?: string): HTMLElement {
  const el = document.createElement(tag)
  if (className !== '') el.className = className
  if (text !== undefined) el.textContent = text
  return el
}
