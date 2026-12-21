/**
 * The demo's screens (#126) and how the player moves between them: the intro, then the menu,
 * from which a match (and its report at full time, #129, and from the report its replay, #30),
 * a watched match (the AI plays both sides and the player coaches one) or Training mode. Both matches open on the starting
 * line-ups, which kick off or go back to the menu. Training is the
 * only one with a route, `#/training`, so a link to it skips the intro and the menu.
 */
export type Screen =
  | 'intro'
  | 'menu'
  | 'matchLineups'
  | 'match'
  | 'watchLineups'
  | 'watch'
  | 'report'
  | 'replay'
  | 'training'

/**
 * What moves the player on: the intro ending, a menu choice, kicking off from the line-ups,
 * full time, quitting, going back, or watching the replay from the report and leaving it.
 */
export type FlowEvent =
  | 'introDone'
  | 'playMatch'
  | 'watchMatch'
  | 'training'
  | 'kickOff'
  | 'fullTime'
  | 'quit'
  | 'backToMenu'
  | 'watchReplay'
  | 'leaveReplay'

/** Training's route: `#/training`, and `#/training/<drill>` for one drill. */
export const isTrainingHash = (hash: string): boolean =>
  hash === '#/training' || hash.startsWith('#/training/')

/**
 * The screen a page load opens on: Training for its route, else the intro.
 *
 * @example firstScreen('#/training/short-pass') // 'training'
 */
export const firstScreen = (hash: string): Screen => (isTrainingHash(hash) ? 'training' : 'intro')

/**
 * The screen after `event` on `screen`; an event that means nothing there leaves it.
 *
 * @example nextScreen('menu', 'training') // 'training'
 */
export function nextScreen(screen: Screen, event: FlowEvent): Screen {
  switch (screen) {
    case 'intro':
      return event === 'introDone' ? 'menu' : screen
    case 'menu':
      if (event === 'playMatch') return 'matchLineups'
      if (event === 'watchMatch') return 'watchLineups'
      return event === 'training' ? 'training' : screen
    case 'matchLineups':
      return event === 'kickOff' ? 'match' : event === 'backToMenu' ? 'menu' : screen
    case 'watchLineups':
      return event === 'kickOff' ? 'watch' : event === 'backToMenu' ? 'menu' : screen
    case 'match':
    case 'watch':
      return event === 'fullTime' ? 'report' : event === 'quit' ? 'menu' : screen
    case 'report':
      return event === 'backToMenu' ? 'menu' : event === 'watchReplay' ? 'replay' : screen
    case 'replay':
      return event === 'leaveReplay' ? 'report' : screen
    case 'training':
      return event === 'backToMenu' ? 'menu' : screen
  }
}

/**
 * The screen once the hash changed under `screen` (the browser's back and forward, or a link):
 * into Training on its route, out of it to the menu when the route is gone.
 *
 * @example screenForHash('training', '') // 'menu'
 */
export function screenForHash(screen: Screen, hash: string): Screen {
  if (isTrainingHash(hash)) return 'training'
  return screen === 'training' ? 'menu' : screen
}
