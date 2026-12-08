import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { makeSnowyMaterial, roughen } from '../materials'
import { useGlowTexture } from '../Sky'
import { Box, Cyl, FONT_DISPLAY, GableRoof, type HidingSpot, NameSign, Pine, SnowCap, useMats } from './kit'

type V3 = [number, number, number]

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'waterfall', label: 'Behind the waterfall', x: 0, y: 0.62, z: -11.5 },
  { id: 'boulder-crack', label: 'In the crack between the big boulders', x: 11.8, y: 0, z: -5.8 },
  { id: 'towel-rack', label: 'Under the towel rack', x: -6.8, y: 0, z: 4.2 },
]

let cachedMats: ReturnType<typeof makeSpringMats> | null = null
function makeSpringMats() {
  return {
    rock: makeSnowyMaterial('#7b7e92', { threshold: 0.5 }),
    water: new THREE.MeshStandardMaterial({
      color: '#3cc9c2', emissive: '#1b9aa0', emissiveIntensity: 0.35, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.86,
    }),
    poolFloor: new THREE.MeshStandardMaterial({ color: '#9be6de', roughness: 0.9 }),
    sheet: new THREE.MeshStandardMaterial({
      color: '#c8f4f2', emissive: '#5fc8d0', emissiveIntensity: 0.3, roughness: 0.1, transparent: true, opacity: 0.68,
      side: THREE.DoubleSide, depthWrite: false,
    }),
    foam: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),
    bamboo: new THREE.MeshStandardMaterial({ color: '#b9b46c', roughness: 0.7 }),
    paper: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.1, 0.5), toneMapped: false }),
    steam: new THREE.SpriteMaterial({ color: '#dff3ff', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }),
  }
}
function useSpringMats() {
  return useMemo(() => (cachedMats ??= makeSpringMats()), [])
}

const xf = (p: V3, r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) =>
  new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s))

function Instanced({ geo, mat, list, shadow = true }: { geo: THREE.BufferGeometry; mat: THREE.Material; list: THREE.Matrix4[]; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const im = ref.current!
    list.forEach((m, i) => im.setMatrixAt(i, m))
    im.instanceMatrix.needsUpdate = true
    im.computeBoundingSphere()
  }, [list])
  return <instancedMesh ref={ref} args={[geo, mat, list.length]} castShadow={shadow} receiveShadow />
}

type Rock = { p: V3; s: V3; seed: number; amt?: number; dark?: boolean; col?: V3 }

/** The cliff behind the main pool, the overhanging lip the waterfall pours from, the hollow ledge and the crack boulders. */
const ROCKS: Rock[] = [
  { p: [-4.2, 2.0, -13], s: [2.4, 2.4, 2.6], seed: 1, dark: true },
  { p: [4.3, 2.1, -13.2], s: [2.5, 2.5, 2.7], seed: 2 },
  { p: [0, 1.8, -14.6], s: [2.6, 2.4, 2.2], seed: 3, dark: true },
  { p: [0, 4.6, -11.2], s: [3.6, 0.8, 2.4], seed: 4, amt: 0.25, col: [3.2, 0.55, 2.0] }, // overhanging lip
  { p: [-2.6, 6.0, -13.6], s: [3, 1.8, 2.4], seed: 5 },
  { p: [3, 6.3, -13.8], s: [3.2, 2.0, 2.4], seed: 6, dark: true },
  { p: [0, 6.8, -14.8], s: [2.4, 1.6, 2.0], seed: 7 },
  { p: [-8.6, 1.8, -14], s: [2.6, 2.2, 2.6], seed: 8 },
  { p: [9, 1.6, -13.6], s: [2.6, 2.0, 2.6], seed: 9, dark: true },
  { p: [-7, 4.6, -15], s: [2.4, 1.8, 2.2], seed: 10, dark: true },
  { p: [7.4, 4.4, -15], s: [2.4, 1.8, 2.2], seed: 11 },
  { p: [0, 0.3, -11.55], s: [1.3, 0.32, 0.6], seed: 12, amt: 0.04, col: [1.2, 0.31, 0.5] }, // dry ledge behind the falls
  // the crack: two big boulders with a capstone and a back stone
  { p: [11.5, 1.5, -3.2], s: [2.2, 1.7, 2.0], seed: 13, dark: true },
  { p: [11.8, 1.7, -8.6], s: [2.4, 1.9, 2.2], seed: 14 },
  { p: [12.2, 3.4, -5.9], s: [1.6, 0.8, 2.3], seed: 15, amt: 0.15 },
  { p: [14.2, 1.0, -5.9], s: [1.3, 1.1, 1.6], seed: 16, dark: true },
]

