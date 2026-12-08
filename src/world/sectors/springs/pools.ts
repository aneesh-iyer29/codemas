/**
 * Hot pools as world-space geometry: a flat scalloped water dish at its own level, a travertine lip round it
 * and a fluted "drip curtain" skirt hanging from the lip down past the ground, so pools can step down a slope
 * as crisp terraces whatever the coarse ground mesh does. Spills are water sheets from one pool's lip down to
 * the next pool. Everything is merged: one water mesh, one travertine mesh for a whole set of pools.
 */
import * as THREE from 'three'
import { groundHeight } from '../../shape'

export type PoolDef = {
  x: number
  z: number
  /** radii along local X and Z (before yaw) */
  rx: number
  rz: number
  yaw: number
  /** water level (world y) */
  y: number
  seed: number
  /** travertine lip + skirt (true) or bare water (false: rocks or decking edge it) */
  rim?: boolean
  /** outline wobble 0..0.2 */
  scallop?: number
  deep?: string
  light?: string
  mid?: string
  /** 'stone' tints the lip grey instead of cream */
  stone?: boolean
}

const SEG = 40

type Acc = { pos: number[]; col: number[]; idx: number[] }
const acc = (): Acc => ({ pos: [], col: [], idx: [] })

function toGeo(a: Acc) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(a.col, 3))
  g.setIndex(a.idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/** The pool's outline: world points, outward normals and the angle of each. */
export function outline(p: PoolDef, n = SEG) {
  const sc = p.scallop ?? 0.07
  const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw)
  const pts: { x: number; z: number; nx: number; nz: number; a: number }[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const f = 1 + sc * (0.6 * Math.sin(a * 5 + p.seed) + 0.4 * Math.sin(a * 9 + p.seed * 2.3))
    const lx = Math.cos(a) * p.rx * f, lz = Math.sin(a) * p.rz * f
    const x = p.x + lx * cy + lz * sy, z = p.z - lx * sy + lz * cy
    pts.push({ x, z, nx: 0, nz: 0, a })
  }
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n]
    const tx = b.x - a.x, tz = b.z - a.z
    const l = Math.hypot(tx, tz) || 1
    // outward = tangent turned clockwise (the outline runs counter-clockwise seen from above in x/z)
    pts[i].nx = tz / l
    pts[i].nz = -tx / l
    // make sure it points away from the centre
    if ((pts[i].x - p.x) * pts[i].nx + (pts[i].z - p.z) * pts[i].nz < 0) {
      pts[i].nx = -pts[i].nx
      pts[i].nz = -pts[i].nz
    }
  }
  return pts
}

const cA = new THREE.Color(), cB = new THREE.Color(), cC = new THREE.Color()

function addWater(w: Acc, p: PoolDef, pts: ReturnType<typeof outline>) {
  const base = w.pos.length / 3
  const deep = cA.set(p.deep ?? '#1e8a99'), light = cB.set(p.light ?? '#7fd8d2'), mid = cC.set(p.mid ?? '#3fc1c9')
  w.pos.push(p.x, p.y, p.z)
  w.col.push(deep.r, deep.g, deep.b)
  const rings = [0.5, 0.82, 1]
  const n = pts.length
  for (const f of rings) {
    for (const q of pts) {
      w.pos.push(p.x + (q.x - p.x) * f, p.y, p.z + (q.z - p.z) * f)
      const c = f < 0.6 ? deep.clone().lerp(mid, 0.55) : f < 0.9 ? mid : light
      w.col.push(c.r, c.g, c.b)
    }
  }
  for (let i = 0; i < n; i++) w.idx.push(base, base + 1 + ((i + 1) % n), base + 1 + i)
  for (let k = 0; k < rings.length - 1; k++) {
    const a0 = base + 1 + k * n, a1 = base + 1 + (k + 1) * n
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      w.idx.push(a0 + i, a0 + j, a1 + i, a0 + j, a1 + j, a1 + i)
    }
  }
}

const TRAV = [new THREE.Color('#efe3c4'), new THREE.Color('#e3c896'), new THREE.Color('#d9a35c'), new THREE.Color('#b8643a'), new THREE.Color('#8a5638')]
const STONE = [new THREE.Color('#a19d96'), new THREE.Color('#8f8b84'), new THREE.Color('#7a766f'), new THREE.Color('#5f5b55'), new THREE.Color('#4a4743')]

type Ground = (x: number, z: number) => number

