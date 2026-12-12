/**
 * The thread home (tesseract.md §3, "The Ariadne thread"): from anywhere you can float, a path of at most 4 straight
 * segments (each corner cut by two points) that ends in home's door gap and touches no room on the way.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { FLOAT } from '../../src/features/tesseract/float.ts'
import { cellCentre, GAP, HALF, O, PERIOD } from '../../src/features/tesseract/lattice.ts'
import { inHomeSlab, THREAD, threadLength, threadPath } from '../../src/features/tesseract/thread.ts'

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), s | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const _c = new THREE.Vector3()
/** How far p is inside the nearest room (positive inside, by the shallowest face). */
function depthIn(p: THREE.Vector3): number {
  cellCentre(Math.round((p.x - O.x) / PERIOD.x), Math.round((p.y - O.y) / PERIOD.y), Math.round((p.z - O.z) / PERIOD.z), _c)
  return Math.min(HALF.x - Math.abs(p.x - _c.x), HALF.y - Math.abs(p.y - _c.y), HALF.z - Math.abs(p.z - _c.z))
}
function hitsRoom(a: THREE.Vector3, b: THREE.Vector3): boolean {
  const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.05)), p = new THREE.Vector3()
  for (let i = 0; i <= n; i++) if (depthIn(p.lerpVectors(a, b, i / n)) > 0.01) return true
  return false
}
const point = (pts: Float32Array, i: number) => new THREE.Vector3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2])

test('from 4,000 places you can float, the thread reaches the door gap and touches no room', () => {
  const r = rng(7), pts = new Float32Array(THREAD.points * 3), eye = new THREE.Vector3()
  let tried = 0, home = 0
  while (tried < 4000) {
    eye.set((r() - 0.5) * 9 * PERIOD.x, (r() - 0.5) * 9 * PERIOD.y, (r() - 0.5) * 9 * PERIOD.z).add(O)
    if (depthIn(eye) > -FLOAT.radius) continue // the float keeps the eye this far out of every room
    tried++
    const yaw = (r() - 0.5) * 2 * Math.PI
    const dim = threadPath(eye, yaw, pts)
    assert.equal(dim, inHomeSlab(eye))
    if (dim) home++
    const end = point(pts, THREAD.points - 1)
    assert.ok(end.distanceTo(new THREE.Vector3(0, THREAD.y, GAP.z0)) < 1e-6, 'ends at the gap’s mouth')
    // the first segment leaves from in front of the eye, which may be inside a wall you face; the rest are clear
    for (let i = 1; i < THREAD.points - 1; i++) {
      const a = point(pts, i), b = point(pts, i + 1)
      assert.ok(!hitsRoom(a, b), `segment ${i} from ${eye.toArray().map((v) => v.toFixed(2))}`)
    }
    const straight = eye.distanceTo(end)
    assert.ok(threadLength(pts) < 2 * straight + 2 * PERIOD.x, 'no long detours')
  }
  assert.ok(home > 100, `${home} in the home slab`)
})

test('three cases by hand: in front of the door, the shaft above home, and the gap beside it', () => {
  const pts = new Float32Array(THREAD.points * 3)
  // facing the door from 1.4 m: one straight segment into the gap
  threadPath(new THREE.Vector3(0, 1.5, -15), Math.PI, pts)
  assert.deepEqual(point(pts, 0).toArray().map((v) => +v.toFixed(3) + 0), [0, 0.9, -14.2])
  assert.ok(point(pts, 1).distanceTo(new THREE.Vector3(0, THREAD.y, GAP.z0)) < 1e-6)
  // above home: along z into the home slab, then down to the approach and in
  const above = threadPath(new THREE.Vector3(0, 10, -8), 0, pts)
  assert.equal(above, false)
  assert.ok([1, 2, 3, 4].some((i) => Math.abs(pts[i * 3 + 2] - THREAD.z) < THREAD.corner + 1e-6))
  // the z-gap in front of home: out along x to the x-gap's centre first
  threadPath(new THREE.Vector3(2, 2, 0), 0, pts)
  assert.ok(Math.abs(pts[3] - (O.x + PERIOD.x / 2)) < THREAD.corner + 1e-6, `x ${pts[3]}`)
})

test('no allocation: the same buffer, and points past the end repeat it', () => {
  const pts = new Float32Array(THREAD.points * 3)
  threadPath(new THREE.Vector3(0, 1.5, -15), Math.PI, pts)
  for (let i = 2; i < THREAD.points; i++) assert.deepEqual(point(pts, i).toArray(), point(pts, 1).toArray())
})
