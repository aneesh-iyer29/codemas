/**
 * The bakery sector (10 o'clock), "Sugarplum Hollow": a fairy-tale land where the snow is frosting. Gumdrop
 * hummocks and cotton-candy groves, candy-cane trees, lollipop flowers and peppermint boulders, a frozen chocolate
 * river that pours from a brownie cliff in the hills into a plunge pool and winds past the bakery under wafer
 * bridges, the gingerbread village, the giant cupcake on its plateau, the rock-candy grotto, the gumball machine and
 * the lollipop grove's tea party.
 * Placement: ./bakery/layout.ts. Props: ./bakery/props.ts, ./bakery/landmarks.ts. Materials: ./bakery/mats.ts.
 * Everything here is in world coordinates.
 */
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { groundHeight } from '../shape'
import { glowMaterial, groundDisc, InstancedProps, StaticColliders, type Item, type Prop, type Shape } from './scatter'
import { FONT_DISPLAY } from '../places/kit'
import { polar } from './frame'
import { POND, RIVER, VILLAGE } from './biomes/bakery'
import { noise } from './biomes/util'
import * as PR from './bakery/props'
import * as LM from './bakery/landmarks'
import { candy, choco, crystal, frost, plain, pour, pourMatte, pourTime, puff } from './bakery/mats'
import { meshHeight, ribbon } from './bakery/ribbon'
import { clearCorridor, clearSpans, pointsClear, propBox } from './bakery/corridor'
import { clearLane, laneOn, type LaneCleared } from './bakery/laneClear'
import { HOUR, makeLayout, type Layout } from './bakery/layout'

export { HOUR }

// ---------------------------------------------------------------------------------------------------------------------
// Instanced families: which prop, which material, whether it casts shadows, whether it's culled with distance

type Fam = { prop: () => Prop; mat: () => THREE.Material; shadow?: boolean; cull?: number; also?: string[] }
const FAMS: Record<string, Fam> = {
  // big silhouettes (one mesh each, shadows)
  cottonTrees: { prop: PR.cottonTreeProp, mat: plain, shadow: true },
  caneTrees: { prop: PR.caneTreeProp, mat: candy, shadow: true },
  lollies: { prop: PR.lollyProp, mat: candy, shadow: true },
  coneTrees: { prop: PR.coneTreeProp, mat: candy, shadow: true },
  cupcakes: { prop: PR.cupcakeProp, mat: candy, shadow: true, also: ['giantCupcakes'] },
  gumdropsBig: { prop: PR.gumdropBigProp, mat: candy, shadow: true, also: ['giantGumdrops'] },
  mints: { prop: PR.mintProp, mat: candy, shadow: true },
  cookies: { prop: PR.cookieWholeProp, mat: frost, shadow: true },
  cookieBitten: { prop: PR.cookieBittenProp, mat: frost, shadow: true },
  // mid-sized (one mesh each)
  mintDiscs: { prop: PR.mintDiscProp, mat: candy },
  gingers: { prop: PR.gingerProp, mat: frost },
  macarons: { prop: PR.macaronProp, mat: plain },
  donuts: { prop: PR.donutProp, mat: plain },
  donutStand: { prop: PR.donutStandProp, mat: plain },
  crystals: { prop: PR.crystalProp, mat: crystal, also: ['giantCrystals'] },
  chunks: { prop: PR.chunkProp, mat: choco },
  truffles: { prop: PR.truffleProp, mat: choco },
  marshmallows: { prop: PR.marshmallowProp, mat: frost },
  sugarCookies: { prop: PR.sugarCookieProp, mat: plain },
  pinSticks: { prop: PR.stickProp, mat: candy },
  giantCanes: { prop: PR.giantCaneProp, mat: candy },
  giantLollies: { prop: PR.giantLollyProp, mat: candy },
  // small and many: culled in chunks with distance
  shrubs: { prop: PR.shrubProp, mat: frost, cull: 230 },
  gumdrops: { prop: PR.gumdropProp, mat: candy, cull: 170 },
  canes: { prop: PR.caneProp, mat: candy, cull: 160 },
  lollyFlowers: { prop: PR.lollyFlowerProp, mat: candy, cull: 150 },
  kisses: { prop: PR.kissProp, mat: plain, cull: 140 },
  mushrooms: { prop: PR.mushroomProp, mat: plain, cull: 130 },
  candyCorn: { prop: PR.candyCornProp, mat: candy, cull: 120 },
  pebbles: { prop: PR.pebbleProp, mat: candy, cull: 100 },
  sprinkles: { prop: PR.sprinkleProp, mat: candy, cull: 80 },
}
const CELL = 180

