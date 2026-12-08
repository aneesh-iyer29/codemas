import { useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { Instance, Instances, Text } from '@react-three/drei'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { Box, Cyl, FONT_BODY, GableRoof, NameSign, Pine, SnowCap, type HidingSpot, useMats } from './kit'

type V3 = [number, number, number]
type Item = { p: V3; r?: V3; s?: V3 | number }

/** Lake centre (x, z) and radius. The ice is a thin disc lying on the flattened ground. */
const LC: [number, number] = [3, -3]
const LR = 12.5
const ICE_Y = 0.06
/** Warming hut: centre, width (x), depth (z), wall height. Door faces +Z. */
const HUT: V3 = [-13, 0, 0]
const HW = 5
const HD = 4
const HH = 3.4
const WT = 0.2
/** Ice-fishing hole. */
const FISH: V3 = [8.6, ICE_Y, -7]
/** Skate rack on the shore east of the hut, facing +Z. */
const RACK: V3 = [-9.6, 0, 4.5]

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'fishing-hole', label: 'Beside the ice-fishing hole, next to the bucket', x: FISH[0] - 0.6, y: ICE_Y, z: FISH[2] - 1.3 },
  { id: 'hut-bench', label: "Under the warming hut's bench", x: HUT[0] - 0.9, y: 0.1, z: HUT[2] - 1.38 },
  { id: 'skate-rack', label: 'Behind the rack of skates by the warming hut', x: RACK[0], y: 0, z: RACK[2] - 0.65 },
]

let extra: ReturnType<typeof makeExtra> | null = null
function makeExtra() {
  return {
    cone: new THREE.MeshStandardMaterial({ color: '#e8742a', roughness: 0.7 }),
    board: new THREE.MeshStandardMaterial({ color: '#f2efe6', roughness: 0.8 }),
    hole: new THREE.MeshStandardMaterial({ color: '#16404f', roughness: 0.05, metalness: 0.3 }),
    reed: new THREE.MeshStandardMaterial({ color: '#a08d58', roughness: 1 }),
    cattail: new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 1 }),
    crack: new THREE.MeshBasicMaterial({ color: '#eef8ff', transparent: true, opacity: 0.6 }),
    smoke: new THREE.MeshStandardMaterial({ color: '#e3e7ee', roughness: 1, transparent: true, opacity: 0.5, depthWrite: false }),
    boot: new THREE.MeshStandardMaterial({ color: '#f4efe4', roughness: 0.7 }),
    carrot: new THREE.MeshStandardMaterial({ color: '#f08a24', roughness: 0.7 }),
    coal: new THREE.MeshStandardMaterial({ color: '#222228', roughness: 0.9 }),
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

/** A rand in [0,1) that is stable across reloads. */
const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

function OutdoorBench({ position, yaw }: { position: V3; yaw: number }) {
  const m = useMats()
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <Box size={[1.9, 0.08, 0.5]} position={[0, 0.5, 0]} mat={m.wood} />
      <Box size={[1.9, 0.4, 0.06]} position={[0, 0.88, -0.24]} rotation={[-0.12, 0, 0]} mat={m.wood} />
      {[-0.8, 0.8].map((x) => (
        <Box key={x} size={[0.08, 0.5, 0.5]} position={[x, 0.25, 0]} mat={m.darkWood} />
      ))}
      <SnowCap size={[1.8, 0.14, 0.42]} position={[0, 0.54, 0.02]} />
      <SnowCap size={[1.8, 0.12, 0.12]} position={[0, 1.08, -0.26]} />
      <CuboidCollider args={[0.95, 0.55, 0.3]} position={[0, 0.55, 0]} />
    </group>
  )
}

function Smoke({ position }: { position: V3 }) {
  const e = useExtra()
  const puffs = useRef<(THREE.Mesh | null)[]>([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    puffs.current.forEach((p, i) => {
      if (!p) return
      const k = (t * 0.25 + i / 3) % 1
      p.position.set(Math.sin(t * 0.7 + i) * 0.15 + k * 0.4, k * 2.2, 0)
      p.scale.setScalar(0.15 + k * 0.45)
    })
  })
  return (
    <group position={position}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(el) => { puffs.current[i] = el }} material={e.smoke}>
          <sphereGeometry args={[1, 8, 6]} />
        </mesh>
      ))}
    </group>
  )
}

