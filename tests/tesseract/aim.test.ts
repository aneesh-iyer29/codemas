/**
 * The aim (tesseract.md §3): a ray from the eye finds the book it points at on the nearest wall within 2.6 m, never a
 * floor or ceiling, never home's door gap or a book that's out, and on touch forgives a near miss within 0.06 rad.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { AIM, aimBook, newAimTarget, tapDir, viewDir } from '../../src/features/tesseract/aim.ts'
import { layout } from '../../src/features/tesseract/books.ts'
import { cellCentre, HALF, O, TILE } from '../../src/features/tesseract/lattice.ts'
import { bookSpec, clearPushes, keyId, pushable, pushBook, WALL_FRAME, type BookKey, type WallId } from '../../src/features/tesseract/push.ts'

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), s | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const c = new THREE.Vector3()
/** A point on wall `wall` of a room at along-wall u, height v above its floor, `out` metres outside its outer face. */
function wallPoint(cell: [number, number, number], wall: WallId, u: number, v: number, out: number, p = new THREE.Vector3()) {
  const f = WALL_FRAME[wall]
  cellCentre(cell[0], cell[1], cell[2], c)
  return p.set(c.x + f.n[0] * (f.h + out) + f.t[0] * (u - f.L / 2), c.y - O.y + v, c.z + f.n[2] * (f.h + out) + f.t[2] * (u - f.L / 2))
}
const inward = (wall: WallId) => new THREE.Vector3(-WALL_FRAME[wall].n[0], 0, -WALL_FRAME[wall].n[2])

test('aimed straight at 3,000 books from 0.8–2.4 m outside their walls, the aim names each one', () => {
  const r = rng(11), t = newAimTarget()
  let tried = 0
  while (tried < 3000) {
    const cell: [number, number, number] = [Math.floor(r() * 5) - 2, Math.floor(r() * 5) - 2, Math.floor(r() * 5) - 2]
    const wall = Math.floor(r() * 4) as WallId
    const row = Math.floor(r() * layout().length)
    const tile = Math.floor(r() * Math.floor(WALL_FRAME[wall].L / TILE))
    const book = Math.floor(r() * layout()[row].books.length)
    const key: BookKey = { cell, wall, row, tile, book }
    const spec = bookSpec(key)
    if (!spec || !pushable(key, spec)) continue
    tried++
    const u = spec.x0 + (0.2 + 0.6 * r()) * spec.w, v = spec.y + (0.15 + 0.7 * r()) * spec.h
    const eye = wallPoint(cell, wall, u, v, 0.8 + 1.6 * r())
    assert.ok(aimBook(eye, inward(wall), t), `missed ${keyId(key)}`)
    assert.equal(keyId(t.key), keyId(key))
    assert.ok(t.dist >= 0.8 - 1e-9 && t.dist <= AIM.reach)
  }
})

test('nothing past 2.6 m, nothing in a gap above a book, nothing on a floor or ceiling, nothing in home’s door gap', () => {
  const t = newAimTarget()
  const key: BookKey = { cell: [0, 0, -1], wall: 2, row: 1, tile: 2, book: 0 }
  let spec = bookSpec(key)!
  // a book with room above it on its shelf
  const s = layout()[1]
  const book = s.books.findIndex((b) => s.room - b.h > 0.08)
  key.book = book
  spec = bookSpec(key)!
  const u = (spec.x0 + spec.x1) / 2
  assert.ok(aimBook(wallPoint(key.cell, 2, u, spec.y + spec.h / 2, 2.4), inward(2), t))
  assert.ok(!aimBook(wallPoint(key.cell, 2, u, spec.y + spec.h / 2, 2.7), inward(2), t), 'out of reach')
  assert.ok(!aimBook(wallPoint(key.cell, 2, u, spec.y + spec.h + 0.04, 1.5), inward(2), t), 'the gap above it')
  // looking straight up at the room above from the y-gap, and down at the one below
  cellCentre(0, 0, 0, c)
  assert.ok(!aimBook(new THREE.Vector3(c.x, c.y + HALF.y + 1.5, c.z), new THREE.Vector3(0, -1, 0), t), 'a roof')
  assert.ok(!aimBook(new THREE.Vector3(c.x, c.y + HALF.y + 1.5, c.z), new THREE.Vector3(0, 1, 0), t), 'a floor’s underside')
  // home's door gap from 1.5 m behind it, and the same place on the next room's back wall
  assert.ok(!aimBook(new THREE.Vector3(0, 1.3, O.z - HALF.z - 1.5), new THREE.Vector3(0, 0, 1), t), 'the door gap')
})

test('a book that’s out is a hole: the aim passes over it', () => {
  clearPushes()
  const t = newAimTarget()
  const key: BookKey = { cell: [0, 0, -1], wall: 2, row: 2, tile: 3, book: 5 }
  const spec = bookSpec(key)!
  const eye = wallPoint(key.cell, 2, (spec.x0 + spec.x1) / 2, spec.y + spec.h / 2, 1.2)
  assert.ok(aimBook(eye, inward(2), t))
  assert.equal(pushBook(key, 10), 'pushed')
  assert.ok(!aimBook(eye, inward(2), t))
  clearPushes()
})

test('on touch a near miss within 0.06 rad finds the book; with a mouse it doesn’t', () => {
  const t = newAimTarget()
  const s = layout()[2]
  const book = s.books.findIndex((b) => s.room - b.h > 0.1)
  const key: BookKey = { cell: [1, 0, 0], wall: 0, row: 2, tile: 1, book }
  const spec = bookSpec(key)!
  // 3 cm over the book's top, 1.5 m out: 0.02 rad above it
  const eye = wallPoint(key.cell, 0, (spec.x0 + spec.x1) / 2, spec.y + spec.h + 0.03, 1.5)
  assert.ok(!aimBook(eye, inward(0), t))
  assert.ok(aimBook(eye, inward(0), t, AIM.cone))
  assert.equal(keyId(t.key), keyId(key))
})

test('the view and tap directions agree: the screen’s centre is straight ahead, its right edge at the fov’s width', () => {
  const a = new THREE.Vector3(), b = new THREE.Vector3()
  viewDir(0.7, -0.3, a)
  tapDir(640, 360, 1280, 720, 0.7, -0.3, 72, b)
  assert.ok(a.distanceTo(b) < 1e-9)
  tapDir(1280, 360, 1280, 720, 0, 0, 72, b)
  const half = Math.atan(Math.tan((36 * Math.PI) / 180) * (1280 / 720))
  assert.ok(Math.abs(Math.atan2(b.x, -b.z) - half) < 1e-9)
  viewDir(Math.PI, 0, a)
  assert.ok(a.distanceTo(new THREE.Vector3(0, 0, 1)) < 1e-9, 'yaw π looks along +z')
})
