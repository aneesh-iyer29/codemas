/**
 * The Starfall Highlands landmarks, each merged into one prop (one draw call for its solid parts, one for its
 * glow). Built in WORLD coordinates through a small local frame (`Frame`) so every stone, post and leg sits on
 * the real terrain. Animated pieces (the huge dish's head, the armillary's inner rings, the anemometer, the
 * vane, the campfire flames, the fallen star's pulsing crystals) are returned as separate parts lists.
 */
import * as THREE from 'three'
import { groundHeight } from '../../shape'
import type { Part, Shape } from '../scatter'
import { BACK_DISHES, CAMP, CIRCLE, CRATER, DISHES, HUT, LENS, METEOR, obsXZ, TOWER, WEATHER, ARMILLARY } from '../biomes/observatory'
import { BOX, CONE4, CONE6, CYL6, CYL8, CYL12, CYL20, dishGeo, G, HEMI, lichenStone, megalithGeo, menhirGeo, OCTA, P, place, rand32, RING, rockGeo, slabGeo, SPHERE, SPHERE_LO, stick, type V3, vcPut } from './geo'
import { benchParts, cairnParts, campfireParts, COL, lecternParts, stoneCols, sundialParts, telescopeParts, tentParts, ROCKS } from './props'

const SUN = new THREE.Vector2(-0.62, -0.77).normalize() // toward the low sun (north-west), in x/z
/** bearing of the sunset from the stone circle (x = sin, z = cos) */
const SUN_A = Math.atan2(SUN.x, SUN.y)
const aroundCircle = (a: number, d: number): [number, number] => [CIRCLE.x + Math.sin(a) * d, CIRCLE.z + Math.cos(a) * d]
/** Where the stone circle's outliers stand (bearing from the centre, distance). */
const SAT = { sunStone: [SUN_A, 21], tent: [SUN_A + 2.3, 20], fire: [SUN_A + 2.0, 16.5], bench: [SUN_A + 1.75, 17.5], lectern: [SUN_A - 2.6, 17] } as const
/** The stone circle's outliers outside the ring, [x, z, keep-clear radius]: sun-stone, tent, fire, bench, lectern. */
export const CIRCLE_SAT: [number, number, number][] = (
  [
    [SAT.sunStone, 3.0],
    [SAT.tent, 3.2],
    [SAT.fire, 1.7],
    [SAT.bench, 1.8],
    [SAT.lectern, 1.3],
  ] as [readonly [number, number], number][]
).map(([[a, d], r]) => [...aroundCircle(a, d), r])
/** bearing (from the circle's centre) of the side trail's end, where the way into the ring is left open */
const ENTRY = obsXZ(251, 6.2)
const ENTRY_A = Math.atan2(ENTRY[0] - CIRCLE.x, ENTRY[1] - CIRCLE.z)
/** the trodden ring round the inside of the stones (a ground decal; its seam where the trail comes in) */
export const CIRCLE_WALK = { x: CIRCLE.x, z: CIRCLE.z, r: 10.2, a0: ENTRY_A }

/** A local frame at world (cx, cz) turned by `yaw` (local +Z → world direction (sin yaw, cos yaw)). */
export class Frame {
  cx: number
  cz: number
  yaw: number
  base: number
  constructor(cx: number, cz: number, yaw: number, base?: number) {
    this.cx = cx
    this.cz = cz
    this.yaw = yaw
    this.base = base ?? groundHeight(cx, cz)
  }
  /** world x, z of a local point */
  xz(lx: number, lz: number): [number, number] {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw)
    return [this.cx + lx * c + lz * s, this.cz - lx * s + lz * c]
  }
  /** ground height (world) under a local point */
  gy(lx: number, lz: number) {
    const [x, z] = this.xz(lx, lz)
    return groundHeight(x, z)
  }
  /** parts given in local coords with y relative to `base` → world parts */
  put(parts: Part[], lx = 0, ly = 0, lz = 0, yaw = 0, s = 1): Part[] {
    const [x, z] = this.xz(lx, lz)
    return place(place(parts, [0, 0, 0], yaw, s), [x, this.base + ly, z], this.yaw)
  }
  /** parts in local coords set on the ground right under (lx, lz), sunk by `sink` */
  ground(parts: Part[], lx: number, lz: number, yaw = 0, s = 1, sink = 0.05): Part[] {
    const [x, z] = this.xz(lx, lz)
    return place(place(parts, [0, 0, 0], yaw, s), [x, groundHeight(x, z) - sink, z], this.yaw)
  }
}

/** Yaw that turns local +Z toward the tree from (x, z). */
const toTree = (x: number, z: number) => Math.atan2(-x, -z)

const SL = [slabGeo(12.1, 0.45, 0.08), slabGeo(14.3, 0.4, 0.1), slabGeo(16.9, 0.5, 0.07)]
const CONE8F = new THREE.ConeGeometry(1, 1, 8)
/** a tapered octagonal column (top radius 0.64 of the bottom) */
const TAPER8 = new THREE.CylinderGeometry(0.64, 1, 1, 8)

// ---------------------------------------------------------------------------------------------------------
// The gate: a trilithon over the spoke path at r 116, with a star lantern under the lintel.
export function gate(): { parts: Part[]; frame: Frame; text: { pos: V3; rotY: number } } {
  const [x, z] = obsXZ(116, 0)
  const f = new Frame(x, z, toTree(x, z))
  const parts: Part[] = []
  for (const sx of [-4.4, 4.4]) {
    const g = f.gy(sx, 0) - f.base
    // dressed sarsens: barely tapered, flat-topped for the lintel, lichen round the foot and up the outer edge
    const geo = megalithGeo(sx > 0 ? 41 : 43, { taper: 0.88, slant: 0, shear: 0, rough: 0.05, round: 5, chips: 0 })
    parts.push(...f.put(lichenStone(geo, sx > 0 ? 3 : 8, [COL.granite[1], COL.lichen, COL.lichenY], [0, 0, 0], [0.85, 3.25, 0.6], [0.02, 0.1, sx * 0.004]), sx, g + 2.95, 0))
    parts.push(...f.ground(cairnParts(false, 31), sx * 1.55, 0.8, 0.4, 0.85))
  }
  parts.push(...f.put([P(SL[1], COL.granite[3], [0, 0, 0], [6.0, 0.62, 0.72], [0, 0, 0.012])], 0, 6.55, 0))
  // the lantern under the lintel (bottom ≥ 5 m above the path)
  parts.push(...f.put([stick([0, 5.95, 0], [0, 5.5, 0], 0.02, COL.iron), P(CYL8, COL.iron, [0, 5.45, 0], [0.22, 0.06, 0.22]), P(CONE4, COL.iron, [0, 5.0, 0], [0.2, 0.14, 0.2], [Math.PI, 0.78, 0])]))
  parts.push(...f.put([G(OCTA, COL.cyan, [0, 5.2, 0], [0.16, 0.24, 0.16], [0, 0, 0], 3.2)]))
  const [tx, tz] = f.xz(0, 0.75)
  return { parts, frame: f, text: { pos: [tx, f.base + 6.55, tz] as V3, rotY: f.yaw } }
}

