# Aftertouch

[![Play the demo](https://img.shields.io/badge/play-aftertouch.pearpages.com-2e7d32)](https://aftertouch.pearpages.com)
[![CI](https://github.com/pearpages/aftertouch/actions/workflows/ci.yml/badge.svg)](https://github.com/pearpages/aftertouch/actions/workflows/ci.yml)
[![License: proprietary](https://img.shields.io/badge/license-proprietary-lightgrey)](LICENSE)

[![Aftertouch: the title over a floodlit stadium at night](packages/demo/public/og.png)](https://aftertouch.pearpages.com)

A fast, top-down football action game for the browser, in the spirit of the early-90s
Amiga and PC football games: the ball runs loose off your feet, and you bend it after the
kick.

It is built to be the match engine for [Futbol Manager](https://futbol.pearpages.com) (the
integration is to come): the manager hands Aftertouch a match sheet (its eleven, its tactic and
every player's attributes), you play the match, and the result goes back to the manager as a
full match report. A match is two
halves of 2, 3 or 4 minutes (3 + 3 by default), plus stoppage time. A coin toss before
kickoff decides which way each team plays first.

Aftertouch is an original game. Its name, art and sound are its own; only the genre's mechanics
are borrowed.

**Play it at <https://aftertouch.pearpages.com>**, with the keyboard on a desktop: I J K L
run, F shoots, D passes, W sprints, Space pauses.

**Status:** playable. A whole friendly plays end to end against the computer, with Training
drills, replays and substitutions; the Futbol Manager integration, gamepad and touch controls
are still to come. Open work is in [GitHub Issues](https://github.com/pearpages/aftertouch/issues).

## Install

Requires [mise](https://mise.jdx.dev), which pins Node and pnpm.

```sh
mise trust && mise install && pnpm install
```

## Usage

```sh
pnpm dev               # the demo: I J K L run, F shoot, D pass, W sprint, S switch, Space pause (B subs), Tab line-ups, 1–0 tactic, M sound
pnpm test -- --run     # every test, once
pnpm build             # the demo into packages/demo/dist
```

The demo opens with a short intro (any key, click or tap skips it), then a menu: PLAY
MATCH or TRAINING, with the arrows (or W and S) and Enter, the mouse or a tap.
A short welcome tune plays over them, once, from the first key or click (browsers hold sound
back until then), at the match's volume, and stops when a match or Training starts.

A match sounds like one: the referee's whistle at the kickoff, every foul and both breaks, the
ball at each kick, touch, bounce and off the woodwork, and a crowd that murmurs, rises as the
ball nears either goal, gasps at a chance and roars at a goal. Every sound is synthesised in the
browser, retro, with no recordings. Tackles sound too: a slide scrapes the grass, a standing
tackle or a steal jabs at the ball, a foul thuds before the whistle. Training sounds the same, to empty stands. M turns the
sound off and on, − and + set the volume (a meter shows it for a moment), and the game
remembers both for the next match.

Whoever has the ball is named bottom left, as on TV: their shirt number in the team's colour
and their name. The caption slides in when a new player takes the ball and fades soon after
they lose it.

Before kickoff both starting line-ups show: each team's name, kit and formation, its eleven
listed by line and standing on a little pitch, and its bench. Keys 1 to 0 pick your team's
tactic there, as in the match: the line-up changes to show who will play where, and the match
kicks off on it. Enter kicks off, Esc goes back to the menu. In the match, Tab shows the
line-ups as they stand, with the match standing still; Tab, Space or Esc plays on. Names are drawn without accents, as the game's font has none.

Space pauses the match and shows the score, the goals, the stats so far and the keys; Esc or Q
there quits to the menu (in play, the first press pauses). B there opens the substitutions:
pick who goes off with I J K L or the arrows and Enter (or the mouse), then who comes on,
comparing the two on a radar of their eight attributes; Esc goes back. Up to five subs a
match; they happen as soon as you resume. At full time the report follows the whistle: the score, the goals and
the stats; Enter goes back to the menu, and R watches the whole match again: Space stands it
still, Up and Down change the speed (up to four times), Left and Right jump from goal to goal,
and Esc goes back to the report. The replay shows the tick, handy for reporting a bug.

After every goal the match stands still for its replay: the last seconds before it play
again, sound and all, marked REPLAY. Space, Enter or Esc skips it.
In a match, keys 1 to 0 change your team's tactic, from all-out attack (1) to parking the bus
(0), and the screen names each one; the match starts on the manager's tactic. Key 5 plays a
4-2-3-1 built on possession, key 6 a balanced 4-4-2.

Watch Match, from the menu, plays the same friendly with the computer on both sides: you are
the coach on the bench, and keys 1 to 0 change your team's tactic while you watch.

Training mode, at `#/training`, lists drills: prepared situations to try over and over (a
short pass, keeping the ball against a two-player press, a throw-in to one of three
team-mates with a rival waiting to press, winning the ball back, the whole team's layout, switching with S and the tactics,
so far). Each opens at `#/training/<name>`: R plays it again, N and P go to the next and
previous, Esc back to the list and from there to the menu. In the tactics and team-layout drills, Shift with 1 to 0
changes the rival's tactic too, and both teams start on 6, the balanced 4-4-2. A run stops at a goal, a foul or the
ball going out, with no time limit and no clock; the strip above the pitch says how it ended.
In `pnpm dev` only, <http://localhost:5173/#/sprites> shows every player sprite, scaled up, in both sample kits: Barcelona's striped shirt and Madrid's white.

Play the demo at <https://aftertouch.pearpages.com>, with the keyboard on the desktop. Still to
come: gamepad, and a package that Futbol Manager embeds.

Playing now: run with I J K L (up, left, down, right) onto the ball to dribble it; it stays at your feet when you turn or stop. Hold F
and let go to shoot; the longer you
hold, the harder and higher. D passes to the nearest team-mate in the direction you face (failing that,
the nearest within 45° of it, then the nearest in front or level beside you, never behind you;
with nobody there, 10 m into space ahead), along the ground, or in the air when they are over 25 m away, always
to their feet. Hold D past half its bar (about 0.4 s) and the ball goes into
space the way you face instead: 10 m just past that, up to 55 m with the bar full (0.8 s). It
is exact up to 32.5 m; further, the longer, the less precise, and a better passer misses by
less. While
you hold F or D, a bar over your player's head fills with the power: orange for a shot, cyan
for a pass, with a white notch where the pass turns into one into space. The
team-mate who gets there first sets off after it, and you control them at once: let go of the
arrows and they run onto it, or steer them. Just after a shot or a pass into space (not a pass to a team-mate), hold a direction to bend the ball: sideways
curls it, back lifts it, forward keeps it low. You play against the computer. Your team-mates
keep the shape of the team around the ball, and when your side has it they step out of a marker's
way to give you a clear pass; the two nearest the ball move to stay 8–14 m from it with a clear
line, so after a pass you still have one back. When you pass, the team-mate it is for waits for it, and you
take over as the ball reaches them; defending, you control the player
nearest the rival with the ball, who has a red arrow over their head. S goes round the team-mates within 25 m of the ball, nearest first, and keeps the one you pick until someone else touches the ball; the one you leave stops and goes back to their place. It works attacking or defending
(never off the player with the ball). Right on the player
with the ball you lock on (a pulsing yellow ring round their feet) and follow them; D tries to steal it.
F tackles anyone within 4 m, no lock needed; with nobody near, F does nothing. Without the
ball, D and F fill a bar while held and act when let go: green is soft, amber firm, red full.
A harder steal wins the ball more often, and only a full one can foul. Whoever wins the ball
from a rival, with a steal, a tackle or just running into it off their feet, has half a
second's grace: nobody can steal it back or tackle them. A soft tackle stays on
its feet and is the cleanest; a firm one slides when running; a full one always slides,
reaches furthest, fouls most and can be a straight red. A steal or a standing tackle
stretches a leg at the rival, so you can see who tried it, and a fouled player falls the way
they were pushed and stays down until the free kick is set. A banner names who fouled, by
team and shirt number: "FOUL · MADRID 9", or the card or penalty it earned. A foul gives a free kick, or a
penalty in the box, and may earn a card: a full tackle from behind most of all, and a second
yellow sends the player off: they walk off the pitch with a red card over their head. A booked player keeps a small yellow card over their head to the
final whistle, so you can see who is one foul from a red. A team's red cards show beside its
name in the score bar, stacked when there is more than one; a new one flashes. Training's
Fouls drill `second-yellow` shows the whole send-off. The player you control has a
magenta arrow over their head. Kickoffs, penalties,
throw-ins, corners and goal kicks wait for you when they are yours: aim with I J K L and
kick with F; your kickoff starts facing the team-mate beside you. The goals are drawn to the
players' scale, twice as wide as real ones, and the keepers reach further to match. The pitch has its corner flags, corner arcs and penalty arcs. A referee in black follows the play, for the look only: they never decide anything, and no keeper wears black. Keepers dive at shots on
their own, and catch or parry them. When your keeper catches the ball, wins it or takes a
goal kick, they are yours: a caught ball is safe in their hands inside the box until you pass
or kick it (after 6 s they kick it long); run with them anywhere and pass or kick it out;
once the other side has the ball, the keeper goes back to guarding the goal. A match is two
halves of 3 minutes; the ends change at half-time, and the report shows at full time. Space
pauses and resumes. Players stop dead and turn at once when you let go or change direction. Hold W to sprint, 50% faster, while the energy bar over your player
lasts; it refills when you stop sprinting, faster standing still.

## Documentation

- [architecture.md](architecture.md): how the game is put together
- [docs/match-contract.md](docs/match-contract.md): the match sheet in, the match report out
- [docs/attribute-mapping.md](docs/attribute-mapping.md): how the manager's attributes become
  physics and AI
- [decisions.md](decisions.md): why things are the way they are
- [CHANGELOG.md](CHANGELOG.md): what changed in each version

Contributors and agents start at [AGENTS.md](AGENTS.md).

## Contributing

This is a personal project and it doesn't take contributions. To report a security problem,
see [security.md](security.md).

## License

Proprietary, all rights reserved. The source is published for viewing only. See
[LICENSE](LICENSE).
