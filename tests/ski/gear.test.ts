/**
 * Skis and poles (gear.ts, build-ski change 14) and other skiers' (remoteGear.ts): each ski under its boot and rolled
 * onto its edge the way the boots are, the poles reaching the snow, a seated rider's skis hanging tips down, and for
 * other players the nearest 48 skiers within 160 m of the camera (not the first 48 to join), without churn at the cut,
 * tilted to the snow unless airborne and clear of it.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { DANGLE, danglingSkiMatrix, LEAN_ROLL, POLE_LEN, poleMatrix, SKI_LEN, SKI_LIFT, SKI_SIDE, skiMatrix, SNOW_TO_ROOT } from '../../src/features/ski/gear.ts'
import { placeRemoteSkis, remoteSkisMesh } from '../../src/features/ski/remoteGear.ts'
import { acceptState, forEachRemote, removeRemote, type RemotePose } from '../../src/activity/presence.ts'
import type { ActPresence } from '../../src/activity/types.ts'
import { DEFAULT_AVATAR, type PlayerState } from '../../src/lib/types.ts'
import { sampleSurface } from '../../src/features/ski/surface.ts'
import { LIFT_TIMING, riderPlace } from '../../src/world/sectors/ski/liftTiming.ts'

const close = (a: number, b: number, eps: number, what: string) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a.toFixed(4)}, want ${b.toFixed(4)}`)
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3()
const m = new THREE.Matrix4()
/** A box matrix's centre and its local axes in the world. */
function parts(mat: THREE.Matrix4) {
  mat.decompose(_p, _q, _s)
  return { c: _p.clone(), x: new THREE.Vector3(1, 0, 0).applyQuaternion(_q), y: new THREE.Vector3(0, 1, 0).applyQuaternion(_q), z: new THREE.Vector3(0, 0, 1).applyQuaternion(_q), s: _s.clone() }
}
let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

test('each ski stands under its boot, rolled onto its edge with the lean (a right lean tips the tops right, as the boots)', () => {
  for (let t = 0; t < 300; t++) {
    const n = new THREE.Vector3(rand() - 0.5, 1 + rand(), rand() - 0.5).normalize()
    const x = 400 + rand() * 100, y = rand() * 30, z = rand() * 40 - 20, yaw = (rand() - 0.5) * 7, lean = rand() * 2 - 1
    const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
    f.addScaledVector(n, -f.dot(n)).normalize()
    const r = new THREE.Vector3().crossVectors(f, n)
    for (const side of [-1, 1]) {
      const k = parts(skiMatrix(m, side, x, y, z, yaw, n.x, n.y, n.z, lean))
      const d = k.c.sub(new THREE.Vector3(x, y, z))
      close(d.dot(r), side * SKI_SIDE, 1e-9, 'out to the side')
      close(d.dot(n), SKI_LIFT, 1e-9, 'over the snow')
      close(d.dot(f), 0, 1e-9, 'under the root')
      close(Math.abs(k.z.dot(f)), 1, 1e-9, 'along the facing')
      close(Math.atan2(k.y.dot(r), k.y.dot(n)), lean * LEAN_ROLL, 1e-9, 'rolled')
      close(k.s.z, SKI_LEN, 1e-9, 'length')
    }
  }
  // the avatar's feet: hips ±0.16 (Avatar.tsx HIP_X), legs splayed 0.06 rad over 0.6 m
  close(SKI_SIDE, 0.16 + 0.6 * Math.sin(0.06), 0.01, 'each ski under its boot')
  // a full right lean: 40° with the tops to the right, the way the avatar rolls its body and boots
  const k = parts(skiMatrix(m, 1, 0, 0, 0, 0, 0, 1, 0, 1))
  assert.ok(k.y.x > 0.6, `the ski top leans right: ${k.y.x.toFixed(3)}`)
})

test("a standing skier's poles reach the snow from the hands, and a tuck lifts them under the arms", () => {
  for (const yaw of [0, 1, -2.5]) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw)
    for (const side of [-1, 1]) {
      const k = parts(poleMatrix(m, side, 10, 5, -3, yaw, 0, 0))
      // the pole's +y runs down and back from the hand
      const top = k.c.clone().addScaledVector(k.y, -POLE_LEN / 2), tip = k.c.clone().addScaledVector(k.y, POLE_LEN / 2)
      const hand = new THREE.Vector3(10 + rx * side * 0.48 + fx * 0.25, 5 + SNOW_TO_ROOT + 0.73, -3 + rz * side * 0.48 + fz * 0.25)
      assert.ok(top.distanceTo(hand) < 0.1, `the grip at the hand: ${top.distanceTo(hand).toFixed(3)} m`)
      close(tip.y, 5, 0.05, 'the tip at the snow')
      assert.ok(tip.clone().sub(hand).dot(new THREE.Vector3(fx, 0, fz)) < 0, 'the tip behind the hand')
      const tuck = parts(poleMatrix(m, side, 10, 5, -3, yaw, 0, 1))
      assert.ok(tuck.c.y + (tuck.y.y * POLE_LEN) / 2 > 5.3, 'tucked: the tip well off the snow')
    }
  }
})

