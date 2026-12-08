/**
 * Geometry for the ice palace (the castle POI): flat-shaded, vertex-coloured facets built straight into a list
 * of triangles and handed to a Bag with raw(). Crystal plates for the faceted walls (frosted V-grooves where
 * they meet), chamfered shafts for towers (bright frost on every edge), slender faceted spires, crystal
 * crown points, faceted roofs and vaults, the six-fold snowflake (façade, floor inlay, doors), the snow pile
 * with a child-shaped hole punched into it, and the soft snow pillars.
 */
import * as THREE from 'three'
import { type Bag, bag, box, cone, cyl, octa, plane, sphere } from './geo'
import type { Prop } from '../scatter'
import { rng } from './util'

type V3 = [number, number, number]
const col = (c: THREE.ColorRepresentation) => new THREE.Color(c)

/** Palace palette: aqua / teal / white, with violet in the shade. */
export const PAL2 = {
  aqua: '#a6e6f0',
  aqua2: '#8ad8e6',
  pale: '#cdf3f8',
  teal: '#4cb2c6',
  dteal: '#2c8aa8',
  white: '#f4fdff',
  frost: '#e0f6fb',
  violet: '#a99ae6',
  snow: '#f6fbff',
  snowShade: '#bcd2ee',
}

/** Collects flat-shaded, vertex-coloured triangles under a movable transform. */
export class Facets {
  pos: number[] = []
  col: number[] = []
  private m = new THREE.Matrix4()
  private v = new THREE.Vector3()
  /** Set the transform applied to every following point (null = identity). */
  at(x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, s = 1) {
    this.m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), new THREE.Vector3(s, s, s))
    return this
  }
  private p(a: V3) {
    this.v.set(a[0], a[1], a[2]).applyMatrix4(this.m)
    this.pos.push(this.v.x, this.v.y, this.v.z)
  }
  tri(a: V3, b: V3, c: V3, ca: THREE.Color, cb: THREE.Color = ca, cc: THREE.Color = ca) {
    this.p(a)
    this.p(b)
    this.p(c)
    this.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b)
  }
  /** quad a-b-c-d, counter-clockwise seen from its front */
  quad(a: V3, b: V3, c: V3, d: V3, ca: THREE.Color, cb: THREE.Color = ca, cc: THREE.Color = cb, cd: THREE.Color = ca) {
    this.tri(a, b, c, ca, cb, cc)
    this.tri(a, c, d, ca, cc, cd)
  }
  geo() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeVertexNormals()
    return g
  }
  /** add everything to a bag (identity matrix) and start over */
  flush(b: Bag) {
    if (this.pos.length) b.raw(this.geo(), false, new THREE.Matrix4())
    this.pos = []
    this.col = []
  }
}

/**
 * A prism over a convex ring (x, z pairs counter-clockwise seen from above), from y0 to y1. Faces whose index is
 * in `edges` take the edge colour (frost on chamfers). Top: 'flat' cap, a 'point' (apex tip m above the centre),
 * or 'open'. Colours run from `lo` at the bottom to `hi` at the top.
 */
export function prism(f: Facets, ring: [number, number][], y0: number, y1: number, o: { lo: THREE.Color; hi: THREE.Color; edge?: THREE.Color; edges?: (i: number) => boolean; top?: 'flat' | 'point' | 'open'; tip?: number; cap?: THREE.Color; shrink?: number; bottom?: boolean }) {
  const n = ring.length
  const k = o.shrink ?? 1
  let cx = 0, cz = 0
  for (const [x, z] of ring) {
    cx += x / n
    cz += z / n
  }
  const topPt = (i: number): V3 => [cx + (ring[i][0] - cx) * k, y1, cz + (ring[i][1] - cz) * k]
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const e = o.edge && o.edges?.(i)
    const lo = e ? o.edge! : o.lo, hi = e ? o.edge! : o.hi
    o.top === 'point' && k === 0
      ? f.tri([ring[i][0], y0, ring[i][1]], [ring[j][0], y0, ring[j][1]], [cx, y1, cz], lo, lo, hi)
      : f.quad([ring[i][0], y0, ring[i][1]], [ring[j][0], y0, ring[j][1]], topPt(j), topPt(i), lo, lo, hi, hi)
  }
  const cap = o.cap ?? o.hi
  if (o.top === 'flat' && k > 0) for (let i = 0; i < n; i++) f.tri([cx, y1, cz], topPt(i), topPt((i + 1) % n), cap)
  if (o.top === 'point' && k > 0) {
    const tip: V3 = [cx, y1 + (o.tip ?? 1), cz]
    for (let i = 0; i < n; i++) f.tri(topPt(i), topPt((i + 1) % n), tip, cap, cap, o.edge ?? cap)
  }
  if (o.bottom) for (let i = 0; i < n; i++) f.tri([cx, y0, cz], [ring[(i + 1) % n][0], y0, ring[(i + 1) % n][1]], [ring[i][0], y0, ring[i][1]], o.lo)
}

