/**
 * The Frost Kingdom's landmarks, built straight into world space: the Great Ice Arch over the spoke path, the
 * Crystal Spires (see-through shells with glowing cores), the Frozen Court (a ring of four ice sculptures — a
 * knight, a swan, a stag and a dragon — round a frozen fountain), the Ice Labyrinth (a seeded, always-solvable
 * maze with a frozen queen at its heart), the avenue's pillar prop and the ice bridges over the crevasses.
 */
import * as THREE from 'three'
import type { Item, Shape } from '../scatter'
import { CREV_WALL, crevasseQuery, CREVASSES, type Crevasse, CW, SITES } from '../biomes/castle'
import { type Bag, bag, block, box, column, cone, crystal, cyl, dome, extrude, icicles, lathe, lump, octa, sphere, sweep, torus, tube } from './geo'
import { PAL, PALE } from './props'
import { local, meshY, rng, YAW_OUT, yawTo } from './util'
import { railBlocked } from '../../rail/route'

/** Everything the layout collects while building landmarks. */
export type Ctx = {
  ice: Bag
  iceOuter: Bag
  snowy: Bag
  glow: Bag
  shell: Bag
  /** thin see-through ice for things frozen inside a block (the sword, the chest) */
  clear: Bag
  core: Bag
  shapes: Shape[]
  flames: Item[]
  items: Record<string, Item[]>
  perches: { x: number; y: number; z: number; ry: number }[]
  /** each item with the number of shapes there were when it came (the layout's railway pass takes an item's colliders,
   * the ones made for it right after it, with the item) */
  added?: [Item, number][]
}
export const push = (cx: Ctx, fam: string, it: Item) => {
  ;(cx.added ??= []).push([it, cx.shapes.length])
  return (cx.items[fam] ??= []).push(it)
}

const _c = new THREE.Color()
const _tip = new THREE.Vector3()
const _tipE = new THREE.Euler()
const mixHex = (a: string, b: string, t: number) => '#' + _c.set(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, t))).getHexString()
const cyl0 = (cx: Ctx, x: number, y: number, z: number, r: number, h: number) => cx.shapes.push({ kind: 'cyl', x, y: y + h / 2, z, r, hh: h / 2 })
/** Clear of the rail corridor by 6 m past a collider's reach (what `rail.conflicts(6)` checks). */
const offRail = (x: number, z: number, reach: number) => !railBlocked(x, z, reach + 1.5)
const box0 = (cx: Ctx, x: number, y: number, z: number, hx: number, hy: number, hz: number, ry: number) => cx.shapes.push({ kind: 'box', x, y: y + hy, z, hx, hy, hz, ry })

/**
 * A cylinder inside the main crystal of a crystalsA or crystalsB cluster (item at x, y, z, scale s, yaw ry). That crystal
 * leans a little (crystalCluster), so the cylinder stands on its axis halfway up and fills 80% of it across the flats; it
 * stops below where the body narrows to its tip (0.85 m per unit for A, 1.88 m for B; the side crystals splay past it)
 * but stands at least 0.93 / 0.97 m over the item, too high to step onto.
 */
export function crystalCore(kind: 'A' | 'B', x: number, y: number, z: number, s: number, ry: number): Extract<Shape, { kind: 'cyl' }> {
  // the main crystal's lean at its body top (tx, tz), its foot and body top over the item, per unit of scale
  const [tx, tz, foot, body, r, top0, min] = kind === 'A' ? [0.026, 0.056, 0.225, 0.943, 0.16, 0.85, 0.93] : [0.012, 0.172, 0.45, 1.884, 0.245, 1.88, 0.97]
  const top = Math.max(s * top0, min), k = (top / s / 2 + foot) / (body + foot)
  const c = Math.cos(ry), sn = Math.sin(ry)
  return { kind: 'cyl', x: x + s * k * (tx * c + tz * sn), y: y + (top - 0.2) / 2, z: z + s * k * (tz * c - tx * sn), r: r * s, hh: (top + 0.2) / 2 }
}

// ---------------------------------------------------------------------------------------------------------
// The Great Ice Arch (r 200, spanning the spoke path; clearance over the path > 11 m)

