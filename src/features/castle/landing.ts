/**
 * The soft landing's detector (build-castle.md P0 6): the feet entering the slot, or landing on the pile after a real
 * drop. Pure: World.tsx feeds it every frame within 60 m of the hall, and tests/castle/landing.test.ts feeds it paths.
 * Castle-local metres, heights above the hall's floor (hall.ts). The drop is the height fallen since the top of this
 * airborne stretch, not a speed: per-frame speeds are noisy at a fixed frame rate.
 */
import { castleToPile, PILE, pileTop, type V3 } from '../../world/sectors/castle/hall'

/** A fall at least this high (m) is one the pile catches: the toast, and the puff for a landing on the pile. */
export const MIN_DROP = 2
/** Moving more than this in one frame is a teleport, not motion: the watch starts over. */
const TELEPORT = 3

/** The feet (the pile's leaning frame) in the slot: behind the face, between the jambs, over the sill, before the back. */
export function inSlot(lp: V3): boolean {
  const { slot, ZF } = PILE
  return Math.abs(lp[0]) <= slot.hw && lp[1] >= slot.y - 0.06 && lp[1] <= slot.y + slot.h && lp[2] <= ZF && lp[2] >= ZF - slot.d - 0.05
}

const _y: V3 = [0, 0, 0]
/** The feet (castle-local) standing on the pile's colliders (its lumps or the face's top), not the hall floor round it. */
export function onPile(f: V3): boolean {
  castleToPile(f[0], f[1], f[2], _y, false)
  const top = pileTop(_y[0], _y[2])
  return top > 0.4 && Math.abs(f[1] - top) < 0.45
}

/** What the pile caught: `slot` when the feet enter it (any drop), `pile` when they land on it from MIN_DROP or more. */
export type Landing = { kind: 'slot' | 'pile'; drop: number }

/** Follows the player. Call `step` every frame with the feet (castle-local and leaning frame) and whether grounded. */
export class LandingWatch {
  private peak = NaN
  private grounded = true
  private slot = false
  private last: V3 = [NaN, NaN, NaN]

  /** Forgets the motion so far (asleep, out of range). */
  reset(): void {
    this.peak = NaN
  }

  /** One frame: what the pile caught this frame, or null. */
  step(f: V3, lp: V3, grounded: boolean): Landing | null {
    const moved = Math.hypot(f[0] - this.last[0], f[1] - this.last[1], f[2] - this.last[2])
    this.last[0] = f[0]
    this.last[1] = f[1]
    this.last[2] = f[2]
    const slot = inSlot(lp)
    let out: Landing | null = null
    if (Number.isNaN(this.peak) || !(moved <= TELEPORT)) {
      // the first frame awake, or a teleport: nothing fell
      this.peak = f[1]
    } else {
      const drop = Math.max(0, this.peak - f[1])
      if (slot && !this.slot) out = { kind: 'slot', drop }
      else if (grounded && !this.grounded && drop >= MIN_DROP && onPile(f)) out = { kind: 'pile', drop }
      this.peak = grounded ? f[1] : Math.max(this.peak, f[1])
    }
    this.grounded = grounded
    this.slot = slot
    return out
  }
}
