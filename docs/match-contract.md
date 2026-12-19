# Match contract

**Version:** 3. Version 3 added the `4-2-3-1` formation; version 2 added the kit's optional
`stripes`. Version 1 and 2 sheets are still accepted; the report is always version 3.

The contract between Futbol Manager and Aftertouch: the **match sheet** the manager sends, and
the **match report** it gets back. Change it here first, then in code, and bump the version
([P5](../principles.md)). Why it exists: [ADR-0004](adr/0004-manager-integration-contract.md).
The types are `MatchSheet` and `MatchReport` in the `@aftertouch/contract` package.

## Match sheet (manager → Aftertouch)

| Field | Type | Rule |
|---|---|---|
| version | `1 \| 2 \| 3` | Must be a version this Aftertouch supports; otherwise only that error is reported |
| seed | number | An unsigned 32-bit integer; seeds the engine's PRNG |
| halfLengthMinutes | `2 \| 3 \| 4` | Real minutes per half; 3 is the manager's default |
| needsWinner | boolean | When true, a draw goes straight to a penalty shoot-out |
| humanSide | `'home' \| 'away' \| 'none'` | `none` is a simulated match |
| home, away | team | The two team ids differ |

A **team**:

| Field | Type | Rule |
|---|---|---|
| id, name | string | Not empty |
| kit | `{ shirt, shorts, stripes? }` | Each a colour as `#rrggbb`. `stripes`, version 2 only, paints vertical stripes of that colour on the shirt; left out, the shirt is plain |
| formation | `'4-4-2' \| '4-3-3' \| '5-3-2' \| '3-5-2' \| '4-5-1' \| '5-4-1' \| '3-4-3' \| '4-2-4' \| '4-2-3-1'` | The manager's eight, same names, and `4-2-3-1`, version 3 only: its five MF play as 2 holding and 3 further up ([ADR-0029](adr/0029-4-2-3-1-on-key-5.md)) |
| tactic | number | The manager's slider, an integer 0–100 (0 low block, 50 balanced, 100 all-out attack) |
| starters | player list | Exactly 11, in the positions the formation implies: one GK and its DF, MF and FW banks |
| bench | player list | 0 to 12 |

A **player**:

| Field | Type | Rule |
|---|---|---|
| id | string | Not empty; unique across the whole match, since the report keys minutes played by it |
| name | string | Not empty |
| shirtNumber | number | An integer 1–99, unique within the team |
| position | `'GK' \| 'DF' \| 'MF' \| 'FW'` | |
| attributes | the eight of the manager's attribute model | pace, finishing, passing, dribbling, tackling, heading, keeping, stamina: each an integer 1–99 |

`validateSheet(input)` checks all of this. It never throws: it returns the typed sheet, or
every problem at once, each with its path (`home.starters[3].attributes.pace`) and what to do.

## Match report (Aftertouch → manager)

| Field | Type | Meaning |
|---|---|---|
| version | `3` | The contract version, whatever the sheet's |
| score | `{ home, away }` | Goals for each side |
| shootout | `{ home, away } \| null` | The shoot-out score when a match that needed a winner was drawn |
| events | event list | In the order they happened (below) |
| minutesPlayed | `Record<playerId, number>` | Match minutes each player was on; players who never came on are absent |
| stats | `{ home, away }` | Per side: shots, shotsOnTarget, possession (percent, the two add to 100), corners, fouls |
| simulated | boolean | True when the match was simulated rather than played |

Every event has `at: { minute, stoppage }` (45+2 is `{ minute: 45, stoppage: 2 }`) and `side`,
the side it belongs to (for a goal, the scoring side, own goals included). By `type`:

| type | Fields |
|---|---|
| goal | scorer, assist (or null), ownGoal, penalty |
| yellowCard | player |
| redCard | player, secondYellow |
| injury | player |
| substitution | off, on |
| tacticChange | formation, tactic |

The report is built by the engine and not validated.

## Open

- Whether the manager passes fatigue or form in once its M6 lands; that would be version 4.
- Kit clashes are not checked; the engine will pick an alternative kit when it draws them.
