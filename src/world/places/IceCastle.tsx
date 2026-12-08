import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { Box, Cyl, NameSign, Pine, type HidingSpot, useMats } from './kit'

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'throne', label: 'Under the ice throne', x: 0, y: 0.6, z: -6.6 },
  { id: 'fountain', label: 'In the frozen fountain basin', x: 0, y: 0.35, z: -1.2 },
  { id: 'gate', label: 'In the alcove beside the gate', x: 3.2, y: 0.5, z: 8.4 },
]

type V3 = [number, number, number]
type Item = { p: V3; r?: V3; s?: V3 | number; c?: string }

/** One instanced mesh for many copies of the same geometry (child) with per-item transform and optional colour. */
function Inst({ items, mat, children, shadow = true }: { items: Item[]; mat: THREE.Material; children: ReactNode; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current!
    const o = new THREE.Object3D()
    const col = new THREE.Color()
    items.forEach((it, i) => {
      o.position.set(...it.p)
      o.rotation.set(...(it.r ?? [0, 0, 0]))
      const s = it.s ?? 1
      if (typeof s === 'number') o.scale.setScalar(s)
      else o.scale.set(...s)
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
      if (it.c) mesh.setColorAt(i, col.set(it.c))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [items])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} material={mat} castShadow={shadow} receiveShadow>
      {children}
    </instancedMesh>
  )
}

let iceCache: ReturnType<typeof makeIceMats> | null = null
function makeIceMats() {
  return {
    /** white base: per-instance pale blues show through */
    block: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.12, metalness: 0.05 }),
    core: new THREE.MeshStandardMaterial({ color: '#86bcd8', roughness: 0.2 }),
    wall: new THREE.MeshStandardMaterial({ color: '#cbe7f5', roughness: 0.12, metalness: 0.05 }),
    bright: new THREE.MeshStandardMaterial({ color: '#e8f7ff', roughness: 0.1, metalness: 0.05 }),
    basin: new THREE.MeshStandardMaterial({ color: '#e1f4ff', roughness: 0.1, metalness: 0.05, side: THREE.DoubleSide }),
    roof: new THREE.MeshStandardMaterial({ color: '#9fd0ee', roughness: 0.08, metalness: 0.1 }),
    floor: new THREE.MeshStandardMaterial({ color: '#e2f2fa', roughness: 0.25 }),
    pennant: new THREE.MeshStandardMaterial({ color: '#3d7fd6', roughness: 0.8, side: THREE.DoubleSide }),
    rug: new THREE.MeshStandardMaterial({ color: '#35629e', roughness: 0.9 }),
  }
}
function useIceMats() {
  return useMemo(() => (iceCache ??= makeIceMats()), [])
}

// ---- layout: courtyard 16 m square (inner faces at ±8), walls 5 m high, 1.2 m thick ----
const WALL_H = 5
const PALE = ['#cfe9f6', '#c2e1f2', '#d9f0fa', '#bad9ee', '#e0f4fc']
const rand = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

type Seg = { along: 'x' | 'z'; a0: number; a1: number; c: number; t: number; y0: number; y1: number }
const SEGS: Seg[] = [
  { along: 'x', a0: -9.2, a1: 9.2, c: -8.6, t: 1.2, y0: 0, y1: WALL_H }, // back
  { along: 'z', a0: -8, a1: 8, c: -8.6, t: 1.2, y0: 0, y1: WALL_H }, // left
  { along: 'z', a0: -8, a1: 8, c: 8.6, t: 1.2, y0: 0, y1: WALL_H }, // right
  { along: 'x', a0: -9.2, a1: -1.8, c: 8.6, t: 1.2, y0: 0, y1: WALL_H }, // front left
  { along: 'x', a0: 1.8, a1: 2.4, c: 8.6, t: 1.2, y0: 0, y1: WALL_H },
  { along: 'x', a0: 4.0, a1: 9.2, c: 8.6, t: 1.2, y0: 0, y1: WALL_H },
  { along: 'x', a0: 2.4, a1: 4.0, c: 9.0, t: 0.4, y0: 0, y1: WALL_H }, // alcove back
  { along: 'x', a0: 2.4, a1: 4.0, c: 8.4, t: 0.8, y0: 0, y1: 0.5 }, // alcove ledge
  { along: 'x', a0: 2.4, a1: 4.0, c: 8.4, t: 0.8, y0: 2.2, y1: WALL_H }, // above alcove
  { along: 'x', a0: -1.8, a1: 1.8, c: 8.6, t: 1.2, y0: 4.0, y1: WALL_H }, // gate lintel
]