// ---------------------------------------------------------------------------------------------------------
// The armillary sphere beside the path: a stepped plinth, a brass horizon ring and meridian (static) and the
// inner rings (equator, ecliptic, colure, polar rod, the glowing sun) that turn slowly about the polar axis.
export const ARMILLARY_POLAR = (52 * Math.PI) / 180 // latitude: the polar axis rises 52° toward local −Z
export function armillary() {
  const f = new Frame(ARMILLARY.x, ARMILLARY.z, toTree(ARMILLARY.x, ARMILLARY.z) - Math.PI / 2)
  const plinth: Part[] = [
    P(CYL8, COL.granite[2], [0, 0.15, 0], [2.4, 0.5, 2.4]),
    P(CYL8, COL.granite[0], [0, 0.55, 0], [1.9, 0.4, 1.9]),
    P(CYL8, COL.granite[3], [0, 1.55, 0], [0.85, 1.7, 0.85]),
    P(CYL8, COL.granite[1], [0, 2.55, 0], [1.2, 0.3, 1.2]),
    P(BOX, COL.brassDk, [0, 1.6, 0.86], [0.7, 0.45, 0.04], [0, 0, 0]),
  ]
  const C = 6.15 // sphere centre height
  const brass: Part[] = [
    P(RING, COL.brass, [0, C, 0], 3.3, [Math.PI / 2, 0, 0]),
    P(RING, COL.brass, [0, C, 0], 3.4, [0, Math.PI / 2, 0]),
    ...[0.785, 2.356, 3.927, 5.498].map((t) => stick([Math.cos(t) * 1.05, 2.68, Math.sin(t) * 1.05], [Math.cos(t) * 3.3, C, Math.sin(t) * 3.3], 0.08, COL.brass, CYL8)),
    P(CYL8, COL.brassDk, [0, 2.78, 0], [0.32, 0.16, 0.32]),
    // a brass compass ring set into the ground round the plinth, with the four cardinal marks
    P(RING, COL.brassDk, [0, 0.03, 0], [3.3, 3.3, 1.2], [Math.PI / 2, 0, 0]),
    ...[0, 1, 2, 3].map((k) => P(BOX, COL.brass, [Math.sin(k * Math.PI / 2) * 3.3, 0.04, Math.cos(k * Math.PI / 2) * 3.3], [0.16, 0.06, k === 0 ? 0.9 : 0.55], [0, k * Math.PI / 2, 0])),
  ]
  // inner rings, about their own Y axis (= the polar axis once the group is tipped)
  const inner: Part[] = [
    P(RING, COL.brass, [0, 0, 0], 3.0, [Math.PI / 2, 0, 0]),
    P(RING, COL.brassDk, [0, 0, 0], 2.88, [Math.PI / 2 + 0.41, 0, 0]),
    P(RING, COL.brass, [0, 0, 0], 2.95, [0, 0, 0]),
    P(RING, COL.brass, [0, 0, 0], 2.95, [0, Math.PI / 2, 0]),
    P(CYL8, COL.brassDk, [0, 0, 0], [0.06, 7.4, 0.06]),
    P(OCTA, COL.brass, [0, 3.75, 0], 0.18),
    P(OCTA, COL.brass, [0, -3.75, 0], 0.18),
  ]
  const sun: Part[] = [G(SPHERE, COL.warm, [0, 0, 0], 0.42, [0, 0, 0], 2.6)]
  return { f, plinth: f.put(plinth), brass: f.put(brass), inner, sun, center: [...f.xz(0, 0)] as [number, number], centerY: f.base + C }
}

// ---------------------------------------------------------------------------------------------------------
// Radio dishes. A head = yoke + bowl + feed, origin at the elevation axis; the pedestal goes under it.
const DISH_BOWL = dishGeo(1, 0.29, 0.03, 28, 7)
export const DISH_PEDESTAL_H = 9.5
export const DISH_ELEV = 0.85 // bowl axis tipped this far from vertical (toward local +Z)

/** A dish head at unit size (the huge dish: bowl radius 9 m at s = 9). Local origin = elevation axis. */
export function dishHeadParts(R = 9): Part[] {
  const bowl: Part[] = [
    ...DISH_BOWL.map((g, i) => P(g, i === 0 ? COL.dish : '#cfd5de', [0, 0, 0], R)),
    P(RING, COL.steel, [0, 0.29 * R, 0], [R * 1.0, R * 1.0, R * 0.6], [Math.PI / 2, 0, 0]),
  ]
  // back truss: ribs and a ring behind the bowl
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    bowl.push(stick([Math.cos(a) * 0.15 * R, -0.12 * R, Math.sin(a) * 0.15 * R], [Math.cos(a) * 0.95 * R, 0.24 * R, Math.sin(a) * 0.95 * R], 0.018 * R, COL.steel, CYL6))
  }
  bowl.push(P(RING, COL.steel, [0, 0.05 * R, 0], [0.62 * R, 0.62 * R, R * 0.9], [Math.PI / 2, 0, 0]))
  bowl.push(P(CYL12, COL.steelDk, [0, -0.12 * R, 0], [0.22 * R, 0.16 * R, 0.22 * R]))
  // the quadrupod and the feed cabin at the focus
  const focus = 0.86 * R
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    bowl.push(stick([Math.cos(a) * 0.9 * R, 0.27 * R, Math.sin(a) * 0.9 * R], [Math.cos(a) * 0.05 * R, focus, Math.sin(a) * 0.05 * R], 0.012 * R, COL.steel, CYL6))
  }
  bowl.push(P(CYL8, COL.white, [0, focus + 0.05 * R, 0], [0.09 * R, 0.16 * R, 0.09 * R]), P(CONE8F, COL.steelDk, [0, focus - 0.06 * R, 0], [0.07 * R, 0.1 * R, 0.07 * R], [Math.PI, 0, 0]))
  bowl.push(P(BOX, COL.steelDk, [0, -0.3 * R, -0.3 * R], [0.35 * R, 0.25 * R, 0.25 * R]))
  // tip the bowl (about X) toward +Z
  const c = Math.cos(DISH_ELEV), s = Math.sin(DISH_ELEV)
  const tipped = bowl.map((p) => {
    const [x, y, z] = p.pos ?? [0, 0, 0]
    const r = p.rot ?? [0, 0, 0]
    return { ...p, pos: [x, y * c - z * s, y * s + z * c] as V3, rot: [r[0] + DISH_ELEV, r[1], r[2]] as V3 }
  })
  // the yoke: a turntable and two arms up to the elevation bearings
  const yoke: Part[] = [
    P(CYL20, COL.steel, [0, -0.62 * R, 0], [0.3 * R, 0.06 * R, 0.3 * R]),
    P(BOX, COL.white, [-0.32 * R, -0.3 * R, 0], [0.08 * R, 0.62 * R, 0.22 * R]),
    P(BOX, COL.white, [0.32 * R, -0.3 * R, 0], [0.08 * R, 0.62 * R, 0.22 * R]),
    P(CYL12, COL.steelDk, [0, 0, 0], [0.06 * R, 0.72 * R, 0.06 * R], [0, 0, Math.PI / 2]),
    P(BOX, COL.white, [0, -0.6 * R, 0], [0.7 * R, 0.08 * R, 0.3 * R]),
  ]
  return [...tipped, ...yoke]
}
function pedestalParts(R: number): Part[] {
  const h = DISH_PEDESTAL_H * (R / 9)
  return [
    P(CYL8, '#d9dce4', [0, 0.2, 0], [0.45 * R, 0.5, 0.45 * R]),
    P(TAPER8, COL.white, [0, h / 2, 0], [0.28 * R, h, 0.28 * R]),
    P(BOX, COL.doorBlue, [0, 0.95, 0.27 * R], [0.9, 1.8, 0.12]),
    P(CYL8, COL.steel, [0, h - 0.1, 0], [0.22 * R, 0.25, 0.22 * R]),
  ]
}

/** Head-to-ground height (the head's origin sits this high above the pedestal foot). */
export const dishAxisY = (R: number) => DISH_PEDESTAL_H * (R / 9) + 0.62 * R

