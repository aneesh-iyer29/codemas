/**
 * The memory rider (src/features/sled/memoryRider.ts; sled.md §6 "Always alive", build-sled.md item 10). Its wait runs
 * only while the local player walks near the run. At either end of its cap it rides the Guide's line to the finish with
 * no crash, glides in to the porch and fades out there. It leaves, fading where it is, once the local player starts an
 * activity. The same ride comes out the same at any frame rate.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nearRun, resetRider, rider, RIDER, startRider, stepRider } from '../../src/features/sled/memoryRider'
import { PORCH, worldToPoi } from '../../src/world/sectors/mill/anchors'
import { frameAt, RUN_LEN, type RunFrame } from '../../src/world/sectors/mill/run'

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
