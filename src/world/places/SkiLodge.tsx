import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { Box, Cyl, FONT_BODY, FONT_DISPLAY, GableRoof, type HidingSpot, NameSign, Pine, SnowCap, useMats } from './kit'

type V3 = [number, number, number]

// ---------------------------------------------------------------------------------------------
// Layout (POI-local). Lodge on the left (-X), chairlift bottom station on the right (+X) with the
// line marching up toward -Z. The +Z approach stays open.
// ---------------------------------------------------------------------------------------------
const LODGE_X = -7
const LODGE_Z = -4
const LODGE_D = 9 // depth along Z (z -8.5 .. 0.5)
const LODGE_HALF = 5.5 // half-width of the A at its foot
const LODGE_RIDGE = 8.5
const FRONT_Z = LODGE_Z + LODGE_D / 2 - 0.4 // recessed front gable face

const DECK = { x0: -12.5, x1: -1.5, z0: 0.1, z1: 4.6, top: 0.3 }

const LIFT_X = 7
const UP_X = 8.8 // uphill-bound cable (riders face -Z)
const DOWN_X = 5.2
const WHEEL_Y = 3.8
const TOWERS = [
  { z: -8, h: 5.6 },
  { z: -15, h: 7 },
  { z: -22, h: 8.8 },
  { z: -29, h: 11 },
]
const CABLE_PTS: [number, number][] = [[0, WHEEL_Y], ...TOWERS.map((t) => [t.z, t.h] as [number, number]), [-31.5, 11.9]]
/** Cable height at a given z (piecewise linear between bullwheel and towers). */
function cableY(z: number) {
  for (let i = 0; i < CABLE_PTS.length - 1; i++) {
    const [za, ya] = CABLE_PTS[i]
    const [zb, yb] = CABLE_PTS[i + 1]
    if (z <= za && z >= zb) return ya + ((za - z) / (za - zb)) * (yb - ya)
  }
  return CABLE_PTS[CABLE_PTS.length - 1][1]
}
const SEAT_DROP = -2.87 // seat top relative to the cable grip
const LOAD_Z = -1.2 // the stopped chair at the loading point (seat top lands at y 1.2)
const PLATFORM_TOP = 0.3

const RACK = { x: 2.8, z: 5.2 }

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'chair', label: 'On the lowest chairlift seat', x: UP_X, y: +(cableY(LOAD_Z) + SEAT_DROP).toFixed(2), z: LOAD_Z - 0.45 },
  { id: 'ski-rack', label: 'Behind the ski rack', x: RACK.x, y: 0, z: RACK.z - 0.8 },
  { id: 'deck', label: 'Between the deck chairs', x: -9.7, y: DECK.top, z: 2.6 },
]

// ---------------------------------------------------------------------------------------------
// Local materials + static instanced batches
// ---------------------------------------------------------------------------------------------
let extra: ReturnType<typeof makeExtra> | null = null
function makeExtra() {
  return {
    paint: new THREE.MeshStandardMaterial({ color: '#c8402f', roughness: 0.55, metalness: 0.2 }),
    steel: new THREE.MeshStandardMaterial({ color: '#9aa3b0', roughness: 0.4, metalness: 0.6 }),
    coal: new THREE.MeshStandardMaterial({ color: '#1d1d22', roughness: 0.8 }),
    carrot: new THREE.MeshStandardMaterial({ color: '#f07a1e', roughness: 0.7 }),
    yellow: new THREE.MeshStandardMaterial({ color: '#f2c230', roughness: 0.7 }),
    tint: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }),
    green: new THREE.MeshStandardMaterial({ color: '#2f9a4a', roughness: 0.6 }),
    blue: new THREE.MeshStandardMaterial({ color: '#2a5fb8', roughness: 0.6 }),
    black: new THREE.MeshStandardMaterial({ color: '#16161a', roughness: 0.6 }),
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
  }
}
const useExtra = () => useMemo(() => (extra ??= makeExtra()), [])

