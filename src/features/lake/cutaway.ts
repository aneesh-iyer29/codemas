/**
 * The first-catch cutaway's shot (fishing.md §3, §7): where the camera stands to watch your first gift land under the
 * tree. The camera stands 3.6 m back from the gift and 1.5 m up, on the gift's own bearing from the trunk when that is
 * clear. Otherwise it swings round the gift 12° at a time (up to 48° either way) until two things hold: the eye is
 * outside every present, every gift carried home beside them and any gift still hidden nearby, and none of them
 * stands between the eye and the gift. The check is in x and z only, which is stricter than it needs to be, since the
 * eye looks down over the small ones.
 */
import type * as THREE from 'three'
import { forEachUnsolvedHide } from '../../world/HiddenGifts'
import { presentPosition, recoveredPosition } from '../../world/Presents'
import type { Slot } from './slots'

/** How far back from the gift (m, in x and z) and how far above its middle the camera stands. */
export const CUT_BACK = 3.6
export const CUT_UP = 1.5
/** Each swing round the gift (rad, 12°), and how many either way. */
const STEP = 0.21
const STEPS = 4
/** Clearances (m): from the eye to anything, and from the sight line to anything. */
const EYE_CLEAR = 0.45
const LINE_CLEAR = 0.1
/** The footprint radius of a hidden or carried-home gift (m): a 0.75 m box. */
const GIFT_R = 0.55
/** Hidden gifts farther than this from the trunk can't be in the shot (m). */
const HIDE_NEAR = 20

/** What stands round the pile, as x, z, radius triples (built when asked: once per cutaway). */
export function cutBlockers(out: number[] = []): number[] {
  out.length = 0
  for (let day = 1; day <= 11; day++) {
    const p = presentPosition(day)
    // a turned box: its half diagonal
    out.push(p.pos.x, p.pos.z, p.size * 0.72)
    const home = recoveredPosition(day)
    out.push(home.x, home.z, GIFT_R)
  }
  forEachUnsolvedHide((pos) => {
    if (pos.x * pos.x + pos.z * pos.z < HIDE_NEAR * HIDE_NEAR) out.push(pos.x, pos.z, GIFT_R)
  })
  return out
}

/** Whether an eye at (ex, ez) stays out of every blocker and sees (tx, tz) past them all. */
export function cutClear(blockers: readonly number[], ex: number, ez: number, tx: number, tz: number): boolean {
  const dx = tx - ex
  const dz = tz - ez
  const len2 = dx * dx + dz * dz || 1e-6
  for (let k = 0; k + 2 < blockers.length; k += 3) {
    const ox = blockers[k]
    const oz = blockers[k + 1]
    const or = blockers[k + 2]
    if ((ox - ex) ** 2 + (oz - ez) ** 2 < (or + EYE_CLEAR) ** 2) return false
    const u = Math.max(0, Math.min(1, ((ox - ex) * dx + (oz - ez) * dz) / len2))
    if ((ex + u * dx - ox) ** 2 + (ez + u * dz - oz) ** 2 < (or + LINE_CLEAR) ** 2) return false
  }
  return true
}

/**
 * Sets `eye` and `target` to watch slot `sl`, whose gift's middle is at height `cy`. Returns false when no swing is
 * clear; the gift's own bearing is used then.
 */
export function cutShot(sl: Pick<Slot, 'x' | 'z'>, cy: number, blockers: readonly number[], eye: THREE.Vector3, target: THREE.Vector3): boolean {
  const bearing = Math.atan2(sl.z, sl.x)
  let a = bearing
  let clear = false
  // the bearing first, then 12° either way, then 24°, and so on
  for (let k = 0; k <= STEPS * 2 && !clear; k++) {
    const swing = bearing + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * STEP
    if (cutClear(blockers, sl.x + Math.cos(swing) * CUT_BACK, sl.z + Math.sin(swing) * CUT_BACK, sl.x, sl.z)) {
      a = swing
      clear = true
    }
  }
  target.set(sl.x, cy, sl.z)
  eye.set(sl.x + Math.cos(a) * CUT_BACK, cy + CUT_UP, sl.z + Math.sin(a) * CUT_BACK)
  return clear
}
