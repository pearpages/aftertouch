# Attribute mapping

**Status:** draft. Which parameters each attribute drives is agreed; the curves are not.

How the eight attributes of Futbol Manager's attribute model become physics and AI in
Aftertouch. Attributes are used as given (1–99, a first-division squad sits at about 45–99),
with no rescaling. Curves are tuned so a 62 against a 93 is felt without deciding a match on
its own. A new use of an attribute is written here first ([P4](../principles.md)). Why:
[ADR-0005](adr/0005-attributes-and-tactics-drive-play.md).

| Attribute | Drives |
|---|---|
| pace | Acceleration from standing and top speed; stopping and turning are instant for everyone |
| dribbling | How far ahead of the carrier the ball stays, and how hard it is to steal |
| passing | Angle and power error on passes and crosses (the engine adds the noise) |
| finishing | Angle error and power on shots |
| tackling | Tackle reach and success, and a lower foul risk |
| heading | Reach and accuracy on aerial balls |
| keeping | Keeper reflexes, diving reach, and catching against parrying |
| stamina | How fast a player tires in the match; tiredness lowers pace and adds error. How long a sprint lasts |

The subs screen also shows all eight as given, 1–99, on a radar chart that compares two
players (#169). It reads them through the engine's `attributeProfile`, never the sheet's
`attributes` (P4); showing them changes nothing in play.

## Curves in use

Provisional and linear until #5 tunes them. `a` is the attribute, 1–99.

| Parameter | Curve | At 1 | At 62 | At 99 |
|---|---|---|---|---|
| Top speed (pace; 25% faster, #132) | 7.5 + 3.75 × (a − 1) / 98 m/s | 7.5 | 9.8 | 11.25 |
| Time to top speed from standing (pace; #132) | 1.6 − 0.64 × (a − 1) / 98 s | 1.6 | 1.2 | 0.96 |
| Dribble lead: how far ahead of a running carrier the ball stays (dribbling; 0.3 m standing) | 0.7 − 0.4 × (a − 1) / 98 m | 0.7 | 0.45 | 0.3 |
| Tackle reach: how far ahead a tackle gets the ball or the player (tackling) | 0.8 + 0.6 × (a − 1) / 98 m | 0.8 | 1.17 | 1.4 |
| Clean chance: when a tackle reaches both, the chance it takes the ball, not the player (tackling) | 0.5 + 0.4 × (a − 1) / 98 | 0.50 | 0.75 | 0.90 |
| Dive reach: how far from a keeper's body their hands reach the ball, diving or standing (keeping; twice life size, like the goal's width, #109) | 1.4 + 1.4 × (a − 1) / 98 m | 1.4 | 2.29 | 2.8 |
| Reaction: how long a keeper takes to dive at a shot coming at goal (keeping) | 0.35 − 0.25 × (a − 1) / 98 s | 0.35 | 0.19 | 0.10 |
| Catch chance: a shot in the hands is caught, not parried (keeping; less for a harder shot) | 0.2 + 0.5 × (a − 1) / 98 | 0.20 | 0.51 | 0.70 |
| Pass error: half the most a 55 m pass into space misses by (passing; a pass to a team-mate, or into space up to 32.5 m, is exact) | 4 − 3.5 × (a − 1) / 98 m | 4.0 | 1.82 | 0.5 |
| Steal skill: added to a steal's chance (tackling) | 0.3 × (a − 1) / 98 | 0 | 0.19 | 0.3 |
| Hold skill: taken off a steal's chance against this carrier (dribbling) | 0.3 × (a − 1) / 98 | 0 | 0.19 | 0.3 |
| Sprint: how long a full energy bar lasts sprinting (stamina; #132) | 2 + 2 × (a − 1) / 98 s | 2.0 | 3.2 | 4.0 |

The engine stores them per tick (÷ 60), so a player with pace 99 gains about 0.195 m/s each tick.

Players are not cars (#67): letting go of the direction stops them dead, and a new direction
is taken at once at the speed they had. Only getting up to speed takes time, by pace.

The carrier keeps the ball at their feet (#68, [ADR-0016](adr/0016-close-control.md)): it never
gets left behind on a turn or a stop, but a poor dribbler runs with it further ahead, where a
rival who gets nearer to it takes it. A kick's power and height come
from the kick command (how long fire was held), not from attributes; the finishing error comes
with #5.

A pass (#69) goes to the nearest team-mate within 22.5° of where the passer faces (#105), or
within 45°, or within 90°, level beside them; never behind. With nobody in front or level, it
goes 10 m into space the way they face, like a short pass into space. To a team-mate, it has just the pace to get there: along the ground up to
25 m, lofted further. It is exact (#100): it arrives at their feet, whatever the passer's
`passing`, and takes no aftertouch, so a direction still held does not bend it away.

A pass held past power 0.5, half the pass bar (D held about 0.4 s, as the bar fills in
0.8 s, #100), goes into space instead (#70): the way the passer faces, through a spot 10 m
away at 0.5 rising to 55 m at full power. Up to 32.5 m (power 0.75) it is exact; beyond, the further, the less precise (#100): it aims at a
spot up to `pass error × 2 × (d − 32.5) / 22.5` from there, `d` being the spot's distance in
metres, in any direction, rolled on the match's seeded PRNG. So at 43.75 m it misses by up to
the pass error, and at 55 m by up to twice it.

A tackle that reaches the ball but not the player is clean, and one that reaches the player but
not the ball is a foul, whatever the attribute; tackling makes the reach longer, and when the
tackle reaches both, it decides the odds (rolled on the match's seeded PRNG).

A steal and a tackle each come with a force, 0–1: how long the key was held, the bar full in
0.5 s ([ADR-0020](adr/0020-force-on-steal-and-tackle.md)). It falls in one of three bands, soft
below 0.4, full from 0.8, firm between, and the band scales what the attributes give:

| Force | Steal chance | Steal foul | Tackle reach | Clean chance | Tackle | Card odds on a foul |
|---|---|---|---|---|---|---|
| Soft | × 0.4 | never | × 0.8 | + 0.1 | always standing | standing |
| Firm | × 0.7 | never | × 1 | as is | a slide if running | standing or slide |
| Full | × 1 | top 5% of the roll | × 1.25 | − 0.25 | always a slide | reckless: yellow 40%, red 10%; from behind 50%, 25% |

The clean chance stays within 0–1. A steal rolls once: under its chance it takes the ball; at
full force, a roll in the top 5% fouls the carrier, booked as a standing foul. The AI steals at
full force and tackles firm, on both sides alike (P3).

A defender locked on the carrier (#57) may try to steal the ball: the chance is 0.5 plus the
stealer's steal skill minus the carrier's hold skill, 0.2 to 0.8, times the force's share,
rolled on the seeded PRNG. A failed one waits 0.5 s before the next. A tackle needs no lock,
only an opponent within 4 m.

A sprint (#56) runs 50% over top speed (#132; up to about 16.9 m/s, under the softest pass's
18 m/s, so nobody outruns a pass) while the player has energy, a bar from 0 to 1 that
stamina makes last longer. It refills in 4 s running or walking, 2 s standing, whatever the
attribute; once empty, a sprint starts again only from a fifth of the bar. Tiring over the
match is #20.

At a penalty the keeper guesses a side as the kick is taken (#17) and dives that way.

In open play (#45) a keeper reads a shot coming at the goal they defend and, after their
reaction time, dives toward where it will cross the line, the same way as at a penalty. The
dive is always the AI's, on the human's side too. A ball in their own box that comes within
their dive reach, diving or standing, and below 3 m, is in their hands: one slower than 22.5 m/s
that is not met with a dive is always caught; otherwise it is caught on a roll of the catch
chance, scaled down as the shot gets harder, to half at 45 m/s; otherwise it is parried out
to the side, at half its pace. A caught ball stays in the keeper's hands: no rival can take it
until they kick or pass it.

## Tactic

- **Formation:** each player's base position, which shifts with the ball. Defenders, then
  midfielders, then forwards line up in banks at 66%, 38% and 15% of their half from halfway,
  spread evenly across 56 m. A 4-2-3-1 plays its midfield as two lines: 2 holding at 50% and
  3 further up at 27%, the first two midfielders of the sheet holding
  ([ADR-0029](adr/0029-4-2-3-1-on-key-5.md)).
- **Slider (0–100):** a split between attack and defence, as in the manager. With
  `t = (slider − 50) / 50`, from −1 to +1 ([ADR-0021](adr/0021-tactics-change-in-play.md)):

| What | Formula | 0 | 50 | 100 |
|---|---|---|---|---|
| The block's line, up the pitch from where the ball carries it | 12 × t m | −12 m | 0 | +12 m |
| How far the block steps up when its side has the ball | 8 + 4 × t m | 4 m | 8 m | 12 m |
| The block's width | × (1 + 0.15 × t) below 50, else × 1 | × 0.85 | × 1 | × 1 |
| Who presses a rival carrier | 1; 2 from 70; 3 from 90 | 1 | 1 | 3 |
| Where the second and third press | the rivals' half below 80, anywhere from 80 | | | anywhere |
| How near our goal line a rival carrier must be before anyone presses | 25 + 25 × slider / 45 m below 50, else anywhere | 25 m | anywhere | anywhere |

  A loose ball is always chased. On the human's side, the human does the pressing: the AI
  presses only for the side it plays. The AI does not pass in open play yet, so the slider
  sets no directness until it does.

- **A change during the match** (a `tactic` command) re-forms the team: the outfield players,
  ordered defenders first, then the deepest, then the most central, fill the new formation's
  lines from the back in that order, so a 4-2-3-1's deepest midfielders hold. Within a line
  they take its places from one touchline to the other as they stand, so nobody crosses the
  pitch. The new places keep the team's depth: as far up or
  back from the formation's own as the old ones were (none in a match; a drill's layout
  sets one). A player keeps their attributes in a new position.

## Open

- The curve for each attribute, and the harness bands that check it against the manager's
  model (follow-up issue).
