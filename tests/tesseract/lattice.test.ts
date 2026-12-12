/**
 * The lattice (tesseract.md §4–5): the rooms are the reading room's size, home's door gap is the real door's, the cell
 * maths agree with each other, and the geometry fits the pocket's budget (≤ 300k tris inside, tesseract-notes).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { READING_ROOM, SECRET } from '../../src/world/sectors/library/poi.ts'
import { cellBelow, cellCentre, cellHash, cellNear, cellOffset, GAP, HALF, O, WALL_DEPTH } from '../../src/features/tesseract/lattice.ts'
import { FAR, latticeGeometry, stringSegments, trisOf, WALLS, wallPoint } from '../../src/features/tesseract/geometry.ts'
import { THREAD } from '../../src/features/tesseract/thread.ts'

test('a room is the reading room: its outer faces on the room’s walls, its bookcases 0.5 m deep', () => {
  const IN = READING_ROOM.IN
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`)
  near(O.x + HALF.x, IN.x)
  near(O.x - HALF.x, -IN.x)
  near(O.z - HALF.z, IN.z0)
  near(O.z + HALF.z, IN.z1)
})

test('home’s door gap is the real secret door', () => {
  assert.equal(GAP.half, SECRET.half)
  assert.equal(GAP.y1, SECRET.h)
  assert.equal(GAP.z1, SECRET.front)
  assert.equal(O.z - HALF.z, SECRET.back)
  assert.equal(SECRET.back + WALL_DEPTH, SECRET.front)
  assert.ok(GAP.z0 < SECRET.back, 'the gap starts outside the wall')
})

test('the cell maths agree', () => {
  const c = new THREE.Vector3(), off = new THREE.Vector3()
  for (const [i, j, k] of [[0, 0, 0], [2, -3, 1], [-4, 6, -5]]) {
    cellCentre(i, j, k, c)
    assert.deepEqual([cellNear(c.x, 0), cellNear(c.y, 1), cellNear(c.z, 2)], [i, j, k])
    assert.deepEqual([cellBelow(c.x + 0.1, 0), cellBelow(c.y + 0.1, 1), cellBelow(c.z + 0.1, 2)], [i, j, k])
    cellOffset(c, off)
    assert.ok(off.distanceTo(new THREE.Vector3(i, j, k)) < 1e-9)
  }
  const seen = new Set<number>()
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) seen.add(cellHash(i, j, k))
  assert.equal(seen.size, 343, 'no collisions near home')
})

test('the walls face out, and u runs left to right as seen from outside', () => {
  const p = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3()
  for (const w of WALLS) {
    wallPoint(w, 0, 0, 0, p)
    wallPoint(w, 1, 0, 0, q)
    n.set(w.n[0], w.n[1], w.n[2])
    // facing the wall from outside (looking along −n), right is (−n) × up
    const right = n.clone().negate().cross(new THREE.Vector3(0, 1, 0))
    assert.ok(q.sub(p).dot(right) > 0.99)
    assert.ok(Math.abs(wallPoint(w, w.L / 2, 0, 0, p).dot(n) - w.h) < 1e-9)
  }
})

test('the lattice fits the budget: ≤ 300k tris inside with room to spare, 1.5 MB of strings at most', () => {
  const g = latticeGeometry()
  const B = FAR.high
  const cells = (2 * B.i + 1) * (2 * B.j + 1) * (2 * B.k + 1)
  const near = 27 * (trisOf(g.walls) + trisOf(g.solid) + trisOf(g.glow))
  const home = trisOf(g.homeWalls) + trisOf(g.homeSolid) + trisOf(g.homeGlow)
  const far = cells * (trisOf(g.farWalls) + trisOf(g.farSlabs))
  const segs = stringSegments(B).length / 6
  const lines = (segs + THREAD.points - 1) * 6
  const total = near + home + far + lines
  assert.equal(cells, 3927)
  assert.equal(trisOf(g.farWalls) + trisOf(g.farSlabs), 12, 'the far tier: 12 tris a cell')
  assert.ok(trisOf(g.solid) + trisOf(g.glow) < 3500, `a near room: ${trisOf(g.solid)} + ${trisOf(g.glow)}`)
  assert.ok(total < 240_000, `${total} tris: near ${near}, home ${home}, far ${far}, lines ${lines}`)
  assert.ok(segs * 24 < 1.5e6)
  const low = FAR.low
  assert.ok(stringSegments(low).length < stringSegments(B).length)
})
