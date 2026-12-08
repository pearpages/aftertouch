import { SCENARIOS, startScenario, tacticLabel, type Scenario } from '@aftertouch/client/testing'
import { describeEnd, hashOf, routeOf, stepThrough } from './scenario-route.ts'
import './scenarios.css'

const NAMES = SCENARIOS.map((s) => s.name)

/**
 * The scenario routes, in `pnpm dev` only (#84, #85): `#/scenarios` lists every scenario by
 * group, `#/scenarios/<name>` plays one under a band that says what it is and how the last run
 * ended. R plays it again, N and P go to the next and previous, Esc back to the list. A run
 * freezes when it ends, until R.
 */
export function mountScenarios(host: HTMLElement): void {
  let stopRun: (() => void) | null = null
  const show = () => {
    stopRun?.()
    stopRun = null
    host.replaceChildren()
    const route = routeOf(location.hash, NAMES)
    if (route.page === 'list') host.append(listView())
    else if (route.page === 'unknown') host.append(unknownView(route.name))
    else if (route.page === 'scenario') stopRun = play(host, route.index)
  }
  window.addEventListener('hashchange', show)
  window.addEventListener('keydown', (e) => {
    const route = routeOf(location.hash, NAMES)
    if (e.code === 'Escape' && route.page !== 'list') location.hash = hashOf()
    if (route.page !== 'scenario') return
    const by = e.code === 'KeyN' ? 1 : e.code === 'KeyP' ? -1 : 0
    const next = by === 0 ? null : hashOf(NAMES[stepThrough(route.index, by, NAMES.length)])
    // Going to the scenario already open (a list of one) plays it again, like R.
    if (next !== null && next !== location.hash) location.hash = next
    else if (next !== null || e.code === 'KeyR') show()
  })
  show()
}

/** Plays scenario `index` in `host` under its band; returns what stops it. */
function play(host: HTMLElement, index: number): () => void {
  const scenario = SCENARIOS[index]!
  const outcome = element('p', 'scenarios__outcome', 'Playing…')
  const tactics = element('p', 'scenarios__tactics')
  host.append(band(scenario, index, outcome, tactics))
  const pitch = element('div', 'scenarios__pitch')
  host.append(pitch)
  const shown: { home: Team | null; away: Team | null } = { home: null, away: null }
  const run = startScenario(pitch, scenario, {
    onEnd: (end) => {
      outcome.textContent = `${describeEnd(end)}. Press R to play it again.`
      outcome.classList.add('scenarios__outcome--ended')
    },
    // Named from the key itself: the team takes it on the next tick.
    onTactic: (side, key) => {
      shown[side] = key
      const { home, away } = shown
      if (home !== null && away !== null) showTactics(tactics, { home, away })
    },
  })
  // As with the match: the running scenario, to inspect from the browser console.
  Object.assign(window, { aftertouch: run })
  return run.stop
}

type Team = Parameters<typeof tacticLabel>[0]

/** The two teams' tactics, for a scenario where the number keys pick them (ADR-0021). */
function showTactics(line: HTMLElement, teams: { readonly home: Team; readonly away: Team }): void {
  line.textContent = `Home ${tacticLabel(teams.home)} · Rival ${tacticLabel(teams.away)}`
}

function band(
  scenario: Scenario,
  index: number,
  outcome: HTMLElement,
  tactics: HTMLElement,
): HTMLElement {
  const box = element('header', 'scenarios__band')
  const title = element('p', 'scenarios__title')
  title.append(
    element('span', 'scenarios__group', scenario.group),
    ` · ${scenario.name} `,
    element('span', 'scenarios__position', `${index + 1}/${SCENARIOS.length}`),
  )
  box.append(
    title,
    element('p', 'scenarios__try', scenario.tryThis),
    element(
      'p',
      'scenarios__keys',
      scenario.tacticKeys === true
        ? '1–0 tactic · Shift+1–0 rival tactic · R again · N next · P previous · Esc list'
        : 'R again · N next · P previous · Esc list',
    ),
    ...(scenario.tacticKeys === true ? [tactics] : []),
    outcome,
  )
  return box
}

function listView(): HTMLElement {
  const page = element('section', 'scenarios__list')
  page.append(element('h1', 'scenarios__heading', 'Scenarios'))
  const groups = [...new Set(SCENARIOS.map((s) => s.group))]
  for (const group of groups) {
    page.append(element('h2', 'scenarios__group-heading', group))
    const items = element('ul', 'scenarios__items')
    for (const s of SCENARIOS.filter((x) => x.group === group)) {
      const item = element('li', 'scenarios__item')
      const link = element('a', 'scenarios__link', s.name)
      link.setAttribute('href', hashOf(s.name))
      item.append(link, element('span', 'scenarios__item-try', ` ${s.tryThis}`))
      items.append(item)
    }
    page.append(items)
  }
  const back = element('a', 'scenarios__link', 'Play a match instead')
  back.setAttribute('href', '#/')
  page.append(element('p', 'scenarios__footer'))
  page.lastElementChild!.append(back)
  return page
}

function unknownView(name: string): HTMLElement {
  const page = element('section', 'scenarios__list')
  page.append(element('p', 'scenarios__try', `No scenario is called “${name}”.`))
  const back = element('a', 'scenarios__link', 'All scenarios')
  back.setAttribute('href', hashOf())
  page.append(back)
  return page
}

function element(tag: string, className: string, text?: string): HTMLElement {
  const e = document.createElement(tag)
  if (className !== '') e.className = className
  if (text !== undefined) e.textContent = text
  return e
}
