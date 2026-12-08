import { useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { Instance, Instances } from '@react-three/drei'
import * as THREE from 'three'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { Box, Cyl, GableRoof, NameSign, Pine, SnowCap, type HidingSpot, useMats } from './kit'

type V3 = [number, number, number]
type Item = { p: V3; r?: V3; s?: V3 | number }

/** Frozen millrace: runs along X, z ∈ [RACE_Z - 1.5, RACE_Z + 1.5]. */
const RACE_Z = 1.8
const RACE_HALF = 1.5
const RACE_LEN = 38
const ICE_Y = 0.05
/** Mill body: centre (x, z), footprint, stone storey + timber storey. Front wall at z = 0. */
const MX = -1
const MZ = -3.5
const MW = 8
const MD = 7
const STONE_H = 3
const EAVE = 5.8
/** Waterwheel (axle along Z), frozen solid in the race. Its lowest point rests on the ice. */
const WX = -1.5
const WY = 2.85
const WZ = 1.2
const WR = 2.8
const DRUM = 2.0
const WWIDTH = 1.3
/** Footbridge across the race. */
const BX = 9
/** Hand cart. */
const CART: V3 = [12, 0, -4]
const CART_YAW = 0.4

const cartSpot = (lx: number): [number, number] => [CART[0] + lx * Math.cos(CART_YAW), CART[2] - lx * Math.sin(CART_YAW)]
const [CSX, CSZ] = cartSpot(0.35)

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'wheel', label: "In the bottom of the frozen waterwheel, between its paddles", x: WX, y: ICE_Y, z: WZ },
  { id: 'sacks', label: 'Behind the stacked grain sacks under the lean-to', x: 6.15, y: 0, z: -6.1 },
  { id: 'cart', label: 'In the hand cart by the footbridge', x: +CSX.toFixed(2), y: 0.82, z: +CSZ.toFixed(2) },
]

let extra: ReturnType<typeof makeExtra> | null = null
function makeExtra() {
  return {
    burlap: new THREE.MeshStandardMaterial({ color: '#cdb68a', roughness: 1 }),
    rope: new THREE.MeshStandardMaterial({ color: '#b39a6a', roughness: 1 }),
    icicle: new THREE.MeshStandardMaterial({ color: '#d8f1ff', roughness: 0.1, transparent: true, opacity: 0.85 }),
  }
}
const useExtra = () => useMemo(() => (extra ??= makeExtra()), [])

/** One instanced batch: shared geometry (children) placed at every item. */
function Many({ items, mat, children, shadow = true }: { items: Item[]; mat: THREE.Material; children: ReactNode; shadow?: boolean }) {
  return (
    <Instances limit={items.length} material={mat} castShadow={shadow} receiveShadow>
      {children}
      {items.map((it, i) => (
        <Instance key={i} position={it.p} rotation={it.r ?? [0, 0, 0]} scale={it.s ?? 1} />
      ))}
    </Instances>
  )
}

const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** A beam between two points (unit box scaled), for timber framing. */
const beam = (a: V3, b: V3, t = 0.22): Item => {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const len = d.length()
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize())
  const e = new THREE.Euler().setFromQuaternion(q)
  return { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: [e.x, e.y, e.z], s: [len, t, t] }
}

