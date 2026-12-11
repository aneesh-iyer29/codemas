/**
 * A small triangle-soup builder for the feature's procedural art (shell.ts, pieces.ts): positions, normals and linear
 * vertex colours, three floats each per vertex, turned into one non-indexed BufferGeometry at the end. Colours are
 * linear RGB (three's working space); `lin` converts a palette hex once and caches it.
 *
 * Accent colours follow the bakery's trick (sectors/bakery/mats.ts): a vertex with g = 0 and b > 0 takes the instance
 * colour scaled by b. `ACCENT` is full brightness; `accent(k)` is a shade of it. Merged geometry paints them at build
 * time (`addGeo`), since a plain mesh has no instance colour.
 */
import * as THREE from 'three'

export type V3 = [number, number, number]
export type RGB = readonly [number, number, number]

const _col = new THREE.Color()
const linCache = new Map<string, RGB>()
/** A hex colour as linear RGB, cached. */
export function lin(hex: string): RGB {
  let c = linCache.get(hex)
  if (!c) {
    _col.set(hex)
    c = [_col.r, _col.g, _col.b]
    linCache.set(hex, c)
  }
  return c
}
export const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k]
export const mixRGB = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/** The accent marker at brightness k (0..1]: takes the instance colour × k. */
export const accent = (k = 1): RGB => [1, 0, Math.max(0.01, Math.min(1, k))]
export const ACCENT = accent(1)
export const isAccent = (r: number, g: number, b: number) => g <= 0.002 && b >= 0.002 && r >= 0

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const madd = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
export function norm(a: V3): V3 {
  const l = Math.hypot(a[0], a[1], a[2])
  return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0]
}
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/** Any unit vector perpendicular to n. */
export function perp(n: V3): V3 {
  return Math.abs(n[1]) < 0.9 ? norm(cross([0, 1, 0], n)) : norm(cross([1, 0, 0], n))
}

