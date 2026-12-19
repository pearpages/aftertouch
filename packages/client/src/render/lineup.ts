import { type Kit, type MatchSheet, type PlayerSheet, type Side } from '@aftertouch/contract'
import { createMatch, formationLines, step, type MatchState } from '@aftertouch/engine'
import { TACTIC_KEYS, type TacticKey } from '../input/tactics.ts'

/** The longest name a line-up row holds, in characters of the font. */
export const LINEUP_NAME_CHARS = 13
/** The longest bench line, in characters of the font. */
export const BENCH_CHARS = 29
/** The bench lines each side has at most; players past them fold into a count. */
export const BENCH_LINES = 3

/**
 * How far from its own goal line the lines stand, as a share of the half: the keeper by the
 * goal, then the outfield lines spread evenly from the back line to the front line, so three
 * stand at 0.28, 0.56 and 0.84.
 */
const KEEPER_DEPTH = 0.1
const BACK_LINE_DEPTH = 0.28
const FRONT_LINE_DEPTH = 0.84

/** A player in the list: their position (on the first of each line only), number and name. */
export interface LineupRow {
  readonly position: string
  readonly number: string
  readonly name: string
}

/** A player on the little pitch: their number, and where they stand, 0–1 across and down it. */
export interface LineupShirt {
  readonly number: string
  readonly x: number
  readonly y: number
}

/** One team's line-up, as the screen shows it. */
export interface LineupSide {
  readonly name: string
  readonly formation: string
  /** The tactic's name when a number key picks it (`Attacking`); empty otherwise. */
  readonly tacticName: string
  readonly kit: Kit
  /**
   * The players in play, keeper first, then line by line from the back (a 4-2-3-1 has two MF
   * lines), each in the formation's own order.
   */
  readonly rows: readonly LineupRow[]
  readonly shirts: readonly LineupShirt[]
  /** The bench as `12 Name` entries wrapped to `BENCH_CHARS`, at most `BENCH_LINES` lines. */
  readonly bench: readonly string[]
}

/**
 * Both line-ups as `state` has them (the formation and who plays where, ADR-0021), named from
 * the sheet: each side's list, where each player stands on a pitch the home side defends from
 * the left, and the bench. Before kickoff that is the starting line-up.
 *
 * @example lineups(sheet, createMatch(sheet)).home.rows[0] // { position: 'GK', number: '1', name: 'Zubizarrela' }
 */
export function lineups(
  sheet: MatchSheet,
  state: MatchState,
): { home: LineupSide; away: LineupSide } {
  return { home: lineupOf(sheet, state, 'home'), away: lineupOf(sheet, state, 'away') }
}

/**
 * The state a match on `sheet` kicks off from when `side` starts on `key`'s tactic instead of
 * the sheet's (none: the sheet's). The engine works it out, the same way as in the match, so
 * the line-ups show what will be played.
 *
 * @example lineups(sheet, kickoffState(sheet, 'home', TACTIC_KEYS[2]!)).home.formation // '4-3-3'
 */
export function kickoffState(sheet: MatchSheet, side: Side, key: TacticKey | null): MatchState {
  const state = createMatch(sheet)
  if (key !== null)
    step(state, [{ type: 'tactic', side, formation: key.formation, tactic: key.tactic }])
  return state
}

