/**
 * The sled run's course data (src/world/sectors/mill/run.ts) against the world it is carved into, and the physics'
 * edge rules (src/features/sled/physics.ts). build-sled.md verification 3.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  OBSTACLES,
  RIBBON_LIFT,
  RUN_LEN,
  SHOULDER,
  courseUV,
  frameAt,
  halfWidth,
  inCorridor,
  midS,
  surfaceY,
  toWorld,
  POI_X,
  POI_Z,
  type RunFrame,
} from '../../src/world/sectors/mill/run'
import { DT, EASIER, STEP_CRASH, STEP_OK, TUNING, newHit, newState, step, type SledInput, type Tuning } from '../../src/features/sled/physics'
import { groundHeight, rng } from '../../src/world/shape'
import { BIOMES } from '../../src/world/sectors/biomes'
import { clockPos, POIS } from '../../src/lib/config'

test('frameAt is continuous: position, tangent and the offset frame have no jumps', () => {
  const a: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }, b: RunFrame = { ...a }
  const h = 0.01
  let worstP = 0, worstT = 0, worstOff = 0
  for (let s = -20; s < RUN_LEN + 10; s += h) {
    frameAt(s, a)
    frameAt(s + h, b)
    worstP = Math.max(worstP, Math.hypot(b.x - a.x, b.z - a.z))
    worstT = Math.max(worstT, Math.hypot(b.tx - a.tx, b.tz - a.tz))
    assert.ok(Math.abs(Math.hypot(a.tx, a.tz) - 1) < 1e-9, 'unit tangent')
    assert.ok(Math.abs(a.rx + a.tz) < 1e-12 && Math.abs(a.rz - a.tx) < 1e-12, 'R = (−tz, tx)')
    for (const d of [-10, 10]) {
      const off = Math.hypot(b.x + b.rx * d - (a.x + a.rx * d), b.z + b.rz * d - (a.z + a.rz * d))
      worstOff = Math.max(worstOff, off)
    }
  }
  assert.ok(worstP <= h * 1.0001, `position step ${worstP}`)
  assert.ok(worstT < 0.002, `tangent step ${worstT}`)
  assert.ok(worstOff < 0.02, `offset (d ±10) step ${worstOff}`)
})

test('the run sits where the design puts it: the top at u 840, the finish arch at POI-local (7, −48)', () => {
  const f: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }
  frameAt(0, f)
  assert.ok(Math.hypot(f.x - 730.5, f.z + 414.8) < 0.2)
  frameAt(498, f)
  const lx = 0.5 * (f.x - POI_X) + 0.8660254 * (f.z - POI_Z), lz = -0.8660254 * (f.x - POI_X) + 0.5 * (f.z - POI_Z)
  assert.ok(Math.hypot(lx - 7, lz + 48) < 0.3, `arch at ${lx}, ${lz}`)
  // the POI centre run.ts measures the pad's ring from is the Mill's in config
  const mill = POIS.find((p) => p.id === 'mill')
  assert.ok(mill)
  const [px, pz] = clockPos(mill.hour)
  assert.ok(Math.hypot(px - POI_X, pz - POI_Z) < 1e-6)
})

test('surfaceY sits RIBBON_LIFT above the carved ground under the ribbon (±5 cm), pad ring included', () => {
  const rand = rng(77)
  const p = { x: 0, y: 0, z: 0 }
  let worst = 0, at = ''
  for (let i = 0; i < 500; i++) {
    const s = rand() * RUN_LEN
    const w = halfWidth(s) + 3
    const d = (rand() * 2 - 1) * w
    toWorld(s, d, p)
    const e = Math.abs(p.y - (groundHeight(p.x, p.z) + RIBBON_LIFT))
    if (e > worst) {
      worst = e
      at = `s ${s.toFixed(1)} d ${d.toFixed(1)}`
    }
    assert.ok(Math.abs(surfaceY(s, d) - p.y) < 1e-9)
  }
  assert.ok(worst <= 0.05, `worst ${worst.toFixed(3)} m at ${at}`)
})

test('courseUV inverts toWorld across the run and its shoulders', () => {
  const p = { x: 0, y: 0, z: 0 }, o = { s: 0, d: 0 }
  for (let s = 0; s <= RUN_LEN; s += 3.7) {
    for (const d of [-halfWidth(s) - 3, -2.2, 0, 4.1, halfWidth(s) + 3]) {
      toWorld(s, d, p)
      assert.ok(courseUV(p.x, p.z, o), `hit at s ${s} d ${d}`)
      assert.ok(Math.abs(o.s - s) < 0.05 && Math.abs(o.d - d) < 0.05, `s ${s} d ${d} → ${o.s} ${o.d}`)
    }
  }
  assert.equal(courseUV(0, 0, o), false)
})

test('the mill biome vetoes the shared pines on the run, its shoulders and the course treeline only', () => {
  const veto = BIOMES[2].pineVeto
  assert.ok(veto)
  const p = { x: 0, y: 0, z: 0 }
  for (let s = 0; s <= RUN_LEN; s += 11) {
    toWorld(s, halfWidth(s) + 8.5, p)
    assert.equal(veto(p.x, p.z, Math.hypot(p.x, p.z)), true)
    toWorld(s, -(halfWidth(s) + 10), p)
    assert.equal(veto(p.x, p.z, Math.hypot(p.x, p.z)), false)
    assert.equal(inCorridor(p.x, p.z, 9), false)
  }
})

test('obstacles are sorted along the run', () => {
  for (let i = 1; i < OBSTACLES.length; i++) assert.ok(midS(OBSTACLES[i]) >= midS(OBSTACLES[i - 1]))
})

/** Hold a sled at (s, d) heading straight down and step it once. */
function oneStep(s: number, d: number, tune: Tuning) {
  const st = newState(s, d)
  st.v = 6
  const inp: SledInput = { steer: 0, brake: false, push: false }
  const hit = newHit()
  return { r: step(st, inp, tune, DT, hit), hit, st }
}

test('the crash line is at |d| = w + 2.5 (and 1.5 m further out on the easier run); the shoulder slows you', () => {
  for (const s of [30, 140, 260, 340, 470, 490]) {
    // pick spots clear of obstacles
    const w = halfWidth(s)
    for (const side of [-1, 1]) {
      const inside = oneStep(s, side * (w + SHOULDER - 0.05), TUNING)
      assert.equal(inside.r, STEP_OK, `s ${s} inside the line`)
      const outside = oneStep(s, side * (w + SHOULDER + 0.05), TUNING)
      assert.equal(outside.r, STEP_CRASH, `s ${s} past the line`)
      assert.equal(outside.hit.cause, 'edge')
      const easier = oneStep(s, side * (w + SHOULDER + 1.4), { ...TUNING, ...EASIER })
      assert.equal(easier.r, STEP_OK, `s ${s} easier, inside its line`)
      const easierOut = oneStep(s, side * (w + SHOULDER + 1.6), { ...TUNING, ...EASIER })
      assert.equal(easierOut.r, STEP_CRASH, `s ${s} easier, past its line`)
    }
    const groomed = oneStep(s, 0.4 * w, TUNING), shoulder = oneStep(s, w + 1, TUNING)
    assert.ok(shoulder.st.v < groomed.st.v - (3 * DT) * 0.9, `s ${s} shoulder drag`)
  }
})
