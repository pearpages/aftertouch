/**
 * Training mode (#123): the drills, prepared situations a player runs over and over, as
 * `@aftertouch/engine/training`. Public, and shipped in the demo (ADR-0024); the client's
 * drill runner is the one caller. A drill places a match and reads how a run ended; it never
 * runs a system itself.
 */
export {
  placeDrill,
  drillEnd,
  slotOf,
  type PlayerRef,
  type Drill,
  type DrillCard,
  type DrillEnd,
  type DrillPlayer,
} from './training/drill.ts'
export { DRILLS } from './training/catalogue.ts'
