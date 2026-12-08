import { startMatch } from '@aftertouch/client'
import { validateSheet } from '@aftertouch/contract'
import { reportView } from './report-view.ts'
import { sampleSheet } from './sample-sheets.ts'

const host = document.querySelector<HTMLElement>('.demo')
if (host === null) throw new Error('demo: index.html has no .demo element')

/**
 * The dev-only pages, in `pnpm dev` only: the scenario routes (#84) under `#/scenarios`, and
 * the sprite sheet (#95) at `#/sprites`. Anything else is the match.
 */
const devPage = (): 'scenarios' | 'sprites' | null =>
  location.hash.startsWith('#/scenarios')
    ? 'scenarios'
    : location.hash.startsWith('#/sprites')
      ? 'sprites'
      : null

const page = import.meta.env.DEV ? devPage() : null
// Loaded on demand, so `pnpm build` drops the dev pages and what they use altogether.
if (page === 'scenarios') {
  void import('./scenarios/scenario-page.ts').then((page) => page.mountScenarios(host))
} else if (page === 'sprites') {
  void import('./sprites/sprite-page.ts').then((page) => page.mountSprites(host))
} else {
  playMatch(host)
}

// In `pnpm dev`, moving between the match and a dev page starts the page afresh.
if (import.meta.env.DEV) {
  window.addEventListener('hashchange', () => {
    if (devPage() !== page) location.reload()
  })
}

function playMatch(host: HTMLElement): void {
  // A fresh seed for every friendly, so the toss, and everything else left to chance, differs
  // each time. Futbol Manager sends its own.
  const seed = crypto.getRandomValues(new Uint32Array(1))[0]!
  const result = validateSheet({ ...sampleSheet, seed })
  if (!result.ok) {
    const report = document.createElement('pre')
    report.className = 'demo__errors'
    report.textContent = result.errors.map((e) => `${e.path}: ${e.message}`).join('\n')
    host.append(report)
    return
  }
  const sheet = result.value
  const match = startMatch(host, sheet, {
    onFullTime: (report) => host.append(reportView(report, sheet)),
  })
  // In `pnpm dev` only: the running match, to inspect from the browser console.
  if (import.meta.env.DEV) Object.assign(window, { aftertouch: match })
}
