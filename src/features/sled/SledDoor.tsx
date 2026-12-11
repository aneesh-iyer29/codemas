/**
 * The house's front door (sled.md §3.9 and §5 "House extras"): two deep-red plank leaves with ledges, a brace, iron
 * strap hinges and brass knobs, in the doorway at the house's DOOR anchor; one instanced draw, no shadow. Shut, with a
 * fixed collider across the doorway, until this player has ridden down the hill today; then both leaves swing in 100°
 * over 1.2 s on the framework's panel ease, just as the ride hands back to walking on the porch, and each open leaf
 * has its own collider once they are past 60°. The latch and its step are door.ts's. "Ridden down today" is this
 * device's record joined with the server's (`my_sled`, asked when the door mounts, when the player changes and when
 * the page comes back to view), so a run on another device opens it too. Mounted by the sled's World, so with the
 * sled feature switched off the doorway is simply open.
 */
import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { activeId, kernel, useFeatureFrame } from '../../activity'
import { player } from '../../lib/runtime'
import { groundHeight } from '../../world/shape'
import { DOOR, poiToWorld, worldToPoi } from '../../world/sectors/mill/anchors'
import { box, paint, sledMaterial } from './sledProp'
import { door, doorState, nextShut, OPEN_ANGLE, stepDoor } from './door'
import { doorOpenToday } from './state'
import { sledApi } from './api'

// The doorway (house.ts), POI-local: 1.6 m between the jambs at x ±0.8, the front wall from z 5.7 to 6.0, the floor
// 0.12 m up, the lintel at 2.62 m.
const HALF = DOOR.width / 2
const WALL_IN = DOOR.z - 0.3
/** Each leaf's width, height and thickness; the hinges' x (±) and z (the leaves close 2 cm out from the room). */
const W = 0.79, H = 2.48, T = 0.06
const HINGE_X = 0.795, HINGE_Z = WALL_IN + 0.05
const LEAF_Y = DOOR.y + 0.005

const PLANKS = ['#7e1c1a', '#731917', '#84211d', '#781b19']
const BATTEN = '#661513'
const IRON = '#2a292d'
const BRASS = '#e0b65a'

/** A slab `w` wide and `d` deep from (x0, y0) to (x1, y1) in the leaf's plane, at depth z. */
function slab(w: number, d: number, x0: number, y0: number, x1: number, y1: number, z: number, color: string) {
  const g = new THREE.BoxGeometry(w, Math.hypot(x1 - x0, y1 - y0), d)
  g.rotateZ(Math.atan2(-(x1 - x0), y1 - y0))
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, z)
  return paint(g, color)
}

/**
 * One leaf: its hinge edge on the y axis, reaching to x = W, its thickness centred on z = 0, its foot at y 0. Both
 * faces are alike, so the right leaf is the same geometry turned half round. About 290 triangles.
 */
function leafGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const gap = 0.008, pw = (W - 3 * gap) / 4
  for (let i = 0; i < 4; i++) parts.push(box(pw, H, T, pw / 2 + i * (pw + gap), H / 2, 0, PLANKS[i]))
  for (const s of [-1, 1]) {
    const z = s * (T / 2 + 0.011)
    for (const y of [0.42, 2.06]) parts.push(box(W - 0.06, 0.13, 0.022, W / 2, y, z, BATTEN))
    parts.push(slab(0.1, 0.022, 0.12, 0.48, W - 0.12, 2.0, z, BATTEN))
    const zs = s * (T / 2 + 0.028)
    for (const y of [0.42, 2.06]) parts.push(box(0.5, 0.05, 0.012, 0.25, y, zs, IRON))
    parts.push(box(0.05, 0.16, 0.012, W - 0.09, 1.02, s * (T / 2 + 0.006), IRON))
    const knob = new THREE.SphereGeometry(0.034, 7, 5)
    knob.translate(W - 0.09, 1.02, s * (T / 2 + 0.045))
    parts.push(paint(knob, BRASS))
  }
  const g = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  if (!g) throw new Error('sled door: the leaf geometry did not merge')
  return g
}

