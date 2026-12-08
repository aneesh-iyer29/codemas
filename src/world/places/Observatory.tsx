import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { makeSnowyMaterial } from '../materials'
import { Box, Cyl, NameSign, Pine, SnowCap, type HidingSpot, useMats } from './kit'

type V3 = [number, number, number]

/*
 * Layout (local frame, +Z toward the tree):
 *   - Round building centred at the origin: wall ring radius 4.3 (inner 4.08), 4.5 m tall, door gap
 *     ~2.5 m wide facing +Z, silver dome (r 4.7) with a slot facing +Z.
 *   - Inside: telescope drum at (0, 0, -0.6); desk + charts at x ≈ -3; map cabinet at x ≈ 3 with the
 *     top drawer pulled out toward the centre; orrery and star mobile at (-2, 0, -2.7); ladder at back right.
 *   - Outside: path to +Z, lanterns at the door, bench at (-5.3, 0, 6.6), visitor telescope on a
 *     stone plinth at (5.6, 0, 7.4).
 */
const R = 4.3
const WALL_T = 0.45
const WALL_H = 4.5
const N = 20
const FLOOR = 0.04
const DRUM: V3 = [0, 0, -0.6]
const PLINTH: V3 = [5.6, 0, 7.4]

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'telescope', label: "Tucked beside the big telescope's base", x: -1.35, y: FLOOR, z: -0.6 },
  { id: 'map-drawer', label: 'In the pulled-out map drawer', x: 2.15, y: 0.87, z: -0.2 },
  { id: 'tripod', label: 'Under the visitor telescope outside', x: PLINTH[0], y: 0.5, z: PLINTH[2] },
]

// ---------- shared geometry / materials ----------
const BOX = new THREE.BoxGeometry(1, 1, 1)
const CYL = new THREE.CylinderGeometry(1, 1, 1, 12)
const SPHERE = new THREE.SphereGeometry(1, 14, 10)
const OCTA = new THREE.OctahedronGeometry(1)
const PLANE = new THREE.PlaneGeometry(1, 1)
const TORUS = new THREE.TorusGeometry(1, 0.03, 6, 40)
const MOUND = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2)

let obMats: ReturnType<typeof makeObMats> | null = null
function makeObMats() {
  return {
    whiteStone: makeSnowyMaterial('#ece8df', { threshold: 0.6 }),
    silver: new THREE.MeshStandardMaterial({ color: '#c3cad6', metalness: 0.65, roughness: 0.3, side: THREE.DoubleSide }),
    paintWhite: new THREE.MeshStandardMaterial({ color: '#f2efe8', roughness: 0.6 }),
    navy: new THREE.MeshStandardMaterial({ color: '#1d2a4a', roughness: 0.9 }),
    paper: new THREE.MeshStandardMaterial({ color: '#efe3c4', roughness: 0.95 }),
  }
}
function useObMats() {
  return useMemo(() => (obMats ??= makeObMats()), [])
}

function m4(p: V3, r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) {
  return new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s))
}

/** Instanced mesh from a list of matrices (matrices must be stable, e.g. module constants). */
function Inst({ geo, mat, ms, shadow = true }: { geo: THREE.BufferGeometry; mat: THREE.Material; ms: THREE.Matrix4[]; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const im = ref.current
    if (!im) return
    ms.forEach((m, i) => im.setMatrixAt(i, m))
    im.instanceMatrix.needsUpdate = true
    im.computeBoundingSphere()
  }, [ms])
  return <instancedMesh ref={ref} args={[geo, mat, ms.length]} castShadow={shadow} receiveShadow />
}

let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