function WarmingHut() {
  const m = useMats()
  const fz = HD / 2 - WT / 2
  const sideW = (HW - 2.4) / 2
  const lightRef = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (lightRef.current) lightRef.current.intensity = 16 + Math.sin(t * 7.3) * 0.8 + Math.sin(t * 13.1) * 0.6
  })
  return (
    <group position={HUT}>
      {/* plank floor */}
      <Box size={[HW - 0.1, 0.1, HD - 0.1]} position={[0, 0.05, 0]} mat={m.darkWood} solid />
      {/* walls, with a 2.4 m door gap in the front */}
      <Box size={[HW, HH, WT]} position={[0, HH / 2, -HD / 2 + WT / 2]} mat={m.redWood} solid />
      <Box size={[WT, HH, HD]} position={[-HW / 2 + WT / 2, HH / 2, 0]} mat={m.redWood} solid />
      <Box size={[WT, HH, HD]} position={[HW / 2 - WT / 2, HH / 2, 0]} mat={m.redWood} solid />
      <Box size={[sideW, HH, WT]} position={[-HW / 2 + sideW / 2, HH / 2, fz]} mat={m.redWood} solid />
      <Box size={[sideW, HH, WT]} position={[HW / 2 - sideW / 2, HH / 2, fz]} mat={m.redWood} solid />
      <Box size={[2.4, HH - 2.8, WT]} position={[0, 2.8 + (HH - 2.8) / 2, fz]} mat={m.redWood} solid />
      {/* white corner and door trim */}
      <Many
        mat={m.plaster}
        items={[
          ...[-1, 1].flatMap((sx) => [-1, 1].map((sz): Item => ({ p: [sx * (HW / 2), HH / 2, sz * (HD / 2)], s: [0.26, HH, 0.26] }))),
          { p: [-1.25, 1.4, HD / 2 + 0.02], s: [0.14, 2.8, 0.1] },
          { p: [1.25, 1.4, HD / 2 + 0.02], s: [0.14, 2.8, 0.1] },
          { p: [0, 2.85, HD / 2 + 0.02], s: [2.64, 0.14, 0.1] },
        ]}
      >
        <boxGeometry />
      </Many>
      {/* double doors swung open against the front */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 1.88, 1.35, HD / 2 + 0.07]}>
          <Box size={[1.0, 2.6, 0.07]} mat={m.darkWood} />
          <Box size={[0.9, 0.08, 0.04]} position={[0, 0.8, 0.05]} mat={m.metal} shadow={false} />
          <Box size={[0.9, 0.08, 0.04]} position={[0, -0.8, 0.05]} mat={m.metal} shadow={false} />
        </group>
      ))}
      {/* name board and wreath over the door */}
      <Box size={[2.0, 0.42, 0.06]} position={[0, 3.15, HD / 2 + 0.04]} mat={m.wood} />
      <Text font={FONT_BODY} fontSize={0.2} color="#3a2414" position={[0, 3.15, HD / 2 + 0.08]} anchorY="middle">
        WARMING HUT
      </Text>
      <mesh position={[-1.7, 2.55, HD / 2 + 0.12]} material={m.fabricGreen}>
        <torusGeometry args={[0.24, 0.08, 6, 16]} />
      </mesh>
      {/* side windows, glowing inside and out */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (HW / 2), 1.85, 0]} rotation={[0, (s * Math.PI) / 2, 0]}>
          <mesh position={[0, 0, 0.02]} material={m.window}>
            <planeGeometry args={[1.1, 0.85]} />
          </mesh>
          <mesh position={[0, 0, -WT - 0.02]} rotation={[0, Math.PI, 0]} material={m.window}>
            <planeGeometry args={[1.1, 0.85]} />
          </mesh>
          <Box size={[0.08, 0.95, 0.06]} position={[0, 0, 0.05]} mat={m.plaster} shadow={false} />
          <Box size={[1.2, 0.08, 0.06]} position={[0, 0, 0.05]} mat={m.plaster} shadow={false} />
          <Box size={[1.3, 0.08, 0.2]} position={[0, -0.5, 0.1]} mat={m.plaster} />
          <SnowCap size={[1.3, 0.14, 0.24]} position={[0, -0.46, 0.12]} />
        </group>
      ))}
      <GableRoof w={HW} d={HD} y={HH} pitch={0.6} overhang={0.5} />
      {/* high bench along the back wall (seat at 1 m so there's room beneath) */}
      <group position={[-0.9, 0, -HD / 2 + WT + 0.4]}>
        <Box size={[2.8, 0.08, 0.8]} position={[0, 0.96, 0]} mat={m.wood} />
        <Many mat={m.darkWood} items={[-1.3, 1.3].flatMap((x) => [-0.35, 0.35].map((z): Item => ({ p: [x, 0.51, z], s: [0.09, 0.82, 0.09] })))}>
          <boxGeometry />
        </Many>
        <Box size={[2.6, 0.5, 0.06]} position={[0, 1.45, -0.37]} mat={m.wood} />
        <Box size={[0.9, 0.1, 0.6]} position={[-0.7, 1.05, 0]} mat={m.fabricRed} />
        <Box size={[0.6, 0.16, 0.5]} position={[0.75, 1.08, 0.05]} mat={m.fabricGreen} />
        <CuboidCollider args={[1.4, 0.05, 0.4]} position={[0, 0.96, 0]} />
      </group>
      {/* pot-belly stove with a pipe up through the roof */}
      <group position={[1.5, 0, -1.3]}>
        <Box size={[0.7, 0.7, 0.6]} position={[0, 0.55, 0]} mat={m.metal} solid />
        <Box size={[0.8, 0.06, 0.7]} position={[0, 0.93, 0]} mat={m.metal} />
        <mesh position={[0, 0.5, 0.31]} material={m.window}>
          <planeGeometry args={[0.34, 0.22]} />
        </mesh>
        <Cyl r={0.09} h={4.0} position={[0, 2.95, -0.05]} mat={m.metal} seg={8} />
        <Cyl r={0.16} h={0.12} position={[0, 4.98, -0.05]} mat={m.metal} seg={8} />
        <Cyl r={0.12} rBottom={0.14} h={0.18} position={[-0.18, 1.05, 0.1]} mat={m.brass} seg={10} />
        <Smoke position={[0, 5.2, -0.05]} />
      </group>
      {/* log basket by the door */}
      <group position={[1.85, 0.1, 1.25]}>
        <Box size={[0.6, 0.3, 0.5]} position={[0, 0.15, 0]} mat={m.darkWood} />
        <Many mat={m.bark} items={[[-0.12, 0.34, -0.1], [0.12, 0.34, -0.1], [0, 0.34, 0.12]].map((p): Item => ({ p: p as V3, r: [0, 0, Math.PI / 2] }))}>
          <cylinderGeometry args={[0.08, 0.08, 0.6, 7]} />
        </Many>
      </group>
      {/* hanging lantern + the POI's one light */}
      <group position={[0, 2.75, 0]}>
        <Cyl r={0.015} h={0.9} position={[0, 0.5, 0]} mat={m.metal} seg={4} shadow={false} />
        <Box size={[0.22, 0.3, 0.22]} mat={m.window} shadow={false} />
        <Cyl r={0.02} rBottom={0.17} h={0.12} position={[0, 0.2, 0]} mat={m.brass} seg={8} shadow={false} />
      </group>
      <pointLight ref={lightRef} position={[0, 2.4, 0.6]} color="#ffb870" intensity={16} distance={12} decay={2} />
      {/* wall lantern outside the door */}
      <group position={[-1.75, 2.0, HD / 2 + 0.18]}>
        <Box size={[0.06, 0.06, 0.3]} position={[0, 0.25, -0.1]} mat={m.metal} shadow={false} />
        <Box size={[0.16, 0.22, 0.16]} mat={m.window} shadow={false} />
        <Cyl r={0.02} rBottom={0.13} h={0.08} position={[0, 0.15, 0]} mat={m.metal} seg={6} shadow={false} />
      </group>
      {/* drifts against the walls */}
      <SnowCap size={[2.4, 0.7, 1.4]} position={[-HW / 2 - 0.3, 0, -1]} />
      <SnowCap size={[HW + 0.6, 0.6, 1.2]} position={[0, 0, -HD / 2 - 0.4]} />
    </group>
  )
}