/** The dish array: pedestals, the medium dishes' heads (fixed), the control hut, cable trays. The huge dish's head turns separately. */
export function dishArray() {
  const parts: Part[] = []
  const glow: Part[] = []
  const heads: { x: number; z: number; y: number; R: number; yaw: number }[] = []
  const az = toTree(DISHES[0].x, DISHES[0].z) + Math.PI * 0.85 // the whole array tracks one source
  DISHES.forEach((d, i) => {
    const R = 9 * d.s
    const f = new Frame(d.x, d.z, az)
    parts.push(...f.ground(pedestalParts(R), 0, 0, 0, 1, 0.3))
    const y = f.base - 0.3 + dishAxisY(R)
    heads.push({ x: d.x, z: d.z, y, R, yaw: az })
    if (i > 0) parts.push(...place(dishHeadParts(R), [d.x, y, d.z], az + i * 0.07))
  })
  // the control hut
  const hf = new Frame(HUT.x, HUT.z, toTree(HUT.x, HUT.z) - 0.5)
  const hut: Part[] = [
    P(BOX, '#c9ccd6', [0, 0.25, 0], [6.4, 0.5, 4.4]),
    P(BOX, COL.white, [0, 1.85, 0], [6.0, 2.9, 4.0]),
    P(BOX, '#9aa0ae', [0, 3.42, 0], [6.5, 0.25, 4.5]),
    P(BOX, COL.doorBlue, [-1.9, 1.35, 2.02], [0.95, 1.9, 0.1]),
    P(BOX, COL.steelDk, [0.9, 2.05, 2.02], [3.0, 1.05, 0.08]),
    P(BOX, COL.steel, [-1.9, 0.6, 2.5], [1.4, 0.2, 0.9]),
    stick([2.2, 3.5, -1.2], [2.2, 8.6, -1.2], 0.06, COL.steelDk, CYL6),
    stick([1.6, 7.6, -1.2], [2.8, 7.6, -1.2], 0.03, COL.steelDk, CYL6),
    stick([1.8, 8.3, -1.2], [2.6, 8.3, -1.2], 0.03, COL.steelDk, CYL6),
    stick([-2.2, 3.5, -1.0], [-2.2, 4.6, -1.0], 0.12, COL.iron, CYL8),
    ...place(dishHeadParts(0.9), [0.6, 4.4, -0.8], -0.6),
    P(BOX, '#7a6a5a', [2.9, 0.55, 1.4], [0.8, 1.1, 0.8]),
  ]
  parts.push(...hf.ground(hut, 0, 0, 0, 1, 0.25))
  const screens: Part[] = []
  for (let i = 0; i < 4; i++) screens.push(G(BOX, i % 2 ? '#7dffc8' : COL.cyan, [-0.3 + i * 0.72, 2.05, 2.07], [0.55, 0.7, 0.02], [0, 0, 0], 2.2))
  screens.push(G(BOX, '#ff5a4a', [2.2, 8.65, -1.2], 0.12, [0, 0, 0], 3.0))
  glow.push(...hf.ground(screens, 0, 0, 0, 1, 0.25))
  // a lectern by the door
  parts.push(...hf.ground(lecternParts(9), 3.6, 3.4, -0.4))
  // the second, smaller array high on the backdrop slope, each dish on its own levelled shelf and all on the same
  // source as the big array; a little relay hut with a lit window and a red beacon on its mast
  BACK_DISHES.forEach((d, i) => {
    const g = groundHeight(d.x, d.z)
    if (d.R) {
      parts.push(...place(pedestalParts(d.R), [d.x, g - 0.3, d.z], az))
      parts.push(...place(dishHeadParts(d.R), [d.x, g - 0.3 + dishAxisY(d.R), d.z], az + (i - 1) * 0.06))
      return
    }
    const rf = new Frame(d.x, d.z, toTree(d.x, d.z) + 0.3)
    const relay: Part[] = [
      P(BOX, '#c9ccd6', [0, 0.2, 0], [3.8, 0.4, 3.0]),
      P(BOX, COL.white, [0, 1.45, 0], [3.4, 2.2, 2.6]),
      P(BOX, '#9aa0ae', [0, 2.62, 0], [3.7, 0.18, 2.9]),
      P(BOX, COL.doorBlue, [-1.0, 1.0, 1.32], [0.8, 1.6, 0.08]),
      P(BOX, COL.steelDk, [0.65, 1.6, 1.31], [1.1, 0.75, 0.06]),
      stick([1.3, 2.7, -0.8], [1.3, 8.4, -0.8], 0.07, COL.steelDk, CYL6),
      stick([0.8, 7.4, -0.8], [1.8, 7.4, -0.8], 0.035, COL.steelDk, CYL6),
      ...place(dishHeadParts(0.7), [-0.6, 3.25, -0.4], 0.5),
    ]
    parts.push(...rf.ground(relay, 0, 0, 0, 1, 0.2))
    glow.push(...rf.ground([G(BOX, COL.warm, [0.65, 1.6, 1.34], [0.95, 0.6, 0.02], [0, 0, 0], 2.6), G(BOX, '#ff5a4a', [1.3, 8.48, -0.8], 0.16, [0, 0, 0], 3.2)], 0, 0, 0, 1, 0.2))
  })
  // cable trays from the hut to each pedestal, on little posts
  const [hx, hz] = hf.xz(0, -2.2)
  for (const d of DISHES) {
    const L = Math.hypot(d.x - hx, d.z - hz)
    const n = Math.max(2, Math.floor(L / 3.2))
    const yaw = Math.atan2(d.x - hx, d.z - hz)
    for (let k = 1; k < n; k++) {
      const t = k / n
      const x = hx + (d.x - hx) * t, z = hz + (d.z - hz) * t
      const g = groundHeight(x, z)
      parts.push(...place([P(BOX, COL.steelDk, [0, 0.35, 0], [0.06, 0.7, 0.06]), P(BOX, '#7c8494', [0, 0.72, 0], [0.42, 0.1, L / n + 0.05])], [x, g - 0.05, z], yaw))
    }
  }
  return { parts, glow, heads, hut: hf, lectern: hf.xz(3.6, 3.4) }
}