// ---------- walls ----------
const CHORD = 2 * R * Math.tan(Math.PI / N) + 0.04
const SEG_ANGLES = Array.from({ length: N }, (_, i) => (i + 0.5) * ((Math.PI * 2) / N)).filter((_, i) => i !== 0 && i !== N - 1)
const WALL_MS = SEG_ANGLES.map((a) => m4([R * Math.sin(a), WALL_H / 2, R * Math.cos(a)], [0, a, 0], [CHORD, WALL_H, WALL_T]))
const SKIRT_MS = SEG_ANGLES.map((a) => m4([R * Math.sin(a), 0.25, R * Math.cos(a)], [0, a, 0], [CHORD, 0.5, WALL_T + 0.12]))
const WIN_IDX = [3, 6, 13, 16]
const WIN_ANGLES = WIN_IDX.map((i) => (i + 0.5) * ((Math.PI * 2) / N))
const WINDOW_MS = WIN_ANGLES.flatMap((a) => [
  m4([(R + WALL_T / 2 + 0.01) * Math.sin(a), 2.4, (R + WALL_T / 2 + 0.01) * Math.cos(a)], [0, a, 0], [0.6, 1.3, 1]),
  m4([(R - WALL_T / 2 - 0.01) * Math.sin(a), 2.4, (R - WALL_T / 2 - 0.01) * Math.cos(a)], [0, a + Math.PI, 0], [0.6, 1.3, 1]),
])
const SILL_MS = WIN_ANGLES.flatMap((a) => [
  m4([(R + WALL_T / 2 + 0.05) * Math.sin(a), 1.7, (R + WALL_T / 2 + 0.05) * Math.cos(a)], [0, a, 0], [0.85, 0.1, 0.2]),
  m4([(R + WALL_T / 2 + 0.03) * Math.sin(a), 3.12, (R + WALL_T / 2 + 0.03) * Math.cos(a)], [0, a, 0], [0.8, 0.16, 0.12]),
])
const MOUND_MS = ([[-60, 1.2], [-100, 1.0], [140, 1.4], [200, 1.1], [80, 0.9], [250, 1.3]] as [number, number][]).map(([deg, s]) => {
  const a = (deg * Math.PI) / 180
  return m4([(R + 0.6) * Math.sin(a), 0, (R + 0.6) * Math.cos(a)], [0, a, 0], [s * 1.3, s * 0.45, s * 0.8])
})

// ---------- dome ----------
const DOME_R = 4.7
const SLOT = 0.17 // half-angle of the slot wedge
const HOLE = 0.22 // polar opening
function railAngle(phi: number) {
  return phi - Math.PI
}

// ---------- interior bits ----------
const TUBE_RINGS = [-1.7, 0, 1.8, 3.1].map((y) => m4([0, y, 0], [0, 0, 0], [0.47, 0.14, 0.47]))
const DESK_LEGS = ([[-0.35, -0.85], [0.35, -0.85], [-0.35, 0.85], [0.35, 0.85]] as [number, number][]).map(([x, z]) => m4([x, 0.37, z], [0, 0, 0], [0.07, 0.74, 0.07]))
const CHART_STARS = Array.from({ length: 14 }, () => m4([(rand() - 0.5) * 0.5, 0.012, (rand() - 0.5) * 0.65], [0, rand() * 3, 0], [0.025, 0.006, 0.025]))
const CHAIR_LEGS = ([[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]] as [number, number][]).map(([x, z]) => m4([x, 0.22, z], [0, 0, 0], [0.05, 0.44, 0.05]))
const WALL_STARS = Array.from({ length: 22 }, () => {
  const a = rand() * Math.PI * 2
  const r = Math.sqrt(rand()) * 0.8
  const s = 0.03 + rand() * 0.04
  return m4([Math.cos(a) * r, Math.sin(a) * r, 0.01], [0, 0, a], [s, s, 1])
})
const DRAWER_YS = [0.14, 0.32, 0.5, 0.68]
const DRAWER_FRONTS = DRAWER_YS.map((y) => m4([2.53, y, -0.2], [0, 0, 0], [0.03, 0.16, 1.4]))
const DRAWER_HANDLES = [...DRAWER_YS, 0.885].map((y, i) => m4([i === 4 ? 1.7 : 2.5, y, -0.2], [0, 0, 0], [0.04, 0.035, 0.28]))
const ROLLED = ([[3.0, 1.1, -0.6, 0.2], [2.9, 1.1, -0.1, -0.1], [3.1, 1.2, -0.35, 0.05]] as [number, number, number, number][]).map(([x, y, z, r]) =>
  m4([x, y, z], [0, r, Math.PI / 2], [0.06, 0.8, 0.06]),
)
const ORBITS = [0.25, 0.4].map((r) => m4([0, 0, 0], [Math.PI / 2, 0, 0], [r, r, 1]))
const SPIRAL = Array.from({ length: 26 }, (_, k) => {
  const a = k * 0.55
  const r = 0.15 + k * 0.022
  const s = 0.05 + (k % 3) * 0.015
  return m4([Math.cos(a) * r, -k * 0.07, Math.sin(a) * r], [k, k * 0.7, 0], [s, s * 1.4, s])
})
const LADDER_RAILS = [-0.25, 0.25].map((x) => m4([x, 2.0, 0], [0, 0, 0], [0.06, 4.0, 0.08]))
const LADDER_RUNGS = Array.from({ length: 9 }, (_, i) => m4([0, 0.35 + i * 0.4, 0], [0, 0, 0], [0.5, 0.04, 0.05]))
const LADDER_ANGLE = (150 * Math.PI) / 180
const LADDER_BASE: V3 = [3.15 * Math.sin(LADDER_ANGLE), 0, 3.15 * Math.cos(LADDER_ANGLE)]

