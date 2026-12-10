/**
 * The runs layer keeps clear of the ways down and the roads (the review of 2026-12-10): no net, hydrant, signpost or
 * cannon of runs.ts stands within 2 m of a route's centre line or on a road's flat (with a metre to spare). The sim
 * sweeps the same colliders (scripts/ski-sim.mjs, its default obstacles).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { ROUTE_IDS, route } from '../../src/features/ski/routes.ts'
import { roadNear, ROADS } from '../../src/world/sectors/biomes/ski.ts'
import { runsData } from '../../src/world/sectors/ski/runs.ts'
import { itemColliders } from '../../src/world/sectors/ski/solid.ts'

type Foot = { name: string; x: number; z: number; circle?: number; yaw: number; hx: number; hz: number }

/** Each collider's plan-view footprint: a circle, or a rectangle turned by yaw (local x across, z along). */
function footprints(): Foot[] {
  const runs = runsData()
  const q = new THREE.Quaternion(), along = new THREE.Vector3(), across = new THREE.Vector3()
  return [...runs.colliders, ...itemColliders([runs.bag])].map((s): Foot => {
    const name = `${s.kind} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`
    if (s.kind === 'tbox') {
      q.set(s.q[0], s.q[1], s.q[2], s.q[3])
      along.set(0, 0, 1).applyQuaternion(q)
      across.set(1, 0, 0).applyQuaternion(q)
      return { name, x: s.x, z: s.z, yaw: Math.atan2(along.x, along.z), hx: s.hx * Math.hypot(across.x, across.z), hz: s.hz * Math.hypot(along.x, along.z) }
    }
    if (s.kind === 'box') return { name, x: s.x, z: s.z, yaw: s.ry ?? 0, hx: s.hx, hz: s.hz }
    return { name, x: s.x, z: s.z, circle: s.r, yaw: 0, hx: 0, hz: 0 }
  })
}

/** Plan-view distance from (px, pz) to a footprint (0 inside it). */
function gap(f: Foot, px: number, pz: number) {
  if (f.circle !== undefined) return Math.max(0, Math.hypot(px - f.x, pz - f.z) - f.circle)
  const s = Math.sin(f.yaw), c = Math.cos(f.yaw)
  const dx = px - f.x, dz = pz - f.z
  const la = dx * s + dz * c, lc = dx * c - dz * s
  return Math.hypot(Math.max(0, Math.abs(lc) - f.hx), Math.max(0, Math.abs(la) - f.hz))
}

/** Points over a footprint's outline and middle, for the road test. */
function outline(f: Foot) {
  if (f.circle !== undefined) return [[f.x, f.z, f.circle]]
  const s = Math.sin(f.yaw), c = Math.cos(f.yaw), pts: number[][] = []
  for (let t = -f.hz; t <= f.hz + 1e-9; t += Math.max(0.25, f.hz / 8)) pts.push([f.x + s * t, f.z + c * t, f.hx])
  return pts
}

const feet = footprints()

test('nothing of the runs layer stands within 2 m of a way down', () => {
  const bad: string[] = []
  for (const id of ROUTE_IDS) {
    const r = route(id)
    const near = new Map<Foot, { d: number; s: number }>()
    for (let i = 0; i + 1 < r.x.length; i++) {
      const n = Math.max(1, Math.ceil(Math.hypot(r.x[i + 1] - r.x[i], r.z[i + 1] - r.z[i]) / 0.5))
      for (let k = 0; k <= n; k++) {
        const t = k / n, px = r.x[i] + t * (r.x[i + 1] - r.x[i]), pz = r.z[i] + t * (r.z[i + 1] - r.z[i])
        for (const f of feet) {
          const d = gap(f, px, pz)
          if (d < 2 && d < (near.get(f)?.d ?? Infinity)) near.set(f, { d, s: r.s[i] + t * (r.s[i + 1] - r.s[i]) })
        }
      }
    }
    for (const [f, b] of near) bad.push(`${id} at ${b.s.toFixed(0)} m: the ${f.name}, ${b.d.toFixed(2)} m off the line`)
  }
  assert.deepEqual(bad, [])
})

test("nothing of the runs layer stands on a road's flat", () => {
  const bad: string[] = []
  for (const f of feet) {
    for (const [x, z, pad] of outline(f)) {
      const q = roadNear(x, z)
      if (q.i >= 0 && q.d - pad < ROADS[q.i].half + 1) {
        bad.push(`the ${f.name}: ${(q.d - pad).toFixed(2)} m from ${ROADS[q.i].id}'s centre line (flat ${ROADS[q.i].half} m)`)
        break
      }
    }
  }
  assert.deepEqual(bad, [])
})