const BLOCKS: Item[] = []
const CORES: Item[] = []
SEGS.forEach((g, gi) => {
  const len = g.a1 - g.a0
  const n = Math.max(1, Math.round((g.y1 - g.y0) / 1))
  const ch = (g.y1 - g.y0) / n
  const nb = Math.max(1, Math.round(len / 1.6))
  const bl = len / nb
  for (let k = 0; k < n; k++) {
    const cuts = [g.a0]
    if (k % 2 && nb > 1) {
      for (let i = 0; i < nb; i++) cuts.push(g.a0 + bl / 2 + i * bl)
    } else {
      for (let i = 1; i < nb; i++) cuts.push(g.a0 + i * bl)
    }
    cuts.push(g.a1)
    const y = g.y0 + ch * (k + 0.5)
    for (let i = 0; i < cuts.length - 1; i++) {
      const u = (cuts[i] + cuts[i + 1]) / 2
      const l = cuts[i + 1] - cuts[i] - 0.05
      const c = PALE[Math.floor(rand(gi * 97 + k * 13 + i) * PALE.length)]
      BLOCKS.push(g.along === 'x' ? { p: [u, y, g.c], s: [l, ch - 0.05, g.t], c } : { p: [g.c, y, u], s: [g.t, ch - 0.05, l], c })
    }
  }
  const mid = (g.a0 + g.a1) / 2
  const ym = (g.y0 + g.y1) / 2
  CORES.push(g.along === 'x' ? { p: [mid, ym, g.c], s: [len - 0.02, g.y1 - g.y0 - 0.02, g.t - 0.1] } : { p: [g.c, ym, mid], s: [g.t - 0.1, g.y1 - g.y0 - 0.02, len - 0.02] })
})

// crenellations on the outer edge of each wall top, with snow
const MERLONS: Item[] = []
const MERLON_SNOW: Item[] = []
for (const [along, c] of [['x', -8.9], ['x', 8.9], ['z', -8.9], ['z', 8.9]] as const) {
  for (let i = 0; i < 9; i++) {
    const a = -6.4 + i * 1.6
    const p: V3 = along === 'x' ? [a, WALL_H + 0.375, c] : [c, WALL_H + 0.375, a]
    MERLONS.push({ p, s: along === 'x' ? [0.9, 0.75, 0.6] : [0.6, 0.75, 0.9], c: PALE[i % PALE.length] })
    MERLON_SNOW.push({ p: [p[0], WALL_H + 0.74, p[2]], s: along === 'x' ? [1.0, 0.28, 0.7] : [0.7, 0.28, 1.0] })
  }
}
const WALL_SNOW: Item[] = [
  { p: [0, WALL_H + 0.05, -8.3], s: [16.4, 0.12, 0.6] },
  { p: [-8.3, WALL_H + 0.05, 0], s: [0.6, 0.12, 16.4] },
  { p: [8.3, WALL_H + 0.05, 0], s: [0.6, 0.12, 16.4] },
  { p: [0, WALL_H + 0.05, 8.3], s: [16.4, 0.12, 0.6] },
]

const TOWERS: [number, number][] = [[-8.6, -8.6], [8.6, -8.6], [-8.6, 8.6], [8.6, 8.6]]
const TOWER_R = 2.1
const TOWER_H = 7.5
const BANDS: Item[] = TOWERS.flatMap(([x, z]) => [2.5, 5.0].map((y): Item => ({ p: [x, y, z], r: [Math.PI / 2, 0, 0] })))
const TOWER_MERLONS: Item[] = TOWERS.flatMap(([x, z]) =>
  Array.from({ length: 8 }, (_, i): Item => {
    const a = (i / 8) * Math.PI * 2
    return { p: [x + Math.sin(a) * 2.25, TOWER_H + 0.95, z + Math.cos(a) * 2.25], r: [0, a, 0], s: [0.65, 0.7, 0.35], c: PALE[i % PALE.length] }
  }),
)
const CONE_SNOW: Item[] = TOWERS.map(([x, z]) => ({ p: [x, TOWER_H + 0.62, z], r: [Math.PI / 2, 0, 0] }))
const TOWER_WINDOWS: Item[] = TOWERS.flatMap(([x, z]) => {
  const sx = Math.sign(x)
  const sz = Math.sign(z)
  return ([[sx, 0, 3.6], [0, sz, 3.6], [sx * 0.707, sz * 0.707, 5.9]] as const).map(([dx, dz, y]): Item => ({
    p: [x + dx * (TOWER_R + 0.02), y, z + dz * (TOWER_R + 0.02)],
    r: [0, Math.atan2(dx, dz), 0],
  }))
})

