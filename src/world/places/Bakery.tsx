import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { Box, Cyl, FONT_BODY, FONT_DISPLAY, GableRoof, NameSign, Pine, SnowCap, type HidingSpot, useMats } from './kit'

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'oven', label: 'Inside the cold brick oven', x: 0, y: 0.95, z: -5.1 },
  { id: 'flour-barrel', label: 'On the flour in the open barrel', x: 3.05, y: 0.85, z: -5.25 },
  { id: 'counter', label: 'Behind the pastry counter', x: -3.4, y: 0.05, z: -3.1 },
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

let bakeCache: ReturnType<typeof makeBakeMats> | null = null
function makeBakeMats() {
  return {
    ginger: new THREE.MeshStandardMaterial({ color: '#a8643a', roughness: 0.85 }),
    gingerDark: new THREE.MeshStandardMaterial({ color: '#7d4524', roughness: 0.85 }),
    icing: new THREE.MeshStandardMaterial({ color: '#fffaf3', roughness: 0.45 }),
    /** white base so per-instance colours show through */
    candy: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 }),
    brick: new THREE.MeshStandardMaterial({ color: '#a9533b', roughness: 0.95 }),
    brickDark: new THREE.MeshStandardMaterial({ color: '#743626', roughness: 0.95 }),
    soot: new THREE.MeshStandardMaterial({ color: '#151010', roughness: 1 }),
    glass: new THREE.MeshStandardMaterial({ color: '#e4f5ff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false }),
    barrel: new THREE.MeshStandardMaterial({ color: '#8a5a36', roughness: 0.9, side: THREE.DoubleSide }),
    flour: new THREE.MeshStandardMaterial({ color: '#fbf6ec', roughness: 1 }),
    burlap: new THREE.MeshStandardMaterial({ color: '#d6c193', roughness: 1 }),
    chalk: new THREE.MeshStandardMaterial({ color: '#1f2b25', roughness: 0.95 }),
  }
}
function useBakeMats() {
  return useMemo(() => (bakeCache ??= makeBakeMats()), [])
}

// ---- layout (building footprint x -5..5, z -6..2, walls 4 m, door gap 2.6 m × 3 m facing +Z) ----
const BZ = -2
const H = 4
const PITCH = 0.55
const HALF = 4.5 // d/2 + overhang
const RISE = HALF * Math.tan(PITCH)
const SLOPE = HALF / Math.cos(PITCH)
const GUM = ['#e0304a', '#3fae4f', '#f2c230', '#8b4fd0', '#ff7fb0', '#3aa6e0']

function windowTrims(cx: number, cy: number, cz: number, yaw: number): Item[] {
  // trims in the window's local frame (facing +Z), rotated by yaw about the window centre
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const at = (lx: number, ly: number, lz: number): V3 => [cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c]
  return [
    { p: at(0, 0.68, 0.04), r: [0, yaw, 0], s: [1.75, 0.14, 0.12] },
    { p: at(0, -0.68, 0.06), r: [0, yaw, 0], s: [1.85, 0.16, 0.18] },
    { p: at(-0.82, 0, 0.04), r: [0, yaw, 0], s: [0.14, 1.5, 0.12] },
    { p: at(0.82, 0, 0.04), r: [0, yaw, 0], s: [0.14, 1.5, 0.12] },
    { p: at(0, 0, 0.03), r: [0, yaw, 0], s: [0.08, 1.2, 0.06] },
    { p: at(0, 0, 0.03), r: [0, yaw, 0], s: [1.5, 0.08, 0.06] },
  ]
}

