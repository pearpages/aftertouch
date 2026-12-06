# Match contract

**Version:** 0 (draft: fields agreed, exact types not fixed yet).

The contract between Futbol Manager and Aftertouch: the **match sheet** the manager sends, and
the **match report** it gets back. Change it here first, then in code, and bump the version
([P5](../principles.md)). Why it exists: [ADR-0004](adr/0004-manager-integration-contract.md).

## Match sheet (manager → Aftertouch)

| Field | Meaning |
|---|---|
| version | The contract version this sheet follows |
| seed | Seeds the engine's PRNG; same sheet + seed + inputs = same match |
| halfLength | 2, 3 or 4 real minutes per half (default 3) |
| needsWinner | When true, a draw goes straight to penalties |
| home, away | One team each (below) |
| humanSide | Which side the human controls (home, away, or none for a simulated match) |

A **team**: id, name, kit colours, formation, tactic slider (0–100), the starting eleven with
their slots, and the bench. A **player**: id, name, shirt number, position (GK, DF, MF, FW) and
the eight attributes from the manager's attribute model: pace, finishing, passing, dribbling,
tackling, heading, keeping, stamina, each 1–99.

## Match report (Aftertouch → manager)

| Field | Meaning |
|---|---|
| version | The contract version |
| score | Goals for each side, plus the penalty shoot-out when there was one |
| events | In order, each with its match minute (and stoppage minute): goal (scorer, assist, own goal, penalty), yellow card, red card, injury, substitution, tactic change |
| minutesPlayed | Per player, in match minutes |
| stats | Per side: shots, shots on target, possession, corners, fouls |
| simulated | True when the match was simulated rather than played |

## Open

- Exact TypeScript types and validation rules (follow-up issue).
- Whether the manager passes fatigue or form in once M6 lands there.