/** One instanced family: solid parts in `mat`, glowing parts (lanterns, windows) unlit and untinted. */
function Family({ name, prop, mat, items, shadow = false, cull }: { name: string; prop: Prop; mat: THREE.Material; items: Item[]; shadow?: boolean; cull?: number }) {
  const bare = useMemo(() => (prop.glow ? items.map((it) => ({ ...it, color: undefined })) : items), [prop, items])
  if (!items.length) return null
  return (
    <>
      {prop.solid && <InstancedProps name={name} geometry={prop.solid} material={mat} items={items} castShadow={shadow} cull={cull} cell={CELL} />}
      {prop.glow && <InstancedProps name={`${name}~glow`} geometry={prop.glow} material={glowMaterial()} items={bare} receiveShadow={false} cull={cull} cell={CELL} />}
    </>
  )
}

/** A one-off landmark (solid + glow) at a place. `order` 'YXZ' = yaw first, then pitch/roll in the prop's own frame. */
function One({ name, prop, mat, x, y, z, ry = 0, rx = 0, rz = 0, order = 'XYZ', s = 1, shadow = true, children }: {
  name: string; prop: Prop; mat: THREE.Material; x: number; y: number; z: number; ry?: number; rx?: number; rz?: number
  order?: THREE.EulerOrder; s?: number; shadow?: boolean; children?: ReactNode
}) {
  const e = useMemo(() => new THREE.Euler(rx, ry, rz, order), [rx, ry, rz, order])
  return (
    <group name={name} position={[x, y, z]} rotation={e} scale={s}>
      {prop.solid && <mesh name={name} geometry={prop.solid} material={mat} castShadow={shadow} receiveShadow />}
      {prop.glow && <mesh name={`${name}~glow`} geometry={prop.glow} material={glowMaterial()} />}
      {children}
    </group>
  )
}

/** Ground height under a point given in a placed prop's own frame (yaw ry), relative to the prop's origin. */
const bedUnder = (pl: { x: number; y: number; z: number; ry?: number }) => (lx: number, lz: number) => {
  const c = Math.cos(pl.ry ?? 0), s = Math.sin(pl.ry ?? 0)
  return groundHeight(pl.x + lx * c + lz * s, pl.z - lx * s + lz * c) - pl.y
}

// ---------------------------------------------------------------------------------------------------------------------
// Ground ribbons: the caramel path, the frozen chocolate river, the flowing stream above the falls, the pond

const _tc = new THREE.Color()
const SLAB = ['#e9b76f', '#e4ae63', '#edbe79', '#e1a95f']
/** Caramel slabs, 1.2 m long and half the path wide, staggered, with soft joints and toffee edges. */
function caramel(u: number, v: number, out: THREE.Color) {
  const k = Math.min(5, Math.floor(u * 6))
  if (k === 0 || k === 5) {
    out.set('#c98d4a')
    return
  }
  const half = k < 3 ? 0 : 1
  const j = Math.floor(v / 0.3 + half * 2)
  if (j % 4 === 0) out.set('#d29a55')
  else out.set(SLAB[(Math.floor(j / 4) * 3 + half * 5 + (k % 2)) % SLAB.length])
}
/** Frozen chocolate, marbled with milk-chocolate swirls (smooth, per vertex); the rims go to the banks' milk chocolate. */
function marble(u: number, v: number, out: THREE.Color) {
  // swirl bands bent by soft noise, so they never repeat
  const s = Math.sin(v * 0.2 + noise(v * 0.045 + 3.1, u * 1.7 - 5.3) * 4.5 + u * 3.2)
  out.set('#56301c').lerp(_tc.set(s > 0 ? '#7d4c2c' : '#3f2113'), Math.min(1, Math.abs(s) * 0.8))
  // pale sugar bloom in irregular patches
  const f = noise(v * 0.11 - 7.7, u * 2.6 + 1.9)
  if (f > 0.42) out.lerp(_tc.set('#b58866'), Math.min(0.45, (f - 0.42) * 1.6))
  const e = Math.abs(u - 0.5) * 2
  if (e > 0.62) out.lerp(_tc.set('#74452a'), Math.min(1, (e - 0.62) * 2.4))
}
function flowing(u: number, v: number, out: THREE.Color) {
  const s = Math.sin(v * 0.4 + u * 9.0)
  out.set('#5e341f').lerp(_tc.set('#7a4528'), 0.5 + 0.5 * s)
}