// ---------------------------------------------------------------------------------------------------------
// The twelve-stone circle, set like a clock face with its 12 o'clock stone toward the sunset: rough megaliths of
// every height, each leaning its own way on its packing stones, one fallen and one propped at a hard lean; a
// recumbent altar stone with a glowing star inlay at the centre; the notched sun-stone outside the ring.
export function stoneCircle() {
  const parts: Part[] = []
  const glow: Part[] = []
  const col: Shape[] = []
  /** the stones themselves: rough faceted menhirs, vertex-coloured (granite, damp foot, lichen) */
  const vc: THREE.BufferGeometry[] = []
  const R = rand32(1212)
  const sunA = SUN_A
  const _v = new THREE.Vector3()
  const _m = new THREE.Matrix4()
  const _q = new THREE.Quaternion()
  for (let k = 0; k < 12; k++) {
    const a = sunA + (k / 12) * Math.PI * 2 + (R() - 0.5) * 0.05
    const rr = CIRCLE.ringR + (R() - 0.5) * 0.9
    const x = CIRCLE.x + Math.sin(a) * rr, z = CIRCLE.z + Math.cos(a) * rr
    const g = groundHeight(x, z)
    const face = a + Math.PI + (R() - 0.5) * 0.5 // broad face toward the centre, give or take
    const h = k === 0 ? 4.6 : k === 6 ? 1.5 : 2.0 + R() * 2.2
    const w = k === 0 ? 1.8 : 1.15 + R() * 0.65
    const t = k === 0 ? 1.15 : 0.75 + R() * 0.4
    const color = R() < 0.5 ? COL.granite[1] : R() < 0.5 ? COL.granite[3] : '#8f8b98'
    const geo = menhirGeo(100 + k, stoneCols(color), k === 0 ? { taper: 0.78, slope: 0.14 } : k === 6 ? { taper: 0.9, slope: 0.32 } : {})
    if (k === 7) {
      // the fallen one, lying outward from its broken stump up the bank (tipped to follow the ground)
      const far = groundHeight(x + Math.sin(a + 0.25) * h, z + Math.cos(a + 0.25) * h)
      const tip = Math.atan2(far - g, h)
      vc.push(vcPut(geo, [0, h / 2, 0], [w / 2, h / 2, t / 2], [-Math.PI / 2 + tip, 0, 0.05], [x, g + t / 2 - 0.24, z], a + Math.PI + 0.25))
      vc.push(vcPut(menhirGeo(207, stoneCols(color), { taper: 0.92, slope: 0.4 }), [0, 0.2, 0], [w * 0.45, 0.42, t * 0.45], [0, 0, 0], [x, g - 0.1, z], face))
      col.push({ kind: 'cyl', x, y: g + 0.3, z, r: w * 0.45, hh: 0.3 })
      const cx = x + Math.sin(a + 0.25) * h * 0.55, cz = z + Math.cos(a + 0.25) * h * 0.55
      col.push({ kind: 'box', x: cx, y: (g + far) / 2 + t * 0.35, z: cz, hx: w * 0.45, hy: t * 0.45, hz: h * 0.45, ry: a + 0.25 })
      continue
    }
    // lean: a little each way on most; the 4 o'clock stone props at a hard lean outward, the 10 o'clock one sideways
    const lean = k === 4 ? -0.3 : (R() - 0.5) * 0.24
    const roll = k === 10 ? 0.22 : (R() - 0.5) * 0.2
    const sink = 0.35
    vc.push(vcPut(geo, [0, h / 2 - sink, 0], [w / 2, h / 2, t / 2], [lean, 0, roll], [x, g, z], face))
    // packing stones round its foot
    const np = 2 + Math.floor(R() * 3)
    for (let i = 0; i < np; i++) {
      const pa = face + (i / np) * Math.PI * 2 + R()
      const pd = Math.max(w, t) * 0.5 + 0.12 + R() * 0.25
      const px = x + Math.sin(pa) * pd, pz = z + Math.cos(pa) * pd
      const ps = 0.2 + R() * 0.22
      parts.push(P(ROCKS[i % 3], COL.granite[(k + i) % 5], [px, groundHeight(px, pz) + ps * 0.12, pz], [ps * 1.2, ps * 0.8, ps], [0, R() * 6, 0]))
    }
    // the hour mark: a sliver of star crystal set in the turf at the stone's inner foot
    const ha = a + Math.PI
    const hx = x + Math.sin(ha) * (t * 0.5 + 0.5), hz = z + Math.cos(ha) * (t * 0.5 + 0.5)
    glow.push(G(OCTA, k === 0 ? COL.cyan : COL.violet, [hx, groundHeight(hx, hz) + 0.05, hz], [0.07, 0.17, 0.07], [0.2, R() * 3, 0.15], 2.2))
    // collider: a cylinder between the foot and the top (so the leaning ones block where they lean)
    _m.compose(_v.set(x, g, z), _q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), face), new THREE.Vector3(1, 1, 1))
    const top = new THREE.Vector3(0, h - sink, 0).applyEuler(new THREE.Euler(lean, 0, roll)).applyMatrix4(_m)
    const mx = (x + top.x) / 2, mz = (z + top.z) / 2
    const off = Math.hypot(top.x - x, top.z - z)
    const ht = top.y - g
    col.push({ kind: 'cyl', x: mx, y: g + ht / 2, z: mz, r: Math.max(w, t) * 0.45 + off * 0.5, hh: ht / 2 })
  }
  // low kerb stones between the uprights, so the ring reads as one ring; the gap where the trail comes in is open
  for (let k = 0; k < 12; k++) {
    const a = sunA + ((k + 0.5) / 12) * Math.PI * 2 + (R() - 0.5) * 0.08
    const gap = Math.abs(Math.atan2(Math.sin(a - ENTRY_A), Math.cos(a - ENTRY_A)))
    const h = 0.75 + R() * 0.45, w = 0.95 + R() * 0.4, t = 0.6 + R() * 0.25
    if (gap < 0.3) continue
    const rr = CIRCLE.ringR + (R() - 0.5) * 0.5
    const x = CIRCLE.x + Math.sin(a) * rr, z = CIRCLE.z + Math.cos(a) * rr
    const g = groundHeight(x, z)
    const sink = 0.22
    vc.push(vcPut(menhirGeo(150 + k, stoneCols(COL.granite[(k * 3) % 5]), { taper: 0.84, slope: 0.25 + R() * 0.2, flare: 0.14 }), [0, h / 2 - sink, 0], [w / 2, h / 2, t / 2], [(R() - 0.5) * 0.14, 0, (R() - 0.5) * 0.14], [x, g, z], a + Math.PI + (R() - 0.5) * 0.4))
    col.push({ kind: 'cyl', x, y: g + (h - sink) / 2, z, r: w * 0.5, hh: (h - sink) / 2 })
  }
  // the altar (a recumbent stone on two rough blocks) with a 12-pointed glowing star
  const ag = groundHeight(CIRCLE.x, CIRCLE.z)
  for (const sx of [-1, 1]) vc.push(vcPut(menhirGeo(sx > 0 ? 301 : 302, stoneCols(COL.granite[2]), { taper: 0.86, slope: 0.08, flare: 0.1 }), [sx * 0.95, 0.3, 0], [0.34, 0.4, 0.48], [0, 0, 0], [CIRCLE.x, ag - 0.1, CIRCLE.z], sunA))
  parts.push(...place([P(SL[2], COL.granite[1], [0, 0.85, 0], [1.6, 0.28, 0.75])], [CIRCLE.x, ag - 0.1, CIRCLE.z], sunA))
  col.push({ kind: 'box', x: CIRCLE.x, y: ag + 0.55, z: CIRCLE.z, hx: 1.6, hy: 0.55, hz: 0.75, ry: sunA })
  const star: Part[] = []
  for (let i = 0; i < 6; i++) star.push(G(BOX, i % 2 ? COL.cyan : COL.violet, [0, 1.13, 0], [1.5, 0.02, 0.05], [0, (i / 6) * Math.PI, 0], 1.6))
  star.push(G(OCTA, '#ffffff', [0, 1.2, 0], [0.12, 0.08, 0.12], [0, 0, 0], 2.5))
  glow.push(...place(star, [CIRCLE.x, ag - 0.1, CIRCLE.z], sunA))
  // little candles on the altar
  for (const [lx, lz] of [[-1.1, 0.45], [1.15, -0.4], [0.9, 0.5]] as [number, number][]) {
    parts.push(...place([P(CYL8, '#efe6d2', [lx, 1.2, lz], [0.06, 0.2, 0.06])], [CIRCLE.x, ag - 0.1, CIRCLE.z], sunA))
    glow.push(...place([G(CONE6, COL.flame, [lx, 1.38, lz], [0.04, 0.12, 0.04], [0, 0, 0], 3)], [CIRCLE.x, ag - 0.1, CIRCLE.z], sunA))
  }
  // the sun-stone: two tall leaning megaliths forming a notch toward the sunset, beyond the 12 o'clock stone
  const [sx, sz] = aroundCircle(SAT.sunStone[0], SAT.sunStone[1])
  const sg = groundHeight(sx, sz)
  for (const side of [-1, 1]) {
    // each crown slopes down toward the other, so the pair frames a notch for the sun to set in
    const pg = menhirGeo(side > 0 ? 401 : 402, stoneCols(COL.granite[3]), { taper: 0.8, slope: 0.5, sdir: side > 0 ? Math.PI : 0, sides: 8 })
    vc.push(vcPut(pg, [0, 2.2, 0], [0.66, 2.5, 0.48], [0, 0, -side * 0.13], [sx + Math.cos(sunA) * side * 0.85, sg - 0.3, sz - Math.sin(sunA) * side * 0.85], sunA))
    const px = sx + Math.cos(sunA) * side * 0.85, pz = sz - Math.sin(sunA) * side * 0.85
    col.push({ kind: 'cyl', x: px + Math.cos(sunA) * side * 0.3, y: sg + 2.1, z: pz - Math.sin(sunA) * side * 0.3, r: 0.75, hh: 2.1 })
  }
  // a teal tent and a campfire pitched just outside the ring (someone came to watch the sunset)
  const [tx, tz] = aroundCircle(SAT.tent[0], SAT.tent[1])
  parts.push(...place(tentParts(COL.canvasTeal), [tx, groundHeight(tx, tz) - 0.05, tz], SAT.tent[0] + Math.PI))
  col.push({ kind: 'cyl', x: tx, y: groundHeight(tx, tz) + 0.75, z: tz, r: 1.3, hh: 0.75 })
  const [fx, fz] = aroundCircle(SAT.fire[0], SAT.fire[1])
  const fire = campfireParts(14)
  parts.push(...place(fire.filter((p) => !p.glow), [fx, groundHeight(fx, fz) - 0.03, fz], 0))
  glow.push(...place(fire.filter((p) => p.glow), [fx, groundHeight(fx, fz) - 0.03, fz], 0))
  const [bx, bz] = aroundCircle(SAT.bench[0], SAT.bench[1])
  const by = Math.atan2(fx - bx, fz - bz)
  parts.push(...place(benchParts(), [bx, groundHeight(bx, bz) - 0.05, bz], by))
  col.push({ kind: 'box', x: bx, y: groundHeight(bx, bz) + 0.45, z: bz, hx: 1.0, hy: 0.45, hz: 0.35, ry: by })
  const [lx2, lz2] = aroundCircle(SAT.lectern[0], SAT.lectern[1])
  const lec = lecternParts(12)
  parts.push(...place(lec.filter((p) => !p.glow), [lx2, groundHeight(lx2, lz2) - 0.05, lz2], SAT.lectern[0] + Math.PI))
  glow.push(...place(lec.filter((p) => p.glow), [lx2, groundHeight(lx2, lz2) - 0.05, lz2], SAT.lectern[0] + Math.PI))
  col.push({ kind: 'cyl', x: lx2, y: groundHeight(lx2, lz2) + 0.6, z: lz2, r: 0.35, hh: 0.6 })
  return { parts, glow, col, vc }
}

