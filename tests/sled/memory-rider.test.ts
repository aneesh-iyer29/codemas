/**
 * The memory rider (src/features/sled/memoryRider.ts; sled.md §6 "Always alive", build-sled.md item 10). Its wait runs
 * only while the local player walks near the run. At either end of its cap it rides the Guide's line to the finish with
 * no crash, glides in to the porch and fades out there. It leaves, fading where it is, once the local player starts an
 * activity. The same ride comes out the same at any frame rate. Its runners sit on the drawn snow through the banks
 * (pitch and roll from the snow, as the ride's own sled; the review of memory-rider: pitched by the grade alone they sat
 * up to 9.5 cm off it). It is drawn in deep amber at 0.6 behind a depth-only pass of itself (riderArt.ts; the lead's
 * 07:19 call: readable from the fields, and not X-rayed up close).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { nearRun, resetRider, rider, RIDER, startRider, stepRider } from '../../src/features/sled/memoryRider'
import { riderFrame, riderGeometry, riderMesh } from '../../src/features/sled/riderArt'
import { glideY } from '../../src/features/sled/glide'
import { PORCH, worldToPoi } from '../../src/world/sectors/mill/anchors'
import { courseUV, frameAt, halfWidth, RUN_LEN, SHOULDER, type RunFrame } from '../../src/world/sectors/mill/run'
import { runSurfaceY } from '../../src/world/sectors/mill/ground'

const always = (v: number) => () => v

type Ride = { cap: number; finish: number | null; leftEarly: boolean; end: { x: number; z: number }; glideS: number; maxAlpha: number; fadeS: number; shown: number }

/** One whole ride at frame dt `dt` (or a list of dts, cycled), from the top until it is gone again. */
function ride(r: number, dt: number | number[]): Ride {
  const dts = Array.isArray(dt) ? dt : [dt]
  startRider(always(r))
  const cap = rider.cap
  let t = 0, i = 0, leftEarly = false, glideAt = -1, fadeAt = -1, maxAlpha = 0, shown = 0
  const end = { x: 0, z: 0 }
  while (t < 200) {
    const d = dts[i++ % dts.length]
    const was = rider.phase
    const on = stepRider(d, true, true, always(0.5))
    t += d
    if (!on) break
    shown++
    maxAlpha = Math.max(maxAlpha, rider.alpha)
    if (was === 'ride' && rider.phase === 'glide') glideAt = t
    if (rider.leaving && fadeAt < 0) {
      fadeAt = t
      if (rider.phase !== 'glide') leftEarly = true
      end.x = rider.x
      end.z = rider.z
    }
  }
  return { cap, finish: rider.finish, leftEarly, end, glideS: fadeAt - glideAt, maxAlpha, fadeS: t - fadeAt, shown }
}

test('its wait runs only while the local player walks near the run, and is drawn from 100–160 s', () => {
  resetRider(130)
  for (let t = 0; t < 200; t += 1 / 30) assert.equal(stepRider(1 / 30, false, true), false, 'far off: it waits')
  for (let t = 0; t < 200; t += 1 / 30) assert.equal(stepRider(1 / 30, true, false), false, 'in an activity: it waits')
  assert.equal(rider.phase, 'wait')
  assert.equal(rider.wait, 130)
  let t = 0
  while (rider.phase === 'wait' && t < 300) {
    stepRider(1 / 30, true, true)
    t += 1 / 30
  }
  assert.equal(rider.phase, 'ride')
  assert.ok(Math.abs(t - 130) < 0.05, `it set off after ${t.toFixed(2)} s of walking near`)
  resetRider(undefined, always(0))
  assert.equal(rider.wait, RIDER.waitMin)
  resetRider(undefined, always(1))
  assert.equal(rider.wait, RIDER.waitMax)
  assert.equal(stepRider(1 / 30, true, true), false, 'waiting, it is not drawn')
})