/** Deterministic noise: a seeded generator in [0, 1). */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 0x9e3779b9
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export class Soup {
  p: number[] = []
  n: number[] = []
  c: number[] = []

  get tris(): number {
    return this.p.length / 9
  }

  vert(p: V3, n: V3, c: RGB): void {
    this.p.push(p[0], p[1], p[2])
    this.n.push(n[0], n[1], n[2])
    this.c.push(c[0], c[1], c[2])
  }

  /** A flat triangle, counter-clockwise seen from its front. */
  tri(a: V3, b: V3, c: V3, col: RGB, cb: RGB = col, cc: RGB = col): void {
    const n = norm(cross(sub(b, a), sub(c, a)))
    this.vert(a, n, col)
    this.vert(b, n, cb)
    this.vert(c, n, cc)
  }

  /**
   * A triangle with its own normal and colour at each corner, wound counter-clockwise seen from the side its normals
   * face whatever order the corners come in (the bakery materials draw front faces only).
   */
  triS(a: V3, na: V3, ca: RGB, b: V3, nb: V3, cb: RGB, c: V3, nc: V3, cc: RGB): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx
    const back = gx * (na[0] + nb[0] + nc[0]) + gy * (na[1] + nb[1] + nc[1]) + gz * (na[2] + nb[2] + nc[2]) < 0
    this.vert(a, na, ca)
    if (back) {
      this.vert(c, nc, cc)
      this.vert(b, nb, cb)
    } else {
      this.vert(b, nb, cb)
      this.vert(c, nc, cc)
    }
  }

  /** A flat quad a b c d, counter-clockwise seen from its front. */
  quad(a: V3, b: V3, c: V3, d: V3, col: RGB, cb: RGB = col, cc: RGB = col, cd: RGB = col): void {
    this.tri(a, b, c, col, cb, cc)
    this.tri(a, c, d, col, cc, cd)
  }

  /** A quad with one normal for all four corners (flat panels whose facets must not show). */
  quadN(a: V3, b: V3, c: V3, d: V3, n: V3, ca: RGB, cb: RGB = ca, cc: RGB = ca, cd: RGB = ca): void {
    this.triS(a, n, ca, b, n, cb, c, n, cc)
    this.triS(a, n, ca, c, n, cc, d, n, cd)
  }

  /**
   * Appends a non-indexed template (position, normal, color) transformed by the column-major 4×4 at `m[o]`. Accent
   * vertices are painted `paint` × b (or kept as accents when `paint` is null).
   */
  addGeo(g: THREE.BufferGeometry, m: ArrayLike<number>, o: number, paint: RGB | null): void {
    const pa = g.getAttribute('position') as THREE.BufferAttribute
    const na = g.getAttribute('normal') as THREE.BufferAttribute
    const ca = g.getAttribute('color') as THREE.BufferAttribute | undefined
    const n = pa.count
    // the normal matrix: the inverse transpose of the upper 3×3 (templates may be scaled non-uniformly)
    const a00 = m[o], a01 = m[o + 4], a02 = m[o + 8]
    const a10 = m[o + 1], a11 = m[o + 5], a12 = m[o + 9]
    const a20 = m[o + 2], a21 = m[o + 6], a22 = m[o + 10]
    const c00 = a11 * a22 - a12 * a21, c01 = a12 * a20 - a10 * a22, c02 = a10 * a21 - a11 * a20
    const c10 = a02 * a21 - a01 * a22, c11 = a00 * a22 - a02 * a20, c12 = a01 * a20 - a00 * a21
    const c20 = a01 * a12 - a02 * a11, c21 = a02 * a10 - a00 * a12, c22 = a00 * a11 - a01 * a10
    for (let i = 0; i < n; i++) {
      const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i)
      this.p.push(a00 * x + a01 * y + a02 * z + m[o + 12], a10 * x + a11 * y + a12 * z + m[o + 13], a20 * x + a21 * y + a22 * z + m[o + 14])
      const nx = na.getX(i), ny = na.getY(i), nz = na.getZ(i)
      let tx = c00 * nx + c01 * ny + c02 * nz
      let ty = c10 * nx + c11 * ny + c12 * nz
      let tz = c20 * nx + c21 * ny + c22 * nz
      const l = Math.hypot(tx, ty, tz) || 1
      tx /= l
      ty /= l
      tz /= l
      this.n.push(tx, ty, tz)
      const r = ca ? ca.getX(i) : 1, gg = ca ? ca.getY(i) : 1, b = ca ? ca.getZ(i) : 1
      if (paint && isAccent(r, gg, b)) this.c.push(paint[0] * b, paint[1] * b, paint[2] * b)
      else this.c.push(r, gg, b)
    }
  }

  /** Appends another soup as it is. */
  append(s: Soup): void {
    for (let i = 0; i < s.p.length; i++) {
      this.p.push(s.p[i])
      this.n.push(s.n[i])
      this.c.push(s.c[i])
    }
  }

  /** Multiplies every colour by k (a glow part's HDR brightness). */
  brighten(k: number, from = 0): void {
    for (let i = from; i < this.c.length; i++) this.c[i] *= k
  }

  /** The soup as a non-indexed BufferGeometry, or null when empty. */
  geometry(): THREE.BufferGeometry | null {
    if (!this.p.length) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3))
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
}

// ---- primitives ----------------------------------------------------------------------------------------------------

/**
 * A low dome sitting on a surface: a ring of `sides` points of radius r round `c` in the plane across `n` (starting
 * along `t`), and an apex h out along n. Smooth normals, so it reads round. `sides` triangles.
 */
export function dome(s: Soup, c: V3, n: V3, t: V3, r: number, h: number, col: RGB, sides = 6, base = 0): void {
  const b = cross(n, t)
  const apex = madd(c, n, h + base)
  const ring: V3[] = []
  const rn: V3[] = []
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2
    const d = add(mul(t, Math.cos(a)), mul(b, Math.sin(a)))
    ring.push(madd(madd(c, d, r), n, base))
    rn.push(norm(add(mul(d, 0.75), mul(n, 0.66))))
  }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides
    s.triS(apex, n, col, ring[i], rn[i], col, ring[j], rn[j], col)
  }
}

