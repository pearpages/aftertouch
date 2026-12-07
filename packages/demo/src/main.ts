import { startMatch } from '@aftertouch/client'
import { validateSheet } from '@aftertouch/contract'
import { reportView } from './report-view.ts'
import { sampleSheet } from './sample-sheets.ts'

const host = document.querySelector<HTMLElement>('.demo')
if (host === null) throw new Error('demo: index.html has no .demo element')

/** The scenario routes (#84) live under `#/scenarios`, in `pnpm dev` only. */
const onScenarios = () => location.hash.startsWith('#/scenarios')

if (import.meta.env.DEV && onScenarios()) {
  // Loaded on demand, so `pnpm build` drops the scenarios and their runner altogether.
  void import('./scenarios/scenario-page.ts').then((page) => page.mountScenarios(host))
} else {
  playMatch(host)
}

// In `pnpm dev`, moving between the match and the scenarios starts the page afresh.
if (import.meta.env.DEV) {
  const started = onScenarios()
  window.addEventListener('hashchange', () => {
    if (onScenarios() !== started) location.reload()
  })
}

function playMatch(host: HTMLElement): void {
  const result = validateSheet(sampleSheet)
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