function MillHouse() {
  const m = useMats()
  const e = useExtra()
  const fz = MD / 2 + 0.03
  const ex = MW / 2 + 0.03
  const frame = useMemo(() => {
    const it: Item[] = []
    // front (+Z) face
    for (const x of [-4, -1.3, 1.3, 4]) it.push(beam([x, STONE_H, fz], [x, EAVE, fz]))
    it.push(beam([-4, STONE_H + 0.1, fz], [4, STONE_H + 0.1, fz], 0.26), beam([-4, EAVE - 0.1, fz], [4, EAVE - 0.1, fz], 0.26))
    it.push(beam([1.3, STONE_H, fz], [4, EAVE, fz], 0.16), beam([-4, STONE_H, fz], [-1.3, EAVE, fz], 0.16))
    // side faces (±X)
    for (const s of [-1, 1]) {
      for (const z of [-3.5, -1.2, 1.2, 3.5]) it.push(beam([s * ex, STONE_H, z], [s * ex, EAVE, z]))
      it.push(beam([s * ex, STONE_H + 0.1, -3.5], [s * ex, STONE_H + 0.1, 3.5], 0.26), beam([s * ex, EAVE - 0.1, -3.5], [s * ex, EAVE - 0.1, 3.5], 0.26))
    }
    return it
  }, [fz, ex])
  const windows: { p: V3; ry: number; w: number; h: number }[] = [
    { p: [3.2, 4.4, fz + 0.01], ry: 0, w: 0.9, h: 1.0 },
    { p: [3.2, 1.6, fz + 0.01], ry: 0, w: 0.9, h: 1.0 },
    { p: [ex + 0.01, 4.4, -2.3], ry: Math.PI / 2, w: 1.0, h: 1.0 },
    { p: [ex + 0.01, 4.4, 2.3], ry: Math.PI / 2, w: 1.0, h: 1.0 },
    { p: [ex + 0.01, 7.0, 0], ry: Math.PI / 2, w: 0.7, h: 0.7 },
    { p: [-ex - 0.01, 4.4, 0], ry: -Math.PI / 2, w: 1.0, h: 1.0 },
  ]
  return (
    <group position={[MX, 0, MZ]}>
      <Box size={[MW + 0.3, STONE_H, MD + 0.3]} position={[0, STONE_H / 2, 0]} mat={m.stone} />
      <Box size={[MW + 0.5, 0.25, MD + 0.5]} position={[0, STONE_H, 0]} mat={m.darkStone} />
      <SnowCap size={[MW + 0.6, 0.18, 0.5]} position={[0, STONE_H + 0.12, MD / 2 + 0.15]} />
      <Box size={[MW, EAVE - STONE_H, MD]} position={[0, (STONE_H + EAVE) / 2, 0]} mat={m.plaster} />
      <Many mat={m.darkWood} items={frame}>
        <boxGeometry />
      </Many>
      {windows.map((w, i) => (
        <group key={i} position={w.p} rotation={[0, w.ry, 0]}>
          <mesh material={m.window}>
            <planeGeometry args={[w.w, w.h]} />
          </mesh>
          <Box size={[0.08, w.h + 0.1, 0.06]} position={[0, 0, 0.03]} mat={m.darkWood} shadow={false} />
          <Box size={[w.w + 0.1, 0.08, 0.06]} position={[0, 0, 0.03]} mat={m.darkWood} shadow={false} />
          <Box size={[w.w + 0.3, 0.1, 0.22]} position={[0, -w.h / 2 - 0.05, 0.08]} mat={m.darkWood} />
          <SnowCap size={[w.w + 0.3, 0.14, 0.24]} position={[0, -w.h / 2, 0.08]} />
        </group>
      ))}
      <Many
        mat={m.redWood}
        items={windows.filter((w) => w.w > 0.8).flatMap((w): Item[] => {
          const c = Math.cos(w.ry)
          const s = Math.sin(w.ry)
          return [-1, 1].map((k): Item => ({ p: [w.p[0] + k * (w.w / 2 + 0.28) * c + s * 0.04, w.p[1], w.p[2] - k * (w.w / 2 + 0.28) * s + c * 0.04], r: [0, w.ry, 0], s: [0.45, w.h + 0.1, 0.06] }))
        })}
      >
        <boxGeometry />
      </Many>
      {/* side door into the lean-to */}
      <group position={[ex + 0.12, 0, 1.0]}>
        <Box size={[0.12, 2.4, 1.4]} position={[0, 1.2, 0]} mat={m.darkWood} />
        <Box size={[0.2, 0.25, 1.8]} position={[0.02, 2.5, 0]} mat={m.darkStone} />
        <Box size={[0.06, 0.08, 1.3]} position={[0.08, 0.6, 0]} mat={m.metal} shadow={false} />
        <Box size={[0.06, 0.08, 1.3]} position={[0.08, 1.8, 0]} mat={m.metal} shadow={false} />
        <Box size={[0.25, 0.32, 0.25]} position={[0.2, 2.1, -1.05]} mat={m.window} shadow={false} />
      </group>
      <GableRoof w={MW} d={MD} y={EAVE} pitch={0.65} overhang={0.3} />
      {/* chimney on the west end */}
      <Box size={[0.9, 3.4, 0.9]} position={[-2.6, 8.2, -1.6]} mat={m.darkStone} />
      <SnowCap size={[1.1, 0.35, 1.1]} position={[-2.6, 9.9, -1.6]} />
      {/* sack hoist out of the east gable */}
      <Box size={[1.6, 0.22, 0.22]} position={[MW / 2 + 0.5, 7.6, 0]} mat={m.darkWood} />
      <SnowCap size={[1.5, 0.12, 0.26]} position={[MW / 2 + 0.6, 7.72, 0]} />
      <Cyl r={0.02} h={2.2} position={[MW / 2 + 1.15, 6.45, 0]} mat={e.rope} seg={4} shadow={false} />
      <mesh position={[MW / 2 + 1.15, 5.3, 0]} material={m.metal}>
        <torusGeometry args={[0.1, 0.025, 4, 10, Math.PI * 1.4]} />
      </mesh>
      <CuboidCollider args={[MW / 2 + 0.2, 4.4, MD / 2 + 0.2]} position={[0, 4.4, 0]} />
    </group>
  )
}