/** A regular polygon ring with chamfered corners (2 points per corner), counter-clockwise seen from above. */
export function chamferRing(sides: number, r: number, ch = 0.16, rot = 0): [number, number][] {
  const c: [number, number][] = []
  for (let k = 0; k < sides; k++) {
    const a = rot + (k / sides) * Math.PI * 2
    c.push([Math.sin(a) * r, Math.cos(a) * r])
  }
  const out: [number, number][] = []
  for (let k = 0; k < sides; k++) {
    const p = c[k], prev = c[(k + sides - 1) % sides], next = c[(k + 1) % sides]
    out.push([p[0] + (prev[0] - p[0]) * ch, p[1] + (prev[1] - p[1]) * ch])
    out.push([p[0] + (next[0] - p[0]) * ch, p[1] + (next[1] - p[1]) * ch])
  }
  // increasing angle runs +z → +x, i.e. counter-clockwise seen from above
  return out
}

/** A chamfered faceted shaft (towers, piers): wide faces graded lo → hi, frost-white chamfers. */
export function shaft(f: Facets, o: { sides: number; r: number; rTop?: number; y0?: number; h: number; ch?: number; rot?: number; lo: string; hi: string; edge?: string; top?: 'flat' | 'point' | 'open'; tip?: number; cap?: string }) {
  const ring = chamferRing(o.sides, o.r, o.ch ?? 0.14, o.rot ?? 0)
  prism(f, ring, o.y0 ?? 0, (o.y0 ?? 0) + o.h, { lo: col(o.lo), hi: col(o.hi), edge: col(o.edge ?? PAL2.white), edges: (i) => i % 2 === 0, top: o.top ?? 'flat', tip: o.tip, cap: col(o.cap ?? PAL2.frost), shrink: o.rTop !== undefined ? o.rTop / o.r : 1 })
}

/** A slender faceted spire: a short straight drum, a long taper to a needle point, frosted edges. */
export function spire(f: Facets, o: { sides?: number; r: number; h: number; y0?: number; rot?: number; lo?: string; hi?: string }) {
  const n = o.sides ?? 8, y0 = o.y0 ?? 0
  const lo = o.lo ?? PAL2.teal, hi = o.hi ?? PAL2.pale
  const d = o.h * 0.16
  const ring0 = chamferRing(n, o.r, 0.18, o.rot ?? 0)
  prism(f, ring0, y0, y0 + d, { lo: col(lo), hi: col(PAL2.aqua2), edge: col(PAL2.white), edges: (i) => i % 2 === 0, top: 'open', shrink: 0.9 })
  const ring1 = ring0.map(([x, z]) => [x * 0.9, z * 0.9] as [number, number])
  prism(f, ring1, y0 + d, y0 + o.h, { lo: col(PAL2.aqua2), hi: col(hi), edge: col(PAL2.white), edges: (i) => i % 2 === 0, top: 'point', shrink: 0 })
  // a collar of frost at the foot of the taper
  const collar = chamferRing(n, o.r * 1.08, 0.2, (o.rot ?? 0) + Math.PI / n)
  prism(f, collar, y0 + d - 0.12 * o.r, y0 + d + 0.18 * o.r, { lo: col(PAL2.frost), hi: col(PAL2.white), top: 'flat' })
}