function addRim(t: Acc, p: PoolDef, pts: ReturnType<typeof outline>, ground: Ground) {
  const pal = p.stone ? STONE : TRAV
  const n = pts.length
  const RING = 6
  const base = t.pos.length / 3
  const tmp = new THREE.Color()
  // lip tube
  for (let i = 0; i < n; i++) {
    const q = pts[i]
    const wob = 0.8 + 0.25 * Math.sin(q.a * 7 + p.seed * 3.1)
    const rw = 0.24 * wob, rh = 0.15 * wob
    const cx = q.x + q.nx * 0.06, cz = q.z + q.nz * 0.06, cy = p.y + 0.02
    for (let k = 0; k < RING; k++) {
      const f = (k / RING) * Math.PI * 2
      const o = Math.cos(f) * rw
      t.pos.push(cx + q.nx * o, cy + Math.sin(f) * rh, cz + q.nz * o)
      tmp.copy(pal[0]).lerp(pal[1], 0.5 + 0.5 * Math.sin(q.a * 5 + p.seed + k))
      t.col.push(tmp.r, tmp.g, tmp.b)
    }
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    for (let k = 0; k < RING; k++) {
      const k2 = (k + 1) % RING
      const a = base + i * RING + k, b = base + j * RING + k, c = base + j * RING + k2, d = base + i * RING + k2
      t.idx.push(a, d, b, b, d, c)
    }
  }
  // drip-curtain skirt: three rows from just under the lip to below the ground outside
  const sb = t.pos.length / 3
  const flutes = 9 + (p.seed % 5)
  for (let i = 0; i < n; i++) {
    const q = pts[i]
    const fl = 0.16 * Math.pow(Math.max(0, Math.sin(q.a * flutes + p.seed)), 0.7)
    const g1 = ground(q.x + q.nx * 0.8, q.z + q.nz * 0.8)
    const g2 = ground(q.x + q.nx * 2.0, q.z + q.nz * 2.0)
    const bottom = Math.min(p.y - 0.5, Math.min(g1, g2) - 0.55)
    const mid = p.y - Math.min(0.45, (p.y - bottom) * 0.4)
    const rows: [number, number, THREE.Color][] = [
      [0.26, p.y - 0.06, pal[0]],
      [0.36 + fl, mid, pal[1]],
      [0.5 + fl * 0.7, bottom, pal[2]],
    ]
    for (const [o, y, c] of rows) {
      t.pos.push(q.x + q.nx * o, y, q.z + q.nz * o)
      // rust and ochre streaks run down the flutes
      tmp.copy(c).lerp(y < mid ? pal[3] : pal[2], fl * 3.2 * (y < mid ? 1 : 0.5))
      t.col.push(tmp.r, tmp.g, tmp.b)
    }
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    for (let k = 0; k < 2; k++) {
      const a = sb + i * 3 + k, b = sb + j * 3 + k, c = sb + j * 3 + k + 1, d = sb + i * 3 + k + 1
      t.idx.push(a, b, d, b, c, d)
    }
  }
}

function addSpill(s: Acc, up: PoolDef, ptsUp: ReturnType<typeof outline>, down: PoolDef) {
  // the lip point of the upper pool nearest the lower pool's centre
  let best = 0, bd = Infinity
  ptsUp.forEach((q, i) => {
    const d = (q.x - down.x) ** 2 + (q.z - down.z) ** 2
    if (d < bd) {
      bd = d
      best = i
    }
  })
  const q = ptsUp[best]
  const tx = -q.nz, tz = q.nx
  const drop = Math.max(0.2, up.y - down.y)
  const base = s.pos.length / 3
  const white = new THREE.Color('#e6fbfa'), turq = new THREE.Color('#79d6d3')
  const ROWS = 5
  const widths = [-0.75, -0.25, 0.25, 0.75]
  for (let r = 0; r <= ROWS; r++) {
    const f = r / ROWS
    const out = 0.12 + 0.75 * f - 0.28 * f * f
    const y = up.y + 0.05 - drop * (f * f * 0.65 + f * 0.35)
    for (const w of widths) {
      const narrow = 1 - 0.25 * f
      s.pos.push(q.x + q.nx * out + tx * w * narrow, y, q.z + q.nz * out + tz * w * narrow)
      const c = white.clone().lerp(turq, 0.35 + 0.3 * Math.abs(w))
      s.col.push(c.r, c.g, c.b)
    }
  }
  const W = widths.length
  for (let r = 0; r < ROWS; r++)
    for (let k = 0; k < W - 1; k++) {
      const a = base + r * W + k, b = a + 1, c = a + W + 1, d = a + W
      s.idx.push(a, b, d, b, c, d)
    }
}

