/**
 * Skis and poles (gear.ts, build-ski change 14) and other skiers' (remoteGear.ts): each ski on the snow under its boot
 * and rolled onto its edge the way the boots are, as the solved avatar spreads and leads them in a lean, the grips in
 * its hands and the poles reaching the snow but not through it, a seated rider's skis hanging tips down, and for other
 * players the nearest 48 skiers within 160 m of the camera (not the first 48 to join), without churn at the cut, tilted
 * to the snow unless airborne and clear of it.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { DANGLE, danglingSkiMatrix, LEAN_ROLL, POLE_LEN, poleMatrix, rootDrop, SKI_LEN, SKI_LIFT, SKI_SIDE, skiMatrix, SNOW_TO_ROOT } from '../../src/features/ski/gear.ts'
import { makePartMatrices, makeRig, partAnchors, solveAvatar } from '../../src/world/Avatar.tsx'
import { placeRemoteSkis, remoteSkisMesh } from '../../src/features/ski/remoteGear.ts'
import { acceptState, forEachRemote, removeRemote, type RemotePose } from '../../src/activity/presence.ts'
import type { ActPresence } from '../../src/activity/types.ts'
import { DEFAULT_AVATAR, type PlayerState } from '../../src/lib/types.ts'
import { meshCell, sampleDrawn, sampleSurface } from '../../src/features/ski/surface.ts'
import { LIFT_TIMING, riderPlace } from '../../src/world/sectors/ski/liftTiming.ts'

const close = (a: number, b: number, eps: number, what: string) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a.toFixed(4)}, want ${b.toFixed(4)}`)
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3()
const Y = new THREE.Vector3(0, 1, 0)
const m = new THREE.Matrix4()
/** A box matrix's centre and its local axes in the world. */
function parts(mat: THREE.Matrix4) {
  mat.decompose(_p, _q, _s)
  return { c: _p.clone(), x: new THREE.Vector3(1, 0, 0).applyQuaternion(_q), y: new THREE.Vector3(0, 1, 0).applyQuaternion(_q), z: new THREE.Vector3(0, 0, 1).applyQuaternion(_q), s: _s.clone() }
}
let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

/** The lowest of a box matrix's 8 corners, measured along n from the point o. */
function lowest(mat: THREE.Matrix4, o: THREE.Vector3, n: THREE.Vector3) {
  let low = Infinity
  for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) low = Math.min(low, new THREE.Vector3(x, y, z).applyMatrix4(mat).sub(o).dot(n))
  return low
}
/** The ski pose solved as the ski activity draws it: root rootDrop under SNOW_TO_ROOT over (x, y, z), facing yaw. */
function avatarOn(x: number, y: number, z: number, yaw: number, lean: number, crouch: number) {
  const rig = makeRig()
  rig.pose = 'ski'
  rig.yaw = yaw
  rig.lean = lean
  rig.crouch = crouch
  rig.root.set(x, y + SNOW_TO_ROOT - rootDrop(lean, crouch), z)
  const solved = solveAvatar(rig, makePartMatrices())
  const at = { handL: new THREE.Vector3(), handR: new THREE.Vector3(), feet: new THREE.Vector3(), seat: new THREE.Vector3() }
  const soles = [0, 1].map((i) => {
    // one sole's middle: partAnchors gives the two soles' mean, so it gets this leg twice
    partAnchors({ ...solved, legs: [solved.legs[i], solved.legs[i]], knees: [solved.knees[i], solved.knees[i]] }, at)
    return at.feet.clone()
  })
  partAnchors(solved, at)
  return { soles, hands: [at.handL.clone(), at.handR.clone()] }
}
/** A sole in ski `side`'s frame: over its top, across from its middle, ahead of its centre. */
function onSki(sole: THREE.Vector3, side: number, x: number, y: number, z: number, yaw: number, lean: number, crouch: number) {
  const l = sole.clone().applyMatrix4(skiMatrix(new THREE.Matrix4(), side, x, y, z, yaw, 0, 1, 0, lean, crouch).invert())
  return { over: (l.y - 0.5) * 0.035, across: l.x * 0.095, ahead: -l.z * SKI_LEN }
}
const LEANS = [0, 0.5, -0.5, 1, -1], CROUCHES = [0, 0.5, 1]

