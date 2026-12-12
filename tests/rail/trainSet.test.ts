/**
 * The trains on screen (trainSet.ts): a train is drawn in full while its middle coach is within NEAR of the camera and
 * as five far boxes beyond, each train's steam stays in its own ring of puffs, and the cars near the walker push it as
 * moving blockers, not while the line is hidden. Node has no canvas, so the tender plates' atlas gets a stand-in.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import '../../src/world/shape.ts'
import { player } from '../../src/lib/runtime.ts'
import { CHIMNEY } from '../../src/world/rail/cars.ts'
import { CAR, CARS } from '../../src/world/rail/rollingStock.ts'
import { PARKED, TRAINS } from '../../src/world/rail/timetable.ts'
import { NEAR, TrainSet, trainJobs } from '../../src/world/rail/trainSet.ts'

// a 2d context that draws nothing: any method is a no-op, measureText a fixed width
const ctx = new Proxy({} as Record<string | symbol, unknown>, {
  get: (o, k) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 40, actualBoundingBoxAscent: 30, actualBoundingBoxDescent: 8 }) : () => undefined),
  set: (o, k, v) => ((o[k] = v), true),
})
;(globalThis as Record<string, unknown>).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) }

const N = TRAINS + PARKED
let built: TrainSet | null = null
function trainSet(): TrainSet {
  if (built) return built
  for (const job of trainJobs((s) => (built = s))) job.run()
  assert.ok(built, 'no train set')
  return built
}
const camera = (x: number, y: number, z: number, at: THREE.Vector3) => {
  const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.5, 5000)
  c.position.set(x, y, z)
  c.lookAt(at)
  c.updateMatrixWorld()
  return c
}
const carPos = (m: Float32Array, i: number) => new THREE.Vector3(m[i * 16 + 12], m[i * 16 + 13], m[i * 16 + 14])
const mesh = (ts: TrainSet, name: string) => {
  const m = ts.group.getObjectByName(name)
  assert.ok(m instanceof THREE.InstancedMesh, `no ${name}`)
  return m
}

test('a train is drawn in full while its middle coach is within NEAR of the camera, as far boxes beyond', () => {
  const ts = trainSet()
  const t = 1000
  ts.update(t, 0, camera(0, 500, 0, new THREE.Vector3()))
  const m = Float32Array.from(ts.mats[0])
  const engine = carPos(m, 0), middle = carPos(m, 2)
  // behind the train, looking at it: the middle coach just inside NEAR, the engine some 20 m further, past it
  const back = middle.clone().sub(engine).setY(0).normalize()
  const engineSlot = () => Array.from(mesh(ts, 'train-engine').instanceMatrix.array.slice(0, 16))
  for (const [dist, full] of [[NEAR - 12, true], [30, true], [NEAR + 60, false]] as const) {
    const p = middle.clone().addScaledVector(back, dist)
    ts.update(t, 0, camera(p.x, middle.y + 4, p.z, middle))
    const eng = mesh(ts, 'train-engine')
    if (full) {
      if (dist > NEAR / 2) assert.ok(p.distanceTo(engine) > NEAR, 'the engine is past NEAR from the camera')
      assert.ok(ts.near >= 1 && eng.count >= 1, `${dist} m from its middle coach: ${ts.near} trains in full`)
      // trains go into the instances in order, so train 0 is the first engine
      assert.deepEqual(engineSlot(), Array.from(m.slice(0, 16)), `${dist} m: train 0 is not the first full train`)
    } else {
      const far = mesh(ts, 'train-far')
      assert.ok(ts.far >= 1 && far.count === ts.far * CARS, `${dist} m: ${ts.far} far trains, ${far.count} far boxes`)
      // the first far box is train 0's engine, lifted 0.3 m along its up
      const a = far.instanceMatrix.array
      const want = engine.clone().add(new THREE.Vector3(m[4], m[5], m[6]).multiplyScalar(0.3))
      assert.ok(new THREE.Vector3(a[12], a[13], a[14]).distanceTo(want) < 1e-3, `${dist} m: the first far box is not train 0's engine`)
    }
  }
  // looking away, it isn't drawn at all
  const p = middle.clone().addScaledVector(back, 40)
  ts.update(t, 0, camera(p.x, middle.y + 4, p.z, p.clone().addScaledVector(back, 10)))
  assert.notDeepEqual(engineSlot().slice(12, 15), Array.from(m.slice(12, 15)), 'drawn while out of view')
})

test('each train’s steam stays in its own ring of puffs, each born at its own chimney', () => {
  const ts = trainSet()
  const steam = mesh(ts, 'train-steam')
  const puffs = steam.count / N
  assert.ok(Number.isInteger(puffs) && puffs >= 8, `${steam.count} puff slots for ${N} trains`)
  const cam = camera(0, 600, 0, new THREE.Vector3())
  // the chimneys each frame, by the clock the puffs record
  const chimneys = new Map<number, THREE.Vector3[]>()
  const [cx, cy, cz] = CHIMNEY
  let clock = 0
  for (let f = 0; f < 400; f++) {
    const dt = 0.1
    ts.update(2000 + f * dt, dt, cam)
    clock += dt
    chimneys.set(
      Math.fround(clock),
      ts.mats.map((m) => new THREE.Vector3(m[0] * cx + m[4] * cy + m[8] * cz + m[12], m[1] * cx + m[5] * cy + m[9] * cz + m[13], m[2] * cx + m[6] * cy + m[10] * cz + m[14])),
    )
  }
  const a = steam.geometry.attributes.aPuff as THREE.InstancedBufferAttribute
  const mat = steam.instanceMatrix.array
  let checked = 0
  for (let j = 0; j < steam.count; j++) {
    const born = a.getX(j)
    if (born < -1000) continue // never used
    const k = Math.floor(j / puffs), at = chimneys.get(born)
    assert.ok(at, `slot ${j}: born at ${born}, no frame then`)
    const d = new THREE.Vector3(mat[j * 16 + 12], mat[j * 16 + 13], mat[j * 16 + 14]).distanceTo(at[k])
    assert.ok(d < 0.01, `slot ${j} (train ${k}'s ring): ${d.toFixed(2)} m from train ${k}'s chimney when it was born`)
    checked++
  }
  assert.ok(checked >= N * puffs * 0.9, `${checked} puffs checked`)
})

test('the cars near the walker push it as moving blockers, and none while the line is hidden', () => {
  const ts = trainSet()
  ts.update(3000, 0, camera(0, 500, 0, new THREE.Vector3()))
  const m = ts.mats[1]
  const out = Array.from({ length: 30 }, () => ({ x: 0, z: 0, hx: 0, hz: 0, yaw: 0 }))
  const saved = player.pos.clone()
  try {
    const middle = carPos(m, 2)
    player.pos.set(middle.x + 1, middle.y, middle.z)
    const n = ts.fill(out)
    assert.ok(n >= 3 && n <= out.length, `${n} blockers by train 1's middle coach`)
    const box = out.slice(0, n).find((b) => Math.abs(b.x - middle.x) < 1e-4 && Math.abs(b.z - middle.z) < 1e-4)
    assert.ok(box, 'no box at the middle coach')
    assert.equal(box.hx, CAR.length[2] / 2 + 0.25)
    assert.equal(box.hz, 1.45)
    assert.ok(Math.abs(box.yaw - Math.atan2(-m[34], m[32])) < 1e-6, 'the box is not turned with the coach')
    // every box is a car within reach
    for (const b of out.slice(0, n)) assert.ok(Math.hypot(b.x - player.pos.x, b.z - player.pos.z) <= 15 + b.hx + 1e-6)
    ts.blocking = false
    assert.equal(ts.fill(out), 0, 'blockers while the line is hidden')
    ts.blocking = true
    player.pos.set(middle.x + 400, middle.y, middle.z)
    const far = ts.fill(out)
    assert.ok(out.slice(0, far).every((b) => Math.hypot(b.x - player.pos.x, b.z - player.pos.z) <= 15 + b.hx + 1e-6), 'a blocker out of reach')
  } finally {
    player.pos.copy(saved)
    ts.blocking = true
  }
})
