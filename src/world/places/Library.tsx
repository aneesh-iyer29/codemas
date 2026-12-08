import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { Box, Cyl, FONT_BODY, FONT_DISPLAY, GableRoof, type HidingSpot, NameSign, Pine, SnowCap, useMats } from './kit'

type V3 = [number, number, number]

// ---------------------------------------------------------------------------------------------
// Layout (POI-local). A brick reading room centred at z -3: outer walls x -7..7, z -8.5..2.5,
// interior x -6.5..6.5, z -8..2. Door gap |x| < 1.4 in the front (+Z) wall.
// ---------------------------------------------------------------------------------------------
const H = 4.6 // wall height
const T = 0.5 // wall thickness
const DOOR_HALF = 1.4
const DOOR_H = 3.3
const BACK_Z = -8.5
const FRONT_Z = 2.5
const CZ = (BACK_Z + FRONT_Z) / 2

const CHAIR = { x: 2.2, z: -4.6 } // armchair, facing the fire (-Z)
const LOW_SHELF = { x: 6.1, z: -3.5, w: 5, d: 0.8 } // low shelf row along the right wall, open to -X
const RETURN_BOX = { x: 5.5, z: 6 }

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'shelf', label: 'In the gap on the low bookshelf', x: 6.08, y: 1.08, z: LOW_SHELF.z + 0.625 },
  { id: 'armchair', label: 'On the armchair by the fire', x: CHAIR.x, y: 0.6, z: CHAIR.z - 0.15 },
  { id: 'book-return', label: 'Beside the book-return box', x: RETURN_BOX.x + 1.05, y: 0, z: RETURN_BOX.z },
]

// ---------------------------------------------------------------------------------------------
// Local materials + static instanced batches
// ---------------------------------------------------------------------------------------------
let extra: ReturnType<typeof makeExtra> | null = null
function makeExtra() {
  return {
    brick: new THREE.MeshStandardMaterial({ color: '#9a4c3c', roughness: 0.92 }),
    tint: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }),
    soot: new THREE.MeshStandardMaterial({ color: '#1b1514', roughness: 1 }),
    fire: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.9, 0.2), toneMapped: false }),
    fireCore: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 2.0, 0.6), toneMapped: false }),
    rugGold: new THREE.MeshStandardMaterial({ color: '#c99a3e', roughness: 1 }),
    postBlue: new THREE.MeshStandardMaterial({ color: '#2f4f7a', roughness: 0.5, metalness: 0.3 }),
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  }
}
const useExtra = () => useMemo(() => (extra ??= makeExtra()), [])

const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
function mx(p: V3, s: V3, r: V3 = [0, 0, 0]) {
  return new THREE.Matrix4().compose(new THREE.Vector3(...p), _q.setFromEuler(_e.set(...r)), new THREE.Vector3(...s))
}
type Item = { m: THREE.Matrix4; c?: string }
const _c = new THREE.Color()
/** An InstancedMesh whose matrices are written once (POI-local coordinates). */
function Batch({ items, mat, geo }: { items: Item[]; mat: THREE.Material; geo: THREE.BufferGeometry }) {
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
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} castShadow receiveShadow />
}

function rng(seed: number) {
  let s = seed % 2147483647 || 1
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}
const BOOK_COLORS = ['#8e2b2b', '#2f5a3a', '#2d4a7a', '#c9a23a', '#6b3f6e', '#3e6e6e', '#a8643a', '#e0d2b0', '#4a2f22', '#b3203a', '#2b3550']

// ---------------------------------------------------------------------------------------------
// Bookshelves: boards + books generated into two batches. Shelf local frame: open face toward
// +Z, back at -d/2, base at y 0.
// ---------------------------------------------------------------------------------------------
type Shelf = { pos: V3; rotY: number; w: number; h: number; d: number; levels: number[]; bays: number; empty?: [number, number]; seed: number }
const TALL = [0.12, 0.8, 1.48, 2.16, 2.84]
const SHELVES: Shelf[] = [
  { pos: [-6.15, 0, -3.7], rotY: Math.PI / 2, w: 7, h: 3.5, d: 0.7, levels: TALL, bays: 5, seed: 11 },
  { pos: [-4.25, 0, -7.65], rotY: 0, w: 4.5, h: 3.5, d: 0.7, levels: TALL, bays: 3, seed: 23 },
  { pos: [4.25, 0, -7.65], rotY: 0, w: 4.5, h: 3.5, d: 0.7, levels: TALL, bays: 3, seed: 37 },
  // low row: one compartment (middle level, third bay) emptied out
  { pos: [LOW_SHELF.x, 0, LOW_SHELF.z], rotY: -Math.PI / 2, w: LOW_SHELF.w, h: 2.0, d: LOW_SHELF.d, levels: [0.12, 1.05], bays: 4, empty: [1, 2], seed: 53 },
]