test('at either end of its cap it rides to the finish with no crash, glides in to the porch and fades out there', () => {
  for (const r of [0, 0.999]) {
    const out = ride(r, 1 / 60)
    const P = worldToPoi(out.end.x, out.end.z, { x: 0, z: 0 })
    console.log(
      `  cap ${out.cap.toFixed(2)} m/s: finish ${out.finish?.toFixed(1)} s, glide ${out.glideS.toFixed(1)} s, stopped ${Math.hypot(P.x - PORCH.x, P.z - PORCH.z).toFixed(2)} m from the porch, fade ${out.fadeS.toFixed(2)} s`,
    )
    assert.ok(out.cap >= RIDER.capMin && out.cap <= RIDER.capMax)
    assert.equal(out.leftEarly, false, `cap ${out.cap.toFixed(2)}: it stopped before the porch (a crash?)`)
    assert.ok(out.finish !== null && out.finish >= 52 && out.finish <= 70, `cap ${out.cap.toFixed(2)}: finish ${out.finish}`)
    assert.ok(Math.hypot(P.x - PORCH.x, P.z - PORCH.z) < 0.3, `it stops on the porch: (${P.x.toFixed(2)}, ${P.z.toFixed(2)})`)
    assert.ok(out.glideS > 5 && out.glideS < 40, `glide ${out.glideS.toFixed(1)} s`)
    assert.equal(out.maxAlpha, 1)
    assert.ok(out.fadeS <= RIDER.fadeOut + 0.05, `fade ${out.fadeS.toFixed(2)} s`)
    assert.equal(rider.phase, 'wait')
    assert.equal(rider.wait, (RIDER.waitMin + RIDER.waitMax) / 2, 'then the next wait is drawn')
  }
  // the faster cap gets down sooner
  assert.ok(ride(0.999, 1 / 60).finish! < ride(0, 1 / 60).finish!)
})

test('it leaves, fading where it is, once the local player starts an activity, and waits while they are busy', () => {
  startRider(always(0.5))
  for (let t = 0; t < 8; t += 1 / 60) stepRider(1 / 60, true, true)
  assert.equal(rider.phase, 'ride')
  assert.equal(rider.alpha, 1)
  const s0 = rider.s
  let t = 0
  while (stepRider(1 / 60, true, false, always(0)) && t < 5) t += 1 / 60
  assert.ok(t <= RIDER.fadeOut + 0.02, `gone after ${t.toFixed(2)} s`)
  assert.ok(rider.s > s0, 'it slid on while it faded')
  assert.equal(rider.phase, 'wait')
  assert.equal(rider.wait, RIDER.waitMin)
  for (let k = 0; k < 600; k++) assert.equal(stepRider(1, true, false), false)
  assert.equal(rider.wait, RIDER.waitMin, 'the wait stands still while the player is busy')
})

test('the same ride at 30, 60 and 144 fps, and at a ragged frame rate: the same finish, the same stop', () => {
  const runs = [1 / 30, 1 / 60, 1 / 144, [1 / 30, 1 / 144, 1 / 61, 1 / 90, 1 / 15, 1 / 120, 1 / 47]].map((dt) => ride(0.5, dt))
  for (const r of runs) {
    assert.ok(r.finish !== null)
    assert.ok(Math.abs(r.finish - runs[0].finish!) < 1e-9, `finish ${r.finish} vs ${runs[0].finish}`)
    assert.ok(Math.hypot(r.end.x - runs[0].end.x, r.end.z - runs[0].end.z) < 0.01)
  }
})

test('near the run is within 450 m of its centreline', () => {
  const F: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }
  for (let s = 0; s <= RUN_LEN; s += 37) {
    frameAt(s, F)
    assert.ok(nearRun(F.x, F.z))
    assert.ok(nearRun(F.x + F.rx * 440, F.z + F.rz * 440), `440 m to the side at s ${s}`)
  }
  // the run's far side of the world and the other side of the tree
  assert.equal(nearRun(-600, 400), false)
  frameAt(RUN_LEN / 2, F)
  let far = 0
  for (let a = 0; a < Math.PI * 2; a += 0.1) if (!nearRun(F.x + Math.cos(a) * 1200, F.z + Math.sin(a) * 1200)) far++
  assert.ok(far > 40, `1.2 km from the run's middle is mostly out of range (${far} of 63)`)
})

/** The drawn snow under world (x, z): the run's surface on it, the glide's ground off it. */
const uv = { s: 0, d: 0 }
const snow = (x: number, z: number) => (courseUV(x, z, uv) && uv.s <= RUN_LEN && Math.abs(uv.d) <= halfWidth(uv.s) + SHOULDER ? runSurfaceY(uv.s, uv.d, x, z) : glideY(x, z))
/** The drawn sled's lowest corners, as its geometry has them (the runners' steel soles, the bottom of riderGeometry:
 *  sledProp.ts), and each one's gap to the snow (m) with the rider's mesh posed as riderFrame poses it (its place and
 *  angles, in riderMesh's own order). */
const SOLE = (() => {
  const p = riderGeometry().getAttribute('position')
  let lo = Infinity
  for (let i = 0; i < p.count; i++) lo = Math.min(lo, p.getY(i))
  const at = new Map<string, THREE.Vector3>()
  for (let i = 0; i < p.count; i++)
    if (p.getY(i) < lo + 1e-6) at.set(`${p.getX(i).toFixed(3)} ${p.getZ(i).toFixed(3)}`, new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)))
  return [...at.values()]
})()
const posed = riderMesh(), corner = new THREE.Vector3()
function soleGaps(): number[] {
  posed.position.set(rider.x, rider.y, rider.z)
  posed.rotation.set(rider.pitch, rider.yaw, rider.roll)
  posed.updateMatrix()
  return SOLE.map((c) => {
    corner.copy(c).applyMatrix4(posed.matrix)
    return corner.y - snow(corner.x, corner.z)
  })
}

