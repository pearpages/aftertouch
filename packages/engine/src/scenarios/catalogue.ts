import type { Scenario } from './scenario.ts'

/**
 * Every scenario, in the order the list and N and P go through them (#84). In a team sheet,
 * `n` 0 is the keeper, 1–4 the defenders, 5–8 the midfielders and 9–10 the forwards (4-4-2).
 */
export const SCENARIOS: readonly Scenario[] = [
  {
    name: 'short-pass',
    group: 'Passing',
    tryThis: 'Pass to your free team-mate before the defender closes you down.',
    players: [
      { side: 'home', n: 6, x: 0, y: -5 },
      { side: 'home', n: 9, x: 10, y: 4, does: 'still' },
      { side: 'away', n: 3, x: -2, y: 6 },
    ],
    human: { side: 'home', n: 6 },
    withBall: { side: 'home', n: 6 },
  },
]