function SkateRack() {
  const m = useMats()
  const e = useExtra()
  const pegs = [-0.72, -0.36, 0, 0.36, 0.72]
  return (
    <group position={RACK}>
      {[-0.95, 0.95].map((x) => (
        <Box key={x} size={[0.12, 1.45, 0.12]} position={[x, 0.72, 0]} mat={m.darkWood} />
      ))}
      <Box size={[2.1, 1.15, 0.06]} position={[0, 0.72, -0.08]} mat={m.wood} />
      <Box size={[2.1, 0.1, 0.12]} position={[0, 1.3, 0.02]} mat={m.darkWood} />
      <SnowCap size={[2.2, 0.14, 0.28]} position={[0, 1.36, 0]} />
      <Many mat={e.boot} items={pegs.flatMap((x, i) => [-0.07, 0.07].map((dx, j): Item => ({ p: [x + dx, 0.95 - (i % 2) * 0.35, 0.12], r: [0.1 * (j ? 1 : -1), 0, 0] })))}>
        <boxGeometry args={[0.1, 0.24, 0.22]} />
      </Many>
      <Many mat={m.metal} items={pegs.flatMap((x, i) => [-0.07, 0.07].map((dx): Item => ({ p: [x + dx, 0.81 - (i % 2) * 0.35, 0.14] })))} shadow={false}>
        <boxGeometry args={[0.02, 0.03, 0.3]} />
      </Many>
      <CuboidCollider args={[1.05, 0.72, 0.15]} position={[0, 0.72, 0]} />
    </group>
  )
}

