import { defineConfig } from 'vitest/config'

/**
 * One command runs every package. Each project is named, so `pnpm test -- --run` shows which
 * package a failure came from, and that each one ran.
 */
export default defineConfig({
  test: {
    passWithNoTests: true,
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
