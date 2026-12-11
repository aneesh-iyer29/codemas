/**
 * The far view (build-rail.md P0: beyond 220 m the ring is 1–2 ribbon draws): the ribbon stands in for every chunk,
 * each vertex numbered by its chunk, and `ChunkLod` shows a chunk exactly while some of its geometry is within reach,
 * telling the ribbon the same chunks.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import '../../src/world/shape.ts'
import { ChunkLod, FAR, farRibbonGeometry } from '../../src/world/rail/farLod.ts'
import { CHUNKS, buildChunk } from '../../src/world/rail/trackMesh.ts'
import { HALT_SPECS } from '../../src/world/rail/halts.ts'
import { newTrackAt, trackAt } from '../../src/world/rail/kit.ts'

test('the ribbon: one mesh standing in for all twelve chunks, every vertex numbered by its chunk', () => {
  const g = farRibbonGeometry()
  const tris = (g.index ? g.index.count : g.attributes.position.count) / 3
  assert.ok(tris > 1000 && tris < 12000, `${tris} triangles`)
  const chunk = g.attributes.chunk, pos = g.attributes.position
  assert.ok(chunk, 'no chunk attribute')
  const per = new Array(CHUNKS).fill(0)
  for (let i = 0; i < chunk.count; i++) {
    const c = chunk.getX(i)
    assert.ok(Number.isInteger(c) && c >= 0 && c < CHUNKS, `vertex ${i}: chunk ${c}`)
    assert.ok([pos.getX(i), pos.getY(i), pos.getZ(i)].every(Number.isFinite), `vertex ${i} is not finite`)
    per[c]++
  }
  assert.ok(per.every((n) => n > 0), `a chunk with no stand-in: ${per}`)
  // a triangle never mixes chunks (the shader drops whole triangles)
  const ix = g.index
  if (ix) for (let i = 0; i < ix.count; i += 3) assert.ok(chunk.getX(ix.getX(i)) === chunk.getX(ix.getX(i + 1)) && chunk.getX(ix.getX(i)) === chunk.getX(ix.getX(i + 2)))
})

test('ChunkLod: a chunk shows exactly while its geometry is within reach, and the ribbon is told the same', () => {
  const lod = new ChunkLod()
  const meshes = Array.from({ length: CHUNKS }, (_, c) => {
    const geo = buildChunk(c)
    assert.ok(geo, `chunk ${c} is empty`)
    const m = new THREE.Mesh(geo)
    lod.add(m, c)
    return m
  })
  assert.equal(lod.near.value, (1 << CHUNKS) - 1, 'before the first update the chunks show and the ribbon hides')
  const check = (x: number, y: number, z: number, what: string) => {
    lod.update(x, y, z)
    let mask = 0
    meshes.forEach((m, c) => {
      // the truth: the nearest vertex of the chunk (all of them, not the cells')
      const p = m.geometry.attributes.position
      let best = Infinity
      for (let i = 0; i < p.count; i++) best = Math.min(best, (p.getX(i) - x) ** 2 + (p.getY(i) - y) ** 2 + (p.getZ(i) - z) ** 2)
      best = Math.sqrt(best)
      if (best < FAR) assert.ok(m.visible, `${what}: chunk ${c} is ${best.toFixed(0)} m away but hidden`)
      if (best > FAR + 12) assert.ok(!m.visible, `${what}: chunk ${c} is ${best.toFixed(0)} m away but shown`)
      if (m.visible) mask |= 1 << c
    })
    assert.equal(lod.near.value, mask, `${what}: the ribbon's mask`)
    return meshes.filter((m) => m.visible).length
  }
  assert.equal(check(0, 260, 0, 'high over the clearing'), 0)
  assert.equal(check(0, 30, 0, 'the clearing'), 0)
  check(0, 140, -120, "the brief's far view")
  const t = trackAt(HALT_SPECS[3].board, newTrackAt())
  assert.ok(check(t.x, t.bed + 2, t.z, 'on a halt') >= 2)
})
