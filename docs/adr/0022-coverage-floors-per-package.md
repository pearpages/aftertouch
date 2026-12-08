# 0022. Coverage floors per package

- **Date:** 2026-12-08
- **Status:** Accepted

## Context

CI (#7) runs lint, typecheck, format, build and tests, but nothing stopped coverage from
falling: a change could add untested code and still pass. Coverage on the day this was set,
measured with V8: engine 98.9% of statements, contract 92%, client 59%, demo 8%. The packages
differ on purpose: the engine is pure and tested module by module (P2), the client mixes
tested logic (input, loop) with Canvas drawing, and the demo is browser glue.

The alternatives were:

- **One global floor.** Simple, but the engine's near-full coverage would hide a fall in the
  client, and a floor fit for the client would mean nothing for the engine.
- **A high target everywhere (say 80%).** It would fail today on the client and the demo, and
  push tests written for the number rather than for behaviour.
- **A floor per package, just under today's numbers** (chosen). Coverage can only go up, and
  nothing fails on the day it lands.
- **Istanbul instead of V8.** Istanbul instruments the source; V8 reads the engine's own
  counters, needs no transform and matches Vitest's default.

## Decision

- `pnpm coverage` runs every test project with `@vitest/coverage-v8` (pinned with Vitest in
  docs/stack.md) over `packages/*/src`, and fails under a package's floor.
- **The floors** (statements, branches, functions, lines), in `vitest.config.ts`:

| Package | Floors |
|---|---|
| engine | 97, 95, 97, 97 |
| contract | 90, 85, 95, 90 |
| client | 55, 55, 60, 55 |
| demo | none: browser glue, checked by its build |

- The coverage run leaves out `tests/engine-heap.test.ts`: the coverage counters allocate and
  would break its garbage budget (P11). `pnpm test -- --run` still runs it.
- CI runs `pnpm coverage` after the tests. A floor is raised when coverage grows; lowering one
  needs a reason in the PR.

## Consequences

- (+) A change that leaves code untested fails in CI, per package.
- (+) The engine's near-full coverage is held where determinism matters most.
- (−) The tests run twice in CI, about three seconds more.
- (−) The floors are numbers, not proof of good tests; review still judges what is tested.
- (−) One more dev dependency to keep in step with Vitest.