// fountain profiles (r, y)
const v2 = (pts: number[][]) => pts.map(([x, y]) => new THREE.Vector2(x, y))
const LOW_BASIN = v2([[0, 0.3], [1.78, 0.3], [1.78, 0.62], [2.05, 0.62], [2.12, 0.4], [2.05, 0]])
const MID_BASIN = v2([[0, 0.15], [1.0, 0.15], [1.0, 0.32], [1.14, 0.32], [1.1, 0.1], [0.5, -0.12], [0.2, -0.15]])
const TOP_BASIN = v2([[0, 0.1], [0.55, 0.1], [0.55, 0.22], [0.66, 0.22], [0.6, 0.05], [0.15, -0.1]])
const MID_Y = 1.3
const TOP_Y = 2.3

// icicles: cone pointing down, item centre = top - len/2
const icicle = (x: number, yTop: number, z: number, len: number, r = 0.07): Item => ({ p: [x, yTop - len / 2, z], r: [Math.PI, 0, 0], s: [r, len, r] })
const ICICLES: Item[] = [
  // inner faces of the walls
  ...Array.from({ length: 22 }, (_, i) => icicle(-7.4 + i * 0.7, WALL_H - 0.02, -7.95, 0.3 + rand(i) * 0.6)),
  ...Array.from({ length: 22 }, (_, i) => icicle(-7.95, WALL_H - 0.02, -7.4 + i * 0.7, 0.3 + rand(i + 40) * 0.6)),
  ...Array.from({ length: 22 }, (_, i) => icicle(7.95, WALL_H - 0.02, -7.4 + i * 0.7, 0.3 + rand(i + 80) * 0.6)),
  ...Array.from({ length: 22 }, (_, i) => -7.4 + i * 0.7)
    .filter((x) => Math.abs(x) > 2.1)
    .map((x, i) => icicle(x, WALL_H - 0.02, 7.95, 0.3 + rand(i + 120) * 0.6)),
  // outer front face either side of the gate
  ...Array.from({ length: 16 }, (_, i) => (i < 8 ? -7.2 + i * 0.7 : 2.3 + (i - 8) * 0.7)).map((x, i) => icicle(x, WALL_H - 0.02, 9.25, 0.35 + rand(i + 160) * 0.7, 0.08)),
  // gate arch
  ...Array.from({ length: 7 }, (_, i) => -1.5 + i * 0.5).map((x, i) => icicle(x, 2.2 + Math.sqrt(1.8 * 1.8 - x * x) - 0.05, 9.25, 0.25 + rand(i + 200) * 0.3, 0.05)),
  // tower parapets
  ...TOWERS.flatMap(([x, z], t) =>
    Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2
      return icicle(x + Math.sin(a) * 2.35, TOWER_H + 0.02, z + Math.cos(a) * 2.35, 0.3 + rand(t * 10 + i) * 0.6, 0.08)
    }),
  ),
  // fountain rims (no drips over the hiding spot on the -Z side of the low basin)
  ...Array.from({ length: 18 }, (_, i) => (i / 18) * Math.PI * 2)
    .filter((a) => Math.cos(a) > -0.45)
    .map((a, i) => icicle(Math.sin(a) * 1.12, MID_Y + 0.12, Math.cos(a) * 1.12, 0.2 + rand(i + 300) * 0.15, 0.05)),
  ...Array.from({ length: 10 }, (_, i) => (i / 10) * Math.PI * 2).map((a, i) => icicle(Math.sin(a) * 0.63, TOP_Y + 0.08, Math.cos(a) * 0.63, 0.25 + rand(i + 330) * 0.2, 0.04)),
  ...Array.from({ length: 22 }, (_, i) => (i / 22) * Math.PI * 2).map((a, i) => icicle(Math.sin(a) * 2.09, 0.55, Math.cos(a) * 2.09, 0.18 + rand(i + 360) * 0.15, 0.05)),
  // alcove lip
  ...[2.7, 3.05, 3.4, 3.75].map((x, i) => icicle(x, 2.2, 8.05, 0.18 + rand(i + 400) * 0.12, 0.05)),
]