/** An octahedron (8 triangles) with smooth radial normals: beads, bulbs, crumbs. `sy` squashes it along up. */
export function octa(s: Soup, c: V3, r: number, col: RGB, up: V3 = [0, 1, 0], t: V3 = perp(up), sy = 1): void {
  const b = cross(up, t)
  const P = [mul(t, r), mul(b, r), mul(t, -r), mul(b, -r)]
  const top = madd(c, up, r * sy)
  const bot = madd(c, up, -r * sy)
  for (let i = 0; i < 4; i++) {
    const a = add(c, P[i]), d = add(c, P[(i + 1) % 4])
    const na = norm(P[i]), nd = norm(P[(i + 1) % 4])
    s.triS(top, up, col, a, na, col, d, nd, col)
    s.triS(bot, mul(up, -1), col, d, nd, col, a, na, col)
  }
}

/**
 * A raised strip along a→b on a surface with normal n: width w across, height h out, with its two long sides and
 * (unless `open`) its ends. 6 to 10 triangles.
 */
export function strip(s: Soup, a: V3, b: V3, n: V3, w: number, h: number, col: RGB, open = false, side: RGB = col): void {
  const d = norm(sub(b, a))
  const x = mul(norm(cross(n, d)), w / 2)
  const a0 = sub(a, x), a1 = add(a, x), b0 = sub(b, x), b1 = add(b, x)
  const a0h = madd(a0, n, h), a1h = madd(a1, n, h), b0h = madd(b0, n, h), b1h = madd(b1, n, h)
  s.quadN(a0h, b0h, b1h, a1h, n, col)
  const xn = norm(x)
  s.quadN(b1, a1, a1h, b1h, xn, side)
  s.quadN(a0, b0, b0h, a0h, mul(xn, -1), side)
  if (!open) {
    s.quadN(a1, a0, a0h, a1h, mul(d, -1), side)
    s.quadN(b0, b1, b1h, b0h, d, side)
  }
}

/** A box on an orthonormal frame (x, y, z axes), centre c, half sizes; `skip` drops faces by name. 12 triangles. */
export function box(s: Soup, c: V3, x: V3, y: V3, z: V3, hx: number, hy: number, hz: number, col: RGB, skip = '', side: RGB = col, bottom: RGB = side): void {
  const X = mul(x, hx), Y = mul(y, hy), Z = mul(z, hz)
  const p = (i: number, j: number, k: number): V3 => add(add(add(c, mul(X, i)), mul(Y, j)), mul(Z, k))
  if (!skip.includes('+y')) s.quadN(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), y, col)
  if (!skip.includes('-y')) s.quadN(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), mul(y, -1), bottom)
  if (!skip.includes('+z')) s.quadN(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), z, side)
  if (!skip.includes('-z')) s.quadN(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), mul(z, -1), side)
  if (!skip.includes('+x')) s.quadN(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), x, side)
  if (!skip.includes('-x')) s.quadN(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), mul(x, -1), side)
}

/**
 * A tube through `pts` (at least 2), its cross-section turned by `ups` (one per point; the surface normal for lines
 * lying on a surface), radius r (or one per point), `sides` round. `paint(i, k)` colours ring i's corner k. Caps at
 * both ends unless `open`.
 */