const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _up = new THREE.Vector3(0, 1, 0)
function mx(p: V3, s: V3, r: V3 = [0, 0, 0]) {
  return new THREE.Matrix4().compose(new THREE.Vector3(...p), _q.setFromEuler(_e.set(...r)), new THREE.Vector3(...s))
}
/** A unit-cylinder matrix stretched between two points. */
function seg(a: V3, b: V3, r: number) {
  const va = new THREE.Vector3(...a)
  const d = new THREE.Vector3(...b).sub(va)
  const len = d.length()
  const q = new THREE.Quaternion().setFromUnitVectors(_up, d.normalize())
  return new THREE.Matrix4().compose(va.addScaledVector(d, len / 2), q, new THREE.Vector3(r, len, r))
}

type Item = { m: THREE.Matrix4; c?: string }
const _c = new THREE.Color()
/** An InstancedMesh whose matrices are written once (POI-local coordinates). */
function Batch({ items, mat, geo, shadow = true }: { items: Item[]; mat: THREE.Material; geo: THREE.BufferGeometry; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current!
    items.forEach((it, i) => {
      mesh.setMatrixAt(i, it.m)
      if (it.c) mesh.setColorAt(i, _c.set(it.c))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [items])
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} castShadow={shadow} receiveShadow />
}

// ---------------------------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------------------------

function Lodge() {
  const m = useMats()
  const x = useExtra()
  const ang = Math.atan2(LODGE_RIDGE - 0.3, LODGE_HALF)
  const slab = Math.hypot(LODGE_RIDGE - 0.3, LODGE_HALF) + 0.5
  const gable = useMemo(() => {
    const sh = new THREE.Shape()
    sh.moveTo(-5.3, 0.2)
    sh.lineTo(5.3, 0.2)
    sh.lineTo(0, 8.0)
    sh.closePath()
    return new THREE.ShapeGeometry(sh)
  }, [])
  // window frames (dark wood), one batch
  const frames = useMemo(() => {
    const out: Item[] = []
    const frame = (cx: number, cy: number, w: number, h: number, mull: boolean) => {
      const t = 0.12
      out.push({ m: mx([cx, cy + h / 2, FRONT_Z + 0.06], [w + t * 2, t, 0.12]) })
      out.push({ m: mx([cx, cy - h / 2, FRONT_Z + 0.06], [w + t * 2, t, 0.12]) })
      out.push({ m: mx([cx - w / 2, cy, FRONT_Z + 0.06], [t, h, 0.12]) })
      out.push({ m: mx([cx + w / 2, cy, FRONT_Z + 0.06], [t, h, 0.12]) })
      if (mull) {
        out.push({ m: mx([cx, cy, FRONT_Z + 0.06], [0.07, h, 0.08]) })
        out.push({ m: mx([cx, cy, FRONT_Z + 0.06], [w, 0.07, 0.08]) })
      }
    }
    frame(LODGE_X, 4.6, 1.8, 3.2, true)
    frame(LODGE_X - 2.4, 2.2, 1.2, 2.0, true)
    frame(LODGE_X + 2.4, 2.2, 1.2, 2.0, true)
    // timber trim along the A edges
    for (const s of [-1, 1]) {
      out.push({ m: mx([LODGE_X + s * 2.65, 4.1, FRONT_Z + 0.08], [0.22, 9.4, 0.16], [0, 0, s * Math.atan2(5.3, 7.8)]) })
    }
    return out
  }, [])
  // chimney smoke
  const puffs = useRef<(THREE.Mesh | null)[]>([])
  useFrame(({ clock }) => {
    puffs.current.forEach((p, i) => {
      if (!p) return
      const t = (clock.elapsedTime * 0.25 + i / 3) % 1
      p.position.set(LODGE_X - 2.5 + t * 0.8, 8.8 + t * 3.2, LODGE_Z - 1.5 - t * 0.4)
      p.scale.setScalar((0.35 + t * 0.9) * (1 - t * t))
    })
  })
  return (
    <group>
      {/* the two big roof slabs of the A, with snow */}
      {[1, -1].map((s) => (
        <group key={s} position={[LODGE_X + (s * LODGE_HALF) / 2, (LODGE_RIDGE + 0.3) / 2, LODGE_Z]} rotation={[0, 0, -s * ang]}>
          <Box size={[slab, 0.35, LODGE_D + 1]} mat={m.roof} solid />
          <Box size={[slab - 0.2, 0.22, LODGE_D + 1.1]} position={[0, 0.26, 0]} mat={m.snow} />
        </group>
      ))}
      <Box size={[0.7, 0.45, LODGE_D + 1.1]} position={[LODGE_X, LODGE_RIDGE + 0.1, LODGE_Z]} mat={m.snow} />
      {/* gables */}
      <mesh geometry={gable} position={[LODGE_X, 0, FRONT_Z]} material={m.wood} receiveShadow />
      <mesh geometry={gable} position={[LODGE_X, 0, LODGE_Z - LODGE_D / 2 + 0.4]} rotation={[0, Math.PI, 0]} material={m.wood} />
      {/* big warm windows */}
      <mesh position={[LODGE_X, 4.6, FRONT_Z + 0.02]} material={m.window}>
        <planeGeometry args={[1.8, 3.2]} />
      </mesh>
      {[-2.4, 2.4].map((dx) => (
        <mesh key={dx} position={[LODGE_X + dx, 2.2, FRONT_Z + 0.02]} material={m.window}>
          <planeGeometry args={[1.2, 2.0]} />
        </mesh>
      ))}
      <mesh position={[LODGE_X, 7.0, FRONT_Z + 0.02]} material={m.window}>
        <circleGeometry args={[0.32, 16]} />
      </mesh>
      <Batch items={frames} mat={m.darkWood} geo={x.box} />
      {/* window boxes with snow under the side windows */}
      {[-2.4, 2.4].map((dx) => (
        <group key={dx}>
          <Box size={[1.5, 0.25, 0.32]} position={[LODGE_X + dx, 1.05, FRONT_Z + 0.2]} mat={m.redWood} />
          <SnowCap size={[1.5, 0.18, 0.34]} position={[LODGE_X + dx, 1.17, FRONT_Z + 0.2]} />
        </group>
      ))}
      {/* door + lanterns */}
      <Box size={[1.5, 2.3, 0.12]} position={[LODGE_X, DECK.top + 1.15, FRONT_Z + 0.06]} mat={m.redWood} />
      <mesh position={[LODGE_X, DECK.top + 1.75, FRONT_Z + 0.13]} material={m.window}>
        <planeGeometry args={[0.8, 0.5]} />
      </mesh>
      <Cyl r={0.05} h={0.06} rotation={[Math.PI / 2, 0, 0]} position={[LODGE_X + 0.5, DECK.top + 1.1, FRONT_Z + 0.15]} mat={m.brass} seg={8} />
      {[-1.2, 1.2].map((dx) => (
        <group key={dx} position={[LODGE_X + dx, 2.3, FRONT_Z + 0.25]}>
          <Box size={[0.22, 0.32, 0.22]} mat={m.window} shadow={false} />
          <Box size={[0.3, 0.08, 0.3]} position={[0, 0.2, 0]} mat={m.metal} />
        </group>
      ))}
      {/* chimney + smoke */}
      <Box size={[1.0, 4.2, 1.0]} position={[LODGE_X - 2.5, 6.5, LODGE_Z - 1.5]} mat={m.darkStone} />
      <SnowCap size={[1.15, 0.35, 1.15]} position={[LODGE_X - 2.5, 8.6, LODGE_Z - 1.5]} />
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(el) => void (puffs.current[i] = el)} material={m.snow}>
          <sphereGeometry args={[0.6, 10, 8]} />
        </mesh>
      ))}
      {/* solid body inside the A */}
      <CuboidCollider args={[3.2, 1.6, LODGE_D / 2 - 0.1]} position={[LODGE_X, 1.6, LODGE_Z - 0.1]} />
    </group>
  )
}