const TRIMS: Item[] = [
  // corners
  ...[[-5, 2], [5, 2], [-5, -6], [5, -6]].map(([x, z]): Item => ({ p: [x * 1.004, H / 2, z + Math.sign(z + 2) * 0.02], s: [0.36, H + 0.1, 0.36] })),
  // wall-top and base bands
  { p: [0, H - 0.1, 2.18], s: [10.4, 0.2, 0.12] },
  { p: [0, H - 0.1, -6.18], s: [10.4, 0.2, 0.12] },
  { p: [-5.18, H - 0.1, BZ], s: [0.12, 0.2, 8.4] },
  { p: [5.18, H - 0.1, BZ], s: [0.12, 0.2, 8.4] },
  { p: [-3.15, 0.3, 2.17], s: [3.7, 0.12, 0.1] },
  { p: [3.15, 0.3, 2.17], s: [3.7, 0.12, 0.1] },
  { p: [-5.17, 0.3, BZ], s: [0.1, 0.12, 8.2] },
  { p: [5.17, 0.3, BZ], s: [0.1, 0.12, 8.2] },
  // door frame
  { p: [-1.38, 1.5, 2.18], s: [0.18, 3.0, 0.16] },
  { p: [1.38, 1.5, 2.18], s: [0.18, 3.0, 0.16] },
  { p: [0, 3.05, 2.18], s: [2.95, 0.18, 0.16] },
  // eaves
  { p: [0, H - 0.05, BZ + HALF + 0.12], s: [11.4, 0.2, 0.2] },
  { p: [0, H - 0.05, BZ - HALF - 0.12], s: [11.4, 0.2, 0.2] },
  // roof slope edges
  ...[1, -1].flatMap((side) =>
    [-5.66, 5.66].map((x): Item => ({
      p: [x, H + RISE / 2 + 0.3 * Math.cos(PITCH), BZ + (side * HALF) / 2 + side * 0.3 * Math.sin(PITCH)],
      r: [side * PITCH, 0, 0],
      s: [0.2, 0.2, SLOPE + 0.35],
    })),
  ),
  // counter edge
  { p: [-2.95, 1.02, -1.71], s: [3.72, 0.06, 0.06] },
  // windows
  ...windowTrims(-3.2, 2, 2.15, 0),
  ...windowTrims(3.2, 2, 2.15, 0),
  ...windowTrims(-5.15, 2, -4.3, -Math.PI / 2),
  ...windowTrims(5.15, 2, -4.3, Math.PI / 2),
]

const WINDOWS: Item[] = [
  { p: [-3.2, 2, 2.16] }, { p: [3.2, 2, 2.16] },
  { p: [-3.2, 2, 1.84], r: [0, Math.PI, 0] }, { p: [3.2, 2, 1.84], r: [0, Math.PI, 0] },
  { p: [-5.16, 2, -4.3], r: [0, -Math.PI / 2, 0] }, { p: [5.16, 2, -4.3], r: [0, Math.PI / 2, 0] },
  { p: [-4.84, 2, -4.3], r: [0, Math.PI / 2, 0] }, { p: [4.84, 2, -4.3], r: [0, -Math.PI / 2, 0] },
]

// scalloped icing drips along both eaves
const DRIPS: Item[] = [1, -1].flatMap((side) =>
  Array.from({ length: 26 }, (_, i): Item => ({
    p: [-5.6 + i * 0.448, H - 0.15, BZ + side * (HALF + 0.12)],
    s: [0.24, i % 2 ? 0.38 : 0.6, 0.22],
  })),
)

const GUMDROPS: Item[] = [
  // ridge
  ...Array.from({ length: 9 }, (_, i): Item => ({ p: [-5 + i * 1.25, H + RISE + 0.44, BZ], s: [0.55, 0.45, 0.55], c: GUM[i % GUM.length] })),
  // along the front wall base, skipping the door
  ...Array.from({ length: 14 }, (_, i): Item => {
    const x = i < 7 ? -4.8 + i * 0.55 : 1.5 + (i - 7) * 0.55
    return { p: [x, 0, 2.3], s: [0.3, 0.32, 0.3], c: GUM[(i * 2) % GUM.length] }
  }),
  // along the sides
  ...Array.from({ length: 24 }, (_, i): Item => {
    const side = i < 12 ? -1 : 1
    return { p: [side * 5.3, 0, 1.6 - (i % 12) * 0.65], s: [0.3, 0.32, 0.3], c: GUM[(i + 3) % GUM.length] }
  }),
  // gingerbread-man buttons are separate; two on the lintel corners
  { p: [-1.38, 3.14, 2.2], s: [0.28, 0.24, 0.28], c: GUM[0] },
  { p: [1.38, 3.14, 2.2], s: [0.28, 0.24, 0.28], c: GUM[1] },
]