function Rocks() {
  const m = useMats()
  const s = useSpringMats()
  const geos = useMemo(
    () => ROCKS.map((r) => roughen(new THREE.IcosahedronGeometry(1, 3).scale(...r.s), r.amt ?? 0.3, 0.9, r.seed * 1.7)),
    [],
  )
  return (
    <group>
      {ROCKS.map((r, i) => (
        <group key={i} position={r.p}>
          <mesh geometry={geos[i]} material={r.dark ? m.darkStone : s.rock} castShadow receiveShadow />
          <CuboidCollider args={r.col ?? [r.s[0] * 0.8, r.s[1] * 0.8, r.s[2] * 0.8]} />
        </group>
      ))}
    </group>
  )
}

type Pool = { x: number; z: number; r: number; y: number; skip: number[] }
const POOL_A: Pool = { x: 0, z: -5.2, r: 3.6, y: 0.3, skip: [Math.PI, Math.atan2(5, 5.2)] }
const POOL_B: Pool = { x: 5.2, z: -0.2, r: 2.3, y: 0.2, skip: [Math.atan2(5, 5.2) + Math.PI] }
const POOL_C = { x: -7.5, z: -5.5, r: 2.7, h: 1.2 } // raised basin, top terrace

/** Rim stones around the pools: one instanced mesh. */
function RimStones() {
  const s = useSpringMats()
  const geo = useMemo(() => roughen(new THREE.IcosahedronGeometry(1, 1), 0.12, 2.2, 3), [])
  const list = useMemo(() => {
    const out: THREE.Matrix4[] = []
    let k = 0
    const ring = (cx: number, cz: number, r: number, y: number, n: number, size: number, skip: number[]) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        if (skip.some((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.28)) continue
        k++
        const sc = size * (0.8 + ((k * 37) % 10) / 22)
        out.push(xf([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r], [k * 0.7, k * 1.3, 0], [sc * 1.25, sc * 0.7, sc]))
      }
    }
    ring(POOL_A.x, POOL_A.z, POOL_A.r + 0.25, 0.15, 20, 0.55, POOL_A.skip)
    ring(POOL_B.x, POOL_B.z, POOL_B.r + 0.2, 0.12, 14, 0.45, POOL_B.skip)
    ring(POOL_C.x, POOL_C.z, POOL_C.r - 0.15, POOL_C.h + 0.08, 16, 0.38, [0])
    return out
  }, [])
  return <Instanced geo={geo} mat={s.rock} list={list} />
}

function Pools() {
  const m = useMats()
  const s = useSpringMats()
  const flat: V3 = [-Math.PI / 2, 0, 0]
  return (
    <group>
      {[POOL_A, POOL_B].map((p) => (
        <group key={p.x} position={[p.x, 0, p.z]}>
          <mesh position={[0, 0.02, 0]} rotation={flat} material={s.poolFloor} receiveShadow>
            <circleGeometry args={[p.r + 0.15, 28]} />
          </mesh>
          <mesh position={[0, p.y, 0]} rotation={flat} material={s.water}>
            <circleGeometry args={[p.r, 28]} />
          </mesh>
        </group>
      ))}
      {/* raised top terrace: stone basin with its own water */}
      <group position={[POOL_C.x, 0, POOL_C.z]}>
        <Cyl r={POOL_C.r} rBottom={POOL_C.r + 0.3} h={POOL_C.h} position={[0, POOL_C.h / 2, 0]} mat={m.stone} seg={20} />
        <mesh position={[0, POOL_C.h + 0.02, 0]} rotation={flat} material={s.water}>
          <circleGeometry args={[POOL_C.r - 0.25, 24]} />
        </mesh>
        <CylinderCollider args={[POOL_C.h / 2, POOL_C.r + 0.1]} position={[0, POOL_C.h / 2, 0]} />
      </group>
      {/* spill from the top terrace into the main pool, and a runnel from the main pool to the lower one */}
      <Box size={[1.64, 0.05, 0.8]} position={[-4.1, 0.73, -5.5]} rotation={[0, 0, -0.545]} mat={s.water} shadow={false} />
      <Box size={[2.4, 0.06, 0.7]} position={[3.07, 0.2, -2.25]} rotation={[0, -0.766, 0]} mat={s.water} shadow={false} />
    </group>
  )
}