export function greatArch(cx: Ctx) {
  const s = SITES.arch
  const y0 = meshY(s.x, s.z)
  const yaw = YAW_OUT // local +Z outward, local X across the path
  const b = cx.ice
  const rand = rng(101)
  const SPAN = 11.5, H = 16.2
  const P = (th: number): [number, number, number] => {
    const sn = Math.sin(th)
    return [SPAN * Math.cos(th), H * Math.sign(sn) * Math.pow(Math.abs(sn), 0.82) - 0.9, 0]
  }
  const R = (th: number) => 1.45 + 1.25 * Math.pow(1 - Math.abs(Math.sin(th)), 1.4)
  b.at(s.x, y0, s.z, yaw, () => {
    // the body: a thick swept band of blue ice, fat at the feet, sunk into the ground
    const pts: [number, number, number][] = [], rad: number[] = []
    const N = 30
    for (let i = 0; i <= N; i++) {
      const th = -0.1 + (i / N) * (Math.PI + 0.2)
      pts.push(P(th))
      rad.push(R(th))
    }
    b.add(sweep(pts, rad, 9), PAL.navy, { top: PAL.iceLite, flat: true })
    // a second, thinner band twisted round it (the arch looks grown, not built)
    const pts2: [number, number, number][] = [], rad2: number[] = []
    for (let i = 0; i <= N; i++) {
      const th = -0.05 + (i / N) * (Math.PI + 0.1)
      const [x, y] = P(th)
      const k = Math.sin(th * 7) * R(th) * 0.55
      pts2.push([x + Math.cos(th) * k * 0.5, y + Math.sin(th) * k * 0.5, Math.cos(th * 7) * R(th) * 0.62])
      rad2.push(R(th) * 0.55)
    }
    b.add(sweep(pts2, rad2, 7), PAL.deep, { top: PAL.ice, flat: true })
    // a crown of crystals bursting from the outer side, longest at the top
    for (let i = 0; i < 46; i++) {
      const th = 0.12 + (i / 45) * (Math.PI - 0.24) + (rand() - 0.5) * 0.05
      const [x, y] = P(th)
      const r = R(th)
      const nx = Math.cos(th), ny = Math.sin(th)
      const top = Math.pow(Math.sin(th), 3)
      const L = 1.1 + rand() * 1.6 + top * (2.2 + rand() * 2.2)
      const cr = 0.2 + rand() * 0.18 + top * 0.18
      const z = (rand() - 0.5) * r * 1.3
      const tilt = (rand() - 0.5) * 0.9 - z * 0.25
      const rz = -Math.atan2(nx, ny) + (rand() - 0.5) * 0.5
      b.add(crystal(1, 1, 0.45, 0.88), i % 3 ? PAL.deep : PAL.navy, { pos: [x + nx * r * 0.55, y + ny * r * 0.55, z], rot: [tilt, 0, rz], scale: [cr, L, cr], top: i % 4 ? PAL.cyan : PAL.white, flat: true })
      if (i % 5 === 2) cx.glow.add(octa(1), PAL.cyan, { pos: local(s.x, y0, s.z, yaw, x + nx * (r + L * 0.35), y + ny * (r + L * 0.35), z), scale: [cr * 0.6, L * 0.3, cr * 0.6], glow: true, intensity: 2.2 })
    }
    // the keystone: one great crystal standing on the crown
    b.add(crystal(1, 1, 0.5, 0.9), PAL.deep, { pos: [0, H + 0.2, 0], scale: [0.75, 4.6, 0.75], top: PAL.white, flat: true })
    for (const sd of [-1, 1]) b.add(crystal(1, 1, 0.5, 0.9), PAL.navy, { pos: [sd * 0.9, H - 0.2, sd * 0.3], rot: [sd * 0.2, 0, -sd * 0.42], scale: [0.45, 3.0, 0.45], top: PAL.cyan, flat: true })
    // a fringe of icicles under the span (tips stay > 10.5 m above the path)
    for (let i = 0; i < 40; i++) {
      const th = 0.24 * Math.PI + (i / 39) * 0.52 * Math.PI
      const [x, y] = P(th)
      const yUnder = y - R(th) * 0.9
      const len = 0.5 + rand() * (Math.abs(x) < 4 ? 1.0 : 2.0)
      const rr = 0.09 + rand() * 0.1
      b.add(cone(1, 1, 5), PAL.ice, { pos: [x, yUnder - len / 2, (rand() - 0.5) * 2.2], rot: [Math.PI, rand() * 3, 0], scale: [rr, len, rr], top: PAL.white })
    }
    // crystal clusters and fallen blocks about the feet (kept off the path)
    for (const side of [-1, 1])
      for (let k = 0; k < 8; k++) {
        const x = side * (8.6 + rand() * 6.5), z = (rand() - 0.5) * 9
        if (k % 2) {
          const n = 3 + Math.floor(rand() * 3)
          for (let c = 0; c < n; c++) {
            const a = rand() * 6.28, tilt = c ? 0.3 + rand() * 0.5 : rand() * 0.15
            b.add(crystal(1, 1, 0.45, 0.88), PAL.deep, { pos: [x + Math.sin(a) * 0.4 * c, -0.2, z + Math.cos(a) * 0.4 * c], rot: [Math.cos(a) * tilt, rand() * 2, -Math.sin(a) * tilt], scale: [0.25 + rand() * 0.15, (c ? 1.2 : 2.4) + rand() * 1.4, 0.25 + rand() * 0.15], top: PAL.cyan, flat: true })
          }
        } else {
          const r = 0.6 + rand() * 1.0
          b.add(block(1, 1, 1), mixHex(PAL.navy, PAL.glacier, rand()), { pos: [x, -0.3, z], scale: [r * 1.4, r, r * 1.1], rot: [rand() * 0.5, rand() * 3, rand() * 0.5], top: PAL.iceLite, flat: true })
        }
      }
  })
  for (const side of [-1, 1]) {
    const p = local(s.x, y0, s.z, yaw, side * SPAN, 0, 0)
    // (inside the legs, which taper as they rise)
    cyl0(cx, p[0], y0 - 1, p[2], 2.5, 10)
    const q = local(s.x, y0, s.z, yaw, side * 10.2, 0, 0)
    cyl0(cx, q[0], y0 + 8, q[2], 1.9, 4)
  }
  const top = local(s.x, y0, s.z, yaw, 1.6, H + 0.45, 0.2)
  cx.perches.push({ x: top[0], y: top[1], z: top[2], ry: yaw + Math.PI })
}

// ---------------------------------------------------------------------------------------------------------
// The Crystal Spires (r 452, off −5°): giant see-through crystals with glowing cores