function Deck() {
  const m = useMats()
  const x = useExtra()
  const w = DECK.x1 - DECK.x0
  const d = DECK.z1 - DECK.z0
  const cx = (DECK.x0 + DECK.x1) / 2
  const cz = (DECK.z0 + DECK.z1) / 2
  const gap = 1.3 // half-width of the stair gap at the front
  const planks = useMemo(() => {
    const out: Item[] = []
    for (let z = DECK.z0 + 0.15; z < DECK.z1; z += 0.3) out.push({ m: mx([cx, DECK.top - 0.04, z], [w, 0.08, 0.27]) })
    out.push({ m: mx([cx, 0.11, DECK.z1], [w, 0.22, 0.06]) })
    out.push({ m: mx([DECK.x0, 0.11, cz], [0.06, 0.22, d]) })
    out.push({ m: mx([DECK.x1, 0.11, cz], [0.06, 0.22, d]) })
    return out
  }, [cx, cz, w, d])
  const fz = DECK.z1 - 0.1
  const sx0 = DECK.x0 + 0.1
  const sx1 = DECK.x1 - 0.1
  // railing segments: [x0, z0, x1, z1]
  const rails: [number, number, number, number][] = [
    [sx0, fz, cx - gap, fz],
    [cx + gap, fz, sx1, fz],
    [sx0, DECK.z0 + 1.1, sx0, fz],
    [sx1, DECK.z0 + 1.1, sx1, fz],
  ]
  const wood = useMemo(() => {
    const out: Item[] = []
    for (const [x0, z0, x1, z1] of rails) {
      const len = Math.hypot(x1 - x0, z1 - z0)
      const n = Math.max(2, Math.round(len / 1.0) + 1)
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1)
        out.push({ m: mx([x0 + (x1 - x0) * t, DECK.top + 0.5, z0 + (z1 - z0) * t], [0.13, 1.0, 0.13]) })
      }
      const along = x1 !== x0
      const mid: V3 = [(x0 + x1) / 2, 0, (z0 + z1) / 2]
      out.push({ m: mx([mid[0], DECK.top + 0.98, mid[2]], along ? [len + 0.1, 0.1, 0.16] : [0.16, 0.1, len + 0.1]) })
      out.push({ m: mx([mid[0], DECK.top + 0.5, mid[2]], along ? [len, 0.07, 0.07] : [0.07, 0.07, len]) })
    }
    return out
  }, [])
  // Adirondack-style chairs (two by the left window, one with a cocoa table on the right)
  const chairs: [number, number][] = [
    [-10.8, 2.6],
    [-8.6, 2.6],
    [-4.0, 2.4],
  ]
  const chairParts = useMemo(() => {
    const out: Item[] = []
    for (const [px, pz] of chairs) {
      const y = DECK.top
      out.push({ m: mx([px, y + 0.36, pz + 0.05], [0.72, 0.08, 0.7], [-0.12, 0, 0]) })
      out.push({ m: mx([px, y + 0.78, pz - 0.36], [0.72, 0.85, 0.08], [-0.3, 0, 0]) })
      for (const s of [-1, 1]) {
        out.push({ m: mx([px + s * 0.42, y + 0.62, pz + 0.08], [0.14, 0.05, 0.8]) })
        out.push({ m: mx([px + s * 0.4, y + 0.3, pz + 0.4], [0.08, 0.6, 0.08]) })
        out.push({ m: mx([px + s * 0.4, y + 0.2, pz - 0.25], [0.08, 0.4, 0.08]) })
      }
    }
    return out
  }, [])
  return (
    <group>
      <Batch items={planks} mat={m.wood} geo={x.box} />
      <Batch items={wood} mat={m.darkWood} geo={x.box} />
      <Batch items={chairParts} mat={m.redWood} geo={x.box} />
      {rails.map(([x0, z0, x1, z1], i) => {
        const len = Math.hypot(x1 - x0, z1 - z0)
        const along = x1 !== x0
        return (
          <group key={i}>
            <SnowCap size={along ? [len, 0.14, 0.24] : [0.24, 0.14, len]} position={[(x0 + x1) / 2, DECK.top + 1.04, (z0 + z1) / 2]} />
            <CuboidCollider
              args={along ? [len / 2, 0.55, 0.1] : [0.1, 0.55, len / 2]}
              position={[(x0 + x1) / 2, DECK.top + 0.55, (z0 + z1) / 2]}
            />
          </group>
        )
      })}
      {/* deck floor + one front step */}
      <CuboidCollider args={[w / 2, DECK.top / 2, d / 2]} position={[cx, DECK.top / 2, cz]} />
      <Box size={[gap * 2, 0.15, 0.45]} position={[cx, 0.075, DECK.z1 + 0.25]} mat={m.wood} solid />
      {chairs.map(([px, pz]) => (
        <CuboidCollider key={px} args={[0.45, 0.45, 0.45]} position={[px, DECK.top + 0.45, pz]} />
      ))}
      {/* cocoa table */}
      <Cyl r={0.35} h={0.06} position={[-5.0, DECK.top + 0.55, 2.4]} mat={m.darkWood} />
      <Cyl r={0.06} h={0.52} position={[-5.0, DECK.top + 0.26, 2.4]} mat={m.darkWood} seg={6} solid />
      <Cyl r={0.07} rBottom={0.06} h={0.14} position={[-4.9, DECK.top + 0.65, 2.35]} mat={m.fabricRed} seg={10} />
      <Cyl r={0.07} rBottom={0.06} h={0.14} position={[-5.1, DECK.top + 0.65, 2.5]} mat={m.snow} seg={10} />
    </group>
  )
}

