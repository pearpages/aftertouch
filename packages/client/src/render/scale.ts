import { VIEW_HEIGHT_PX, VIEW_WIDTH_PX } from '../camera/camera.ts'

/** The largest whole multiple of the 384 × 216 view that fits the space, at least 1. */
export const integerScale = (width: number, height: number): number =>
  Math.max(1, Math.min(Math.floor(width / VIEW_WIDTH_PX), Math.floor(height / VIEW_HEIGHT_PX)))
