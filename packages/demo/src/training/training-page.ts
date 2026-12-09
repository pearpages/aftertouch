import { DRILLS, startDrill, tacticLabel } from '@aftertouch/client/training'
import { mountDrillStrip, type StripText } from '../screens/drill-strip-view.ts'
import { listRows } from '../screens/training-list.ts'
import { mountTrainingList } from '../screens/training-list-view.ts'
import { describeEnd, hashOf, routeOf, stepThrough } from './training-route.ts'
import './training.css'

const NAMES = DRILLS.map((s) => s.name)
const ROWS = listRows(DRILLS)

/**
 * Training mode (#84, #85, #124, #127), on the canvas: `#/training` lists every drill by group,
 * `#/training/<name>` plays one under a strip that says what it is and how the last run ended.
 * R plays it again, N and P go to the next and previous, Esc back to the list, and from the
 * list to the menu (`onExit`, #126). A run freezes when it ends, until R. Returns what removes it.
 */
export function mountTraining(host: HTMLElement, onExit: () => void): () => void {
  let leave: (() => void) | null = null
  let lastDrill = 0
  const show = () => {
    leave?.()
    leave = null
    host.replaceChildren()
    const route = routeOf(location.hash, NAMES)
    if (route.page === 'drill') {
      lastDrill = route.index
      leave = play(host, route.index)
    } else if (route.page !== 'match') {
      leave = mountTrainingList(host, DRILLS, ROWS, {
        selected: lastDrill,
        notice: route.page === 'unknown' ? `NO DRILL IS CALLED "${route.name}"` : null,
        onPlay: (drill) => (location.hash = hashOf(NAMES[drill])),
        onBack: onExit,
      })
    }
  }
  const onKey = (e: KeyboardEvent) => {
    const route = routeOf(location.hash, NAMES)
    if (route.page !== 'drill') return
    if (e.code === 'Escape') {
      location.hash = hashOf()
      return
    }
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
    leave?.()
    host.replaceChildren()
  }
}

type Team = Parameters<typeof tacticLabel>[0]

/** Plays drill `index` in `host` under its strip; returns what stops it. */
function play(host: HTMLElement, index: number): () => void {
  const drill = DRILLS[index]!
  const layout = element('div', 'training__drill')
  const stripHost = element('div', 'training__strip')
  const pitch = element('div', 'training__pitch')
  layout.append(stripHost, pitch)
  host.append(layout)
  let outcome: string | null = null
  const shown: { home: Team | null; away: Team | null } = { home: null, away: null }
  const run = startDrill(pitch, drill, {
    onEnd: (end) => {
      outcome = `${describeEnd(end)}. R to play it again`
    },
    // Named from the key itself: the team takes it on the next tick.
    onTactic: (side, key) => {
      shown[side] = key
    },
  })
  const text = (): StripText => ({
    group: drill.group,
    name: drill.name,
    position: `${index + 1}/${DRILLS.length}`,
    tryThis: drill.tryThis,
    outcome,
    tactics:
      shown.home !== null && shown.away !== null
        ? [tacticLabel(shown.home), tacticLabel(shown.away)]
        : null,
    keys:
      drill.tacticKeys === true
        ? '1-0 tactic · Shift 1-0 rival · R again · N next · P prev · Esc'
        : 'R again · N next · P previous · Esc list',
  })
  const dropStrip = mountDrillStrip(
    stripHost,
    pitch.querySelector('canvas')!,
    drill.tacticKeys === true,
    text,
  )
  // The strip now takes room above the pitch: let the pitch fit what is left.
  dispatchEvent(new Event('resize'))
  // As with the match: the running drill, to inspect from the browser console.
  Object.assign(window, { aftertouch: run })
  return () => {
    dropStrip()
    run.stop()
  }
}

function element(tag: string, className: string): HTMLElement {
  const e = document.createElement(tag)
  e.className = className
  return e
}
