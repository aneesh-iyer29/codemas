/**
 * The trains as moving blockers (transitions.ts movingPush, trainSet.ts fill): a car's side pushes the walker
 * straight out, and its end faces are a 45° wedge, so a train running into a walker who stands on the line sheds them
 * to the side within hz + r of travel instead of carrying them ahead.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import '../../src/world/shape.ts'
import { player } from '../../src/lib/runtime.ts'
import { movingPush, registerMovingBlockers } from '../../src/activity/transitions.ts'
import { PERIOD, trainState } from '../../src/world/rail/timetable.ts'
import { ringLength } from '../../src/world/rail/route.ts'
import { newTrackAt, trackAt } from '../../src/world/rail/kit.ts'
import { TrainSet, trainJobs } from '../../src/world/rail/trainSet.ts'
import { lineCoords } from './probe.ts'

const R = 0.38 // the walker's capsule radius (Player.tsx CAPSULE_R)

test('a box pushes a capsule straight out of its side, and out and as far aside from an end face', () => {
  const box = { x: 10, z: -4, hx: 5, hz: 1.45, yaw: 0.6 }
  const off = registerMovingBlockers((out) => (Object.assign(out[0], box), 1))
  try {
    const c = Math.cos(box.yaw), s = Math.sin(box.yaw)
    // box-local (lx, lz) to world: the inverse of movingPush's turn
    const at = (lx: number, lz: number) => [box.x + lx * c + lz * s, box.z - lx * s + lz * c] as const
    const push = { x: 0, z: 0 }
    const local = () => [push.x * c - push.z * s, push.x * s + push.z * c]
    // 0.1 m into the side face: out by 0.1, straight
    assert.ok(movingPush(...at(1, box.hz + R - 0.1), R, push))
    let [lx, lz] = local()
    assert.ok(Math.abs(lx) < 1e-9 && Math.abs(lz - 0.1) < 1e-9, `side: (${lx}, ${lz})`)
    // 0.1 m into the end face, 0.3 m off the middle: out 0.1 along and 0.1 aside, on its own side
    assert.ok(movingPush(...at(box.hx + R - 0.1, -0.3), R, push))
    ;[lx, lz] = local()
    assert.ok(Math.abs(lx - 0.1) < 1e-9 && Math.abs(lz + 0.1) < 1e-9, `end: (${lx}, ${lz})`)
    assert.ok(!movingPush(...at(box.hx + R + 0.01, 0), R, push), 'a push from outside the box')
  } finally {
    off()
  }
})

// a 2d context that draws nothing, for the tender plates' atlas (trainSet.test.ts has the same)
const ctx = new Proxy({} as Record<string | symbol, unknown>, {
  get: (o, k) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 40, actualBoundingBoxAscent: 30, actualBoundingBoxDescent: 8 }) : () => undefined),
  set: (o, k, v) => ((o[k] = v), true),
})
;(globalThis as Record<string, unknown>).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) }

test('a running train sheds a walker standing on the line ahead to the side, at 60 and 30 frames a second', () => {
  let ts: TrainSet | null = null
  for (const job of trainJobs((s) => (ts = s))) job.run()
  assert.ok(ts)
  const set: TrainSet = ts
  const off = registerMovingBlockers(set.fill)
  const saved = player.pos.clone()
  const L = ringLength(), st = { k: 0, frontS: 0, speed: 0, stop: 0, nextStop: 0, etaNext: 0, dwellLeft: 0 }
  const along = (s: number, ref: number) => ((((s - ref) % L) + L * 1.5) % L) - L / 2
  // the first moment of each run between halts at which train 0 is past 10 m/s and stays over 8 m/s for 4 s
  const runs: number[] = []
  for (let t = 0; t < PERIOD; t += 0.5) {
    if (trainState(0, t, st).stop >= 0 || st.speed < 10) continue
    let ok = true
    for (let u = 0.5; u <= 4 && ok; u += 0.5) ok = trainState(0, t + u, st).stop < 0 && st.speed >= 8
    if (!ok) continue
    runs.push(t)
    while (t < PERIOD && trainState(0, t, st).stop < 0) t += 0.5
  }
  assert.ok(runs.length >= 8, `only ${runs.length} runs over 10 m/s`)
  const cam = new THREE.PerspectiveCamera(60, 1, 0.5, 5000)
  cam.position.set(0, 600, 0)
  cam.lookAt(0, 0, 0)
  const tp = newTrackAt(), tc = { s: 0, d: 0 }, push = { x: 0, z: 0 }
  const clear = 1.45 + R - 0.1 // off the line: out of the cars' 1.45 m half-width, less the chords' few cm on a curve
  try {
    for (const t0 of [runs[0], runs[runs.length >> 1], runs[runs.length - 1]])
      for (const fps of [60, 30])
        for (const d0 of [0.02, -0.4, 0.9, -1.3]) {
          const what = `t ${t0}, ${fps} fps, d ${d0}`
          trainState(0, t0, st)
          trackAt(st.frontS + 12, tp) // 12 m ahead of the nose: about a second to contact
          let x = tp.x + tp.ox * d0, z = tp.z + tp.oz * d0
          let contactS = NaN, cleared = NaN
          for (let f = 0; f * (1 / fps) < 4; f++) {
            set.update(t0 + f / fps, 1 / fps, cam)
            player.pos.set(x, 0, z)
            if (movingPush(x, z, R, push)) {
              if (Number.isNaN(contactS)) contactS = lineCoords(x, z, tc).s
              x += push.x
              z += push.z
            }
            if (!Number.isNaN(contactS) && Number.isNaN(cleared) && Math.abs(lineCoords(x, z, tc).d) >= clear)
              cleared = along(tc.s, contactS)
          }
          assert.ok(!Number.isNaN(contactS), `${what}: the train never reached the walker`)
          assert.ok(!Number.isNaN(cleared), `${what}: still on the line after 4 s, at d ${lineCoords(x, z, tc).d.toFixed(2)}`)
          // the wedge sheds a capsule within hz + r of travel, carrying it as far again along the line
          assert.ok(cleared < 1.45 + R + 0.5, `${what}: carried ${cleared.toFixed(2)} m along the line before it was off`)
          assert.ok(Math.abs(lineCoords(x, z, tc).d) >= clear, `${what}: back on the line at d ${tc.d.toFixed(2)}`)
        }
  } finally {
    off()
    player.pos.copy(saved)
  }
})