/** The caramel path's width (m) and how many vertices it has across. */
const PATH_W = 4.6, PATH_ACROSS = 6
/** The caramel path's ribbons, from the arch to the bakery: one each side of the wafer bridge, cut at the railway. */
export function caramelPath(L: Layout) {
  const rb = Math.hypot(L.bridge.x, L.bridge.z)
  const seg = (r0: number, r1: number) => {
    const n = Math.max(1, Math.ceil((r1 - r0) / 4))
    const pts: [number, number][] = []
    for (let i = 0; i <= n; i++) {
      const p = polar(HOUR, r0 + ((r1 - r0) * i) / n, 0)
      pts.push([p.x, p.z])
    }
    return ribbon(pts, () => PATH_W, { across: PATH_ACROSS, step: 0.3, lift: 0.06, onMesh: true, paint: caramel })
  }
  // the railway crosses the path: it stops short of the corridor either side and of the halt's reserve (its every
  // vertex across clears them, bakery/corridor.ts)
  const xz: number[] = []
  const rowClear = (r: number) => {
    const c = polar(HOUR, r, 0), ux = c.x / r, uz = c.z / r
    xz.length = 0
    for (let k = 0; k <= PATH_ACROSS; k++) {
      const s = (k / PATH_ACROSS - 0.5) * PATH_W
      xz.push(c.x - uz * s, c.z + ux * s)
    }
    return pointsClear(xz)
  }
  return [
    [100.5, rb - L.bridge.len / 2 + 0.4],
    [rb + L.bridge.len / 2 - 0.4, 309],
  ].flatMap(([r0, r1]) => clearSpans(r0, r1, rowClear).map(([a, b]) => seg(a, b)))
}

/** A strip over the river's bed between two river indices, lying on the drawn ground (rows every 1.5 m). */
function riverStrip(i0: number, i1: number, pad: number, lift: number, paint: (u: number, v: number, out: THREE.Color) => void, across = 10, hug = 0) {
  const src = RIVER.slice(i0, i1 + 1)
  const pts: [number, number][] = [], ws: number[] = []
  for (let i = 0; i < src.length; i++) {
    const p = src[i]
    pts.push([p.x, p.z])
    ws.push(p.w)
    const q = src[i + 1]
    if (q) {
      pts.push([(p.x + q.x) / 2, (p.z + q.z) / 2])
      ws.push((p.w + q.w) / 2)
    }
  }
  return ribbon(pts, (_v, i) => 2 * (ws[i] + pad), { exact: true, across, lift, smooth: true, onMesh: true, hug, paint })
}
/** The frozen river from the plunge pool's outflow to the pond: wider than the bed, so its milk-chocolate rims lie up on the banks. */
function riverIce(L: Layout) {
  // from just downstream of the pool's centre (under the pool's surface)
  let i0 = RIVER.findIndex((p) => p.r < Math.hypot(L.falls.x, L.falls.z) - 2)
  if (i0 < 0) i0 = 0
  let i1 = RIVER.length - 1
  while (i1 > i0 && Math.hypot(RIVER[i1].x - POND.x, RIVER[i1].z - POND.z) < POND.R - 3) i1--
  return riverStrip(i0, i1, 1.1, 0.07, marble, 14, 0.45)
}
/** The flowing stream in the hanging valley above the falls, in three pieces (each hugs its own stretch). */
function stream() {
  let i1 = RIVER.findIndex((p) => p.r < 647.5)
  if (i1 < 3) i1 = 3
  const a = Math.round(i1 / 3), b = Math.round((2 * i1) / 3)
  const parts = [riverStrip(0, a, 0.3, 0.08, flowing), riverStrip(a, b, 0.3, 0.08, flowing), riverStrip(b, i1, 0.3, 0.08, flowing)]
  // streaks: one every ~6 m, continuous from piece to piece (the pour shader slides them toward +v)
  let acc = 0
  for (const g of parts) {
    const uv = g.attributes.uv as THREE.BufferAttribute
    let len = 0
    for (let i = 0; i < uv.count; i++) {
      len = Math.max(len, uv.getY(i))
      uv.setY(i, (uv.getY(i) + acc) * 0.12)
    }
    acc += len
  }
  return parts
}
function pondIce() {
  const g = groundDisc(POND.x, POND.z, POND.R - 3.4, { seg: 30, rings: 5, lift: 0.05, flatY: groundHeight(POND.x, POND.z), wobble: 0.08, seed: 3 })
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - POND.x, z = p.getZ(i) - POND.z
    marble(0.5 + Math.sin(x * 0.3) * 0.2, z * 3 + x * 1.3, c)
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

// ---------------------------------------------------------------------------------------------------------------------
// Critters and spray (all animated from the one useFrame below; nothing allocated per frame)

const _o = new THREE.Object3D()
const _col = new THREE.Color()
const _cam0 = new THREE.Vector3()
const near = (cam: THREE.Vector3, x: number, z: number, lim: number) => (cam.x - x) ** 2 + (cam.z - z) ** 2 < lim * lim
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const PALETTE_FLY = ['#ff6fa8', '#ffd23f', '#7fd3ff', '#9b6bff', '#2fd18a', '#ff8a2a']
const PALETTE_PIN = ['#ff4f86', '#ff8a2a', '#9b6bff', '#2fb36a', '#2f9be0', '#e8344e', '#ffbf1f']
const SMOKE_PER = 5, MIST_PER = 2

/** Dev check: meshHeight() mirrors the drawn ground's grid; warn (once) if the ground ever changes under it. */
function useGroundGridCheck() {
  const scene = useThree((s) => s.scene)
  useLayoutEffect(() => {
    if (!import.meta.env.DEV) return
    const id = requestAnimationFrame(() => {
      let worst = 0
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        const g = m.isMesh ? (m.geometry as THREE.BufferGeometry & { parameters?: { widthSegments?: number } }) : null
        if (!g || g.type !== 'PlaneGeometry' || (g.parameters?.widthSegments ?? 0) < 200) return
        // vertices inside the walkable land only (past it the ground tucks its corners away under the far terrain)
        const p = g.attributes.position
        for (let k = 1; k < 96; k++) {
          const i = Math.floor((p.count * k) / 96)
          const x = p.getX(i), z = p.getZ(i)
          if (x * x + z * z > 540 * 540) continue
          worst = Math.max(worst, Math.abs(p.getY(i) - meshHeight(x, z)))
        }
      })
      if (worst > 0.05) console.warn(`bakery: the ground's grid no longer matches ribbon.meshHeight (off by ${worst.toFixed(2)} m): update ribbon.ts`)
    })
    return () => cancelAnimationFrame(id)
  }, [scene])
}