// ---------- outside ----------
const PAVERS = Array.from({ length: 12 }, (_, i) => {
  const z = 5.2 + i * 0.75
  const x = (i % 2 ? 0.45 : -0.45) + (rand() - 0.5) * 0.2
  return m4([x, 0.03, z], [0, rand() * 0.6, 0], [0.75, 0.06, 0.6])
})
const LEG_TOP = 2.1
const LEG_R = 0.9
const LEG_ALPHA = Math.atan2(LEG_R - 0.08, LEG_TOP)
const LEG_LEN = Math.hypot(LEG_R - 0.08, LEG_TOP)
const TRIPOD_LEGS = [0, 2.094, 4.189].map((b) =>
  new THREE.Matrix4().makeRotationY(b + 0.3).multiply(m4([0, 0.5 + LEG_TOP / 2, (LEG_R + 0.08) / 2], [-LEG_ALPHA, 0, 0], [0.04, LEG_LEN, 0.04])),
)

function Telescope() {
  const m = useMats()
  const o = useObMats()
  return (
    <group position={DRUM}>
      {/* base housing */}
      <Cyl r={0.85} h={1.1} position={[0, 0.55 + FLOOR, 0]} mat={o.paintWhite} seg={20} />
      <mesh geometry={TORUS} material={m.brass} position={[0, 1.05, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.86, 0.86, 1.6]} />
      <mesh geometry={TORUS} material={m.brass} position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.86, 0.86, 1.6]} />
      <Box size={[0.08, 0.55, 0.45]} position={[-0.83, 0.5, 0.25]} rotation={[0, 0.25, 0]} mat={m.brass} />
      <Cyl r={0.95} h={0.08} position={[0, 1.2, 0]} mat={m.brass} seg={20} />
      <CylinderCollider args={[0.6, 0.88]} position={[0, 0.6, 0]} />
      {/* pier and fork */}
      <Cyl r={0.3} rBottom={0.4} h={1.3} position={[0, 1.85, 0]} mat={m.metal} />
      <CylinderCollider args={[0.7, 0.4]} position={[0, 1.9, 0]} />
      <Cyl r={0.6} h={0.12} position={[0, 2.5, 0]} mat={m.metal} seg={16} />
      {[1, -1].map((s) => (
        <Box key={s} size={[0.12, 0.9, 0.3]} position={[s * 0.6, 2.95, 0]} mat={m.metal} />
      ))}
      {/* tube, tilted toward the slot (+Z) */}
      <group position={[0, 3.1, 0]} rotation={[0.5, 0, 0]}>
        <Cyl r={0.42} h={5} position={[0, 0.7, 0]} mat={o.paintWhite} seg={20} />
        <Inst geo={CYL} mat={m.brass} ms={TUBE_RINGS} />
        <Cyl r={0.47} h={0.5} position={[0, 3.4, 0]} mat={m.metal} seg={20} />
        <Cyl r={0.1} h={1.3} position={[0, 0, 0]} rotation={[0, 0, Math.PI / 2]} mat={m.brass} />
        <Cyl r={0.14} h={0.4} position={[0, -2.0, 0]} mat={m.brass} />
        <Cyl r={0.06} h={0.3} position={[0, -2.05, 0.15]} rotation={[Math.PI / 2, 0, 0]} mat={m.metal} seg={8} />
        <Cyl r={0.1} h={1.4} position={[0.55, 1.6, 0]} mat={o.paintWhite} />
        <Box size={[0.2, 0.08, 0.08]} position={[0.45, 1.3, 0]} mat={m.brass} />
        <Box size={[0.3, 0.5, 0.3]} position={[0, -1.1, -0.5]} mat={m.metal} />
      </group>
    </group>
  )
}