/** Water sheet with foam streaks sliding down and foam blobs bobbing at its foot. */
function Waterfall() {
  const m = useMats()
  const s = useSpringMats()
  const streaks = useRef<THREE.Group>(null)
  const splash = useRef<THREE.Group>(null)
  const TOP = 5.1
  const BOT = 0.3
  const Z = -8.6
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    streaks.current!.children.forEach((c, i) => {
      const p = (t * 0.9 + i * 0.37) % 1
      c.position.y = TOP - 0.6 - p * (TOP - BOT - 1.2)
      c.scale.y = 0.6 + p * 0.8
    })
    splash.current!.children.forEach((c, i) => {
      c.scale.setScalar(0.85 + 0.25 * Math.sin(t * 6 + i * 2.1))
    })
  })
  return (
    <group>
      <Box size={[1.8, 0.08, 3.2]} position={[0, 5.45, -10.4]} rotation={[0.2, 0, 0]} mat={s.water} shadow={false} />
      <mesh position={[0, (TOP + BOT) / 2, Z]} material={s.sheet}>
        <planeGeometry args={[1.9, TOP - BOT]} />
      </mesh>
      <group ref={streaks}>
        {Array.from({ length: 8 }, (_, i) => (
          <mesh key={i} position={[-0.8 + i * 0.23, 3, Z + 0.03]} material={s.foam}>
            <planeGeometry args={[0.1 + (i % 3) * 0.04, 1.2]} />
          </mesh>
        ))}
      </group>
      <group ref={splash} position={[0, BOT, Z + 0.25]}>
        {[-0.6, 0, 0.6].map((x, i) => (
          <mesh key={x} position={[x, 0.05, i === 1 ? 0.15 : 0]} material={m.snow} scale={[1, 0.6, 1]}>
            <sphereGeometry args={[0.38, 10, 6]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** Soft steam drifting up off the pools. */
function Steam() {
  const s = useSpringMats()
  const glow = useGlowTexture()
  const mat = useMemo(() => {
    s.steam.map = glow
    return s.steam
  }, [s, glow])
  const seeds = useMemo(() => {
    const out: { x: number; z: number; y: number; ph: number; sp: number }[] = []
    const add = (cx: number, cz: number, r: number, y: number, n: number) => {
      for (let i = 0; i < n; i++) {
        const a = i * 2.4
        const d = r * (0.25 + ((i * 7) % 5) / 7)
        out.push({ x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, y, ph: (i * 0.618) % 1, sp: 0.12 + (i % 3) * 0.03 })
      }
    }
    add(POOL_A.x, POOL_A.z, POOL_A.r, POOL_A.y, 7)
    add(POOL_B.x, POOL_B.z, POOL_B.r, POOL_B.y, 4)
    add(POOL_C.x, POOL_C.z, POOL_C.r - 0.4, POOL_C.h, 3)
    return out
  }, [])
  const refs = useRef<(THREE.Sprite | null)[]>([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    refs.current.forEach((sp, i) => {
      if (!sp) return
      const k = seeds[i]
      const p = (t * k.sp + k.ph) % 1
      sp.position.set(k.x + Math.sin(t * 0.5 + i) * 0.4 * p, k.y + 0.3 + p * 3.2, k.z + Math.cos(t * 0.4 + i) * 0.3 * p)
      sp.scale.setScalar((1.4 + p * 2.8) * Math.sin(Math.PI * p))
    })
  })
  return (
    <group>
      {seeds.map((_, i) => (
        <sprite key={i} ref={(el) => { refs.current[i] = el }} material={mat} />
      ))}
    </group>
  )
}

function ChangingHut({ position }: { position: V3 }) {
  const m = useMats()
  const glow = useGlowTexture()
  return (
    <group position={position}>
      <Box size={[3.8, 0.3, 3.2]} position={[0, 0.15, 0]} mat={m.darkStone} />
      <Box size={[3.6, 2.5, 3]} position={[0, 1.55, 0]} mat={m.wood} solid />
      {[-1.75, 1.75].flatMap((x) => [-1.45, 1.45].map((z) => (
        <Box key={`${x}${z}`} size={[0.2, 2.55, 0.2]} position={[x, 1.55, z]} mat={m.darkWood} />
      )))}
      <GableRoof w={3.6} d={3} y={2.8} pitch={0.6} overhang={0.45} />
      <Box size={[1.0, 2.0, 0.1]} position={[-0.7, 1.3, 1.53]} mat={m.redWood} />
      <Cyl r={0.05} h={0.05} position={[-0.35, 1.3, 1.6]} rotation={[Math.PI / 2, 0, 0]} mat={m.brass} seg={8} shadow={false} />
      <mesh position={[0.85, 1.75, 1.52]} material={m.window}>
        <planeGeometry args={[0.8, 0.7]} />
      </mesh>
      <Box size={[0.06, 0.78, 0.06]} position={[0.85, 1.75, 1.55]} mat={m.darkWood} shadow={false} />
      <Box size={[0.88, 0.06, 0.06]} position={[0.85, 1.75, 1.55]} mat={m.darkWood} shadow={false} />
      <sprite position={[0.85, 1.75, 1.9]} scale={2.2}>
        <spriteMaterial map={glow} color="#ffb867" transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <Box size={[1.5, 0.4, 0.08]} position={[0, 2.55, 1.54]} mat={m.darkWood} />
      <Text font={FONT_DISPLAY} fontSize={0.2} color="#f3ead6" position={[0, 2.55, 1.59]} anchorY="middle">
        Changing
      </Text>
    </group>
  )
}

function BambooFence({ x0, x1, z }: { x0: number; x1: number; z: number }) {
  const m = useMats()
  const s = useSpringMats()
  const geo = useMemo(() => new THREE.CylinderGeometry(0.075, 0.08, 1, 7), [])
  const list = useMemo(() => {
    const n = Math.round((x1 - x0) / 0.2)
    return Array.from({ length: n + 1 }, (_, i) => {
      const h = 2.0 + ((i * 13) % 7) * 0.05
      return xf([x0 + i * 0.2, h / 2, z], [0, 0, 0], [1, h, 1])
    })
  }, [x0, x1, z])
  const len = x1 - x0
  const cx = (x0 + x1) / 2
  return (
    <group>
      <Instanced geo={geo} mat={s.bamboo} list={list} />
      {[0.55, 1.65].map((y) => (
        <Box key={y} size={[len + 0.2, 0.1, 0.1]} position={[cx, y, z + 0.11]} mat={m.darkWood} />
      ))}
      <SnowCap size={[len + 0.3, 0.16, 0.3]} position={[cx, 2.28, z]} />
      <CuboidCollider args={[len / 2 + 0.1, 1.15, 0.18]} position={[cx, 1.15, z]} />
    </group>
  )
}

function TowelRack({ position }: { position: V3 }) {
  const m = useMats()
  const along: V3 = [0, 0, Math.PI / 2]
  return (
    <group position={position}>
      {[-1.1, 1.1].map((x) => (
        <group key={x}>
          <Cyl r={0.06} h={1.75} position={[x, 0.875, 0]} mat={m.darkWood} seg={6} />
          <Box size={[0.12, 0.08, 0.6]} position={[x, 0.04, 0]} mat={m.darkWood} />
          <SnowCap size={[0.18, 0.08, 0.18]} position={[x, 1.75, 0]} />
          <CylinderCollider args={[0.875, 0.08]} position={[x, 0.875, 0]} />
        </group>
      ))}
      <Cyl r={0.04} h={2.3} position={[0, 1.62, 0]} rotation={along} mat={m.wood} seg={6} />
      <Cyl r={0.035} h={2.3} position={[0, 0.95, 0]} rotation={along} mat={m.wood} seg={6} />
      <Box size={[0.55, 0.6, 0.1]} position={[-0.6, 1.33, 0]} mat={m.fabricRed} />
      <Box size={[0.5, 0.55, 0.1]} position={[0.05, 1.35, 0]} mat={m.plaster} />
      <Box size={[0.5, 0.6, 0.1]} position={[0.65, 1.33, 0]} mat={m.fabricGreen} />
    </group>
  )
}

function Lantern({ position }: { position: V3 }) {
  const m = useMats()
  const s = useSpringMats()
  const glow = useGlowTexture()
  return (
    <group position={position}>
      <Cyl r={0.07} rBottom={0.1} h={2.7} position={[0, 1.35, 0]} mat={m.darkWood} seg={6} />
      <Box size={[0.7, 0.08, 0.08]} position={[0.3, 2.6, 0]} mat={m.darkWood} />
      <Cyl r={0.2} h={0.42} position={[0.55, 2.25, 0]} mat={s.paper} seg={10} shadow={false} />
      <SnowCap size={[0.36, 0.12, 0.36]} position={[0.55, 2.48, 0]} />
      <sprite position={[0.55, 2.25, 0]} scale={2}>
        <spriteMaterial map={glow} color="#ffa860" transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <CylinderCollider args={[1.35, 0.12]} position={[0, 1.35, 0]} />
    </group>
  )
}

export function HotSprings() {
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        <Rocks />
        <RimStones />
        <Pools />
        <Waterfall />
        <Steam />
        <ChangingHut position={[-12, 0, 3.5]} />
        <BambooFence x0={-15} x1={-9.6} z={-1.6} />
        <TowelRack position={[-6.8, 0, 4.2]} />
        <Lantern position={[-4.6, 0, 0.8]} />
        <Lantern position={[2.4, 0, 2.8]} />
        <Lantern position={[8.8, 0, 1.6]} />
        <Lantern position={[-5.6, 0, -10.0]} />
        <Pine position={[-16, 0, -8]} scale={0.65} />
        <Pine position={[16.5, 0, -2]} scale={0.6} rot={1.1} />
        <Pine position={[15, 0, 8]} scale={0.55} rot={2.4} />
        <Pine position={[-16.5, 0, 9]} scale={0.6} rot={0.4} />
        <NameSign text="Hot Springs" position={[6, 0, 15]} width={4} />
      </RigidBody>
      <pointLight position={[0, 3, -1]} color="#ffc48a" intensity={25} distance={16} decay={2} />
    </group>
  )
}