/** Stopped two-seat chair; local +Z is where the rider faces. Grip at the origin. */
function chairItems(base: THREE.Matrix4) {
  const S = SEAT_DROP
  const paint: Item[] = [
    { m: base.clone().multiply(mx([0, S - 0.05, 0.45], [1.4, 0.1, 0.8])) },
    { m: base.clone().multiply(mx([0, S + 0.32, 0.02], [1.4, 0.55, 0.08], [-0.12, 0, 0])) },
  ]
  const steel: Item[] = [
    { m: base.clone().multiply(mx([0, 0, 0], [0.3, 0.25, 0.4])) },
    { m: base.clone().multiply(mx([0, -1.15, 0], [0.08, 2.3, 0.08])) },
    { m: base.clone().multiply(mx([0, -2.3, 0], [1.5, 0.08, 0.08])) },
    { m: base.clone().multiply(mx([-0.72, -2.6, 0], [0.06, 0.6, 0.06])) },
    { m: base.clone().multiply(mx([0.72, -2.6, 0], [0.06, 0.6, 0.06])) },
    { m: base.clone().multiply(mx([-0.72, S - 0.13, 0.45], [0.06, 0.06, 0.8])) },
    { m: base.clone().multiply(mx([0.72, S - 0.13, 0.45], [0.06, 0.06, 0.8])) },
    // restraint bar, raised
    { m: base.clone().multiply(mx([0, S + 1.25, 0.25], [1.5, 0.06, 0.06])) },
    { m: base.clone().multiply(mx([-0.72, S + 0.95, 0.12], [0.05, 0.6, 0.05], [-0.4, 0, 0])) },
  ]
  return { paint, steel }
}

