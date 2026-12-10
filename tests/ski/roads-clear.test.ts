/**
 * Nothing solid stands on a road's flat (the review of 2026-12-10). Of every collider the sector builds (gathered the
 * way SkiSector.tsx's useSectorData does, as scripts/ski-sim.mjs does), none reaches onto Snowberry's or Ridge Road's
 * flat. The one exception is the chairlift's unloading deck, which Ridge Road starts beside by design.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { roadNear, ROADS } from '../../src/world/sectors/biomes/ski.ts'
import type { SkiShape } from '../../src/world/sectors/ski/colliders.tsx'
import { natureData } from '../../src/world/sectors/ski/nature.tsx'
import { liftColliders } from '../../src/world/sectors/ski/Lifts.tsx'
import { runsData } from '../../src/world/sectors/ski/runs.ts'
import { jumpData } from '../../src/world/sectors/ski/jump.ts'
import { parkData } from '../../src/world/sectors/ski/park.ts'
import { placesData } from '../../src/world/sectors/ski/places.ts'
import { extrasData } from '../../src/world/sectors/ski/extras.ts'
import { pathsData } from '../../src/world/sectors/ski/paths.ts'
import { fillData } from '../../src/world/sectors/ski/fill.ts'
import { mergeBags } from '../../src/world/sectors/ski/bag.ts'
import { itemColliders, rideColliders } from '../../src/world/sectors/ski/solid.ts'
import { UNLOAD_DECK } from '../../src/world/sectors/ski/liftTiming.ts'

function allShapes(): SkiShape[] {
  const layers = [runsData(), jumpData(), parkData(), placesData(), extrasData(), pathsData()]
  const fill = fillData()
  const bags = [mergeBags(layers.map((l) => l.bag)), fill.bag]
  const nature = natureData()
  return [...nature.colliders, ...nature.firColliders, ...liftColliders(), ...layers.flatMap((l) => l.colliders), ...fill.colliders, ...itemColliders(bags), ...rideColliders(bags)]
}

const _q = new THREE.Quaternion(), _v = new THREE.Vector3()

/** Plan-view points round a shape, each with the radius still to add: a ball or cylinder is its centre and radius; a box is its edges, every 0.25 m. */
function outline(s: SkiShape): [number, number, number][] {
  if (s.kind === 'ball' || s.kind === 'cyl') return [[s.x, s.z, s.r]]
  if (s.kind === 'tbox') _q.set(s.q[0], s.q[1], s.q[2], s.q[3])
  else _q.setFromAxisAngle(_v.set(0, 1, 0), s.ry ?? 0)
  const corner = (i: number) => _v.set(i & 1 ? s.hx : -s.hx, i & 2 ? s.hy : -s.hy, i & 4 ? s.hz : -s.hz).applyQuaternion(_q).clone()
  const C = Array.from({ length: 8 }, (_, i) => corner(i))
  const pts: [number, number, number][] = []
  for (let a = 0; a < 8; a++) {
    for (const bit of [1, 2, 4]) {
      if (a & bit) continue
      const p = C[a], q = C[a | bit], n = Math.max(1, Math.ceil(p.distanceTo(q) / 0.25))
      for (let k = 0; k <= n; k++) pts.push([s.x + p.x + ((q.x - p.x) * k) / n, s.z + p.z + ((q.z - p.z) * k) / n, 0])
    }
  }
  return pts
}

test("no collider stands on a road's flat (but the unloading deck)", () => {
  const deck = UNLOAD_DECK.world()
  const bad: string[] = []
  let near = 0
  for (const s of allShapes()) {
    if (s.x > deck.x0 && s.x < deck.x1 && s.z > deck.z0 && s.z < deck.z1) continue
    let worst = Infinity, road = -1
    for (const [x, z, pad] of outline(s)) {
      const q = roadNear(x, z)
      if (q.i >= 0 && q.d - pad - ROADS[q.i].half < worst) {
        worst = q.d - pad - ROADS[q.i].half
        road = q.i
      }
    }
    if (worst < 1) near++
    if (worst <= 0) bad.push(`the ${s.kind} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)} reaches ${(-worst).toFixed(2)} m onto ${ROADS[road].id}'s flat`)
  }
  assert.ok(near < 20, `${near} colliders within a metre of a road's flat`)
  assert.deepEqual(bad, [])
})
