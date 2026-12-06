import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const manifest = (pkg: string): { dependencies?: Record<string, string> } =>
  JSON.parse(readFileSync(new URL(`../packages/${pkg}/package.json`, import.meta.url), 'utf8'))

describe('the workspace', () => {
  // security.md: the engine and contract have no runtime dependencies.
  it('gives contract no runtime dependency at all', () => {
    expect(Object.keys(manifest('contract').dependencies ?? {})).toEqual([])
  })

  it('lets engine depend on contract and nothing else', () => {
    expect(Object.keys(manifest('engine').dependencies ?? {})).toEqual(['@aftertouch/contract'])
  })
})
