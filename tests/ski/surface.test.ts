/**
 * The ski surface sits on the visible snow (build-ski verification 3): its heights match a ground mesh built the
 * way Ground.tsx builds it (PlaneGeometry, rotated flat, float32 heights from groundHeight) within 2 cm, and its
 * smooth normals lean the same way as the mesh's facets on the runs and the lane. sampleDrawn, which draws other
 * skiers' skis, gives the ride's height and the drawn facet's own normal.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { PLAY_RADIUS } from '../../src/lib/config.ts'
import { groundHeight } from '../../src/world/shape.ts'
import { meshCell, meshHeight, sampleDrawn, sampleSurface, setPatches } from '../../src/features/ski/surface.ts'
import { KICKER, kickerAt, parkKickers } from '../../src/world/sectors/ski/kickers.ts'

const SIZE = 2 * (PLAY_RADIUS + 320), SEG = 440

/** The mesh's height at (x, z): find the triangle of the index buffer under the point and interpolate it. */
function meshAt(g: THREE.PlaneGeometry, x: number, z: number) {
  const pos = g.attributes.position as THREE.BufferAttribute
  const index = g.index!
  const cell = SIZE / SEG
  const ix = Math.floor((x + SIZE / 2) / cell), iz = Math.floor((z + SIZE / 2) / cell)
  const tri = (ix + iz * SEG) * 6 // two triangles per cell, in PlaneGeometry's order
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), bary = new THREE.Vector3()
  const p = new THREE.Vector3(x, 0, z)
  for (const k of [0, 3]) {
    a.fromBufferAttribute(pos, index.getX(tri + k))
    b.fromBufferAttribute(pos, index.getX(tri + k + 1))
    c.fromBufferAttribute(pos, index.getX(tri + k + 2))
    const A = new THREE.Vector3(a.x, 0, a.z), B = new THREE.Vector3(b.x, 0, b.z), Cc = new THREE.Vector3(c.x, 0, c.z)
    THREE.Triangle.getBarycoord(p, A, B, Cc, bary)
    if (bary.x >= -1e-6 && bary.y >= -1e-6 && bary.z >= -1e-6) return a.y * bary.x + b.y * bary.y + c.y * bary.z
  }
  throw new Error(`no triangle under ${x}, ${z}`)
}

/** The facet's unit normal at (x, z), from the index buffer's triangle under the point. */
function facetAt(g: THREE.PlaneGeometry, x: number, z: number) {
  const pos = g.attributes.position as THREE.BufferAttribute
  const index = g.index!
  const cell = SIZE / SEG
  const ix = Math.floor((x + SIZE / 2) / cell), iz = Math.floor((z + SIZE / 2) / cell)
  const tri = (ix + iz * SEG) * 6
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), bary = new THREE.Vector3()
  const p = new THREE.Vector3(x, 0, z)
  for (const k of [0, 3]) {
    a.fromBufferAttribute(pos, index.getX(tri + k))
    b.fromBufferAttribute(pos, index.getX(tri + k + 1))
    c.fromBufferAttribute(pos, index.getX(tri + k + 2))
    THREE.Triangle.getBarycoord(p, new THREE.Vector3(a.x, 0, a.z), new THREE.Vector3(b.x, 0, b.z), new THREE.Vector3(c.x, 0, c.z), bary)
    if (bary.x >= -1e-6 && bary.y >= -1e-6 && bary.z >= -1e-6) {
      const n = new THREE.Triangle(a, b, c).getNormal(new THREE.Vector3())
      return n.y < 0 ? n.negate() : n
    }
  }
  throw new Error(`no triangle under ${x}, ${z}`)
}

/** The ground mesh as Ground.tsx builds it, with heights only where we test (the ski sector). */
let ground: THREE.PlaneGeometry | null = null
function mesh() {
  if (ground) return ground
  const g = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG)
  g.rotateX(-Math.PI / 2)
  const xyz = (g.attributes.position as THREE.BufferAttribute).array as Float32Array
  for (let j = 0; j < xyz.length; j += 3) {
    const x = xyz[j], z = xyz[j + 2]
    if (x > 60 && x < 580 && z > -140 && z < 160) xyz[j + 1] = groundHeight(x, z)
  }
  return (ground = g)
}

