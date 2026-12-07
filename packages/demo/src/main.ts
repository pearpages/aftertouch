import { startMatch } from '@aftertouch/client'
import { validateSheet } from '@aftertouch/contract'
import { sampleSheet } from './sample-sheets.ts'

const host = document.querySelector<HTMLElement>('.demo')
if (host === null) throw new Error('demo: index.html has no .demo element')

const result = validateSheet(sampleSheet)
if (result.ok) {
  startMatch(host, result.value)
} else {
  const report = document.createElement('pre')
  report.className = 'demo__errors'
  report.textContent = result.errors.map((e) => `${e.path}: ${e.message}`).join('\n')
  host.append(report)
}