export function crystalSpireCluster(cx: Ctx, x0: number, z0: number, seed: number, scale: number, colliders: boolean) {
  const rand = rng(seed)
  const y0 = meshY(x0, z0)
  type C = { a: number; d: number; r: number; h: number; tilt: number }
  const list: C[] = [{ a: 0, d: 0, r: 3.1, h: 41, tilt: 0.04 }]
  for (let i = 0; i < 4; i++) list.push({ a: (i / 4) * Math.PI * 2 + rand() * 0.6, d: 4.6 + rand() * 1.8, r: 1.75 + rand() * 0.5, h: 19 + rand() * 9, tilt: 0.16 + rand() * 0.14 })
  for (let i = 0; i < 6; i++) list.push({ a: (i / 6) * Math.PI * 2 + 0.4 + rand() * 0.5, d: 7 + rand() * 3, r: 0.9 + rand() * 0.4, h: 7 + rand() * 6, tilt: 0.25 + rand() * 0.2 })
  for (let i = 0; i < 12; i++) list.push({ a: rand() * Math.PI * 2, d: 9 + rand() * 6, r: 0.38 + rand() * 0.32, h: 1.8 + rand() * 3.4, tilt: 0.3 + rand() * 0.4 })
  for (const c of list) {
    const r = c.r * scale, h = c.h * scale, d = c.d * scale
    const x = x0 + Math.sin(c.a) * d, z = z0 + Math.cos(c.a) * d
    const y = Math.min(y0, meshY(x, z)) - 0.4 * scale
    const rot: [number, number, number] = [Math.cos(c.a) * c.tilt, rand() * 1.5, -Math.sin(c.a) * c.tilt]
    // deep blue shells grading to glacier blue (they read against the pale hills and sky from afar), cores
    // that pulse brighter, and a glowing tip on every big crystal
    cx.shell.add(crystal(1, 1, 0.38, 0.9), h > 10 ? '#1d54a2' : PAL.deep, { pos: [x, y, z], rot, scale: [r, h * 0.8, r], top: h > 10 ? '#5ea4dd' : PAL.white, flat: true })
    if (h > 4) cx.core.add(crystal(1, 1, 0.38, 0.9), '#2f9bff', { pos: [x, y, z], rot, scale: [r * 0.38, h * 0.74, r * 0.38], top: '#d8f8ff', glow: true, intensity: h > 15 ? 2.3 : 1.7 })
    if (h > 12) {
      _tip.set(0, 1.104 * h, 0).applyEuler(_tipE.set(...rot))
      cx.core.add(octa(1), '#e6fbff', { pos: [x + _tip.x, y + _tip.y - r * 0.3, z + _tip.z], rot, scale: [r * 0.32, r * 0.95, r * 0.32], glow: true, intensity: 3.4 })
    }
    if (colliders && r > 0.8) {
      // upright cylinders inside the leaning crystal, up to 2.8 m over the ground at its foot (too high to climb): each
      // centred on its axis half-way up and as wide as fits there (90% of the flats less the lean across its height);
      // one that leans far gets two, one above the other
      const g = meshY(x, z), lo0 = g - 0.2, hi0 = g + 2.8
      const fit = (lo: number, hi: number) => 0.9 * (0.866 * r * (1 - (0.1 * (hi - y)) / (0.8 * h)) - ((hi - lo) / 2) * Math.tan(c.tilt))
      const n = fit(lo0, hi0) < 0.6 * r ? 2 : 1
      for (let k = 0; k < n; k++) {
        const lo = lo0 + ((hi0 - lo0) * k) / n, hi = lo0 + ((hi0 - lo0) * (k + 1)) / n, foot = k ? lo : y
        _tip.set(0, ((lo + hi) / 2 - y) / Math.cos(c.tilt), 0).applyEuler(_tipE.set(...rot))
        if (offRail(x + _tip.x, z + _tip.z, fit(lo, hi))) cyl0(cx, x + _tip.x, foot, z + _tip.z, fit(lo, hi), hi - foot)
      }
    }
  }
  // a mound of blue ice rubble at their feet
  for (let k = 0; k < 16; k++) {
    const a = rand() * Math.PI * 2, d = (2 + rand() * 9) * scale
    const r = (0.9 + rand() * 1.8) * scale
    const x = x0 + Math.sin(a) * d, z = z0 + Math.cos(a) * d
    cx.iceOuter.add(lump(1, 1, 0.25, 1.6, k), mixHex(PAL.navy, PAL.glacier, rand() * 0.8), { pos: [x, meshY(x, z) + r * 0.1, z], scale: [r * 1.3, r * 0.7, r], rot: [rand() * 3, rand() * 3, 0], flat: true })
  }
}

// ---------------------------------------------------------------------------------------------------------
// The Frozen Court (r 238, off +9.5°): four sculptures round a frozen fountain on a polished floor

function plinth(b: Bag, w = 2.2, h = 1.0) {
  b.add(column(w * 0.55, 0.25, 6), PAL.glacier, { flat: true })
  b.add(column(w * 0.46, h - 0.25, 6), PAL.ice, { pos: [0, 0.25, 0], top: PAL.iceLite, flat: true })
  b.add(column(w * 0.5, 0.14, 6), PAL.iceLite, { pos: [0, h - 0.04, 0], flat: true })
}

function knight(b: Bag) {
  plinth(b)
  const I = PAL.ice, L = PAL.iceLite
  b.at(0, 1.1, 0, 0, () => {
    for (const x of [-0.24, 0.24]) {
      b.add(box(0.3, 1.15, 0.36), I, { pos: [x, 0.58, 0], top: L })
      b.add(box(0.36, 0.22, 0.5), PAL.glacier, { pos: [x, 0.1, 0.06] })
    }
    b.add(cyl(0.48, 0.58, 0.55, 8), I, { pos: [0, 1.3, 0], top: L })
    b.add(box(0.95, 0.95, 0.55), I, { pos: [0, 1.95, 0], top: L })
    b.add(sphere(0.3, 8, 6), L, { pos: [-0.58, 2.35, 0], scale: [1, 0.8, 1] })
    b.add(sphere(0.3, 8, 6), L, { pos: [0.58, 2.35, 0], scale: [1, 0.8, 1] })
    // arms down to the hands resting on the sword's pommel
    for (const side of [-1, 1]) b.add(cyl(0.12, 0.14, 0.95, 6), I, { pos: [side * 0.42, 1.95, 0.32], rot: [0.9, 0, -side * 0.35] })
    b.add(sphere(0.16, 8, 6), L, { pos: [0, 1.7, 0.66] })
    // the sword, point down
    b.add(box(0.12, 1.65, 0.04), PAL.white, { pos: [0, 0.78, 0.7], top: L })
    b.add(box(0.62, 0.08, 0.1), PAL.glacier, { pos: [0, 1.55, 0.7] })
    // helm with visor and plume, cape behind
    b.add(cyl(0.27, 0.3, 0.55, 10), I, { pos: [0, 2.72, 0], top: L })
    b.add(dome(0.27, 10, 4), L, { pos: [0, 3.0, 0] })
    b.add(box(0.36, 0.05, 0.05), PAL.navy, { pos: [0, 2.78, 0.28] })
    b.add(tube('plume', [[0, 3.2, 0], [0, 3.55, -0.2], [0, 3.5, -0.6], [0, 3.15, -0.85]], 0.08, 10, 5), L, {})
    b.add(box(1.05, 1.9, 0.1), PAL.glacier, { pos: [0, 1.45, -0.34], rot: [-0.1, 0, 0], top: L })
  })
}

