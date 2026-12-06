# 0011. The engine may use every exact Math helper; the lint bans the inexact ones

- **Date:** 2026-12-06
- **Status:** Accepted

## Context

ADR-0007 allows `+ − × ÷`, `Math.sqrt`, `abs`, `min`, `max`, `floor`, `round` and `sign` in
the engine. The first engine code also needed `Math.imul` (the PRNG and the state hash), which
is exactly specified like the others but not on that list. Writing the lint rule (#2) means
choosing between an allowlist (ADR-0007's list, so `imul` is banned until it is added) and a
denylist of the functions whose results may differ between JavaScript engines.

## Decision

The rule is a denylist: `Math.random` and every inexact function (`sin`, `cos`, `tan`, their
inverses and hyperbolics, `atan2`, `exp`, `expm1`, `log`, `log1p`, `log2`, `log10`, `pow`,
`cbrt`, `hypot`) are banned in the engine. Every exactly specified helper is allowed, adding
`imul`, `ceil`, `trunc`, `fround` and `clz32` to ADR-0007's list. ADR-0007 stands otherwise.

## Consequences

+ The PRNG and the hash use `Math.imul`, the clear and fast way to multiply 32-bit integers.
+ A new exact helper needs no decision; a new inexact one is caught.
− A future inexact function added to `Math` is allowed until the list learns it.