function Chairlift() {
  const m = useMats()
  const x = useExtra()
  const { paint, steel, cables } = useMemo(() => {
    const paint: Item[] = []
    const steel: Item[] = []
    const chairs: [number, number, number][] = [
      [UP_X, LOAD_Z, Math.PI],
      [UP_X, -10.5, Math.PI],
      [UP_X, -18.5, Math.PI],
      [UP_X, -26, Math.PI],
      [DOWN_X, -4.5, 0],
      [DOWN_X, -12, 0],
      [DOWN_X, -19.5, 0],
      [DOWN_X, -27, 0],
    ]
    for (const [cx, cz, yaw] of chairs) {
      const c = chairItems(mx([cx, cableY(cz), cz], [1, 1, 1], [0, yaw, 0]))
      paint.push(...c.paint)
      steel.push(...c.steel)
    }
    const cables: Item[] = []
    for (const lx of [UP_X, DOWN_X]) {
      for (let i = 0; i < CABLE_PTS.length - 1; i++) {
        const [za, ya] = CABLE_PTS[i]
        const [zb, yb] = CABLE_PTS[i + 1]
        cables.push({ m: seg([lx, ya, za], [lx, yb, zb], 0.04) })
      }
    }
    return { paint, steel, cables }
  }, [])
  const seatTop = cableY(LOAD_Z) + SEAT_DROP
  return (
    <group>
      <Batch items={paint} mat={x.paint} geo={x.box} />
      <Batch items={steel} mat={x.steel} geo={x.box} />
      <Batch items={cables} mat={m.metal} geo={x.cyl} shadow={false} />
      {/* the loading chair's seat is solid so the gift has something to sit on */}
      <CuboidCollider args={[0.7, 0.05, 0.4]} position={[UP_X, seatTop - 0.05, LOAD_Z - 0.45]} />

      {/* bottom station: column, bullwheel, housing */}
      <Cyl r={0.35} rBottom={0.45} h={4.3} position={[LIFT_X, 2.15, 0]} mat={x.paint} solid />
      <Box size={[1.4, 0.4, 1.4]} position={[LIFT_X, 0.2, 0]} mat={m.darkStone} solid />
      <mesh position={[LIFT_X, WHEEL_Y, 0]} rotation={[Math.PI / 2, 0, 0]} material={x.steel} castShadow>
        <torusGeometry args={[1.8, 0.12, 8, 32]} />
      </mesh>
      {[0, Math.PI / 2].map((r) => (
        <Box key={r} size={[3.6, 0.1, 0.14]} position={[LIFT_X, WHEEL_Y, 0]} rotation={[0, r, 0]} mat={x.steel} />
      ))}
      <Box size={[4.8, 1.1, 3.2]} position={[LIFT_X, 4.75, 0.3]} mat={x.paint} />
      <Box size={[5.0, 0.15, 3.4]} position={[LIFT_X, 5.35, 0.3]} mat={m.metal} />
      <SnowCap size={[4.9, 0.4, 3.3]} position={[LIFT_X, 5.42, 0.3]} />
      <Text font={FONT_DISPLAY} fontSize={0.36} color="#fff4e0" position={[LIFT_X, 4.75, 1.92]} anchorY="middle">
        PINE PEAK EXPRESS
      </Text>

      {/* loading platform (0.3 m, steppable) with a step and a yellow load line */}
      <Box size={[3.2, PLATFORM_TOP, 5]} position={[9.2, PLATFORM_TOP / 2, LOAD_Z]} mat={m.wood} solid />
      <Box size={[3.2, 0.15, 0.5]} position={[9.2, 0.075, LOAD_Z + 2.75]} mat={m.wood} solid />
      <Box size={[3.0, 0.02, 0.14]} position={[9.2, PLATFORM_TOP + 0.01, LOAD_Z - 1.1]} mat={x.yellow} shadow={false} />
      <Text font={FONT_DISPLAY} fontSize={0.3} color="#f2c230" position={[9.2, PLATFORM_TOP + 0.02, LOAD_Z - 1.6]} rotation={[-Math.PI / 2, 0, 0]} anchorY="middle">
        LOAD HERE
      </Text>

      {/* towers marching uphill */}
      {TOWERS.map(({ z, h }) => (
        <group key={z}>
          <Box size={[1.3, 0.5, 1.3]} position={[LIFT_X, 0.25, z]} mat={m.darkStone} solid />
          <Cyl r={0.26} rBottom={0.38} h={h - 0.4} position={[LIFT_X, (h - 0.4) / 2, z]} mat={x.paint} solid />
          <Box size={[4.4, 0.3, 0.4]} position={[LIFT_X, h - 0.3, z]} mat={x.steel} />
          <SnowCap size={[4.3, 0.16, 0.45]} position={[LIFT_X, h - 0.15, z]} />
          {[UP_X, DOWN_X].map((lx) => (
            <Cyl key={lx} r={0.22} h={0.14} position={[lx, h - 0.22, z]} rotation={[0, 0, Math.PI / 2]} mat={m.metal} seg={10} />
          ))}
        </group>
      ))}

      {/* operator hut */}
      <group position={[12.4, 0, 0.6]}>
        <Box size={[2.2, 2.4, 2.2]} position={[0, 1.2, 0]} mat={m.wood} solid />
        <mesh position={[-1.11, 1.5, 0]} rotation={[0, -Math.PI / 2, 0]} material={m.window}>
          <planeGeometry args={[1.4, 0.8]} />
        </mesh>
        <mesh position={[0, 1.5, 1.11]} material={m.window}>
          <planeGeometry args={[1.0, 0.8]} />
        </mesh>
        <Box size={[0.8, 1.8, 0.06]} position={[0.55, 0.9, -1.12]} mat={m.redWood} />
        <GableRoof w={2.2} d={2.2} y={2.4} pitch={0.55} overhang={0.3} />
      </group>
    </group>
  )
}

