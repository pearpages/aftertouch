import {
  playWelcome,
  startMatch,
  startReplay,
  type Recording,
  type TacticKey,
} from '@aftertouch/client'
import { validateSheet, type MatchSheet } from '@aftertouch/contract'
import { sampleSheet } from './sample-sheets.ts'
import {
  firstScreen,
  isTrainingHash,
  nextScreen,
  screenForHash,
  type FlowEvent,
  type Screen,
} from './screens/flow.ts'
import { mountIntro } from './screens/intro-view.ts'
import { mountLineups } from './screens/lineups-view.ts'
import { mountMenu } from './screens/menu-view.ts'
import { reportText, type ReportText } from './screens/report.ts'
import { mountReport } from './screens/report-view.ts'

const host = document.querySelector<HTMLElement>('.demo')
if (host === null) throw new Error('demo: index.html has no .demo element')

/*
 * The demo's one DOM adapter (#126): it reads the hash, mounts each screen of the flow in
 * `host` and takes the last one down. In `pnpm dev` only, `#/sprites` shows the sprite sheet
 * (#95) instead, outside the flow.
 */
const spritesPage = import.meta.env.DEV && location.hash.startsWith('#/sprites')

let screen: Screen = firstScreen(location.hash)
let leave: () => void = () => {}
/** The last match's report, for the report screen. */
let lastReport: ReportText | null = null
/** The last match as played, for its replay from the report (#30). */
let lastRecording: Recording | null = null
/** The next friendly's sheet: made for its line-ups, then played. */
let nextSheet: MatchSheet | null = null
/** The tactic picked on the line-ups for the side the number keys change, if any. */
let kickoffTactic: TacticKey | null = null
/** Stops the welcome tune, which plays once over the intro and the menu, and not past them. */
let stopWelcome: () => void = () => {}

function go(next: Screen): void {
  if (next === screen) return
  if (next !== 'intro' && next !== 'menu') {
    stopWelcome()
    stopWelcome = () => {}
  }
  leave()
  host!.replaceChildren()
  screen = next
  leave = mount(next)
}

const on = (event: FlowEvent) => go(nextScreen(screen, event))

function mount(s: Screen): () => void {
  switch (s) {
    case 'intro':
      return mountIntro(host!, () => on('introDone'))
    case 'menu':
      return mountMenu(host!, on)
    case 'matchLineups':
      return lineups(host!, false)
    case 'watchLineups':
      return lineups(host!, true)
    case 'match':
    case 'watch':
      return playMatch(host!, nextSheet!, s === 'watch')
    case 'report':
      return mountReport(
        host!,
        lastReport!,
        () => on('backToMenu'),
        () => on('watchReplay'),
      )
    case 'replay':
      return replay(host!, lastRecording!)
    case 'training':
      return training(host!)
  }
}

/** Training mode, on its route: pushed when it was chosen from the menu, dropped on the way out. */
function training(host: HTMLElement): () => void {
  if (!isTrainingHash(location.hash)) history.pushState(null, '', '#/training')
  let dispose: (() => void) | null = null
  let left = false
  void import('./training/training-page.ts').then((page) => {
    if (left) return
    dispose = page.mountTraining(host, () => {
      history.pushState(null, '', location.pathname + location.search)
      on('backToMenu')
    })
  })
  return () => {
    left = true
    dispose?.()
  }
}

/**
 * The next friendly's starting line-ups, before kickoff. Its sheet is made here, with a fresh
 * seed, so the toss and everything else left to chance differ each time (Futbol Manager sends
 * its own); the match then plays that same sheet.
 */
function lineups(host: HTMLElement, watching: boolean): () => void {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0]!
  const result = validateSheet({
    ...sampleSheet,
    seed,
    humanSide: watching ? 'none' : sampleSheet.humanSide,
  })
  if (!result.ok) {
    const report = document.createElement('pre')
    report.className = 'demo__errors'
    report.textContent = result.errors.map((e) => `${e.path}: ${e.message}`).join('\n')
    host.append(report)
    return () => {}
  }
  nextSheet = result.value
  // The side the number keys change: the human's, or watching, the one they coach.
  const side = sampleSheet.humanSide === 'none' ? 'home' : sampleSheet.humanSide
  return mountLineups(
    host,
    nextSheet,
    side,
    (tactic) => {
      kickoffTactic = tactic
      on('kickOff')
    },
    () => on('backToMenu'),
  )
}

/**
 * A friendly between the sample teams, on the sheet its line-ups showed. Watching, the AI
 * plays both sides and the number keys set the tactic of the side the player would have
 * played: they coach it from the bench.
 */
function playMatch(host: HTMLElement, sheet: MatchSheet, watching: boolean): () => void {
  let whistle = 0
  const match = startMatch(host, sheet, {
    // The pitch shows FULL TIME for a moment, then the report takes over (#129).
    onFullTime: (report) => {
      lastReport = reportText(report, sheet)
      lastRecording = match.loop.recording
      whistle = window.setTimeout(() => on('fullTime'), FULL_TIME_PAUSE_MS)
    },
    onQuit: () => on('quit'),
    ...(watching && sampleSheet.humanSide !== 'none' ? { coachSide: sampleSheet.humanSide } : {}),
    ...(kickoffTactic !== null ? { kickoffTactic } : {}),
  })
  // In `pnpm dev` only: the running match, to inspect from the browser console.
  if (import.meta.env.DEV) Object.assign(window, { aftertouch: match })
  return () => {
    clearTimeout(whistle)
    match.stop()
  }
}

/**
 * The last match again (#30), from the report and back to it on Esc. In `pnpm dev` only, the
 * viewer is on `window.aftertouch`, to read its tick from the console.
 */
function replay(host: HTMLElement, recording: Recording): () => void {
  const shown = startReplay(host, recording, { onBack: () => on('leaveReplay') })
  if (import.meta.env.DEV) Object.assign(window, { aftertouch: shown })
  return () => shown.stop()
}

/** How long FULL TIME stays on the pitch before the report. */
const FULL_TIME_PAUSE_MS = 2500

if (spritesPage) {
  void import('./sprites/sprite-page.ts').then((page) => page.mountSprites(host))
} else {
  if (screen === 'intro') stopWelcome = playWelcome()
  leave = mount(screen)
  addEventListener('hashchange', () => go(screenForHash(screen, location.hash)))
}

// In `pnpm dev`, moving to or from the sprite sheet starts the page afresh.
if (import.meta.env.DEV) {
  addEventListener('hashchange', () => {
    if (location.hash.startsWith('#/sprites') !== spritesPage) location.reload()
  })
}
