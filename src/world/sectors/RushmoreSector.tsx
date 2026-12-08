/**
 * The Rushmore sector (12 o'clock): granite badlands. Tall weathered rock spires and mesas, scree fields,
 * a little quarry with cut blocks and a derrick crane, a mine mouth with cart rails, cairns along the trail
 * and eagles circling overhead. Everything is placed in world coordinates with polar().
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { makeSnowyMaterial, roughen } from '../materials'
import { rng } from '../shape'
import { useMats } from '../places/kit'
import { blocked, polar, SECTOR_HALF } from './frame'

export const HOUR = 12

type Inst = { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; rx?: number; rz?: number }

function useInstances(ref: React.RefObject<THREE.InstancedMesh | null>, items: Inst[]) {
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const o = new THREE.Object3D()
    items.forEach((it, i) => {
      o.position.set(it.x, it.y, it.z)
      o.rotation.set(it.rx ?? 0, it.ry, it.rz ?? 0)
      o.scale.set(it.sx, it.sy, it.sz)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [ref, items])
}

/** Scatter `n` points over the wedge between radii r0..r1, skipping blocked ground. */
function scatter(seed: number, n: number, r0: number, r1: number, pad = 0, edge = 0.9) {
  const rand = rng(seed)
  const out: { x: number; y: number; z: number; t: number }[] = []
  for (let i = 0; i < n * 8 && out.length < n; i++) {
    const r = r0 + Math.sqrt(rand()) * (r1 - r0)
    const off = (rand() * 2 - 1) * SECTOR_HALF * edge
    const p = polar(HOUR, r, off)
    if (r < 252 && blocked(p.x, p.z, pad)) continue
    out.push({ ...p, t: rand() })
  }
  return out
}

function Spires() {
  const geo = useMemo(() => {
    const g = roughen(new THREE.CylinderGeometry(0.55, 1, 1, 9, 6), 0.16, 1.4, 12)
    g.translate(0, 0.5, 0)
    g.computeVertexNormals()
    return g
  }, [])
  const mat = useMemo(() => makeSnowyMaterial('#8e8a85', { threshold: 0.45 }), [])
  const items = useMemo<Inst[]>(
    () =>
      scatter(1201, 70, 70, 420, 4).map((p, i) => {
        const h = 6 + p.t * 22 + (Math.hypot(p.x, p.z) > 252 ? 14 : 0)
        const w = 2 + p.t * 3.5
        return { x: p.x, y: p.y - 1, z: p.z, sx: w, sy: h, sz: w * (0.8 + (i % 3) * 0.15), ry: p.t * 6.28, rz: (p.t - 0.5) * 0.12 }
      }),
    [],
  )
  const ref = useRef<THREE.InstancedMesh>(null)
  useInstances(ref, items)
  return (
    <>
      <instancedMesh ref={ref} args={[geo, mat, items.length]} castShadow receiveShadow />
      <RigidBody type="fixed" colliders={false}>
        {items
          .filter((s) => Math.hypot(s.x, s.z) < 252)
          .map((s, i) => (
            <CylinderCollider key={i} args={[s.sy / 2, s.sx * 0.75]} position={[s.x, s.y + s.sy / 2, s.z]} />
          ))}
      </RigidBody>
    </>
  )
}

function Mesas() {
  const geo = useMemo(() => {
    const g = roughen(new THREE.CylinderGeometry(1, 1.25, 1, 14, 3), 0.1, 1.1, 21)
    g.translate(0, 0.5, 0)
    g.computeVertexNormals()
    return g
  }, [])
  const mat = useMemo(() => makeSnowyMaterial('#9a9188', { threshold: 0.4 }), [])
  const items = useMemo<Inst[]>(
    () =>
      scatter(1202, 9, 230, 430, 10, 0.8).map((p) => ({ x: p.x, y: p.y - 2, z: p.z, sx: 14 + p.t * 16, sy: 16 + p.t * 18, sz: 12 + p.t * 12, ry: p.t * 6.28 })),
    [],
  )
  const ref = useRef<THREE.InstancedMesh>(null)
  useInstances(ref, items)
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} castShadow receiveShadow />
}

function Scree() {
  const geo = useMemo(() => {
    const g = roughen(new THREE.DodecahedronGeometry(1, 0), 0.2, 2, 5)
    g.computeVertexNormals()
    return g
  }, [])
  const mat = useMemo(() => makeSnowyMaterial('#7d7a77', { threshold: 0.5 }), [])
  const items = useMemo<Inst[]>(() => {
    const out: Inst[] = []
    const rand = rng(1203)
    // scree spills around the base of each cluster centre
    scatter(1204, 40, 60, 400, 2).forEach((c) => {
      const n = 6 + Math.floor(rand() * 10)
      for (let k = 0; k < n; k++) {
        const x = c.x + (rand() - 0.5) * 9
        const z = c.z + (rand() - 0.5) * 9
        const s = 0.25 + rand() * 0.7
        out.push({ x, y: c.y + s * 0.2, z, sx: s * 1.3, sy: s * 0.7, sz: s, ry: rand() * 6.28, rx: rand() * 0.5 })
      }
    })
    return out
  }, [])
  const ref = useRef<THREE.InstancedMesh>(null)
  useInstances(ref, items)
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} receiveShadow />
}

