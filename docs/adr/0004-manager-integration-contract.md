# 0004. Own repo; Futbol Manager embeds a package through a versioned match sheet and report

- **Date:** 2026-12-06
- **Status:** Accepted

## Context

Futbol Manager resolves matches statistically. Aftertouch should let the player play their
club's match, with the eleven, tactic and attributes the manager chose, and give the result
back. Three ways were weighed: a package in this repo that the manager imports; separate sites
talking through a URL or `postMessage`; a new package inside the manager's monorepo.

## Decision

- Aftertouch lives in its own repo and publishes a package: the contract, the pure engine and
  a mountable player. Futbol Manager imports it.
- The manager sends a **match sheet** and receives a **match report**, both versioned, both
  specified in `docs/match-contract.md`.
- The human plays only their own club's match, against the AI. Every other fixture stays on
  the manager's Poisson resolver. The player can choose to simulate their match instead.
- The report is complete from the first version (events with match minute, minutes played,
  basic stats), even where the manager reads only the score today.

## Consequences

+ Both games stay deployable on their own; the demo works without the manager.
+ One typed contract; no message passing or serialisation across windows.
− A contract change means a release here and an upgrade there.
