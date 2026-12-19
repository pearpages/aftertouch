import type { MatchSheet, PlayerId, PlayerSheet, Side } from '@aftertouch/contract'
import { SUBS_PER_SIDE, type MatchState } from '@aftertouch/engine'

/** The longest name a row holds, in characters of the font. */
export const SUBS_NAME_CHARS = 11

/**
 * Where the subs screen's lists sit on the match's 384 × 216 grid: the players on the pitch
 * on the left, the bench beside them, and the radar on the right (#170).
 */
export const SUBS_LAYOUT = {
  rows: { topPx: 40, rowPx: 12, heightPx: 10 },
  pitch: { leftPx: 10, widthPx: 112 },
  bench: { leftPx: 132, widthPx: 112 },
  radar: { x: 314, y: 104, radiusPx: 44 },
} as const

/** What a key does on the subs screen. */
export type SubsKey = 'up' | 'down' | 'left' | 'right' | 'choose' | 'back'

const KEYS: Readonly<Record<string, SubsKey>> = {
  ArrowUp: 'up',
  KeyI: 'up',
  ArrowDown: 'down',
  KeyK: 'down',
  ArrowLeft: 'left',
  KeyJ: 'left',
  ArrowRight: 'right',
  KeyL: 'right',
  Enter: 'choose',
  NumpadEnter: 'choose',
  Escape: 'back',
}

/**
 * What the key with `code` does on the subs screen, or null: the arrows or I J K L move,
 * Enter chooses, Esc goes back.
 *
 * @example subsKeyOf('KeyL') // 'right'
 */
export const subsKeyOf = (code: string): SubsKey | null => KEYS[code] ?? null

/** A player in one of the lists. */
export interface SubsPlayer {
  readonly id: PlayerId
  readonly number: string
  readonly name: string
  readonly position: string
  /** Their slot on the pitch; −1 on the bench. */
  readonly slot: number
  /** `sentOff` and `used` (came on already) cannot be picked. */
  readonly status: 'ready' | 'sentOff' | 'used'
}

/** One sub chosen on the screen, for the match to send as a `substitute` command on resuming. */
export interface QueuedSub {
  readonly off: number
  readonly on: PlayerId
}

/** The subs screen: its lists as they will be once the queued subs are made, and the cursor. */
export interface SubsState {
  readonly side: Side
  readonly pitch: readonly SubsPlayer[]
  readonly bench: readonly SubsPlayer[]
  readonly cursor: { readonly column: 'pitch' | 'bench'; readonly row: number }
  /** The row on the pitch picked to go off, or null. */
  readonly picked: number | null
  readonly queue: readonly QueuedSub[]
  readonly subsLeft: number
  /** Esc with nobody picked: back to the pause screen. */
  readonly closed: boolean
}

/**
 * The subs screen for `side` as the match stands (#170): its players on the pitch in slot
 * order (a sent-off one marked), its bench (those who came on marked used), and the subs left.
 * The match is paused while it is open, so the state does not change under it.
 *
 * @example openSubs(sheet, state, 'home').pitch[0] // { id: 'home-0', number: '1', … }
 */
export function openSubs(sheet: MatchSheet, state: MatchState, side: Side): SubsState {
  const team = sheet[side]
  const byId = new Map<PlayerId, PlayerSheet>(
    [...team.starters, ...team.bench].map((p) => [p.id, p]),
  )
  const pitch: SubsPlayer[] = []
  state.players.forEach((body, slot) => {
    if (body.side !== side) return
    pitch.push(listed(byId.get(body.id), body.id, slot, body.outOfPlay ? 'sentOff' : 'ready'))
  })
  const bench = state.benches[side]
  return {
    side,
    pitch,
    bench: bench.players.map((b) => listed(byId.get(b.id), b.id, -1, b.used ? 'used' : 'ready')),
    cursor: { column: 'pitch', row: 0 },
    picked: null,
    queue: [],
    subsLeft: SUBS_PER_SIDE - bench.subsMade,
    closed: false,
  }
}

/**
 * The screen after a key: up and down move in a column, going round; left and right cross
 * between the pitch and the bench. Choose on the pitch picks who goes off (not a sent-off
 * player, nor with no subs left) and moves to the bench; choose on the bench, with someone
 * picked, queues the sub (not a bench player already used) and goes back to the pitch. Back
 * unpicks, or with nobody picked closes the screen.
 *
 * @example subsAfterKey(openSubs(sheet, state, 'home'), 'down').cursor // { column: 'pitch', row: 1 }
 */
