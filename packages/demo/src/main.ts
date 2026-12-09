import { startMatch } from '@aftertouch/client'
import { validateSheet } from '@aftertouch/contract'
import { reportView } from './report-view.ts'
import { sampleSheet } from './sample-sheets.ts'

const host = document.querySelector<HTMLElement>('.demo')
if (host === null) throw new Error('demo: index.html has no .demo element')

/**
 * The pages, read from the hash: Training mode (#124) under `#/training`; in `pnpm dev` only,
 * the sprite sheet (#95) at `#/sprites`. Anything else is the match.
 */
type Page = 'training' | 'sprites' | 'match'
const pageOf = (hash: string): Page =>
  hash.startsWith('#/training')
    ? 'training'
    : import.meta.env.DEV && hash.startsWith('#/sprites')
      ? 'sprites'
      : 'match'

const page = pageOf(location.hash)
// Loaded on demand: the match never loads the drills, and `pnpm build` drops the sprite page.
if (page === 'training') {
  void import('./training/training-page.ts').then((page) => page.mountTraining(host))
} else if (import.meta.env.DEV && page === 'sprites') {
  void import('./sprites/sprite-page.ts').then((page) => page.mountSprites(host))
} else {
  playMatch(host)
}

// Moving between the match and another page starts the page afresh.
window.addEventListener('hashchange', () => {
  if (pageOf(location.hash) !== page) location.reload()
})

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