function buildShelves() {
  const boards: Item[] = []
  const books: Item[] = []
  for (const sh of SHELVES) {
    const base = mx(sh.pos, [1, 1, 1], [0, sh.rotY, 0])
    const L = (p: V3, s: V3, r?: V3) => base.clone().multiply(mx(p, s, r))
    const { w, h, d } = sh
    sh.levels.forEach((y) => boards.push({ m: L([0, y, 0], [w, 0.06, d]) }))
    boards.push({ m: L([0, h, 0.02], [w + 0.1, 0.08, d + 0.06]) })
    for (const s of [-1, 1]) boards.push({ m: L([(s * w) / 2, h / 2, 0], [0.07, h, d]) })
    boards.push({ m: L([0, h / 2, -d / 2 + 0.02], [w, h, 0.04]) })
    boards.push({ m: L([0, sh.levels[0] / 2, d / 2 - 0.03], [w, sh.levels[0], 0.05]) })
    const bw = w / sh.bays
    for (let b = 1; b < sh.bays; b++) boards.push({ m: L([-w / 2 + b * bw, h / 2, 0], [0.05, h, d]) })

    const r = rng(sh.seed)
    sh.levels.forEach((ly, li) => {
      const gapH = (sh.levels[li + 1] ?? h) - ly - 0.07
      const y0 = ly + 0.03
      for (let b = 0; b < sh.bays; b++) {
        if (sh.empty && sh.empty[0] === li && sh.empty[1] === b) continue
        let x = -w / 2 + b * bw + 0.05
        const xe = -w / 2 + (b + 1) * bw - 0.05
        while (x < xe) {
          const t = 0.05 + r() * 0.07
          if (x + t > xe) break
          if (r() < 0.05) {
            x += 0.12
            continue
          }
          const bh = Math.min(gapH - 0.04, 0.24 + r() * 0.2 + (gapH > 0.8 ? 0.1 : 0))
          const bd = d * 0.68 + r() * 0.08
          books.push({ m: L([x + t / 2, y0 + bh / 2, -d / 2 + 0.05 + bd / 2], [t, bh, bd]), c: BOOK_COLORS[Math.floor(r() * BOOK_COLORS.length)] })
          x += t + 0.006
        }
        // the occasional lean at the end of a run
        if (xe - x > 0.2 && r() < 0.6) {
          const bh = Math.min(gapH - 0.08, 0.3)
          const a = 0.38
          books.push({
            m: L([x + 0.04 + (Math.sin(a) * bh) / 2, y0 + (Math.cos(a) * bh) / 2, -d / 2 + 0.05 + d * 0.35], [0.06, bh, d * 0.68], [0, 0, -a]),
            c: BOOK_COLORS[Math.floor(r() * BOOK_COLORS.length)],
          })
        }
      }
    })
  }
  // books pulled out of the empty compartment, stacked on the floor beside the low row
  const stack: [number, number, number, number][] = [
    [5.25, -1.9, 0.0, 0.2],
    [5.27, -1.92, 0.07, -0.15],
    [5.22, -1.88, 0.14, 0.45],
    [5.26, -1.9, 0.21, 0.1],
    [4.9, -2.6, 0.0, 1.2],
  ]
  stack.forEach(([x, z, y, rot], i) => {
    books.push({ m: mx([x, y + 0.035, z], [0.42, 0.07, 0.3], [0, rot, 0]), c: BOOK_COLORS[(i * 3) % BOOK_COLORS.length] })
  })
  // books on the reading table
  books.push({ m: mx([-2.9, 0.86, -3.0], [0.34, 0.05, 0.26], [0, 0.3, 0]), c: '#8e2b2b' })
  books.push({ m: mx([-2.9, 0.91, -3.0], [0.3, 0.05, 0.22], [0, 0.1, 0]), c: '#2d4a7a' })
  books.push({ m: mx([-2.2, 0.845, -3.25], [0.5, 0.03, 0.34], [0, -0.2, 0]), c: '#e0d2b0' })
  return { boards, books }
}