function FishingCamp() {
  const m = useMats()
  const e = useExtra()
  return (
    <group position={FISH}>
      {/* the hole, with a slushy rim and chunks of cut ice */}
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} material={e.hole}>
        <circleGeometry args={[0.5, 20]} />
      </mesh>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.5]} material={m.snow}>
        <torusGeometry args={[0.56, 0.1, 6, 20]} />
      </mesh>
      <Many
        mat={m.ice}
        items={[0.4, 1.6, 2.5, 3.9, 5.1].map((a, i): Item => ({ p: [Math.cos(a) * 0.95, 0.08, Math.sin(a) * 0.95], r: [0, a, 0.2 * (i % 2)], s: 0.16 + rnd(i) * 0.08 }))}
      >
        <boxGeometry />
      </Many>
      {/* stool */}
      <group position={[1.0, 0, 0.35]}>
        <Cyl r={0.22} h={0.06} position={[0, 0.45, 0]} mat={m.wood} seg={10} />
        <Many mat={m.darkWood} items={[0, 2.1, 4.2].map((a): Item => ({ p: [Math.cos(a) * 0.13, 0.21, Math.sin(a) * 0.13], r: [Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15] }))}>
          <cylinderGeometry args={[0.025, 0.025, 0.44, 5]} />
        </Many>
        <CylinderCollider args={[0.24, 0.24]} position={[0, 0.24, 0]} />
      </group>
      {/* bucket */}
      <group position={[-0.4, 0, -0.65]}>
        <Cyl r={0.2} rBottom={0.16} h={0.36} position={[0, 0.18, 0]} mat={m.metal} seg={12} solid />
        <mesh position={[0, 0.34, 0]} rotation={[-Math.PI / 2, 0, 0]} material={m.water}>
          <circleGeometry args={[0.18, 12]} />
        </mesh>
        <mesh position={[0, 0.36, 0]} rotation={[0, 0.4, 0]} material={m.metal}>
          <torusGeometry args={[0.19, 0.01, 4, 12, Math.PI]} />
        </mesh>
      </group>
      {/* rod resting on a forked stand, line dipping into the hole */}
      <Cyl r={0.03} h={0.6} position={[0.75, 0.3, -0.35]} mat={m.darkWood} seg={5} />
      <Cyl r={0.015} rBottom={0.03} h={1.7} position={[0.3, 0.68, -0.15]} rotation={[0, 0, 1.05]} mat={m.darkWood} seg={5} shadow={false} />
      <Cyl r={0.005} h={1.1} position={[-0.43, 0.55, -0.15]} mat={m.metal} seg={3} shadow={false} />
      {/* tackle box */}
      <group position={[1.15, 0, -0.55]} rotation={[0, 0.4, 0]}>
        <Box size={[0.36, 0.17, 0.22]} position={[0, 0.085, 0]} mat={m.fabricGreen} />
        <Box size={[0.38, 0.04, 0.24]} position={[0, 0.18, 0]} mat={m.fabricGreen} />
        <Box size={[0.06, 0.04, 0.02]} position={[0, 0.13, 0.12]} mat={m.brass} shadow={false} />
      </group>
      {/* canvas windbreak shelters the camp from the north */}
      <group position={[0, 0, -1.85]}>
        {[-1.5, 0, 1.5].map((x) => (
          <Cyl key={x} r={0.05} h={1.5} position={[x, 0.75, 0]} mat={m.darkWood} seg={6} />
        ))}
        <Box size={[3.0, 1.1, 0.04]} position={[0, 0.8, 0]} mat={m.fabricRed} />
        <SnowCap size={[3.1, 0.12, 0.16]} position={[0, 1.35, 0]} />
        <CuboidCollider args={[1.55, 0.75, 0.06]} position={[0, 0.75, 0]} />
      </group>
      <SnowCap size={[3.4, 0.4, 0.9]} position={[0, 0, -2.2]} />
    </group>
  )
}

