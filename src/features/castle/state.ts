/**
 * The castle feature's per-frame state: World.tsx's one frame hook writes it, dev.ts reads it. Castle-local metres,
 * heights above the hall's floor (hall.ts).
 */
import type { V3 } from '../../world/sectors/castle/hall'

export const castle = {
  /** within 60 m of the hall: the frame hook does nothing farther out */
  near: false,
  /** the player's feet (capsule bottom), castle-local, y above the hall floor */
  feet: [0, 0, 0] as V3,
  /** the feet in the pile's leaning frame (hall.ts PILE) */
  pile: [0, 0, 0] as V3,
  /** vertical speed over the last frame, m/s (from the feet's height) */
  vy: 0,
  /** the fastest fall of this airborne stretch, m/s down (0 while grounded) */
  fall: 0,
  grounded: true,
}