function swan(b: Bag) {
  plinth(b)
  const I = PAL.ice, L = PAL.iceLite
  b.at(0, 1.1, 0, 0, () => {
    b.add(sphere(1, 12, 8), I, { pos: [0, 0.5, -0.1], scale: [0.62, 0.48, 0.95], top: L })
    b.add(cone(0.3, 0.7, 6), I, { pos: [0, 0.65, -1.05], rot: [-1.9, 0, 0] })
    b.add(tube('swan-neck', [[0, 0.7, 0.55], [0, 1.25, 0.85], [0, 1.85, 0.6], [0, 2.15, 0.25], [0, 2.1, 0.62]], 0.12, 16, 6), L, {})
    b.add(sphere(1, 10, 8), L, { pos: [0, 2.12, 0.62], scale: [0.16, 0.15, 0.24] })
    b.add(cone(0.06, 0.28, 5), PAL.glacier, { pos: [0, 2.06, 0.9], rot: [1.75, 0, 0] })
    // raised wings, feathered at the trailing edge
    const wing: [number, number][] = [[0, 0], [0.35, 0.95], [0.7, 1.55], [0.95, 1.7], [1.05, 1.35], [0.98, 0.9], [1.0, 0.55], [0.8, 0.2], [0.55, -0.05]]
    for (const side of [-1, 1])
      b.add(extrude('swan-wing', wing, 0.1), I, { pos: [side * 0.35, 0.6, -0.15], rot: [0, side < 0 ? Math.PI : 0, side * 0.35], scale: [1, 1, 1.4], top: L })
  })
}

function stag(b: Bag) {
  plinth(b, 2.4)
  const I = PAL.ice, L = PAL.iceLite
  b.at(0, 1.1, 0, 0, () => {
    b.add(sphere(1, 12, 8), I, { pos: [0, 1.3, -0.05], scale: [0.42, 0.45, 0.95], top: L })
    for (const [x, z] of [[-0.22, 0.6], [0.22, 0.6], [-0.22, -0.65], [0.22, -0.65]]) b.add(cyl(0.07, 0.1, 1.1, 6), I, { pos: [x, 0.55, z] })
    b.add(cyl(0.16, 0.24, 0.85, 7), I, { pos: [0, 1.85, 0.75], rot: [0.55, 0, 0], top: L })
    b.add(box(0.28, 0.3, 0.55), L, { pos: [0, 2.25, 1.08], rot: [0.35, 0, 0] })
    b.add(sphere(0.07, 6, 5), PAL.glacier, { pos: [0, 2.14, 1.36] })
    for (const side of [-1, 1]) {
      b.add(cone(0.06, 0.25, 4), I, { pos: [side * 0.16, 2.44, 0.98], rot: [0, 0, -side * 1.0] })
      // antlers: a main beam with three tines
      const ax = side * 0.12
      b.add(cyl(0.035, 0.05, 0.9, 5), L, { pos: [ax + side * 0.25, 2.8, 0.95], rot: [-0.3, 0, -side * 0.55] })
      b.add(cyl(0.03, 0.045, 0.7, 5), L, { pos: [ax + side * 0.55, 3.3, 0.8], rot: [-0.5, 0, -side * 0.2] })
      for (let k = 0; k < 3; k++) b.add(cone(0.03, 0.42, 4), L, { pos: [ax + side * (0.3 + k * 0.17), 3.0 + k * 0.22, 1.02 - k * 0.05], rot: [0.5, 0, side * 0.3] })
    }
    b.add(cone(0.08, 0.25, 5), L, { pos: [0, 1.45, -1.0], rot: [-2.2, 0, 0] })
  })
}

function dragon(b: Bag) {
  plinth(b, 2.6)
  const I = PAL.ice, L = PAL.iceLite
  b.at(0, 1.1, 0, 0, () => {
    // a coiled body rising into an S-neck
    b.add(tube('dragon-body', [[0.8, 0.35, -0.6], [0.2, 0.35, -0.95], [-0.6, 0.4, -0.5], [-0.75, 0.45, 0.25], [-0.2, 0.55, 0.7], [0.4, 0.8, 0.45], [0.45, 1.4, 0.05], [0.1, 2.1, 0.25], [0.05, 2.6, 0.75]], 0.3, 32, 8), I, { top: L })
    b.add(tube('dragon-tail', [[0.8, 0.35, -0.6], [1.15, 0.3, 0.0], [1.0, 0.25, 0.5], [0.7, 0.3, 0.75]], 0.16, 10, 6), I, {})
    b.add(cone(0.14, 0.4, 4), L, { pos: [0.6, 0.35, 0.85], rot: [Math.PI / 2, 0, 0.4], flat: true })
    // head with horns and a snout
    b.add(box(0.42, 0.36, 0.6), L, { pos: [0.05, 2.75, 0.95], rot: [0.25, 0, 0] })
    b.add(box(0.3, 0.22, 0.4), I, { pos: [0.05, 2.62, 1.38], rot: [0.3, 0, 0] })
    for (const side of [-1, 1]) {
      b.add(cone(0.06, 0.55, 4), L, { pos: [side * 0.16, 3.05, 0.75], rot: [-0.8, 0, -side * 0.25] })
      b.add(sphere(0.05, 6, 5), PAL.cyan, { pos: [side * 0.15, 2.84, 1.2], glow: true, intensity: 1.8 })
    }
    // spread wings
    const wing: [number, number][] = [[0, 0], [0.4, 0.9], [1.2, 1.6], [1.9, 1.75], [1.55, 1.15], [1.75, 0.7], [1.25, 0.55], [1.2, 0.1], [0.6, 0.15]]
    for (const side of [-1, 1]) b.add(extrude('dragon-wing', wing, 0.06), PAL.glacier, { pos: [side * 0.25, 1.55, 0.05], rot: [0.15, side < 0 ? Math.PI : 0, side * 0.25], top: L })
    // spines down the back
    for (let k = 0; k < 6; k++) b.add(cone(0.07, 0.3, 4), L, { pos: [0.4 - k * 0.05, 1.0 + k * 0.32, -0.2 + k * 0.08], rot: [-0.3, 0, 0], flat: true })
  })
}