function Desk() {
  const m = useMats()
  const o = useObMats()
  return (
    <group>
      <group position={[-3.0, 0, -0.1]}>
        <Box size={[0.85, 0.07, 1.9]} position={[0, 0.78, 0]} mat={m.wood} />
        <Inst geo={BOX} mat={m.darkWood} ms={DESK_LEGS} />
        <Box size={[0.75, 0.6, 0.45]} position={[0, 0.42, -0.65]} mat={m.darkWood} />
        <group position={[0.05, 0.82, 0.25]} rotation={[0, 0.12, 0]}>
          <Box size={[0.6, 0.012, 0.75]} mat={o.navy} shadow={false} />
          <Inst geo={BOX} mat={m.glowCool} ms={CHART_STARS} shadow={false} />
        </group>
        <Box size={[0.5, 0.012, 0.42]} position={[-0.05, 0.822, -0.5]} rotation={[0, -0.2, 0]} mat={o.paper} shadow={false} />
        <Cyl r={0.04} h={0.7} position={[0.25, 0.86, -0.3]} rotation={[Math.PI / 2, 0.4, 0]} mat={o.paper} seg={8} />
        <Cyl r={0.04} h={0.6} position={[0.2, 0.86, 0.75]} rotation={[Math.PI / 2, -0.3, 0]} mat={o.navy} seg={8} />
        <Cyl r={0.1} h={0.04} position={[-0.25, 0.83, 0.8]} mat={m.brass} />
        <Cyl r={0.015} h={0.4} position={[-0.25, 1.03, 0.8]} mat={m.brass} seg={5} />
        <mesh geometry={SPHERE} material={m.window} position={[-0.2, 1.24, 0.75]} scale={0.08} />
        <CuboidCollider args={[0.43, 0.42, 0.95]} position={[0, 0.42, 0]} />
      </group>
      {/* chair */}
      <group position={[-2.25, 0, 0.05]}>
        <Box size={[0.5, 0.06, 0.5]} position={[0, 0.47, 0]} mat={m.redWood} />
        <Box size={[0.06, 0.6, 0.5]} position={[0.22, 0.8, 0]} mat={m.redWood} />
        <Inst geo={BOX} mat={m.darkWood} ms={CHAIR_LEGS} />
        <CuboidCollider args={[0.25, 0.25, 0.25]} position={[0, 0.25, 0]} />
      </group>
      {/* pinned chart on the wall above the desk */}
      <group position={[-3.98, 2.2, -0.1]} rotation={[0, Math.PI / 2, 0]}>
        <mesh geometry={PLANE} material={o.paper} scale={[1.5, 1.0, 1]} />
        <mesh geometry={PLANE} material={o.navy} position={[0, 0, 0.005]} scale={[1.3, 0.8, 1]} />
      </group>
    </group>
  )
}