function Waterwheel() {
  const m = useMats()
  const e = useExtra()
  const N = 12
  const paddles = useMemo(
    () =>
      Array.from({ length: N }, (_, k): Item => {
        const a = -Math.PI / 2 + ((k + 0.5) / N) * Math.PI * 2 // offset so the bottom is a gap between paddles
        const r = (DRUM + WR) / 2
        return { p: [Math.cos(a) * r, Math.sin(a) * r, 0], r: [0, 0, a], s: [WR - DRUM, 0.1, WWIDTH] }
      }),
    [],
  )
  const spokes = useMemo(
    () =>
      [-1, 1].flatMap((side) =>
        Array.from({ length: 6 }, (_, k): Item => {
          const a = (k / 6) * Math.PI * 2 + 0.25
          return { p: [Math.cos(a) * WR * 0.5, Math.sin(a) * WR * 0.5, side * (WWIDTH / 2 + 0.03)], r: [0, 0, a], s: [WR - 0.1, 0.14, 0.08] }
        }),
      ),
    [],
  )
  const icicles = useMemo(() => {
    const it: Item[] = []
    for (let i = 0; i < 18; i++) {
      const a = -Math.PI + 0.25 + (i / 17) * (Math.PI - 0.5)
      if (Math.abs(a + Math.PI / 2) < 0.35) continue // keep the bottom gap clear
      const len = 0.25 + rnd(i) * 0.45
      const side = i % 2 ? 1 : -1
      const y = Math.sin(a) * WR - len / 2
      if (WY + y - len / 2 < ICE_Y + 0.05) continue
      it.push({ p: [Math.cos(a) * WR, y, side * (WWIDTH / 2)], r: [Math.PI, 0, 0], s: [1, len, 1] })
    }
    return it
  }, [])
  return (
    <group>
      <group position={[WX, WY, WZ]}>
        <Cyl r={DRUM} h={WWIDTH} rotation={[Math.PI / 2, 0, 0]} mat={m.darkWood} seg={24} />
        <Cyl r={0.42} h={WWIDTH + 0.3} rotation={[Math.PI / 2, 0, 0]} mat={m.wood} seg={10} />
        <Cyl r={0.17} h={2.6} position={[0, 0, 0.05]} rotation={[Math.PI / 2, 0, 0]} mat={m.metal} seg={8} />
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0, 0, s * (WWIDTH / 2)]} material={m.wood} castShadow>
            <torusGeometry args={[WR - 0.05, 0.09, 6, 32]} />
          </mesh>
        ))}
        <Many mat={m.wood} items={paddles}>
          <boxGeometry />
        </Many>
        <Many mat={m.wood} items={spokes}>
          <boxGeometry />
        </Many>
        <Many mat={e.icicle} items={icicles} shadow={false}>
          <coneGeometry args={[0.06, 1, 6]} />
        </Many>
        <SnowCap size={[1.6, 0.3, WWIDTH + 0.2]} position={[0, WR - 0.02, 0]} />
        <SnowCap size={[1.2, 0.22, WWIDTH]} position={[0, DRUM + 0.02, 0]} />
      </group>
      {/* ice frozen up around the base, either side of the bottom gap */}
      {[-1.9, 1.9].map((dx) => (
        <mesh key={dx} position={[WX + dx, ICE_Y, WZ + 0.1]} scale={[1.8, 0.5, 1.9]} material={m.ice}>
          <sphereGeometry args={[0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
      {/* stone pier carrying the outer end of the axle */}
      <Box size={[0.65, 3.2, 0.6]} position={[WX, 1.6, WZ + 1.45]} mat={m.stone} solid />
      <SnowCap size={[0.8, 0.25, 0.75]} position={[WX, 3.2, WZ + 1.45]} />
      {/* colliders: everything above the drum line, and the low paddles either side of the gap */}
      <CuboidCollider args={[WR + 0.05, 2.4, WWIDTH / 2 + 0.05]} position={[WX, 3.3, WZ]} />
      <CuboidCollider args={[1.18, 0.45, WWIDTH / 2 + 0.05]} position={[WX - 1.68, 0.45, WZ]} />
      <CuboidCollider args={[1.18, 0.45, WWIDTH / 2 + 0.05]} position={[WX + 1.68, 0.45, WZ]} />
      {/* wooden flume that once fed the wheel, now dripping icicles */}
      <group position={[-5.6, WY + WR + 0.15, WZ]}>
        <Box size={[7.6, 0.08, 1.0]} mat={m.darkWood} />
        <Box size={[7.6, 0.4, 0.08]} position={[0, 0.2, 0.5]} mat={m.darkWood} />
        <Box size={[7.6, 0.4, 0.08]} position={[0, 0.2, -0.5]} mat={m.darkWood} />
        <SnowCap size={[7.5, 0.35, 0.95]} position={[0, 0.05, 0]} />
        <Many mat={e.icicle} items={Array.from({ length: 7 }, (_, i): Item => ({ p: [-2.8 + i * 0.9 + rnd(i) * 0.3, -0.25, (i % 2 ? 0.45 : -0.45)], r: [Math.PI, 0, 0], s: [1, 0.35 + rnd(i + 5) * 0.4, 1] }))} shadow={false}>
          <coneGeometry args={[0.05, 1, 5]} />
        </Many>
      </group>
      {[-8.4, -5.2].map((x) => (
        <Cyl key={x} r={0.14} h={WY + WR + 0.1} position={[x, (WY + WR + 0.1) / 2, WZ]} mat={m.darkWood} seg={7} solid />
      ))}
    </group>
  )
}

function Race() {
  const m = useMats()
  const kerbs = useMemo(() => {
    const it: Item[] = []
    let i = 0
    for (const side of [-1, 1]) {
      for (let x = -RACE_LEN / 2; x < RACE_LEN / 2; x += 0.85) {
        if (side < 0 && x > MX - MW / 2 - 0.4 && x < MX + MW / 2 + 0.4) continue // mill wall is the bank here
        const s = 0.55 + rnd(i) * 0.25
        it.push({ p: [x + 0.4, 0.1, RACE_Z + side * (RACE_HALF + 0.2)], r: [0, rnd(i + 7) * 0.5, 0], s: [s * 1.3, 0.22 + rnd(i + 3) * 0.08, 0.45] })
        i++
      }
    }
    return it
  }, [])
  return (
    <group>
      <mesh position={[0, 0.01, RACE_Z]} rotation={[-Math.PI / 2, 0, 0]} material={m.water}>
        <planeGeometry args={[RACE_LEN, RACE_HALF * 2]} />
      </mesh>
      <Box size={[RACE_LEN, ICE_Y, RACE_HALF * 2]} position={[0, ICE_Y / 2, RACE_Z]} mat={m.ice} shadow={false} />
      <CuboidCollider args={[RACE_LEN / 2, ICE_Y / 2, RACE_HALF]} position={[0, ICE_Y / 2, RACE_Z]} />
      <Many mat={m.darkStone} items={kerbs}>
        <dodecahedronGeometry args={[0.5, 0]} />
      </Many>
      <SnowCap size={[RACE_LEN, 0.25, 0.7]} position={[0, 0.16, RACE_Z + RACE_HALF + 0.25]} />
      <SnowCap size={[RACE_LEN / 2 - MW / 2 + MX - 0.4, 0.25, 0.7]} position={[(-RACE_LEN / 2 + MX - MW / 2 - 0.4) / 2, 0.16, RACE_Z - RACE_HALF - 0.25]} />
      <SnowCap size={[RACE_LEN / 2 - MW / 2 - MX - 0.4, 0.25, 0.7]} position={[(RACE_LEN / 2 + MX + MW / 2 + 0.4) / 2, 0.16, RACE_Z - RACE_HALF - 0.25]} />
    </group>
  )
}

/** Footbridge arch profile along z (south → north): ramp up, flat top, ramp down. [z, deck y] */
const BRIDGE_PTS: [number, number][] = [[RACE_Z + 2.6, 0], [RACE_Z + 1.1, 0.55], [RACE_Z - 1.1, 0.55], [RACE_Z - 2.6, 0]]
const BRIDGE_SEGS = BRIDGE_PTS.slice(1).map((b, i) => {
  const a = BRIDGE_PTS[i]
  const dz = b[0] - a[0]
  const dy = b[1] - a[1]
  return { cz: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, len: Math.hypot(dz, dy), tilt: Math.atan2(dy, -dz) }
})

function Footbridge() {
  const m = useMats()
  const lightRef = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (lightRef.current) lightRef.current.intensity = 14 + Math.sin(t * 6.1) * 0.7 + Math.sin(t * 11.7) * 0.5
  })
  const planks = useMemo(() => {
    const it: Item[] = []
    BRIDGE_SEGS.forEach((s) => {
      const n = Math.round(s.len / 0.32)
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n - 0.5
        it.push({ p: [BX, s.cy + f * s.len * Math.sin(s.tilt) + 0.04, s.cz - f * s.len * Math.cos(s.tilt)], r: [s.tilt, 0, 0], s: [2.2, 0.08, 0.28] })
      }
    })
    return it
  }, [])
  const posts: Item[] = [-1.05, 1.05].flatMap((dx) => BRIDGE_PTS.map(([z, y]): Item => ({ p: [BX + dx, y + 0.5, z], s: [0.14, 1.0, 0.14] })))
  return (
    <group>
      <Many mat={m.wood} items={planks}>
        <boxGeometry />
      </Many>
      <Many mat={m.darkWood} items={posts}>
        <boxGeometry />
      </Many>
      {BRIDGE_SEGS.map((s, i) => (
        <group key={i} position={[BX, s.cy, s.cz]} rotation={[s.tilt, 0, 0]}>
          {/* side fascia */}
          {[-1.12, 1.12].map((dx) => (
            <Box key={dx} size={[0.1, 0.3, s.len + 0.05]} position={[dx, -0.1, 0]} mat={m.darkWood} />
          ))}
          {/* hand rails with snow */}
          {[-1.05, 1.05].map((dx) => (
            <group key={dx}>
              <Box size={[0.12, 0.1, s.len + 0.1]} position={[dx, 0.98, 0]} mat={m.wood} />
              <SnowCap size={[0.16, 0.1, s.len]} position={[dx, 1.03, 0]} />
            </group>
          ))}
          {/* deck surface collider (smooth ramp) */}
          <CuboidCollider args={[1.1, 0.06, s.len / 2 + 0.02]} position={[0, 0.02, 0]} />
        </group>
      ))}
      {/* railings block the sides */}
      {[-1.12, 1.12].map((dx) => (
        <CuboidCollider key={dx} args={[0.07, 0.8, 2.6]} position={[BX + dx, 0.8, RACE_Z]} />
      ))}
      {/* stone abutments */}
      {[RACE_Z + RACE_HALF + 0.35, RACE_Z - RACE_HALF - 0.35].map((z) => (
        <Box key={z} size={[2.6, 0.4, 0.5]} position={[BX, 0.1, z]} mat={m.stone} />
      ))}
      {/* lantern post at the south end */}
      <group position={[BX + 1.6, 0, RACE_Z + 3.1]}>
        <Cyl r={0.09} rBottom={0.13} h={2.7} position={[0, 1.35, 0]} mat={m.darkWood} seg={7} solid />
        <Box size={[0.6, 0.08, 0.08]} position={[-0.25, 2.6, 0]} mat={m.darkWood} />
        <Cyl r={0.012} h={0.2} position={[-0.45, 2.48, 0]} mat={m.metal} seg={3} shadow={false} />
        <Box size={[0.22, 0.3, 0.22]} position={[-0.45, 2.22, 0]} mat={m.window} shadow={false} />
        <Cyl r={0.02} rBottom={0.17} h={0.1} position={[-0.45, 2.41, 0]} mat={m.metal} seg={6} shadow={false} />
        <SnowCap size={[0.7, 0.12, 0.14]} position={[-0.25, 2.65, 0]} />
        <pointLight ref={lightRef} position={[-0.45, 2.1, 0.3]} color="#ffb870" intensity={14} distance={16} decay={2} />
      </group>
    </group>
  )
}