/**
 * The layout's instanced families as drawn (each with its prop), the path lamps and every collider (the layout's and
 * the grotto's big crystals), with the railway's corridor taken out (bakery/corridor.ts: whatever the layout put within
 * 6 m of the line or in the halt's reserve goes, with the colliders it owns). Pure: a test runs it in Node.
 */
export function placedParts(L: Layout) {
  const fam = Object.entries(FAMS).map(([name, f]) => {
    let items = [...(L.items[name] ?? [])]
    for (const extra of f.also ?? []) items = items.concat(L.items[extra] ?? [])
    if (name === 'gumdropsBig') items = items.concat(L.stones)
    if (name === 'cookieBitten') items.push({ ...L.bigCookie, s: 2.1 })
    return { name, f, prop: f.prop(), items }
  })
  const grotto = LM.grottoProp()
  const shapes: Shape[] = [...L.shapes]
  {
    const c = Math.cos(L.grotto.ry), s = Math.sin(L.grotto.ry)
    for (const [lx, lz, r] of grotto.posts) {
      const x = L.grotto.x + lx * c + lz * s, z = L.grotto.z - lx * s + lz * c
      shapes.push({ kind: 'cyl', x, y: L.grotto.y + 3, z, r: Math.max(0.5, r), hh: 3.2 })
    }
  }
  const lamp = PR.lampProp()
  const cleared = clearCorridor(
    { ...Object.fromEntries(fam.map((e) => [e.name, e.items])), lamps: L.lamps },
    { ...Object.fromEntries(fam.map((e) => [e.name, propBox(e.prop)])), lamps: propBox(lamp) },
    shapes,
  )
  for (const e of fam) e.items = cleared.items[e.name]
  // with the gingerbread feature on, Gingerbread Lane's plots and posts are cleared too (bakery/laneClear.ts); the lamps
  // stay, framing the lane
  let shapesKept = cleared.shapes
  let lane: LaneCleared['removed'] | null = null
  if (laneOn()) {
    const c = clearLane(Object.fromEntries(fam.map((e) => [e.name, e.items])), Object.fromEntries(fam.map((e) => [e.name, propBox(e.prop)])), shapesKept)
    for (const e of fam) e.items = c.items[e.name]
    shapesKept = c.shapes
    lane = c.removed
  }
  // a pinwheel's head spins apart from its stick (the critters): it goes where its stick went
  const sticks = new Set((fam.find((e) => e.name === 'pinSticks')?.items ?? []).map((it) => `${it.x},${it.z}`))
  const pinwheels = L.critters.pinwheels.filter((p) => sticks.has(`${p.x},${p.z}`))
  return { fam, grotto, lamp, lamps: cleared.items.lamps, shapes: shapesKept, removed: cleared.removed, lane, pinwheels }
}