test('each ski lies on the snow along the facing, rolled onto its edge with the lean, its low edge on the snow', () => {
  for (let t = 0; t < 300; t++) {
    const n = new THREE.Vector3(rand() - 0.5, 1 + rand(), rand() - 0.5).normalize()
    const x = 400 + rand() * 100, y = rand() * 30, z = rand() * 40 - 20, yaw = (rand() - 0.5) * 7, lean = rand() * 2 - 1, crouch = rand()
    const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
    f.addScaledVector(n, -f.dot(n)).normalize()
    const r = new THREE.Vector3().crossVectors(f, n)
    const o = new THREE.Vector3(x, y, z)
    const c: THREE.Vector3[] = []
    for (const side of [-1, 1]) {
      const mat = skiMatrix(m, side, x, y, z, yaw, n.x, n.y, n.z, lean, crouch)
      // the groomed decal's height: the same as a flat ski's underside
      close(lowest(mat, o, n), SKI_LIFT - 0.0175, 1e-9, 'its low edge on the snow')
      const k = parts(mat)
      close(Math.abs(k.z.dot(f)), 1, 1e-9, 'along the facing')
      close(Math.atan2(k.y.dot(r), k.y.dot(n)), lean * LEAN_ROLL, 1e-9, 'rolled')
      close(k.s.z, SKI_LEN, 1e-9, 'length')
      c.push(k.c.sub(o))
    }
    assert.ok(c[0].dot(r) < c[1].dot(r) - 0.3, 'the left ski on the left')
  }
  // a full right lean: 40° with the tops to the right, the way the avatar rolls its body and boots
  const k = parts(skiMatrix(m, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0))
  assert.ok(k.y.x > 0.6, `the ski top leans right: ${k.y.x.toFixed(3)}`)
})

test('each boot stands on its ski\'s binding at every lean: the skis spread and lead with the boots, and the root comes down', () => {
  // with no lean nothing comes down; it's the same either way, and at a full lean it's about 5.5 cm
  for (const c of CROUCHES) {
    close(rootDrop(0, c), 0, 1e-6, `no lean, crouch ${c}: no drop`)
    for (const l of [0.25, 0.5, 1]) close(rootDrop(-l, c), rootDrop(l, c), 1e-6, `lean ±${l}, crouch ${c}: the same drop`)
    assert.ok(rootDrop(1, c) > 0.045 && rootDrop(1, c) < 0.065, `a full lean at crouch ${c} comes down ${rootDrop(1, c).toFixed(3)} m`)
  }
  // the sole's middle: the binding's 3 cm over the ski's top (and under 1.5 cm more, from the legs' splay), centred
  // across, and 5 cm ahead of the ski's centre as with no lean; to the millimetre or so on the grid's points, and
  // within 1.5 cm between them
  const fits = (lean: number, crouch: number, eps: number) => {
    const x = 300 + rand() * 50, y = rand() * 20, z = rand() * 20, yaw = (rand() - 0.5) * 7
    const av = avatarOn(x, y, z, yaw, lean, crouch)
    for (const [i, side] of [[0, -1], [1, 1]] as const) {
      const { over, across, ahead } = onSki(av.soles[i], side, x, y, z, yaw, lean, crouch)
      const what = `lean ${lean.toFixed(3)}, crouch ${crouch.toFixed(3)}, side ${side}`
      assert.ok(over >= 0.03 - eps && over <= 0.045 + eps, `${what}: the sole ${over.toFixed(3)} m over the ski's top`)
      assert.ok(Math.abs(across) <= 0.007 + eps, `${what}: the sole ${across.toFixed(3)} m across from the ski's middle`)
      assert.ok(Math.abs(ahead - 0.05) <= 0.001 + eps, `${what}: the sole ${ahead.toFixed(3)} m ahead of the ski's centre`)
    }
  }
  for (const lean of LEANS) for (const crouch of CROUCHES) fits(lean, crouch, 0.001)
  for (let t = 0; t < 400; t++) fits(rand() * 2 - 1, rand(), 0.015)
  // the inside ski leads, and both spread: a full right lean puts the right ski ahead and out to the right
  const r = parts(skiMatrix(m, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0)).c, l = parts(skiMatrix(m, -1, 0, 0, 0, 0, 0, 1, 0, 1, 0)).c
  assert.ok(-r.z > -l.z + 0.2, `the inside ski leads: ${(-r.z).toFixed(2)} against ${(-l.z).toFixed(2)}`)
  assert.ok(r.x - l.x > 0.45, `spread ${(r.x - l.x).toFixed(2)} m apart`)
})