function LeanTo() {
  const m = useMats()
  const e = useExtra()
  const x0 = MX + MW / 2 // mill east wall
  const x1 = 7.5
  const slope = Math.atan2(3.4 - 2.5, x1 - x0)
  const sacks = useMemo(() => {
    const it: Item[] = []
    const sack = (x: number, y: number, z: number, i: number): Item => ({ p: [x, y, z], r: [0, (rnd(i) - 0.5) * 0.4, (rnd(i + 1) - 0.5) * 0.15], s: [0.8, 0.46, 0.55] })
    let i = 0
    // front stack: two deep, three high
    for (const z of [-4.3, -4.8]) {
      ;[3.7, 4.45, 5.2, 5.95].forEach((x) => it.push(sack(x, 0.23, z, i++)))
      ;[4.1, 4.85, 5.6].forEach((x) => it.push(sack(x, 0.65, z, i++)))
    }
    ;[4.5, 5.25].forEach((x) => it.push(sack(x, 1.05, -4.55, i++)))
    // back stack against the north end
    for (const z of [-6.1, -6.7]) {
      ;[3.75, 4.55].forEach((x) => it.push(sack(x, 0.23, z, i++)))
      it.push(sack(4.15, 0.65, z, i++))
    }
    return it
  }, [])
  return (
    <group>
      {/* sloping roof from the mill wall out to a row of posts */}
      <group position={[(x0 + x1) / 2 + 0.2, 2.95, -4.5]} rotation={[0, 0, -slope]}>
        <Box size={[x1 - x0 + 0.9, 0.14, 6.2]} mat={m.roof} />
        <SnowCap size={[x1 - x0 + 0.9, 0.35, 6.3]} position={[0, 0.06, 0]} />
      </group>
      {[-7.2, -4.5, -1.8].map((z) => (
        <Cyl key={z} r={0.12} h={2.5} position={[x1, 1.25, z]} mat={m.darkWood} seg={7} solid />
      ))}
      <Box size={[0.22, 0.22, 5.8]} position={[x1, 2.45, -4.5]} mat={m.darkWood} />
      <Many mat={e.icicle} items={Array.from({ length: 9 }, (_, i): Item => ({ p: [x1 + 0.55, 2.2, -7.2 + i * 0.68 + rnd(i) * 0.2], r: [Math.PI, 0, 0], s: [1, 0.3 + rnd(i + 2) * 0.35, 1] }))} shadow={false}>
        <coneGeometry args={[0.05, 1, 5]} />
      </Many>
      <Many mat={e.burlap} items={sacks}>
        <sphereGeometry args={[0.5, 10, 7]} />
      </Many>
      <CuboidCollider args={[1.55, 0.65, 0.52]} position={[4.85, 0.65, -4.55]} />
      <CuboidCollider args={[0.95, 0.5, 0.6]} position={[4.15, 0.5, -6.4]} />
      {/* barrel and crate guarding the gap behind the sacks */}
      <Cyl r={0.36} rBottom={0.32} h={0.95} position={[6.85, 0.475, -4.9]} mat={m.wood} seg={12} solid />
      <mesh position={[6.85, 0.75, -4.9]} rotation={[Math.PI / 2, 0, 0]} material={m.metal}>
        <torusGeometry args={[0.37, 0.025, 4, 16]} />
      </mesh>
      <SnowCap size={[0.6, 0.12, 0.6]} position={[6.85, 0.95, -4.9]} />
      <Box size={[0.75, 0.75, 0.75]} position={[6.9, 0.375, -7.05]} rotation={[0, 0.2, 0]} mat={m.wood} solid />
      <Box size={[0.8, 0.08, 0.8]} position={[6.9, 0.77, -7.05]} rotation={[0, 0.2, 0]} mat={m.darkWood} />
    </group>
  )
}