// frozen spout: a central jet with frozen spray arcs leaning outward
const SPRAY: Item[] = [
  { p: [0, TOP_Y + 0.75, 0], s: [0.17, 1.3, 0.17] },
  ...Array.from({ length: 6 }, (_, i): Item => {
    const a = (i / 6) * Math.PI * 2
    return { p: [Math.sin(a) * 0.22, TOP_Y + 0.55, Math.cos(a) * 0.22], r: [Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55], s: [0.08, 0.8, 0.08] }
  }),
]

// crystal clusters: [x, z, seed]
const CLUSTERS: [number, number][] = [[-6.4, -6.2], [6.4, -6.2], [-6.5, 5.6], [6.4, 5.4], [-8.6, 11.6], [6.6, 12.4]]
const CRYSTALS: Item[] = CLUSTERS.flatMap(([x, z], ci) =>
  Array.from({ length: 5 }, (_, i): Item => {
    const a = (i / 5) * Math.PI * 2 + ci
    const tilt = i === 0 ? 0 : 0.35 + rand(ci * 5 + i) * 0.25
    const h = i === 0 ? 2.0 : 0.9 + rand(ci * 7 + i) * 0.8
    return { p: [x + Math.sin(a) * (i ? 0.35 : 0), h * 0.45, z + Math.cos(a) * (i ? 0.35 : 0)], r: [Math.cos(a) * tilt, 0, -Math.sin(a) * tilt], s: [0.28, h, 0.28] }
  }),
)
const CRYSTAL_CORES: Item[] = CLUSTERS.map(([x, z]) => ({ p: [x, 0.5, z], s: [0.18, 0.5, 0.18] }))

const DRIFTS: Item[] = [
  [-7.2, -7.2, 2.2], [7.2, -7.2, 2.2], [-7.3, 7.2, 1.8], [7.3, 7.0, 1.5], [-7.6, 0, 1.6], [7.6, -2.5, 1.8],
  [-10.6, 0, 2.0], [10.6, 2, 2.2], [0, -10.6, 2.4], [-4.5, 10.2, 2.0], [6.5, 10.0, 1.8], [-11, 9.5, 1.6], [10.8, -4, 1.8],
].map(([x, z, s]): Item => ({ p: [x, 0, z], s: [s * 1.5, s * 0.32, s] }))

// chandelier drops and candles
const CH_DROPS: Item[] = Array.from({ length: 10 }, (_, i): Item => {
  const a = (i / 10) * Math.PI * 2
  return icicle(Math.sin(a) * 0.72, -0.02, Math.cos(a) * 0.72, 0.35 + (i % 2) * 0.2, 0.06)
})
const CH_CANDLES: Item[] = Array.from({ length: 8 }, (_, i): Item => {
  const a = (i / 8) * Math.PI * 2 + 0.2
  return { p: [Math.sin(a) * 0.72, 0.12, Math.cos(a) * 0.72] }
})
const THRONE_CROWN: Item[] = [-0.75, -0.4, 0, 0.4, 0.75].map((x, i): Item => {
  const h = [0.6, 0.85, 1.25, 0.85, 0.6][i]
  return { p: [x, 3.9 + h / 2, -0.75], r: [0, 0, -x * 0.25], s: [0.16, h, 0.16] }
})