test('its runners sit on the drawn snow through the banks: every end within 5 cm on every frame of a ride', () => {
  assert.equal(SOLE.length, 8, 'two soles, four corners each')
  for (const r of [0, 0.5, 1]) {
    startRider(always(r))
    let worst = 0, at = 0, frames = 0
    while (rider.phase === 'ride' && frames < 60 * 120) {
      stepRider(1 / 60, true, true, always(0.5))
      if (rider.phase !== 'ride') break
      frames++
      for (const g of soleGaps()) {
        // (a gap that isn't a number would never measure worse than the last)
        assert.ok(Number.isFinite(g), `cap ${rider.cap.toFixed(2)}: no pose to measure at s ${rider.s.toFixed(1)} (pitch ${rider.pitch}, roll ${rider.roll})`)
        if (Math.abs(g) > Math.abs(worst)) {
          worst = g
          at = rider.s
        }
      }
    }
    assert.ok(frames > 60 * 40, `a whole ride: ${frames} frames`)
    assert.ok(Math.abs(worst) <= 0.05, `cap ${rider.cap.toFixed(2)}: a runner end ${(worst * 100).toFixed(1)} cm off the snow at s ${at.toFixed(1)}`)
  }
  resetRider()
})

test('the glide eases any tilt out: pitch and roll level off on the way to the porch', () => {
  startRider(always(0.5))
  let n = 0
  while (rider.phase === 'ride' && n++ < 60 * 120) stepRider(1 / 60, true, true, always(0.5))
  assert.equal(rider.phase, 'glide')
  // as if it came off the line on a tilt
  rider.pitch = 0.2
  rider.roll = -0.2
  for (let i = 0; i < 60; i++) stepRider(1 / 60, true, true, always(0.5))
  assert.ok(Math.abs(rider.pitch) < 0.01 && Math.abs(rider.roll) < 0.01, `pitch ${rider.pitch.toFixed(3)}, roll ${rider.roll.toFixed(3)} after 1 s of the glide`)
  resetRider()
})

test('drawn in deep amber at 0.6, behind a depth-only pass of itself that moves, shows and hides with it', () => {
  const m = riderMesh()
  const glow = m.material as THREE.MeshBasicMaterial
  assert.equal(glow.color.getHexString(), new THREE.Color('#ff9a1f').getHexString())
  assert.equal(RIDER.opacity, 0.6)
  assert.equal(glow.transparent, true)
  assert.equal(glow.depthWrite, false, 'the glow writes no depth')
  assert.equal(m.children.length, 1)
  const depth = m.children[0] as THREE.Mesh
  const dm = depth.material as THREE.MeshBasicMaterial
  assert.equal(depth.geometry, riderGeometry(), 'the same silhouette')
  assert.equal(dm.colorWrite, false, 'no colour')
  assert.equal(dm.depthWrite, true, "the silhouette's nearest depth")
  assert.equal(dm.transparent, true, 'in the transparent queue: after the opaque world it blends over')
  assert.equal(depth.renderOrder, m.renderOrder - 1, 'one step ahead of the glow')
  assert.deepEqual([depth.position.toArray(), depth.rotation.toArray().slice(0, 3)], [[0, 0, 0], [0, 0, 0]], 'at the glow\'s own place')
  assert.equal(m.visible, false, 'hidden until one sets off')
  // a frame of a ride: the pose (roll included) and the opacity times the fade-in
  const F: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }
  frameAt(200, F)
  const cam = new THREE.Vector3(F.x, 0, F.z)
  startRider(always(0.5))
  for (let i = 0; i < 30; i++) riderFrame(m, cam, 1 / 60)
  assert.equal(m.visible, true)
  assert.deepEqual([m.position.x, m.position.y, m.position.z], [rider.x, rider.y, rider.z])
  assert.deepEqual([m.rotation.x, m.rotation.y, m.rotation.z, m.rotation.order], [rider.pitch, rider.yaw, rider.roll, 'YXZ'])
  assert.ok(rider.alpha > 0 && rider.alpha < 1)
  assert.ok(Math.abs(glow.opacity - 0.6 * rider.alpha) < 1e-9)
  resetRider()
  riderFrame(m, cam, 1 / 60)
  assert.equal(m.visible, false, 'waiting again: hidden, and its depth pass with it')
})