function MapCabinet() {
  const m = useMats()
  const o = useObMats()
  return (
    <group>
      <Box size={[0.9, 1.0, 1.5]} position={[3.0, 0.5, -0.2]} mat={m.wood} />
      <Box size={[1.0, 0.05, 1.6]} position={[3.0, 1.025, -0.2]} mat={m.darkWood} />
      <CuboidCollider args={[0.45, 0.52, 0.8]} position={[3.0, 0.52, -0.2]} />
      <Inst geo={BOX} mat={m.darkWood} ms={DRAWER_FRONTS} />
      <Inst geo={BOX} mat={m.brass} ms={DRAWER_HANDLES} />
      <Inst geo={CYL} mat={o.paper} ms={ROLLED} />
      {/* the open top drawer, pulled out toward the telescope */}
      <Box size={[0.85, 0.02, 1.36]} position={[2.175, 0.85, -0.2]} mat={m.wood} />
      {[1, -1].map((s) => (
        <Box key={s} size={[0.85, 0.12, 0.02]} position={[2.175, 0.9, -0.2 + s * 0.68]} mat={m.wood} />
      ))}
      <Box size={[0.03, 0.17, 1.4]} position={[1.735, 0.885, -0.2]} mat={m.darkWood} />
      <Box size={[0.76, 0.008, 1.22]} position={[2.18, 0.864, -0.2]} rotation={[0, 0.03, 0]} mat={o.paper} shadow={false} />
      <Box size={[0.5, 0.008, 0.6]} position={[2.1, 0.869, 0.12]} rotation={[0, -0.15, 0]} mat={o.navy} shadow={false} />
      <CuboidCollider args={[0.42, 0.08, 0.7]} position={[2.15, 0.88, -0.2]} />
    </group>
  )
}

function Orrery() {
  const m = useMats()
  const arms = useRef<THREE.Group>(null)
  const mobile = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (arms.current) arms.current.rotation.y += dt * 0.6
    if (mobile.current) mobile.current.rotation.y -= dt * 0.15
  })
  return (
    <group position={[-2.0, 0, -2.7]}>
      <Cyl r={0.3} h={0.05} position={[0, 0.025 + FLOOR, 0]} mat={m.darkWood} />
      <Cyl r={0.07} h={0.8} position={[0, 0.42, 0]} mat={m.darkWood} seg={8} />
      <Cyl r={0.5} h={0.05} position={[0, 0.84, 0]} mat={m.wood} seg={20} />
      <CylinderCollider args={[0.43, 0.5]} position={[0, 0.43, 0]} />
      <Cyl r={0.025} h={0.3} position={[0, 1.0, 0]} mat={m.brass} seg={6} />
      <mesh geometry={SPHERE} material={m.window} position={[0, 1.2, 0]} scale={0.11} />
      <group position={[0, 1.2, 0]}>
        <Inst geo={TORUS} mat={m.brass} ms={ORBITS} shadow={false} />
        <group ref={arms}>
          <mesh geometry={SPHERE} material={m.glowCool} position={[0.25, 0, 0]} scale={0.04} />
          <mesh geometry={SPHERE} material={m.fabricRed} position={[-0.28, 0, 0.3]} scale={0.055} />
          <mesh geometry={SPHERE} material={m.brass} position={[0, 0, -0.4]} scale={0.07} />
        </group>
      </group>
      {/* hanging spiral of stars */}
      <Cyl r={0.008} h={3.4} position={[0, 5.5, 0]} mat={m.metal} seg={4} shadow={false} />
      <group ref={mobile} position={[0, 3.8, 0]}>
        <Inst geo={OCTA} mat={m.glowCool} ms={SPIRAL} shadow={false} />
      </group>
    </group>
  )
}

function Ladder() {
  const m = useMats()
  return (
    <group position={LADDER_BASE} rotation={[0, LADDER_ANGLE, 0]}>
      <group rotation={[0.215, 0, 0]}>
        <Inst geo={BOX} mat={m.wood} ms={LADDER_RAILS} />
        <Inst geo={BOX} mat={m.darkWood} ms={LADDER_RUNGS} />
        <CuboidCollider args={[0.3, 2.0, 0.05]} position={[0, 2.0, 0]} />
      </group>
    </group>
  )
}