// ---------------------------------------------------------------------------------------------------------
// The astronomer's tower: a round stone tower with a broken top, window holes and a stub of spiral stair.
export function towerRuin() {
  const f = new Frame(TOWER.x, TOWER.z, toTree(TOWER.x, TOWER.z))
  // stand it on the lowest ground under its footprint
  let low = Infinity
  for (let a = 0; a < 6.28; a += 0.5) low = Math.min(low, f.gy(Math.cos(a) * 5.2, Math.sin(a) * 5.2))
  f.base = low - 0.25
  const parts: Part[] = []
  const glow: Part[] = []
  const R = rand32(400)
  const N = 18, RAD = 4.6, CH = 0.78, T = 0.95
  const chord = 2 * RAD * Math.tan(Math.PI / N) + 0.05
  const peak = 2.3 // the tall side, roughly toward the sunset from the tree side
  const tops: number[] = []
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2
    const t = 9 + 5.5 * Math.cos(a - peak) + (R() - 0.5) * 3
    tops.push(Math.max(3, Math.min(15, Math.round(t))))
  }
  const opening = (i: number, c: number) => {
    if (i === 0 && c < 4) return true // the door (toward the tree)
    if (i === 4 && (c === 5 || c === 6)) return true
    if (i === 9 && (c === 7 || c === 8)) return true
    if (i === 13 && (c === 4 || c === 5)) return true
    if (i === 15 && (c === 9 || c === 10)) return true
    return false
  }
  for (let i = 0; i < N; i++) {
    for (let c = 0; c < tops[i]; c++) {
      if (opening(i, c)) continue
      // the odd courses run half a stone round, so the one that would reach into the door is halved, flush with its jamb
      const cut = i === N - 1 && c < 4 && c % 2 === 1
      const a = ((i + (c % 2) * 0.5 - (cut ? 0.25 : 0)) / N) * Math.PI * 2
      const x = Math.sin(a) * RAD, z = Math.cos(a) * RAD
      const last = c === tops[i] - 1
      parts.push(...f.put([P(BOX, COL.granite[Math.floor(R() * 5)], [0, 0, 0], [chord * (last ? 0.7 + R() * 0.3 : 1) * (cut ? 0.5 : 1), CH * (0.94 + R() * 0.08), T * (0.92 + R() * 0.12)], [0, 0, last ? (R() - 0.5) * 0.25 : 0])], x, c * CH + CH / 2, z, a))
    }
  }
  // lintels over the openings
  for (const [i, c] of [[0, 4], [4, 7], [9, 9], [13, 6], [15, 11]] as [number, number][]) {
    if (c >= tops[i]) continue
    const a = (i / N) * Math.PI * 2
    parts.push(...f.put([P(BOX, COL.graniteDk, [0, 0, 0], [chord * 1.4, 0.3, T * 1.05])], Math.sin(a) * RAD, c * CH + 0.1, Math.cos(a) * RAD, a))
  }
  // the spiral stair stub round a newel
  parts.push(...f.put([P(CYL8, COL.granite[2], [0, 2.2, 0], [0.38, 4.4, 0.38])]))
  for (let k = 0; k < 10; k++) {
    const a = 0.6 + k * 0.52
    const broken = k >= 8
    parts.push(...f.put([P(BOX, COL.granite[k % 5], [0, 0, 0], [3.4 * (broken ? 0.6 : 1), 0.22, 0.85], [broken ? 0.15 : 0, 0, broken ? -0.2 : 0])], Math.sin(a) * 1.9, 0.25 + k * 0.42, Math.cos(a) * 1.9, a + Math.PI / 2))
  }
  // floor flags and a snow drift inside, old floor beams sticking out of the wall
  parts.push(...f.put([P(CYL20, '#8a8794', [0, 0.05, 0], [RAD - 0.4, 0.1, RAD - 0.4]), P(SPHERE_LO, COL.snow, [1.6, 0.05, -1.4], [2.0, 0.5, 1.5])]))
  for (const a of [1.2, 4.3]) parts.push(...f.put([P(BOX, COL.woodDk, [0, 0, 0], [0.22, 0.22, 2.2], [0.1, 0, 0])], Math.sin(a) * (RAD - 1.3), 6.1, Math.cos(a) * (RAD - 1.3), a))
  // a lantern someone left on a window ledge
  const wa = (9 / N) * Math.PI * 2
  parts.push(...f.put([P(BOX, COL.iron, [0, 0, 0], [0.22, 0.04, 0.22])], Math.sin(wa) * RAD, 7 * CH + 0.05, Math.cos(wa) * RAD, wa))
  glow.push(...f.put([G(BOX, COL.warm, [0, 0, 0], [0.16, 0.24, 0.16], [0, 0, 0], 2.8)], Math.sin(wa) * RAD, 7 * CH + 0.2, Math.cos(wa) * RAD, wa))
  // rubble round the foot, heaviest on the low side
  const rubble: { x: number; z: number }[] = []
  for (let k = 0; k < 22; k++) {
    const a = peak + Math.PI + (R() - 0.5) * 3.4
    const d = RAD + 1.2 + R() * 4.5
    const lx = Math.sin(a) * d, lz = Math.cos(a) * d
    if (Math.abs(lx) < 1.6 && lz > 0) continue // keep the doorway clear
    parts.push(...f.ground([P(BOX, COL.granite[k % 5], [0, 0.25, 0], [0.9 + R() * 0.5, 0.6, 0.7], [(R() - 0.5) * 0.6, R() * 3, (R() - 0.5) * 0.6])], lx, lz, 0, 1, 0.15))
    if (k % 4 === 0) rubble.push({ x: lx, z: lz })
  }
  // a campfire ring and a sundial by the door
  const fire = campfireParts(19, false)
  parts.push(...f.ground(fire.filter((p) => !p.glow), -4.5, 8.5, 0))
  glow.push(...f.ground(fire.filter((p) => p.glow), -4.5, 8.5, 0))
  parts.push(...f.ground(sundialParts(), 4.2, 7.0, 0.3))
  return { parts, glow, f, RAD, tops, N, chord, sundial: f.xz(4.2, 7.0) }
}

