/**
 * The far view (build-rail.md P0: beyond 220 m the ring is 1–2 ribbon draws): the ribbon stands in for every chunk,
 * each vertex numbered by its chunk, and `ChunkLod` shows a chunk exactly while some of its geometry is within reach,
 * telling the ribbon the same chunks.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import '../../src/world/shape.ts'
import { ChunkLod, FAR, farRibbon, farRibbonGeometry } from '../../src/world/rail/farLod.ts'
import { CHUNKS, SIDINGS, buildChunk, chunkOf, sidingD } from '../../src/world/rail/trackMesh.ts'
import { HALT_SPECS } from '../../src/world/rail/halts.ts'
import { RAIL_BRIDGES } from '../../src/world/rail/bridges.ts'
import { BALLAST_TOP, newTrackAt, trackAt } from '../../src/world/rail/kit.ts'
import { PLATFORM_H, ringLength } from '../../src/world/rail/route.ts'
import { lineCoords } from './probe.ts'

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

test('ChunkLod counts every triangle: one lone triangle far from the rest still shows its chunk', () => {
  // a heap of 3000 triangles at the origin, and one triangle (the second) 600 m east
  const n = 3001, pos = new Float32Array(n * 9)
  for (let i = 0; i < n; i++) for (let v = 0; v < 3; v++) pos.set([((i * 7) % 13) - 6 + v, 0, ((i * 5) % 11) - 5], i * 9 + v * 3)
  pos.set([600, 0, 0, 601, 0, 0, 600, 0, 1], 9)
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const m = new THREE.Mesh(geo)
  const lod = new ChunkLod()
  lod.add(m, 3)
  lod.update(600 + FAR - 5, 0, 0)
  assert.ok(m.visible, 'the lone triangle is within FAR, its chunk hidden')
  assert.equal(lod.near.value, 1 << 3)
  lod.update(600 + FAR + 30, 0, 0)
  assert.ok(!m.visible, 'nothing within reach, its chunk shown')
  assert.equal(lod.near.value, 0)
})

test('the ribbon drops exactly the chunks ChunkLod shows: its vertex shader’s test, read as JS', () => {
  const lod = new ChunkLod()
  const mesh = farRibbon(new THREE.MeshStandardMaterial(), lod)
  const sh = { uniforms: {} as Record<string, unknown>, vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}' }
  ;(mesh.material as THREE.Material).onBeforeCompile(sh as never, null as never)
  assert.equal(sh.uniforms.uNear, lod.near, 'the shader reads the lod’s own mask')
  assert.match(sh.vertexShader, /attribute float chunk;/)
  // the injected line: if ( <test> ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); (z past w: outside the clip volume)
  const m = /if \( (.+) \) gl_Position = vec4\( 0\.0, 0\.0, 2\.0, 1\.0 \);/.exec(sh.vertexShader)
  assert.ok(m, 'no drop test in the vertex shader')
  const drops = new Function('uNear', 'chunk', `return ${m[1].replace(/\bint\(/g, 'Math.trunc(')}`) as (mask: number, chunk: number) => boolean
  for (const mask of [0, (1 << CHUNKS) - 1, 0b101101001110, 1 << 11, 1])
    for (let c = 0; c < CHUNKS; c++) assert.equal(drops(mask, c), ((mask >> c) & 1) === 1, `mask ${mask.toString(2)}, chunk ${c}`)
  mesh.geometry.dispose()
})

test('the ribbon keeps to the line: the bands, the halts’ platforms in their own chunks, the bridges and Central’s sidings', () => {
  const g = farRibbonGeometry(), p = g.attributes.position, ch = g.attributes.chunk
  const L = ringLength(), t = newTrackAt(), tc = { s: 0, d: 0 }
  const along = (s: number, ref: number) => ((((s - ref) % L) + L * 1.5) % L) - L / 2
  let sidings = 0
  for (let s = SIDINGS.west; s <= SIDINGS.east; s += 0.5) sidings = Math.max(sidings, Math.abs(sidingD(2, s)), Math.abs(sidingD(3, s)))
  const tops = new Map<string, number[]>()
  let band = 0
  for (let i = 0; i < p.count; i++) {
    lineCoords(p.getX(i), p.getZ(i), tc)
    trackAt(tc.s, t)
    const y = p.getY(i) - t.bed, ad = Math.abs(tc.d)
    if (ad <= 2.05) {
      // the sleeper band and the ballast at their top, the shoulders a little over the bed
      if (ad <= 1.2) band++
      continue
    }
    const halt = HALT_SPECS.find((h) => along(tc.s, h.board) > along(h.s0, h.board) - 4 && along(tc.s, h.board) < along(h.s1, h.board) + 4 && tc.d > 1.6 && tc.d < 8.6)
    if (halt) {
      assert.equal(ch.getX(i), chunkOf(halt.board), `${halt.name}'s stand-in is not in its board's chunk`)
      if (tc.d < 5.3 && Math.abs(y - PLATFORM_H) < 0.05) (tops.get(halt.name) ?? tops.set(halt.name, []).get(halt.name)!).push(along(tc.s, halt.board))
      continue
    }
    if (RAIL_BRIDGES.some((b) => Math.abs(along(tc.s, b.s)) <= b.half + 1) && ad <= 2.6) continue
    if (along(tc.s, SIDINGS.west) >= -1 && along(tc.s, SIDINGS.east) <= 1 && ad <= sidings + 1.3) continue
    assert.fail(`a ribbon vertex off the line: s ${tc.s.toFixed(1)}, d ${tc.d.toFixed(2)}, chunk ${ch.getX(i)}`)
  }
  assert.ok(band > 1000, `${band} vertices in the sleeper band`)
  for (const h of HALT_SPECS) {
    const u = tops.get(h.name) ?? []
    assert.ok(u.length >= 8, `${h.name}: ${u.length} platform-top vertices in the ribbon`)
    assert.ok(Math.min(...u) <= along(h.s0, h.board) + 0.5 && Math.max(...u) >= along(h.s1, h.board) - 0.5, `${h.name}: the ribbon's platform doesn't span it`)
  }
  // and the sleeper band covers the whole ring at the ballast top: a triangle over the line's middle every 6 m (its
  // vertices are at its edges, d ±1.2, which the ballast strips share, so it's the triangles that tell)
  const bins = new Uint8Array(Math.ceil(L / 6)), ix = g.index
  const vert = (k: number) => (ix ? ix.getX(k) : k)
  for (let f = 0; f < (ix ? ix.count : p.count) / 3; f++) {
    let x = 0, y = 0, z = 0
    for (let k = 0; k < 3; k++) {
      const v = vert(f * 3 + k)
      x += p.getX(v) / 3
      y += p.getY(v) / 3
      z += p.getZ(v) / 3
    }
    lineCoords(x, z, tc)
    trackAt(tc.s, t)
    // (a 6 m triangle's middle falls up to 6 cm under the bed where it bends, by the brook)
    if (Math.abs(tc.d) < 0.6 && Math.abs(y - t.bed - BALLAST_TOP) < 0.08) bins[Math.floor((((tc.s % L) + L) % L) / 6) % bins.length] = 1
  }
  const gaps = [...bins].flatMap((b, i) => (b ? [] : [i * 6]))
  assert.deepEqual(gaps, [], 'arc positions with no sleeper band over the line')
})
