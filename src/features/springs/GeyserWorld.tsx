/**
 * The geyser activity's in-world part (its module `World`, inside Physics while you fly): hands the activity Rapier's
 * world for its rays, and draws your parasol in your avatar's right hand (two draws, one of them hidden: open or
 * furled). The hand is solved the way your avatar is (Avatar.tsx), from the pose and lean the activity shares.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useRapier } from '@react-three/rapier'
import { useFeatureFrame } from '../../activity'
import { player } from '../../lib/runtime'
import { makePartMatrices, makeRig, partAnchors, solveAvatar } from '../../world/Avatar'
import { propMaterialBare } from '../../world/sectors/scatter'
import { parasolClosedProp, parasolOpenProp } from '../../world/sectors/springs/kit'
import { bindPhys, live } from './live'

const rig = makeRig()
const parts = makePartMatrices()
const pts = { handL: new THREE.Vector3(), handR: new THREE.Vector3(), feet: new THREE.Vector3(), seat: new THREE.Vector3() }
const euler = new THREE.Euler(0, 0, 0, 'YXZ')
/** The parasol rolls up to 8° toward the side you steer (springs.md §3.4). */
const ROLL = 0.14

export default function GeyserWorld() {
  const { world, rapier } = useRapier()
  useEffect(() => bindPhys(world, rapier), [world, rapier])

  const m = useMemo(() => {
    const open = new THREE.Mesh(parasolOpenProp().solid!, propMaterialBare())
    open.name = 'parasol-open'
    const closed = new THREE.Mesh(parasolClosedProp().solid!, propMaterialBare())
    closed.name = 'parasol-closed'
    open.visible = closed.visible = false
    return { open, closed }
  }, [])

  useFeatureFrame(() => {
    if (!live.on) {
      m.open.visible = m.closed.visible = false
      return
    }
    rig.root.set(player.pos.x, player.pos.y - 1.6, player.pos.z)
    rig.yaw = player.yaw
    rig.pitch = player.pitch
    rig.pose = live.pose
    rig.lean = live.lean
    rig.crouch = 0
    partAnchors(solveAvatar(rig, parts), pts)
    const k = live.open
    euler.set(live.tilt * k, player.yaw, -live.lean * ROLL * k)
    // the pop: the canopy spreads from the furled cone; under 15% open the furled parasol shows instead
    const show = k >= 0.15 ? m.open : m.closed
    const hide = show === m.open ? m.closed : m.open
    show.visible = true
    hide.visible = false
    show.position.copy(pts.handR)
    show.rotation.copy(euler)
    if (show === m.open) show.scale.set(0.15 + 0.85 * k, 0.75 + 0.25 * k, 0.15 + 0.85 * k)
  })

  return (
    <group name="geyser-parasol">
      <primitive object={m.open} />
      <primitive object={m.closed} />
    </group>
  )
}
