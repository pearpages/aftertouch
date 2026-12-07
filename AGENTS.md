# Aftertouch

An original, 90s-style top-down football action game for the browser (close control,
aftertouch), in TypeScript on Canvas 2D with a deterministic engine. It runs as a standalone
demo and is embedded by Futbol Manager, which sends a match sheet and gets a match report.

## Project documents — read before working

| File | Holds |
|---|---|
| [principles.md](principles.md) | The rules every change must follow |
| [architecture.md](architecture.md) | How the project is built: modules, data flow, build, deploy |
| [decisions.md](decisions.md) | Index of ADRs in `docs/adr/`: why each choice was made |
| [Issues](https://github.com/pearpages/aftertouch/issues) | Open work, also on the [Backlog](https://github.com/users/pearpages/projects/3) board. Closed issues and git are the record of what was done |
| [security.md](security.md) | Threat surface, secrets, dependency policy, how to report a vulnerability |
| [LICENSE](LICENSE) | Proprietary, all rights reserved; source visible |
| [docs/match-contract.md](docs/match-contract.md) | The match sheet and match report shared with Futbol Manager |
| [docs/attribute-mapping.md](docs/attribute-mapping.md) | How attributes drive physics and AI |
| [docs/style-guide.md](docs/style-guide.md) | How code is written |

[README.md](README.md) is for users.

Knowledge standard: craft v4 (`/craft:scaffold check` upgrades it)

## Working rules

1. **Read `principles.md` before changing code or docs.** If a change would break a
   principle, stop and ask; don't work around it.
2. **Work is tracked in GitHub Issues**, not in a file. New work → `gh issue create` with
   `type:*`, `priority:*` and `area:*` labels. Finished work → close the issue from the commit
   or PR (`Fixes #N`).
3. **A structural or behavioural change updates `architecture.md` in the same commit**, and
   the README too when users can see it.
4. **A choice between real alternatives** (API shape, dependency, convention, process) gets
   a new ADR in `docs/adr/` plus a line in `decisions.md`. Propose it to the user before
   marking it Accepted. Never edit an accepted ADR; supersede it with a new one.
5. **Anything touching auth, secrets, input handling or dependencies is checked against
   `security.md`**, and updates it when the surface changes.
6. **At the end of a session, outcomes go to those files and the issues, not here.** This file keeps only
   how to work and pointers — never a session log.
7. Confirm before anything outward-facing: pushes, releases, publishing, deploys.
8. **A contract change edits `docs/match-contract.md` first** and bumps its version (P5).

## Development commands

Setup once: `mise trust && mise install && pnpm install`.

- `pnpm dev`: the demo on a local dev server
- `pnpm test -- --run`: every package's tests, once (never plain `pnpm test`: watch mode)
- `pnpm lint`, `pnpm typecheck`, `pnpm format:check`
- `pnpm build`: the demo into `packages/demo/dist`

## Pitfalls that have bitten before

None yet.