function Cairns() {
  const geo = useMemo(() => new THREE.DodecahedronGeometry(1, 0), [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#a6a19a', roughness: 0.95, flatShading: true }), [])
  const items = useMemo<Inst[]>(() => {
    const out: Inst[] = []
    // a cairn every ~24 m beside the trail, alternating sides
    for (let r = 64, i = 0; r < 240; r += 24, i++) {
      const p = polar(HOUR, r, (i % 2 ? 1 : -1) * (5.5 / r))
      let y = p.y
      for (let k = 0; k < 4; k++) {
        const s = 0.55 - k * 0.1
        out.push({ x: p.x + (k % 2) * 0.08, y: y + s * 0.6, z: p.z, sx: s * 1.2, sy: s * 0.75, sz: s, ry: k * 1.3 })
        y += s * 1.1
      }
    }
    return out
  }, [])
  const ref = useRef<THREE.InstancedMesh>(null)
  useInstances(ref, items)
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} castShadow={false} />
}

/** A small granite quarry: cut blocks, a timber derrick crane, a hut and a cart. */
function Quarry() {
  const m = useMats()
  const site = useMemo(() => polar(HOUR, 108, -0.17), [])
  const yaw = useMemo(() => -Math.atan2(site.x, -site.z) + Math.PI, [site])
  const blocks = useMemo<Inst[]>(() => {
    const rand = rng(1205)
    const out: Inst[] = []
    for (let i = 0; i < 26; i++) {
      const s = 0.8 + rand() * 0.9
      const stack = i % 3
      out.push({ x: (rand() - 0.5) * 16, y: s * 0.5 + stack * s * 0.95, z: (rand() - 0.5) * 12, sx: s * 1.6, sy: s, sz: s * 1.1, ry: rand() * 0.6 })
    }
    return out
  }, [])
  const ref = useRef<THREE.InstancedMesh>(null)
  useInstances(ref, blocks)
  const blockMat = useMemo(() => makeSnowyMaterial('#b3aea6', { threshold: 0.6 }), [])
  const boom = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (boom.current) boom.current.rotation.y = Math.sin(clock.elapsedTime * 0.15) * 0.6
  })
  return (
    <group position={[site.x, site.y, site.z]} rotation={[0, yaw, 0]}>
      <instancedMesh ref={ref} args={[undefined, blockMat, blocks.length]} castShadow receiveShadow>
        <boxGeometry />
      </instancedMesh>
      {/* derrick */}
      <group position={[7, 0, -6]}>
        <mesh material={m.darkWood} position={[0, 5, 0]} castShadow>
          <boxGeometry args={[0.5, 10, 0.5]} />
        </mesh>
        <group ref={boom} position={[0, 8.5, 0]}>
          <mesh material={m.wood} position={[4, 0, 0]} rotation={[0, 0, -0.25]} castShadow>
            <boxGeometry args={[9, 0.35, 0.35]} />
          </mesh>
          <mesh material={m.metal} position={[8, -2.6, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 4.4, 4]} />
          </mesh>
          <mesh material={blockMat} position={[8, -5.2, 0]} castShadow>
            <boxGeometry args={[1.4, 0.9, 1]} />
          </mesh>
        </group>
        {[0, 2.1, 4.2].map((a) => (
          <mesh key={a} material={m.darkWood} position={[Math.cos(a) * 2.2, 3.4, Math.sin(a) * 2.2]} rotation={[Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55]}>
            <boxGeometry args={[0.25, 8, 0.25]} />
          </mesh>
        ))}
      </group>
      {/* tool hut */}
      <group position={[-9, 0, -5]}>
        <mesh material={m.wood} position={[0, 1.4, 0]} castShadow receiveShadow>
          <boxGeometry args={[4, 2.8, 3.2]} />
        </mesh>
        <mesh material={m.roof} position={[0, 3.1, 0]} rotation={[0, 0, 0]} castShadow>
          <boxGeometry args={[4.6, 0.3, 3.8]} />
        </mesh>
        <mesh material={m.snow} position={[0, 3.35, 0]}>
          <boxGeometry args={[4.7, 0.25, 3.9]} />
        </mesh>
        <mesh material={m.window} position={[0, 1.6, 1.61]}>
          <planeGeometry args={[1, 0.8]} />
        </mesh>
      </group>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[2, 1.4, 1.6]} position={[-9, 1.4, -5]} />
        <CylinderCollider args={[5, 0.4]} position={[7, 5, -6]} />
      </RigidBody>
    </group>
  )
}

