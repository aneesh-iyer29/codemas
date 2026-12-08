import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { BallCollider, CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { roughen, makeSnowyMaterial } from '../materials'
import { Box, Cyl, GableRoof, NameSign, Pine, SnowCap, type HidingSpot, useMats } from './kit'

type V3 = [number, number, number]

/*
 * Layout (local frame, +Z toward the tree):
 *   - Cliff: x ∈ [-9, 9], z ∈ [-18, -6], flat snowy top at y = 5.
 *   - Stone stair along the cliff's front face (z ∈ [-6, -3.8]) climbing from x = 8.5 (ground) to a
 *     landing at x ∈ [-4.6, -2] (y = 5), then step north onto the cliff top.
 *   - Tower at (2.5, 5, -12.5), door alcove facing +Z (open 1.9 m wide, z ∈ [-10.9, -8.8]).
 *   - Keeper's cottage at (-5.5, 5, -13.2).
 *   - Frozen sea slab around (-9.5, 0, 1.2) with the iced-in rowboat; lobster traps at (-2, 0, -2.5).
 */
const TOP = 5
const TOWER: V3 = [2.5, TOP, -12.5]
const RAMP = { x0: 8.5, x1: -2, z0: -6, z1: -3.8, steps: 17 }
const RUN = (RAMP.x0 - RAMP.x1) / RAMP.steps
const RISE = TOP / RAMP.steps
const BOAT: V3 = [-9.5, 0, 1.6]

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'lamp-room', label: 'Just inside the lighthouse door', x: 2.2, y: TOP, z: -10.05 },
  { id: 'lobster-trap', label: 'Among the stacked lobster traps', x: -1.0, y: 0.6, z: -2.5 },
  { id: 'rowboat', label: 'In the iced-in rowboat', x: BOAT[0], y: 0.18, z: BOAT[2] },
]

// ---------- shared geometry / materials (created once) ----------
const BOX = new THREE.BoxGeometry(1, 1, 1)
const CYL = new THREE.CylinderGeometry(1, 1, 1, 10)
const SPHERE = new THREE.SphereGeometry(1, 14, 10)
const TORUS = new THREE.TorusGeometry(1, 0.18, 6, 20)
const MOUND = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2)
const PLANE = new THREE.PlaneGeometry(1, 1)
const NET = new THREE.BoxGeometry(1, 1, 1, 6, 4, 4)