test("a seated rider's skis hang off the boots tips down, ahead of and under the seat", () => {
  for (const yaw of [0, 0.7, -2]) {
    const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
    for (const side of [-1, 1]) {
      const k = parts(danglingSkiMatrix(m, side, 3, 20, 4, yaw))
      const d = k.c.clone().sub(new THREE.Vector3(3, 20, 4))
      close(d.dot(f), DANGLE.ahead, 1e-9, 'ahead of the seat')
      close(d.y, -DANGLE.down, 1e-9, 'under the seat')
      close(Math.hypot(d.x - f.x * DANGLE.ahead, d.z - f.z * DANGLE.ahead), SKI_SIDE, 1e-9, 'out to the side')
      // the end ahead is the low one, by the tilt
      const ahead = k.z.dot(f) > 0 ? k.z : k.z.clone().negate()
      close(ahead.y, -Math.sin(DANGLE.tilt), 1e-9, 'tips down')
    }
  }
})

// ---- other skiers ----------------------------------------------------------------------------------------------------

const CAM = { x: 420, z: 0 }
const ids: string[] = []
function add(id: string, x: number, z: number, act: ActPresence | null, above = 0) {
  sampleSurface(x, z, snow)
  const s: PlayerState = { id, username: id, avatar: DEFAULT_AVATAR, p: [x, snow.h + SNOW_TO_ROOT + 1.6 + above, z], yaw: 0.3, moving: true, t: 0, act }
  acceptState(s, true)
  ids.push(id)
}
const snow = { h: 0, nx: 0, ny: 1, nz: 0 }
const poseOf = (id: string) => {
  let out: RemotePose | null = null
  forEachRemote((rid, pose) => {
    if (rid === id) out = pose as RemotePose
  })
  return out! as RemotePose
}
/** The instance drawn nearest (x, z) on the flat, and how far off it is. */
function nearestSki(mesh: THREE.InstancedMesh, x: number, z: number) {
  let best = Infinity, at = -1
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m)
    _p.setFromMatrixPosition(m)
    const d = Math.hypot(_p.x - x, _p.z - z)
    if (d < best) [best, at] = [d, i]
  }
  return { d: best, at }
}
const ski = (n: number): ActPresence => ({ k: 'ski', n: [0, 0, n] })

test('other skiers: the nearest 48 within 160 m get skis and poles (not the first to join), and the cut holds still', () => {
  const mesh = remoteSkisMesh()
  // 54 far skiers join first, 100–150 m out; then 6 near ones; 3 past 160 m; 2 walkers close by
  for (let k = 0; k < 54; k++) {
    const d = 100 + (k * 50) / 53, a = k * 0.37
    add(`bot:far${k}`, CAM.x + d * Math.cos(a), CAM.z + d * Math.sin(a), ski(0))
  }
  for (let k = 0; k < 6; k++) add(`bot:near${k}`, CAM.x + 3 + k, CAM.z + (k % 2 ? 2 : -2), ski(0))
  for (let k = 0; k < 3; k++) add(`bot:out${k}`, CAM.x + 165 + k * 5, CAM.z, ski(0))
  for (let k = 0; k < 2; k++) add(`bot:walk${k}`, CAM.x - 4, CAM.z + k * 3, null)

  placeRemoteSkis(mesh, CAM.x, CAM.z)
  assert.equal(mesh.count, 48 * 4, 'the cap: 48 skiers, 4 instances each')
  for (let k = 0; k < 6; k++) {
    const p = poseOf(`bot:near${k}`).pos
    assert.ok(nearestSki(mesh, p.x, p.z).d < 0.7, `near skier ${k} has skis`)
  }
  for (const id of ['bot:out0', 'bot:out2', 'bot:walk0', 'bot:walk1']) {
    const p = poseOf(id).pos
    assert.ok(nearestSki(mesh, p.x, p.z).d > 2, `${id} has none`)
  }
  // the 42 nearest far ones are in, the rest out
  const has = (id: string) => {
    const p = poseOf(id).pos
    return nearestSki(mesh, p.x, p.z).d < 0.7
  }
  assert.ok(has('bot:far41') && !has('bot:far42'), 'the far cut falls at the 42nd')

  // the 43rd comes in to 120 m: nearer than the farthest drawn (138.7 m) but not by a fifth, so nobody swaps
  poseOf('bot:far42').pos.x = CAM.x + 120
  poseOf('bot:far42').pos.z = CAM.z
  placeRemoteSkis(mesh, CAM.x, CAM.z)
  assert.ok(!has('bot:far42') && has('bot:far41'), 'no swap within the keep bias')
  // at 105 m it is: it takes the farthest one's place
  poseOf('bot:far42').pos.x = CAM.x + 105
  placeRemoteSkis(mesh, CAM.x, CAM.z)
  assert.ok(has('bot:far42') && !has('bot:far41'), 'a clearly nearer skier takes the last place')
  assert.equal(mesh.count, 48 * 4)
  for (const id of ids.splice(0)) removeRemote(id)
  placeRemoteSkis(mesh, CAM.x, CAM.z)
  assert.equal(mesh.count, 0)
  assert.equal(mesh.visible, false)
})

