# 0028. Match sound from the event log and the state, synthesised in the client

- **Date:** 2026-12-18
- **Status:** Accepted

## Context

A match had no sound ([#27](https://github.com/pearpages/aftertouch/issues/27)). The game is
original (P1, [ADR-0002](0002-original-game-genre-mechanics.md)), so no recording from another
game; the engine is pure and deterministic (P2) and allocates almost nothing per tick (P11).
The event log holds the referee's moments and the crowd's (goals, shots, fouls, cards, the
breaks) but not the ball's touches, which are most of what a match sounds like. The choices
were:

- **Where the touches come from.** Add touch events to the engine's log, or infer them in the
  client from the ball's state each tick.
- **What the sound is made of.** Recorded samples made for the project, or sound synthesised in
  the browser.
- **Who keeps the volume.** The host (the demo, Futbol Manager), or the client itself.

## Decision

- **Touches are inferred in the client**, from the ball's state after each tick: a kick when it
  becomes untouchable, a trap when its last touch changes, a bounce, the woodwork or the net
  from a sharp untouched jolt; and from the players': a tackle when one begins, a missed steal
  when its cooldown starts. The engine, its log and its hash are untouched.
- **A sound director** in the client hears every tick (the new events and the ball) and decides
  the cues; an `AudioOut` port plays them. Each cue has a minimum gap, so a burst of steps never
  stutters.
- **Everything is synthesised with Web Audio**, retro: square and triangle waves and coarse
  noise. No sample files.
- **The crowd is neutral** for now: both goals excite it alike, since matches are on neutral
  ground. Training has no crowd.
- **The client keeps the volume and mute** in local storage, one key, so they carry across
  matches in the demo and in Futbol Manager alike; `startMatch` takes `sound: false` for a host
  that wants it silent.

## Consequences

+ The engine stays pure and as small per tick as before; replays and hashes are unchanged.
+ No audio files to make, ship or license; the sound is ours by construction.
+ The director is plain logic over a port, tested with a recorder and a whole simulated match.
− Inferred touches can misread a rare case (a deflection off a player counts as a kick).
− A synthesised crowd is less real than a recording; that suits the retro look.
− A crowd that favours the home side needs the match sheet to say where the match is played:
  a contract change, left for later.