function Dome() {
  const m = useMats()
  const o = useObMats()
  const geo = useMemo(
    () => new THREE.SphereGeometry(DOME_R, 48, 16, Math.PI / 2 + SLOT, Math.PI * 2 - SLOT * 2, HOLE, Math.PI / 2 - HOLE),
    [],
  )
  const railPhis = [Math.PI / 2 + SLOT, Math.PI / 2 - SLOT]
  return (
    <group position={[0, WALL_H, 0]}>
      <mesh geometry={geo} material={o.silver} castShadow receiveShadow />
      {railPhis.map((phi) => (
        <mesh key={phi} rotation={[0, railAngle(phi), 0]} material={m.metal}>
          <torusGeometry args={[DOME_R + 0.03, 0.07, 6, 24, Math.PI / 2 - HOLE]} />
        </mesh>
      ))}
      <mesh geometry={TORUS} material={m.metal} position={[0, DOME_R * Math.cos(HOLE), 0]} rotation={[Math.PI / 2, 0, 0]} scale={[DOME_R * Math.sin(HOLE), DOME_R * Math.sin(HOLE), 2.5]} />
      <mesh geometry={TORUS} material={m.metal} rotation={[Math.PI / 2, 0, 0]} scale={[DOME_R, DOME_R, 4]} />
    </group>
  )
}

function Lantern({ position }: { position: V3 }) {
  const m = useMats()
  return (
    <group position={position}>
      <Cyl r={0.07} h={1.6} position={[0, 0.8, 0]} mat={m.metal} seg={6} solid />
      <Box size={[0.3, 0.38, 0.3]} position={[0, 1.8, 0]} mat={m.window} shadow={false} />
      <mesh position={[0, 2.08, 0]} material={m.metal} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.28, 0.22, 4]} />
      </mesh>
    </group>
  )
}

