/**
 * The thread home (tesseract.md §3, "The Ariadne thread"). The space between rooms is three families of slabs, the
 * gaps along x, y and z, so any point reaches home's door gap in at most 4 straight segments that touch no room:
 * 1. in the home slab (the z-gap behind home's back wall), straight to the door's approach, then into the gap;
 * 2. otherwise, in an x-gap or a y-gap, along z into the home slab, then 1;
 * 3. otherwise (some other z-gap), along x to the nearest x-gap's centre, then along z, then 1.
 * Written every frame into a fixed buffer (no allocation), each corner cut by two points. Pure, so the tests use it.
 */
import * as THREE from 'three'
import { GAP, HALF, O, PERIOD } from './lattice'

export const THREAD = {
  /** The home slab: between home's back wall and the front walls of the rooms behind it (−18.6 to −13.4). */
  slab0: O.z - PERIOD.z + HALF.z,
  slab1: O.z - HALF.z,
  /** The line along the home slab that paths from elsewhere join (the design's z = −16). */
  z: -16.0,
  /** The height paths run in to the door, and where the last, straight segment starts and ends. */
  y: 1.3,
  approach: -14.4,
  end: GAP.z0,
  /** The start, from the eye: below it, and ahead of it along the look's heading. */
  below: 0.6,
  ahead: 0.8,
  /** How far back along each segment a corner is cut (at most half the segment). */
  corner: 0.9,
  color: '#ff8a5a',
  /** Brightness in the home slab, and beyond it. */
  home: 0.9,
  away: 1.6,
  /** Points in the buffer: the start, two for each of up to three corners, the end. */
  points: 8,
}

/** Whether v lies in a gap between rooms along one axis. */
const gapOn = (v: number, o: number, p: number, half: number) => Math.abs(v - o - Math.round((v - o) / p) * p) > half
export const inXGap = (p: THREE.Vector3) => gapOn(p.x, O.x, PERIOD.x, HALF.x)
export const inYGap = (p: THREE.Vector3) => gapOn(p.y, O.y, PERIOD.y, HALF.y)
export const inZGap = (p: THREE.Vector3) => gapOn(p.z, O.z, PERIOD.z, HALF.z)
export const inHomeSlab = (p: THREE.Vector3) => p.z >= THREAD.slab0 && p.z <= THREAD.slab1

const path = Array.from({ length: 5 }, () => new THREE.Vector3())
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()

/**
 * The thread from an eye (pocket-local) looking along `yaw`, written as THREAD.points points (x, y, z) into `out`;
 * points past the path's end repeat it. The eye picks the rule (it's always in a gap); the line starts below and
 * ahead of it. Returns whether the eye is in the home slab (the thread is dimmer there).
 */
export function threadPath(eye: THREE.Vector3, yaw: number, out: Float32Array): boolean {
  const T = THREAD
  let n = 0
  path[n++].set(eye.x - Math.sin(yaw) * T.ahead, eye.y - T.below, eye.z - Math.cos(yaw) * T.ahead)
  const home = inHomeSlab(eye)
  if (!home) {
    if (!inXGap(eye) && !inYGap(eye) && inZGap(eye)) {
      // rule 3: along x to the nearest x-gap's centre first
      const xc = O.x + (Math.floor((eye.x - O.x) / PERIOD.x) + 0.5) * PERIOD.x
      path[n++].set(xc, eye.y, eye.z)
      path[n++].set(xc, eye.y, T.z)
    } else path[n++].set(eye.x, eye.y, T.z)
  }
  // rule 1, from the last point (in the home slab now): to the approach unless already past it, then into the gap
  if (path[n - 1].z < T.approach) path[n++].set(0, T.y, T.approach)
  path[n++].set(0, T.y, T.end)
  // cut each corner with two points
  let k = 0
  const put = (v: THREE.Vector3) => {
    out[k++] = v.x
    out[k++] = v.y
    out[k++] = v.z
  }
  put(path[0])
  for (let i = 1; i < n - 1; i++) {
    const p = path[i], inLen = p.distanceTo(path[i - 1]), outLen = p.distanceTo(path[i + 1])
    const r = Math.min(T.corner, inLen / 2, outLen / 2)
    put(_a.subVectors(path[i - 1], p).setLength(r || 0).add(p))
    put(_b.subVectors(path[i + 1], p).setLength(r || 0).add(p))
  }
  put(path[n - 1])
  while (k < T.points * 3) {
    out[k] = out[k - 3]
    k++
  }
  return home
}

/** The polyline's length (for the tests: the path never doubles back far). */
export function threadLength(pts: Float32Array): number {
  let L = 0
  for (let i = 3; i < pts.length; i += 3) L += Math.hypot(pts[i] - pts[i - 3], pts[i + 1] - pts[i - 2], pts[i + 2] - pts[i - 1])
  return L
}