export function tube(
  s: Soup,
  pts: V3[],
  ups: V3[],
  r: number | number[],
  sides: number,
  paint: (i: number, k: number) => RGB,
  open = false,
): void {
  const n = pts.length
  if (n < 2) return
  const rings: V3[][] = []
  const norms: V3[][] = []
  for (let i = 0; i < n; i++) {
    const t = norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]))
    let u = ups[i]
    u = norm(sub(u, mul(t, dot(u, t))))
    const v = cross(t, u)
    const rr = typeof r === 'number' ? r : r[i]
    const ring: V3[] = []
    const rn: V3[] = []
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2
      const d = add(mul(u, Math.cos(a)), mul(v, Math.sin(a)))
      ring.push(madd(pts[i], d, rr))
      rn.push(d)
    }
    rings.push(ring)
    norms.push(rn)
  }
  for (let i = 0; i < n - 1; i++)
    for (let k = 0; k < sides; k++) {
      const j = (k + 1) % sides
      const c0 = paint(i, k), c1 = paint(i, j), c2 = paint(i + 1, j), c3 = paint(i + 1, k)
      s.triS(rings[i][k], norms[i][k], c0, rings[i][j], norms[i][j], c1, rings[i + 1][j], norms[i + 1][j], c2)
      s.triS(rings[i][k], norms[i][k], c0, rings[i + 1][j], norms[i + 1][j], c2, rings[i + 1][k], norms[i + 1][k], c3)
    }
  if (open) return
  for (const [i, dir] of [
    [0, -1],
    [n - 1, 1],
  ] as const) {
    const t = mul(norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])), dir)
    const ring = rings[i]
    for (let k = 1; k < sides - 1; k++) {
      const c = paint(i, 0)
      if (dir > 0) s.triS(ring[0], t, c, ring[k], t, c, ring[k + 1], t, c)
      else s.triS(ring[0], t, c, ring[k + 1], t, c, ring[k], t, c)
    }
  }
}

/** A convex polygon (counter-clockwise seen along n) as a fan, one normal. */
export function fan(s: Soup, pts: V3[], n: V3, col: RGB | ((i: number) => RGB)): void {
  const cf = typeof col === 'function' ? col : () => col
  for (let i = 1; i < pts.length - 1; i++) s.triS(pts[0], n, cf(0), pts[i], n, cf(i), pts[i + 1], n, cf(i + 1))
}

/**
 * Insets a convex polygon (u, v pairs, counter-clockwise) by d: each edge moves inward by d and neighbours meet.
 * Null when it collapses (an edge would flip).
 */
export function insetPoly(poly: number[], d: number): number[] | null {
  const n = poly.length / 2
  const lines: [number, number, number][] = [] // inward normal (nx, ny) and offset c: nx·x + ny·y = c
  for (let i = 0; i < n; i++) {
    const x0 = poly[2 * i], y0 = poly[2 * i + 1]
    const x1 = poly[(2 * i + 2) % (2 * n)], y1 = poly[(2 * i + 3) % (2 * n)]
    const dx = x1 - x0, dy = y1 - y0
    const l = Math.hypot(dx, dy)
    if (l < 1e-9) return null
    const nx = -dy / l, ny = dx / l
    lines.push([nx, ny, nx * x0 + ny * y0 + d])
  }
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const [ax, ay, ac] = lines[(i + n - 1) % n]
    const [bx, by, bc] = lines[i]
    const det = ax * by - ay * bx
    if (Math.abs(det) < 1e-9) return null
    out.push((ac * by - ay * bc) / det, (ax * bc - ac * bx) / det)
  }
  // a flipped edge means the inset collapsed
  for (let i = 0; i < n; i++) {
    const ox = poly[(2 * i + 2) % (2 * n)] - poly[2 * i], oy = poly[(2 * i + 3) % (2 * n)] - poly[2 * i + 1]
    const nx = out[(2 * i + 2) % (2 * n)] - out[2 * i], ny = out[(2 * i + 3) % (2 * n)] - out[2 * i + 1]
    if (ox * nx + oy * ny <= 0) return null
  }
  return out
}

/** The u range of a convex polygon at height v, or null when v misses it. */
export function polySpanAt(poly: number[], v: number): [number, number] | null {
  let lo = Infinity, hi = -Infinity
  const n = poly.length / 2
  for (let i = 0; i < n; i++) {
    const x0 = poly[2 * i], y0 = poly[2 * i + 1]
    const x1 = poly[(2 * i + 2) % (2 * n)], y1 = poly[(2 * i + 3) % (2 * n)]
    if ((y0 - v) * (y1 - v) > 0) continue
    if (Math.abs(y1 - y0) < 1e-12) {
      lo = Math.min(lo, x0, x1)
      hi = Math.max(hi, x0, x1)
      continue
    }
    const x = x0 + ((v - y0) / (y1 - y0)) * (x1 - x0)
    lo = Math.min(lo, x)
    hi = Math.max(hi, x)
  }
  return lo <= hi ? [lo, hi] : null
}

