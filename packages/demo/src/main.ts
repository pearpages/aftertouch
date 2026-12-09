import { startMatch } from '@aftertouch/client'
import { validateSheet } from '@aftertouch/contract'
import { reportView } from './report-view.ts'
import { sampleSheet } from './sample-sheets.ts'
import {
  firstScreen,
  isTrainingHash,
  nextScreen,
  screenForHash,
  type FlowEvent,
  type Screen,
} from './screens/flow.ts'
import { mountMenu } from './screens/menu-view.ts'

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

function go(next: Screen): void {
  if (next === screen) return
  leave()
  host!.replaceChildren()
  screen = next
  leave = mount(next)
}

const on = (event: FlowEvent) => go(nextScreen(screen, event))

function mount(s: Screen): () => void {
  switch (s) {
    case 'intro':
      // The intro comes with #128; until then it hands straight over to the menu.
      queueMicrotask(() => on('introDone'))
      return () => {}
    case 'menu':
      return mountMenu(host!, on)
    case 'match':
      return playMatch(host!)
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

function playMatch(host: HTMLElement): () => void {
  // A fresh seed for every friendly, so the toss, and everything else left to chance, differs
  // each time. Futbol Manager sends its own.
  const seed = crypto.getRandomValues(new Uint32Array(1))[0]!
  const result = validateSheet({ ...sampleSheet, seed })
  if (!result.ok) {
    const report = document.createElement('pre')
    report.className = 'demo__errors'
    report.textContent = result.errors.map((e) => `${e.path}: ${e.message}`).join('\n')
    host.append(report)
    return () => {}
  }
  const sheet = result.value
  const match = startMatch(host, sheet, {
    onFullTime: (report) => {
      const card = reportView(report, sheet, () => on('backToMenu'))
      host.append(card)
      card.querySelector('button')?.focus()
    },
    onQuit: () => on('quit'),
  })
  // In `pnpm dev` only: the running match, to inspect from the browser console.
  if (import.meta.env.DEV) Object.assign(window, { aftertouch: match })
  return match.stop
}

if (spritesPage) {
  void import('./sprites/sprite-page.ts').then((page) => page.mountSprites(host))
} else {
  leave = mount(screen)
  addEventListener('hashchange', () => go(screenForHash(screen, location.hash)))
}

// In `pnpm dev`, moving to or from the sprite sheet starts the page afresh.
if (import.meta.env.DEV) {
  addEventListener('hashchange', () => {
    if (location.hash.startsWith('#/sprites') !== spritesPage) location.reload()
  })
}