/** A mine mouth cut into a spire cluster, with rails running out to a tipped ore cart. */
function Mine() {
  const m = useMats()
  const site = useMemo(() => polar(HOUR, 205, 0.16), [])
  const yaw = useMemo(() => -Math.atan2(site.x, -site.z) + Math.PI, [site])
  const rock = useMemo(() => makeSnowyMaterial('#8a8580', { threshold: 0.45 }), [])
  const rockGeo = useMemo(() => {
    const g = roughen(new THREE.IcosahedronGeometry(1, 2), 0.18, 1.5, 33)
    g.computeVertexNormals()
    return g
  }, [])
  const sleepers = useMemo<Inst[]>(() => Array.from({ length: 14 }, (_, i) => ({ x: 0, y: 0.06, z: 1 + i * 0.9, sx: 1.6, sy: 0.12, sz: 0.3, ry: 0 })), [])
  const ref = useRef<THREE.InstancedMesh>(null)
  useInstances(ref, sleepers)
  return (
    <group position={[site.x, site.y, site.z]} rotation={[0, yaw, 0]}>
      <mesh geometry={rockGeo} material={rock} position={[0, 3, -5]} scale={[9, 7, 6]} castShadow receiveShadow />
      {/* timber portal */}
      <mesh material={m.darkWood} position={[-1.3, 1.5, 0.6]}>
        <boxGeometry args={[0.35, 3, 0.35]} />
      </mesh>
      <mesh material={m.darkWood} position={[1.3, 1.5, 0.6]}>
        <boxGeometry args={[0.35, 3, 0.35]} />
      </mesh>
      <mesh material={m.darkWood} position={[0, 3.1, 0.6]}>
        <boxGeometry args={[3.2, 0.4, 0.4]} />
      </mesh>
      <mesh position={[0, 1.4, 0.4]}>
        <planeGeometry args={[2.3, 2.8]} />
        <meshBasicMaterial color="#0d0b10" />
      </mesh>
      <mesh material={m.window} position={[0.9, 2.5, 0.85]}>
        <sphereGeometry args={[0.13, 8, 6]} />
      </mesh>
      <instancedMesh ref={ref} args={[undefined, m.darkWood, sleepers.length]}>
        <boxGeometry />
      </instancedMesh>
      {[-0.55, 0.55].map((x) => (
        <mesh key={x} material={m.metal} position={[x, 0.16, 7]}>
          <boxGeometry args={[0.08, 0.08, 13]} />
        </mesh>
      ))}
      {/* ore cart */}
      <group position={[0, 0.2, 11]} rotation={[0.12, 0, 0]}>
        <mesh material={m.metal} position={[0, 0.7, 0]} castShadow>
          <boxGeometry args={[1.3, 0.9, 1.8]} />
        </mesh>
        <mesh material={rock} position={[0, 1.2, 0]} scale={[0.6, 0.35, 0.8]}>
          <icosahedronGeometry args={[1, 0]} />
        </mesh>
      </group>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[6, 4, 3.5]} position={[0, 3, -5.5]} />
        <CuboidCollider args={[0.65, 0.6, 0.9]} position={[0, 0.8, 11]} />
      </RigidBody>
    </group>
  )
}

/** Eagles riding thermals high over the spires. */
function Eagles() {
  const group = useRef<THREE.Group>(null)
  const centre = useMemo(() => polar(HOUR, 230, 0), [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 0.9 }), [])
  const birds = useMemo(() => [0, 1, 2].map((i) => ({ r: 22 + i * 9, h: 48 + i * 7, speed: 0.12 + i * 0.03, phase: i * 2 })), [])
  useFrame(({ clock }) => {
    const g = group.current
    if (!g) return
    const t = clock.elapsedTime
    g.children.forEach((b, i) => {
      const d = birds[i]
      const a = t * d.speed + d.phase
      b.position.set(centre.x + Math.cos(a) * d.r, centre.y + d.h + Math.sin(t * 0.7 + i) * 2, centre.z + Math.sin(a) * d.r)
      b.rotation.set(0, -a, 0.35)
      const wing = Math.sin(t * 3 + i) * 0.25
      b.children[1].rotation.z = wing
      b.children[2].rotation.z = -wing
    })
  })
  return (
    <group ref={group}>
      {birds.map((_, i) => (
        <group key={i}>
          <mesh material={mat} scale={[0.35, 0.3, 1.1]}>
            <sphereGeometry args={[1, 8, 6]} />
          </mesh>
          <mesh material={mat} position={[1.4, 0, 0]}>
            <boxGeometry args={[2.6, 0.08, 0.8]} />
          </mesh>
          <mesh material={mat} position={[-1.4, 0, 0]}>
            <boxGeometry args={[2.6, 0.08, 0.8]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

export function RushmoreSector() {
  return (
    <group>
      <Spires />
      <Mesas />
      <Scree />
      <Cairns />
      <Quarry />
      <Mine />
      <Eagles />
    </group>
  )
}