let lhMats: ReturnType<typeof makeLhMats> | null = null
function makeLhMats() {
  return {
    rock: makeSnowyMaterial('#6d7184', { threshold: 0.5 }),
    paintRed: new THREE.MeshStandardMaterial({ color: '#c8323a', roughness: 0.7 }),
    paintWhite: new THREE.MeshStandardMaterial({ color: '#f6f3ee', roughness: 0.75 }),
    teal: new THREE.MeshStandardMaterial({ color: '#3f6f7a', roughness: 0.8 }),
    rope: new THREE.MeshStandardMaterial({ color: '#c8a46a', roughness: 0.95 }),
    net: new THREE.MeshBasicMaterial({ color: '#24402f', wireframe: true }),
    dark: new THREE.MeshBasicMaterial({ color: '#141018' }),
    beam: new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.0, 0.85, 0.55), vertexColors: true, transparent: true, opacity: 0.32,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }),
  }
}
function useLhMats() {
  return useMemo(() => (lhMats ??= makeLhMats()), [])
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

/** A cylinder between two points (for ropes/rails), as a matrix for CYL. */
function rod(a: V3, b: V3, r: number) {
  const va = new THREE.Vector3(...a)
  const vb = new THREE.Vector3(...b)
  const dir = vb.clone().sub(va)
  const len = dir.length()
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  return new THREE.Matrix4().compose(va.add(vb).multiplyScalar(0.5), q, new THREE.Vector3(r, len, r))
}

// ---------- cliff ----------
let cliffGeo: THREE.BufferGeometry | null = null
function makeCliffGeo() {
  const g = roughen(new THREE.BoxGeometry(18, TOP, 12, 14, 5, 10), 0.5, 0.45, 3)
  const p = g.attributes.position
  // keep the top flat (it hides under the snow slab)
  for (let i = 0; i < p.count; i++) if (p.getY(i) > TOP / 2 - 0.1) p.setY(i, TOP / 2 - 0.1)
  g.computeVertexNormals()
  return g
}
let boulderGeo: THREE.BufferGeometry | null = null
const BOULDERS: { p: V3; s: number; r: number }[] = [
  { p: [-9.6, 1.4, -10.5], s: 2.6, r: 0.3 },
  { p: [9.7, 1.2, -14.5], s: 2.4, r: 1.2 },
  { p: [-6.8, 0.3, -5.4], s: 0.9, r: 2 },
  { p: [10.4, 0.35, -7.4], s: 1.0, r: 0.8 },
  { p: [-8.4, 5.2, -16.8], s: 0.8, r: 1.7 },
  { p: [-13.2, 0.3, -6.2], s: 1.1, r: 2.6 },
]
const BOULDER_MS = BOULDERS.map((b) => m4(b.p, [b.r, b.r * 2, 0.2], [b.s * 1.2, b.s * 0.8, b.s]))

const rampY = (x: number) => ((RAMP.x0 - x) / (RAMP.x0 - RAMP.x1)) * TOP
const stepTop = (x: number) => Math.min(TOP, (Math.floor((RAMP.x0 - x) / RUN) + 1) * RISE)
const STEP_MS = Array.from({ length: RAMP.steps }, (_, i) => {
  const top = (i + 1) * RISE
  const x = RAMP.x0 - (i + 0.5) * RUN
  return m4([x, top / 2, (RAMP.z0 + RAMP.z1) / 2], [0, 0, 0], [RUN + 0.02, top, RAMP.z1 - RAMP.z0])
})
const RAIL_X = [7.6, 5.6, 3.6, 1.6, -0.4, -2.4, -4.4]
const RAIL_Z = RAMP.z1 - 0.12
const RAIL_POSTS = RAIL_X.map((x) => m4([x, stepTop(x) + 0.5, RAIL_Z], [0, 0, 0], [0.07, 1.0, 0.07]))
const RAIL_ROPES = [
  rod([7.6, stepTop(7.6) + 0.95, RAIL_Z], [-2.4, TOP + 0.95, RAIL_Z], 0.035),
  rod([-2.4, TOP + 0.95, RAIL_Z], [-4.4, TOP + 0.95, RAIL_Z], 0.035),
]
const FENCE_SECTIONS: [number, number][] = [[-8.6, -5.0], [-1.6, 8.6]]
const FENCE_Z = -6.35
const FENCE_POSTS = FENCE_SECTIONS.flatMap(([a, b]) => {
  const n = Math.max(2, Math.round((b - a) / 1.6) + 1)
  return Array.from({ length: n }, (_, i) => m4([a + ((b - a) * i) / (n - 1), TOP + 0.5, FENCE_Z], [0, 0, 0], [0.12, 1.0, 0.12]))
})
const FENCE_RAILS = FENCE_SECTIONS.flatMap(([a, b]) => [0.45, 0.85].map((h) => m4([(a + b) / 2, TOP + h, FENCE_Z], [0, 0, 0], [b - a, 0.08, 0.06])))

// ---------- tower ----------
const T_BASE = TOP + 0.3
const T_TOP = 18.6
const BANDS = 6
const rAt = (y: number) => 1.9 - ((y - T_BASE) / (T_TOP - T_BASE)) * 0.6
const GALLERY_Y = 19.2
const GALLERY_POSTS = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2
  return m4([Math.sin(a) * 2.1, GALLERY_Y + 0.55, Math.cos(a) * 2.1], [0, 0, 0], [0.05, 0.9, 0.05])
})
const MULLIONS = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2
  return m4([Math.sin(a) * 1.02, GALLERY_Y + 0.9, Math.cos(a) * 1.02], [0, a, 0], [0.08, 1.6, 0.08])
})
const TOWER_WINDOWS = [9, 12.6, 16].map((y) => m4([0, y, rAt(y) + 0.03], [0, 0, 0], [0.45, 0.7, 1]))
const TOWER_SILLS = [9, 12.6, 16].map((y) => m4([0, y - 0.4, rAt(y) + 0.05], [0, 0, 0], [0.6, 0.08, 0.16]))