/** One crystal plate of a wall: a tall slab (w along local x, t across) with chamfered ends and a faceted face. */
export function plate(f: Facets, w: number, t: number, y0: number, y1: number, o: { lo: THREE.Color; hi: THREE.Color; edge: THREE.Color; bulge?: number; point?: number; e?: number }) {
  const e = Math.min(o.e ?? 0.16, w * 0.3, t * 0.3)
  const b = o.bulge ?? 0.06
  const hw = w / 2, ht = t / 2
  // counter-clockwise seen from above (+z → +x): start on the +z face's middle
  const ring: [number, number][] = [
    [0, ht + b],
    [hw - e, ht],
    [hw, ht - e],
    [hw, -ht + e],
    [hw - e, -ht],
    [0, -ht - b],
    [-hw + e, -ht],
    [-hw, -ht + e],
    [-hw, ht - e],
    [-hw + e, ht],
  ]
  prism(f, ring, y0, y1, { lo: o.lo, hi: o.hi, edge: o.edge, edges: (i) => i === 1 || i === 3 || i === 6 || i === 8, top: o.point ? 'point' : 'flat', tip: o.point, cap: o.point ? o.hi : col(PAL2.frost) })
}

/**
 * A faceted wall of crystal plates from a to b (centre line), y0…y1, thickness th. A `hole` (along-wall s0…s1,
 * up to y) leaves an opening. `points` raises crystal points of random height on top of each plate.
 */
export function crystalWall(f: Facets, ax: number, az: number, bx: number, bz: number, y0: number, y1: number, th: number, seed: number, o: { hole?: { s0: number; s1: number; y: number }; points?: number; tones?: [string, string][] } = {}) {
  const len = Math.hypot(bx - ax, bz - az)
  const dx = (bx - ax) / len, dz = (bz - az) / len
  const yaw = Math.atan2(dx, dz) - Math.PI / 2
  const rand = rng(seed)
  const tones = o.tones ?? [
    [PAL2.teal, PAL2.aqua],
    [PAL2.dteal, PAL2.aqua2],
    [PAL2.aqua2, PAL2.pale],
    [PAL2.teal, PAL2.pale],
  ]
  const edge = col(PAL2.white)
  let s = 0
  while (s < len - 0.05) {
    const w = Math.min(len - s, 0.95 + rand() * 0.6)
    const m = s + w / 2
    const [lo, hi] = tones[Math.floor(rand() * tones.length)]
    const x = ax + dx * m, z = az + dz * m
    const jy = (rand() - 0.5) * 0.05
    const pt = o.points ? o.points * (0.45 + rand() * 0.8) : 0
    const put = (ya: number, yb: number) => {
      f.at(x, 0, z, yaw + jy)
      plate(f, w + 0.04, th + (rand() - 0.5) * 0.08, ya, yb, { lo: col(lo), hi: col(hi), edge, bulge: 0.03 + rand() * 0.09, point: pt })
    }
    const hole = o.hole
    if (hole && m + w / 2 > hole.s0 && m - w / 2 < hole.s1) {
      if (hole.y < y1) put(hole.y, y1)
    } else put(y0, y1)
    s += w
  }
  f.at()
}

/** Crystal points (a crown of hexagonal crystals) along a line, standing on y. */
export function crystalCrown(f: Facets, ax: number, az: number, bx: number, bz: number, y: number, seed: number, o: { step?: number; hMin?: number; hMax?: number; r?: number; lean?: number; side?: number } = {}) {
  const rand = rng(seed)
  const len = Math.hypot(bx - ax, bz - az)
  const dx = (bx - ax) / len, dz = (bz - az) / len
  const step = o.step ?? 1.1
  const n = Math.max(1, Math.round(len / step))
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t
    const h = (o.hMin ?? 0.8) + rand() * ((o.hMax ?? 2.2) - (o.hMin ?? 0.8))
    const r = (o.r ?? 0.32) * (0.75 + rand() * 0.5)
    const lean = (o.lean ?? 0.15) * (rand() - 0.5) * 2
    // lean out from the wall a little (side: which normal is outside)
    const out = (o.side ?? 0) * 0.12
    f.at(x, y, z, Math.atan2(dx, dz) + rand(), lean + out * dz, 0, 1)
    const ring = chamferRing(6, r, 0.2)
    prism(f, ring, -0.2, h * 0.72, { lo: col(PAL2.teal), hi: col(PAL2.pale), edge: col(PAL2.white), edges: (k) => k % 2 === 0, top: 'point', tip: h * 0.28, cap: col(PAL2.white) })
  }
  f.at()
}

