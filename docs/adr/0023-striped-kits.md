# 0023. Striped kits: an optional stripe colour in contract version 2

- **Date:** 2026-12-08
- **Status:** Accepted

## Context

A kit was two flat colours, shirt and shorts. Many clubs, and the demo's Barcelona, wear
vertical stripes, which two flat colours cannot show. The kit is part of the match sheet, so
any new field is a contract change (P5) that Futbol Manager must follow.

The alternatives were:

- **A pattern field with its colours**, e.g. `pattern: { kind: 'stripes' | 'hoops' | …, colour }`.
  Ready for hoops and halves, but those are not asked for, and the manager would have to
  model a pattern type now.
- **An optional `stripes` colour** (chosen). One field; left out, the shirt is plain, so a
  version 1 sheet is a valid version 2 sheet. Hoops or halves, if they come, get their own
  field in a later version.
- **Stripes drawn by the client from the team id.** No contract change, but the manager
  would lose control of its own kits (P3's spirit: the manager decides the teams).

## Decision

- `kit.stripes?: '#rrggbb'`, in contract version 2. The engine accepts versions 1 and 2;
  stripes on a version 1 sheet are refused.
- The sprites letter the shirt's stripe columns apart (V, W, R): two pixels on, two off,
  so the colours do not blur at the game's scale. Socks stay plain. A plain kit colours the
  stripe letters as the shirt, so every sprite is drawn the same way.
- Keeper kits keep apart from the stripe colour as well as the shirt; the shirt number
  stands out on both colours.

## Consequences

- (+) Futbol Manager can send striped kits with one optional field, and older sheets still play.
- (+) No second set of sprites: one atlas per palette, as before.
- (−) Lying sprites (slides, dives, players down) keep a plain shirt: their shirt and socks
  share rows, and striping them would stripe the socks.
- (−) Other patterns need another contract version.
