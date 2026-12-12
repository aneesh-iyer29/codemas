/**
 * The Rushmore pair (build-rail.md P0, train.md §4.5): the quarry spur runs from the quarry yard to the sculptors'
 * camp and crosses the line exactly where trackMesh.ts draws the diamond (SPUR_CROSSING, measured from the spur), its
 * rails stopping where the diamond's take over; its own scatter dressing is cleared off its rails to 0.7 m, and no
 * wider, and the shared forest's pines keep off it.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import '../../src/world/shape.ts'
import { BIOME, spurPoints } from '../../src/world/sectors/biomes/rushmore.ts'
import { L, SITES, SPUR_DRESSING, buildRails, reachesSpur, toWorld } from '../../src/world/sectors/rushmore/layout.ts'
import { DIAMOND } from '../../src/world/rail/stops.ts'
import { SPUR_CROSSING } from '../../src/world/rail/trackMesh.ts'
import { lineCoords } from './probe.ts'

const tc = { s: 0, d: 0 }

test('the spur runs from the quarry yard to the sculptors’ camp, in their own frames', () => {
  const pts = spurPoints()
  const q = SITES.quarry, c = SITES.sculptors
  const near = (a: readonly number[], b: readonly number[], what: string) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6, `${what}: ${a} vs ${b}`)
  near(pts[0], toWorld(4, -2, q.x, q.z, q.yaw), 'the quarry end')
  near(pts[1], toWorld(14, 12, q.x, q.z, q.yaw), 'the yard turn')
  near(pts[pts.length - 1], toWorld(6, 4, c.x, c.z, c.yaw), 'the camp end')
})

test('the spur crosses the line where the diamond is drawn, and its rails stop where the diamond’s take over', () => {
  const pts = spurPoints()
  const hits: { x: number; z: number; dx: number; dz: number }[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
    const side = (f: number) => Math.sign(lineCoords(ax + (bx - ax) * f, az + (bz - az) * f, tc).d)
    if (side(0) === side(1)) continue
    let lo = 0, hi = 1
    for (let it = 0; it < 60; it++) {
      const m = (lo + hi) / 2
      if (side(m) === side(0)) lo = m
      else hi = m
    }
    const len = Math.hypot(bx - ax, bz - az)
    hits.push({ x: ax + (bx - ax) * lo, z: az + (bz - az) * lo, dx: (bx - ax) / len, dz: (bz - az) / len })
  }
  assert.equal(hits.length, 1, `the spur crosses the line ${hits.length} times`)
  const [h] = hits, X = SPUR_CROSSING
  assert.ok(Math.hypot(h.x - X.x, h.z - X.z) < 0.005, `crosses at (${h.x.toFixed(3)}, ${h.z.toFixed(3)}), the diamond is drawn at (${X.x}, ${X.z})`)
  assert.ok(Math.abs(h.dx - X.dx) < 1e-4 && Math.abs(h.dz - X.dz) < 1e-4, `heading (${h.dx.toFixed(5)}, ${h.dz.toFixed(5)}), the diamond's (${X.dx}, ${X.dz})`)
  lineCoords(h.x, h.z, tc)
  assert.ok(Math.abs(tc.s - DIAMOND.s) < 0.15, `crosses at s ${tc.s.toFixed(2)}, the diamond's s is ${DIAMOND.s.toFixed(2)}`)
  // rushmore's own rails stop u0 and u1 along the spur from the crossing, where the diamond's spur rails end
  const p = buildRails().attributes.position
  let back = -Infinity, ahead = Infinity
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i) - X.x, pz = p.getZ(i) - X.z
    const u = px * X.dx + pz * X.dz, v = -px * X.dz + pz * X.dx
    if (Math.abs(v) > 1 || Math.abs(u) > 30) continue
    if (u < 0) back = Math.max(back, u)
    else ahead = Math.min(ahead, u)
  }
  assert.ok(Math.abs(back - X.u0) < 0.01 && Math.abs(ahead - X.u1) < 0.01, `the rails stop at ${back.toFixed(3)} and ${ahead.toFixed(3)}, the diamond's at ${X.u0} and ${X.u1}`)
})

test('the spur’s own scatter dressing is cleared off its rails to 0.7 m, and no wider; the forest’s pines keep off it', () => {
  const lists = L as unknown as Record<string, { x: number; z: number; ry?: number; s?: number }[]>
  let within3 = 0
  for (const k of SPUR_DRESSING)
    for (const it of lists[k]) {
      assert.ok(!reachesSpur(k, it, 0.7), `a ${k} at (${it.x.toFixed(1)}, ${it.z.toFixed(1)}) reaches the spur's rails`)
      if (reachesSpur(k, it, 3)) within3++
    }
  // the clearing is narrow: the dressing still comes within 3 m (14 items when this was written)
  assert.ok(within3 >= 5, `${within3} dressing items within 3 m of the spur`)
  const pts = spurPoints()
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
    const n = Math.ceil(Math.hypot(bx - ax, bz - az))
    for (let k = 0; k <= n; k++) assert.ok(BIOME.pineVeto!(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n), `the forest may plant on the spur at leg ${i}, ${k} m`)
  }
})