export function BakerySector() {
  const L = useMemo(() => makeLayout(), [])
  useGroundGridCheck()

  const built = useMemo(() => {
    const { fam, grotto, lamp, lamps, shapes, pinwheels } = placedParts(L)
    const cup = LM.giantCupcake()
    const gumball = LM.gumballMachine()
    // the plunge pool (world space): its streaks fan out from where the curtain meets it
    const F = L.falls
    const cz = LM.FALLS_FACE + 2.2
    const pool = LM.fallsPool(F.x, F.z, F.R - 1.3, F.y + 0.5, F.x + Math.sin(F.ry) * cz, F.z + Math.cos(F.ry) * cz, meshHeight)
    return {
      fam,
      shapes,
      lamps,
      pinwheels,
      arch: LM.caneArch(),
      cup,
      grotto,
      gumball,
      cliff: LM.fallsCliff(F.lip, F.depth),
      curtain: LM.fallsCurtain(F.lip),
      top: LM.fallsTop(F.lip, F.depth),
      pool,
      bridge: LM.waferBridge(L.bridge.len, L.bridge.width, L.bridge.rise, bedUnder(L.bridge)),
      bridge2: LM.waferBridge(L.bridge2.len, L.bridge2.width, L.bridge2.rise, bedUnder(L.bridge2)),
      cottageA: LM.cottageA(),
      cottageB: LM.cottageB(),
      construction: LM.construction(),
      caneFence: LM.caneFence(),
      gate: LM.gumdropGate(3.6),
      tea: LM.teaParty(),
      snowman: LM.meltedSnowman(),
      sled: LM.waferSled(),
      fire: LM.campfire(),
      flame: LM.flameGeo(),
      chocBar: LM.chocBar(),
      lamp,
      wafer: PR.waferFenceProp(),
      tile: PR.tileProp(),
      path: caramelPath(L),
      ice: riverIce(L),
      stream: stream(),
      pond: pondIce(),
    }
  }, [L])

  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#eef8ff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.2, depthWrite: false }), [])

  // ---- critters ----------------------------------------------------------------------------------------------------
  const C = L.critters
  const pinwheels = built.pinwheels
  const nMice = C.mice.reduce((a, g) => a + g.n, 0)
  const nFlies = C.flies.reduce((a, g) => a + g.n, 0)
  const nSwallows = C.flocks.reduce((a, g) => a + g.n, 0)
  const nSmoke = C.smoke.length * SMOKE_PER + C.mist.length * MIST_PER
  const mice = useRef<THREE.InstancedMesh>(null)
  const flies = useRef<THREE.InstancedMesh>(null)
  const birds = useRef<THREE.InstancedMesh>(null)
  const swallows = useRef<THREE.InstancedMesh>(null)
  const smoke = useRef<THREE.InstancedMesh>(null)
  const pins = useRef<THREE.InstancedMesh>(null)
  const flame = useRef<THREE.Mesh>(null)

  const animate = useMemo(() => {
    const villageLift = (x: number, z: number) => (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 11 ? 0.09 : 0.02)
    // only re-upload an instance buffer when something in it moved
    const put = (m: THREE.InstancedMesh, k: number) => {
      _o.updateMatrix()
      m.setMatrixAt(k, _o.matrix)
    }
    return (t: number, cam: THREE.Vector3, force: boolean) => {
      // pink sugar mice scurrying round their loops
      const m = mice.current
      if (m) {
        let k = 0, dirty = false
        for (let gi = 0; gi < C.mice.length; gi++) {
          const g = C.mice[gi]
          if (!(force || near(cam, g.cx, g.cz, 220))) {
            k += g.n
            continue
          }
          dirty = true
          for (let i = 0; i < g.n; i++, k++) {
            const r = g.r + (i % 2) * 0.7
            const dir = g.speed < 0 ? -1 : 1
            const a = (t * g.speed * 2.1) / r + (i / g.n) * Math.PI * 2 + Math.sin(t * 0.9 + i * 2.1) * 0.3
            const x = g.cx + Math.cos(a) * r, z = g.cz + Math.sin(a) * r
            _o.position.set(x, groundHeight(x, z) + villageLift(x, z) + Math.abs(Math.sin(t * 13 + i)) * 0.05, z)
            _o.rotation.set(0, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), 0)
            _o.scale.setScalar(1.15)
            put(m, k)
          }
        }
        if (dirty) m.instanceMatrix.needsUpdate = true
      }
      // candy-paper butterflies
      const f = flies.current
      if (f) {
        let k = 0, dirty = false
        for (let gi = 0; gi < C.flies.length; gi++) {
          const g = C.flies[gi]
          if (!(force || near(cam, g.x, g.z, 200))) {
            k += g.n
            continue
          }
          dirty = true
          for (let i = 0; i < g.n; i++, k++) {
            const ph = i * 2.399
            const dir = i % 2 ? 1 : -1
            const a = t * (0.32 + (i % 3) * 0.11) * dir + ph
            const rr = g.r * (0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 0.21 + ph)))
            const x = g.x + Math.cos(a) * rr, z = g.z + Math.sin(a) * rr
            const y = Math.max(g.y, groundHeight(x, z) + 1.1) + Math.sin(t * 2.3 + ph) * 0.45
            _o.position.set(x, y, z)
            _o.rotation.set(0.25, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), Math.sin(t * 3 + ph) * 0.2)
            _o.scale.set(0.2 + 0.8 * Math.abs(Math.sin(t * 15 + ph)), 1, 1)
            _o.scale.multiplyScalar(1.5)
            put(f, k)
          }
        }
        if (dirty) f.instanceMatrix.needsUpdate = true
      }
      // songbirds bobbing on the lollipops (and the cookie robin on the village fence)
      const b = birds.current
      if (b) {
        let dirty = false
        for (let i = 0; i < C.perches.length; i++) {
          const p = C.perches[i]
          if (!force && !near(cam, p.x, p.z, 180)) continue
          const hop = Math.pow(Math.max(0, Math.sin(t * 2.1 + i * 1.7)), 10) * 0.14
          const look = Math.sin(t * 0.7 + i) * 0.6 + (Math.sin(t * 0.33 + i * 3) > 0.55 ? 1.3 : 0)
          _o.position.set(p.x, p.y + hop, p.z)
          _o.rotation.set(Math.sin(t * 5 + i) * 0.06, p.ry + look, 0)
          _o.scale.setScalar(1.35)
          put(b, i)
          dirty = true
        }
        if (dirty) b.instanceMatrix.needsUpdate = true
      }
      // sugar swallows wheeling overhead
      const s = swallows.current
      if (s) {
        let k = 0, dirty = false
        for (let gi = 0; gi < C.flocks.length; gi++) {
          const g = C.flocks[gi]
          if (!(force || near(cam, g.x, g.z, 320))) {
            k += g.n
            continue
          }
          dirty = true
          const dir = g.speed < 0 ? -1 : 1
          for (let i = 0; i < g.n; i++, k++) {
            const a = t * g.speed + (i / g.n) * Math.PI * 1.2 + Math.sin(i * 1.3) * 0.2
            const rr = g.r * (0.72 + 0.28 * Math.sin(i * 2.7))
            _o.position.set(g.x + Math.cos(a) * rr, g.y + Math.sin(t * 0.6 + i * 1.9) * 2.5 + (i % 3) * 1.4, g.z + Math.sin(a) * rr)
            _o.rotation.set(0, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), -0.4 * dir)
            const flap = 1 + 0.25 * Math.sin(t * 9 + i * 1.1)
            _o.scale.set(1.6 * flap, 1.6, 1.6)
            put(s, k)
          }
        }
        if (dirty) s.instanceMatrix.needsUpdate = true
      }
      // chimney smoke from the cottages, and spray rising off the foot of the falls (one mesh)
      const sm = smoke.current
      if (sm) {
        let dirty = false
        for (let ci = 0; ci < C.smoke.length; ci++) {
          const c = C.smoke[ci]
          if (!force && !near(cam, c.x, c.z, 260)) continue
          dirty = true
          for (let j = 0; j < SMOKE_PER; j++) {
            const ph = (t * 0.15 + j / SMOKE_PER + ci * 0.37) % 1
            const sc = (0.35 + ph * 1.25) * smooth(0, 0.12, ph) * (1 - smooth(0.72, 1, ph))
            _o.position.set(c.x + ph * 2.6, c.y + ph * 6.5, c.z + ph * 1.4)
            _o.rotation.set(ph * 2, ph * 3, 0)
            _o.scale.setScalar(Math.max(0.001, sc))
            put(sm, ci * SMOKE_PER + j)
          }
        }
        const base = C.smoke.length * SMOKE_PER
        for (let mi = 0; mi < C.mist.length; mi++) {
          const c = C.mist[mi]
          if (!force && !near(cam, c.x, c.z, 420)) continue
          dirty = true
          for (let j = 0; j < MIST_PER; j++) {
            const ph = (t * 0.22 + j / MIST_PER + mi * 0.29) % 1
            const sc = (1.1 + ph * 2.4) * smooth(0, 0.15, ph) * (1 - smooth(0.6, 1, ph))
            _o.position.set(c.x + c.dx * ph * 4.5, c.y + ph * 3.2, c.z + c.dz * ph * 4.5)
            _o.rotation.set(ph * 1.3, mi + ph, 0)
            _o.scale.set(Math.max(0.001, sc * 1.25), Math.max(0.001, sc * 0.8), Math.max(0.001, sc * 1.25))
            put(sm, base + mi * MIST_PER + j)
          }
        }
        if (dirty) sm.instanceMatrix.needsUpdate = true
      }
      // pinwheels spinning on their sticks by the path
      const pw = pins.current
      if (pw) {
        let dirty = false
        for (let i = 0; i < pinwheels.length; i++) {
          const p = pinwheels[i]
          if (!force && !near(cam, p.x, p.z, 200)) continue
          _o.position.set(p.x, p.y, p.z)
          _o.rotation.set(0, p.ry, t * (2.4 + (i % 3) * 0.8) * (i % 2 ? 1 : -1))
          _o.scale.setScalar(1.25)
          put(pw, i)
          dirty = true
        }
        if (dirty) pw.instanceMatrix.needsUpdate = true
      }
      // the gingerbread folk's campfire
      const fl = flame.current
      if (fl && (force || near(cam, C.fire.x, C.fire.z, 200))) {
        const w = 1 + Math.sin(t * 11) * 0.1 + Math.sin(t * 23) * 0.05
        fl.scale.set(w, 1 + Math.sin(t * 7.7) * 0.18 + Math.sin(t * 17) * 0.08, w)
      }
    }
  }, [C, pinwheels])

  useLayoutEffect(() => {
    // per-instance colours (accent parts take them), then put every critter in place once
    const paint = (mesh: THREE.InstancedMesh | null, n: number, f: (i: number) => string) => {
      if (!mesh) return
      for (let i = 0; i < n; i++) mesh.setColorAt(i, _col.set(f(i)))
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    paint(flies.current, nFlies, (i) => PALETTE_FLY[(i * 7) % PALETTE_FLY.length])
    paint(birds.current, C.perches.length, (i) => C.perches[i].color)
    paint(pins.current, pinwheels.length, (i) => pinwheels[i].color || PALETTE_PIN[i % PALETTE_PIN.length])
    animate(0, _cam0, true)
  }, [animate, C, nFlies, pinwheels])

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    pourTime.value = t
    animate(t, camera.position, false)
  })

  const B = built
  const mouse = PR.mouseProp(), fly = PR.butterflyProp(), bird = PR.songbirdProp(), swallow = PR.swallowProp(), pin = PR.pinwheelProp()

  return (
    <group name="bakery">
      <StaticColliders shapes={B.shapes} />
      {/* the bridges' decks: sloped slabs that follow the arch */}
      <RigidBody type="fixed" colliders={false}>
        {L.ramps.map((r, i) => (
          <CuboidCollider key={i} args={[r.hx, r.hy, r.hz]} position={[r.x, r.y, r.z]} rotation={[r.rx, r.ry, r.rz]} />
        ))}
      </RigidBody>

      {/* ---- instanced families ---- */}
      {B.fam.map(({ name, f, prop, items }) => (
        <Family key={name} name={name} prop={prop} mat={f.mat()} items={items} shadow={f.shadow} cull={f.cull} />
      ))}
      <Family name="cottages" prop={B.cottageA} mat={frost()} items={L.cottages.A} shadow />
      <Family name="cottagesRound" prop={B.cottageB} mat={frost()} items={L.cottages.B} shadow />
      <Family name="lamps" prop={B.lamp} mat={candy()} items={B.lamps} />
      <Family name="caneFence" prop={B.caneFence} mat={candy()} items={L.caneFence} cull={240} />
      <Family name="waferFence" prop={B.wafer} mat={frost()} items={L.waferFences} cull={240} />
      <Family name="chocTiles" prop={B.tile} mat={choco()} items={L.tiles} cull={230} />

      {/* ---- ground ribbons ---- */}
      {B.path.map((g, i) => (
        <mesh key={i} name="caramelPath" geometry={g} material={plain()} receiveShadow />
      ))}
      <mesh name="chocRiver" geometry={B.ice} material={choco()} receiveShadow />
      {B.stream.map((g, i) => (
        <mesh key={i} name="chocStream" geometry={g} material={pour()} />
      ))}
      <mesh name="chocPond" geometry={B.pond} material={choco()} receiveShadow />

      {/* ---- landmarks ---- */}
      <One name="caneArch" prop={B.arch} mat={candy()} {...L.arch}>
        {/* the sign board hangs from the arch's crossbar, 6 m up */}
        <group name="air-archSign">
          <Text font={FONT_DISPLAY} fontSize={0.66} color="#fff4dc" outlineWidth={0.03} outlineColor="#4a2414" position={[0, 6.25, 0.13]} anchorY="middle" maxWidth={4.9} textAlign="center">
            Sugarplum Hollow
          </Text>
          <Text font={FONT_DISPLAY} fontSize={0.6} color="#fff4dc" outlineWidth={0.03} outlineColor="#4a2414" position={[0, 6.25, -0.13]} rotation={[0, Math.PI, 0]} anchorY="middle" maxWidth={4.9} textAlign="center">
            Come back soon!
          </Text>
        </group>
      </One>
      <One name="giantCupcake" prop={B.cup.prop} mat={candy()} {...L.cupcake} />
      <One name="grotto" prop={B.grotto.prop} mat={crystal()} {...L.grotto} y={L.grotto.y - 0.1} />
      <group name="gumball" position={[L.gumball.x, L.gumball.y, L.gumball.z]} rotation={[0, L.gumball.ry, 0]}>
        <One name="gumballMachine" prop={B.gumball.base} mat={candy()} x={0} y={0} z={0} />
        <One name="gumballs" prop={B.gumball.balls} mat={candy()} x={0} y={0} z={0} shadow={false} />
        {/* the glass globe rests on the machine's base, 5 m up */}
        <mesh name="air-gumballGlobe" position={[0, LM.GUMBALL_GLOBE.y, 0]} material={glass}>
          <sphereGeometry args={[LM.GUMBALL_GLOBE.r, 32, 20]} />
        </mesh>
      </group>
      <group name="falls" position={[L.falls.x, L.falls.y, L.falls.z]} rotation={[0, L.falls.ry, 0]}>
        <One name="fallsCliff" prop={B.cliff} mat={plain()} x={0} y={0} z={0} />
        <mesh name="fallsCurtain" geometry={B.curtain} material={pour()} />
        {/* 'air': it lies on the cliff's top, 15 m above the gorge floor under it, not on the terrain */}
        <mesh name="air-fallsTop" geometry={B.top} material={pour()} />
      </group>
      <mesh name="fallsPool" geometry={B.pool} material={pourMatte()} receiveShadow />
      <One name="waferBridge" prop={B.bridge} mat={plain()} {...L.bridge} />
      <One name="waferBridge2" prop={B.bridge2} mat={plain()} {...L.bridge2} />
      <One name="construction" prop={B.construction} mat={frost()} {...L.construction} />
      <One name="gumdropGate" prop={B.gate} mat={candy()} {...L.gate} shadow={false} />
      <One name="teaParty" prop={B.tea} mat={plain()} {...L.tea} shadow={false} />
      <One name="snowman" prop={B.snowman} mat={frost()} {...L.snowman} />
      <One name="campfire" prop={B.fire} mat={plain()} {...L.fire} shadow={false}>
        <mesh ref={flame} name="campfire~flame" geometry={B.flame} material={glowMaterial()} position={[0, 0.1, 0]} />
      </One>
      <One name="chocBar" prop={B.chocBar} mat={choco()} {...L.chocBar} />
      <One name="waferSled" prop={B.sled} mat={frost()} x={L.sled.x} y={L.sled.y} z={L.sled.z} ry={L.sled.ry} rx={L.sled.rx} order="YXZ" shadow={false} />

      {/* ---- critters ---- */}
      <instancedMesh ref={mice} name="mice" args={[mouse.solid!, plain(), nMice]} frustumCulled={false} castShadow={false} />
      <instancedMesh ref={flies} name="air-butterflies" args={[fly.solid!, plain(), nFlies]} frustumCulled={false} />
      <instancedMesh ref={birds} name="air-songbirds" args={[bird.solid!, plain(), Math.max(1, C.perches.length)]} frustumCulled={false} />
      <instancedMesh ref={swallows} name="air-swallows" args={[swallow.solid!, plain(), Math.max(1, nSwallows)]} frustumCulled={false} />
      <instancedMesh ref={smoke} name="air-smoke" args={[PR.puffGeo(), puff(), Math.max(1, nSmoke)]} frustumCulled={false} />
      <instancedMesh ref={pins} name="air-pinwheels" args={[pin.solid!, candy(), Math.max(1, pinwheels.length)]} frustumCulled={false} />
    </group>
  )
}