// ---------------------------------------------------------------------------------------------
// Windows: [x, z, rotY (outward normal), width, bottom y, height]
// ---------------------------------------------------------------------------------------------
type Win = [number, number, number, number, number, number]
const WINDOWS: Win[] = [
  [-4.2, FRONT_Z, 0, 1.4, 1.3, 1.8],
  [4.2, FRONT_Z, 0, 1.4, 1.3, 1.8],
  [-7, 0.6, -Math.PI / 2, 1.3, 1.3, 1.8],
  [7, 0.6, Math.PI / 2, 1.3, 1.3, 1.8],
  [7, -3.5, Math.PI / 2, 1.3, 2.35, 1.3],
]

function Windows() {
  const m = useMats()
  const x = useExtra()
  const mullions = useMemo(() => {
    const out: Item[] = []
    for (const [wx, wz, ry, w, y0, h] of WINDOWS) {
      const base = mx([wx, 0, wz], [1, 1, 1], [0, ry, 0])
      for (const zOff of [0.03, -T - 0.03]) {
        out.push({ m: base.clone().multiply(mx([0, y0 + (h + w / 2) / 2, zOff], [0.07, h + w / 2, 0.05])) })
        out.push({ m: base.clone().multiply(mx([0, y0 + h * 0.55, zOff], [w, 0.07, 0.05])) })
      }
      for (const s of [-1, 1]) out.push({ m: base.clone().multiply(mx([(s * (w + 0.14)) / 2, y0 + h / 2, 0.04], [0.14, h + 0.1, 0.1])) })
    }
    return out
  }, [])
  return (
    <group>
      <Batch items={mullions} mat={m.darkWood} geo={x.box} />
      {WINDOWS.map(([wx, wz, ry, w, y0, h], i) => (
        <group key={i} position={[wx, 0, wz]} rotation={[0, ry, 0]}>
          <mesh position={[0, y0 + h / 2, 0.01]} material={m.window}>
            <planeGeometry args={[w, h]} />
          </mesh>
          <mesh position={[0, y0 + h, 0.01]} material={m.window}>
            <circleGeometry args={[w / 2, 16, 0, Math.PI]} />
          </mesh>
          <mesh position={[0, y0 + h / 2 + w / 4, -T - 0.01]} rotation={[0, Math.PI, 0]} material={m.window}>
            <planeGeometry args={[w, h + w / 2]} />
          </mesh>
          <Box size={[w + 0.4, 0.14, 0.32]} position={[0, y0 - 0.07, 0.1]} mat={m.stone} />
          <SnowCap size={[w + 0.35, 0.14, 0.3]} position={[0, y0, 0.1]} />
        </group>
      ))}
    </group>
  )
}

