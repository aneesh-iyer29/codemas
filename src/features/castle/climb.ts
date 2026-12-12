/**
 * The pillar line's extras (build-castle.md P1) as pure logic, fed by World.tsx's one frame hook within 60 m of the
 * hall:
 * - which pillar top the player stands on, which the frost hint points on from;
 * - a landing on a top, for the chime;
 * - the peak moment on the tallest, at most once every 30 s.
 * Castle-local metres, heights above the hall's floor (hall.ts).
 */
import { PILE, pileToCastle, pillarCol, PILLARS, type V3 } from '../../world/sectors/castle/hall'

/** The peak moment's shortest repeat (s). */
export const PEAK_GAP = 30
/** P6, the tallest. */
export const PEAK = PILLARS.length - 1

/** Each top: centre, collider radius, height. */
const TOPS = PILLARS.map((p, i) => ({ x: p.x, z: p.z, ...pillarCol(i) }))
/** How far past a top's collider edge the feet still count as on it: the capsule (0.38 m) rides the rim. */
const RIM = 0.45

/** The pillar whose top the feet stand on (its index), or −1. */
export function onPillar(f: V3): number {
  for (let i = 0; i < TOPS.length; i++) {
    const t = TOPS[i]
    if ((f[0] - t.x) ** 2 + (f[2] - t.z) ** 2 < (t.r + RIM) ** 2 && Math.abs(f[1] - t.top) < 0.3) return i
  }
  return -1
}

/**
 * Where the frost hint runs from pillar `i`'s top (castle-local, 0.25 m over it): to the next pillar's top, and from
 * P6 down to the hole's middle, the way a walk off it goes.
 */
export function hintEnds(i: number, a: V3, b: V3): void {
  const t = TOPS[i]
  a[0] = t.x
  a[1] = t.top + 0.25
  a[2] = t.z
  if (i < PEAK) {
    const n = TOPS[i + 1]
    b[0] = n.x
    b[1] = n.top + 0.25
    b[2] = n.z
  } else pileToCastle(0, PILE.holeY + 0.8, PILE.ZF, b)
}

export type ClimbEvents = {
  /** the top stood on now (−1: none) */
  on: number
  /** the top just landed on (−1: none) */
  landed: number
  /** the peak moment fires */
  peak: boolean
}

/** Follows the player up the line. Call `step` every frame with the feet, grounded and a clock in seconds. */
export class ClimbWatch {
  private on = -1
  private grounded = true
  private lastPeak = -Infinity

  /** Forgets the motion so far (asleep, out of range); the peak's 30 s stand. */
  reset(): void {
    this.on = -1
    this.grounded = true
  }

  step(f: V3, grounded: boolean, now: number, out: ClimbEvents): ClimbEvents {
    const on = grounded ? onPillar(f) : -1
    out.on = on
    out.landed = grounded && !this.grounded && on >= 0 ? on : -1
    out.peak = on === PEAK && this.on !== PEAK && now - this.lastPeak >= PEAK_GAP
    if (out.peak) this.lastPeak = now
    this.on = on
    this.grounded = grounded
    return out
  }
}
