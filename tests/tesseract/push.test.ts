/**
 * Pushed books (tesseract.md §3, "Aiming and pushing books"): the book under a key, the slide-tip-fall-topple path
 * as a pure function of time, clear of the room's furniture, the rewind, and the local pool (24 out, 4 pushes a
 * second, one push per book).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { layout } from '../../src/features/tesseract/books.ts'
import { cellCentre, HALF, O, ROWS_LOWER, TILE, WALL_DEPTH } from '../../src/features/tesseract/lattice.ts'
import {
  BLOCKS, bookPose, bookSpec, clearPushes, isOut, LAND, pathTime, pool, PUSH, pushable, pushBook, pushTimes, WALL_FRAME,
  type BookKey, type BookSpec, type WallId,
} from '../../src/features/tesseract/push.ts'

/** Every pushable book on the four walls of a room. */
function books(cell: [number, number, number]): { key: BookKey; spec: BookSpec }[] {
  const out: { key: BookKey; spec: BookSpec }[] = []
  for (const wall of [0, 1, 2, 3] as WallId[])
    for (let tile = 0; tile * TILE < WALL_FRAME[wall].L; tile++)
      layout().forEach((s, row) =>
        s.books.forEach((_, book) => {
          const key: BookKey = { cell, wall, row, tile, book }
          const spec = bookSpec(key)
          if (spec && pushable(key, spec)) out.push({ key, spec })
        }),
      )
  return out
}

/** The 8 corners of the posed book (pocket-local), and each one's inset from its wall's outer face. */
const corners = new Array(8).fill(0).map(() => new THREE.Vector3())
function pose(key: BookKey, spec: BookSpec, s: number) {
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion()
  bookPose(key, spec, pushTimes(spec), s, pos, quat)
  const m = new THREE.Matrix4().compose(pos, quat, new THREE.Vector3(spec.w, spec.h, spec.d))
  let i = 0
  for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) corners[i++].set(x, y, z).applyMatrix4(m)
  return { pos, quat }
}
const c = new THREE.Vector3()
function inset(key: BookKey, p: THREE.Vector3) {
  const f = WALL_FRAME[key.wall]
  cellCentre(key.cell[0], key.cell[1], key.cell[2], c)
  return f.h - ((p.x - c.x) * f.n[0] + (p.z - c.z) * f.n[2])
}
const floorY = (key: BookKey) => cellCentre(key.cell[0], key.cell[1], key.cell[2], c).y - O.y
/** How far along its wall a point is (u, metres from the wall's left edge seen from outside). */
function along(key: BookKey, p: THREE.Vector3) {
  const f = WALL_FRAME[key.wall]
  cellCentre(key.cell[0], key.cell[1], key.cell[2], c)
  return (p.x - c.x) * f.t[0] + (p.z - c.z) * f.t[2] + f.L / 2
}
/** The block (BLOCKS, room frame) the posed book's bounds cross, if any. */
function blockHit(key: BookKey) {
  cellCentre(key.cell[0], key.cell[1], key.cell[2], c)
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity)
  for (const p of corners) {
    lo.min(p)
    hi.max(p)
  }
  const fy = c.y - O.y, e = 1e-6
  return BLOCKS.findIndex(
    (b) => lo.x - c.x < b[1] - e && hi.x - c.x > b[0] + e && lo.y - fy < b[3] - e && hi.y - fy > b[2] + e && lo.z - c.z < b[5] - e && hi.z - c.z > b[4] + e,
  )
}

test('a key names the book books.ts laid out; keys off the wall or the layout name none', () => {
  const L = layout()
  const key: BookKey = { cell: [0, 0, -1], wall: 2, row: 2, tile: 3, book: 4 }
  const s = bookSpec(key)!
  const b = L[2].books[4]
  assert.ok(Math.abs(s.x0 - (3 * TILE + b.x0)) < 1e-9 && Math.abs(s.w - (b.x1 - b.x0)) < 1e-9)
  assert.equal(s.y, L[2].y)
  assert.equal(s.h, b.h)
  assert.ok(s.d >= PUSH.depthMin && s.d <= PUSH.depthMax)
  assert.equal(s.upper, false)
  assert.equal(bookSpec({ ...key, row: 6 })?.upper, true)
  assert.equal(bookSpec({ ...key, book: 999 }), null)
  assert.equal(bookSpec({ ...key, row: 99 }), null)
  assert.equal(bookSpec({ ...key, wall: 0, tile: 4 }), null, 'past the +x wall’s 10.8 m')
})

test('the corner posts, the hearth, home’s door frame and books that would fall into the furniture are not pushable', () => {
  const all = books([0, 0, 0])
  assert.ok(all.length > 1500, `${all.length} books in home`)
  // behind the desk (the front wall, x 2.45…5.35) the lower tier stays; the upper tier lands on the gallery above it
  const desk = all.filter(({ key, spec }) => key.wall === 2 && spec.x1 - 10.4 > 2.45 && spec.x0 - 10.4 < 5.35)
  assert.ok(desk.length > 20 && desk.every(({ spec }) => spec.upper), `${desk.length} behind the desk`)
  for (const { key, spec } of all) {
    const f = WALL_FRAME[key.wall]
    assert.ok(spec.x0 >= WALL_DEPTH && spec.x1 <= f.L - WALL_DEPTH)
    if (key.wall === 3) {
      const xa = f.L / 2 - spec.x1, xb = f.L / 2 - spec.x0
      assert.ok(xb <= -6.95 || xa >= -3.05, 'clear of the hearth')
      assert.ok(spec.y > 2.6 || xb <= -0.87 || xa >= 0.87, 'clear of the door gap')
    }
  }
  // the same slot as home's door, in the room next door, is a book like any other
  const next = books([1, 0, 0]).filter(({ key, spec }) => key.wall === 3 && spec.y < 2.6 && Math.abs(WALL_FRAME[3].L / 2 - (spec.x0 + spec.x1) / 2) < 0.6)
  assert.ok(next.length > 5)
})