// peppermints: white discs + red pinwheel wedges. `n` = face normal axis
type Mint = { p: V3; r: number; face: 'z' | 'x+' | 'x-' | 'y'; c?: string; wedges?: number }
const MINTS: Mint[] = [
  { p: [-4.4, 3.3, 2.2], r: 0.3, face: 'z' },
  { p: [-2.0, 3.45, 2.2], r: 0.26, face: 'z' },
  { p: [2.0, 3.45, 2.2], r: 0.26, face: 'z' },
  { p: [4.4, 3.3, 2.2], r: 0.3, face: 'z' },
  { p: [-5.05, 5.0, BZ], r: 0.6, face: 'x-' },
  { p: [5.05, 5.0, BZ], r: 0.6, face: 'x+' },
  // lollipops
  { p: [-6.4, 2.45, 3.4], r: 0.55, face: 'z', c: '#e0304a', wedges: 6 },
  { p: [-7.3, 1.95, 1.7], r: 0.45, face: 'z', c: '#3fae4f', wedges: 6 },
  // stepping stones
  ...[3.3, 4.5, 5.7, 6.9, 8.1, 9.3, 10.5].map((z, i): Mint => ({ p: [Math.sin(i * 1.7) * 0.35, 0.03, z], r: 0.45, face: 'y' })),
]
const MINT_DISCS: Item[] = MINTS.map(({ p, r, face }) => ({
  p,
  r: face === 'z' ? [Math.PI / 2, 0, 0] : face === 'y' ? [0, 0, 0] : [0, 0, Math.PI / 2],
  s: face === 'y' ? [r, 1, r] : [r, 1.2, r],
}))
const MINT_WEDGES: Item[] = MINTS.flatMap(({ p, r, face, c, wedges = 4 }) =>
  Array.from({ length: wedges }, (_, k): Item => {
    const th = (k * Math.PI * 2) / wedges
    const o = 0.04
    if (face === 'z') return { p: [p[0], p[1], p[2] + o], r: [0, 0, th], s: r * 0.97, c: c ?? '#d8203a' }
    if (face === 'y') return { p: [p[0], p[1] + o, p[2]], r: [-Math.PI / 2, 0, th], s: r * 0.97, c: c ?? '#d8203a' }
    const sx = face === 'x+' ? 1 : -1
    return { p: [p[0] + sx * o, p[1], p[2]], r: [0, (sx * Math.PI) / 2, th], s: r * 0.97, c: c ?? '#d8203a' }
  }),
)

// candy-cane stripes (tilted rings on the door posts)
const CANE_X = [-1.75, 1.75]
const CANE_RINGS: Item[] = CANE_X.flatMap((x) => Array.from({ length: 8 }, (_, i): Item => ({ p: [x, 0.25 + i * 0.32, 2.6], r: [Math.PI / 2 + 0.4, 0, 0] })))

const loafShelf = (x: number, z0: number, ys: number[], n: number, dz: number, along: 'z' | 'x'): Item[] =>
  ys.flatMap((y, row) =>
    Array.from({ length: n }, (_, i): Item => ({
      p: along === 'z' ? [x, y + 0.1, z0 + i * dz] : [z0 + i * dz, y + 0.1, x],
      r: along === 'z' ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0],
      s: 0.9 + ((i * 7 + row * 3) % 5) * 0.05,
      c: ['#c98a45', '#b8742f', '#d9a35c', '#a8652a'][(i + row) % 4],
    })),
  )
const LOAVES: Item[] = [...loafShelf(4.6, -1.25, [0.5, 1.1, 1.7], 8, -0.3, 'z')]
const BOULES: Item[] = [0.6, 1.25, 1.9].flatMap((y, row) =>
  Array.from({ length: 5 }, (_, i): Item => ({ p: [-4.45 + i * 0.4, y + 0.12, -5.62], s: [0.17, 0.12, 0.17], c: ['#c98a45', '#9a5a2a', '#e0b070'][(i + row) % 3] })),
)

// pastries in the glass case
const DONUTS: Item[] = Array.from({ length: 6 }, (_, i): Item => ({ p: [-4.3 + i * 0.36, 1.13, -2.05], r: [Math.PI / 2, 0, 0], c: ['#ff8fb8', '#6b3a20', '#fff4e0'][i % 3] }))
const CUP_PAPERS: Item[] = Array.from({ length: 5 }, (_, i): Item => ({ p: [-4.25 + i * 0.42, 1.4, -2.2], c: ['#f2c230', '#3aa6e0', '#e0304a', '#3fae4f', '#8b4fd0'][i] }))
const CUP_TOPS: Item[] = CUP_PAPERS.map(({ p }, i) => ({ p: [p[0], p[1] + 0.05, p[2]], s: [1, 0.8, 1], c: ['#fff4f8', '#ffb3d1', '#c48bff', '#fff4f8', '#8be0c0'][i] }))
const ROLLS: Item[] = Array.from({ length: 5 }, (_, i): Item => ({ p: [-4.3 + i * 0.45, 1.13, -2.28], s: [0.11, 0.06, 0.07], r: [0, 0.4 * (i % 2 ? 1 : -1), 0] }))
const COOKIES: Item[] = [
  ...Array.from({ length: 4 }, (_, i): Item => ({ p: [-2.4 - (i % 2) * 0.16, 1.39, -2.0 - Math.floor(i / 2) * 0.16] })),
  ...Array.from({ length: 6 }, (_, i): Item => ({ p: [-1.86 + (i % 3) * 0.15, 1.12, -2.18 - Math.floor(i / 3) * 0.15] })),
]