// ---------------------------------------------------------------------------------------------------------
// The weather station: lattice mast, Stevenson screen, rain gauge, solar panel, picket fence.
export function weatherStation() {
  const f = new Frame(WEATHER.x, WEATHER.z, toTree(WEATHER.x, WEATHER.z) + 0.4)
  const parts: Part[] = []
  const glow: Part[] = []
  const tri: V3[] = [0, 1, 2].map((i) => [Math.cos(i * 2.094) * 0.35, 0, Math.sin(i * 2.094) * 0.35] as V3)
  const mast: Part[] = [P(BOX, '#b8bcc6', [0, 0.1, 0], [3.2, 0.2, 3.2])]
  const H = 6.6
  for (const p of tri) mast.push(stick([p[0], 0.2, p[2]], [p[0] * 0.6, H, p[2] * 0.6], 0.045, COL.steel, CYL6))
  for (let y = 1; y < H; y += 1.1) {
    const k = y / H
    for (let i = 0; i < 3; i++) {
      const a = tri[i], b = tri[(i + 1) % 3]
      const sa = 1 - 0.4 * k
      mast.push(stick([a[0] * sa, y, a[2] * sa], [b[0] * sa, y, b[2] * sa], 0.02, COL.steel, CYL6))
      mast.push(stick([a[0] * sa, y, a[2] * sa], [b[0] * (sa - 0.07), y + 1.1, b[2] * (sa - 0.07)], 0.014, COL.steel, CYL6))
    }
  }
  mast.push(stick([0, H, 0], [0, H + 0.5, 0], 0.04, COL.steelDk, CYL6), stick([0, H - 0.4, 0], [0.9, H - 0.4, 0], 0.03, COL.steelDk, CYL6))
  // Stevenson screen
  const scr: Part[] = [P(BOX, COL.white, [0, 1.45, 0], [0.85, 0.7, 0.65]), P(BOX, COL.white, [0, 1.86, 0], [0.95, 0.08, 0.75], [0, 0, 0.08])]
  for (const [x, z] of [[-0.35, -0.25], [0.35, -0.25], [-0.35, 0.25], [0.35, 0.25]] as [number, number][]) scr.push(stick([x, 0, z], [x, 1.1, z], 0.03, COL.woodLt, CYL6))
  for (let i = 0; i < 4; i++) scr.push(P(BOX, '#c9cdd8', [0, 1.22 + i * 0.15, 0.33], [0.8, 0.03, 0.01]))
  mast.push(...place(scr, [-1.0, 0, 0.6], 0.3))
  mast.push(P(CYL12, '#6f8a7a', [1.0, 0.5, 0.8], [0.13, 0.42, 0.13]), stick([1.0, 0, 0.8], [1.0, 0.3, 0.8], 0.03, COL.steelDk))
  mast.push(...place([P(BOX, '#24345e', [0, 0, 0], [1.1, 0.05, 0.75], [0.6, 0, 0]), stick([0, -0.9, 0.1], [0, -0.1, 0.05], 0.04, COL.steelDk)], [0.9, 1.0, -0.8], 0))
  mast.push(P(BOX, '#8c93a2', [0.25, 0.75, -0.25], [0.5, 0.7, 0.3]))
  glow.push(...f.put([G(BOX, '#7dff9a', [0.25, 0.95, -0.09], 0.05, [0, 0, 0], 3)], 0, -0.05, 0))
  parts.push(...f.put(mast, 0, -0.05, 0))
  // picket fence, gate gap toward the trail (+Z)
  const fence: Part[] = []
  const S = 3.4
  for (let i = 0; i <= 8; i++) {
    for (const [ax, az, bx, bz] of [[-S, -S, S, -S], [S, -S, S, S], [S, S, -S, S], [-S, S, -S, -S]] as [number, number, number, number][]) {
      const t = i / 8
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t
      if (az === S && bz === S && Math.abs(x) < 1.0) continue
      fence.push(...f.ground([P(BOX, COL.woodLt, [0, 0.42, 0], [0.08, 0.9, 0.05])], x, z, 0, 1, 0.05))
    }
  }
  for (const [ax, az, bx, bz] of [[-S, -S, S, -S], [S, -S, S, S], [-S, S, -S, -S], [-S, S, -1.0, S], [1.0, S, S, S]] as [number, number, number, number][]) {
    const [wx0, wz0] = f.xz(ax, az), [wx1, wz1] = f.xz(bx, bz)
    const y0 = groundHeight(wx0, wz0), y1 = groundHeight(wx1, wz1)
    for (const hy of [0.35, 0.72]) fence.push(stick([wx0, y0 + hy, wz0], [wx1, y1 + hy, wz1], 0.025, COL.woodLt, CYL6))
  }
  parts.push(...fence)
  const [ax, az] = f.xz(0, 0)
  const [vx, vz] = f.xz(0.9, 0)
  return { parts, glow, f, anemo: [ax, f.base - 0.05 + H + 0.5, az] as V3, vane: [vx, f.base - 0.05 + H - 0.4, vz] as V3 }
}

export function anemometerParts(): Part[] {
  const parts: Part[] = [P(CYL8, COL.steelDk, [0, 0.05, 0], [0.05, 0.12, 0.05])]
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    parts.push(stick([0, 0.08, 0], [Math.cos(a) * 0.42, 0.08, Math.sin(a) * 0.42], 0.012, COL.steelDk))
    parts.push(P(HEMI, COL.white, [Math.cos(a) * 0.42, 0.08, Math.sin(a) * 0.42], 0.09, [0, -a, Math.PI / 2]))
  }
  return parts
}
export function vaneParts(): Part[] {
  return [stick([0, 0, 0], [0, 0.22, 0], 0.02, COL.steelDk), stick([-0.5, 0.22, 0], [0.45, 0.22, 0], 0.015, COL.steelDk), P(BOX, '#c8382e', [-0.5, 0.3, 0], [0.24, 0.2, 0.02]), P(CONE4, COL.steelDk, [0.5, 0.22, 0], [0.06, 0.14, 0.03], [0, 0, -Math.PI / 2])]
}

// ---------------------------------------------------------------------------------------------------------
// The giant old lens on its stand, tipped to face the sky.
export function giantLens() {
  const f = new Frame(LENS.x, LENS.z, toTree(LENS.x, LENS.z) + Math.PI)
  const parts: Part[] = [
    stick([-1.7, 0, 0.6], [-1.0, 4.4, 0], 0.13, COL.woodDk, CYL8),
    stick([1.7, 0, 0.6], [1.0, 4.4, 0], 0.13, COL.woodDk, CYL8),
    stick([0, 0, -1.8], [0, 4.2, -0.1], 0.12, COL.woodDk, CYL8),
    stick([-1.05, 4.4, 0], [1.05, 4.4, 0], 0.1, COL.woodDk, CYL8),
    stick([-1.45, 1.4, 0.4], [1.45, 1.4, 0.4], 0.07, COL.wood, CYL6),
    P(CYL8, COL.brassDk, [-1.62, 2.75, 0.2], [0.12, 0.22, 0.12], [0, 0, Math.PI / 2]),
    P(CYL8, COL.brassDk, [1.62, 2.75, 0.2], [0.12, 0.22, 0.12], [0, 0, Math.PI / 2]),
    P(BOX, COL.woodDk, [2.6, 0.55, 1.3], [0.1, 1.1, 0.1]),
    P(BOX, COL.brass, [2.6, 1.15, 1.32], [0.6, 0.4, 0.05], [-0.3, 0, 0]),
  ]
  const ring: Part[] = [P(RING, COL.brass, [0, 0, 0], [1.5, 1.5, 3.2]), P(RING, COL.brassDk, [0, 0, 0], [1.38, 1.38, 2.0])]
  const lens: Part[] = [G(SPHERE, '#bfefff', [0, 0, 0], [1.42, 1.42, 0.14], [0, 0, 0], 1.05)]
  const tilt = -0.95
  const tipped = (ps: Part[]) => ps.map((p) => ({ ...p, rot: [tilt, 0, 0] as V3, pos: [0, 2.75, 0.2] as V3 }))
  return { parts: f.ground([...parts, ...tipped(ring)], 0, 0, 0, 1, 0.08), glow: f.ground(tipped(lens), 0, 0, 0, 1, 0.08), f }
}