test('the path: in its slot at first, out into the room, down to the floor or deck, onto a cover, clear of the furniture', () => {
  for (const { key, spec } of books([0, 0, -1]).filter((_, i) => i % 7 === 0)) {
    const t = pushTimes(spec)
    const at0 = pose(key, spec, 0)
    // in the slot: the spine flush with the room face, standing on its board
    assert.ok(Math.abs(inset(key, at0.pos) - (WALL_DEPTH - spec.d / 2)) < 1e-6)
    assert.ok(Math.abs(at0.pos.y - (floorY(key) + spec.y + spec.h / 2)) < 1e-6)
    const land = floorY(key) + (spec.upper ? LAND.deck : LAND.floor)
    for (let s = 0; s <= t.end + 1e-9; s += 0.01) {
      pose(key, spec, s)
      for (const p of corners) {
        assert.ok(p.y >= land - 1e-6, `below its landing at ${s.toFixed(2)} s`)
        assert.ok(inset(key, p) >= WALL_DEPTH - spec.d - 1e-6, 'never back out through the wall')
        const u = along(key, p)
        assert.ok(u >= WALL_DEPTH - 1e-6 && u <= WALL_FRAME[key.wall].L - WALL_DEPTH + 1e-6, 'off the corner posts')
      }
      assert.equal(blockHit(key), -1, `into the furniture at ${s.toFixed(2)} s`)
    }
    const end = pose(key, spec, t.end)
    const lowest = Math.min(...corners.map((p) => p.y))
    assert.ok(Math.abs(lowest - land) < 1e-6, `resting on its surface (${lowest} vs ${land})`)
    // on a cover: the box's x (through its covers) stands upright, and its height runs along the floor into the room
    const across = new THREE.Vector3(1, 0, 0).applyQuaternion(end.quat)
    assert.ok(Math.abs(across.y) > 0.999)
    const height = new THREE.Vector3(0, 1, 0).applyQuaternion(end.quat)
    const f = WALL_FRAME[key.wall]
    assert.ok(height.x * f.n[0] + height.z * f.n[2] < -0.999)
    const far = Math.max(...corners.map((p) => inset(key, p)))
    assert.ok(far < (spec.upper ? PUSH.deckFront + 1e-6 : 1.6), `${far.toFixed(2)} m in from the outer face`)
  }
})

test('the fall from the highest lower shelf takes the design’s 0.83 s; the slide 0.32 s', () => {
  const key: BookKey = { cell: [0, 0, 0], wall: 0, row: ROWS_LOWER.length - 1, tile: 1, book: 2 }
  const t = pushTimes(bookSpec(key)!)
  assert.equal(t.slideEnd, 0.32)
  assert.ok(Math.abs(t.fallEnd - t.slideEnd - 0.834) < 0.01, `${(t.fallEnd - t.slideEnd).toFixed(3)} s`)
})

test('the rewind runs the path backward in 1.4 s, from wherever the book was', () => {
  const spec = bookSpec({ cell: [0, 0, 0], wall: 2, row: 3, tile: 2, book: 3 })!
  const t = pushTimes(spec)
  assert.equal(pathTime(t, 5, PUSH.rest), t.end)
  assert.equal(pathTime(t, PUSH.rest, PUSH.rest), t.end)
  let last = Infinity
  for (let x = PUSH.rest; x < PUSH.rest + PUSH.rewindT; x += 0.05) {
    const s = pathTime(t, x, PUSH.rest)
    assert.ok(s <= last + 1e-9)
    last = s
  }
  assert.equal(pathTime(t, PUSH.rest + PUSH.rewindT + 1e-6, PUSH.rest), -1)
  // an early rewind mid-fall starts from there, with no jump
  const early = 0.5
  assert.ok(Math.abs(pathTime(t, early - 1e-6, early) - pathTime(t, early + 1e-6, early)) < 1e-4)
})

test('the pool: one push per book, 4 a second, 24 out at most, the oldest home first, free again after the rewind', () => {
  clearPushes()
  const keys = books([0, 0, -1]).filter((_, i) => i % 11 === 0).slice(0, 30).map((b) => b.key)
  assert.equal(pushBook(keys[0], 100), 'pushed')
  assert.ok(isOut(keys[0]))
  assert.equal(pushBook(keys[0], 101), 'out')
  assert.equal(pushBook(keys[1], 100.1), 'cooldown')
  let now = 100.3
  for (let i = 1; i < 30; i++, now += 0.3) assert.equal(pushBook(keys[i], now), 'pushed')
  const outNow = pool.filter((e) => e && now - e.t0 < e.rewindAt)
  assert.ok(outNow.length <= PUSH.out, `${outNow.length} out`)
  // the first books were sent home early, oldest first
  const early = pool.filter((e) => e && e.rewindAt < PUSH.rest).map((e) => e!.t0)
  assert.deepEqual(early, [...early].sort((a, b) => a - b))
  // a book behind the hearth (x −5 is u 15.4 on the back wall: tile 4, 2.6 m in)
  const behind = layout()[1].books.findIndex((b) => b.x0 > 2.3 && b.x1 < 2.9)
  assert.equal(pushBook({ cell: [0, 0, 0], wall: 3, row: 1, tile: 4, book: behind }, now + 1), 'none', 'the hearth')
  // everything home after the last rewind
  assert.equal(pushBook(keys[29], now + PUSH.rest + PUSH.rewindT + 1), 'pushed', 'free again')
  clearPushes()
  assert.ok(pool.every((e) => e === null))
  assert.ok(HALF.x > 0)
})
