import type { Formation } from '@aftertouch/contract'

/** A tactic a number key picks in drills (ADR-0021): a formation and a slider value. */
export interface TacticKey {
  readonly formation: Formation
  /** The tactic slider, 0 (defensive) to 100 (attacking). */
  readonly tactic: number
  readonly name: string
}

/**
 * Keys 1 to 9, then 0, from the most attacking tactic to the most defensive (ADR-0021).
 * Index 0 is key 1; index 9 is key 0.
 */
export const TACTIC_KEYS: readonly TacticKey[] = [
  { formation: '4-2-4', tactic: 100, name: 'All-out attack' },
  { formation: '3-4-3', tactic: 90, name: 'Full press' },
  { formation: '4-3-3', tactic: 80, name: 'Attacking' },
  { formation: '3-5-2', tactic: 70, name: 'High press' },
  { formation: '4-4-2', tactic: 55, name: 'Balanced, forward' },
  { formation: '4-4-2', tactic: 45, name: 'Balanced, back' },
  { formation: '4-5-1', tactic: 30, name: 'Cautious' },
  { formation: '5-3-2', tactic: 20, name: 'Mid block' },
  { formation: '5-4-1', tactic: 10, name: 'Defensive' },
  { formation: '5-4-1', tactic: 0, name: 'Park the bus' },
]

/**
 * The tactic the number key with `code` picks (1 the first, 0 the tenth), or null for any
 * other key.
 *
 * @example tacticOfCode('Digit3')?.name // 'Attacking'
 */
export function tacticOfCode(code: string): TacticKey | null {
  const digit = /^Digit([0-9])$/.exec(code)
  return digit === null ? null : TACTIC_KEYS[(Number(digit[1]) + 9) % 10]!
}

/**
 * How a team's tactic reads: the key that picks it, its formation and its name; or, when no
 * key matches, the formation and the slider value.
 *
 * @example tacticLabel({ formation: '4-4-2', tactic: 55 }) // '5: 4-4-2 Balanced, forward'
 */
export function tacticLabel(team: {
  readonly formation: Formation
  readonly tactic: number
}): string {
  const i = TACTIC_KEYS.findIndex((k) => k.formation === team.formation && k.tactic === team.tactic)
  if (i === -1) return `${team.formation} at ${team.tactic}`
  return `${(i + 1) % 10}: ${team.formation} ${TACTIC_KEYS[i]!.name}`
}

/**
 * What the screen says when a team's tactic changes (ADR-0021): its formation and name, in
 * capitals like the other banners; the slider value when no key matches.
 *
 * @example tacticBanner({ formation: '4-4-2', tactic: 55 }) // '4-4-2 BALANCED, FORWARD'
 */
export function tacticBanner(team: {
  readonly formation: Formation
  readonly tactic: number
}): string {
  const key = TACTIC_KEYS.find((k) => k.formation === team.formation && k.tactic === team.tactic)
  return `${team.formation} ${key?.name ?? `at ${team.tactic}`}`.toUpperCase()
}
