# 0016. Close control: the ball stays at the carrier's feet

- **Date:** 2026-12-07
- **Status:** Accepted
- **Supersedes:** the loose ball of [ADR-0002](0002-original-game-genre-mechanics.md)

## Context

ADR-0002 took the genre's loose ball: each touch pushed the ball ahead the way the player
faced, and the player had to run onto it again. Play-testing (#68) found it ridiculous for
professionals. A turn or a stop left the ball behind, and the player chased their own touch.
The other mechanics of the genre (aftertouch, the scrolling top-down pitch, fast play, long
balls) are what make the game, and they stay.

The alternatives were:

- **Keep the loose ball** and only shorten the push. It still leaves the ball behind on a turn.
- **Glue the ball fully** to the feet, so that only a steal or a tackle can take it. That is
  safest for the carrier, but the ball would no longer be a physical object a rival can reach.
- **Close control** (chosen).

## Decision

The carrier keeps the ball at their feet.

- **Who carries it.** The player who last touched it, while it is low and within kicking reach (1 m).
- **Where it goes.** Each tick it moves toward a spot just ahead of them: 0.3 m standing, and
  0.3–0.7 m running, closer with better `dribbling`. It catches up within a few ticks, so a turn
  or a stop never leaves it behind.
- **How it is lost.**
  - A kick, a pass, a steal or a tackle.
  - A rival who gets within 0.7 m of the ball, nearer than the carrier, takes it.
- **A ball arriving.** A pass or a rebound coming within reach is controlled at once. A ball
  faster than 20 m/s (a shot) bounces off the player instead.

## Consequences

+ Dribbling feels like football: turns and stops keep the ball. `dribbling` sets how tight
  the ball is and how hard it is to steal.
+ The ball is still physical: a rival can reach it, and a shot can be blocked.
− Taking the ball off a carrier relies more on steals and tackles. The AI and the tuning (#5)
  have to account for it.
− The genre's "chase your own touch" is gone. Aftertouch is what still sets the game apart.
