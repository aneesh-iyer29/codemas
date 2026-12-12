/**
 * The halts and the line (build-rail.md P0 "Tests"): eleven halts within their collider budget, each dial telling
 * the timetable's truth (a green centre exactly while a train stands, the semaphore clear only round its departure),
 * and every track chunk building finite geometry within the triangle budget.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import '../../src/world/shape.ts'
import { DWELL, HEADWAY, PERIOD, STOPS, TRAINS, nextArrival, trainState } from '../../src/world/rail/timetable.ts'
import { HALT_SPECS, HaltFx, dialState, haltColliders, haltGeometry, haltTasks, type HaltSpec } from '../../src/world/rail/halts.ts'
import { Geo, newTrackAt, trackAt } from '../../src/world/rail/kit.ts'
import { LAMP, LampPool } from '../../src/world/rail/lamps.ts'
import { PLATFORM_H as H, ringLength } from '../../src/world/rail/route.ts'
import { CHUNKS, chunkRange, chunkTasks, inChunk } from '../../src/world/rail/trackMesh.ts'
import { anyInside, lineCoords } from './probe.ts'

const st = { k: 0, frontS: 0, speed: 0, stop: 0, nextStop: 0, etaNext: 0, dwellLeft: 0 }
const L = ringLength()
const t = newTrackAt(), tc = { s: 0, d: 0 }
/** The world point at track coordinates (s, d), `y` over the bed there. */
const at = (s: number, d: number, y: number): [number, number, number] => {
  trackAt(s, t)
  return [t.x + t.ox * d, t.bed + y, t.z + t.oz * d]
}
/** Signed arc distance from `ref` to `s`, the short way round the ring. */
const along = (s: number, ref: number) => ((((s - ref) % L) + L * 1.5) % L) - L / 2
/** Halt h's geometry (positions), and each vertex's track coordinates and height over the bed, for those within `r` m of its board. */
function haltVerts(p: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number }, h: HaltSpec, r: number) {
  trackAt(h.board, t)
  const bx = t.x, bz = t.z, out: { u: number; d: number; y: number }[] = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i)
    if ((x - bx) ** 2 + (z - bz) ** 2 > r * r) continue
    lineCoords(x, z, tc)
    trackAt(tc.s, t)
    out.push({ u: along(tc.s, h.board), d: tc.d, y: p.getY(i) - t.bed })
  }
  return out
}

