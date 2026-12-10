/**
 * The sled feature's world, mounted near the mill and along the run: the red sled lying by the front gate where a
 * ride starts (its prompt is in entry.ts), a red sled under every other rider (one instanced draw, on their avatars'
 * roots, tilted to the run's slope from their `act.s`: every rider Players draws, out to 160 m), and the house's
 * front door (SledDoor.tsx). None casts a shadow (the feature's one added caster is the course's near firs).
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { forEachRemote, remoteAnchor, useFeatureFrame } from '../../activity'
import { groundMeshH } from '../../world/sectors/mill/ground'
import { poiToWorld, poiYaw, SLED_SPOT } from '../../world/sectors/mill/anchors'
import { gradeAt, RUN_LEN } from '../../world/sectors/mill/run'
import { DECK_TOP, SEAT_BACK, sledGeometry, sledMaterial } from './sledProp'
import SledDoor from './SledDoor'

/**
 * Sleds drawn under other riders: those within FAR m of the camera whose avatars are shown (their anchors visible),
 * nearest first. Players draws at most 48 in full and 128 stand-ins out to 160 m (Players.tsx FULL_MAX + FAR_MAX), so
 * MAX holds them all: the cut is Players' own, with no rank of ours for a rider to flicker across.
 */
const MAX = 48 + 128
const FAR = 160
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _e = new THREE.Euler(0, 0, 0, 'YXZ')
const ONE = new THREE.Vector3(1, 1, 1)

// the nearest riders this frame, nearest first: squared distance, then x, y, z, yaw and s for each
const nearKey = new Float64Array(MAX)
const nearDat = new Float64Array(MAX * 5)
let nearN = 0
function considerNear(key: number, x: number, y: number, z: number, yaw: number, s: number) {
  let i: number
  if (nearN < MAX) i = nearN++
  else if (key < nearKey[MAX - 1]) i = MAX - 1
  else return
  while (i > 0 && nearKey[i - 1] > key) {
    nearKey[i] = nearKey[i - 1]
    nearDat.copyWithin(i * 5, (i - 1) * 5, i * 5)
    i--
  }
  nearKey[i] = key
  nearDat[i * 5] = x
  nearDat[i * 5 + 1] = y
  nearDat[i * 5 + 2] = z
  nearDat[i * 5 + 3] = yaw
  nearDat[i * 5 + 4] = s
}

export default function SledWorld() {
  const spot = useMemo(() => {
    const w = poiToWorld(SLED_SPOT.x, SLED_SPOT.z, { x: 0, z: 0 })
    return { x: w.x, y: groundMeshH(w.x, w.z) + 0.01, z: w.z, yaw: poiYaw(SLED_SPOT.fx, SLED_SPOT.fz) }
  }, [])
  const remote = useMemo(() => {
    const m = new THREE.InstancedMesh(sledGeometry(), sledMaterial(), MAX)
    m.name = 'sled-remote'
    m.count = 0
    m.visible = false
    m.frustumCulled = false
    return m
  }, [])
  useEffect(() => () => remote.dispose(), [remote])

  useFeatureFrame((state) => {
    const cam = state.camera.position
    nearN = 0
    forEachRemote((id, pose, r) => {
      const act = r.state.act
      // no s yet: still on foot by the gate in the ride's entry fade
      if (act?.k !== 'sled' || typeof act.s !== 'number') return
      const a = remoteAnchor(id)
      if (a && !a.visible) return
      const dx = pose.pos.x - cam.x, dz = pose.pos.z - cam.z, d2 = dx * dx + dz * dz
      if (d2 > FAR * FAR) return
      considerNear(d2, pose.pos.x, pose.pos.y, pose.pos.z, pose.yaw, act.s)
    })
    const n = nearN
    for (let i = 0; i < n; i++) {
      const o = i * 5, yaw = nearDat[o + 3], s = nearDat[o + 4]
      const pitch = s >= 0 && s <= RUN_LEN ? -Math.atan(gradeAt(s)) : 0
      const ca = Math.cos(pitch), sa = Math.sin(pitch)
      const back = DECK_TOP * sa + SEAT_BACK * ca, up = DECK_TOP * ca - SEAT_BACK * sa
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw)
      // the inverse of the rider's pose (SledActivity): the sled's centre ahead of the root, its snow under the deck
      _p.set(nearDat[o] + fx * back, nearDat[o + 1] - 1.6 - up + 0.15, nearDat[o + 2] + fz * back)
      _e.set(pitch, yaw, 0)
      remote.setMatrixAt(i, _m.compose(_p, _q.setFromEuler(_e), ONE))
    }
    remote.count = n
    remote.visible = n > 0
    if (n > 0) remote.instanceMatrix.needsUpdate = true
  })

  return (
    <group name="sled-world">
      <mesh name="sled-red" geometry={sledGeometry()} material={sledMaterial()} position={[spot.x, spot.y, spot.z]} rotation={[0, spot.yaw, 0]} receiveShadow />
      <primitive object={remote} />
      <SledDoor />
    </group>
  )
}
