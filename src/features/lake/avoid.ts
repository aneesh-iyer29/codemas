/**
 * The pile's slots in the world, and the ones to keep empty around unsolved hides (build-lake.md change 10c): not
 * drawn while the day stays unsolved, and not filled by a catch while another slot is free (a full pile's replacement
 * can land in one, and isn't drawn there either).
 */
import { groundHeight, rampPoint, RAMP } from '../../world/shape'
import { forEachUnsolvedHide } from '../../world/HiddenGifts'
import { avoidSlots, buildSlots, type Slot } from './slots'

let slots: Slot[] | null = null
/** The 120 slots (built once). */
export const pileSlots = (): Slot[] => (slots ??= buildSlots(groundHeight, rampPoint(0.5 / RAMP.segments).angle))

/** A hide more than this above the ground (m) is out of the pile's way: up a bough, say. */
const HIDE_HIGH = 2.5
const hides: { x: number; z: number }[] = []
/** The slots to keep empty right now (at most 16, nearest the hides first). */
export function currentAvoid(): number[] {
  hides.length = 0
  forEachUnsolvedHide((p, _day, hide) => {
    // only hides down among the gifts: not the top platform's (Dec 25, and any day-12 placeholder), nor one up high
    if (hide.top || p.y - groundHeight(p.x, p.z) > HIDE_HIGH) return
    if (Math.hypot(p.x, p.z) < 8) hides.push({ x: p.x, z: p.z })
  })
  return hides.length ? avoidSlots(pileSlots(), hides) : []
}