// ---- solids from outlines and profiles -----------------------------------------------------------------------------

const _m4 = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()

/**
 * Appends a three geometry, placed by pos / rot (Euler XYZ) / scale. Without its own colours it takes `col`; with
 * them it keeps them (accents stay accents).
 */
export function put(s: Soup, src: THREE.BufferGeometry, col: RGB | null, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: number | V3 = 1): void {
  let g = src.index ? src.toNonIndexed() : src
  if (!g.getAttribute('normal')) {
    if (g === src) g = g.clone()
    g.computeVertexNormals()
  }
  _m4.compose(_p.set(...pos), _q.setFromEuler(_e.set(...rot)), typeof scale === 'number' ? _s.set(scale, scale, scale) : _s.set(...scale))
  const from = s.c.length
  s.addGeo(g, _m4.elements, 0, null)
  if (col && !g.getAttribute('color'))
    for (let i = from; i < s.c.length; i += 3) {
      s.c[i] = col[0]
      s.c[i + 1] = col[1]
      s.c[i + 2] = col[2]
    }
}

/**
 * A flat outline (x, y points, counter-clockwise; concave is fine) extruded along z from z0 to z1: its front face
 * (z1), its back (unless `noBack`) and its sides.
 */
export function slab(s: Soup, pts: [number, number][], z0: number, z1: number, front: RGB, side: RGB = front, noBack = true): void {
  const contour = pts.map(([x, y]) => new THREE.Vector2(x, y))
  const tris = THREE.ShapeUtils.triangulateShape(contour, [])
  const ccw = THREE.ShapeUtils.isClockWise(contour) ? -1 : 1
  const F: V3 = [0, 0, 1]
  for (const [a, b, c] of tris) {
    const [i, j, k] = ccw > 0 ? [a, b, c] : [a, c, b]
    s.triS([pts[i][0], pts[i][1], z1], F, front, [pts[j][0], pts[j][1], z1], F, front, [pts[k][0], pts[k][1], z1], F, front)
    if (!noBack) s.triS([pts[i][0], pts[i][1], z0], [0, 0, -1], side, [pts[k][0], pts[k][1], z0], [0, 0, -1], side, [pts[j][0], pts[j][1], z0], [0, 0, -1], side)
  }
  const n = pts.length
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n]
    const [p, q] = ccw > 0 ? [a, b] : [b, a]
    const out = norm([q[1] - p[1], -(q[0] - p[0]), 0])
    s.quadN([p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1], out, side)
  }
}

/** A vertical lathe solid from [radius, y] pairs, `seg` round, coloured by `paint(y)`. */
export function latheY(s: Soup, prof: [number, number][], seg: number, paint: (y: number, a: number) => RGB, at: V3 = [0, 0, 0], jitter?: (a: number) => number): void {
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2
    const j0 = jitter ? jitter(a0) : 1, j1 = jitter ? jitter(a1) : 1
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1]
      const p = (r: number, y: number, a: number, j: number): V3 => [at[0] + Math.sin(a) * r * j, at[1] + y, at[2] + Math.cos(a) * r * j]
      // slope normals: perpendicular to the profile segment, turned round
      const dr = r1 - r0, dy = y1 - y0
      const nl = Math.hypot(dr, dy) || 1
      const nr = dy / nl, ny = -dr / nl
      const n = (a: number): V3 => [Math.sin(a) * nr, ny, Math.cos(a) * nr]
      const c0 = paint(y0, (a0 + a1) / 2), c1 = paint(y1, (a0 + a1) / 2)
      const A = p(r0, y0, a0, j0), B = p(r0, y0, a1, j1), C = p(r1, y1, a1, j1), D = p(r1, y1, a0, j0)
      if (r0 > 1e-6) s.triS(A, n(a0), c0, B, n(a1), c0, C, n(a1), c1)
      if (r1 > 1e-6) s.triS(A, n(a0), c0, C, n(a1), c1, D, n(a0), c1)
    }
  }
}