function fountain(b: Bag, glow: Bag) {
  const I = PAL.ice, L = PAL.iceLite
  b.add(lathe('cf-low', [[0, 0.3], [2.25, 0.3], [2.25, 0.68], [2.55, 0.68], [2.62, 0.42], [2.5, 0]], 28), PAL.glacier, { top: L })
  b.add(cyl(2.22, 2.22, 0.06, 28), '#cdeefa', { pos: [0, 0.58, 0] })
  b.add(cyl(0.32, 0.45, 1.3, 10), I, { pos: [0, 1.0, 0], top: L })
  b.add(lathe('cf-mid', [[0, 0.15], [1.25, 0.15], [1.25, 0.34], [1.4, 0.34], [1.35, 0.1], [0.6, -0.15], [0.25, -0.18]], 22), PAL.glacier, { pos: [0, 1.75, 0], top: L })
  b.add(cyl(0.18, 0.24, 1.0, 8), I, { pos: [0, 2.3, 0] })
  b.add(lathe('cf-top', [[0, 0.1], [0.65, 0.1], [0.65, 0.24], [0.78, 0.24], [0.7, 0.05], [0.18, -0.12]], 18), PAL.glacier, { pos: [0, 2.85, 0], top: L })
  // frozen spray: a jet and arcs leaning out, frozen mid-splash
  b.add(cone(0.16, 1.5, 6), L, { pos: [0, 3.75, 0] })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    b.add(cone(0.07, 1.0, 5), L, { pos: [Math.sin(a) * 0.32, 3.4, Math.cos(a) * 0.32], rot: [Math.cos(a) * 0.75, 0, -Math.sin(a) * 0.75] })
    b.add(cone(0.06, 0.8, 5), I, { pos: [Math.sin(a) * 1.0, 2.35, Math.cos(a) * 1.0], rot: [Math.cos(a) * 2.4, 0, -Math.sin(a) * 2.4] })
  }
  const rand = rng(77)
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    const len = 0.18 + rand() * 0.2
    b.add(cone(0.05, 1, 5), L, { pos: [Math.sin(a) * 2.58, 0.6 - len / 2, Math.cos(a) * 2.58], rot: [Math.PI, 0, 0], scale: [1, len, 1] })
    if (i % 2 === 0) {
      const l2 = 0.2 + rand() * 0.25
      b.add(cone(0.04, 1, 5), L, { pos: [Math.sin(a) * 1.38, 1.85 - l2 / 2, Math.cos(a) * 1.38], rot: [Math.PI, 0, 0], scale: [1, l2, 1] })
    }
  }
  glow.add(octa(0.3), PAL.cyan, { pos: [0, 4.75, 0], glow: true, intensity: 2.6 })
  glow.add(cyl(0.9, 0.9, 0.04, 16), '#9fe6ff', { pos: [0, 0.62, 0], glow: true, intensity: 0.9 })
}

export const COURT = { R: 12.6, ring: 13.4, sculptR: 8.6 }
export function frozenCourt(cx: Ctx) {
  const s = SITES.court
  const y0 = meshY(s.x, s.z)
  const yaw = Math.atan2(-CW[0], -CW[1]) // local +Z faces the spoke path
  const b = cx.ice
  const rand = rng(211)
  b.at(s.x, y0, s.z, yaw, () => {
    fountain(b, cx.glow)
    // the curb: a low ring of ice blocks with entrances toward the path (+Z) and out the back (−Z)
    const n = 40
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const gap = Math.min(Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))))
      if (gap < 0.2) continue
      b.add(box(1.95, 0.55, 0.8), PALE[i % PALE.length], { pos: [Math.sin(a) * COURT.ring, 0.24, Math.cos(a) * COURT.ring], rot: [0, a, 0], top: PAL.iceLite, flat: true })
    }
  })
  // the four sculptures on the diagonals, facing out to greet visitors
  const makers = [knight, swan, stag, dragon]
  makers.forEach((make, i) => {
    const a = Math.PI / 4 + (i * Math.PI) / 2
    const p = local(s.x, y0, s.z, yaw, Math.sin(a) * COURT.sculptR, 0, Math.cos(a) * COURT.sculptR)
    const ry = yaw + a
    b.at(p[0], meshY(p[0], p[2]), p[2], ry, () => make(b))
    cyl0(cx, p[0], y0, p[2], 1.25, 3.5)
  })
  cyl0(cx, s.x, y0, s.z, 2.6, 0.7)
  cyl0(cx, s.x, y0, s.z, 0.6, 3.5)
  // (the curb is 0.52 m tall, under the player's 0.7 m autostep: it is stepped over, so it has no collider)
  // benches between the sculptures, braziers at the entrances, drifts outside
  for (const a of [Math.PI / 2, (3 * Math.PI) / 2]) {
    const p = local(s.x, y0, s.z, yaw, Math.sin(a) * 10.8, 0, Math.cos(a) * 10.8)
    push(cx, 'bench', { x: p[0], y: meshY(p[0], p[2]), z: p[2], ry: yaw + a + Math.PI })
    box0(cx, p[0], meshY(p[0], p[2]), p[2], 1.05, 0.45, 0.35, yaw + a)
  }
  for (const a of [0.27, -0.27, Math.PI + 0.27, Math.PI - 0.27]) {
    const p = local(s.x, y0, s.z, yaw, Math.sin(a) * COURT.ring, 0, Math.cos(a) * COURT.ring)
    push(cx, 'brazier', { x: p[0], y: meshY(p[0], p[2]) - 0.05, z: p[2], ry: rand() * 6 })
    cx.flames.push({ x: p[0], y: meshY(p[0], p[2]) - 0.05 + 1.08, z: p[2], s: 0.9 })
    cyl0(cx, p[0], meshY(p[0], p[2]), p[2], 0.45, 1.3)
  }
  for (let i = 0; i < 9; i++) {
    const a = rand() * Math.PI * 2
    if (Math.abs(Math.sin(a)) < 0.35) continue
    const p = local(s.x, y0, s.z, yaw, Math.sin(a) * 15.5, 0, Math.cos(a) * 15.5)
    push(cx, 'drift', { x: p[0], y: meshY(p[0], p[2]) - 0.1, z: p[2], ry: yaw + a + Math.PI / 2, s: 0.7 + rand() * 0.4 })
  }
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 3 + 0.3
    const p = local(s.x, y0, s.z, yaw, Math.sin(a) * 5.5, 0, Math.cos(a) * 5.5)
    push(cx, 'flowers', { x: p[0], y: meshY(p[0], p[2]), z: p[2], ry: rand() * 6, color: i % 2 ? '#c9b6ff' : '#bff4ff' })
  }
}

