import type { Drill } from './drill.ts'

/**
 * Every drill, in the order the list and N and P go through them (#84). In a team sheet,
 * `n` 0 is the keeper, 1–4 the defenders, 5–8 the midfielders and 9–10 the forwards (4-4-2).
 */
export const DRILLS: readonly Drill[] = [
  {
    name: 'short-pass',
    group: 'Passing',
    tryThis: 'Pass to one of your two free team-mates before the defender closes you down.',
    players: [
      { side: 'home', n: 6, x: 0, y: -5 },
      { side: 'home', n: 9, x: 10, y: 4 },
      { side: 'home', n: 7, x: -9, y: 3 },
      { side: 'away', n: 3, x: -2, y: 6 },
    ],
    human: { side: 'home', n: 6 },
    withBall: { side: 'home', n: 6 },
  },
  {
    name: 'keep-ball',
    group: 'Passing',
    tryThis:
      'Keep the ball: your whole team against two blue forwards hunting it. Pass with D, and switch with S.',
    // The team-layout eleven, the ball with a midfielder, and the rival's two forwards a few
    // metres off, both coming for it: every pass has to beat the press. The rival's keeper and
    // defence are set aside, so a lost ball is chased back by your team, not run at your goal
    // by a full side.
    players: [
      { side: 'home', n: 0, x: 0, y: -49.9 },
      { side: 'home', n: 1, x: 16.8, y: -34.7 },
      { side: 'home', n: 2, x: 5.6, y: -34.7 },
      { side: 'home', n: 3, x: -5.6, y: -34.7 },
      { side: 'home', n: 4, x: -16.8, y: -34.7 },
      { side: 'home', n: 5, x: 16.8, y: -20 },
      { side: 'home', n: 6, x: 5.6, y: -20 },
      { side: 'home', n: 7, x: -5.6, y: -20 },
      { side: 'home', n: 8, x: -16.8, y: -20 },
      { side: 'home', n: 9, x: 9.3, y: -7.9 },
      { side: 'home', n: 10, x: -9.3, y: -7.9 },
      { side: 'away', n: 9, x: 7, y: -13 },
      { side: 'away', n: 10, x: -2, y: -14 },
    ],
    human: { side: 'home', n: 6 },
    withBall: { side: 'home', n: 6 },
  },
  {
    name: 'throw-in',
    group: 'Throw-ins',
    tryThis:
      'Take the throw-in: aim with I J K L at one of your three team-mates and throw with D before the blue midfielder closes them down.',
    // A throw-in on the right touchline in our half. Three team-mates wait to take it in three
    // places: the full-back back towards our goal, a midfielder in the middle, a forward up the
    // line. A blue midfielder waits 5 m off, goal-side of the ball and out of
    // its first line, to press whoever gets it.
    players: [
      { side: 'home', n: 5, x: 34.3, y: -10 },
      { side: 'home', n: 1, x: 27, y: -22 },
      { side: 'home', n: 6, x: 22, y: -8 },
      { side: 'home', n: 9, x: 30, y: 6 },
      { side: 'away', n: 7, x: 29, y: -13 },
    ],
    human: { side: 'home', n: 5 },
    ball: { x: 33.7, y: -10 },
    restart: 'throwIn',
  },
  {
    name: 'win-it-back',
    group: 'Winning the ball back',
    tryThis:
      'Chase down the blue forward running at your goal and win the ball back: steal it with D up close, or tackle with F.',
    // The blue forward breaks from the far end of the pitch, by their own goal, towards the
    // home goal (−y), which has no keeper. You start beside them, a step goal-side; a team-mate
    // waits in the middle and a defender holds the halfway line in their path, still until you
    // switch to them with S: on the AI, their place, set back by the ball's start, would pull
    // them into our goal. Only the player you control goes for the ball.
    players: [
      { side: 'away', n: 9, x: 0, y: 45 },
      { side: 'home', n: 6, x: -3, y: 44 },
      { side: 'home', n: 7, x: 5, y: 25 },
      { side: 'home', n: 3, x: -2, y: -3, does: 'still' },
    ],
    human: { side: 'home', n: 6 },
    withBall: { side: 'away', n: 9 },
  },
  {
    name: 'second-yellow',
    group: 'Fouls',
    tryThis:
      'You are already on a yellow. Catch the forward and tackle them with F: every foul here is booked, and a second yellow is a red.',
    // The forward breaks for our empty goal, slow (pace 1), from out wide so a red card's walk
    // off to the touchline is short, with you a step behind them: catch them and tackle from
    // behind. Your tackling is poor (1): a short reach that gets the player
    // more often than the ball, and a low clean chance, so the tackle is very likely a foul. The
    // referee books every foul with a yellow here (`booking`), so a foul is a second yellow and
    // sends you off: you walk off, and the red card flashes in the score bar.
    players: [
      { side: 'away', n: 9, x: 24, y: 20, overrides: { pace: 1 } },
      { side: 'home', n: 6, x: 24, y: 22, facing: 768, booked: true, overrides: { tackling: 1 } },
    ],
    human: { side: 'home', n: 6 },
    withBall: { side: 'away', n: 9 },
    booking: 'yellow',
  },
  {
    name: 'team-layout',
    group: 'Formation',
    tryThis:
      'Carry the ball around and watch the eleven keep their shape with it; 1 to 0 change it.',
    // Each player on their kickoff spot (create-match's lineUp): banks spread across 56 m,
    // at 95%, 66%, 38% and 15% of the half's length behind halfway.
    players: [
      { side: 'home', n: 0, x: 0, y: -49.9 },
      { side: 'home', n: 1, x: 16.8, y: -34.7 },
      { side: 'home', n: 2, x: 5.6, y: -34.7 },
      { side: 'home', n: 3, x: -5.6, y: -34.7 },
      { side: 'home', n: 4, x: -16.8, y: -34.7 },
      { side: 'home', n: 5, x: 16.8, y: -20 },
      { side: 'home', n: 6, x: 5.6, y: -20 },
      { side: 'home', n: 7, x: -5.6, y: -20 },
      { side: 'home', n: 8, x: -16.8, y: -20 },
      { side: 'home', n: 9, x: 9.3, y: -7.9 },
      { side: 'home', n: 10, x: -9.3, y: -7.9 },
    ],
    human: { side: 'home', n: 6 },
    withBall: { side: 'home', n: 6 },
    tacticKeys: true,
  },
  {
    name: 'tactics',
    group: 'Formation',
    tryThis:
      'Press 1 to 0 for a tactic, from all-out attack to parking the bus, and watch the eleven re-form and move.',
    // The team-layout eleven, the forward on the centre spot with the ball and nobody against
    // them: only the shape the keys give is left to watch.
    players: [
      { side: 'home', n: 0, x: 0, y: -49.9 },
      { side: 'home', n: 1, x: 16.8, y: -34.7 },
      { side: 'home', n: 2, x: 5.6, y: -34.7 },
      { side: 'home', n: 3, x: -5.6, y: -34.7 },
      { side: 'home', n: 4, x: -16.8, y: -34.7 },
      { side: 'home', n: 5, x: 16.8, y: -20 },
      { side: 'home', n: 6, x: 5.6, y: -20 },
      { side: 'home', n: 7, x: -5.6, y: -20 },
      { side: 'home', n: 8, x: -16.8, y: -20 },
      { side: 'home', n: 9, x: 0, y: -0.5 },
      { side: 'home', n: 10, x: -9.3, y: -7.9 },
    ],
    human: { side: 'home', n: 9 },
    withBall: { side: 'home', n: 9 },
    tacticKeys: true,
  },
  {
    name: 'switch-cycle',
    group: 'Controls',
    tryThis:
      'Press S again and again: control goes round the ten, from the nearest the ball outwards, then back.',
    // A spiral round the loose ball: each one 2 m farther from it and 36° further round, so
    // every press of S moves one step along it. Each spot is the player's place in the shape:
    // a player you leave goes back to it and holds it with the rest.
    players: [
      { side: 'home', n: 0, x: 0, y: -49.9 },
      { side: 'home', n: 1, x: 0, y: -11 },
      { side: 'home', n: 2, x: -3.5, y: -10.1 },
      { side: 'home', n: 3, x: -7.6, y: -12.5 },
      { side: 'home', n: 4, x: -9.5, y: -18.1 },
      { side: 'home', n: 5, x: -7.1, y: -24.7 },
      { side: 'home', n: 6, x: 0, y: -29 },
      { side: 'home', n: 7, x: 9.4, y: -27.9 },
      { side: 'home', n: 8, x: 17.1, y: -20.6 },
      { side: 'home', n: 9, x: 19, y: -8.8 },
      { side: 'home', n: 10, x: 12.9, y: 2.8 },
    ],
    human: { side: 'home', n: 1 },
    ball: { x: 0, y: -15 },
  },
]