/**
 * A faceted hipped roof (outer surface) from a rectangle at y0 (x ±hx, z0…z1) up to an inset rectangle at y1,
 * with a ridge bulge on every face so it reads cut, not flat. `inner` builds the same thing facing inward (a vault).
 */
export function hipRoof(f: Facets, hx: number, z0: number, z1: number, y0: number, y1: number, inset: { x: number; z0: number; z1: number }, o: { lo: string; hi: string; inner?: boolean; ridge?: string }) {
  const lo = col(o.lo), hi = col(o.hi), ridge = col(o.ridge ?? PAL2.white)
  const A: V3[] = [[-hx, y0, z1], [hx, y0, z1], [hx, y0, z0], [-hx, y0, z0]]
  const B: V3[] = [[-inset.x, y1, inset.z1], [inset.x, y1, inset.z1], [inset.x, y1, inset.z0], [-inset.x, y1, inset.z0]]
  // both rectangles run (−x,+z) → (+x,+z) → (+x,−z) → (−x,−z): counter-clockwise seen from above, like every ring here
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    const a0 = A[i], a1 = A[j], b0 = B[i], b1 = B[j]
    // a facet ridge down the middle of each face, bulging out a little
    const ma: V3 = [(a0[0] + a1[0]) / 2, y0, (a0[2] + a1[2]) / 2]
    const mb: V3 = [(b0[0] + b1[0]) / 2, y1, (b0[2] + b1[2]) / 2]
    const out = (p: V3, k: number): V3 => {
      const cx = (A[0][0] + A[1][0]) / 2, cz = (A[0][2] + A[2][2]) / 2
      const ddx = p[0] - cx, ddz = p[2] - cz, l = Math.hypot(ddx, ddz) || 1
      return [p[0] + (ddx / l) * k, p[1] + k * 0.6, p[2] + (ddz / l) * k]
    }
    const midA = out(ma, 0.15), midB = out(mb, 0.15)
    const midM: V3 = out([(ma[0] + mb[0]) / 2, (y0 + y1) / 2, (ma[2] + mb[2]) / 2], 0.6)
    const tris: [V3, V3, V3][] = [
      [a0, midA, midM], [a0, midM, b0], [b0, midM, midB], [midA, a1, midM], [a1, b1, midM], [midM, b1, midB],
    ]
    for (const [p, q, r] of tris) {
      const cp = p[1] > y0 + 0.01 ? hi : lo, cq = q[1] > y0 + 0.01 ? hi : lo, cr = r[1] > y0 + 0.01 ? hi : lo
      // (a0, midA, midM) winds outward for the roof; flipped for a vault
      if (o.inner) f.tri(p, r, q, cp, cr, cq)
      else f.tri(p, q, r, cp, cq, cr)
    }
    // hip ridges: thin frosted strips along the corners
    if (!o.inner) {
      const w = 0.16
      f.quad([a0[0], a0[1] + 0.02, a0[2]], [b0[0], b0[1] + 0.02, b0[2]], [b0[0], b0[1] + 0.02 + w, b0[2]], [a0[0], a0[1] + 0.02 + w, a0[2]], ridge)
      f.quad([a0[0], a0[1] + 0.02 + w, a0[2]], [b0[0], b0[1] + 0.02 + w, b0[2]], [b0[0], b0[1] + 0.02, b0[2]], [a0[0], a0[1] + 0.02, a0[2]], ridge)
    }
  }
  // the top: flat (a down-facing panel for a vault)
  if (o.inner) f.quad(B[0], B[3], B[2], B[1], hi)
  else f.quad(B[0], B[1], B[2], B[3], hi)
}

// ---------------------------------------------------------------------------------------------------------
// The snowflake