// flour barrels: open one at index 0
const BARRELS: [number, number][] = [[3.05, -5.25], [4.2, -4.35], [4.15, -5.35]]
const HOOPS: Item[] = BARRELS.flatMap(([x, z]) => [0.2, 0.72].map((y): Item => ({ p: [x, y, z], r: [Math.PI / 2, 0, 0] })))
const SACKS: Item[] = [
  { p: [2.1, 0.3, -5.5], s: [0.4, 0.55, 0.36], r: [0, 0.4, 0.08] },
  { p: [2.0, 0.24, -4.9], s: [0.34, 0.45, 0.3], r: [0, -0.3, -0.12] },
  { p: [3.62, 0.27, -3.9], s: [0.36, 0.5, 0.32], r: [0, 0.8, 0.1] },
  { p: [4.2, 1.2, -5.3], s: [0.26, 0.34, 0.24], r: [0.3, 0.2, 0] },
]
const LOGS: Item[] = [
  [-2.15, 0.12], [-1.9, 0.12], [-2.4, 0.12], [-2.02, 0.33], [-2.28, 0.33], [-2.15, 0.54],
].map(([x, y]): Item => ({ p: [x, y, -5.45], r: [Math.PI / 2, 0, 0] }))
const OVEN_BRICKS: Item[] = [
  [-1.25, 0.3], [-0.6, 0.55], [0.4, 0.25], [1.1, 0.6], [-1.2, 1.3], [1.15, 1.6], [-0.95, 2.5], [0.2, 2.65], [1.0, 2.25], [-0.3, 0.75],
].map(([x, y], i): Item => ({ p: [x, y, -4.13], s: [0.36, 0.14, 0.06], c: i % 2 ? '#8e432f' : '#c06a4c' }))
const SOOT: Item[] = [
  { p: [0, 1.45, -5.83], s: [1.3, 1, 1] },
  { p: [-0.648, 1.45, -5.0], r: [0, Math.PI / 2, 0], s: [1.7, 1, 1] },
  { p: [0.648, 1.45, -5.0], r: [0, -Math.PI / 2, 0], s: [1.7, 1, 1] },
  { p: [0, 1.948, -5.0], r: [Math.PI / 2, 0, 0], s: [1.3, 1.7, 1] },
  { p: [0, 0.953, -5.0], r: [-Math.PI / 2, 0, 0], s: [1.3, 1.7, 1] },
]
const AWNING: Item[] = [
  ...Array.from({ length: 8 }, (_, i): Item => ({ p: [-4.075 + i * 0.25, 2.95, 2.62], r: [0.42, 0, 0], s: [0.25, 0.04, 1.05], c: i % 2 ? '#fff6ee' : '#c8243a' })),
]
const AWNING_SCALLOPS: Item[] = Array.from({ length: 8 }, (_, i): Item => ({ p: [-4.075 + i * 0.25, 2.74, 3.1], s: [0.125, 0.16, 0.05], c: i % 2 ? '#fff6ee' : '#c8243a' }))
const BUTTONS: Item[] = [2.15, 1.85, 1.55].map((y, i): Item => ({ p: [0, y, 0.2], r: [Math.PI / 2, 0, 0], s: [0.14, 0.12, 0.14], c: GUM[i] }))
const DRIFTS: Item[] = [
  [-5.4, 2.4, 1.6], [5.4, 2.4, 1.4], [-5.5, -6.3, 1.8], [5.5, -6.4, 1.6], [-5.6, -2, 1.2], [5.6, -3.5, 1.3], [7.4, 3.6, 1.4], [-7.8, 2.6, 1.5],
].map(([x, z, s]): Item => ({ p: [x, 0, z], s: [s * 1.4, s * 0.35, s] }))