/**
 * Build a set of pools. `spills` are pairs of indices [upper, lower]. Returns merged geometries (null when
 * empty): water (flat dishes + spill sheets) and travertine (lips and skirts). World space by default; pass
 * `ground` to build in another frame (a POI's local frame on its flat pad: () => 0).
 */
export function buildPools(defs: PoolDef[], spills: [number, number][] = [], ground: Ground = groundHeight) {
  const w = acc(), t = acc()
  const outs = defs.map((p) => outline(p))
  defs.forEach((p, i) => {
    addWater(w, p, outs[i])
    if (p.rim !== false) addRim(t, p, outs[i], ground)
  })
  for (const [a, b] of spills) addSpill(w, defs[a], outs[a], defs[b])
  return { water: w.idx.length ? toGeo(w) : null, rims: t.idx.length ? toGeo(t) : null }
}

/** Add a vertex colour to a ground-hugging geometry (pond, stream) and drop its uvs so it merges with pools. */
export function tint(g: THREE.BufferGeometry, color: (x: number, z: number, i: number) => THREE.Color) {
  if (g.attributes.uv) g.deleteAttribute('uv')
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const c = color(p.getX(i), p.getZ(i), i)
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

/**
 * Flat water filling a carved basin at level `y`: for each direction the edge is marched out to where the
 * ground rises above the water (plus a little overlap into the bank), so the surface never overhangs.
 */
export function basinWater(cx: number, cz: number, y: number, maxR: number, deep = '#1e8a99', light = '#6fcfca', n = 48) {
  const a: Acc = acc()
  const dc = new THREE.Color(deep), lc = new THREE.Color(light), mc = new THREE.Color('#3fc1c9')
  const radii: number[] = []
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2
    const ca = Math.cos(ang), sa = Math.sin(ang)
    let r = 1
    while (r < maxR && groundHeight(cx + ca * r, cz + sa * r) < y + 0.02) r += 0.25
    radii.push(Math.min(maxR, r + 0.35))
  }
  // smooth the outline a little
  const sm = radii.map((r, i) => Math.min(r, (radii[(i + n - 1) % n] + r * 2 + radii[(i + 1) % n]) / 4 + 0.2))
  a.pos.push(cx, y, cz)
  a.col.push(dc.r, dc.g, dc.b)
  const rings = [0.45, 0.8, 1]
  for (const f of rings)
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2
      a.pos.push(cx + Math.cos(ang) * sm[i] * f, y, cz + Math.sin(ang) * sm[i] * f)
      const c = f < 0.6 ? dc.clone().lerp(mc, 0.5) : f < 0.9 ? mc : lc
      a.col.push(c.r, c.g, c.b)
    }
  for (let i = 0; i < n; i++) a.idx.push(0, 1 + ((i + 1) % n), 1 + i)
  for (let k = 0; k < rings.length - 1; k++) {
    const a0 = 1 + k * n, a1 = 1 + (k + 1) * n
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      a.idx.push(a0 + i, a0 + j, a1 + i, a0 + j, a1 + j, a1 + i)
    }
  }
  return toGeo(a)
}

/**
 * groundStrip builds its triangles facing down (they vanish from above): turn them up if so and recompute the
 * normals. Checks the first triangle, so it keeps working if the shared helper is ever fixed.
 */
export function faceUp(g: THREE.BufferGeometry) {
  const idx = g.index
  if (!idx || idx.count < 3) return g
  const a = idx.array as Uint16Array | Uint32Array
  const p = g.attributes.position
  const i0 = a[0], i1 = a[1], i2 = a[2]
  const ux = p.getX(i1) - p.getX(i0), uz = p.getZ(i1) - p.getZ(i0)
  const vx = p.getX(i2) - p.getX(i0), vz = p.getZ(i2) - p.getZ(i0)
  if (uz * vx - ux * vz >= 0) return g // normal.y = uz·vx − ux·vz already points up
  for (let i = 0; i < a.length; i += 3) {
    const t = a[i + 1]
    a[i + 1] = a[i + 2]
    a[i + 2] = t
  }
  idx.needsUpdate = true
  g.computeVertexNormals()
  return g
}