export function subsAfterKey(subs: SubsState, key: SubsKey): SubsState {
  const { column, row } = subs.cursor
  const rows = subs[column].length
  if (key === 'up' || key === 'down')
    return { ...subs, cursor: { column, row: wrap(row + (key === 'up' ? -1 : 1), rows) } }
  if (key === 'left' || key === 'right') return moveTo(subs, key === 'left' ? 'pitch' : 'bench')
  if (key === 'back')
    return subs.picked === null ? { ...subs, closed: true } : { ...subs, picked: null }
  return column === 'pitch' ? pick(subs, row) : bringOn(subs, row)
}

/**
 * The screen after the pointer moved to, or pressed at, `x`, `y` view pixels: over a row it
 * moves the cursor there, and a press chooses it, as Enter would. Elsewhere, nothing.
 *
 * @example subsAfterPointer(subs, 20, 45, true).picked // 0: the first row on the pitch
 */
export function subsAfterPointer(
  subs: SubsState,
  x: number,
  y: number,
  pressed: boolean,
): SubsState {
  const at = rowAt(subs, x, y)
  if (at === null) return subs
  const moved = { ...subs, cursor: at }
  return pressed ? subsAfterKey(moved, 'choose') : moved
}

/**
 * The two players the radar compares: the one picked to go off (or, with nobody picked, the
 * one under the cursor), and the one under the cursor when that is someone else.
 *
 * @example subsCompared(subs) // { picked: 'home-9', hovered: 'home-sub-2' }
 */
export function subsCompared(subs: SubsState): {
  picked: PlayerId | null
  hovered: PlayerId | null
} {
  const under = subs[subs.cursor.column][subs.cursor.row]?.id ?? null
  const picked = subs.picked === null ? under : subs.pitch[subs.picked]!.id
  return { picked, hovered: under === picked ? null : under }
}

function listed(
  player: PlayerSheet | undefined,
  id: PlayerId,
  slot: number,
  status: SubsPlayer['status'],
): SubsPlayer {
  const name = player?.name ?? id
  return {
    id,
    number: player === undefined ? '' : String(player.shirtNumber),
    name: name.length <= SUBS_NAME_CHARS ? name : `${name.slice(0, SUBS_NAME_CHARS - 1)}…`,
    position: player?.position ?? '',
    slot,
    status,
  }
}

function moveTo(subs: SubsState, column: 'pitch' | 'bench'): SubsState {
  const rows = subs[column].length
  if (rows === 0) return subs
  return { ...subs, cursor: { column, row: Math.min(subs.cursor.row, rows - 1) } }
}

function pick(subs: SubsState, row: number): SubsState {
  if (subs.pitch[row]!.status !== 'ready' || subs.subsLeft === 0 || subs.bench.length === 0)
    return subs
  const ready = subs.bench.findIndex((p) => p.status === 'ready')
  return { ...subs, picked: row, cursor: { column: 'bench', row: Math.max(0, ready) } }
}

function bringOn(subs: SubsState, row: number): SubsState {
  const newcomer = subs.bench[row]!
  if (subs.picked === null || newcomer.status !== 'ready') return subs
  const off = subs.pitch[subs.picked]!
  return {
    ...subs,
    pitch: subs.pitch.map((p, i) => (i === subs.picked ? { ...newcomer, slot: off.slot } : p)),
    bench: subs.bench.map((p, i) => (i === row ? { ...p, status: 'used' } : p)),
    queue: [...subs.queue, { off: off.slot, on: newcomer.id }],
    subsLeft: subs.subsLeft - 1,
    picked: null,
    cursor: { column: 'pitch', row: subs.picked },
  }
}

function rowAt(
  subs: SubsState,
  x: number,
  y: number,
): { column: 'pitch' | 'bench'; row: number } | null {
  const { rows } = SUBS_LAYOUT
  const column = (['pitch', 'bench'] as const).find((c) => {
    const { leftPx, widthPx } = SUBS_LAYOUT[c]
    return x >= leftPx && x < leftPx + widthPx
  })
  if (column === undefined || y < rows.topPx) return null
  const row = Math.floor((y - rows.topPx) / rows.rowPx)
  if (row >= subs[column].length) return null
  return y - rows.topPx - row * rows.rowPx < rows.heightPx ? { column, row } : null
}

const wrap = (index: number, count: number): number => ((index % count) + count) % count
