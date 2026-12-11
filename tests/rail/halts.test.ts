/**
 * The halts and the line (build-rail.md P0 "Tests"): eleven halts within their collider budget, each dial telling
 * the timetable's truth (a green centre exactly while a train stands, the semaphore clear only round its departure),
 * and every track chunk building finite geometry within the triangle budget.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import '../../src/world/shape.ts'
import { DWELL, HEADWAY, PERIOD, TRAINS, nextArrival, trainState } from '../../src/world/rail/timetable.ts'
import { HALT_SPECS, dialState, haltColliders } from '../../src/world/rail/halts.ts'
import { Geo } from '../../src/world/rail/kit.ts'
import { CHUNKS, chunkTasks } from '../../src/world/rail/trackMesh.ts'

const st = { k: 0, frontS: 0, speed: 0, stop: 0, nextStop: 0, etaNext: 0, dwellLeft: 0 }

test('eleven halts, Hollyberry Village’s included, within 160 colliders', () => {
  assert.equal(HALT_SPECS.length, 11)
  assert.ok(HALT_SPECS.some((h) => h.stop === 'village'))
  assert.deepEqual(HALT_SPECS.map((h) => h.idx).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  const n = haltColliders().length
  assert.ok(n <= 160, `${n} halt colliders`)
})

test('each dial follows nextArrival: green while a train stands, lamps counting down, the arm round departures', () => {
  const d = dialState(0, true)
  for (const h of HALT_SPECS)
    for (let t = 0.25; t < PERIOD; t += 0.5) {
      const na = nextArrival(h.idx, t)
      dialState(na.inSec, true, d)
      let standing = -1
      for (let k = 0; k < TRAINS; k++) if (trainState(k, t, st).stop === h.idx) standing = k
      assert.equal(d.centre === 'green', standing >= 0, `${h.name} at ${t}: centre ${d.centre}, train ${standing} standing`)
      if (standing >= 0) assert.equal(d.lit, 8)
      else assert.equal(d.lit, Math.ceil(na.inSec / 15), `${h.name} at ${t}`)
      // the train nextArrival names arrives when it says: not there just before, standing there just after
      assert.notEqual(trainState(na.k, t + na.inSec - 0.1, st).stop, h.idx, `${h.name} at ${t}: train ${na.k} already there`)
      assert.equal(trainState(na.k, t + na.inSec + 0.1, st).stop, h.idx, `${h.name} at ${t}: train ${na.k} not there in ${na.inSec} s`)
      // the semaphore clears from 3 s before a departure until 6 s after it
      if (d.clear) {
        const since = HEADWAY - na.inSec // seconds since the last arrival
        assert.ok(since >= DWELL - 3 && since < DWELL + 6, `${h.name} at ${t}: clear ${since.toFixed(1)} s after an arrival`)
      }
    }
  const off = dialState(110, false)
  assert.deepEqual(off, { lit: 0, centre: 'off', clear: false })
})

test('every track chunk builds finite geometry, all twelve within 120k triangles', () => {
  let tris = 0
  for (let c = 0; c < CHUNKS; c++) {
    const g = new Geo(1 << 15)
    for (const task of chunkTasks(c, g)) task()
    const geo = g.build()
    assert.ok(geo, `chunk ${c} is empty`)
    const p = geo.attributes.position.array as Float32Array
    for (let i = 0; i < p.length; i++) assert.ok(Number.isFinite(p[i]), `chunk ${c}: a non-finite position`)
    tris += (geo.index ? geo.index.count : p.length / 3) / 3
  }
  assert.ok(tris < 120000, `${tris} triangles`)
})
