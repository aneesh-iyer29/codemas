/**
 * PieceBatcher (gingerbread.md §9.2): one InstancedMesh per template for every copy of every house it's given; lines
 * never, fixtures only for a shell that leaves them out; each instance where `pieceMatrix` puts its piece (under the
 * entry's matrix), tinted by the piece's colour; LOD1 swaps the geometry, 'hidden' draws nothing.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { PieceBatcher } from '../../src/features/gingerbread/batcher'
import { SAMPLES } from '../../src/features/gingerbread/demo'
import { isFixture, isLineKind, pieceTemplates, templateKey } from '../../src/features/gingerbread/pieces'
import { pieceMatrix } from '../../src/features/gingerbread/surfaces'
import type { HouseBody } from '../../src/features/gingerbread/format'

const T = pieceTemplates()
const mats = { candy: new THREE.MeshBasicMaterial(), plain: new THREE.MeshBasicMaterial(), glow: new THREE.MeshBasicMaterial() }
const M = new Float64Array(16)

/** What a batcher should draw for these houses: instances by template. */
function expected(houses: readonly HouseBody[], skipFixtures: boolean) {
  const out = new Map<number, number>()
  for (const h of houses)
    for (const p of h.pieces) {
      if (isLineKind(p[0]) || (skipFixtures && isFixture(p[0]))) continue
      const key = templateKey(p[0], p[1], p[6] ?? 0)
      if (!T.lod0.has(key) || !pieceMatrix(h.shell, p, M)) continue
      out.set(key, (out.get(key) ?? 0) + 1)
    }
  return out
}
const sorted = (m: Map<number, number>) => [...m].sort((a, b) => a[0] - b[0])

test('a lane of seven sample houses: every piece once, lines never, fixtures only when the shell leaves them out', () => {
  const houses = SAMPLES.slice(0, 7).map((s) => s.body)
  const b = new PieceBatcher(T.lod0, T.lod1, mats)
  b.set(houses.map((house) => ({ house, matrix: null, skipFixtures: true })))
  const want = expected(houses, true)
  assert.ok(want.size > 3, `${want.size} templates in use`)
  // the lane has lines (buildLine merges them into the shells), and none has a template here
  assert.ok(houses.some((h) => h.pieces.some((p) => isLineKind(p[0]))))
  assert.ok([...T.lod0.keys()].every((key) => !isLineKind(key >> 3)))
  assert.deepEqual(sorted(b.counts()), sorted(want))
  // the draws: one solid per template in use (13 at most, §9.2) and the bulbs' one glow
  const drawn = b.group.children.filter((o) => o.visible) as THREE.InstancedMesh[]
  const glows = drawn.filter((m) => m.name.endsWith('~glow'))
  assert.ok(drawn.length - glows.length <= 13 && glows.length <= 1, `${drawn.length - glows.length} solid and ${glows.length} glow draws`)
  // with the fixtures the shell leaves out, the doors, windows and chimneys come here too
  b.set(houses.map((house) => ({ house, matrix: null, skipFixtures: false })))
  const all = expected(houses, false)
  assert.deepEqual(sorted(b.counts()), sorted(all))
  const fixtures = houses.reduce((n, h) => n + h.pieces.filter((p) => isFixture(p[0])).length, 0)
  const total = (m: Map<number, number>) => [...m.values()].reduce((a, c) => a + c, 0)
  assert.ok(fixtures > 0 && total(all) - total(want) <= fixtures)
  b.dispose()
  assert.equal(b.group.children.length, 0)
})

test('each instance stands where pieceMatrix puts its piece, under the entry’s matrix', () => {
  const house = SAMPLES[0].body
  const at = new THREE.Matrix4().makeRotationY(0.7).setPosition(3, 1, -2)
  const b = new PieceBatcher(T.lod0, T.lod1, mats)
  b.set([{ house, matrix: at, skipFixtures: true }])
  const p = house.pieces.find((q) => !isLineKind(q[0]) && !isFixture(q[0]) && T.lod0.has(templateKey(q[0], q[1], q[6] ?? 0)) && pieceMatrix(house.shell, q, M))!
  const mesh = b.group.children.find((o) => o.name === `gb-piece-${templateKey(p[0], p[1], p[6] ?? 0)}`) as THREE.InstancedMesh
  const got = new THREE.Matrix4()
  const pos = new THREE.Vector3(), want = new THREE.Vector3()
  pieceMatrix(house.shell, p, M)
  want.setFromMatrixPosition(new THREE.Matrix4().fromArray(M).premultiply(at))
  let best = Infinity
  for (let i = 0; i < mesh.count; i++) best = Math.min(best, pos.setFromMatrixPosition((mesh.getMatrixAt(i, got), got)).distanceTo(want))
  assert.ok(best < 1e-6, `nearest instance ${best} m from the piece`)
  b.dispose()
})

test('LOD1 swaps the geometry, hidden draws nothing, an empty set clears it, and capacity grows in powers of two', () => {
  const houses = SAMPLES.map((s) => s.body)
  const b = new PieceBatcher(T.lod0, T.lod1, mats)
  b.set(houses.map((house) => ({ house, matrix: null, skipFixtures: true })))
  const solids = () => b.group.children.filter((o) => !o.name.endsWith('~glow')) as THREE.InstancedMesh[]
  const keyOfMesh = (m: THREE.Object3D) => Number(m.name.slice('gb-piece-'.length))
  b.setLod(1)
  for (const m of solids()) assert.equal(m.geometry, T.lod1.get(keyOfMesh(m))!.solid)
  b.setLod('hidden')
  assert.ok(b.group.children.every((o) => !o.visible))
  // a new set while hidden (a lane plot swapping out of sight) stays hidden
  b.set(houses.slice(1).map((house) => ({ house, matrix: null, skipFixtures: true })))
  assert.ok(b.group.children.every((o) => !o.visible))
  b.set(houses.map((house) => ({ house, matrix: null, skipFixtures: true })))
  b.setLod(0)
  for (const m of solids()) {
    assert.equal(m.geometry, T.lod0.get(keyOfMesh(m))!.solid)
    assert.equal(m.visible, m.count > 0)
    const cap = m.instanceMatrix.count
    assert.ok(cap >= m.count && (cap & (cap - 1)) === 0 && cap >= 8, `capacity ${cap} for ${m.count}`)
  }
  // twice the houses: the slots grow and every copy is drawn
  const twice = [...houses, ...houses]
  b.set(twice.map((house) => ({ house, matrix: null, skipFixtures: true })))
  assert.deepEqual(sorted(b.counts()), sorted(expected(twice, true)))
  b.set([])
  assert.equal(b.counts().size, 0)
  assert.ok(b.group.children.every((o) => !o.visible))
  b.dispose()
})