// ---------------------------------------------------------------------------------------------------------
// The Ice Labyrinth (r 262, off −10°): 6 × 6 cells of 4 m, entrances on the path side and the far side

export const MAZE = { cells: 6, cell: 4, wallH: 2.6, thick: 0.8 }
export function labyrinth(cx: Ctx) {
  const s = SITES.labyrinth
  const y0 = meshY(s.x, s.z)
  const yaw = YAW_OUT // local +Z outward, local +X counter-clockwise (the path is on local −X)
  const N = MAZE.cells, C = MAZE.cell, half = (N * C) / 2
  // walls: v[i][j] = wall on the west side of cell (i, j) (i along X, j along Z), h[i][j] = wall on its south side
  const v = Array.from({ length: N + 1 }, () => new Array(N).fill(true))
  const h = Array.from({ length: N }, () => new Array(N + 1).fill(true))
  const seen = Array.from({ length: N }, () => new Array(N).fill(false))
  const rand = rng(4242)
  const stack: [number, number][] = [[0, 0]]
  seen[0][0] = true
  while (stack.length) {
    const [i, j] = stack[stack.length - 1]
    const opts: [number, number][] = []
    if (i > 0 && !seen[i - 1][j]) opts.push([i - 1, j])
    if (i < N - 1 && !seen[i + 1][j]) opts.push([i + 1, j])
    if (j > 0 && !seen[i][j - 1]) opts.push([i, j - 1])
    if (j < N - 1 && !seen[i][j + 1]) opts.push([i, j + 1])
    if (!opts.length) {
      stack.pop()
      continue
    }
    const [ni, nj] = opts[Math.floor(rand() * opts.length)]
    if (ni !== i) v[Math.max(i, ni)][j] = false
    else h[i][Math.max(j, nj)] = false
    seen[ni][nj] = true
    stack.push([ni, nj])
  }
  // the heart: a 2 × 2 chamber; the entrances: west wall at row 1, north wall at column 4
  v[3][2] = v[3][3] = false
  h[2][3] = h[3][3] = false
  v[0][1] = false
  h[4][N] = false
  // runs of wall
  type Run = { x0: number; z0: number; x1: number; z1: number }
  const runs: Run[] = []
  for (let i = 0; i <= N; i++) {
    let j0 = -1
    for (let j = 0; j <= N; j++) {
      const on = j < N && v[i][j]
      if (on && j0 < 0) j0 = j
      if (!on && j0 >= 0) {
        runs.push({ x0: i * C - half, z0: j0 * C - half, x1: i * C - half, z1: j * C - half })
        j0 = -1
      }
    }
  }
  for (let j = 0; j <= N; j++) {
    let i0 = -1
    for (let i = 0; i <= N; i++) {
      const on = i < N && h[i][j]
      if (on && i0 < 0) i0 = i
      if (!on && i0 >= 0) {
        runs.push({ x0: i0 * C - half, z0: j * C - half, x1: i * C - half, z1: j * C - half })
        i0 = -1
      }
    }
  }
  const b = cx.ice
  const H = MAZE.wallH, T = MAZE.thick
  b.at(s.x, y0, s.z, yaw, () => {
    let k = 0
    for (const r of runs) {
      const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0)
      const along = r.x1 !== r.x0
      const n = Math.max(1, Math.round(len / 2))
      for (let c = 0; c < 2; c++) {
        const shift = c ? 1 : 0
        for (let i = 0; i < n + shift; i++) {
          const a = Math.max(0, i * (len / n) - shift * (len / n / 2)), e = Math.min(len, (i + 1) * (len / n) - shift * (len / n / 2))
          if (e - a < 0.4) continue
          const m = (a + e) / 2
          const x = along ? r.x0 + m : r.x0, z = along ? r.z0 : r.z0 + m
          const col = PALE[(k++ * 7) % PALE.length]
          b.add(box(along ? e - a - 0.04 : T, H / 2 - 0.04, along ? T : e - a - 0.04), col, { pos: [x, (H / 2) * (c + 0.5), z], flat: true })
        }
      }
    }
    // posts at every junction, a little taller, with a frost crystal on top
    const posts = new Set<string>()
    for (const r of runs) for (const [x, z] of [[r.x0, r.z0], [r.x1, r.z1]]) posts.add(`${x},${z}`)
    let p = 0
    for (const key of posts) {
      const [x, z] = key.split(',').map(Number)
      b.add(column(0.58, H + 0.35, 6), PAL.glacier, { pos: [x, 0, z], top: PAL.iceLite, flat: true })
      if (p++ % 3 === 0) b.add(crystal(1, 1, 0.5, 0.9), PAL.deep, { pos: [x, H + 0.3, z], scale: [0.22, 0.6, 0.22], top: PAL.cyan, flat: true })
    }
    // the frozen queen at the heart
    b.add(column(1.25, 0.7, 8), PAL.glacier, { top: PAL.ice, flat: true })
    b.at(0, 0.7, 0, Math.PI * 0.75, () => {
      b.add(lathe('gown', [[0, 0], [1.0, 0], [0.82, 0.5], [0.5, 1.2], [0.3, 1.75], [0, 1.8]], 14), PAL.ice, { top: PAL.iceLite })
      b.add(cyl(0.25, 0.3, 0.6, 10), PAL.iceLite, { pos: [0, 2.05, 0] })
      b.add(sphere(0.22, 10, 8), PAL.iceLite, { pos: [0, 2.6, 0] })
      for (let i = 0; i < 7; i++) b.add(cone(0.035, 0.28, 4), PAL.white, { pos: [Math.sin(i) * 0.17, 2.86, Math.cos(i) * 0.17] })
      for (const side of [-1, 1]) b.add(cyl(0.07, 0.08, 0.9, 6), PAL.ice, { pos: [side * 0.42, 2.55, 0.1], rot: [0.2, 0, side * 0.55] })
      b.add(extrude('cape', [[-0.55, 0], [0.55, 0], [0.4, 1.9], [-0.4, 1.9]], 0.06), PAL.glacier, { pos: [0, 0.35, -0.32], rot: [-0.18, 0, 0] })
    })
    cx.glow.add(octa(0.28), PAL.cyan, { pos: [s.x, y0 + 3.85, s.z], glow: true, intensity: 2.6 })
  })
  // colliders: one box per run, one cylinder for the queen
  for (const r of runs) {
    const mx = (r.x0 + r.x1) / 2, mz = (r.z0 + r.z1) / 2
    const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0)
    const p = local(s.x, y0, s.z, yaw, mx, 0, mz)
    const along = r.x1 !== r.x0
    box0(cx, p[0], y0, p[2], along ? len / 2 + T / 2 : T / 2, H / 2, along ? T / 2 : len / 2 + T / 2, yaw)
  }
  cyl0(cx, s.x, y0, s.z, 1.25, 3.4)
  // a crystal flower bed or a little crystal cluster in every dead end, a lantern in a few long corridors
  let dk = 0
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      if (i >= 2 && i <= 3 && j >= 2 && j <= 3) continue
      const walls = +v[i][j] + +v[i + 1][j] + +h[i][j] + +h[i][j + 1]
      const q = local(s.x, y0, s.z, yaw, (i + 0.5) * C - half, 0, (j + 0.5) * C - half)
      const y = meshY(q[0], q[2])
      if (walls === 3) {
        push(cx, dk % 2 ? 'crystalsA' : 'flowersBig', { x: q[0], y: y - 0.05, z: q[2], ry: dk * 1.7, s: dk % 2 ? 1.1 : 0.9, color: dk % 2 ? undefined : dk % 4 === 0 ? '#bff4ff' : '#d8c6ff' })
        const core = crystalCore('A', q[0], y - 0.05, q[2], 1.1, dk * 1.7)
        if (dk % 2 && offRail(core.x, core.z, core.r)) cx.shapes.push(core)
        dk++
      } else if (walls === 2 && (i + j * 3) % 5 === 0) {
        push(cx, 'lantern', { x: q[0], y: y - 0.04, z: q[2], ry: i + j })
        if (offRail(q[0], q[2], 0.2)) cyl0(cx, q[0], y - 0.2, q[2], 0.2, 1.06)
      }
    }
  // lanterns at both entrances, crystal clusters on the outer corners
  const ents: [number, number][] = [[-half - 1.2, -C * 1.5 - 0.0], [C * 4.5 - half, half + 1.2]]
  for (const [ex, ez] of ents)
    for (const d of [-1, 1]) {
      const p = along2(ex, ez, d)
      const q = local(s.x, y0, s.z, yaw, p[0], 0, p[1])
      push(cx, 'lanternPost', { x: q[0], y: meshY(q[0], q[2]) - 0.05, z: q[2], ry: 0 })
      cyl0(cx, q[0], meshY(q[0], q[2]), q[2], 0.3, 2.4)
    }
  for (const [x, z] of [[-half - 2, -half - 2], [half + 2, -half - 2], [half + 2, half + 2], [-half - 2, half + 2]]) {
    const q = local(s.x, y0, s.z, yaw, x, 0, z)
    push(cx, 'crystalsB', { x: q[0], y: meshY(q[0], q[2]) - 0.1, z: q[2], ry: rand() * 6, s: 1.2 })
    cyl0(cx, q[0], meshY(q[0], q[2]), q[2], 1.2, 2.5)
  }
  return { entrances: ents.map(([x, z]) => local(s.x, y0, s.z, yaw, x * 1.4, 0, z * 1.4)) }
  function along2(ex: number, ez: number, d: number): [number, number] {
    return Math.abs(ex) > Math.abs(ez) ? [ex, ez + d * 2.6] : [ex + d * 2.6, ez]
  }
}