function makeBeamGeo() {
  const L = 26
  const g = new THREE.ConeGeometry(2.6, L, 20, 6, true)
  g.translate(0, -L / 2, 0) // tip at origin, opening toward -Y
  g.rotateZ(Math.PI / 2) // opening toward +X
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, p.getX(i) / L))
    const f = Math.pow(1 - t, 1.6)
    col.set([f, f, f], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}
let beamGeo: THREE.BufferGeometry | null = null

// ---------- base props ----------
const TRAP = { w: 1.0, h: 0.6, d: 0.7 }
const TRAPS: { p: V3; r: number }[] = [
  { p: [-3.1, 0, -2.5], r: 0 },
  { p: [-2.05, 0, -2.5], r: 0 },
  { p: [-1.0, 0, -2.5], r: 0 },
  { p: [-2.6, 0.6, -2.5], r: 0.04 },
  { p: [-2.6, 1.2, -2.5], r: -0.12 },
  { p: [0.4, 0, -2.6], r: 0 },
  { p: [0.4, 0.6, -2.6], r: 0.15 },
  { p: [-3.6, 0, -1.1], r: 0.5 },
]
const trapM = (t: { p: V3; r: number }) => m4(t.p, [0, t.r, 0])
const TRAP_SLAT_PIECES: [V3, V3][] = [
  // end frames
  [[TRAP.w / 2 - 0.03, TRAP.h / 2, 0], [0.06, TRAP.h, TRAP.d]],
  [[-TRAP.w / 2 + 0.03, TRAP.h / 2, 0], [0.06, TRAP.h, TRAP.d]],
  // side slats
  ...[0.2, 0.42].flatMap((y): [V3, V3][] => [
    [[0, y, TRAP.d / 2 - 0.02], [TRAP.w, 0.05, 0.04]],
    [[0, y, -TRAP.d / 2 + 0.02], [TRAP.w, 0.05, 0.04]],
  ]),
  // top slats
  ...[-0.24, 0, 0.24].map((z): [V3, V3] => [[0, TRAP.h - 0.02, z], [TRAP.w, 0.04, 0.07]]),
]
const TRAP_SLATS = TRAPS.flatMap((t) => TRAP_SLAT_PIECES.map(([p, s]) => trapM(t).multiply(m4(p, [0, 0, 0], s))))
const TRAP_BASES = TRAPS.map((t) => trapM(t).multiply(m4([0, 0.025, 0], [0, 0, 0], [TRAP.w, 0.05, TRAP.d])))
const TRAP_NETS = TRAPS.map((t) => trapM(t).multiply(m4([0, TRAP.h / 2, 0], [0, 0, 0], [TRAP.w - 0.14, TRAP.h - 0.12, TRAP.d - 0.08])))
const ROPE_COILS = [0.07, 0.17, 0.27, 0.37].map((y, i) => m4([1.9, y, -1.5], [Math.PI / 2, 0, 0], [0.34 - i * 0.03, 0.34 - i * 0.03, 0.34]))
const BUOYS: V3[] = [[1.2, 0.25, -3.2], [2.7, 0.25, -2.9], [-4.4, 0.25, 0.4]]
const BUOY_MS = BUOYS.map((p) => m4(p, [0, 0, 0], [0.26, 0.3, 0.26]))
const BUOY_BANDS = BUOYS.map((p) => m4(p, [Math.PI / 2, 0, 0], [0.26, 0.26, 0.6]))
const ICE_CHUNKS = ([[-3.6, -1.5, 0.5], [-15.2, 2.2, 1.2], [-12.5, -3.6, 2.4], [-5.8, 5.6, 0.9], [-14, 5, 1.8]] as V3[]).map(
  ([x, z, r]) => m4([x, 0.15, z], [0.3, r, 0.25], [1.1, 0.25, 0.7]),
)
const MOUNDS = ([[-16, 0.5, 1.4], [-13.6, -4.4, 1.1], [-4.1, 6.4, 1.2], [-8, 7.2, 1.6], [-15.4, 5.6, 1.0], [12, -2, 1.3], [-11.5, -5.2, 1.0]] as V3[]).map(
  ([x, z, s]) => m4([x, 0, z], [0, x, 0], [s * 1.4, s * 0.5, s]),
)
const PILINGS: V3[] = [[-3.4, 0, 2.6], [-3.4, 0, 5.2], [-6.6, 0, 2.6], [-6.6, 0, 5.2]]
const PILING_MS = PILINGS.map(([x, , z]) => m4([x, 0.45, z], [0, 0, 0], [0.13, 0.9, 0.13]))
const JETTY_MS = Array.from({ length: 6 }, (_, i) => m4([-6.75 + i * 0.6 + 0.3, 0.22, 3.9], [0, 0, (i % 2) * 0.02], [0.55, 0.08, 2.9]))