function Building() {
  const m = useMats()
  const x = useExtra()
  const iw = 14 - 2 * T
  const lintelH = H - DOOR_H
  const sideW = 7 - DOOR_HALF
  const trim = (y: number, h: number, out: number) => (
    <>
      <Box size={[sideW + 0.1, h, T + out]} position={[-(DOOR_HALF + sideW / 2), y, FRONT_Z - T / 2 + out / 2]} mat={m.stone} />
      <Box size={[sideW + 0.1, h, T + out]} position={[DOOR_HALF + sideW / 2, y, FRONT_Z - T / 2 + out / 2]} mat={m.stone} />
      <Box size={[14 + out * 2, h, T + out]} position={[0, y, BACK_Z + T / 2 - out / 2]} mat={m.stone} />
      {[-1, 1].map((s) => (
        <Box key={s} size={[T + out, h, 11 + out * 2]} position={[s * (7 - T / 2 + out / 2), y, CZ]} mat={m.stone} />
      ))}
    </>
  )
  return (
    <group>
      {/* walls (each solid) */}
      <Box size={[14, H, T]} position={[0, H / 2, BACK_Z + T / 2]} mat={x.brick} solid />
      <Box size={[T, H, 11 - 2 * T]} position={[-7 + T / 2, H / 2, CZ]} mat={x.brick} solid />
      <Box size={[T, H, 11 - 2 * T]} position={[7 - T / 2, H / 2, CZ]} mat={x.brick} solid />
      <Box size={[sideW, H, T]} position={[-(DOOR_HALF + sideW / 2), H / 2, FRONT_Z - T / 2]} mat={x.brick} solid />
      <Box size={[sideW, H, T]} position={[DOOR_HALF + sideW / 2, H / 2, FRONT_Z - T / 2]} mat={x.brick} solid />
      <Box size={[DOOR_HALF * 2, lintelH, T]} position={[0, DOOR_H + lintelH / 2, FRONT_Z - T / 2]} mat={x.brick} solid />
      {/* stone plinth + cornice */}
      {trim(0.3, 0.6, 0.08)}
      {trim(H - 0.15, 0.3, 0.16)}
      {/* corner quoins */}
      {[-7, 7].flatMap((qx) =>
        [FRONT_Z, BACK_Z].map((qz) => <Box key={`${qx}${qz}`} size={[0.6, H, 0.6]} position={[qx, H / 2, qz]} mat={m.stone} />),
      )}
      {/* roof + chimney */}
      <group position={[0, 0, CZ]}>
        <GableRoof w={14} d={11} y={H} pitch={0.55} overhang={0.6} />
      </group>
      <Box size={[1.4, 3.2, 1.0]} position={[0, 6.0, -7.9]} mat={m.stone} />
      <Box size={[1.6, 0.2, 1.2]} position={[0, 7.7, -7.9]} mat={m.darkStone} />
      <SnowCap size={[1.6, 0.35, 1.2]} position={[0, 7.8, -7.9]} />
      {/* floor */}
      <Box size={[iw, 0.04, 11 - 2 * T]} position={[0, 0.02, CZ]} mat={m.wood} shadow={false} />
      {/* portico */}
      <Box size={[4.6, 0.12, 2.2]} position={[0, 0.06, FRONT_Z + 1.1]} mat={m.stone} solid />
      {[-1.85, 1.85].map((cx) => (
        <Cyl key={cx} r={0.2} rBottom={0.24} h={3.6} position={[cx, 1.8, FRONT_Z + 1.0]} mat={m.stone} solid />
      ))}
      <Box size={[4.8, 0.32, 1.9]} position={[0, 3.76, FRONT_Z + 0.85]} mat={m.stone} />
      <SnowCap size={[4.8, 0.3, 1.9]} position={[0, 3.92, FRONT_Z + 0.85]} />
      <Text font={FONT_DISPLAY} fontSize={0.26} color="#3a2a22" position={[0, 3.76, FRONT_Z + 1.81]} anchorY="middle" letterSpacing={0.12}>
        LIBRARY
      </Text>
      {/* doors, swung open flat against the facade */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[1.3, 3.2, 0.08]} position={[s * (DOOR_HALF + 0.7), 1.6, FRONT_Z + 0.06]} mat={m.redWood} />
          <Cyl r={0.06} h={0.08} position={[s * (DOOR_HALF + 1.2), 1.4, FRONT_Z + 0.13]} rotation={[Math.PI / 2, 0, 0]} mat={m.brass} seg={8} />
        </group>
      ))}
    </group>
  )
}

