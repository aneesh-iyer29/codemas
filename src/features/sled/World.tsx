/**
 * The sled feature's world, mounted near the mill and along the run: the red sled lying by the front gate where a
 * ride starts (its prompt is in entry.ts), a red sled under every other rider (one instanced draw, on their avatars'
 * roots, tilted to the run's slope from their `act.s`), and the house's front door (SledDoor.tsx). None casts a
 * shadow (the feature's one added caster is the course's near firs).
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { forEachRemote, remoteAnchor, useFeatureFrame } from '../../activity'
import { groundMeshH } from '../../world/sectors/mill/ground'
import { poiToWorld, poiYaw, SLED_SPOT } from '../../world/sectors/mill/anchors'
import { gradeAt, RUN_LEN } from '../../world/sectors/mill/run'
import { DECK_TOP, SEAT_BACK, sledGeometry, sledMaterial } from './sledProp'
import SledDoor from './SledDoor'

const MAX = 16
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _e = new THREE.Euler(0, 0, 0, 'YXZ')
const ONE = new THREE.Vector3(1, 1, 1)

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

  useFeatureFrame(() => {
    let n = 0
    forEachRemote((id, pose, r) => {
      if (n >= MAX || r.state.act?.k !== 'sled') return
      const a = remoteAnchor(id)
      if (a && !a.visible) return
      const s = r.state.act.s
      const pitch = typeof s === 'number' && s >= 0 && s <= RUN_LEN ? -Math.atan(gradeAt(s)) : 0
      const ca = Math.cos(pitch), sa = Math.sin(pitch)
      const back = DECK_TOP * sa + SEAT_BACK * ca, up = DECK_TOP * ca - SEAT_BACK * sa
      const fx = -Math.sin(pose.yaw), fz = -Math.cos(pose.yaw)
      // the inverse of the rider's pose (SledActivity): the sled's centre ahead of the root, its snow under the deck
      _p.set(pose.pos.x + fx * back, pose.pos.y - 1.6 - up + 0.15, pose.pos.z + fz * back)
      _e.set(pitch, pose.yaw, 0)
      remote.setMatrixAt(n++, _m.compose(_p, _q.setFromEuler(_e), ONE))
    })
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