// ---------------------------------------------------------------------------------------------------------
// The Avenue of Pillars: an ice pillar carrying a blue-flame brazier (flame drawn separately at FLAME_Y)

export const PILLAR_FLAME_Y = 5.62
export function pillarProp() {
  const b = bag()
  b.add(column(0.95, 0.35, 6), PAL.glacier, { flat: true })
  b.add(column(0.78, 0.3, 6), PAL.ice, { pos: [0, 0.35, 0], flat: true })
  b.add(column(0.46, 4.1, 12, 0.86), PAL.glacier, { pos: [0, 0.65, 0], top: PAL.iceLite, flat: true })
  for (const y of [1.9, 3.3]) b.add(torus(0.47, 0.07, 5, 12), PAL.iceLite, { pos: [0, y, 0], rot: [Math.PI / 2, 0, 0] })
  b.add(column(0.62, 0.32, 6), PAL.ice, { pos: [0, 4.75, 0], flat: true })
  b.add(column(0.72, 0.12, 6), PAL.iceLite, { pos: [0, 5.07, 0], flat: true })
  b.add(lathe('pbowl', [[0.1, 0], [0.5, 0.06], [0.66, 0.34], [0.6, 0.38], [0.45, 0.14], [0, 0.12]], 12), PAL.silver, { pos: [0, 5.19, 0] })
  b.add(cyl(0.5, 0.5, 0.05, 10), '#bfe8ff', { pos: [0, 5.55, 0], glow: true, intensity: 2.2 })
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.5
    b.add(crystal(1, 1, 0.5, 0.9), PAL.deep, { pos: [Math.sin(a) * 0.8, 0.1, Math.cos(a) * 0.8], rot: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], scale: [0.14, 0.55 + (k % 3) * 0.25, 0.14], top: PAL.cyan, flat: true })
  }
  icicles(b, [-0.62, 4.74, 0.62], [0.62, 4.74, 0.62], 4, 0.3, 9, PAL.iceLite, 0.04)
  icicles(b, [-0.62, 4.74, -0.62], [0.62, 4.74, -0.62], 4, 0.3, 11, PAL.iceLite, 0.04)
  return b.prop()
}

