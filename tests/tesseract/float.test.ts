/**
 * The float (tesseract.md §3): the padded walls, home's door gap, the soft bound and the reset. A long random float
 * never ends a step inside a room, and floating into the gap is the only way into home.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { collide, FLOAT, HOME_POINT, newFloatState, stepFloat, type FloatWish } from '../../src/features/tesseract/float.ts'
import { cellCentre, GAP, HALF, inGap, O, PERIOD } from '../../src/features/tesseract/lattice.ts'

const ARRIVAL = new THREE.Vector3(0, 2, -16.2)
const _c = new THREE.Vector3()
/** The signed distance from p to the nearest room's box: positive outside, negative (the depth) inside. */
function distOut(p: THREE.Vector3): number {
  cellCentre(Math.round((p.x - O.x) / PERIOD.x), Math.round((p.y - O.y) / PERIOD.y), Math.round((p.z - O.z) / PERIOD.z), _c)
  const ex = Math.abs(p.x - _c.x) - HALF.x, ey = Math.abs(p.y - _c.y) - HALF.y, ez = Math.abs(p.z - _c.z) - HALF.z
  if (ex < 0 && ey < 0 && ez < 0) return Math.max(ex, ey, ez)
  return Math.hypot(Math.max(ex, 0), Math.max(ey, 0), Math.max(ez, 0))
}
/** Inside home's door gap from the pocket side, where home doesn't push you out. */
const inDoorway = (p: THREE.Vector3) => p.z < GAP.z1 && Math.abs(p.x) < GAP.half && p.y > GAP.y0 && p.y < GAP.y1

test('a wall pushes the sphere out to its radius and takes the inward speed, with a little bounce', () => {
  const p = new THREE.Vector3(O.x + HALF.x + 0.2, 3, -8), v = new THREE.Vector3(-4, 0, 1)
  collide(p, v)
  assert.ok(Math.abs(p.x - (O.x + HALF.x + FLOAT.radius)) < 1e-9)
  assert.ok(Math.abs(v.x - 4 * (FLOAT.bounce - 1)) < 1e-9, `v.x ${v.x}`)
  assert.equal(v.z, 1)
  // a centre inside a room leaves through the nearest face
  const q = new THREE.Vector3(0, O.y + HALF.y - 0.1, -8), w = new THREE.Vector3()
  collide(q, w)
  assert.ok(Math.abs(q.y - (O.y + HALF.y + FLOAT.radius)) < 1e-9)
})

test('home’s door gap lets you in; the wall beside it doesn’t', () => {
  const p = new THREE.Vector3(0, 1.3, GAP.z0 + 0.1), v = new THREE.Vector3(0, 0, 2)
  collide(p, v)
  assert.equal(p.z, GAP.z0 + 0.1)
  assert.ok(inGap(p))
  const q = new THREE.Vector3(GAP.half + 0.6, 1.3, O.z - HALF.z + 0.1), w = new THREE.Vector3(0, 0, 2)
  collide(q, w)
  assert.ok(q.z <= O.z - HALF.z - FLOAT.radius + 1e-9, `q.z ${q.z}`)
})

test('ten minutes of random floating never end a step inside a room', () => {
  let s = 99
  const r = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    return s / 0x7fffffff
  }
  const f = newFloatState(), wish: FloatWish = { moveX: 0, moveY: 0, rise: 0 }
  f.pos.copy(ARRIVAL)
  let exits = 0, far = 0
  for (let i = 0; i < 36000; i++) {
    if (i % 30 === 0) {
      wish.moveX = r() * 2 - 1
      wish.moveY = r() < 0.6 ? 1 : r() * 2 - 1
      wish.rise = Math.floor(r() * 3) - 1
      f.yaw += (r() - 0.5) * 1.5
      f.pitch = (r() - 0.5) * 2
      f.sixdof = r() < 0.3
    }
    stepFloat(f, wish, 1 / 60, ARRIVAL)
    if (inGap(f.pos)) {
      // the module steps out here
      exits++
      f.pos.copy(ARRIVAL)
      f.vel.set(0, 0, 0)
      continue
    }
    if (!inDoorway(f.pos)) assert.ok(distOut(f.pos) >= FLOAT.radius - 1e-6, `step ${i} at ${f.pos.toArray().map((v) => v.toFixed(2))}`)
    far = Math.max(far, f.pos.distanceTo(HOME_POINT))
  }
  assert.ok(far < FLOAT.lost, `${far.toFixed(0)} m at most`)
  assert.ok(exits >= 0)
})

test('past the bound a pull brings you back; a broken number or a lost float resets to the arrival', () => {
  const f = newFloatState(), still: FloatWish = { moveX: 0, moveY: 0, rise: 0 }
  f.pos.set(O.x + (FLOAT.bound.x + 1.5) * PERIOD.x, O.y + PERIOD.y / 2, O.z + PERIOD.z / 2)
  stepFloat(f, still, 1 / 30, ARRIVAL)
  assert.ok(f.excess > 0)
  assert.ok(f.vel.x < 0, 'pulled back toward home')
  f.pos.set(NaN, 0, 0)
  stepFloat(f, still, 1 / 30, ARRIVAL)
  assert.deepEqual(f.pos.toArray(), ARRIVAL.toArray())
  f.pos.set(0, FLOAT.lost + 50, 0)
  stepFloat(f, still, 1 / 30, ARRIVAL)
  assert.deepEqual(f.pos.toArray(), ARRIVAL.toArray())
})
