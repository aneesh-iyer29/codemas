/**
 * The springs' wildlife: snow monkeys soaking (gentle bob) and walking the rims, red-crowned cranes in the
 * hot stream (slow neck motion), a red fox on the bank watching them, kites riding the volcano's thermals,
 * rubber ducks bobbing in a pool and bubbling mud. Each kind is one instanced mesh; all are animated from the
 * sector's single loop (and only when the camera is within ~250 m).
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { propMaterialBare } from '../scatter'
import { type AnimSet, useAnim } from './anim'
import { birdProp, bubbleProp, CRANE_NECK_BASE, craneBodyProp, craneNeckProp, duckProp, foxProp, monkeyProp, monkeyWalkProp } from './kit'

type P = { x: number; y: number; z: number }
const _o = new THREE.Object3D()

function makeInstanced(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, name: string, shadow = false) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n))
  m.count = n
  m.name = name
  m.castShadow = shadow
  m.receiveShadow = true
  m.frustumCulled = false
  return m
}
const set = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, ry: number, rx = 0, rz = 0, s = 1) => {
  _o.position.set(x, y, z)
  _o.rotation.set(rx, ry, rz)
  _o.scale.setScalar(s)
  _o.updateMatrix()
  m.setMatrixAt(i, _o.matrix)
}
const far = (cam: THREE.Vector3, x: number, z: number, r = 250) => (cam.x - x) ** 2 + (cam.z - z) ** 2 > r * r
const [NECK_X, NECK_Y, NECK_Z] = CRANE_NECK_BASE

export function Critters({
  anims,
  soak,
  walkers,
  cranes,
  fox,
  birdsAt,
  ducks,
  mud,
}: {
  anims: AnimSet
  soak: (P & { ry: number })[]
  walkers: { x: number; y: number; z: number; r: number; speed: number }[]
  cranes: (P & { ry: number })[]
  fox: P & { ry: number }
  birdsAt: P[]
  ducks: P[]
  mud: (P & { s?: number })[]
}) {
  const meshes = useMemo(() => {
    const monkeys = makeInstanced(monkeyProp().solid!, propMaterialBare(), soak.length, 'monkeys')
    soak.forEach((m, i) => set(monkeys, i, m.x, m.y, m.z, m.ry))
    const walk = makeInstanced(monkeyWalkProp().solid!, propMaterialBare(), walkers.length, 'monkeys-walking')
    const body = makeInstanced(craneBodyProp().solid!, propMaterialBare(), cranes.length, 'cranes')
    cranes.forEach((c, i) => set(body, i, c.x, c.y, c.z, c.ry))
    const neck = makeInstanced(craneNeckProp().solid!, propMaterialBare(), cranes.length, 'air-crane-necks')
    const foxM = makeInstanced(foxProp().solid!, propMaterialBare(), 1, 'fox')
    set(foxM, 0, fox.x, fox.y, fox.z, fox.ry)
    const birds = makeInstanced(birdProp().solid!, propMaterialBare(), 6, 'air-birds')
    const duck = makeInstanced(duckProp().solid!, propMaterialBare(), ducks.length, 'ducks')
    const bubbles = makeInstanced(bubbleProp().solid!, propMaterialBare(), mud.length * 3, 'mud-bubbles')
    for (const m of [monkeys, walk, body, neck, foxM, birds, duck, bubbles]) m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    return { monkeys, walk, body, neck, foxM, birds, duck, bubbles }
  }, [soak, walkers, cranes, fox, ducks, mud])

  const centre = useMemo(() => {
    const all = [...soak, ...cranes, fox]
    return { x: all.reduce((a, p) => a + p.x, 0) / all.length, z: all.reduce((a, p) => a + p.z, 0) / all.length }
  }, [soak, cranes, fox])

  useAnim(
    anims,
    useMemo(
      () => (t: number, _dt: number, cam: THREE.Vector3) => {
        const { monkeys, walk, neck, foxM, birds, duck, bubbles } = meshes
        // soaking monkeys bob and turn their heads a little
        let dirty = false
        for (let i = 0; i < soak.length; i++) {
          const m = soak[i]
          if (far(cam, m.x, m.z)) continue
          set(monkeys, i, m.x, m.y + 0.03 * Math.sin(t * 1.2 + i * 1.7), m.z, m.ry + 0.25 * Math.sin(t * 0.35 + i * 2.3))
          dirty = true
        }
        if (dirty) monkeys.instanceMatrix.needsUpdate = true
        // two monkeys walking round the rims of their pools
        for (let i = 0; i < walkers.length; i++) {
          const w = walkers[i]
          if (far(cam, w.x, w.z)) continue
          const a = t * w.speed + i * 2
          const x = w.x + Math.cos(a) * w.r, z = w.z + Math.sin(a) * w.r
          const dir = w.speed > 0 ? 1 : -1
          set(walk, i, x, w.y + Math.abs(Math.sin(t * 5 + i)) * 0.03, z, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir))
          walk.instanceMatrix.needsUpdate = true
        }
        // cranes: the neck sways, and every so often dips to the water
        for (let i = 0; i < cranes.length; i++) {
          const c = cranes[i]
          if (far(cam, c.x, c.z)) continue
          const cs = Math.cos(c.ry), sn = Math.sin(c.ry)
          const ph = (t * 0.13 + i * 0.37) % 1
          const dip = ph > 0.82 ? Math.sin(((ph - 0.82) / 0.18) * Math.PI) * 1.1 : 0
          set(neck, i, c.x + NECK_X * cs + NECK_Z * sn, c.y + NECK_Y, c.z - NECK_X * sn + NECK_Z * cs, c.ry + 0.3 * Math.sin(t * 0.4 + i), 0.12 * Math.sin(t * 0.6 + i * 1.3) + dip)
          neck.instanceMatrix.needsUpdate = true
        }
        // the fox turns to watch
        if (!far(cam, fox.x, fox.z)) {
          set(foxM, 0, fox.x, fox.y, fox.z, fox.ry + 0.5 * Math.sin(t * 0.23) + 0.15 * Math.sin(t * 1.1))
          foxM.instanceMatrix.needsUpdate = true
        }
        // kites circling the volcano, two more over the terraces (seen from a long way off, so a wider reach)
        for (let j = 0; j < birdsAt.length; j++) {
          const b = birdsAt[j]
          if (far(cam, b.x, b.z, 320)) continue
          for (let k = 0; k < 3; k++) {
            const i = j * 3 + k
            const r = 18 + k * 9 + j * 4
            const a = t * (0.16 + k * 0.03) * (j ? -1 : 1) + k * 2.1
            const x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r
            const yaw = Math.atan2(-Math.sin(a), Math.cos(a)) * (j ? -1 : 1) + (j ? Math.PI : 0)
            set(birds, i, x, b.y + k * 5 + Math.sin(t * 0.7 + i) * 1.5, z, yaw, 0, (j ? -0.3 : 0.3) + Math.sin(t * 4 + i) * 0.12, 1.4)
          }
          birds.instanceMatrix.needsUpdate = true
        }
        // rubber ducks bob and drift round their pool
        if (ducks.length && !far(cam, ducks[0].x, ducks[0].z)) {
          for (let i = 0; i < ducks.length; i++) {
            const d = ducks[i]
            const a = t * 0.08 + i
            set(duck, i, d.x + Math.cos(a) * 0.4, d.y + 0.02 * Math.sin(t * 2 + i * 1.3), d.z + Math.sin(a) * 0.4, a * 2 + i, 0.08 * Math.sin(t * 1.7 + i), 0.08 * Math.cos(t * 1.3 + i))
          }
          duck.instanceMatrix.needsUpdate = true
        }
        // mud bubbles swell and pop
        if (mud.length && !far(cam, centre.x, centre.z, 400)) {
          for (let i = 0; i < mud.length; i++) {
            const m = mud[i]
            const s0 = m.s ?? 1
            for (let k = 0; k < 3; k++) {
              const ph = (t * (0.45 + k * 0.13) + i * 0.31 + k * 0.37) % 1
              const s = ph < 0.8 ? (ph / 0.8) * s0 * (0.6 + 0.3 * k) : 0.001
              const a = i * 2.1 + k * 2.3
              set(bubbles, i * 3 + k, m.x + Math.cos(a) * 0.45 * s0, m.y + 0.14, m.z + Math.sin(a) * 0.45 * s0, 0, 0, 0, s)
            }
          }
          bubbles.instanceMatrix.needsUpdate = true
        }
      },
      [meshes, soak, walkers, cranes, fox, birdsAt, ducks, mud, centre],
    ),
  )

  return (
    <group name="critters">
      <primitive object={meshes.monkeys} />
      <primitive object={meshes.walk} />
      <primitive object={meshes.body} />
      <primitive object={meshes.neck} />
      <primitive object={meshes.foxM} />
      <primitive object={meshes.birds} />
      <primitive object={meshes.duck} />
      <primitive object={meshes.bubbles} />
    </group>
  )
}