// ---------------------------------------------------------------------------------------------------------
// Ice bridges over the crevasses

export function crevassePoint(c: Crevasse, t: number) {
  let s = t * c.len
  for (const g of c.seg) {
    if (s <= g.len) return { x: g.ax + g.dx * s, z: g.az + g.dz * s, dx: g.dx, dz: g.dz }
    s -= g.len
  }
  const g = c.seg[c.seg.length - 1]
  return { x: g.ax + g.dx * g.len, z: g.az + g.dz * g.len, dx: g.dx, dz: g.dz }
}

export function bridges(cx: Ctx) {
  const out: { x: number; z: number; ax: number; az: number; bx: number; bz: number }[] = []
  for (const c of CREVASSES) {
    if (c.bridge === undefined) continue
    const p = crevassePoint(c, c.bridge)
    const yaw = Math.atan2(-p.dz, p.dx) // local +Z across the crevasse
    const ax = -p.dz, az = p.dx
    const L = 2 * (CREV_WALL + 1.6)
    const ya = meshY(p.x - ax * L / 2, p.z - az * L / 2), yb = meshY(p.x + ax * L / 2, p.z + az * L / 2)
    const yRim = Math.max(ya, yb)
    const b = c.pts[0][0] > -200 ? cx.ice : cx.iceOuter
    const rand = rng(Math.round(p.x * 7))
    b.at(p.x, 0, p.z, yaw, () => {
      const segs = 9
      for (let i = 0; i < segs; i++) {
        const u = (i + 0.5) / segs - 0.5
        const zc = u * L
        const arch = 0.85 * (1 - (2 * u) ** 2)
        const yEnd = ya + (yb - ya) * (u + 0.5)
        const y = Math.max(yEnd, yRim - 0.15) + arch + 0.12
        b.add(box(2.9, 0.45, L / segs + 0.05), i % 2 ? PAL.ice : PAL.glacier, { pos: [0, y - 0.22, zc], rot: [(i - segs / 2 + 0.5) * -0.035, 0, 0], top: PAL.iceLite, flat: true })
        for (const side of [-1, 1]) {
          if (i === 0 || i === segs - 1) b.add(column(0.26, 1.1, 6), PAL.glacier, { pos: [side * 1.35, y, zc], top: PAL.iceLite, flat: true })
          else b.add(box(0.28, 0.5, L / segs - 0.15), PAL.iceLite, { pos: [side * 1.35, y + 0.25, zc], flat: true })
        }
        if (Math.abs(u) < 0.32) for (let k = 0; k < 3; k++) {
          const len = 0.3 + rand() * 0.7
          b.add(cone(0.08, 1, 5), PAL.iceLite, { pos: [(rand() - 0.5) * 2.4, y - 0.45 - len / 2, zc + (rand() - 0.5) * 0.6], rot: [Math.PI, 0, 0], scale: [1, len, 1] })
        }
      }
    })
    // deck colliders: three boxes stepping up toward the middle (each step < the 0.7 m autostep)
    for (let k = -1; k <= 1; k++) {
      const cxp = p.x + ax * (k * L) / 3, czp = p.z + az * (k * L) / 3
      const top = yRim + (k === 0 ? 0.95 : 0.45)
      cx.shapes.push({ kind: 'box', x: cxp, y: top - 0.6, z: czp, hx: 1.45, hy: 0.6, hz: L / 6 + 0.1, ry: yaw })
    }
    for (const side of [-1, 1]) cx.shapes.push({ kind: 'box', x: p.x + p.dx * side * 1.35, y: yRim + 1.3, z: p.z + p.dz * side * 1.35, hx: 0.15, hy: 0.5, hz: L / 2, ry: yaw })
    out.push({ x: p.x, z: p.z, ax: p.x - ax * (L / 2 + 1), az: p.z - az * (L / 2 + 1), bx: p.x + ax * (L / 2 + 1), bz: p.z + az * (L / 2 + 1) })
  }
  return out
}

/** Distance from a point to the nearest crevasse centre line (for keeping props out of them). */
export function nearCrevasse(x: number, z: number, pad = 0) {
  for (const c of CREVASSES) if (crevasseQuery(c, x, z).d < CREV_WALL + pad) return true
  return false
}

export { yawTo, block, dome }
