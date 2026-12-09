import { navKeyOf, wrapIndex } from './nav.ts'

/** A line of the Training list: a group's heading, or a drill under it. */
export type ListRow =
  | { readonly kind: 'group'; readonly label: string }
  | { readonly kind: 'drill'; readonly drill: number; readonly label: string }

/** Where the list sits on the 768 × 432 fine view (ADR-0025): its first row's top, the step between rows, and how many show at once. */
export const LIST = { topPx: 60, rowPx: 20, visibleRows: 12 } as const

/** The highlighted drill (its index in the catalogue) and the first row shown. */
export interface ListState {
  readonly selected: number
  readonly firstRow: number
}

/** What a key or a press on the list asks for: nothing more, to play a drill, or to leave. */
export type ListAction =
  | { readonly kind: 'none' }
  | { readonly kind: 'play'; readonly drill: number }
  | { readonly kind: 'back' }

const NONE: ListAction = { kind: 'none' }

/**
 * The list's rows (#127): each group's heading, in the order its first drill comes, with its
 * drills under it.
 *
 * @example listRows([{ name: 'short-pass', group: 'Passing' }])
 * // [{ kind: 'group', label: 'Passing' }, { kind: 'drill', drill: 0, label: 'short-pass' }]
 */
export function listRows(
  drills: readonly { readonly name: string; readonly group: string }[],
): ListRow[] {
  const groups = [...new Set(drills.map((d) => d.group))]
  return groups.flatMap((group): ListRow[] => [
    { kind: 'group', label: group },
    ...drills.flatMap((d, drill): ListRow[] =>
      d.group === group ? [{ kind: 'drill', drill, label: d.name }] : [],
    ),
  ])
}

/**
 * The list opened on `selected`, scrolled so it shows with its heading when it can.
 *
 * @example listStart(rows, 3) // { selected: 3, firstRow: 0 }
 */
export function listStart(rows: readonly ListRow[], selected = 0): ListState {
  return { selected, firstRow: scrolledTo(0, rowOfDrill(rows, selected), rows.length) }
}

/**
 * The list after a key: up and down move through the drills in the order shown, going round;
 * Enter or Space plays the highlighted one; Esc leaves.
 *
 * @example listAfterKey(listStart(rows), 'Enter', rows).action // { kind: 'play', drill: 0 }
 */
export function listAfterKey(
  list: ListState,
  code: string,
  rows: readonly ListRow[],
): { state: ListState; action: ListAction } {
  const key = navKeyOf(code)
  if (key === 'back') return { state: list, action: { kind: 'back' } }
  if (key === 'choose') return { state: list, action: { kind: 'play', drill: list.selected } }
  if (key !== 'up' && key !== 'down') return { state: list, action: NONE }
  const order = drillOrder(rows)
  const at = order.indexOf(list.selected)
  const selected = order[wrapIndex(at, key === 'up' ? -1 : 1, order.length)]!
  const firstRow = scrolledTo(list.firstRow, rowOfDrill(rows, selected), rows.length)
  return { state: { selected, firstRow }, action: NONE }
}

/**
 * The list after the pointer moved to, or pressed at, `y` view pixels down: over a drill it
 * highlights it, and a press plays it. Headings and blank space do nothing.
 */
export function listAfterPointer(
  list: ListState,
  y: number,
  pressed: boolean,
  rows: readonly ListRow[],
): { state: ListState; action: ListAction } {
  const drill = drillAt(list, y, rows)
  if (drill === null) return { state: list, action: NONE }
  return {
    state: { ...list, selected: drill },
    action: pressed ? { kind: 'play', drill } : NONE,
  }
}

/** The drill on the row under `y`, or null. */
export function drillAt(list: ListState, y: number, rows: readonly ListRow[]): number | null {
  if (y < LIST.topPx) return null
  const shown = Math.floor((y - LIST.topPx) / LIST.rowPx)
  if (shown >= LIST.visibleRows) return null
  const row = rows[list.firstRow + shown]
  return row?.kind === 'drill' ? row.drill : null
}

/** The rows on screen, from `firstRow`. */
export const shownRows = (list: ListState, rows: readonly ListRow[]): readonly ListRow[] =>
  rows.slice(list.firstRow, list.firstRow + LIST.visibleRows)

/**
 * `text` cut into lines of at most `maxChars` at the spaces, at most `maxLines` of them; the
 * last ends in `...` when the text goes on.
 *
 * @example wrapWords('Pass to a free team-mate', 10, 2) // ['Pass to a', 'free...']
 */
export function wrapWords(text: string, maxChars: number, maxLines: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter((w) => w !== '')) {
    const next = line === '' ? word : `${line} ${word}`
    if (next.length <= maxChars) {
      line = next
      continue
    }
    if (line !== '') lines.push(line)
    line = word.length <= maxChars ? word : word.slice(0, maxChars)
  }
  if (line !== '') lines.push(line)
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  const last = kept[maxLines - 1]!
  kept[maxLines - 1] = `${last.slice(0, maxChars - 3).trimEnd()}...`
  return kept
}

const drillOrder = (rows: readonly ListRow[]): number[] =>
  rows.flatMap((r) => (r.kind === 'drill' ? [r.drill] : []))

const rowOfDrill = (rows: readonly ListRow[], drill: number): number =>
  Math.max(
    0,
    rows.findIndex((r) => r.kind === 'drill' && r.drill === drill),
  )

/**
 * The first row to show so that `row` is on screen, moving as little as it can from `firstRow`;
 * a drill first in its group brings its heading with it.
 */
function scrolledTo(firstRow: number, row: number, total: number): number {
  const lastStart = Math.max(0, total - LIST.visibleRows)
  const top = Math.max(0, row - 1)
  if (top < firstRow) return top
  if (row >= firstRow + LIST.visibleRows) return Math.min(lastStart, row - LIST.visibleRows + 1)
  return Math.min(firstRow, lastStart)
}