test('eleven halts, Hollyberry Village’s included, within 160 colliders', () => {
  assert.equal(HALT_SPECS.length, 11)
  assert.ok(HALT_SPECS.some((h) => h.stop === 'village'))
  assert.deepEqual(HALT_SPECS.map((h) => h.idx).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  const n = haltColliders().length
  assert.ok(n <= 160, `${n} halt colliders`)
})

test('each dial follows nextArrival: green while a train stands, lamps counting down, the arm round departures', () => {
  const d = dialState(0, true)
  for (const h of HALT_SPECS) {
    let windowed = 0, amber = 0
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
      // the semaphore clears from 3 s before a departure until 6 s after it, and only then
      const since = HEADWAY - na.inSec // seconds since the last arrival
      assert.equal(d.clear, since >= DWELL - 3 && since < DWELL + 6, `${h.name} at ${t}: clear ${d.clear} ${since.toFixed(2)} s after an arrival`)
      // the centre blinks amber, half a second on and half off, through the last 15 s before an arrival, and only then
      const last15 = standing < 0 && na.inSec <= 15
      if (d.centre === 'amber') assert.ok(last15, `${h.name} at ${t}: amber ${na.inSec.toFixed(2)} s before an arrival`)
      if (last15) {
        windowed++
        if (d.centre === 'amber') amber++
      }
    }
    // the samples fall every half second, so the blink shows on every other one
    assert.ok(windowed >= 100 && Math.abs(amber - windowed / 2) <= PERIOD / HEADWAY, `${h.name}: amber on ${amber} of ${windowed} samples in the last 15 s`)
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

test('the centre leaves green the instant the dwell ends, as trainState has the train leave', () => {
  // HEADWAY − DWELL before the next arrival the standing train has stood its DWELL: it is leaving, not standing
  assert.notEqual(dialState(HEADWAY - DWELL, true).centre, 'green')
  assert.equal(dialState(HEADWAY - DWELL + 1e-6, true).centre, 'green')
  for (const h of HALT_SPECS)
    for (let n = 0; n < PERIOD / HEADWAY; n++) {
      const dep = STOPS[h.idx].arr + DWELL + n * HEADWAY
      // (at the instant itself the sum lands a float's width either side of HEADWAY − DWELL: the direct check above)
      for (const t of [dep - 1e-6, dep + 1e-6]) {
        let standing = false
        for (let k = 0; k < TRAINS; k++) if (trainState(k, t, st).stop === h.idx) standing = true
        const d = dialState(nextArrival(h.idx, t).inSec, true)
        assert.equal(d.centre === 'green', standing, `${h.name}, ${(t - dep).toExponential(0)} s from a departure: centre ${d.centre}, standing ${standing}`)
      }
    }
})

test('each halt builds into the one chunk holding its board, its platform top drawn over its whole length', () => {
  const built: number[] = []
  for (let c = 0; c < CHUNKS; c++) {
    const r = chunkRange(c)
    const mine = HALT_SPECS.filter((h) => inChunk(h.board, r) !== null)
    const g = new Geo(1 << 14)
    const jobs = haltTasks(g, r)
    assert.equal(jobs.length, mine.length, `chunk ${c}: ${jobs.length} halt jobs for ${mine.length} halts`)
    for (const job of jobs) job()
    if (!mine.length) continue
    const geo = g.build()
    assert.ok(geo, `chunk ${c}: no halt geometry`)
    for (const h of mine) {
      // the platform's top: H over the bed, between the coping (d 1.7) and the back edge (5.2), from s0 to s1
      const top = haltVerts(geo.attributes.position, h, 60).filter((v) => v.d > 1.6 && v.d < 5.3 && Math.abs(v.y - H) < 0.05)
      const lo = Math.min(...top.map((v) => v.u)), hi = Math.max(...top.map((v) => v.u))
      assert.ok(lo <= along(h.s0, h.board) + 0.5 && hi >= along(h.s1, h.board) - 0.5, `${h.name}: its top spans ${lo.toFixed(1)}…${hi.toFixed(1)} round the board, the platform ${along(h.s0, h.board).toFixed(1)}…${along(h.s1, h.board).toFixed(1)}`)
      built.push(h.idx)
    }
  }
  assert.deepEqual(built.sort((a, b) => a - b), HALT_SPECS.map((h) => h.idx).sort((a, b) => a - b), 'every halt built exactly once')
})

test('the walker stands on each platform at its drawn top, all over it, and meets the shelter walls and the board', () => {
  const cols = haltColliders()
  for (const h of HALT_SPECS) {
    for (let s = h.s0 + 0.4; s <= h.s1 - 0.4; s += 0.7)
      for (const d of [2.0, 2.5, 3.0, 3.5, 4.0]) {
        // the capsule (r 0.38) rests on a box if one is under it within 0.25 m along the line: the three platform boxes
        // are straight, so on a curve their joints open by up to 0.2 m at the outer edge
        const under = [-0.25, 0, 0.25].some((u) => anyInside(cols, ...at(s + u, d, H - 0.03)))
        assert.ok(under, `${h.name}: nothing under the platform top at ${along(s, h.board).toFixed(1)} m from the board, d ${d}`)
        assert.ok(!anyInside(cols, ...at(s, d, H + 0.03)), `${h.name}: a collider over the platform top at ${along(s, h.board).toFixed(1)} m from the board, d ${d}`)
      }
    // the shelter's back wall and end walls stand from its deck to its roof
    for (let u = -2.8; u <= 2.8; u += 0.4)
      for (let y = H + 0.2; y <= H + 3.0; y += 0.4) assert.ok(anyInside(cols, ...at(h.shelter + u, 8.02, y)), `${h.name}: no back wall at u ${u.toFixed(1)}, ${(y - H).toFixed(1)} m up`)
    for (const u of [-2.95, 2.95])
      for (let d = 6.7; d <= 8.0; d += 0.3) assert.ok(anyInside(cols, ...at(h.shelter + u, d, H + 1)), `${h.name}: no end wall at u ${u}, d ${d.toFixed(1)}`)
    // the name board, posts and all
    for (let u = -1.4; u <= 1.4; u += 0.35) assert.ok(anyInside(cols, ...at(h.board + u, 4.6, H + 1)), `${h.name}: no board slab at u ${u.toFixed(2)}`)
  }
})

test('the name boards’ posts stand inside the rim, behind both faces, so no letter is hidden', () => {
  // boards.ts draws each face 0.035 m out from the board's centre plane (d 4.6), 3.2 m wide, 0.7 m tall at H + 2.6;
  // the posts (at ±1.45 m, from the platform to H + 3) cross both faces' ends, so they must stay thinner than the faces
  for (const h of HALT_SPECS) {
    const g = new Geo(1 << 14)
    haltGeometry(g, h)
    const geo = g.build()
    assert.ok(geo)
    const posts = haltVerts(geo.attributes.position, h, 8).filter((v) => Math.abs(Math.abs(v.u) - 1.45) < 0.15 && v.y > H - 0.05 && v.y < H + 3.05 && Math.abs(v.d - 4.6) < 0.1)
    assert.ok(posts.length >= 8, `${h.name}: ${posts.length} post vertices beside the board`)
    for (const v of posts) assert.ok(Math.abs(v.d - 4.6) < 0.03, `${h.name}: a post ${(Math.abs(v.d - 4.6) * 1000).toFixed(0)} mm off the board's plane, at ${v.u.toFixed(2)}`)
  }
})

test('HaltFx paints the dials and lenses of the halts near the camera, and only those', () => {
  const pool = new LampPool()
  const fx = new HaltFx(pool)
  const mesh = pool.build()
  const col = mesh.instanceColor!.array as Float32Array, mat = mesh.instanceMatrix.array as Float32Array
  const is = (i: number, c: readonly number[]) => col[i * 3] === Math.fround(c[0]) && col[i * 3 + 1] === Math.fround(c[1]) && col[i * 3 + 2] === Math.fround(c[2])
  const time = 1234.6
  for (const h of [HALT_SPECS[0], HALT_SPECS[4], HALT_SPECS[9]]) {
    const before = Float32Array.from(col)
    const was = (i: number, c: readonly number[]) => before[i * 3] === Math.fround(c[0]) && before[i * 3 + 1] === Math.fround(c[1]) && before[i * 3 + 2] === Math.fround(c[2])
    trackAt(h.board, t)
    const camX = t.x, camZ = t.z
    // a fresh tick, so it repaints
    const now = time + HALT_SPECS.indexOf(h)
    fx.update(now, 0.016, camX, camZ, true)
    const near = HALT_SPECS.filter((n) => {
      trackAt(n.board, t)
      return (t.x - camX) ** 2 + (t.z - camZ) ** 2 < 250 * 250
    })
    assert.ok(near.includes(h))
    let dial = 0, green = 0
    for (const n of near) {
      const d = dialState(nextArrival(n.idx, now).inSec, true)
      dial += d.lit + (d.centre === 'amber' ? 1 : 0)
      green += (d.centre === 'green' ? 1 : 0) + (d.clear ? 1 : 0)
    }
    let amberOn = 0, greenOn = 0
    for (let i = 0; i < mesh.count; i++) {
      if (is(i, LAMP.amberOn)) amberOn++
      if (is(i, LAMP.greenOn)) greenOn++
      if (was(i, LAMP.amberOn) === is(i, LAMP.amberOn) && was(i, LAMP.greenOn) === is(i, LAMP.greenOn) && was(i, LAMP.redOn) === is(i, LAMP.redOn)) continue
      // a lamp that changed belongs to a halt near the camera (its dial, centre or lens)
      const x = mat[i * 16 + 12], z = mat[i * 16 + 14]
      const owner = near.some((n) => {
        trackAt(n.board, t)
        return (t.x - x) ** 2 + (t.z - z) ** 2 < 80 * 80
      })
      assert.ok(owner, `lamp ${i} changed ${Math.hypot(x - camX, z - camZ).toFixed(0)} m from the camera, near no near halt`)
    }
    assert.equal(amberOn, dial, `at ${h.name}: ${amberOn} amber lamps lit for dials showing ${dial}`)
    assert.equal(greenOn, green, `at ${h.name}: ${greenOn} green lamps for ${green} green centres and clear lenses`)
    // back to dark for the next camera: switched off, the near dials go dark and the lenses red
    fx.update(now + 0.5, 0.016, camX, camZ, false)
    for (let i = 0; i < mesh.count; i++) assert.ok(!is(i, LAMP.amberOn) && !is(i, LAMP.greenOn), `lamp ${i} still lit with the feature off`)
  }
})