export function IceCastle() {
  const m = useMats()
  const ice = useIceMats()
  const flags = useRef<(THREE.Group | null)[]>([])
  const gem = useRef<THREE.Mesh>(null)
  const chandelier = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    flags.current.forEach((f, i) => {
      if (f) f.rotation.y = Math.sin(t * 1.8 + i * 1.3) * 0.35
    })
    if (gem.current) {
      gem.current.rotation.y = t * 0.8
      gem.current.position.y = TOP_Y + 1.65 + Math.sin(t * 1.4) * 0.08
    }
    if (chandelier.current) chandelier.current.rotation.y = t * 0.15
  })

  const unitBox = useMemo(() => new THREE.BoxGeometry(1, 1, 1), [])
  const halfSphere = useMemo(() => new THREE.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), [])
  const cone = useMemo(() => new THREE.ConeGeometry(1, 1, 6), [])
  const spandrel = useMemo(() => {
    const sh = new THREE.Shape()
    sh.moveTo(-1.8, 2.2)
    sh.lineTo(-1.8, 4.0)
    sh.lineTo(1.8, 4.0)
    sh.lineTo(1.8, 2.2)
    sh.absarc(0, 2.2, 1.8, 0, Math.PI, false)
    return new THREE.ExtrudeGeometry(sh, { depth: 1.2, bevelEnabled: false, curveSegments: 16 })
  }, [])
  const flag = useMemo(() => {
    const sh = new THREE.Shape()
    sh.moveTo(0, 0)
    sh.lineTo(1.3, -0.3)
    sh.lineTo(0, -0.6)
    sh.closePath()
    return new THREE.ShapeGeometry(sh)
  }, [])
  const lathes = useMemo(
    () => [LOW_BASIN, MID_BASIN, TOP_BASIN].map((pts) => new THREE.LatheGeometry(pts, 28)),
    [],
  )

  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        {/* ---------- curtain walls ---------- */}
        <Inst items={BLOCKS} mat={ice.block}><primitive object={unitBox} attach="geometry" /></Inst>
        <Inst items={CORES} mat={ice.core} shadow={false}><primitive object={unitBox} attach="geometry" /></Inst>
        {SEGS.map((g, i) => {
          const mid = (g.a0 + g.a1) / 2
          const hy = (g.y1 - g.y0) / 2
          return g.along === 'x' ? (
            <CuboidCollider key={i} args={[(g.a1 - g.a0) / 2, hy, g.t / 2]} position={[mid, g.y0 + hy, g.c]} />
          ) : (
            <CuboidCollider key={i} args={[g.t / 2, hy, (g.a1 - g.a0) / 2]} position={[g.c, g.y0 + hy, mid]} />
          )
        })}
        <Inst items={MERLONS} mat={ice.block}><primitive object={unitBox} attach="geometry" /></Inst>
        <Inst items={MERLON_SNOW} mat={m.snow} shadow={false}><primitive object={halfSphere} attach="geometry" /></Inst>
        <Inst items={WALL_SNOW} mat={m.snow} shadow={false}><primitive object={unitBox} attach="geometry" /></Inst>
        <Box size={[16, 0.04, 16]} position={[0, 0.02, 0]} mat={ice.floor} shadow={false} />

        {/* ---------- gate ---------- */}
        <mesh geometry={spandrel} position={[0, 0, 8.0]} material={ice.wall} castShadow receiveShadow />
        {[9.25, 7.95].map((z) => (
          <mesh key={z} position={[0, 2.2, z]} material={ice.bright} castShadow>
            <torusGeometry args={[1.9, 0.18, 8, 24, Math.PI]} />
          </mesh>
        ))}
        {[-1.9, 1.9].flatMap((x) =>
          [9.25, 7.95].map((z) => <Box key={`${x}${z}`} size={[0.36, 2.2, 0.36]} position={[x, 1.1, z]} mat={ice.bright} />),
        )}
        {[-2.7, 2.7].map((x) => (
          <group key={x} position={[x, 0, 9.75]}>
            <Box size={[0.9, 6.2, 0.9]} position={[0, 3.1, 0]} mat={ice.wall} solid />
            <Box size={[1.1, 0.25, 1.1]} position={[0, 6.3, 0]} mat={ice.bright} />
            <Box size={[0.5, 0.6, 0.5]} position={[0, 6.72, 0]} mat={m.glowCool} shadow={false} />
            <mesh position={[0, 7.5, 0]} rotation={[0, Math.PI / 4, 0]} material={ice.roof} castShadow>
              <coneGeometry args={[0.55, 1.0, 4]} />
            </mesh>
          </group>
        ))}
        {/* alcove glow strip */}
        <mesh position={[3.2, 2.0, 8.79]} rotation={[0, Math.PI, 0]} material={m.glowCool}>
          <planeGeometry args={[1.4, 0.08]} />
        </mesh>

        {/* ---------- towers ---------- */}
        {TOWERS.map(([x, z], i) => (
          <group key={i} position={[x, 0, z]}>
            <Cyl r={TOWER_R} h={TOWER_H} position={[0, TOWER_H / 2, 0]} mat={ice.wall} seg={18} solid />
            <Cyl r={2.4} h={0.6} position={[0, TOWER_H + 0.3, 0]} mat={ice.bright} seg={18} />
            <mesh position={[0, TOWER_H + 0.6 + 2.25, 0]} material={ice.roof} castShadow>
              <coneGeometry args={[2.0, 4.5, 14]} />
            </mesh>
            <Cyl r={0.05} h={1.6} position={[0, TOWER_H + 5.8, 0]} mat={m.metal} seg={6} shadow={false} />
            <mesh position={[0, TOWER_H + 5.15, 0]} material={m.glowCool}>
              <octahedronGeometry args={[0.18]} />
            </mesh>
            <group ref={(g) => { flags.current[i] = g }} position={[0, TOWER_H + 6.55, 0]}>
              <mesh geometry={flag} material={ice.pennant} castShadow />
            </group>
          </group>
        ))}
        <Inst items={BANDS} mat={ice.bright} shadow={false}><torusGeometry args={[TOWER_R + 0.02, 0.09, 6, 24]} /></Inst>
        <Inst items={TOWER_MERLONS} mat={ice.block}><primitive object={unitBox} attach="geometry" /></Inst>
        <Inst items={CONE_SNOW} mat={m.snow} shadow={false}><torusGeometry args={[2.0, 0.2, 6, 20]} /></Inst>
        <Inst items={TOWER_WINDOWS} mat={m.glowCool} shadow={false}><planeGeometry args={[0.38, 0.95]} /></Inst>

        {/* ---------- frozen fountain ---------- */}
        <mesh geometry={lathes[0]} material={ice.basin} castShadow receiveShadow />
        <Cyl r={1.77} h={0.05} position={[0, 0.325, 0]} mat={m.ice} seg={28} shadow={false} />
        <CylinderCollider args={[0.175, 2.1]} position={[0, 0.175, 0]} />
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2
          return <CuboidCollider key={i} args={[0.66, 0.31, 0.17]} position={[Math.sin(a) * 1.94, 0.31, Math.cos(a) * 1.94]} rotation={[0, a, 0]} />
        })}
        <Cyl r={0.25} rBottom={0.34} h={1.0} position={[0, 0.8, 0]} mat={ice.bright} seg={12} />
        <CylinderCollider args={[1.3, 0.36]} position={[0, 1.3, 0]} />
        <mesh geometry={lathes[1]} position={[0, MID_Y, 0]} material={ice.basin} castShadow />
        <Cyl r={0.99} h={0.04} position={[0, MID_Y + 0.17, 0]} mat={m.ice} seg={24} shadow={false} />
        <Cyl r={0.14} rBottom={0.18} h={0.9} position={[0, MID_Y + 0.6, 0]} mat={ice.bright} seg={10} />
        <mesh geometry={lathes[2]} position={[0, TOP_Y, 0]} material={ice.basin} castShadow />
        <Inst items={SPRAY} mat={m.ice}><primitive object={cone} attach="geometry" /></Inst>
        <mesh ref={gem} position={[0, TOP_Y + 1.65, 0]} material={m.glowCool}>
          <octahedronGeometry args={[0.24]} />
        </mesh>

        <Inst items={ICICLES} mat={m.ice} shadow={false}><primitive object={cone} attach="geometry" /></Inst>

        {/* ---------- dais and throne ---------- */}
        <Box size={[7, 0.3, 3.4]} position={[0, 0.15, -6.3]} mat={ice.bright} solid />
        <Box size={[6, 0.3, 2.8]} position={[0, 0.45, -6.6]} mat={ice.wall} solid />
        <CuboidCollider args={[3, 0.05, 0.95]} position={[0, 0.25, -4.3]} rotation={[Math.atan2(0.6, 1.8), 0, 0]} />
        <Box size={[1.4, 0.02, 0.8]} position={[0, 0.61, -5.6]} mat={ice.rug} shadow={false} />
        <Box size={[1.4, 0.02, 0.6]} position={[0, 0.31, -4.9]} mat={ice.rug} shadow={false} />
        <group position={[0, 0.6, -6.6]}>
          {[-0.7, 0.7].flatMap((x) =>
            [-0.45, 0.5].map((z) => <Box key={`${x}${z}`} size={[0.2, 0.95, 0.2]} position={[x, 0.475, z]} mat={m.ice} solid />),
          )}
          <Box size={[1.7, 0.22, 1.25]} position={[0, 1.06, 0]} mat={ice.bright} solid />
          <Box size={[1.45, 0.12, 1.0]} position={[0, 1.23, 0.05]} mat={ice.rug} />
          <Box size={[1.8, 3.9, 0.3]} position={[0, 1.95, -0.75]} mat={ice.wall} solid />
          {[-0.86, 0.86].map((x) => (
            <group key={x}>
              <Box size={[0.22, 0.45, 1.2]} position={[x, 1.4, 0]} mat={ice.bright} />
              <mesh position={[x, 1.72, 0.5]} material={m.glowCool}>
                <octahedronGeometry args={[0.12]} />
              </mesh>
            </group>
          ))}
          <Inst items={THRONE_CROWN} mat={m.ice}><primitive object={cone} attach="geometry" /></Inst>
          <mesh position={[0, 3.2, -0.58]} material={m.glowCool}>
            <octahedronGeometry args={[0.22]} />
          </mesh>
        </group>
        {/* pillars and chandelier */}
        {[-3.2, 3.2].map((x) => (
          <group key={x}>
            <Cyl r={0.32} rBottom={0.4} h={5.6} position={[x, 3.1, -5.6]} mat={ice.wall} seg={10} solid />
            <mesh position={[x, 6.75, -5.6]} material={m.ice} castShadow>
              <coneGeometry args={[0.3, 0.9, 6]} />
            </mesh>
          </group>
        ))}
        <Box size={[7.2, 0.4, 0.55]} position={[0, 6.1, -5.6]} mat={ice.bright} solid />
        <Cyl r={0.02} h={1.0} position={[0, 5.4, -5.6]} mat={m.metal} seg={4} shadow={false} />
        <group ref={chandelier} position={[0, 4.85, -5.6]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={ice.bright}>
            <torusGeometry args={[0.72, 0.06, 6, 24]} />
          </mesh>
          <mesh position={[0, -0.3, 0]} rotation={[Math.PI, 0, 0]} material={m.ice}>
            <coneGeometry args={[0.18, 0.7, 6]} />
          </mesh>
          <Inst items={CH_DROPS} mat={m.ice} shadow={false}><primitive object={cone} attach="geometry" /></Inst>
          <Inst items={CH_CANDLES} mat={m.glowCool} shadow={false}><octahedronGeometry args={[0.08]} /></Inst>
        </group>

        {/* ---------- crystals, snow, trees ---------- */}
        <Inst items={CRYSTALS} mat={m.ice}><primitive object={cone} attach="geometry" /></Inst>
        <Inst items={CRYSTAL_CORES} mat={m.glowCool} shadow={false}><primitive object={cone} attach="geometry" /></Inst>
        {CLUSTERS.map(([x, z], i) => (
          <CylinderCollider key={i} args={[0.8, 0.6]} position={[x, 0.8, z]} />
        ))}
        <Inst items={DRIFTS} mat={m.snow} shadow={false}><primitive object={halfSphere} attach="geometry" /></Inst>
        <Pine position={[-14, 0, -6]} scale={0.62} rot={0.7} />
        <Pine position={[13.5, 0, -11]} scale={0.55} rot={2.4} />
        <Pine position={[-6, 0, -14.5]} scale={0.5} rot={4.1} />
        <NameSign text="Ice Castle" position={[-4.8, 0, 15]} width={3.6} />
      </RigidBody>

      <pointLight position={[0, 3.4, 0]} color="#a8dcff" intensity={45} distance={18} decay={2} />
    </group>
  )
}
