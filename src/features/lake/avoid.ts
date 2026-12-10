/**
 * The pile's slots in the world, and the ones to keep empty around unsolved hides (build-lake.md change 10c): not
 * drawn while the day stays unsolved, and never filled by a catch.
 */
import { groundHeight, rampPoint, RAMP } from '../../world/shape'
import { forEachUnsolvedHide } from '../../world/HiddenGifts'
import { avoidSlots, buildSlots, type Slot } from './slots'

let slots: Slot[] | null = null
/** The 120 slots (built once). */
export const pileSlots = (): Slot[] => (slots ??= buildSlots(groundHeight, rampPoint(0.5 / RAMP.segments).angle))

const hides: { x: number; z: number }[] = []
/** The slots to keep empty right now (at most 16, nearest the hides first). */
export function currentAvoid(): number[] {
  hides.length = 0
  forEachUnsolvedHide((p) => {
    if (Math.hypot(p.x, p.z) < 8) hides.push({ x: p.x, z: p.z })
  })
  return hides.length ? avoidSlots(pileSlots(), hides) : []
}