function SkiRack() {
  const m = useMats()
  const x = useExtra()
  const { skis, poles } = useMemo(() => {
    const colors = ['#d8342c', '#2a5fb8', '#f2c230', '#2f9a4a', '#e8e8f0', '#d8342c', '#7a3fb0', '#2a5fb8']
    const skis: Item[] = []
    colors.forEach((c, i) => {
      const sx = RACK.x - 1.55 + i * 0.32 + (i % 2) * 0.1
      skis.push({ m: mx([sx, 0.84, RACK.z + 0.25], [0.09, 1.75, 0.03], [-0.3, 0, (i % 3) * 0.03 - 0.03]), c })
    })
    const poles: Item[] = []
    for (let i = 0; i < 6; i++) {
      const px = RACK.x + 1.15 + (i % 3) * 0.18
      const tilt = -0.25 - (i % 2) * 0.06
      poles.push({ m: mx([px, 0.68, RACK.z + 0.2 + (i < 3 ? 0 : 0.06)], [0.018, 1.35, 0.018], [tilt, 0, (i - 2.5) * 0.04]) })
    }
    return { skis, poles }
  }, [])
  return (
    <group>
      {[-1.8, 1.8].map((dx) => (
        <Box key={dx} size={[0.12, 1.25, 0.12]} position={[RACK.x + dx, 0.62, RACK.z]} mat={m.darkWood} />
      ))}
      <Box size={[3.8, 0.1, 0.14]} position={[RACK.x, 1.18, RACK.z]} mat={m.darkWood} />
      <Box size={[3.8, 0.12, 0.2]} position={[RACK.x, 0.08, RACK.z + 0.5]} mat={m.darkWood} />
      <SnowCap size={[3.85, 0.14, 0.22]} position={[RACK.x, 1.24, RACK.z]} />
      <Batch items={skis} mat={x.tint} geo={x.box} />
      <Batch items={poles} mat={m.metal} geo={x.cyl} />
      <CuboidCollider args={[1.95, 0.65, 0.32]} position={[RACK.x, 0.65, RACK.z + 0.3]} />
    </group>
  )
}