/** A little rowboat, local frame: bow toward +Z, floor top at y 0.18. */
function Rowboat() {
  const m = useMats()
  const l = useLhMats()
  return (
    <group position={BOAT} rotation={[0, 0.6, 0]}>
      <Box size={[1.0, 0.12, 2.6]} position={[0, 0.12, -0.05]} mat={m.darkWood} />
      {[1, -1].map((s) => (
        <group key={s}>
          <Box size={[0.1, 0.5, 2.7]} position={[s * 0.6, 0.38, -0.1]} rotation={[0, 0, s * 0.25]} mat={l.teal} />
          <Box size={[0.14, 0.06, 2.7]} position={[s * 0.67, 0.64, -0.1]} mat={m.wood} />
          <Box size={[0.1, 0.5, 0.8]} position={[s * 0.36, 0.38, 1.5]} rotation={[0, s * 0.6, s * 0.15]} mat={l.teal} />
          <CuboidCollider args={[0.08, 0.35, 1.45]} position={[s * 0.62, 0.35, -0.1]} />
        </group>
      ))}
      <Box size={[1.3, 0.5, 0.1]} position={[0, 0.38, -1.45]} mat={l.teal} />
      <CuboidCollider args={[0.65, 0.35, 0.08]} position={[0, 0.35, -1.45]} />
      <CuboidCollider args={[0.35, 0.35, 0.3]} position={[0, 0.35, 1.55]} />
      {[1.0, -0.95].map((z) => (
        <Box key={z} size={[1.15, 0.06, 0.3]} position={[0, 0.46, z]} mat={m.wood} />
      ))}
      <Cyl r={0.04} h={2.3} position={[0.15, 0.55, 0.3]} rotation={[Math.PI / 2, 0.3, 0]} mat={m.wood} seg={6} />
      <Box size={[0.16, 0.03, 0.5]} position={[0.5, 0.55, 1.35]} rotation={[0, 0.3, 0]} mat={m.wood} />
      <SnowCap size={[0.9, 0.3, 0.6]} position={[0, 0.18, -1.15]} />
      <SnowCap size={[1.0, 0.18, 0.45]} position={[0, 0.49, 1.0]} />
    </group>
  )
}

/** The rotating lamp: two long additive cones. */
function Beam() {
  const l = useLhMats()
  const geo = useMemo(() => (beamGeo ??= makeBeamGeo()), [])
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.45
  })
  return (
    <group ref={ref} position={[0, GALLERY_Y + 0.9, 0]}>
      <mesh geometry={geo} material={l.beam} renderOrder={10} />
      <mesh geometry={geo} material={l.beam} rotation={[0, Math.PI, 0]} renderOrder={10} />
    </group>
  )
}

