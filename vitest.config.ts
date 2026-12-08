import { defineConfig } from 'vitest/config'

/**
 * One command runs every package. Each project is named, so `pnpm test -- --run` shows which
 * package a failure came from, and that each one ran.
 *
 * `pnpm coverage` runs them again, measured (ADR-0022). Each floor sits just under what the
 * package had when it was set, so coverage can only go up. The demo has none: it is browser
 * glue, checked by its build. The coverage run leaves out `engine-heap.test.ts`, as the
 * coverage counters allocate and would break its garbage budget (P11).
 */
export default defineConfig({
  test: {
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**'],
      reporter: ['text-summary'],
      thresholds: {
        'packages/engine/src/**': { statements: 97, branches: 95, functions: 97, lines: 97 },
        'packages/contract/src/**': { statements: 90, branches: 85, functions: 95, lines: 90 },
        'packages/client/src/**': { statements: 55, branches: 55, functions: 60, lines: 55 },
      },
    },
    projects: [
      { test: { name: 'contract', root: 'packages/contract', environment: 'node' } },
      { test: { name: 'engine', root: 'packages/engine', environment: 'node' } },
      { test: { name: 'client', root: 'packages/client', environment: 'node' } },
      { test: { name: 'demo', root: 'packages/demo', environment: 'node' } },
      // Not a package: asserts the repo's own setup (tests/workspace.test.ts).
      { test: { name: 'workspace', root: 'tests', environment: 'node' } },
    ],
  },
})