function Rink() {
  const m = useMats()
  const e = useExtra()
  // boards: x ∈ [-5, 3], z ∈ [-10, -4], entrance gap toward +Z
  const H = 0.5
  const runs: { c: [number, number]; len: number; alongX: boolean }[] = [
    { c: [-1, -10], len: 8, alongX: true },
    { c: [-5, -7], len: 6, alongX: false },
    { c: [3, -7], len: 6, alongX: false },
    { c: [-3.6, -4], len: 2.8, alongX: true },
    { c: [1.6, -4], len: 2.8, alongX: true },
  ]
  return (
    <group position={[0, ICE_Y, 0]}>
      <Many mat={e.board} items={runs.map((r): Item => ({ p: [r.c[0], H / 2, r.c[1]], s: r.alongX ? [r.len, H, 0.1] : [0.1, H, r.len] }))}>
        <boxGeometry />
      </Many>
      <Many mat={m.fabricRed} items={runs.map((r): Item => ({ p: [r.c[0], H + 0.04, r.c[1]], s: r.alongX ? [r.len + 0.04, 0.08, 0.16] : [0.16, 0.08, r.len + 0.04] }))}>
        <boxGeometry />
      </Many>
      <Many mat={m.snow} items={runs.map((r): Item => ({ p: [r.c[0], H + 0.08, r.c[1]], s: r.alongX ? [r.len, 0.12, 0.2] : [0.2, 0.12, r.len] }))}>
        <sphereGeometry args={[0.5, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </Many>
      <Many mat={m.darkWood} items={[[-5, -10], [3, -10], [-5, -4], [3, -4], [-2.2, -4], [0.2, -4]].map(([x, z]): Item => ({ p: [x, 0.35, z] }))}>
        <boxGeometry args={[0.16, 0.7, 0.16]} />
      </Many>
      {runs.map((r, i) => (
        <CuboidCollider key={i} args={r.alongX ? [r.len / 2, 0.45, 0.08] : [0.08, 0.45, r.len / 2]} position={[r.c[0], 0.45, r.c[1]]} />
      ))}
      {/* cones */}
      <Many mat={e.cone} items={[[-3.6, -7.2], [-1, -8.6], [1.6, -6.8], [-1, -5.6]].map(([x, z]): Item => ({ p: [x, 0.25, z] }))}>
        <coneGeometry args={[0.16, 0.45, 10]} />
      </Many>
      <Many mat={e.cone} items={[[-3.6, -7.2], [-1, -8.6], [1.6, -6.8], [-1, -5.6]].map(([x, z]): Item => ({ p: [x, 0.02, z] }))}>
        <boxGeometry args={[0.34, 0.04, 0.34]} />
      </Many>
      {/* skate scratches */}
      <mesh position={[-1, 0.004, -7]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.5, 1, 1]} material={e.crack}>
        <ringGeometry args={[1.6, 1.64, 40]} />
      </mesh>
      <mesh position={[-1, 0.004, -7]} rotation={[-Math.PI / 2, 0, 0.3]} scale={[1.2, 0.8, 1]} material={e.crack}>
        <ringGeometry args={[1.9, 1.93, 40]} />
      </mesh>
      {/* lamp post at the rink corner */}
      <group position={[3.5, 0, -3.4]}>
        <Cyl r={0.08} rBottom={0.12} h={3} position={[0, 1.5, 0]} mat={m.metal} seg={8} solid />
        <Box size={[0.3, 0.38, 0.3]} position={[0, 3.15, 0]} mat={m.window} shadow={false} />
        <Cyl r={0.02} rBottom={0.26} h={0.16} position={[0, 3.42, 0]} mat={m.metal} seg={8} />
        <SnowCap size={[0.5, 0.14, 0.5]} position={[0, 3.48, 0]} />
      </group>
    </group>
  )
}

function Shore() {
  const m = useMats()
  const e = useExtra()
  const { lumps, reeds, tails, rocks } = useMemo(() => {
    const lumps: Item[] = []
    const reeds: Item[] = []
    const tails: Item[] = []
    const rocks: Item[] = []
    const at = (a: number, r: number, y = 0): V3 => [LC[0] + Math.sin(a) * r, y, LC[1] + Math.cos(a) * r]
    const open = (a: number) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.5 // keep the +Z approach clear
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2
      if (open(a)) continue
      const s = 1.6 + rnd(i) * 1.4
      lumps.push({ p: at(a, LR + 0.6 + rnd(i + 9) * 0.5), r: [0, -a, 0], s: [s * 1.5, 0.5 + rnd(i + 3) * 0.5, s] })
    }
    ;[2.2, 2.9, -2.4, 1.3, -0.9].forEach((base, c) => {
      for (let k = 0; k < 7; k++) {
        const a = base + (rnd(c * 10 + k) - 0.5) * 0.16
        const r = LR + 0.2 + rnd(c * 20 + k) * 0.9
        const h = 0.9 + rnd(c * 30 + k) * 0.7
        const tilt: V3 = [(rnd(k + c) - 0.5) * 0.3, 0, (rnd(k * 3 + c) - 0.5) * 0.3]
        reeds.push({ p: at(a, r, h / 2), r: tilt, s: [1, h, 1] })
        if (k % 2 === 0) tails.push({ p: at(a, r, h - 0.05), r: tilt })
      }
    })
    ;[2.55, -2.0, 1.75, -1.2, 3.1, 0.9, -0.65].forEach((a, i) => {
      const s = 0.45 + rnd(i + 40) * 0.5
      rocks.push({ p: at(a, LR + 0.4 + rnd(i) * 0.6, s * 0.35), r: [rnd(i) * 3, rnd(i + 1) * 3, 0], s: [s * 1.3, s, s * 1.1] })
    })
    return { lumps, reeds, tails, rocks }
  }, [])
  return (
    <group>
      <Many mat={m.snow} items={lumps}>
        <sphereGeometry args={[0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </Many>
      <Many mat={e.reed} items={reeds} shadow={false}>
        <cylinderGeometry args={[0.008, 0.025, 1, 4]} />
      </Many>
      <Many mat={e.cattail} items={tails} shadow={false}>
        <capsuleGeometry args={[0.035, 0.14, 2, 6]} />
      </Many>
      <Many mat={m.stone} items={rocks}>
        <dodecahedronGeometry args={[0.6, 0]} />
      </Many>
      {rocks.map((r, i) => (
        <CylinderCollider key={i} args={[0.4, 0.55 * (r.s as V3)[0]]} position={[r.p[0], 0.4, r.p[2]]} />
      ))}
    </group>
  )
}

function Snowman({ position }: { position: V3 }) {
  const m = useMats()
  const e = useExtra()
  return (
    <group position={position} rotation={[0, 0.5, 0]}>
      <mesh position={[0, 0.5, 0]} material={m.snow} castShadow>
        <sphereGeometry args={[0.55, 16, 12]} />
      </mesh>
      <mesh position={[0, 1.22, 0]} material={m.snow} castShadow>
        <sphereGeometry args={[0.4, 16, 12]} />
      </mesh>
      <mesh position={[0, 1.78, 0]} material={m.snow} castShadow>
        <sphereGeometry args={[0.28, 14, 10]} />
      </mesh>
      <mesh position={[0, 1.78, 0.32]} rotation={[Math.PI / 2, 0, 0]} material={e.carrot}>
        <coneGeometry args={[0.05, 0.25, 8]} />
      </mesh>
      <Box size={[0.9, 0.12, 0.12]} position={[0, 1.5, 0.05]} mat={m.fabricRed} />
      <Cyl r={0.17} h={0.26} position={[0, 2.12, 0]} mat={e.coal} seg={10} />
      <CylinderCollider args={[1.0, 0.5]} position={[0, 1.0, 0]} />
    </group>
  )
}

export function Lake() {
  const m = useMats()
  const e = useExtra()
  const cracks = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i): Item => {
        const a = rnd(i + 70) * Math.PI * 2
        const r = 3 + rnd(i + 80) * 8
        return { p: [LC[0] + Math.sin(a) * r, ICE_Y + 0.003, LC[1] + Math.cos(a) * r], r: [0, rnd(i + 90) * Math.PI, 0], s: [1.2 + rnd(i) * 2.2, 1, 1] }
      }),
    [],
  )
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        {/* the frozen lake */}
        <mesh position={[LC[0], 0.012, LC[1]]} rotation={[-Math.PI / 2, 0, 0]} material={m.water} receiveShadow>
          <circleGeometry args={[LR, 64]} />
        </mesh>
        <Cyl r={LR} h={ICE_Y} position={[LC[0], ICE_Y / 2, LC[1]]} mat={m.ice} seg={64} shadow={false} />
        <CylinderCollider args={[ICE_Y / 2, LR]} position={[LC[0], ICE_Y / 2, LC[1]]} />
        <Many mat={e.crack} items={cracks} shadow={false}>
          <boxGeometry args={[1, 0.004, 0.035]} />
        </Many>
        <Shore />
        <Rink />
        <FishingCamp />
        <WarmingHut />
        <SkateRack />
        <OutdoorBench position={[-5, 0, 10.5]} yaw={Math.atan2(LC[0] + 5, LC[1] - 10.5)} />
        <OutdoorBench position={[12.5, 0, 8]} yaw={Math.atan2(LC[0] - 12.5, LC[1] - 8)} />
        <Snowman position={[-7.5, 0, 7]} />
        <Pine position={[-17, 0, -8]} scale={0.6} rot={0.3} />
        <Pine position={[-6, 0, -17.5]} scale={0.7} rot={1.1} />
        <Pine position={[12.5, 0, -16]} scale={0.55} rot={2.2} />
        <Pine position={[17.5, 0, 2]} scale={0.65} rot={0.8} />
        <Pine position={[-18, 0, 7]} scale={0.5} rot={2.9} />
        <NameSign text="Frozen Lake" position={[-4, 0, 15.5]} width={4} />
      </RigidBody>
    </group>
  )
}