function Snowman({ position, rot = 0 }: { position: V3; rot?: number }) {
  const m = useMats()
  const x = useExtra()
  return (
    <group position={position} rotation={[0, rot, 0]}>
      {[
        [0.62, 0.55],
        [0.46, 1.38],
        [0.33, 2.0],
      ].map(([r, y]) => (
        <mesh key={y} position={[0, y, 0]} material={m.snow} castShadow receiveShadow>
          <sphereGeometry args={[r, 16, 12]} />
        </mesh>
      ))}
      <mesh position={[0, 2.0, 0.42]} rotation={[Math.PI / 2, 0, 0]} material={x.carrot}>
        <coneGeometry args={[0.06, 0.3, 8]} />
      </mesh>
      {[-0.11, 0.11].map((ex) => (
        <mesh key={ex} position={[ex, 2.1, 0.29]} material={x.coal}>
          <sphereGeometry args={[0.04, 6, 6]} />
        </mesh>
      ))}
      <mesh position={[0, 1.72, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.fabricRed} castShadow>
        <torusGeometry args={[0.3, 0.07, 6, 16]} />
      </mesh>
      <Cyl r={0.36} h={0.04} position={[0, 2.28, 0]} mat={x.coal} />
      <Cyl r={0.22} h={0.36} position={[0, 2.48, 0]} mat={x.coal} />
      <CylinderCollider args={[1.1, 0.6]} position={[0, 1.1, 0]} />
    </group>
  )
}

function TrailSign({ position }: { position: V3 }) {
  const m = useMats()
  const x = useExtra()
  const arrows: { text: string; dir: 1 | -1; y: number; mark: THREE.Material; kind: 'circle' | 'square' | 'diamond' }[] = [
    { text: 'Bunny Hill', dir: 1, y: 2.3, mark: x.green, kind: 'circle' },
    { text: 'Pine Run', dir: -1, y: 1.8, mark: x.blue, kind: 'square' },
    { text: 'Summit Chute', dir: 1, y: 1.3, mark: x.black, kind: 'diamond' },
  ]
  return (
    <group position={position}>
      <Cyl r={0.09} h={2.8} position={[0, 1.4, 0]} mat={m.darkWood} seg={6} solid />
      <SnowCap size={[0.25, 0.12, 0.25]} position={[0, 2.8, 0]} />
      {arrows.map((a) => (
        <group key={a.text} position={[a.dir * 0.85, a.y, 0.1]}>
          <Box size={[1.6, 0.36, 0.06]} mat={m.wood} />
          <Box size={[0.26, 0.26, 0.06]} position={[a.dir * 0.8, 0, 0]} rotation={[0, 0, Math.PI / 4]} mat={m.wood} />
          {a.kind === 'circle' && (
            <Cyl r={0.1} h={0.02} position={[-a.dir * 0.6, 0, 0.04]} rotation={[Math.PI / 2, 0, 0]} mat={a.mark} seg={12} shadow={false} />
          )}
          {a.kind !== 'circle' && (
            <Box
              size={[0.17, 0.17, 0.02]}
              position={[-a.dir * 0.6, 0, 0.04]}
              rotation={[0, 0, a.kind === 'diamond' ? Math.PI / 4 : 0]}
              mat={a.mark}
              shadow={false}
            />
          )}
          <Text font={FONT_BODY} fontSize={0.17} color="#3a2414" position={[a.dir * 0.1, 0, 0.04]} anchorY="middle">
            {a.text}
          </Text>
        </group>
      ))}
    </group>
  )
}

function LogPile() {
  const m = useMats()
  const x = useExtra()
  const logs = useMemo(() => {
    const out: Item[] = []
    const rows = [4, 3, 2]
    rows.forEach((n, row) => {
      for (let i = 0; i < n; i++) {
        const z = -2 + (i - (n - 1) / 2) * 0.42
        out.push({ m: mx([-14, 0.2 + row * 0.36, z], [0.2, 1.4, 0.2], [0, 0, Math.PI / 2]) })
      }
    })
    return out
  }, [])
  return (
    <group>
      <Batch items={logs} mat={m.bark} geo={x.cyl} />
      <SnowCap size={[1.5, 0.2, 0.7]} position={[-14, 1.02, -2]} />
      <CuboidCollider args={[0.75, 0.55, 0.9]} position={[-14, 0.55, -2]} />
    </group>
  )
}

export function SkiLodge() {
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        <Lodge />
        <Deck />
        <Chairlift />
        <SkiRack />
        <LogPile />
        <Snowman position={[-2.6, 0, 9.2]} rot={0.3} />
        <Snowman position={[13.2, 0, 6.5]} rot={-0.5} />
        <TrailSign position={[5.2, 0, 8.6]} />
        <NameSign text="Ski Lodge" position={[0, 0, 15.5]} width={4.2} />
        <Pine position={[-16.5, 0, -10]} scale={0.7} />
        <Pine position={[-15.5, 0, 5.5]} scale={0.55} rot={1} />
        <Pine position={[-4, 0, -15]} scale={0.65} rot={2} />
        <Pine position={[16, 0, -7]} scale={0.6} rot={0.5} />
        <Pine position={[16.5, 0, 9]} scale={0.5} rot={1.7} />
        <Pine position={[0, 0, -13]} scale={0.45} rot={2.6} />
      </RigidBody>
      {/* warm porch glow */}
      <pointLight position={[LODGE_X, 3.2, FRONT_Z + 2.2]} color="#ffbf80" intensity={40} distance={16} decay={2} />
    </group>
  )
}