function Fireplace() {
  const m = useMats()
  const x = useExtra()
  const flames = useRef<(THREE.Mesh | null)[]>([])
  const light = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    flames.current.forEach((f, i) => {
      if (!f) return
      const k = 1 + 0.22 * Math.sin(t * 9 + i * 2.1) + 0.1 * Math.sin(t * 23 + i * 5)
      f.scale.set(1 + 0.08 * Math.sin(t * 13 + i), k, 1 + 0.08 * Math.sin(t * 11 + i))
    })
    if (light.current) light.current.intensity = 42 + 7 * Math.sin(t * 8.3) + 4 * Math.sin(t * 21.7)
  })
  const fz = -7.55
  const logs = useMemo(
    () => [
      { m: mx([0, 0.22, fz], [0.09, 1.0, 0.09], [0, 0.3, Math.PI / 2]) },
      { m: mx([0, 0.22, fz + 0.05], [0.08, 0.95, 0.08], [0, -0.35, Math.PI / 2]) },
      { m: mx([0.05, 0.36, fz], [0.07, 0.8, 0.07], [0, 0.05, Math.PI / 2]) },
    ],
    [],
  )
  const flameDefs: [number, number, number, THREE.Material][] = [
    [-0.22, 0.42, 0.55, x.fire],
    [0.2, 0.36, 0.5, x.fire],
    [0, 0.3, 0.7, x.fire],
    [0.02, 0.2, 0.45, x.fireCore],
  ]
  return (
    <group>
      {/* surround: two jambs, header, chimney breast, sooty recess */}
      {[-1.2, 1.2].map((jx) => (
        <Box key={jx} size={[0.8, 1.5, 0.8]} position={[jx, 0.75, -7.6]} mat={m.stone} solid />
      ))}
      <Box size={[3.2, 1.5, 0.8]} position={[0, 2.25, -7.6]} mat={m.stone} solid />
      <Box size={[2.4, 1.6, 0.6]} position={[0, 3.8, -7.7]} mat={m.darkStone} />
      <Box size={[1.6, 1.5, 0.1]} position={[0, 0.75, -7.95]} mat={x.soot} />
      <CuboidCollider args={[0.8, 0.75, 0.38]} position={[0, 0.75, -7.6]} />
      <Box size={[3.6, 0.16, 0.55]} position={[0, 3.05, -7.1]} mat={m.darkWood} />
      <Box size={[3.4, 0.1, 0.9]} position={[0, 0.05, -6.75]} mat={m.darkStone} solid />
      {/* fire */}
      <Batch items={logs} mat={m.bark} geo={x.cyl} />
      {flameDefs.map(([fx, r, h, mat], i) => (
        <mesh key={i} ref={(el) => void (flames.current[i] = el)} position={[fx, 0.3 + h / 2, fz]} material={mat}>
          <coneGeometry args={[r * 0.5, h, 7]} />
        </mesh>
      ))}
      <Box size={[1.0, 0.05, 0.4]} position={[0, 0.13, fz]} mat={x.fire} shadow={false} />
      <pointLight ref={light} position={[0, 1.2, -6.4]} color="#ff9a4a" intensity={42} distance={15} decay={2} />
      {/* stockings + candles on the mantel */}
      {[-0.9, 0.9].map((sx, i) => (
        <group key={sx} position={[sx, 2.6, -6.82]}>
          <Box size={[0.26, 0.5, 0.08]} position={[0, 0, 0]} mat={i ? m.fabricGreen : m.fabricRed} />
          <Box size={[0.3, 0.12, 0.1]} position={[0, 0.25, 0]} mat={m.snow} />
          <Box size={[0.24, 0.14, 0.08]} position={[0.1, -0.22, 0]} mat={i ? m.fabricGreen : m.fabricRed} />
        </group>
      ))}
      {[-1.5, 1.5].map((cx) => (
        <group key={cx} position={[cx, 3.13, -7.05]}>
          <Cyl r={0.05} h={0.26} position={[0, 0.13, 0]} mat={m.plaster} seg={8} />
          <Box size={[0.05, 0.08, 0.05]} position={[0, 0.31, 0]} mat={m.window} shadow={false} />
        </group>
      ))}
    </group>
  )
}