function Millstones() {
  const m = useMats()
  return (
    <group>
      {/* leaning against the west wall */}
      <group position={[MX - MW / 2 - 0.55, 0, -2.2]} rotation={[0, 0, -0.18]}>
        <Cyl r={0.95} h={0.32} position={[0, 0.95, 0]} rotation={[0, 0, Math.PI / 2]} mat={m.stone} seg={20} />
        <Cyl r={0.18} h={0.34} position={[0, 0.95, 0]} rotation={[0, 0, Math.PI / 2]} mat={m.darkStone} seg={10} />
        <SnowCap size={[0.34, 0.12, 0.9]} position={[0, 1.88, 0]} />
      </group>
      <CuboidCollider args={[0.35, 0.95, 0.95]} position={[MX - MW / 2 - 0.4, 0.95, -2.2]} />
      {/* an old one lying flat */}
      <Cyl r={0.85} h={0.26} position={[MX - MW / 2 - 1.6, 0.13, -4.7]} mat={m.stone} seg={20} solid />
      <SnowCap size={[1.5, 0.22, 1.5]} position={[MX - MW / 2 - 1.6, 0.26, -4.7]} />
    </group>
  )
}

function HandCart() {
  const m = useMats()
  const e = useExtra()
  return (
    <group position={CART} rotation={[0, CART_YAW, 0]}>
      <Box size={[1.6, 0.08, 1.0]} position={[0, 0.78, 0]} mat={m.wood} />
      <Box size={[1.6, 0.35, 0.06]} position={[0, 0.98, 0.5]} mat={m.redWood} />
      <Box size={[1.6, 0.35, 0.06]} position={[0, 0.98, -0.5]} mat={m.redWood} />
      <Box size={[0.06, 0.35, 1.0]} position={[0.8, 0.98, 0]} mat={m.redWood} />
      <Box size={[0.06, 0.35, 1.0]} position={[-0.8, 0.98, 0]} mat={m.redWood} />
      <Box size={[1.2, 0.14, 0.14]} position={[0, 0.66, 0]} mat={m.darkWood} />
      {[-1, 1].map((s) => (
        <group key={s} position={[0.1, 0.42, s * 0.6]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh material={m.darkWood} castShadow>
            <torusGeometry args={[0.38, 0.05, 6, 16]} />
          </mesh>
          <Cyl r={0.07} h={0.12} mat={m.metal} seg={8} />
        </group>
      ))}
      {[-1, 1].map((s) => (
        <Box key={s} size={[1.3, 0.07, 0.07]} position={[-1.35, 0.6, s * 0.42]} rotation={[0, 0, -0.18]} mat={m.darkWood} />
      ))}
      <Box size={[0.07, 0.6, 0.07]} position={[0.7, 0.42, 0]} mat={m.darkWood} />
      <mesh position={[-0.45, 1.05, 0]} rotation={[0, 0.2, 0]} scale={[0.6, 0.42, 0.75]} material={e.burlap} castShadow>
        <sphereGeometry args={[0.5, 10, 7]} />
      </mesh>
      <SnowCap size={[0.5, 0.1, 0.7]} position={[-0.45, 1.25, 0]} />
      <CuboidCollider args={[0.82, 0.41, 0.62]} position={[0, 0.41, 0]} />
    </group>
  )
}

function Fence() {
  const m = useMats()
  const { posts, rails } = useMemo(() => {
    const runs: [number, number, number, number][] = [
      [-16, -12, 12, -12],
      [-16, -12, -16, -1],
    ]
    const posts: Item[] = []
    const rails: Item[] = []
    runs.forEach(([ax, az, bx, bz]) => {
      const len = Math.hypot(bx - ax, bz - az)
      const n = Math.round(len / 2.5)
      const yaw = Math.atan2(-(bz - az), bx - ax)
      for (let i = 0; i <= n; i++) posts.push({ p: [ax + ((bx - ax) * i) / n, 0.65, az + ((bz - az) * i) / n], r: [0, rnd(i) * 1, 0] })
      for (let i = 0; i < n; i++) {
        const cx = ax + ((bx - ax) * (i + 0.5)) / n
        const cz = az + ((bz - az) * (i + 0.5)) / n
        ;[0.5, 1.0].forEach((h, k) => rails.push({ p: [cx, h + (rnd(i * 2 + k) - 0.5) * 0.08, cz], r: [0, yaw, (rnd(i + k) - 0.5) * 0.06], s: [len / n + 0.2, 1, 1] }))
      }
    })
    return { posts, rails }
  }, [])
  return (
    <group>
      <Many mat={m.darkWood} items={posts}>
        <cylinderGeometry args={[0.09, 0.11, 1.3, 6]} />
      </Many>
      <Many mat={m.wood} items={rails}>
        <boxGeometry args={[1, 0.1, 0.08]} />
      </Many>
      <Many mat={m.snow} items={posts.map((p): Item => ({ p: [p.p[0], 1.3, p.p[2]] }))}>
        <sphereGeometry args={[0.14, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </Many>
      <CuboidCollider args={[14, 0.65, 0.1]} position={[-2, 0.65, -12]} />
      <CuboidCollider args={[0.1, 0.65, 5.5]} position={[-16, 0.65, -6.5]} />
    </group>
  )
}

function WoodPile() {
  const m = useMats()
  const lay = (z: number, y: number, i: number): Item => ({ p: [(rnd(i) - 0.5) * 0.15, y, z], r: [0, 0, Math.PI / 2] })
  const logs: Item[] = [
    ...[-0.6, -0.2, 0.2, 0.6].map((z, i) => lay(z, 0.2, i)),
    ...[-0.4, 0, 0.4].map((z, i) => lay(z, 0.54, i + 4)),
    ...[-0.2, 0.2].map((z, i) => lay(z, 0.88, i + 7)),
  ]
  return (
    <group position={[-7.8, 0, -7.5]} rotation={[0, 0.3, 0]}>
      <Many mat={m.bark} items={logs}>
        <cylinderGeometry args={[0.2, 0.2, 1.6, 8]} />
      </Many>
      <SnowCap size={[1.7, 0.25, 0.8]} position={[0, 1.05, 0]} />
      <CuboidCollider args={[0.85, 0.55, 0.85]} position={[0, 0.55, 0]} />
    </group>
  )
}

export function Mill() {
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        <Race />
        <MillHouse />
        <Waterwheel />
        <Footbridge />
        <LeanTo />
        <Millstones />
        <HandCart />
        <Fence />
        <WoodPile />
        <Pine position={[-12, 0, -15]} scale={0.65} rot={0.4} />
        <Pine position={[13.5, 0, -12.5]} scale={0.6} rot={1.7} />
        <Pine position={[-17, 0, 8.5]} scale={0.55} rot={2.6} />
        <Pine position={[16, 0, 9]} scale={0.6} rot={0.9} />
        <Pine position={[6, 0, -16.5]} scale={0.7} rot={2.1} />
        <NameSign text="The Old Mill" position={[-6, 0, 15]} width={4.2} />
      </RigidBody>
    </group>
  )
}
