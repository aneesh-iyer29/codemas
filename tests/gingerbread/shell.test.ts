/**
 * buildHouse (gingerbread.md §5, §9.1): every sample house builds finite, coloured geometry with its colliders and a
 * smoke point per chimney; the same seed builds the same house; with `fixtures` the shell carries the doors, windows,
 * chimneys and lines itself, without them it leaves them to the batcher.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildHouse } from '../../src/features/gingerbread/shell'
import { SAMPLES } from '../../src/features/gingerbread/demo'
import { isFixture, isLineKind } from '../../src/features/gingerbread/pieces'
import { pieceMatrix } from '../../src/features/gingerbread/surfaces'
import { K } from '../../src/features/gingerbread/format'
import type * as THREE from 'three'

const M = new Float64Array(16)
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3
const finite = (g: THREE.BufferGeometry) => (g.attributes.position.array as Float32Array).every(Number.isFinite)

test('every sample builds finite, coloured geometry, its colliders and a smoke point per chimney', () => {
  SAMPLES.forEach((s, i) => {
    const h = buildHouse(s.body, { fixtures: true, seed: i + 1 })
    assert.ok(tris(h.solid) > 500 && finite(h.solid), `${s.name}: ${tris(h.solid)} triangles`)
    assert.ok(h.solid.attributes.color && h.solid.attributes.normal, `${s.name} has colours and normals`)
    if (h.glow) assert.ok(finite(h.glow))
    // the body and the board first, then any tall board piece's own
    assert.ok(h.colliders.length >= 2, s.name)
    assert.ok(h.colliders.every((c) => [c.x, c.y, c.z].every(Number.isFinite)))
    const chimneys = s.body.pieces.filter((p) => p[0] === K.chimney && pieceMatrix(s.body.shell, p, M)).length
    assert.equal(h.smoke.length, chimneys, `${s.name}: a smoke point per chimney`)
    assert.ok(h.smoke.every((p) => p.every(Number.isFinite) && p[1] > 0.5), `${s.name}: smoke above the walls`)
  })
})

test('the same seed builds the same house', () => {
  for (const s of SAMPLES.slice(0, 4)) {
    const a = buildHouse(s.body, { fixtures: true, seed: 7 }), b = buildHouse(s.body, { fixtures: true, seed: 7 })
    assert.deepEqual(a.solid.attributes.position.array, b.solid.attributes.position.array, s.name)
    assert.deepEqual(a.solid.attributes.color.array, b.solid.attributes.color.array, s.name)
  }
  // another seed changes the hand-made bits somewhere in the samples (icing thickness, crumbs)
  const differs = SAMPLES.some((s) => {
    const a = buildHouse(s.body, { fixtures: true, seed: 7 }).solid, b = buildHouse(s.body, { fixtures: true, seed: 8 }).solid
    const pa = a.attributes.position.array, pb = b.attributes.position.array
    return pa.length !== pb.length || pa.some((v, j) => Math.abs(v - pb[j]) > 1e-6)
  })
  assert.ok(differs)
})

test('with fixtures the shell carries doors, windows, chimneys and lines; without, it leaves them to the batcher', () => {
  let checked = 0
  for (const s of SAMPLES) {
    const has = s.body.pieces.some((p) => isFixture(p[0]) || isLineKind(p[0]))
    if (!has) continue
    checked++
    const w = buildHouse(s.body, { fixtures: true, seed: 3 }), wo = buildHouse(s.body, { fixtures: false, seed: 3 })
    assert.ok(tris(w.solid) > tris(wo.solid), `${s.name}: ${tris(w.solid)} with, ${tris(wo.solid)} without`)
    // the smoke and the colliders don't depend on it
    assert.deepEqual(w.smoke, wo.smoke)
    assert.deepEqual(w.colliders, wo.colliders)
  }
  assert.ok(checked >= 6, `${checked} samples have fixtures or lines`)
})