export function Observatory() {
  const m = useMats()
  const o = useObMats()
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        {/* ---------- shell ---------- */}
        <Inst geo={BOX} mat={o.whiteStone} ms={WALL_MS} />
        <Inst geo={BOX} mat={m.stone} ms={SKIRT_MS} />
        <Inst geo={PLANE} mat={m.window} ms={WINDOW_MS} shadow={false} />
        <Inst geo={BOX} mat={m.stone} ms={SILL_MS} />
        {SEG_ANGLES.map((a) => (
          <group key={a} position={[R * Math.sin(a), WALL_H / 2, R * Math.cos(a)]} rotation={[0, a, 0]}>
            <CuboidCollider args={[CHORD / 2, WALL_H / 2, WALL_T / 2]} />
          </group>
        ))}
        <mesh material={m.stone} position={[0, WALL_H - 0.05, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[R + 0.12, 0.2, 6, 40]} />
        </mesh>
        <Dome />
        {/* doorway: pilasters, lintel, open doors */}
        {[1, -1].map((s) => (
          <group key={s}>
            <Box size={[0.35, 3.4, 0.65]} position={[s * 1.45, 1.7, 4.12]} rotation={[0, s * 0.3, 0]} mat={m.stone} solid />
            <Box size={[1.1, 2.9, 0.1]} position={[s * 1.6, 1.5, 4.85]} rotation={[0, s * (0.6 - Math.PI / 2), 0]} mat={m.darkWood} />
          </group>
        ))}
        <Box size={[3.3, 1.2, 0.6]} position={[0, 3.9, 4.22]} mat={o.whiteStone} solid />
        <SnowCap size={[3.4, 0.3, 0.75]} position={[0, 4.5, 4.3]} />
        <mesh geometry={OCTA} material={m.brass} position={[0, 3.95, 4.55]} scale={[0.28, 0.36, 0.08]} />
        <mesh geometry={PLANE} material={m.window} position={[0, 3.55, 4.53]} scale={[2.0, 0.12, 1]} />
        <Inst geo={MOUND} mat={m.snow} ms={MOUND_MS} />

        {/* ---------- interior ---------- */}
        <Cyl r={R - WALL_T / 2} h={FLOOR} position={[0, FLOOR / 2, 0]} mat={m.darkWood} seg={32} />
        <Cyl r={1.25} h={0.015} position={[0, FLOOR + 0.008, 2.0]} mat={m.fabricRed} seg={24} shadow={false} />
        <Telescope />
        <Desk />
        <MapCabinet />
        <Orrery />
        <Ladder />
        {/* star chart on the back wall */}
        <group position={[0, 3.0, -3.98]}>
          <mesh material={o.navy}>
            <circleGeometry args={[0.9, 28]} />
          </mesh>
          <Inst geo={PLANE} mat={m.glowCool} ms={WALL_STARS} shadow={false} />
          <mesh geometry={TORUS} material={m.brass} scale={[0.92, 0.92, 1.5]} />
        </group>
        {/* hanging lamp */}
        <Cyl r={0.01} h={1.0} position={[-0.9, 4.0, 2.2]} mat={m.metal} seg={4} shadow={false} />
        <mesh geometry={SPHERE} material={m.glowCool} position={[-0.9, 3.4, 2.2]} scale={0.17} />

        {/* ---------- outside ---------- */}
        <Inst geo={BOX} mat={m.stone} ms={PAVERS} />
        <Lantern position={[-2.1, 0, 5.4]} />
        <Lantern position={[2.1, 0, 5.4]} />
        {/* bench */}
        <group position={[-5.3, 0, 6.6]} rotation={[0, 0.5, 0]}>
          <Box size={[1.8, 0.08, 0.5]} position={[0, 0.45, 0]} mat={m.wood} />
          <Box size={[1.8, 0.4, 0.06]} position={[0, 0.78, -0.23]} rotation={[-0.15, 0, 0]} mat={m.wood} />
          {[-0.7, 0.7].map((x) => (
            <Box key={x} size={[0.14, 0.45, 0.5]} position={[x, 0.22, 0]} mat={m.stone} />
          ))}
          <SnowCap size={[1.6, 0.12, 0.4]} position={[0, 0.49, 0.02]} />
          <CuboidCollider args={[0.9, 0.5, 0.3]} position={[0, 0.5, 0]} />
        </group>
        {/* visitor telescope on a stepped plinth */}
        <group position={PLINTH}>
          <Box size={[2.8, 0.25, 2.8]} position={[0, 0.125, 0]} mat={m.stone} solid />
          <Box size={[2.0, 0.25, 2.0]} position={[0, 0.375, 0]} mat={m.stone} solid />
          <Inst geo={CYL} mat={m.darkWood} ms={TRIPOD_LEGS} />
          <Cyl r={0.13} h={0.15} position={[0, 0.5 + LEG_TOP + 0.05, 0]} mat={m.metal} />
          <group position={[0, 0.5 + LEG_TOP + 0.25, 0]} rotation={[0, 0.8, 0]}>
            <group rotation={[-0.75, 0, 0]}>
              <Cyl r={0.11} h={1.3} mat={m.brass} />
              <Cyl r={0.135} h={0.3} position={[0, 0.65, 0]} mat={m.metal} />
              <Cyl r={0.05} h={0.2} position={[0, -0.72, 0]} mat={m.metal} seg={8} />
            </group>
          </group>
        </group>

        <Pine position={[-8.6, 0, -6.6]} scale={0.7} rot={0.3} />
        <Pine position={[8.9, 0, -6.2]} scale={0.65} rot={1.4} />
        <Pine position={[0.5, 0, -9.6]} scale={0.8} rot={2.2} />
        <Pine position={[-11.8, 0, 2.6]} scale={0.6} rot={0.9} />
        <Pine position={[11.8, 0, 1.6]} scale={0.6} rot={2.8} />

        <NameSign text="Observatory" position={[-5, 0, 15]} />
      </RigidBody>
      <pointLight position={[0, 3.4, 1.2]} color="#a9c4ff" intensity={6} distance={11} decay={2} />
    </group>
  )
}