function lineupOf(sheet: MatchSheet, state: MatchState, side: Side): LineupSide {
  const team = sheet[side]
  // A sub's newcomer is named from the bench (#171).
  const byId = new Map<string, PlayerSheet>([...team.starters, ...team.bench].map((p) => [p.id, p]))
  const cameOn = new Set(state.benches[side].players.filter((b) => b.used).map((b) => b.id))
  const rows: LineupRow[] = []
  const shirts: LineupShirt[] = []
  const inPlay = state.players.filter((p) => p.side === side && !p.outOfPlay)
  const sign = side === 'home' ? 1 : -1
  const lines = formationLines(state.teams[side].formation)
  const outfieldLines = lines.length - 1
  // How many of each position earlier lines took.
  const taken = { GK: 0, DF: 0, MF: 0, FW: 0 }
  let lineNo = 0
  for (const { position, count } of lines) {
    // A position's players fill its lines deepest first (home defends −y); a side a man down
    // leaves its last line short.
    const line = inPlay
      .filter((p) => p.position === position)
      .sort((a, b) => sign * (a.kickoffY - b.kickoffY))
      .slice(taken[position], taken[position] + count)
    taken[position] += count
    // Each line from the touchline its first place stands on (+x for home, −x for away), as
    // the formation numbers it, so the list reads 2, 3, 4, 5 for both sides.
    line.sort((a, b) => sign * (b.kickoffX - a.kickoffX))
    const depth = lineDepth(lineNo, outfieldLines) / 2
    line.forEach((body, i) => {
      const player = byId.get(body.id)
      const number = player === undefined ? '' : String(player.shirtNumber)
      rows.push({ position: i === 0 ? position : '', number, name: fit(player?.name ?? body.id) })
      shirts.push({
        number,
        x: side === 'home' ? depth : 1 - depth,
        y: (i + 1) / (line.length + 1),
      })
    })
    lineNo++
  }
  return {
    name: team.name,
    formation: state.teams[side].formation,
    tacticName: tacticNameOf(state.teams[side]),
    kit: team.kit,
    rows,
    shirts,
    bench: benchLines(
      team.bench.filter((p) => !cameOn.has(p.id)).map((p) => `${p.shirtNumber} ${p.name}`),
    ),
  }
}

/** How far from its goal line the `lineNo`-th line from the keeper (0) stands, as a share of the half. */
function lineDepth(lineNo: number, outfieldLines: number): number {
  if (lineNo === 0) return KEEPER_DEPTH
  const gap = (FRONT_LINE_DEPTH - BACK_LINE_DEPTH) / Math.max(1, outfieldLines - 1)
  return BACK_LINE_DEPTH + gap * (lineNo - 1)
}

/** The name of the number key's tactic a team plays, or empty when none matches. */
const tacticNameOf = (team: MatchState['teams']['home']): string =>
  TACTIC_KEYS.find((k) => k.formation === team.formation && k.tactic === team.tactic)?.name ?? ''

/** The bench entries wrapped to lines; those that don't fit become `+N` on the last line. */
function benchLines(entries: readonly string[]): string[] {
  if (entries.length === 0) return ['None']
  const lines: string[] = []
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!
    const last = lines.length - 1
    if (last >= 0 && lines[last]!.length + 2 + entry.length <= BENCH_CHARS) {
      lines[last] = `${lines[last]}  ${entry}`
    } else if (lines.length < BENCH_LINES) {
      lines.push(fit(entry, BENCH_CHARS))
    } else {
      // No room left: the rest become a count, dropping whole entries until it fits.
      let rest = entries.length - i
      let line = lines[last]!
      while (line.length + 2 + `+${rest}`.length > BENCH_CHARS && line.includes('  ')) {
        line = line.slice(0, line.lastIndexOf('  '))
        rest++
      }
      lines[last] = `${line}  +${rest}`
      break
    }
  }
  return lines
}

/**
 * The colour a shirt number is written in on `shirt` (`#rrggbb`): dark on a light shirt,
 * light on a dark one.
 *
 * @example numberColourOn('#ffffff') // '#101010'
 */
export function numberColourOn(shirt: string): string {
  const channel = (k: number) => parseInt(shirt.slice(1 + k * 2, 3 + k * 2), 16)
  const luma = 0.299 * channel(0) + 0.587 * channel(1) + 0.114 * channel(2)
  return luma > 150 ? '#101010' : '#e8f5e9'
}

/** A name cut to `chars`, with a full stop when it was longer. */
const fit = (name: string, chars = LINEUP_NAME_CHARS): string =>
  name.length <= chars ? name : `${name.slice(0, chars - 1)}.`
