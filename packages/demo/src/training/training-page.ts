import { DRILLS, startDrill, tacticLabel, type Drill } from '@aftertouch/client/training'
import { describeEnd, hashOf, routeOf, stepThrough } from './training-route.ts'
import './training.css'

const NAMES = DRILLS.map((s) => s.name)

/**
 * Training mode (#84, #85, #124): `#/training` lists every drill by group, `#/training/<name>`
 * plays one under a band that says what it is and how the last run ended. R plays it again,
 * N and P go to the next and previous, Esc back to the list, and from the list to the menu
 * (`onExit`, #126). A run freezes when it ends, until R. Returns what removes it.
 */
export function mountTraining(host: HTMLElement, onExit: () => void): () => void {
  let stopRun: (() => void) | null = null
  const show = () => {
    stopRun?.()
    stopRun = null
    host.replaceChildren()
    const route = routeOf(location.hash, NAMES)
    if (route.page === 'list') host.append(listView(onExit))
    else if (route.page === 'unknown') host.append(unknownView(route.name))
    else if (route.page === 'drill') stopRun = play(host, route.index)
  }
  const onKey = (e: KeyboardEvent) => {
    const route = routeOf(location.hash, NAMES)
    if (e.code === 'Escape') {
      if (route.page === 'list') onExit()
      else location.hash = hashOf()
      return
    }
    if (route.page !== 'drill') return
    const by = e.code === 'KeyN' ? 1 : e.code === 'KeyP' ? -1 : 0
    const next = by === 0 ? null : hashOf(NAMES[stepThrough(route.index, by, NAMES.length)])
    // Going to the drill already open (a list of one) plays it again, like R.
    if (next !== null && next !== location.hash) location.hash = next
    else if (next !== null || e.code === 'KeyR') show()
  }
  addEventListener('hashchange', show)
  addEventListener('keydown', onKey)
  show()
  return () => {
    removeEventListener('hashchange', show)
    removeEventListener('keydown', onKey)
    stopRun?.()
    host.replaceChildren()
  }
}

/** Plays drill `index` in `host` under its band; returns what stops it. */
function play(host: HTMLElement, index: number): () => void {
  const drill = DRILLS[index]!
  const outcome = element('p', 'training__outcome', 'Playing…')
  const tactics = element('p', 'training__tactics')
  host.append(band(drill, index, outcome, tactics))
  const pitch = element('div', 'training__pitch')
  host.append(pitch)
  const shown: { home: Team | null; away: Team | null } = { home: null, away: null }
  const run = startDrill(pitch, drill, {
    onEnd: (end) => {
      outcome.textContent = `${describeEnd(end)}. Press R to play it again.`
      outcome.classList.add('training__outcome--ended')
    },
    // Named from the key itself: the team takes it on the next tick.
    onTactic: (side, key) => {
      shown[side] = key
      const { home, away } = shown
      if (home !== null && away !== null) showTactics(tactics, { home, away })
    },
  })
  // As with the match: the running drill, to inspect from the browser console.
  Object.assign(window, { aftertouch: run })
  return run.stop
}

type Team = Parameters<typeof tacticLabel>[0]

/** The two teams' tactics, for a drill where the number keys pick them (ADR-0021). */
function showTactics(line: HTMLElement, teams: { readonly home: Team; readonly away: Team }): void {
  line.textContent = `Home ${tacticLabel(teams.home)} · Rival ${tacticLabel(teams.away)}`
}

function band(
  drill: Drill,
  index: number,
  outcome: HTMLElement,
  tactics: HTMLElement,
): HTMLElement {
  const box = element('header', 'training__band')
  const title = element('p', 'training__title')
  title.append(
    element('span', 'training__group', drill.group),
    ` · ${drill.name} `,
    element('span', 'training__position', `${index + 1}/${DRILLS.length}`),
  )
  box.append(
    title,
    element('p', 'training__try', drill.tryThis),
    element(
      'p',
      'training__keys',
      drill.tacticKeys === true
        ? '1–0 tactic · Shift+1–0 rival tactic · R again · N next · P previous · Esc list'
        : 'R again · N next · P previous · Esc list',
    ),
    ...(drill.tacticKeys === true ? [tactics] : []),
    outcome,
  )
  return box
}

function listView(onExit: () => void): HTMLElement {
  const page = element('section', 'training__list')
  page.append(element('h1', 'training__heading', 'Training'))
  const groups = [...new Set(DRILLS.map((s) => s.group))]
  for (const group of groups) {
    page.append(element('h2', 'training__group-heading', group))
    const items = element('ul', 'training__items')
    for (const s of DRILLS.filter((x) => x.group === group)) {
      const item = element('li', 'training__item')
      const link = element('a', 'training__link', s.name)
      link.setAttribute('href', hashOf(s.name))
      item.append(link, element('span', 'training__item-try', ` ${s.tryThis}`))
      items.append(item)
    }
    page.append(items)
  }
  const back = element('button', 'training__link', 'Back to menu')
  back.addEventListener('click', onExit)
  page.append(element('p', 'training__footer'))
  page.lastElementChild!.append(back)
  return page
}

function unknownView(name: string): HTMLElement {
  const page = element('section', 'training__list')
  page.append(element('p', 'training__try', `No drill is called “${name}”.`))
  const back = element('a', 'training__link', 'All drills')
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