// ---------------------------------------------------------------------------------------------------------
// The fallen star: a cluster of big crystals in the crater's floor (its glow pulses, see the sector).
export function fallenStar() {
  const cy = groundHeight(CRATER.x, CRATER.z)
  const R = rand32(456)
  const solid: Part[] = [P(rockGeo(4.4, 1, 0.25, 0.55), '#2a2440', [CRATER.x, cy + 0.2, CRATER.z], [4.2, 2.2, 3.8])]
  for (let i = 0; i < 9; i++) {
    const a = R() * Math.PI * 2, d = 4 + R() * 3.5
    const x = CRATER.x + Math.cos(a) * d, z = CRATER.z + Math.sin(a) * d
    solid.push(P(ROCKS[i % 3], i % 2 ? '#3a3352' : '#23202f', [x, groundHeight(x, z) + 0.1, z], [0.9 + R() * 0.8, 0.6 + R() * 0.4, 0.9 + R() * 0.6], [0, R() * 6, 0]))
  }
  const glow: Part[] = [G(OCTA, COL.cyan, [CRATER.x, cy + 5.2, CRATER.z], [1.25, 7.0, 1.25], [0, 0.4, 0], 2.8)]
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + R() * 0.4
    const tilt = 0.35 + R() * 0.45
    const h = 2.6 + R() * 2.4, w = 0.45 + R() * 0.35
    const d = 1.6 + R() * 1.2
    glow.push(G(OCTA, i % 2 ? COL.violet : COL.cyan, [CRATER.x + Math.cos(a) * d, cy + 1.2 + h * 0.3, CRATER.z + Math.sin(a) * d], [w, h, w], [Math.sin(a) * tilt, a, -Math.cos(a) * tilt], 2.4 + R()))
  }
  for (let i = 0; i < 14; i++) {
    const a = R() * Math.PI * 2, d = 5 + R() * 6
    const x = CRATER.x + Math.cos(a) * d, z = CRATER.z + Math.sin(a) * d
    const h = 0.5 + R() * 0.9
    glow.push(G(OCTA, i % 3 ? COL.cyan : COL.violet, [x, groundHeight(x, z) + h * 0.3, z], [0.15 + R() * 0.12, h, 0.15 + R() * 0.12], [(R() - 0.5) * 0.8, R() * 3, (R() - 0.5) * 0.8], 2.6))
  }
  return { solid, glow, y: cy }
}

// ---------------------------------------------------------------------------------------------------------
// Vignettes.
/** The stargazing camp: two tents round a campfire with a kettle, a telescope, blankets, logs, a lantern. */
export function camp() {
  const f = new Frame(CAMP.x, CAMP.z, toTree(CAMP.x, CAMP.z) + 0.6)
  const parts: Part[] = []
  const glow: Part[] = []
  parts.push(...f.ground(tentParts(COL.canvasRed), -3.6, -1.8, 0.5))
  parts.push(...f.ground(tentParts(COL.canvasMustard), 3.2, -2.6, -0.55))
  const fire = campfireParts(3, false)
  parts.push(...f.ground(fire.filter((p) => !p.glow), 0, 1.2))
  glow.push(...f.ground(fire.filter((p) => p.glow), 0, 1.2))
  // the kettle on its tripod over the fire
  const kettle: Part[] = [
    stick([0.7, 0, 0], [0, 1.5, 0], 0.025, COL.iron),
    stick([-0.35, 0, 0.6], [0, 1.5, 0], 0.025, COL.iron),
    stick([-0.35, 0, -0.6], [0, 1.5, 0], 0.025, COL.iron),
    stick([0, 1.5, 0], [0, 1.0, 0], 0.008, COL.iron),
    P(CYL12, '#3a3f4e', [0, 0.82, 0], [0.18, 0.26, 0.18]),
    P(HEMI, '#3a3f4e', [0, 0.95, 0], [0.18, 0.1, 0.18]),
    stick([0.15, 0.85, 0], [0.3, 0.98, 0], 0.025, '#3a3f4e'),
  ]
  parts.push(...f.ground(kettle, 0, 1.2))
  parts.push(...f.ground(telescopeParts(true), 4.2, 2.4, 2.4))
  // logs to sit on, blankets
  parts.push(...f.ground([P(CYL8, COL.bark, [0, 0.22, 0], [0.24, 2.2, 0.24], [0, 0, Math.PI / 2])], -1.9, 2.6, 0.5))
  parts.push(...f.ground([P(CYL8, COL.barkDk, [0, 0.2, 0], [0.22, 1.8, 0.22], [0, 0, Math.PI / 2])], 1.8, 3.0, -0.6))
  parts.push(...f.ground([P(BOX, '#7a2f3a', [0, 0.47, 0], [1.1, 0.04, 0.8], [0, 0, 0.1]), P(BOX, '#d8c27a', [0.3, 0.48, 0], [0.12, 0.045, 0.82])], -1.9, 2.6, 0.5))
  parts.push(...f.ground([P(BOX, '#2f4a6a', [0, 0.03, 0], [1.6, 0.05, 1.2]), P(BOX, '#c9a23a', [0, 0.04, 0.3], [1.62, 0.055, 0.1])], 0.6, -0.4, 0.3))
  // lantern on a crate, backpacks, firewood
  parts.push(...f.ground([P(BOX, '#8a6a46', [0, 0.3, 0], [0.6, 0.6, 0.5])], -0.8, -2.8, 0.2))
  glow.push(...f.ground([G(BOX, COL.warm, [0, 0.78, 0], [0.16, 0.24, 0.16], [0, 0, 0], 3)], -0.8, -2.8, 0.2))
  parts.push(...f.ground([P(BOX, COL.iron, [0, 0.64, 0], [0.22, 0.04, 0.22]), P(CONE4, COL.iron, [0, 0.95, 0], [0.16, 0.1, 0.16], [0, 0.78, 0])], -0.8, -2.8, 0.2))
  parts.push(...f.ground([P(BOX, '#4a6a3a', [0, 0.35, 0], [0.5, 0.7, 0.32]), P(BOX, '#3a5530', [0, 0.25, 0.18], [0.36, 0.3, 0.1])], 5.0, -1.0, -0.8))
  for (let i = 0; i < 6; i++) parts.push(...f.ground([P(CYL6, i % 2 ? COL.bark : COL.woodDk, [0, 0.1 + Math.floor(i / 3) * 0.18, (i % 3) * 0.2 - 0.2], [0.09, 0.9, 0.09], [0, 0, Math.PI / 2])], -4.8, 2.2, 0.3))
  // a sled
  parts.push(...f.ground([P(BOX, COL.wood, [0, 0.25, 0], [0.6, 0.06, 1.4]), stick([-0.28, 0.05, -0.75], [-0.28, 0.05, 0.6], 0.025, COL.iron), stick([0.28, 0.05, -0.75], [0.28, 0.05, 0.6], 0.025, COL.iron), P(BOX, '#8a5a3a', [0, 0.45, 0.1], [0.5, 0.35, 0.6])], 5.6, 3.6, 1.2))
  const [fx, fz] = f.xz(0, 1.2)
  return { parts, glow, f, flames: [fx, f.gy(0, 1.2), fz] as V3, telescope: f.xz(4.2, 2.4) }
}