test('the ski surface matches the ground mesh', () => {
  const g = mesh()
  let worst = 0
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 4000; i++) {
    const x = 90 + rnd() * 470, z = -110 + rnd() * 240
    worst = Math.max(worst, Math.abs(meshAt(g, x, z) - meshHeight(x, z)))
  }
  assert.ok(worst < 0.02, `worst height difference ${worst.toFixed(4)} m`)

  // the smooth normal leans the same way as the facet under it (within 12°) on the runs and the lane
  const s = { h: 0, nx: 0, ny: 1, nz: 0 }
  let bad = 0
  for (let i = 0; i < 2000; i++) {
    const x = 104 + rnd() * 440, z = -60 + rnd() * 120
    sampleSurface(x, z, s)
    const e = 0.5
    const gx = (meshHeight(x + e, z) - meshHeight(x - e, z)) / (2 * e), gz = (meshHeight(x, z + e) - meshHeight(x, z - e)) / (2 * e)
    const f = new THREE.Vector3(-gx, 1, -gz).normalize()
    if (f.angleTo(new THREE.Vector3(s.nx, s.ny, s.nz)) > (12 * Math.PI) / 180) bad++
  }
  assert.ok(bad < 40, `${bad} of 2000 normals lean more than 12° off their facet`)
})

test("sampleDrawn, for drawing other skiers' skis: the ride's height, the drawn facet's normal, kickers and patches as the ride", () => {
  const g = mesh()
  const k = meshCell()
  const d = { h: 0, nx: 0, ny: 1, nz: 0 }, s = { h: 0, nx: 0, ny: 1, nz: 0 }
  const kick = { h: 0, gx: 0, gz: 0 }
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  // one cell kept for a walk across the sector: it follows the point
  let x = 100, z = -100
  let worst = 0
  for (let i = 0; i < 3000; i++) {
    x = Math.min(560, Math.max(90, x + (rnd() - 0.45) * 6))
    z = Math.min(130, Math.max(-110, z + (rnd() - 0.4) * 6))
    sampleDrawn(x, z, k, d)
    sampleSurface(x, z, s)
    if (d.h !== s.h) assert.fail(`at (${x.toFixed(2)}, ${z.toFixed(2)}) the height ${d.h} is not the ride's ${s.h}`)
    if (kickerAt(x, z, kick)) continue // a kicker's own slope (below)
    worst = Math.max(worst, facetAt(g, x, z).angleTo(new THREE.Vector3(d.nx, d.ny, d.nz)))
  }
  assert.ok(worst < 1e-4, `the normal is ${((worst * 180) / Math.PI).toFixed(4)}° off its facet`)

  // on a kicker and on a patch, exactly what the ride uses
  for (const kk of parkKickers()) {
    for (const [u, w] of [[0, -4], [1.5, -1], [-2, 0.5], [0, 5]]) {
      const px = kk.x + u * kk.c + w * kk.s, pz = kk.z - u * kk.s + w * kk.c
      assert.ok(w > KICKER.start && w < KICKER.end)
      sampleDrawn(px, pz, k, d)
      sampleSurface(px, pz, s)
      assert.deepEqual(d, s, `the kicker at (${kk.x.toFixed(1)}, ${kk.z.toFixed(1)}), local (${u}, ${w})`)
    }
  }
  const at = { x: 400, z: 20 }
  setPatches([{ x0: at.x - 2, x1: at.x + 2, z0: at.z - 2, z1: at.z + 2, top: meshHeight(at.x, at.z) + 1 }])
  try {
    sampleDrawn(at.x, at.z, k, d)
    sampleSurface(at.x, at.z, s)
    assert.deepEqual(d, s, 'on a patch')
    assert.equal(d.ny, 1, 'flat up on a patch')
  } finally {
    setPatches([])
  }
})