const UP = new THREE.Vector3(0, 1, 0)
const ONE = new THREE.Vector3(1, 1, 1)
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _l = { x: 0, z: 0 }

/** The latch's next value from where the player stands now (`first`: the door has just appeared). */
function latch(shut: boolean, first = false): boolean {
  worldToPoi(player.pos.x, player.pos.z, _l)
  return nextShut(shut, door.force ?? doorOpenToday(), _l.x, _l.z, first)
}

export default function SledDoor() {
  // the POI's frame in the world (Pois.tsx: its centre on the ground, turned to face the tree)
  const F = useMemo(() => {
    const o = poiToWorld(0, 0, { x: 0, z: 0 })
    const yaw = Math.atan2(-o.x, -o.z)
    const base = groundHeight(o.x, o.z)
    const w = { x: 0, z: 0 }
    const at = (lx: number, ly: number, lz: number): [number, number, number] => {
      poiToWorld(lx, lz, w)
      return [w.x, base + ly, w.z]
    }
    return { yaw, at }
  }, [])
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(leafGeometry(), sledMaterial(), 2)
    m.name = 'sled-door'
    m.receiveShadow = true
    return m
  }, [])
  // the doorway's collider while shut; each leaf's at its open pose while open
  const cols = useMemo(() => {
    const shut = { pos: F.at(0, 1.95, WALL_IN + 0.15), yaw: F.yaw, args: [HALF, 1.95, 0.15] as [number, number, number] }
    const open = [-1, 1].map((s) => {
      const a = s < 0 ? OPEN_ANGLE : Math.PI - OPEN_ANGLE
      const lx = s * HINGE_X + (Math.cos(a) * W) / 2, lz = HINGE_Z - (Math.sin(a) * W) / 2
      return { pos: F.at(lx, LEAF_Y + H / 2, lz), yaw: F.yaw + a, args: [W / 2, H / 2, T / 2 + 0.01] as [number, number, number] }
    })
    return { shut, open }
  }, [F])
  const S = useMemo(() => doorState(latch(false, true)), [])
  const [blocked, setBlocked] = useState(S.blocked)

  useEffect(() => {
    door.mounted = true
    door.shut = S.shut
    return () => {
      door.mounted = false
      door.shut = false
    }
  }, [S])
  useEffect(() => () => mesh.geometry.dispose(), [mesh])
  // the server's word on today joins this device's record (the latch reads it four times a second): when the door
  // appears, when the player changes, and when the page comes back to view (a run on the phone while this tab waited)
  useEffect(() => {
    const sync = () => void sledApi().mine()
    const shown = () => {
      if (document.visibilityState === 'visible') sync()
    }
    sync()
    document.addEventListener('visibilitychange', shown)
    const off = kernel.onUser(sync)
    return () => {
      document.removeEventListener('visibilitychange', shown)
      off()
    }
  }, [])

  useFeatureFrame((_, dt) => {
    // the latch, four times a second; a ride holds it as it was, so the leaves swing as walking resumes on the porch
    if (stepDoor(S, dt, activeId() === 'sled', latch, performance.now() < door.veilUntil)) setBlocked(S.blocked)
    door.shut = S.shut
    if (!S.dirty) return
    S.dirty = false
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1
      const [x, y, z] = F.at(s * HINGE_X, LEAF_Y, HINGE_Z)
      _q.setFromAxisAngle(UP, F.yaw + (s < 0 ? S.ang : Math.PI - S.ang))
      mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q, ONE))
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  })

  return (
    <group name="sled-door">
      <primitive object={mesh} />
      <RigidBody type="fixed" colliders={false}>
        {blocked ? (
          <CuboidCollider key="shut" args={cols.shut.args} position={cols.shut.pos} rotation={[0, cols.shut.yaw, 0]} />
        ) : (
          cols.open.map((c, i) => <CuboidCollider key={`open-${i}`} args={c.args} position={c.pos} rotation={[0, c.yaw, 0]} />)
        )}
      </RigidBody>
    </group>
  )
}