test("a skier's grips are in the avatar's hands, and the poles reach the snow without going through it", () => {
  const grip = (side: number, x: number, y: number, z: number, yaw: number, lean: number, crouch: number, n = Y) => {
    const k = parts(poleMatrix(m, side, x, y, z, yaw, lean, crouch, n.x, n.y, n.z))
    // the pole's +y runs down and back from the hand, held 8 cm under its top
    return { grip: k.c.clone().addScaledVector(k.y, -POLE_LEN / 2 + 0.08), tip: k.c.clone().addScaledVector(k.y, POLE_LEN / 2), down: k.y }
  }
  const inHands = (lean: number, crouch: number, eps: number) => {
    const x = 300 + rand() * 50, y = rand() * 20, z = rand() * 20, yaw = (rand() - 0.5) * 7
    const av = avatarOn(x, y, z, yaw, lean, crouch)
    for (const [i, side] of [[0, -1], [1, 1]] as const) {
      const d = grip(side, x, y, z, yaw, lean, crouch).grip.distanceTo(av.hands[i])
      assert.ok(d <= eps, `lean ${lean.toFixed(3)}, crouch ${crouch.toFixed(3)}, side ${side}: the grip ${d.toFixed(4)} m from the hand`)
    }
  }
  for (const lean of LEANS) for (const crouch of CROUCHES) inHands(lean, crouch, 0.001)
  for (let t = 0; t < 400; t++) inHands(rand() * 2 - 1, rand(), 0.015)
  for (const yaw of [0, 1, -2.5]) {
    const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
    for (const side of [-1, 1]) {
      // standing: the tip at the snow, behind the hand; tucked: well off it
      const g = grip(side, 10, 5, -3, yaw, 0, 0)
      close(g.tip.y, 5, 0.03, 'the tip at the snow')
      assert.ok(g.tip.clone().sub(g.grip).dot(f) < 0, 'the tip behind the hand')
      assert.ok(grip(side, 10, 5, -3, yaw, 0, 1).tip.y > 5.3, 'tucked: the tip well off the snow')
    }
  }
  // on any slope, at any lean (the inside hand comes down): never through the snow's plane, still back from the hand
  for (let t = 0; t < 600; t++) {
    const n = new THREE.Vector3(rand() - 0.5, 1 + rand(), rand() - 0.5).normalize()
    const yaw = (rand() - 0.5) * 7, lean = rand() * 2 - 1, crouch = rand()
    const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
    for (const side of [-1, 1]) {
      const g = grip(side, 0, 0, 0, yaw, lean, crouch, n)
      assert.ok(g.tip.dot(n) >= -1e-6, `lean ${lean.toFixed(2)}, crouch ${crouch.toFixed(2)}: the tip ${g.tip.dot(n).toFixed(3)} m into the snow`)
      assert.ok(g.tip.clone().sub(g.grip).dot(f) < 0, 'the tip behind the hand')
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

test("a seated rider's boots stand on their skis' bindings, and the skis stay under the chair's plank", () => {
  // the real sit pose, the root 0.45 under the seat point (liftView), facing −z
  const rig = makeRig()
  rig.root.set(0, -0.45, 0)
  rig.pose = 'sit'
  const solved = solveAvatar(rig, makePartMatrices())
  const at = { handL: new THREE.Vector3(), handR: new THREE.Vector3(), feet: new THREE.Vector3(), seat: new THREE.Vector3() }
  // the plank (structures.ts chairParts): 0.1 thick, its top at the seat point, 0.03–0.81 deep, the seat point seatZ in
  const behind = LIFT_TIMING.seatZ - 0.03, ahead = 0.81 - LIFT_TIMING.seatZ
  for (const [i, side] of [[0, -1], [1, 1]] as const) {
    // one sole's middle: partAnchors gives the two soles' mean, so it gets this leg twice
    partAnchors({ ...solved, legs: [solved.legs[i], solved.legs[i]], knees: [solved.knees[i], solved.knees[i]] }, at)
    const ski = danglingSkiMatrix(new THREE.Matrix4(), side, 0, 0, 0, 0)
    // the sole in the ski's unit box (x across, y up, z along; the ski is 0.095 by 0.035 by SKI_LEN)
    const l = at.feet.clone().applyMatrix4(ski.clone().invert())
    const over = (l.y - 0.5) * 0.035, along = l.z * SKI_LEN, across = l.x * 0.095
    assert.ok(over >= 0 && over <= 0.05, `side ${side}: the sole ${over.toFixed(3)} m over the ski's top`)
    assert.ok(Math.hypot(along, across) <= 0.05, `side ${side}: the sole ${along.toFixed(3)} m along and ${across.toFixed(3)} m across from the binding`)
    let top = -Infinity
    for (let t = -0.5; t <= 0.5; t += 0.005) {
      const p = new THREE.Vector3(0, 0.5, t).applyMatrix4(ski)
      if (-p.z >= -behind && -p.z <= ahead) top = Math.max(top, p.y)
    }
    assert.ok(top < -0.1, `side ${side}: under the plank the ski's top reaches ${top.toFixed(3)} m, the plank's bottom is at -0.100`)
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
    // the drawn facet's tilt (sampleDrawn)
    sampleDrawn(p.x, p.z, meshCell(), snow)
    const { y, at } = up(id)
    assert.ok(at % 4 < 2, 'a ski')
    close(y.dot(new THREE.Vector3(snow.nx, snow.ny, snow.nz)), 1, 1e-6, `${id}: tilted to the snow`)
  }
  close(up('bot:jump').y.y, 1, 1e-9, 'airborne: level')

  // a carving skier draws its root rootDrop lower (SkiActivity's pose), and its skis still keep their low edges on the
  // snow: remoteGear adds the drop back to find the snow under it
  let fx = 0, fz = 0
  for (let x = 300; x <= 340 && !fx; x += 2)
    for (let z = -12; z <= 12 && !fx; z += 2) {
      sampleSurface(x, z, snow)
      if (snow.ny > 0.9999) [fx, fz] = [x, z]
    }
  assert.ok(fx, 'a level spot near the lodge')
  for (const [lean, crouch] of [[1, 0], [-0.6, 0.85]]) {
    removeRemote('bot:carve')
    sampleSurface(fx, fz, snow)
    const h = snow.h
    add('bot:carve', fx, fz, { k: 'ski', n: [lean, crouch, 0] }, -rootDrop(lean, crouch))
    // (posed as entry.ts' presence view poses a skier, from act.n)
    const pose = poseOf('bot:carve')
    pose.lean = lean
    pose.crouch = crouch
    placeRemoteSkis(mesh, fx, fz)
    const p = pose.pos
    let skis = 0
    for (let i = 0; i < mesh.count; i++) {
      if (i % 4 > 1) continue
      mesh.getMatrixAt(i, m)
      if (Math.hypot(m.elements[12] - p.x, m.elements[14] - p.z) > 1) continue
      skis++
      close(lowest(m, new THREE.Vector3(p.x, h, p.z), Y), SKI_LIFT - 0.0175, 2e-3, `lean ${lean}, crouch ${crouch}: the ski's low edge over the snow`)
    }
    assert.equal(skis, 2, 'both skis')
  }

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