function Furniture() {
  const m = useMats()
  const x = useExtra()
  const { boards, books } = useMemo(buildShelves, [])
  // reading-table legs, two side chairs, side table, rolling ladder, outdoor bench boards
  const wood = useMemo(() => {
    const out: Item[] = []
    const tx = -2.6
    const tz = -3.2
    for (const sx of [-0.9, 0.9]) for (const sz of [-0.4, 0.4]) out.push({ m: mx([tx + sx, 0.38, tz + sz], [0.09, 0.76, 0.09]) })
    for (const [cx, cz, s] of [
      [tx - 0.4, tz + 0.95, 1],
      [tx + 0.4, tz - 0.95, -1],
    ] as [number, number, number][]) {
      out.push({ m: mx([cx, 0.48, cz], [0.5, 0.06, 0.5]) })
      out.push({ m: mx([cx, 0.85, cz + s * 0.23], [0.5, 0.7, 0.05]) })
      for (const lx of [-0.21, 0.21]) for (const lz of [-0.21, 0.21]) out.push({ m: mx([cx + lx, 0.24, cz + lz], [0.05, 0.48, 0.05]) })
    }
    // ladder leaning on the left tall shelf
    const lad = mx([-4.95, 0, -3.6], [1, 1, 1], [0, 0, 0.24])
    for (const lz of [-0.26, 0.26]) out.push({ m: lad.clone().multiply(mx([0, 1.78, lz], [0.07, 3.55, 0.07])) })
    for (let i = 0; i < 9; i++) out.push({ m: lad.clone().multiply(mx([0, 0.32 + i * 0.37, 0], [0.05, 0.05, 0.52])) })
    // outdoor bench
    out.push({ m: mx([-5.5, 0.46, 6], [1.8, 0.08, 0.5]) })
    out.push({ m: mx([-5.5, 0.82, 5.76], [1.8, 0.36, 0.06], [-0.12, 0, 0]) })
    return out
  }, [])
  return (
    <group>
      <Batch items={boards} mat={m.darkWood} geo={x.box} />
      <Batch items={books} mat={x.tint} geo={x.box} />
      <Batch items={wood} mat={m.wood} geo={x.box} />
      {/* shelf colliders (the low row is solid only below the emptied compartment) */}
      <CuboidCollider args={[0.35, 1.75, 3.5]} position={[-6.15, 1.75, -3.7]} />
      <CuboidCollider args={[2.25, 1.75, 0.35]} position={[-4.25, 1.75, -7.65]} />
      <CuboidCollider args={[2.25, 1.75, 0.35]} position={[4.25, 1.75, -7.65]} />
      <CuboidCollider args={[LOW_SHELF.d / 2, 0.54, LOW_SHELF.w / 2]} position={[LOW_SHELF.x, 0.54, LOW_SHELF.z]} />
      {/* brass ladder rail along the top of the left shelf */}
      <Cyl r={0.03} h={7} position={[-5.72, 3.42, -3.7]} rotation={[Math.PI / 2, 0, 0]} mat={m.brass} seg={6} shadow={false} />

      {/* rug */}
      <Box size={[4.2, 0.02, 3.2]} position={[0.9, 0.05, -5.3]} mat={m.fabricRed} shadow={false} />
      <Box size={[3.7, 0.022, 2.7]} position={[0.9, 0.052, -5.3]} mat={x.rugGold} shadow={false} />
      <Box size={[3.4, 0.024, 2.4]} position={[0.9, 0.054, -5.3]} mat={m.fabricRed} shadow={false} />

      {/* big armchair facing the fire; the seat cushion top is at y 0.6 */}
      <group position={[CHAIR.x, 0, CHAIR.z]} rotation={[0, Math.PI, 0]}>
        <Box size={[1.5, 0.45, 1.1]} position={[0, 0.27, 0]} mat={m.fabricGreen} solid />
        <Box size={[1.0, 0.15, 0.8]} position={[0, 0.525, 0.15]} mat={m.fabricGreen} solid />
        <Box size={[1.5, 1.2, 0.3]} position={[0, 0.95, -0.4]} mat={m.fabricGreen} solid />
        {[-1, 1].map((s) => (
          <group key={s}>
            <Box size={[0.25, 0.36, 1.1]} position={[s * 0.625, 0.66, 0]} mat={m.fabricGreen} solid />
            <Cyl r={0.15} h={1.1} position={[s * 0.625, 0.84, 0]} rotation={[Math.PI / 2, 0, 0]} mat={m.fabricGreen} />
          </group>
        ))}
      </group>
      {/* its throw cushion, knocked onto the rug */}
      <Box size={[0.45, 0.14, 0.45]} position={[CHAIR.x - 1.15, 0.13, CHAIR.z - 0.5]} rotation={[0, 0.5, 0]} mat={m.fabricRed} />
      {/* side table with a cocoa mug */}
      <Cyl r={0.3} h={0.05} position={[CHAIR.x + 1.25, 0.62, CHAIR.z]} mat={m.darkWood} solid />
      <Cyl r={0.05} h={0.6} position={[CHAIR.x + 1.25, 0.3, CHAIR.z]} mat={m.darkWood} seg={6} solid />
      <Cyl r={0.07} rBottom={0.06} h={0.14} position={[CHAIR.x + 1.2, 0.71, CHAIR.z + 0.05]} mat={m.plaster} seg={10} />

      {/* reading table + green banker's lamp */}
      <Box size={[2.0, 0.08, 1.0]} position={[-2.6, 0.8, -3.2]} mat={m.darkWood} />
      <CuboidCollider args={[1.0, 0.42, 0.5]} position={[-2.6, 0.42, -3.2]} />
      <group position={[-1.9, 0.84, -2.95]}>
        <Cyl r={0.12} h={0.04} position={[0, 0.02, 0]} mat={m.brass} seg={10} />
        <Cyl r={0.02} h={0.42} position={[0, 0.23, 0]} mat={m.brass} seg={6} />
        <mesh position={[0, 0.46, 0]} material={m.fabricGreen} castShadow>
          <cylinderGeometry args={[0.1, 0.22, 0.16, 12, 1, true]} />
        </mesh>
        <Box size={[0.12, 0.06, 0.12]} position={[0, 0.39, 0]} mat={m.window} shadow={false} />
      </group>
      {/* chair colliders */}
      <CuboidCollider args={[0.28, 0.5, 0.28]} position={[-3.0, 0.5, -2.25]} />
      <CuboidCollider args={[0.28, 0.5, 0.28]} position={[-2.2, 0.5, -4.15]} />
    </group>
  )
}