/**
 * A six-fold snowflake of radius R in the local XY plane facing +Z (one arm up): solid bars (thickness d) and
 * thin glowing lines laid on their faces. Returns a Prop (solid + glow) to place with a full matrix.
 */
export function snowflake(R: number, o: { bar?: number; d?: number; color?: string; tip?: string; glow?: string; intensity?: number; seed?: number } = {}): Prop {
  const b = bag()
  const w = o.bar ?? R * 0.08, d = o.d ?? R * 0.04
  const c0 = o.color ?? PAL2.pale, c1 = o.tip ?? PAL2.white, g = o.glow ?? '#8ff0ff', k = o.intensity ?? 1.6
  const arm = (len: number, width: number, x: number, y: number, ang: number, lineToo = true) => {
    // a bar from (x, y) along angle `ang` (radians from +y, clockwise) of length len
    const cx = x + Math.sin(ang) * len / 2, cy = y + Math.cos(ang) * len / 2
    b.add(box(width, len, d), c0, { pos: [cx, cy, 0], rot: [0, 0, -ang], top: c1, flat: true })
    if (lineToo) b.add(box(width * 0.32, len * 0.92, d * 0.4), g, { pos: [cx, cy, d * 0.62], rot: [0, 0, -ang], glow: true, intensity: k })
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const ux = Math.sin(a), uy = Math.cos(a)
    arm(R * 0.9, w, ux * R * 0.08, uy * R * 0.08, a)
    for (const [t, L] of [[0.36, 0.34], [0.58, 0.27], [0.8, 0.16]] as const) {
      const px = ux * R * t, py = uy * R * t
      for (const s of [-1, 1]) arm(R * L, w * 0.78, px, py, a + s * (Math.PI / 3))
    }
    // a diamond tip
    b.add(octa(1), c1, { pos: [ux * R, uy * R, 0], rot: [0, 0, -a], scale: [w * 0.9, w * 1.7, d * 0.9], flat: true })
    b.add(octa(1), g, { pos: [ux * R, uy * R, d * 0.5], rot: [0, 0, -a], scale: [w * 0.35, w * 0.8, d * 0.4], glow: true, intensity: k * 1.2 })
    // the inner hexagon: a short bar between neighbouring arms
    const a2 = a + Math.PI / 6, rr = R * 0.24
    const hx = Math.sin(a2) * rr * 0.866, hy = Math.cos(a2) * rr * 0.866
    b.add(box(w * 0.7, rr, d), c0, { pos: [hx, hy, 0], rot: [0, 0, -a2 + Math.PI / 2], top: c1, flat: true })
    b.add(box(w * 0.25, rr * 0.9, d * 0.4), g, { pos: [hx, hy, d * 0.62], rot: [0, 0, -a2 + Math.PI / 2], glow: true, intensity: k })
  }
  b.add(cyl(R * 0.1, R * 0.1, d * 1.2, 6), c1, { rot: [Math.PI / 2, 0, 0], flat: true })
  b.add(octa(R * 0.06), g, { pos: [0, 0, d], glow: true, intensity: k * 1.4 })
  return b.prop()
}

// ---------------------------------------------------------------------------------------------------------
// The snow pillars and the snow pile with the hole

/** A soft snow pillar of height H (crown) and radius r: a little foot, a smooth body, a low domed top. */
export function snowPillar(H: number, r = 1.0, seed = 1) {
  const rand = rng(seed)
  const dome = 0.34
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0), new THREE.Vector2(r * 1.32, 0), new THREE.Vector2(r * 1.12, 0.12), new THREE.Vector2(r * 1.03, 0.32)]
  const body = Math.max(0.4, H - dome)
  for (let i = 1; i <= 4; i++) pts.push(new THREE.Vector2(r * (1.0 - 0.015 * i + (rand() - 0.5) * 0.03), 0.32 + ((body - 0.32) * i) / 4))
  // the domed crown: a spherical cap (base radius ≈ r, height `dome`)
  const Rs = (r * r + dome * dome) / (2 * dome)
  for (let i = 1; i <= 5; i++) {
    const rr = r * 0.95 * (1 - i / 5)
    pts.push(new THREE.Vector2(rr, body + (Math.sqrt(Rs * Rs - rr * rr) - (Rs - dome))))
  }
  const g = new THREE.LatheGeometry(pts, 22)
  // soft lumps so it reads as packed snow, not a turned column
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const a = Math.atan2(x, z)
    const k = 1 + 0.035 * Math.sin(a * 3 + y * 1.3 + seed) + 0.025 * Math.sin(a * 5 - y * 2.1)
    if (y > 0.05 && y < H - 0.05) {
      p.setX(i, x * k)
      p.setZ(i, z * k)
    }
  }
  g.computeVertexNormals()
  return g
}

