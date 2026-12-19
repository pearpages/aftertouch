// The engine's facade: the only door the client uses (ADR-0010).
export { createMatch } from './model/create-match.ts'
export { formationLines, type FormationLine } from './model/formation.ts'
export { step } from './pipeline/step.ts'
export { hashState } from './model/hash.ts'
export { buildReport } from './model/report.ts'
export { SUBS_PER_SIDE } from './model/substitute.ts'
export { matchMinute, type Clock } from './model/clock.ts'
export { hasBall } from './model/nearest.ts'
export { forceBand } from './model/tackle.ts'
export { ANGLES, angleOf, type BinaryAngle } from './math/angle.ts'
export {
  PITCH_LENGTH_M,
  PITCH_WIDTH_M,
  PITCH_HALF_LENGTH_M,
  PITCH_HALF_WIDTH_M,
  GOAL_HALF_WIDTH_M,
  GOAL_HEIGHT_M,
  GOAL_DEPTH_M,
  GOAL_AREA_HALF_WIDTH_M,
  PENALTY_AREA_HALF_WIDTH_M,
} from './model/pitch.ts'
export { TICKS_PER_SECOND } from './model/time.ts'
export { FORCE_FIRM_FROM, FORCE_FULL_FROM, PASS_INTO_SPACE_FROM } from './model/tuning/physics.ts'
export type { Command } from './model/command.ts'
export { NO_PLAYER } from './model/state.ts'
export type { MatchState, Ball, Bench, BenchPlayer, PlayerBody, Control } from './model/state.ts'
export { attributeProfile } from './model/attributes.ts'
export type { AttributeName, AttributeProfile, PlayerParams } from './model/attributes.ts'
export type { EngineEvent } from './model/events.ts'
