/**
 * Draws the far landmarks (one lit + one glowing merged mesh), their moving parts, and runs the frontier's
 * only animation loop: it advances the shared time uniform (birds, clouds, aurora, smoke) and moves a handful
 * of objects — 7 windmill sails, the train (its steam only while it is out of the tunnels), the lift cabins
 * and the radio dish.
 */
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { glowMaterial, propMaterial } from '../scatter'
import { TIME } from './clock'
import { buildLandmarks } from './build-landmarks'
import { SkyLife } from './SkyLife'
import { smokeGeometry, smokeMaterial } from './skyfx'
import { built } from './timing'

const _o = new THREE.Object3D()

export function Landmarks() {
  const L = built('landmarks', buildLandmarks)
  const steam = built('steam', () => smokeGeometry([{ x: 0, y: 0, z: 0, w: 9, h: 26, dark: 0, speed: 1.4, seed: 5 }]))
  const sails = useRef<THREE.InstancedMesh>(null)
  const cabins = useRef<THREE.InstancedMesh>(null)
  const train = useRef<THREE.Group>(null)
  const steamRef = useRef<THREE.InstancedMesh>(null)
  const dish = useRef<THREE.Mesh>(null)

  useFrame((_, dt) => {
    TIME.value += Math.min(dt, 0.1)
    const t = TIME.value
    const sm = sails.current
    if (sm) {
      const hubs = L.sails.hubs
      for (let i = 0; i < hubs.length; i++) {
        const h = hubs[i]
        _o.position.set(h.x, h.y, h.z)
        _o.rotation.set(0, h.yaw, h.phase + t * h.speed)
        _o.updateMatrix()
        sm.setMatrixAt(i, _o.matrix)
      }
      sm.instanceMatrix.needsUpdate = true
    }
    const tr = train.current
    if (tr) {
      const T = L.train
      // phased so the train is out on the viaduct a few seconds after load, then crawls into the tunnel
      const L2 = T.s1 - T.s0
      const s = T.s0 + ((t * T.speed + L2 * 0.5 - 18) % L2)
      tr.position.set(T.ax + T.ux * s, T.deck + 0.35, T.az + T.uz * s)
      // the chimney (2.5 m behind the front) only smokes in the open, not up through the hills
      if (steamRef.current) steamRef.current.visible = s - 2.5 > T.p0 && s - 2.5 < T.p1
    }
    const cm = cabins.current
    if (cm) {
      const { path, cum, total, count, yaw } = L.lift
      for (let i = 0; i < count; i++) {
        const s = (t * 2.4 + (i / count) * total) % total
        let k = 0
        while (k < cum.length - 2 && cum[k + 1] < s) k++
        const f = (s - cum[k]) / Math.max(1e-3, cum[k + 1] - cum[k])
        _o.position.set(
          path[k * 3] + (path[k * 3 + 3] - path[k * 3]) * f,
          path[k * 3 + 1] + (path[k * 3 + 4] - path[k * 3 + 1]) * f,
          path[k * 3 + 2] + (path[k * 3 + 5] - path[k * 3 + 2]) * f,
        )
        _o.rotation.set(0, yaw, 0)
        _o.updateMatrix()
        cm.setMatrixAt(i, _o.matrix)
      }
      cm.instanceMatrix.needsUpdate = true
    }
    if (dish.current) dish.current.rotation.y = 0.8 + t * 0.025
  })

  return (
    <group name="landmarks">
      <mesh name="far-landmarks" geometry={L.solid} material={propMaterial()} />
      <mesh name="far-lights" geometry={L.glow} material={glowMaterial()} />
      <instancedMesh name="air-windmill-sails" ref={sails} args={[L.sails.geo, propMaterial(), L.sails.hubs.length]} frustumCulled={false} />
      <instancedMesh name="air-lift-cabins" ref={cabins} args={[L.lift.geo, propMaterial(), L.lift.count]} frustumCulled={false} />
      <group name="air-train" ref={train} rotation={[0, L.train.yaw - Math.PI / 2, 0]} position={[L.train.ax, L.train.deck, L.train.az]}>
        <mesh name="air-train-cars" geometry={L.train.geo} material={propMaterial()} frustumCulled={false} />
        <instancedMesh name="air-train-steam" ref={steamRef} args={[steam, smokeMaterial(), 1]} position={[-2.5, 7.4, 0]} frustumCulled={false} renderOrder={2} />
      </group>
      <mesh name="air-radio-dish" ref={dish} geometry={L.dish.geo} material={propMaterial()} position={[L.dish.x, L.dish.y, L.dish.z]} />
      <SkyLife smokes={L.smokes} />
    </group>
  )
}