/** The child silhouette (arms up, legs apart), feet at y = 0, ~1.6 m tall, in the XY plane. */
export function childOutline(): [number, number][] {
  const pts: [number, number][] = []
  // right side from the feet up to the raised hand, over the head, and back down the left side (mirrored)
  const right: [number, number][] = [
    [0.07, 0.42], [0.12, 0.0], [0.27, 0.0], [0.24, 0.5], [0.2, 0.78], // right leg (inner, foot, outer)
    [0.22, 1.02], [0.36, 1.2], [0.47, 1.47], [0.56, 1.62], [0.48, 1.66], // waist, arm out and up to the hand
    [0.36, 1.46], [0.21, 1.3], [0.14, 1.27], // under the forearm back to the shoulder / neck
  ]
  for (const q of right) pts.push(q)
  // the head (a circle round (0, 1.42) r 0.15, from the right side over the top)
  for (let i = 0; i <= 8; i++) {
    const a = -0.5 + (i / 8) * (Math.PI + 1.0)
    pts.push([Math.cos(a) * 0.15 * (a < Math.PI / 2 ? 1 : 1), 1.42 + Math.sin(a) * 0.15])
  }
  for (let i = right.length - 1; i >= 0; i--) pts.push([-right[i][0], right[i][1]])
  // drop near-duplicates where the head meets the shoulders
  return pts.filter((q, i) => i === 0 || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 0.02)
}

function inside(poly: [number, number][], x: number, y: number) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

/**
 * The snow pile's face: a soft rounded slab (outline ~6.4 × 4.6 m, extruded with a bevel) with the child-shaped
 * hole punched through it (its feet `holeY` above the base), the hole's walls shaded blue, and a dark back plate
 * set `depth` m behind the face. Local frame: face toward +Z, base at y = 0.
 */
export const FACE_Z = 0.59
export function pileFace(holeY = 0.9, depth = 1.35) {
  const W = 3.3, H = 4.7
  const outline: THREE.Vector2[] = []
  for (let i = 0; i <= 28; i++) {
    const t = Math.PI * (i / 28)
    const c = Math.cos(t), s = Math.sin(t)
    const x = Math.sign(c) * Math.pow(Math.abs(c), 0.7) * W * (1 + 0.04 * Math.sin(i * 1.7))
    const y = Math.pow(s, 0.8) * H * (1 + 0.03 * Math.sin(i * 2.3))
    outline.push(new THREE.Vector2(x, y))
  }
  const shape = new THREE.Shape(outline)
  const child = childOutline().map(([x, y]) => [x, y + holeY] as [number, number])
  shape.holes.push(new THREE.Path(child.map(([x, y]) => new THREE.Vector2(x, y))))
  // a soft bevel that rounds the outer edge without narrowing the hole (the caps shrink, the walls keep the outline)
  const g0 = new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.1, bevelOffset: -0.1, bevelSegments: 2, curveSegments: 4 })
  const g = g0.index ? g0.toNonIndexed() : g0
  g.deleteAttribute('uv')
  g.translate(0, 0, -0.45)
  g.computeVertexNormals()
  const p = g.attributes.position
  const c = new Float32Array(p.count * 3)
  const lo = col(PAL2.snowShade), hi = col(PAL2.snow), hole = col('#8fb0dc'), tmp = new THREE.Color()
  // the hole's walls (and the rim just round it) take the blue of a deep shadow
  const near = child.map(([x, y]) => [x * 1.0, y] as [number, number])
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    tmp.copy(lo).lerp(hi, Math.min(1, Math.max(0, y / H) * 1.3 + 0.15))
    if (z < 0.52 && (inside(near, x, y) || inside(near, x * 0.86, (y - holeY) * 0.93 + holeY))) tmp.copy(hole)
    c[i * 3] = tmp.r
    c[i * 3 + 1] = tmp.g
    c[i * 3 + 2] = tmp.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  // the back of the hole: a darker silhouette plate
  const back = new THREE.ShapeGeometry(new THREE.Shape(child.map(([x, y]) => new THREE.Vector2(x * 1.08, holeY + (y - holeY) * 1.04 - 0.02))))
  const bk = back.toNonIndexed()
  bk.deleteAttribute('uv')
  bk.translate(0, 0, FACE_Z - depth)
  bk.computeVertexNormals()
  const bc = new Float32Array(bk.attributes.position.count * 3)
  const deep = col('#6f8fc4')
  for (let i = 0; i < bk.attributes.position.count; i++) {
    bc[i * 3] = deep.r
    bc[i * 3 + 1] = deep.g
    bc[i * 3 + 2] = deep.b
  }
  bk.setAttribute('color', new THREE.BufferAttribute(bc, 3))
  return { face: g, back: bk, W, H, child }
}

