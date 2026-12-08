# 0020. Force on the steal and the tackle

- **Date:** 2026-12-08
- **Status:** Accepted

## Context

Without the ball, D steals from a carrier the player is locked on and F tackles. Both fired
the moment the key went down, at one strength. The user wanted the player to choose how hard
to go in, with a risk to match: a gentle steal rarely wins the ball, a hard tackle often fouls
and can be a red card.

The alternatives were:

- **Keep one strength.** Simple, but there is nothing to choose.
- **Separate buttons for each strength.** Instant, but it takes keys the two-hand layout does
  not have.
- **Hold to charge, let go to act** (chosen). The user chose it. It is the gesture shooting and
  passing already use, with the same kind of bar.

## Decision

- **The commands carry a force.** `steal` and `tackle` have a `power`, 0–1, like `kick` and
  `pass`. The engine sorts it into three bands: soft below 0.4, firm to 0.8, full above.
- **The bands scale what the attributes give** (`docs/attribute-mapping.md`):
  - a steal's chance is 0.4, 0.7 or 1 times what it was; at full force it may foul, 5% of
    the time;
  - a tackle reaches 0.8, 1 or 1.25 times as far, and its clean chance moves by +0.1, 0 or
    −0.25;
  - a soft tackle is always standing, a full one always a slide;
  - a full-force foul is booked as reckless, two new foul kinds with heavier cards: yellow 40%
    and red 10%, or 50% and 25% from behind.
- **The keys.** Without the ball, F and D charge a bar while held, full in 0.5 s, coloured by
  band, and act when let go.
- **The AI** steals at full force and tackles firm, for both sides (P3).

## Consequences

+ Winning the ball back is a choice: the safe steal, the effective soft tackle, or the risky
  hard one.
+ The same gesture and bar as shooting and passing.
− A tackle now starts when F is let go, not when it goes down: a quick tap is still almost
  instant, and soft.
− The steal can now be a foul, though only at full force.