test("other skiers' skis tilt to the snow unless airborne and clear of it; a seated lift rider's hang off the chair", () => {
  // the steepest spot along the Summit Run's line, so tilted and level skis differ
  let sx = 0, sz = 0, ny = 1
  for (let x = 430; x <= 540; x += 5)
    for (let z = -30; z <= 30; z += 5) {
      sampleSurface(x, z, snow)
      if (snow.ny < ny) [sx, sz, ny] = [x, z, snow.ny]
    }
  assert.ok(ny < 0.95, `a steep spot: ny ${ny.toFixed(3)}`)
  const mesh = remoteSkisMesh()
  add('bot:bob', sx, sz, ski(0), 0.6) // on the snow, its root up in the mogul bob
  add('bot:jump', sx + 0.5, sz + 30, ski(2), 1.2) // airborne, well clear
  add('bot:late', sx - 0.5, sz - 30, ski(2), 0.2) // the flag still up just after landing
  placeRemoteSkis(mesh, sx, sz)
  const up = (id: string) => {
    const p = poseOf(id).pos
    const { at } = nearestSki(mesh, p.x, p.z)
    mesh.getMatrixAt(at, m)
    return { y: parts(m).y, at }
  }
  for (const id of ['bot:bob', 'bot:late']) {
    const p = poseOf(id).pos
    sampleSurface(p.x, p.z, snow)
    const { y, at } = up(id)
    assert.ok(at % 4 < 2, 'a ski')
    close(y.dot(new THREE.Vector3(snow.nx, snow.ny, snow.nz)), 1, 1e-6, `${id}: tilted to the snow`)
  }
  close(up('bot:jump').y.y, 1, 1e-9, 'airborne: level')

  // a seated rider, posed as entry.ts' liftView poses it: skis exactly where your own hang, no poles
  const s4 = [0, 0, 0, 0]
  let c = -1, T = 0
  for (T = 100; c < 0 && T < 2000; T += 7.3) for (let i = 0; i < LIFT_TIMING.count && c < 0; i++) if (riderPlace(i, 0, T, s4) === 'sit') c = i
  assert.ok(c >= 0, 'a seated chair')
  add('bot:seat', s4[0], s4[2], { k: 'lift', s: c, ph: 0 })
  const pose = poseOf('bot:seat')
  pose.pose = 'sit'
  pose.pos.set(s4[0], s4[1] + 1.6 - 0.45, s4[2])
  pose.yaw = s4[3]
  placeRemoteSkis(mesh, s4[0], s4[2])
  const want = [-1, 1].map((side) => parts(danglingSkiMatrix(new THREE.Matrix4(), side, s4[0], s4[1], s4[2], s4[3])).c)
  let found = 0, slot = -1
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m)
    const p = parts(m)
    // (the instance buffer holds float32: a few hundredths of a millimetre at x 340)
    if (want.some((w) => w.distanceTo(p.c) < 1e-3)) [found, slot] = [found + 1, (i / 4) | 0]
  }
  assert.equal(found, 2, 'both skis where a seated rider of yours has them')
  for (const k of [2, 3]) {
    mesh.getMatrixAt(slot * 4 + k, m)
    // (decompose() reads a singular matrix as unscaled, so look at the elements)
    assert.ok(m.elements.slice(0, 12).every((v) => v === 0), 'no poles on the chair: squashed to nothing')
  }
  for (const id of ids.splice(0)) removeRemote(id)
})