/**
 * A little sailing ship frozen into the ice (local +Z is the bow, base at its waterline, ~5.5 m long): a dark timber
 * hull rimed with frost, snow heaped on the deck and the cabin roof, a mast with a sail frozen stiff mid-billow,
 * a jib, a bowsprit, rigging and a flag, icicles under the rails. Drawn with the snowy prop material.
 */
export function frozenShip(): Prop {
  const b = bag()
  // the hull: a side profile (x along the ship) extruded across the beam, then pinched toward the bow and the keel
  const prof: [number, number][] = [[-2.4, -0.6], [-1.6, -0.8], [-0.6, -0.88], [0.4, -0.88], [1.3, -0.78], [1.9, -0.5], [2.35, -0.05], [2.6, 0.5], [2.78, 0.98], [2.2, 0.8], [1.4, 0.66], [0.5, 0.6], [-0.4, 0.6], [-1.3, 0.64], [-2.0, 0.74], [-2.6, 0.92], [-2.55, 0.2]]
  const hull = new THREE.ExtrudeGeometry(new THREE.Shape(prof.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 1.9, bevelEnabled: false, curveSegments: 1 })
  hull.translate(0, 0, -0.95)
  hull.rotateY(-Math.PI / 2)
  const hp = hull.attributes.position
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i)
    const w = z > 0 ? Math.sqrt(Math.max(0, 1 - (z / 2.85) ** 2)) : 1 - 0.14 * (z / 2.6) ** 2
    const k = 0.42 + 0.58 * Math.min(1, Math.max(0, (y + 0.9) / 1.2))
    hp.setX(i, x * w * k)
  }
  hull.deleteAttribute('uv')
  b.add(hull, '#3e2a1c', { top: '#8a6e58', flat: true })
  // a pale rime line along the sheer, snow on the deck and the cabin
  const sheer = (z: number) => 0.6 + 0.07 * (z / 2.4) ** 2 + (z > 1.2 ? (z - 1.2) * 0.14 : 0) + (z < -1.4 ? (-1.4 - z) * 0.2 : 0)
  for (let i = 0; i < 9; i++) {
    const z = -2.2 + i * 0.52
    const w = (z > 0 ? Math.sqrt(Math.max(0, 1 - (z / 2.85) ** 2)) : 1 - 0.14 * (z / 2.6) ** 2) * 0.93
    for (const s of [-1, 1]) {
      b.add(box(0.1, 0.1, 0.56), '#e8f2fa', { pos: [s * w, sheer(z) + 0.02, z], rot: [0, s * (z > 0.8 ? -0.25 * (z - 0.8) : 0), 0] })
      const L = 0.22 + ((i * 7 + (s > 0 ? 3 : 0)) % 5) * 0.09
      b.add(cone(1, 1, 5), '#dff3ff', { pos: [s * (w + 0.02), sheer(z) - L / 2 - 0.02, z + 0.12], rot: [Math.PI, 0, 0], scale: [0.05, L, 0.05], top: '#ffffff' })
    }
  }
  b.add(sphere(1, 12, 6), '#eef5fb', { pos: [0.08, 0.6, 0.7], scale: [0.62, 0.2, 1.1], top: '#ffffff' })
  b.add(sphere(1, 12, 6), '#eef5fb', { pos: [-0.12, 0.6, -0.55], scale: [0.55, 0.16, 0.7], top: '#ffffff' })
  b.add(box(1.3, 0.7, 1.15), '#5a3e2a', { pos: [0, 0.95, -1.75], top: '#7a5a40', flat: true })
  b.add(box(1.44, 0.18, 1.3), '#f2f8fd', { pos: [0, 1.38, -1.75], top: '#ffffff' })
  for (const s of [-1, 1]) b.add(plane(0.3, 0.26), '#ffcf7a', { pos: [s * 0.66, 1.0, -1.75], rot: [0, (s * Math.PI) / 2, 0], glow: true, intensity: 1.2 })
  // the mast, the yard and the frozen sail (a curved slab bulging forward), the jib and the bowsprit
  b.add(cyl(0.06, 0.09, 5.4, 6), '#5a3e2a', { pos: [0, 0.6 + 2.7, 0.35] })
  b.add(cyl(0.045, 0.045, 2.7, 5), '#5a3e2a', { pos: [0, 5.0, 0.4], rot: [0, 0, Math.PI / 2] })
  const sail = new THREE.BoxGeometry(2.4, 2.3, 0.05, 6, 6, 1)
  const sp = sail.attributes.position
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), y = sp.getY(i)
    const u = x / 1.2, v = (y + 1.15) / 2.3
    sp.setZ(i, sp.getZ(i) + 0.42 * (1 - u * u) * Math.sin(Math.PI * (0.25 + v * 0.75)))
    sp.setX(i, x * (0.86 + 0.14 * v))
  }
  b.add(sail, '#dfe9f3', { pos: [0, 3.82, 0.4], top: '#ffffff', flat: true })
  const jib = new THREE.BufferGeometry()
  // tack at the bowsprit's root, head high on the forestay, clew well clear of the main sail's belly (both faces)
  jib.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.3, 3.0, 0, 5.3, 0.62, 0, 1.5, 1.7, 0, 1.3, 3.0, 0, 1.5, 1.7, 0, 5.3, 0.62], 3))
  b.add(jib, '#e4edf6', { top: '#ffffff', flat: true })
  b.add(cyl(0.04, 0.06, 1.9, 5), '#5a3e2a', { pos: [0, 1.15, 3.3], rot: [Math.PI / 2 - 0.36, 0, 0] })
  for (const [z1, y1] of [[4.05, 1.45], [-2.5, 0.95]] as const) {
    const dz = z1 - 0.35, dy = y1 - 5.9, L = Math.hypot(dz, dy)
    b.add(cyl(0.015, 0.015, L, 3), '#4a3a2c', { pos: [0, (5.9 + y1) / 2, (0.35 + z1) / 2], rot: [Math.atan2(dz, dy), 0, 0] })
  }
  for (const s of [-1, 1]) {
    const dx = s * 0.85, dy = 0.6 - 5.0, L = Math.hypot(dx, dy)
    b.add(cyl(0.012, 0.012, L, 3), '#4a3a2c', { pos: [dx / 2, 2.8, 0.35], rot: [0, 0, Math.atan2(dx, -dy)] })
  }
  b.add(box(0.62, 0.36, 0.02), '#2a4ea8', { pos: [0.33, 5.78, 0.35], rot: [0, 0, -0.08] })
  b.add(box(0.07, 0.24, 0.03), '#f2f6fb', { pos: [0.33, 5.78, 0.36] })
  b.add(box(0.24, 0.07, 0.03), '#f2f6fb', { pos: [0.33, 5.78, 0.36] })
  // frost caked on the yard, rime on the sail's head
  b.add(box(2.6, 0.07, 0.12), '#f4f9fd', { pos: [0, 5.06, 0.4] })
  return b.prop()
}

export { cone, octa }