function Tower() {
  const m = useMats()
  const l = useLhMats()
  const h = (T_TOP - T_BASE) / BANDS
  return (
    <group position={TOWER}>
      <Cyl r={2.0} rBottom={2.05} h={0.3} position={[0, 0.15, 0]} mat={m.darkStone} seg={16} />
      {Array.from({ length: BANDS }, (_, i) => {
        const y0 = T_BASE + i * h
        return (
          <Cyl key={i} r={rAt(y0 + h)} rBottom={rAt(y0)} h={h} position={[0, y0 - TOP + h / 2, 0]} mat={i % 2 ? l.paintWhite : l.paintRed} seg={20} />
        )
      })}
      <CylinderCollider args={[(T_TOP - TOP) / 2, 1.95]} position={[0, (T_TOP - TOP) / 2, 0]} />
      <group position={[0, -TOP, 0]}>
        <Inst geo={PLANE} mat={m.window} ms={TOWER_WINDOWS} shadow={false} />
        <Inst geo={BOX} mat={m.darkWood} ms={TOWER_SILLS} />
        {/* corbel, gallery, railing */}
        <Cyl r={2.05} rBottom={rAt(T_TOP)} h={0.5} position={[0, T_TOP + 0.25, 0]} mat={l.paintWhite} seg={20} />
        <Cyl r={2.2} h={0.2} position={[0, GALLERY_Y, 0]} mat={m.metal} seg={20} />
        <Inst geo={BOX} mat={m.metal} ms={GALLERY_POSTS} />
        <mesh geometry={TORUS} material={m.metal} position={[0, GALLERY_Y + 1.0, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[2.1, 2.1, 0.25]} />
        {/* lamp room */}
        <Cyl r={1.12} h={0.3} position={[0, GALLERY_Y + 0.25, 0]} mat={l.paintRed} seg={16} />
        <Cyl r={1.0} h={1.6} position={[0, GALLERY_Y + 0.9, 0]} mat={m.window} seg={16} shadow={false} />
        <Inst geo={BOX} mat={m.metal} ms={MULLIONS} />
        <mesh geometry={SPHERE} material={m.window} position={[0, GALLERY_Y + 0.9, 0]} scale={0.45} />
        <mesh position={[0, GALLERY_Y + 2.2, 0]} material={l.paintRed} castShadow>
          <coneGeometry args={[1.35, 1.0, 16]} />
        </mesh>
        <mesh geometry={SPHERE} material={m.metal} position={[0, GALLERY_Y + 2.8, 0]} scale={0.18} />
        <Cyl r={0.025} h={0.9} position={[0, GALLERY_Y + 3.2, 0]} mat={m.metal} seg={5} />
        <Beam />
      </group>
    </group>
  )
}

/** Open doorway alcove at the tower's base, facing +Z (inner width 1.9 m, height 2.7 m). */
function DoorAlcove() {
  const m = useMats()
  const l = useLhMats()
  const [x] = TOWER
  const zc = -9.95
  return (
    <group>
      {[1, -1].map((s) => (
        <Box key={s} size={[0.3, 2.7, 2.3]} position={[x + s * 1.1, TOP + 1.35, zc]} mat={l.paintWhite} solid />
      ))}
      <Box size={[2.6, 0.3, 2.5]} position={[x, TOP + 2.85, zc]} mat={l.paintRed} solid />
      <SnowCap size={[2.8, 0.35, 2.6]} position={[x, TOP + 3.0, zc]} />
      <Box size={[2.6, 0.35, 0.2]} position={[x, TOP + 2.55, -8.85]} mat={l.paintRed} />
      {/* doorway into the tower, door swung open */}
      <Box size={[1.5, 2.4, 0.2]} position={[x, TOP + 1.2, -10.72]} mat={m.darkWood} />
      <mesh geometry={PLANE} material={l.dark} position={[x, TOP + 1.1, -10.6]} scale={[1.1, 2.1, 1]} />
      <Box size={[0.08, 2.0, 1.0]} position={[x - 0.86, TOP + 1.05, -10.2]} mat={m.redWood} />
      {/* spare-lens crate and a big spare lens */}
      <Box size={[0.5, 0.45, 0.55]} position={[x + 0.6, TOP + 0.225, -10.35]} mat={m.wood} />
      <mesh geometry={TORUS} material={m.brass} position={[x + 0.62, TOP + 0.75, -10.3]} rotation={[0, -0.4, 0]} scale={[0.28, 0.28, 0.5]} />
      <mesh material={m.glowCool} position={[x + 0.62, TOP + 0.75, -10.3]} rotation={[0, -0.4, 0]}>
        <circleGeometry args={[0.27, 16]} />
      </mesh>
      {/* porch lamp */}
      <mesh geometry={SPHERE} material={m.window} position={[x, TOP + 2.25, -8.75]} scale={0.14} />
    </group>
  )
}

function Cottage() {
  const m = useMats()
  const c: V3 = [-5.5, TOP, -13.2]
  return (
    <group position={c}>
      <Box size={[5.2, 0.5, 4.0]} position={[0, 0.25, 0]} mat={m.stone} />
      <Box size={[5, 2.8, 3.8]} position={[0, 1.4, 0]} mat={m.plaster} solid />
      <Box size={[0.95, 1.85, 0.1]} position={[1.3, 0.95, 1.92]} mat={m.redWood} />
      {[-1.5, -0.1].map((x) => (
        <group key={x} position={[x, 1.55, 1.91]}>
          <mesh geometry={PLANE} material={m.window} scale={[0.75, 0.75, 1]} />
          <Box size={[0.9, 0.08, 0.08]} position={[0, -0.42, 0.03]} mat={m.darkWood} />
          <Box size={[0.06, 0.75, 0.04]} position={[0, 0, 0.02]} mat={m.darkWood} />
        </group>
      ))}
      <mesh geometry={PLANE} material={m.window} position={[2.51, 1.55, 0]} rotation={[0, Math.PI / 2, 0]} scale={[0.75, 0.75, 1]} />
      <GableRoof w={5} d={3.8} y={2.8} pitch={0.62} overhang={0.45} />
      <Box size={[0.6, 1.8, 0.6]} position={[-1.7, 4.0, -0.7]} mat={m.stone} />
      <SnowCap size={[0.75, 0.25, 0.75]} position={[-1.7, 4.9, -0.7]} />
      <Cyl r={0.35} h={0.9} position={[3.0, 0.45, 1.6]} mat={m.darkWood} solid />
      <SnowCap size={[0.7, 0.2, 0.7]} position={[3.0, 0.9, 1.6]} />
    </group>
  )
}

export function Lighthouse() {
  const m = useMats()
  const l = useLhMats()
  const cliff = useMemo(() => (cliffGeo ??= makeCliffGeo()), [])
  const boulder = useMemo(() => (boulderGeo ??= roughen(new THREE.IcosahedronGeometry(1, 3), 0.18, 2.2, 7)), [])
  // ramp collider: a slab along the stair nosings
  const rampLen = Math.hypot(RAMP.x0 - RAMP.x1, TOP)
  const rampAng = -Math.atan2(TOP, RAMP.x0 - RAMP.x1)
  const rampC: V3 = [
    (RAMP.x0 + RAMP.x1) / 2 + 0.1 * Math.sin(rampAng),
    TOP / 2 + RISE / 2 - 0.1 * Math.cos(rampAng),
    (RAMP.z0 + RAMP.z1) / 2,
  ]
  const rampHalfZ = (RAMP.z1 - RAMP.z0) / 2
  const rampZ = (RAMP.z0 + RAMP.z1) / 2
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        {/* ---------- cliff ---------- */}
        <mesh geometry={cliff} material={l.rock} position={[0, TOP / 2, -12]} castShadow receiveShadow />
        <Box size={[18.4, 0.3, 12.2]} position={[0, TOP - 0.15, -12.1]} mat={m.snow} />
        <CuboidCollider args={[9, TOP / 2, 6]} position={[0, TOP / 2, -12]} />
        <Inst geo={boulder} mat={l.rock} ms={BOULDER_MS} />
        {BOULDERS.map((b, i) => (
          <BallCollider key={i} args={[b.s * 0.85]} position={b.p} />
        ))}

        {/* ---------- stair up the cliff face ---------- */}
        <Inst geo={BOX} mat={m.stone} ms={STEP_MS} />
        <Box size={[RAMP.x1 + 4.6, TOP, RAMP.z1 - RAMP.z0]} position={[(RAMP.x1 - 4.6) / 2, TOP / 2, rampZ]} mat={m.stone} />
        <CuboidCollider args={[rampLen / 2, 0.1, rampHalfZ]} position={rampC} rotation={[0, 0, rampAng]} />
        <CuboidCollider args={[(6.4 - RAMP.x1) / 2, 0.475, rampHalfZ]} position={[(6.4 + RAMP.x1) / 2, 0.475, rampZ]} />
        <CuboidCollider args={[(2.2 - RAMP.x1) / 2, 1.475, rampHalfZ]} position={[(2.2 + RAMP.x1) / 2, 1.475, rampZ]} />
        <CuboidCollider args={[(RAMP.x1 + 4.6) / 2, TOP / 2, rampHalfZ]} position={[(RAMP.x1 - 4.6) / 2, TOP / 2, rampZ]} />
        <Inst geo={BOX} mat={m.darkWood} ms={RAIL_POSTS} />
        <Inst geo={CYL} mat={l.rope} ms={RAIL_ROPES} />
        <CuboidCollider args={[Math.hypot(10, TOP - stepTop(7.6)) / 2, 0.6, 0.06]} position={[2.6, rampY(2.6) + 0.6, RAIL_Z]} rotation={[0, 0, rampAng]} />
        {/* cliff-top fence (gap at the stair landing) */}
        <Inst geo={BOX} mat={m.darkWood} ms={FENCE_POSTS} />
        <Inst geo={BOX} mat={m.wood} ms={FENCE_RAILS} />
        {FENCE_SECTIONS.map(([a, b]) => (
          <CuboidCollider key={a} args={[(b - a) / 2, 0.55, 0.1]} position={[(a + b) / 2, TOP + 0.55, FENCE_Z]} />
        ))}

        {/* ---------- on top ---------- */}
        <Tower />
        <DoorAlcove />
        <Cottage />
        <Pine position={[-0.6, TOP, -16.8]} scale={0.5} rot={0.4} />
        <Pine position={[7.3, TOP, -16.2]} scale={0.55} rot={1.3} />
        <Pine position={[7.4, TOP, -8.4]} scale={0.32} rot={2.1} />

        {/* ---------- frozen sea at the base ---------- */}
        <mesh material={m.ice} position={[-9.5, 0.04, 1.2]} scale={[1.15, 1, 1]} receiveShadow>
          <cylinderGeometry args={[6, 6, 0.08, 28]} />
        </mesh>
        <Inst geo={BOX} mat={m.ice} ms={ICE_CHUNKS} />
        <Inst geo={MOUND} mat={m.snow} ms={MOUNDS} />
        <Rowboat />
        <Inst geo={BOX} mat={m.darkWood} ms={PILING_MS} />
        <Inst geo={BOX} mat={m.wood} ms={JETTY_MS} />
        <CuboidCollider args={[1.8, 0.13, 1.45]} position={[-5.0, 0.13, 3.9]} />

        {/* lobster traps, rope, buoys */}
        <Inst geo={BOX} mat={m.wood} ms={TRAP_SLATS} />
        <Inst geo={BOX} mat={m.darkWood} ms={TRAP_BASES} />
        <Inst geo={NET} mat={l.net} ms={TRAP_NETS} shadow={false} />
        <CuboidCollider args={[1.55, 0.3, 0.35]} position={[-2.05, 0.3, -2.5]} />
        <CuboidCollider args={[0.5, 0.6, 0.35]} position={[-2.6, 1.2, -2.5]} />
        <CuboidCollider args={[0.5, 0.6, 0.35]} position={[0.4, 0.6, -2.6]} />
        <group position={TRAPS[7].p} rotation={[0, TRAPS[7].r, 0]}>
          <CuboidCollider args={[0.5, 0.3, 0.35]} position={[0, 0.3, 0]} />
        </group>
        <Inst geo={TORUS} mat={l.rope} ms={ROPE_COILS} />
        <Inst geo={SPHERE} mat={m.fabricRed} ms={BUOY_MS} />
        <Inst geo={TORUS} mat={l.paintWhite} ms={BUOY_BANDS} />

        {/* lantern at the foot of the stair */}
        <group position={[9.4, 0, -2.9]}>
          <Cyl r={0.08} h={2.4} position={[0, 1.2, 0]} mat={m.darkWood} seg={6} solid />
          <Box size={[0.7, 0.07, 0.07]} position={[-0.3, 2.3, 0]} mat={m.darkWood} />
          <Box size={[0.26, 0.34, 0.26]} position={[-0.55, 2.0, 0]} mat={m.window} shadow={false} />
          <mesh position={[-0.55, 2.27, 0]} material={m.metal}>
            <coneGeometry args={[0.24, 0.2, 4]} />
          </mesh>
        </group>

        <Pine position={[13.2, 0, -10.5]} scale={0.7} rot={0.2} />
        <Pine position={[-13.8, 0, -12.5]} scale={0.65} rot={1.1} />
        <Pine position={[15.2, 0, -3.4]} scale={0.55} rot={2.4} />
        <Pine position={[-17, 0, -5]} scale={0.6} rot={0.7} />

        <NameSign text="Lighthouse" position={[6, 0, 15]} />
      </RigidBody>
      <pointLight position={[3.5, TOP + 3.2, -7.6]} color="#ffcf8a" intensity={10} distance={16} decay={2} />
    </group>
  )
}
