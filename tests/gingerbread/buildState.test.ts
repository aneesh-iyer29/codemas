/**
 * Build mode's shared state (buildState.ts; gingerbread.md §2, §3.5): which station a start means, where each one is
 * in the world, which way the builder and the house face, the house resting on its turntable with picking and the
 * camera's target riding on the same matrix, resetView, and the live region and the reason chip.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { canvasGestures } from '../../src/activity/index.ts'
import {
  cameraTarget,
  model,
  pickSurface,
  placeModel,
  resetView,
  say,
  showChip,
  stationNumber,
  stationWorld,
  useBuildUi,
  view,
} from '../../src/features/gingerbread/buildState.ts'
import { BOARD_T, CAM, HOUSE_Z, MODEL_SCALE, S, starter } from '../../src/features/gingerbread/format.ts'
import { STAND_X, STATIONS, TURNTABLE_TOP, poiToWorld } from '../../src/features/gingerbread/plots.ts'

const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) < eps

test('a start means station 1–4 as a number or a string; anything else means the nearest station', () => {
  assert.equal(stationNumber(2, 0, 0), 2)
  assert.equal(stationNumber('3', 0, 0), 3)
  const [x1, z1] = poiToWorld(STAND_X, STATIONS[0].z)
  assert.equal(stationNumber(4, x1, z1), 4, 'station 4 though 1 is nearer')
  assert.equal(stationNumber(4.4, x1, z1), 4)
  assert.equal(stationNumber(1, 1e4, 1e4), 1)
  STATIONS.forEach((s, j) => {
    const [x, z] = poiToWorld(STAND_X, s.z)
    for (const bad of [undefined, null, 0, 5, 'x', NaN, -1]) assert.equal(stationNumber(bad, x, z), j + 1, `${bad} at ${j + 1}`)
  })
})

test('each station in the world: its turntable from plots.ts, its stand spot on the stand line; past the ends, the end', () => {
  STATIONS.forEach((s, j) => {
    const st = stationWorld(j + 1)
    const [tx, tz] = poiToWorld(s.x, s.z)
    const [sx, sz] = poiToWorld(STAND_X, s.z)
    assert.ok(near(st.tx, tx) && near(st.tz, tz) && near(st.sx, sx) && near(st.sz, sz), `station ${j + 1}`)
    assert.ok(near(st.top - st.floor, TURNTABLE_TOP))
    assert.equal(stationWorld(j + 1), st, 'the same object every call')
  })
  assert.equal(stationWorld(0), stationWorld(1))
  assert.equal(stationWorld(99), stationWorld(STATIONS.length))
})

test('the builder faces the turntable, and the house front faces the builder at turn 0; half a turn shows its back', () => {
  for (let n = 1; n <= STATIONS.length; n++) {
    const st = stationWorld(n)
    const k = Math.hypot(st.tx - st.sx, st.tz - st.sz)
    const fx = -Math.sin(st.yaw)
    const fz = -Math.cos(st.yaw)
    assert.ok((fx * (st.tx - st.sx) + fz * (st.tz - st.sz)) / k > 0.999, `station ${n} faces its table`)
    assert.ok(k > 0.5 && k < 3, `the stand spot is ${k} m from the turntable`)
    resetView(n)
    placeModel()
    const front = new THREE.Vector3(0, 0, 1).transformDirection(model.matrix)
    assert.ok((front.x * (st.sx - st.tx) + front.z * (st.sz - st.tz)) / k > 0.999, `house ${n} faces the builder`)
    view.spin = Math.PI
    placeModel()
    const back = new THREE.Vector3(0, 0, 1).transformDirection(model.matrix)
    assert.ok((back.x * (st.sx - st.tx) + back.z * (st.sz - st.tz)) / k < -0.999, `house ${n} turned away`)
  }
})

test('the house rests on its turntable: picking a board point and the camera target ride on its matrix', () => {
  const h = starter('cottage')
  let ray = new THREE.Ray()
  const gestures = canvasGestures as { screenRay: (x: number, y: number, out: THREE.Ray) => THREE.Ray }
  const realRay = gestures.screenRay
  gestures.screenRay = (_x, _y, out) => out.copy(ray)
  let seed = 5
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  let board = 0
  try {
    for (let n = 1; n <= STATIONS.length; n++)
      for (const spin of [0, 0.7, 2.1, -1.3]) {
        resetView(n)
        view.spin = spin
        placeModel()
        const st = stationWorld(n)
        // the board's top is the house's origin, BOARD_T above the turntable's disc, and its underside on the disc
        const o = new THREE.Vector3().applyMatrix4(model.matrixWorld)
        const under = new THREE.Vector3(0, -BOARD_T, 0).applyMatrix4(model.matrixWorld)
        assert.ok(near(o.x, st.tx) && near(o.z, st.tz) && near(o.y, st.top + BOARD_T * MODEL_SCALE), `station ${n} turn ${spin}`)
        assert.ok(near(under.y, st.top, 1e-12), 'the board rests on the disc')
        const c = cameraTarget(new THREE.Vector3())
        const want = new THREE.Vector3(0, view.midY, HOUSE_Z).applyMatrix4(model.matrixWorld)
        assert.ok(c.distanceTo(want) < 1e-12, 'the camera looks at the house middle')
        assert.ok(near(c.y - o.y, view.midY * MODEL_SCALE, 1e-12))
        // a board point in house space, seen from above at a slant, picks back as its own (u, v)
        for (let i = 0; i < 30; i++) {
          const q = new THREE.Vector3((rnd() - 0.5) * 6, 0, (rnd() - 0.5) * 6)
          const p = q.clone().applyMatrix4(model.matrixWorld)
          const from = p.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.5, 0.6, 0.4))
          ray = new THREE.Ray(from, p.clone().sub(from).normalize())
          const out = { surface: -1, u: 0, v: 0, t: 0 }
          if (!pickSurface(h, 0, 0, out) || out.surface !== S.board) continue
          board++
          assert.ok(Math.hypot(out.u - q.x, out.v - q.z) < 1e-6, `picked (${out.u}, ${out.v}) for (${q.x}, ${q.z})`)
        }
      }
  } finally {
    gestures.screenRay = realRay
  }
  assert.ok(board > 200, `${board} board picks`)
})

test('resetView puts the camera and the turntable back for a station', () => {
  Object.assign(view, { spin: 2, spinVel: 3, tilt: 1, dist: 1.7, drag: 'spin', idleSpin: 0.4, zoomed: true, shift: 0.2 })
  view.lastInput = 0
  resetView(3)
  const { station, spin, spinVel, tilt, dist, drag, idleSpin, zoomed, shift } = view
  const tilt0 = (CAM.tilt0 * Math.PI) / 180
  assert.deepEqual(
    { station, spin, spinVel, tilt, dist, drag, idleSpin, zoomed, shift },
    { station: 3, spin: 0, spinVel: 0, tilt: tilt0, dist: CAM.dist0, drag: null, idleSpin: 0, zoomed: false, shift: 0 },
  )
  assert.ok(view.lastInput > 0, 'the idle spin waits from now')
})

test('the live region says each line, the same words again too; the chip says new words once and hides', () => {
  say('Placed gumdrop on the board.')
  const a = useBuildUi.getState().live
  say('Placed gumdrop on the board.')
  const b = useBuildUi.getState().live
  assert.equal(b.text, a.text)
  assert.notEqual(b.n, a.n, 'read again')
  showChip('Doors go at the bottom of a wall', 10, 20)
  const said = useBuildUi.getState().live.n
  const chip = useBuildUi.getState().chip
  assert.deepEqual(chip && [chip.text, chip.x, chip.y], ['Doors go at the bottom of a wall', 10, 20])
  assert.equal(useBuildUi.getState().live.text, 'Doors go at the bottom of a wall')
  showChip('Doors go at the bottom of a wall', 30, 20)
  assert.equal(useBuildUi.getState().live.n, said, 'the same words follow the pointer unsaid')
  assert.equal(useBuildUi.getState().chip?.x, 30)
  showChip(null)
  assert.equal(useBuildUi.getState().chip, null)
})
