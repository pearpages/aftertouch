import { defineConfig } from 'vitest/config'

/**
 * One command runs every package. Each project is named, so `pnpm test -- --run` shows which
 * package a failure came from, and that each one ran.
 *
 * `pnpm coverage` runs them again, measured (ADR-0022). Each floor sits just under what the
 * package had when it was set, so coverage can only go up. The demo's floor (#126) covers its
 * screens' logic; its browser glue (`main.ts`, `*-view.ts`, `*-page.ts`, the sample sheets) is
 * left out, checked by eye and by its build. The coverage run leaves out `engine-heap.test.ts`, as the
 * coverage counters allocate and would break its garbage budget (P11).
 */
export default defineConfig({
  test: {
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**'],
      exclude: [
        '**/*.test.ts',
        'packages/demo/src/main.ts',
        'packages/demo/src/**/*-view.ts',
        'packages/demo/src/**/*-page.ts',
        'packages/demo/src/sample-sheets.ts',
      ],
      reporter: ['text-summary'],
      thresholds: {
        'packages/engine/src/**': { statements: 97, branches: 95, functions: 97, lines: 97 },
        'packages/contract/src/**': { statements: 90, branches: 85, functions: 95, lines: 90 },
        'packages/client/src/**': { statements: 55, branches: 55, functions: 60, lines: 55 },
        'packages/demo/src/**': { statements: 95, branches: 90, functions: 90, lines: 95 },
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
