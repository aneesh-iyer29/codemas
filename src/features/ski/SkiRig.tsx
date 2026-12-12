/**
 * The ski activity's in-world part (its module `World`, mounted inside Physics while skiing): the skier's own skis and
 * poles (one instanced draw), the snow spray (one instanced draw), and the hook that hands the activity Rapier's world
 * for its obstacle sweeps. The activity writes `rig` in update(); this reads it in a feature frame, after the pose.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useRapier } from '@react-three/rapier'
import { useFeatureFrame, prefersReducedMotion } from '../../activity'
import { poleMatrix, skiMatrix } from './gear'

export { SNOW_TO_ROOT } from './gear'

type RapierWorld = ReturnType<typeof useRapier>['world']
type RapierApi = ReturnType<typeof useRapier>['rapier']

/** Rapier's world and API while the rig is mounted (null before its first render and after it unmounts). */
export const phys: { world: RapierWorld | null; rapier: RapierApi | null } = { world: null, rapier: null }

/** What the activity hands the rig each frame. Positions are the skier's feet on the snow. */
export const rig = {
  on: false,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  /** the snow's normal under the skis (straight up in the air) */
  nx: 0,
  ny: 1,
  nz: 0,
  lean: 0,
  crouch: 0,
  /** 0..1: snow thrown by a skid, a plough or a hard carve */
  spray: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  /** queued bursts: puffs to throw at the skis this frame (a landing, a crash, a train going by) */
  burst: 0,
}

const SPRAY_N = 56

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _p = new THREE.Vector3()

type Puff = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number }

export function SkiRig() {
  const { world, rapier } = useRapier()
  useEffect(() => {
    phys.world = world
    phys.rapier = rapier
    return () => {
      if (phys.world === world) {
        phys.world = null
        phys.rapier = null
      }
    }
  }, [world, rapier])

  const gear = useMemo(() => {
    const geo = new THREE.BoxGeometry(1, 1, 1)
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 })
    const mesh = new THREE.InstancedMesh(geo, mat, 4)
    mesh.name = 'ski-gear'
    mesh.frustumCulled = false
    mesh.castShadow = true
    const ski = new THREE.Color('#d8323f'), pole = new THREE.Color('#2b2f3a')
    mesh.setColorAt(0, ski)
    mesh.setColorAt(1, ski)
    mesh.setColorAt(2, pole)
    mesh.setColorAt(3, pole)
    return mesh
  }, [])

  const spray = useMemo(() => {
    const geo = new THREE.IcosahedronGeometry(1, 0)
    const mat = new THREE.MeshLambertMaterial({ color: '#f4f8ff', emissive: '#5a6680', emissiveIntensity: 0.35 })
    const mesh = new THREE.InstancedMesh(geo, mat, SPRAY_N)
    mesh.name = 'ski-spray'
    mesh.frustumCulled = false
    mesh.count = 0
    const puffs: Puff[] = Array.from({ length: SPRAY_N }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0.2 }))
    return { mesh, puffs, next: 0, acc: 0 }
  }, [])

  useEffect(
    () => () => {
      gear.geometry.dispose()
      ;(gear.material as THREE.Material).dispose()
      gear.dispose()
      spray.mesh.geometry.dispose()
      ;(spray.mesh.material as THREE.Material).dispose()
      spray.mesh.dispose()
    },
    [gear, spray],
  )

  useFeatureFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 15)
    gear.visible = rig.on
    if (rig.on) placeGear(gear)
    stepSpray(spray, dt)
  })

  return (
    <>
      <primitive object={gear} />
      <primitive object={spray.mesh} />
    </>
  )
}

/** The two skis on the snow under the feet (rolled onto their edges with the boots) and the poles from the hands (gear.ts). */
function placeGear(mesh: THREE.InstancedMesh) {
  for (let i = 0; i < 2; i++) mesh.setMatrixAt(i, skiMatrix(_m, i ? 1 : -1, rig.x, rig.y, rig.z, rig.yaw, rig.nx, rig.ny, rig.nz, rig.lean, rig.crouch))
  for (let i = 0; i < 2; i++) mesh.setMatrixAt(2 + i, poleMatrix(_m, i ? 1 : -1, rig.x, rig.y, rig.z, rig.yaw, rig.lean, rig.crouch, rig.nx, rig.ny, rig.nz))
  mesh.instanceMatrix.needsUpdate = true
}

function stepSpray(sp: { mesh: THREE.InstancedMesh; puffs: Puff[]; next: number; acc: number }, dt: number) {
  const reduced = prefersReducedMotion()
  // emit: a steady stream while spraying, bursts on demand
  if (rig.on && !reduced) {
    sp.acc += rig.spray * 70 * dt
    let n = Math.floor(sp.acc)
    sp.acc -= n
    n += rig.burst
    rig.burst = 0
    const sx = rig.x, sy = rig.y + 0.05, sz = rig.z
    for (let k = 0; k < n; k++) {
      const p = sp.puffs[sp.next]
      sp.next = (sp.next + 1) % SPRAY_N
      const a = Math.random() * Math.PI * 2
      const out = 0.8 + Math.random() * 2.2
      p.x = sx + (Math.random() - 0.5) * 0.6
      p.y = sy
      p.z = sz + (Math.random() - 0.5) * 0.6
      p.vx = rig.vx * 0.35 + Math.cos(a) * out
      p.vy = 1.2 + Math.random() * 2.2
      p.vz = rig.vz * 0.35 + Math.sin(a) * out
      p.max = p.life = 0.45 + Math.random() * 0.5
      p.size = 0.07 + Math.random() * 0.12
    }
  } else rig.burst = 0
  let count = 0
  for (const p of sp.puffs) {
    if (p.life <= 0) continue
    p.life -= dt
    if (p.life <= 0) continue
    p.vy -= 6 * dt
    const drag = Math.exp(-2.5 * dt)
    p.vx *= drag
    p.vz *= drag
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.z += p.vz * dt
    const k = p.life / p.max
    const s = p.size * (0.4 + 0.6 * k) * (1 + (1 - k) * 1.5)
    _p.set(p.x, p.y, p.z)
    _q.identity()
    _s.set(s, s, s)
    _m.compose(_p, _q, _s)
    sp.mesh.setMatrixAt(count++, _m)
  }
  sp.mesh.count = count
  if (count) sp.mesh.instanceMatrix.needsUpdate = true
}
