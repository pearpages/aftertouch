import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ENGINE = new URL('../packages/engine/src/', import.meta.url).pathname
const READER = 'model/attributes.ts'

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? sources(join(dir, e.name))
      : e.name.endsWith('.ts') && !e.name.endsWith('.test.ts')
        ? [join(dir, e.name)]
        : [],
  )

/** Files that touch raw attributes: the `Attributes` type or a `.attributes` field. */
export const attributeReaders = (files: readonly string[]): string[] =>
  files
    .filter((f) => /\bAttributes\b|\.attributes\b/.test(readFileSync(f, 'utf8')))
    .map((f) => relative(ENGINE, f))

describe('P4: raw attributes reach the engine only through model/attributes.ts', () => {
  it('finds no other engine file reading them', () => {
    // Lists the offending files by name.
    expect(attributeReaders(sources(ENGINE)).filter((f) => f !== READER)).toEqual([])
    expect(attributeReaders(sources(ENGINE))).toContain(READER)
  })
})
