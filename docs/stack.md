# Stack

**The only place a version is decided.** `mise.toml` and the `package.json` files mirror it;
when they disagree, reconcile them, don't fork. Pins are exact, and a bump is a deliberate
commit. The versions match Futbol Manager's, so the two repos move together; its
docs/stack.md (in games/futbol-manager) explains each choice in more depth.

| Tool | Version | Why |
|---|---|---|
| Node | 24.16.0 | Active LTS; pinned in `mise.toml` |
| pnpm | 11.15.0 | Strict `node_modules`: a package cannot import what it hasn't declared (P7). Pinned in `mise.toml` and `packageManager` |
| TypeScript | 6.0.3 | Not 7: typescript-eslint's peers stop below 6.1, and typed linting matters more |
| Vite | 8.2.1 | Dev server and the demo's build |
| Vitest | 4.1.11, with @vitest/coverage-v8 4.1.11 | One root config with a named project per package; coverage floors per package (ADR-0022) |
| ESLint | 10.8.1, with @eslint/js 10.0.1 and typescript-eslint 8.67.0 | Lint, and later the boundary and determinism rules (#2) |
| Prettier | 3.9.6 | Formats code; Markdown is excluded |
| @types/node | 26.2.0 | Only for the repo-level config and tests; packages don't see it |

`contract` and `engine` take no runtime dependency at all (security.md); `tests/workspace.test.ts`
checks it.