export function Bakery() {
  const m = useMats()
  const b = useBakeMats()
  const wave = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (wave.current) wave.current.rotation.z = 2.2 + Math.sin(clock.elapsedTime * 2.2) * 0.25
  })
  const wedge = useMemo(() => new THREE.CircleGeometry(1, 6, 0, Math.PI / 4), [])
  const unitBox = useMemo(() => new THREE.BoxGeometry(1, 1, 1), [])
  const halfSphere = useMemo(() => new THREE.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), [])

  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        {/* ---------- shell ---------- */}
        <Box size={[10, H, 0.3]} position={[0, H / 2, -6]} mat={b.ginger} solid />
        <Box size={[0.3, H, 8]} position={[-5, H / 2, BZ]} mat={b.ginger} solid />
        <Box size={[0.3, H, 8]} position={[5, H / 2, BZ]} mat={b.ginger} solid />
        <Box size={[3.7, H, 0.3]} position={[-3.15, H / 2, 2]} mat={b.ginger} solid />
        <Box size={[3.7, H, 0.3]} position={[3.15, H / 2, 2]} mat={b.ginger} solid />
        <Box size={[2.6, 1, 0.3]} position={[0, 3.5, 2]} mat={b.ginger} solid />
        <Box size={[9.7, 0.05, 7.7]} position={[0, 0.025, BZ]} mat={m.wood} shadow={false} />
        <Box size={[2, 0.03, 1.1]} position={[0, 0.05, 2.9]} mat={m.fabricRed} shadow={false} />
        <group position={[0, 0, BZ]}>
          <GableRoof w={10} d={8} y={H} pitch={PITCH} overhang={0.5} mat={b.gingerDark} />
        </group>
        <Box size={[10, 0.2, 0.25]} position={[0, H - 0.1, BZ]} mat={m.darkWood} />
        <CuboidCollider args={[5.6, RISE / 2, 4.6]} position={[0, H + RISE / 2, BZ]} />

        {/* icing, gumdrops, peppermints */}
        <Inst items={TRIMS} mat={b.icing}><primitive object={unitBox} attach="geometry" /></Inst>
        <Inst items={DRIPS} mat={b.icing} shadow={false}><sphereGeometry args={[0.5, 8, 6]} /></Inst>
        <Inst items={GUMDROPS} mat={b.candy}><primitive object={halfSphere} attach="geometry" /></Inst>
        <Inst items={MINT_DISCS} mat={b.icing}><cylinderGeometry args={[1, 1, 0.06, 20]} /></Inst>
        <Inst items={MINT_WEDGES} mat={b.candy} shadow={false}><primitive object={wedge} attach="geometry" /></Inst>
        <Inst items={WINDOWS} mat={m.window} shadow={false}><planeGeometry args={[1.5, 1.2]} /></Inst>

        {/* candy-cane door posts */}
        {CANE_X.map((x, i) => (
          <group key={x}>
            <Cyl r={0.12} h={2.7} position={[x, 1.35, 2.6]} mat={b.icing} solid />
            <mesh position={[x + (i ? -0.26 : 0.26), 2.7, 2.6]} rotation={[0, i ? 0 : Math.PI, 0]} material={b.icing} castShadow>
              <torusGeometry args={[0.26, 0.12, 8, 14, Math.PI]} />
            </mesh>
          </group>
        ))}
        <Inst items={CANE_RINGS} mat={m.fabricRed} shadow={false}><torusGeometry args={[0.125, 0.04, 6, 16]} /></Inst>

        {/* awning over the left window */}
        <Inst items={AWNING} mat={b.candy}><primitive object={unitBox} attach="geometry" /></Inst>
        <Inst items={AWNING_SCALLOPS} mat={b.candy} shadow={false}><sphereGeometry args={[1, 8, 6]} /></Inst>
        {[-4.15, -2.25].map((x) => (
          <Box key={x} size={[0.05, 0.05, 1.0]} position={[x, 2.68, 2.55]} rotation={[-0.25, 0, 0]} mat={m.metal} shadow={false} />
        ))}
        {/* window box on the right window */}
        <Box size={[1.7, 0.25, 0.32]} position={[3.2, 1.2, 2.32]} mat={m.redWood} />
        <SnowCap size={[1.75, 0.2, 0.38]} position={[3.2, 1.32, 2.32]} />

        {/* ---------- oven ---------- */}
        <Box size={[3, 0.95, 1.7]} position={[0, 0.475, -5]} mat={b.brick} solid />
        <Box size={[0.85, 1, 1.7]} position={[-1.075, 1.45, -5]} mat={b.brick} solid />
        <Box size={[0.85, 1, 1.7]} position={[1.075, 1.45, -5]} mat={b.brick} solid />
        <Box size={[3, 0.9, 1.7]} position={[0, 2.4, -5]} mat={b.brick} solid />
        <Box size={[1.6, 0.2, 0.12]} position={[0, 2.05, -4.12]} mat={b.brickDark} />
        <Box size={[1.6, 0.1, 0.16]} position={[0, 0.9, -4.1]} mat={b.brickDark} />
        <mesh position={[0, 2.05, -4.1]} material={b.brickDark}>
          <torusGeometry args={[0.85, 0.09, 6, 16, Math.PI]} />
        </mesh>
        <Box size={[2.2, 0.8, 1.3]} position={[0, 3.25, -5.15]} mat={b.brickDark} />
        <Box size={[0.9, 3.4, 0.9]} position={[0, 5.3, -5.3]} mat={b.brick} solid />
        <Box size={[1.05, 0.2, 1.05]} position={[0, 7.0, -5.3]} mat={b.brickDark} />
        <SnowCap size={[1.05, 0.3, 1.05]} position={[0, 7.1, -5.3]} />
        <Inst items={SOOT} mat={b.soot} shadow={false}><planeGeometry args={[1, 1]} /></Inst>
        <Inst items={OVEN_BRICKS} mat={b.candy} shadow={false}><primitive object={unitBox} attach="geometry" /></Inst>
        <Inst items={LOGS} mat={m.bark}><cylinderGeometry args={[0.11, 0.11, 0.55, 7]} /></Inst>
        {/* baker's peel leaning on the oven */}
        <group position={[1.7, 0, -4.05]} rotation={[0.18, 0, -0.12]}>
          <Cyl r={0.03} h={1.6} position={[0, 0.8, 0]} mat={m.wood} seg={6} shadow={false} />
          <Box size={[0.4, 0.45, 0.03]} position={[0, 1.75, 0]} mat={m.wood} shadow={false} />
        </group>

        {/* ---------- counter with glass case ---------- */}
        <Box size={[3.5, 1, 0.8]} position={[-2.95, 0.5, -2.2]} mat={m.darkWood} solid />
        <Box size={[3.7, 0.08, 0.95]} position={[-2.95, 1.04, -2.2]} mat={m.wood} />
        <Box size={[2.3, 0.54, 0.55]} position={[-3.35, 1.35, -2.12]} mat={b.glass} shadow={false} />
        <Box size={[2.3, 0.03, 0.5]} position={[-3.35, 1.34, -2.12]} mat={b.glass} shadow={false} />
        <Box size={[2.36, 0.05, 0.6]} position={[-3.35, 1.64, -2.12]} mat={m.wood} />
        <Inst items={DONUTS} mat={b.candy}><torusGeometry args={[0.07, 0.035, 6, 12]} /></Inst>
        <Inst items={CUP_PAPERS} mat={b.candy}><cylinderGeometry args={[0.06, 0.045, 0.08, 8]} /></Inst>
        <Inst items={CUP_TOPS} mat={b.candy}><sphereGeometry args={[0.065, 8, 6]} /></Inst>
        <Inst items={ROLLS} mat={b.candy}><sphereGeometry args={[1, 8, 6]} /></Inst>
        <Inst items={COOKIES} mat={b.gingerDark}><cylinderGeometry args={[0.065, 0.065, 0.02, 10]} /></Inst>
        {/* tray and rolling pin */}
        <Box size={[0.55, 0.03, 0.4]} position={[-1.7, 1.095, -2.25]} mat={m.metal} shadow={false} />
        <group position={[-1.7, 1.14, -2.56]}>
          <Cyl r={0.05} h={0.42} rotation={[0, 0, Math.PI / 2]} mat={m.wood} seg={10} shadow={false} />
          <Cyl r={0.018} h={0.68} rotation={[0, 0, Math.PI / 2]} mat={m.darkWood} seg={6} shadow={false} />
        </group>

        {/* ---------- bread shelves ---------- */}
        {[-1.0, -3.6].map((z) => (
          <Box key={z} size={[0.5, 2.25, 0.05]} position={[4.6, 1.125, z]} mat={m.darkWood} />
        ))}
        {[0.5, 1.1, 1.7, 2.25].map((y) => (
          <Box key={y} size={[0.5, 0.05, 2.65]} position={[4.6, y, -2.3]} mat={m.wood} />
        ))}
        <CuboidCollider args={[0.25, 1.13, 1.33]} position={[4.6, 1.13, -2.3]} />
        {[-4.7, -2.6].map((x) => (
          <Box key={x} size={[0.05, 2.25, 0.45]} position={[x, 1.125, -5.62]} mat={m.darkWood} />
        ))}
        {[0.6, 1.25, 1.9].map((y) => (
          <Box key={y} size={[2.15, 0.05, 0.45]} position={[-3.65, y, -5.62]} mat={m.wood} />
        ))}
        <CuboidCollider args={[1.08, 1.13, 0.23]} position={[-3.65, 1.13, -5.62]} />
        <Inst items={LOAVES} mat={b.candy}><capsuleGeometry args={[0.1, 0.2, 4, 8]} /></Inst>
        <Inst items={BOULES} mat={b.candy}><sphereGeometry args={[1, 10, 7]} /></Inst>

        {/* ---------- flour barrels and sacks ---------- */}
        <mesh position={[BARRELS[0][0], 0.475, BARRELS[0][1]]} material={b.barrel}>
          <cylinderGeometry args={[0.45, 0.42, 0.95, 14, 1, true]} />
        </mesh>
        <Cyl r={0.43} h={0.02} position={[BARRELS[0][0], 0.85, BARRELS[0][1]]} mat={b.flour} seg={14} shadow={false} />
        <CylinderCollider args={[0.425, 0.45]} position={[BARRELS[0][0], 0.425, BARRELS[0][1]]} />
        {BARRELS.slice(1).map(([x, z]) => (
          <Cyl key={x + z} r={0.45} rBottom={0.42} h={0.95} position={[x, 0.475, z]} mat={b.barrel} seg={14} solid />
        ))}
        <Cyl r={0.46} h={0.05} position={[2.45, 0.47, -4.55]} rotation={[0, 0.3, Math.PI / 2 - 0.25]} mat={m.darkWood} seg={14} />
        <Inst items={HOOPS} mat={m.metal} shadow={false}><torusGeometry args={[0.455, 0.022, 4, 18]} /></Inst>
        <Inst items={SACKS} mat={b.burlap}><sphereGeometry args={[1, 10, 8]} /></Inst>
        <Cyl r={0.6} h={0.01} position={[2.7, 0.055, -4.4]} mat={b.flour} seg={14} shadow={false} />

        {/* hanging lamp + café table */}
        <Cyl r={0.01} h={0.9} position={[0, 4.15, -1.6]} mat={m.metal} seg={4} shadow={false} />
        <mesh position={[0, 3.6, -1.6]} material={m.window}>
          <sphereGeometry args={[0.2, 12, 8]} />
        </mesh>
        <Cyl r={0.45} h={0.05} position={[2.9, 0.78, -0.1]} mat={m.wood} seg={16} />
        <Cyl r={0.06} h={0.76} position={[2.9, 0.38, -0.1]} mat={m.metal} seg={6} solid />
        {[[2.2, 0.2], [3.5, -0.5]].map(([x, z]) => (
          <Cyl key={x} r={0.22} h={0.48} position={[x, 0.24, z]} mat={m.redWood} seg={10} solid />
        ))}

        {/* ---------- outside ---------- */}
        {/* bench */}
        <group position={[-3.3, 0, 4.4]}>
          <Box size={[1.8, 0.08, 0.45]} position={[0, 0.48, 0]} mat={m.wood} />
          <Box size={[1.8, 0.4, 0.06]} position={[0, 0.82, -0.22]} mat={m.wood} />
          {[-0.75, 0.75].map((x) => (
            <Box key={x} size={[0.08, 0.48, 0.4]} position={[x, 0.24, 0]} mat={m.metal} />
          ))}
          <SnowCap size={[1.6, 0.12, 0.38]} position={[0.1, 0.52, 0]} />
          <CuboidCollider args={[0.9, 0.45, 0.25]} position={[0, 0.45, 0]} />
        </group>
        {/* chalkboard A-frame */}
        <group position={[3.4, 0, 5.2]} rotation={[0, -0.25, 0]}>
          {[1, -1].map((s) => (
            <group key={s} position={[0, 0.65, -s * 0.15]} rotation={[-s * 0.2, s === 1 ? 0 : Math.PI, 0]}>
              <Box size={[0.95, 1.3, 0.05]} mat={m.darkWood} />
              <Box size={[0.8, 1.12, 0.02]} position={[0, 0, 0.03]} mat={b.chalk} shadow={false} />
            </group>
          ))}
          <group position={[0, 0.65, 0.15]} rotation={[-0.2, 0, 0]}>
            <Text font={FONT_DISPLAY} fontSize={0.13} color="#ffe9a8" position={[0, 0.38, 0.05]} anchorY="middle">TODAY</Text>
            <Text font={FONT_BODY} fontSize={0.085} color="#f4f4f0" position={[0, -0.05, 0.05]} anchorY="middle" textAlign="center" lineHeight={1.4} maxWidth={0.72}>
              {'Gingerbread\nPeppermint bark\nHot cocoa\nFresh loaves'}
            </Text>
          </group>
          <CuboidCollider args={[0.5, 0.65, 0.35]} position={[0, 0.65, 0]} />
        </group>
        {/* lollipop sticks */}
        <Cyl r={0.06} h={2.45} position={[-6.4, 1.22, 3.35]} mat={b.icing} seg={8} solid />
        <Cyl r={0.05} h={1.95} position={[-7.3, 0.97, 1.65]} mat={b.icing} seg={8} solid />
        {/* giant gingerbread man */}
        <group position={[7, 0, 4.4]} rotation={[0, -0.35, 0]}>
          <Cyl r={0.06} h={2} position={[0, 1, -0.2]} mat={m.darkWood} seg={6} />
          <Cyl r={0.55} h={0.25} position={[0, 2.85, 0]} rotation={[Math.PI / 2, 0, 0]} mat={b.ginger} seg={20} />
          <mesh position={[0, 1.85, 0]} scale={[1, 1, 0.45]} material={b.ginger} castShadow>
            <capsuleGeometry args={[0.5, 0.55, 4, 12]} />
          </mesh>
          <mesh position={[-0.78, 2.08, 0]} rotation={[0, 0, -1.1]} scale={[1, 1, 0.5]} material={b.ginger} castShadow>
            <capsuleGeometry args={[0.22, 0.75, 4, 10]} />
          </mesh>
          <group ref={wave} position={[0.4, 2.15, 0]} rotation={[0, 0, 2.2]}>
            <mesh position={[0, -0.5, 0]} scale={[1, 1, 0.5]} material={b.ginger} castShadow>
              <capsuleGeometry args={[0.22, 0.75, 4, 10]} />
            </mesh>
            <Box size={[0.48, 0.06, 0.14]} position={[0, -0.75, 0]} mat={b.icing} shadow={false} />
          </group>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.33, 0.68, 0]} rotation={[0, 0, s * 0.28]} scale={[1, 1, 0.5]} material={b.ginger} castShadow>
              <capsuleGeometry args={[0.25, 0.72, 4, 10]} />
            </mesh>
          ))}
          {[-1, 1].map((s) => (
            <Box key={s} size={[0.52, 0.06, 0.14]} position={[s * 0.42, 0.4, 0.05]} rotation={[0, 0, s * 0.28]} mat={b.icing} shadow={false} />
          ))}
          <Box size={[0.06, 0.48, 0.14]} position={[-1.22, 1.88, 0.03]} rotation={[0, 0, 0.47]} mat={b.icing} shadow={false} />
          {[-0.18, 0.18].map((x) => (
            <mesh key={x} position={[x, 2.97, 0.13]} material={b.soot}>
              <sphereGeometry args={[0.06, 8, 6]} />
            </mesh>
          ))}
          <mesh position={[0, 2.82, 0.13]} rotation={[0, 0, Math.PI]} material={b.icing}>
            <torusGeometry args={[0.2, 0.03, 4, 12, Math.PI]} />
          </mesh>
          <Inst items={BUTTONS} mat={b.candy}><primitive object={halfSphere} attach="geometry" /></Inst>
          <CuboidCollider args={[0.9, 1.6, 0.25]} position={[0, 1.6, 0]} />
        </group>

        <Inst items={DRIFTS} mat={m.snow} shadow={false}><primitive object={halfSphere} attach="geometry" /></Inst>
        <Pine position={[-10, 0, -9]} scale={0.65} rot={0.5} />
        <Pine position={[10.5, 0, -8]} scale={0.55} rot={2.1} />
        <Pine position={[-11.5, 0, -1.5]} scale={0.48} rot={4} />
        <NameSign text="Gingerbread Bakery" position={[-4.5, 0, 14]} width={4.8} />
      </RigidBody>

      <pointLight position={[0, 3.1, -2]} color="#ffb36b" intensity={35} distance={14} decay={2} />
    </group>
  )
}