function Outside() {
  const m = useMats()
  const x = useExtra()
  const flags = useMemo(() => {
    const r = rng(7)
    const out: Item[] = []
    for (let z = FRONT_Z + 2.6; z < 13.5; z += 0.85) {
      for (const s of [-0.5, 0.5]) out.push({ m: mx([s + (r() - 0.5) * 0.3, 0.02, z + (r() - 0.5) * 0.2], [0.34 + r() * 0.12, 0.04, 0.3 + r() * 0.1]) })
    }
    return out
  }, [])
  return (
    <group>
      <Batch items={flags} mat={m.darkStone} geo={x.cyl} />
      {/* lampposts */}
      {[-3.2, 3.2].map((lx) => (
        <group key={lx} position={[lx, 0, 7.5]}>
          <Cyl r={0.18} h={0.3} position={[0, 0.15, 0]} mat={m.metal} seg={8} />
          <Cyl r={0.07} h={3.0} position={[0, 1.5, 0]} mat={m.metal} seg={8} solid />
          <Box size={[0.32, 0.45, 0.32]} position={[0, 3.2, 0]} mat={m.window} shadow={false} />
          <Cyl r={0.05} rBottom={0.3} h={0.25} position={[0, 3.55, 0]} mat={m.metal} seg={8} />
          <SnowCap size={[0.5, 0.16, 0.5]} position={[0, 3.66, 0]} />
        </group>
      ))}
      {/* bench (boards are in the furniture batch) */}
      {[-0.8, 0.8].map((dx) => (
        <Box key={dx} size={[0.08, 0.45, 0.5]} position={[-5.5 + dx, 0.22, 6]} mat={m.metal} />
      ))}
      <SnowCap size={[1.8, 0.12, 0.45]} position={[-5.5, 0.5, 6.05]} />
      <CuboidCollider args={[0.95, 0.5, 0.32]} position={[-5.5, 0.5, 5.95]} />
      {/* book-return box */}
      <group position={[RETURN_BOX.x, 0, RETURN_BOX.z]}>
        <Box size={[0.9, 0.15, 0.8]} position={[0, 0.075, 0]} mat={m.metal} />
        <Box size={[0.8, 1.0, 0.7]} position={[0, 0.65, 0]} mat={x.postBlue} solid />
        <Cyl r={0.4} h={0.7} position={[0, 1.15, 0]} rotation={[Math.PI / 2, 0, 0]} mat={x.postBlue} seg={14} />
        <Box size={[0.5, 0.05, 0.03]} position={[0, 1.0, 0.36]} mat={x.soot} />
        <Text font={FONT_BODY} fontSize={0.085} color="#f3ead6" position={[0, 0.72, 0.36]} anchorY="middle">
          BOOK RETURN
        </Text>
        <SnowCap size={[0.75, 0.3, 0.75]} position={[0, 1.48, 0]} />
        <CuboidCollider args={[0.4, 0.2, 0.36]} position={[0, 1.35, 0]} />
      </group>
    </group>
  )
}

export function Library() {
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        <Building />
        <Windows />
        <Fireplace />
        <Furniture />
        <Outside />
        <NameSign text="Cozy Library" position={[0, 0, 15.5]} width={4.6} />
        <Pine position={[-12, 0, -7]} scale={0.7} />
        <Pine position={[12, 0, -9]} scale={0.65} rot={1.2} />
        <Pine position={[-11.5, 0, 7.5]} scale={0.55} rot={2.1} />
        <Pine position={[12.5, 0, 4.5]} scale={0.5} rot={0.4} />
        <Pine position={[-8, 0, -13]} scale={0.6} rot={2.8} />
        <Pine position={[8.5, 0, -14]} scale={0.55} rot={0.9} />
      </RigidBody>
    </group>
  )
}