/** The meteorite fragment in its own little crater, roped off with a "DO NOT TOUCH" sign. */
export function meteorite() {
  const f = new Frame(METEOR.x, METEOR.z, toTree(METEOR.x, METEOR.z) + 0.25)
  const parts: Part[] = []
  const glow: Part[] = []
  const cy = groundHeight(METEOR.x, METEOR.z)
  parts.push(P(rockGeo(9.1, 1, 0.3, 0.75), '#252232', [METEOR.x, cy + 0.35, METEOR.z], [1.25, 1.0, 1.05], [0.3, 1.1, 0.2]))
  const R = rand32(448)
  for (let i = 0; i < 7; i++) {
    const a = R() * Math.PI * 2
    glow.push(G(OCTA, i % 2 ? COL.violet : COL.cyan, [METEOR.x + Math.cos(a) * 0.75, cy + 0.6 + R() * 0.5, METEOR.z + Math.sin(a) * 0.65], [0.08, 0.35 + R() * 0.25, 0.08], [Math.sin(a) * 0.7, a, -Math.cos(a) * 0.7], 3))
  }
  for (let i = 0; i < 6; i++) {
    const a = R() * Math.PI * 2, d = 1.8 + R() * 1.8
    const x = METEOR.x + Math.cos(a) * d, z = METEOR.z + Math.sin(a) * d
    parts.push(P(ROCKS[i % 3], '#2e2a3c', [x, groundHeight(x, z) + 0.05, z], 0.18 + R() * 0.15))
    glow.push(G(OCTA, COL.cyan, [x, groundHeight(x, z) + 0.2, z], [0.05, 0.18, 0.05], [0.4, a, 0.2], 2.6))
  }
  // the rope fence: red and white posts, rope sagging between them
  const posts: [number, number, number][] = []
  const NP = 10
  for (let i = 0; i < NP; i++) {
    const a = (i / NP) * Math.PI * 2
    const [x, z] = f.xz(Math.sin(a) * 5.4, Math.cos(a) * 5.4)
    const g = groundHeight(x, z)
    posts.push([x, g, z])
    parts.push(P(CYL8, i % 2 ? '#e8e4dc' : '#c8382e', [x, g + 0.5, z], [0.06, 1.1, 0.06]), P(SPHERE_LO, '#e8e4dc', [x, g + 1.08, z], 0.08))
  }
  for (let i = 0; i < NP; i++) {
    const a = posts[i], b = posts[(i + 1) % NP]
    const m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.72, (a[2] + b[2]) / 2]
    parts.push(stick([a[0], a[1] + 0.98, a[2]], m, 0.016, '#d8c8a0'), stick(m, [b[0], b[1] + 0.98, b[2]], 0.016, '#d8c8a0'))
  }
  // the sign, facing the trail (local +Z)
  const [sx, sz] = f.xz(0.9, 6.6)
  const sg = groundHeight(sx, sz)
  const sign = place([P(BOX, COL.woodDk, [-0.55, 0.6, 0], [0.08, 1.2, 0.08]), P(BOX, COL.woodDk, [0.55, 0.6, 0], [0.08, 1.2, 0.08]), P(BOX, '#f2ead8', [0, 1.15, 0.02], [1.5, 0.5, 0.05]), P(BOX, '#c8382e', [0, 1.15, 0.0], [1.6, 0.6, 0.04])], [sx, sg - 0.05, sz], f.yaw)
  parts.push(...sign)
  const tx = sx + Math.sin(f.yaw) * 0.06, tz = sz + Math.cos(f.yaw) * 0.06
  return { parts, glow, f, posts, text: { pos: [tx, sg - 0.05 + 1.15, tz] as V3, rotY: f.yaw }, rock: { x: METEOR.x, z: METEOR.z, y: cy } }
}

/** A broken telescope lying in the snow near the tower, its tripod snapped. */
export function brokenTelescope(x: number, z: number, yaw: number): Part[] {
  const f = new Frame(x, z, yaw)
  return [
    ...f.ground([P(CYL12, COL.white, [0, 0.28, 0], [0.28, 3.0, 0.28], [0, 0, Math.PI / 2 - 0.08]), P(CYL12, COL.brass, [1.5, 0.3, 0], [0.32, 0.25, 0.32], [0, 0, Math.PI / 2]), P(CYL12, COL.iron, [-1.6, 0.25, 0], [0.12, 0.3, 0.12], [0, 0, Math.PI / 2])], 0, 0, 0),
    ...f.ground([stick([0, 0, 0], [0.1, 1.5, 0.2], 0.04, COL.wood), stick([0.6, 0, 0.3], [0.1, 1.5, 0.2], 0.04, COL.wood), stick([0, 0.02, 0], [0.9, 0.12, -0.9], 0.04, COL.wood)], 2.4, 1.2, 0.4),
    ...f.ground([P(CYL12, COL.iron, [0, 0.05, 0], [0.32, 0.08, 0.32])], -0.5, 1.1, 0),
    ...f.ground([P(SPHERE_LO, COL.snow, [0, 0.1, 0], [1.2, 0.35, 0.6])], 0.4, -0.35, 0),
  ]
}

/** A star map painted on a flat rock: glowing dots and lines on a granite table. */
export function starMapRock(x: number, z: number, yaw: number) {
  const f = new Frame(x, z, yaw)
  const parts = f.ground([P(SL[2], COL.granite[1], [0, 0.25, 0], [2.3, 0.42, 1.6])], 0, 0, 0, 1, 0.1)
  const R = rand32(77)
  const dots: V3[] = []
  for (let i = 0; i < 16; i++) dots.push([(R() - 0.5) * 3.4, 0.6, (R() - 0.5) * 2.2])
  const g: Part[] = []
  for (const d of dots) g.push(G(BOX, R() < 0.3 ? COL.cyan : '#ffffff', d, [0.07, 0.02, 0.07], [0, 0.78, 0], 1.8))
  for (let i = 0; i < 9; i++) {
    const a = dots[i], b = dots[i + 1]
    const len = Math.hypot(b[0] - a[0], b[2] - a[2])
    g.push(G(BOX, '#7aa8ff', [(a[0] + b[0]) / 2, 0.595, (a[2] + b[2]) / 2], [len, 0.01, 0.025], [0, -Math.atan2(b[2] - a[2], b[0] - a[0]), 0], 1.0))
  }
  g.push(G(RING, '#c9a0ff', [0, 0.6, 0], [1.3, 1.3, 0.3], [Math.PI / 2, 0, 0], 1.0))
  return { parts, glow: f.ground(g, 0, 0, 0, 1, 0.1) }
}

/** A lone chair facing the horizon, a blanket over its back and a mug in the snow. */
export function loneChair(x: number, z: number, yaw: number): Part[] {
  const f = new Frame(x, z, yaw)
  const chair: Part[] = [
    P(BOX, COL.wood, [0, 0.46, 0], [0.55, 0.06, 0.5]),
    P(BOX, COL.wood, [0, 0.95, -0.24], [0.55, 0.9, 0.06], [-0.12, 0, 0]),
    ...[[-0.24, -0.21], [0.24, -0.21], [-0.24, 0.21], [0.24, 0.21]].map(([lx, lz]) => P(BOX, COL.woodDk, [lx, 0.22, lz], [0.05, 0.46, 0.05])),
    P(BOX, '#7a2f3a', [0, 1.05, -0.29], [0.62, 0.75, 0.05], [-0.12, 0, 0]),
    P(BOX, '#d8c27a', [0, 1.05, -0.3], [0.08, 0.76, 0.055], [-0.12, 0, 0]),
    P(CYL8, '#e8e0d0', [0.5, 0.06, 0.25], [0.05, 0.12, 0.05]),
    P(BOX, '#3a5a8a', [-0.45, 0.04, 0.35], [0.22, 0.05, 0.3], [0, 0.3, 0]),
  ]
  return f.ground(chair, 0, 0, 0, 1.15, 0.05)
}

/** The bench beside the armillary with a notebook and a pencil left on it. */
export function notebookBench(x: number, z: number, yaw: number): Part[] {
  const f = new Frame(x, z, yaw)
  return f.ground([...benchParts(), P(BOX, '#f2ead8', [-0.18, 0.49, 0.05], [0.24, 0.02, 0.32], [0, 0, 0.08]), P(BOX, '#f2ead8', [0.08, 0.49, 0.05], [0.24, 0.02, 0.32], [0, 0, -0.08]), P(BOX, '#2f4a6a', [-0.05, 0.475, 0.05], [0.52, 0.015, 0.34]), P(CYL6, '#d8a020', [0.3, 0.49, 0.18], [0.012, 0.18, 0.012], [Math.PI / 2, 0.5, 0])], 0, 0, 0, 1, 0.04)
}

