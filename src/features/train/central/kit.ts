/**
 * A small geometry kit for Codemas Central: flat-shaded, vertex-coloured triangle soup built through a frame
 * (frame.ts), so a box laid in the track frame bends with the line. Faces are oriented by a point they face away from
 * (a solid's centre), which keeps every normal outward whatever the frame does to the winding.
 */
import * as THREE from 'three'
import type { Frame, Pt } from './frame'

const _c = new THREE.Color()

export class Mesh3 {
  readonly pos: number[] = []
  readonly col: number[] = []

  get tris(): number {
    return this.pos.length / 9
  }

  /**
   * A flat convex polygon in world space, fan-triangulated. With `from`, it faces away from that point; otherwise its
   * front is the side its points run counter-clockwise on. `k` scales the colour (warm shadows, flutes).
   */
  face(pts: readonly Pt[], color: THREE.ColorRepresentation, from?: Pt, k = 1) {
    const n = pts.length
    if (n < 3) return
    let flip = false
    if (from) {
      // Newell's normal against the centroid's offset from `from`
      let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n]
        nx += (a[1] - b[1]) * (a[2] + b[2])
        ny += (a[2] - b[2]) * (a[0] + b[0])
        nz += (a[0] - b[0]) * (a[1] + b[1])
        cx += a[0]
        cy += a[1]
        cz += a[2]
      }
      flip = nx * (cx / n - from[0]) + ny * (cy / n - from[1]) + nz * (cz / n - from[2]) < 0
    }
    _c.set(color)
    const r = _c.r * k, g = _c.g * k, b = _c.b * k
    for (let i = 1; i < n - 1; i++) {
      const p0 = pts[0], p1 = flip ? pts[i + 1] : pts[i], p2 = flip ? pts[i] : pts[i + 1]
      this.pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2])
      this.col.push(r, g, b, r, g, b, r, g, b)
    }
  }

  /** Copy of another mesh's triangles (for assembling buckets). */
  append(m: Mesh3) {
    for (const v of m.pos) this.pos.push(v)
    for (const v of m.col) this.col.push(v)
  }

  geometry(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeVertexNormals() // not indexed: one normal per face, from its (outward) winding
    g.computeBoundingSphere()
    return g
  }
}

/** Mapped point helper: frame f at (a, y, b). */
export const at = (f: Frame, a: number, y: number, b: number): Pt => f(a, y, b, [0, 0, 0])

export type BoxOpts = {
  /** segments along b (a box laid along the curving line needs several) */
  segs?: number
  /** faces to leave out: any of '-a +a -y +y -b +b' */
  skip?: string
  /** colour per face: { '+y': top, ... }; others take `color` */
  faces?: Partial<Record<'-a' | '+a' | '-y' | '+y' | '-b' | '+b', THREE.ColorRepresentation>>
  k?: number
}

/** A box between a0..a1, y0..y1, b0..b1 in frame f. */
export function box(m: Mesh3, f: Frame, a0: number, a1: number, y0: number, y1: number, b0: number, b1: number, color: THREE.ColorRepresentation, o: BoxOpts = {}) {
  const segs = Math.max(1, o.segs ?? 1)
  const skip = o.skip ?? ''
  const fc = (k: '-a' | '+a' | '-y' | '+y' | '-b' | '+b') => o.faces?.[k] ?? color
  const am = (a0 + a1) / 2, ym = (y0 + y1) / 2
  for (let j = 0; j < segs; j++) {
    const s0 = b0 + ((b1 - b0) * j) / segs, s1 = b0 + ((b1 - b0) * (j + 1)) / segs
    const c = at(f, am, ym, (s0 + s1) / 2)
    const P = (a: number, y: number, b: number) => at(f, a, y, b)
    if (!skip.includes('-a')) m.face([P(a0, y0, s0), P(a0, y0, s1), P(a0, y1, s1), P(a0, y1, s0)], fc('-a'), c, o.k)
    if (!skip.includes('+a')) m.face([P(a1, y0, s0), P(a1, y0, s1), P(a1, y1, s1), P(a1, y1, s0)], fc('+a'), c, o.k)
    if (!skip.includes('-y')) m.face([P(a0, y0, s0), P(a1, y0, s0), P(a1, y0, s1), P(a0, y0, s1)], fc('-y'), c, o.k)
    if (!skip.includes('+y')) m.face([P(a0, y1, s0), P(a1, y1, s0), P(a1, y1, s1), P(a0, y1, s1)], fc('+y'), c, o.k)
    if (j === 0 && !skip.includes('-b')) m.face([P(a0, y0, s0), P(a1, y0, s0), P(a1, y1, s0), P(a0, y1, s0)], fc('-b'), c, o.k)
    if (j === segs - 1 && !skip.includes('+b')) m.face([P(a0, y0, s1), P(a1, y0, s1), P(a1, y1, s1), P(a0, y1, s1)], fc('+b'), c, o.k)
  }
}

/**
 * A prism: the 2D profile `prof` [(a, y)…] (convex, closed) swept along b from b0 to b1 in frame f, with end caps.
 * For mouldings, copings and the like laid along a wall or the line.
 */
export function sweep(m: Mesh3, f: Frame, prof: readonly (readonly [number, number])[], b0: number, b1: number, color: THREE.ColorRepresentation, segs = 1, caps = true, k = 1) {
  const n = prof.length
  let ca = 0, cy = 0
  for (const [a, y] of prof) {
    ca += a / n
    cy += y / n
  }
  for (let j = 0; j < segs; j++) {
    const s0 = b0 + ((b1 - b0) * j) / segs, s1 = b0 + ((b1 - b0) * (j + 1)) / segs
    const c = at(f, ca, cy, (s0 + s1) / 2)
    for (let i = 0; i < n; i++) {
      const [a0, y0] = prof[i], [a1, y1] = prof[(i + 1) % n]
      m.face([at(f, a0, y0, s0), at(f, a1, y1, s0), at(f, a1, y1, s1), at(f, a0, y0, s1)], color, c, k)
    }
    if (caps && j === 0) m.face(prof.map(([a, y]) => at(f, a, y, s0)), color, at(f, ca, cy, s0 + 1), k)
    if (caps && j === segs - 1) m.face(prof.map(([a, y]) => at(f, a, y, s1)), color, at(f, ca, cy, s1 - 1), k)
  }
}

/**
 * A vertical round (n-sided) solid at world (x, z) from y0 to y1, radius r0 at the bottom and r1 at the top, with caps.
 * `flute` shades alternate sides (a fluted shaft at low cost).
 */
export function round(m: Mesh3, x: number, z: number, y0: number, y1: number, r0: number, r1: number, n: number, color: THREE.ColorRepresentation, o: { flute?: number; caps?: boolean; yaw?: number; k?: number } = {}) {
  const c: Pt = [x, (y0 + y1) / 2, z]
  const yaw = o.yaw ?? 0
  const P = (i: number, y: number, r: number): Pt => {
    const t = yaw + (i / n) * Math.PI * 2
    return [x + Math.cos(t) * r, y, z + Math.sin(t) * r]
  }
  for (let i = 0; i < n; i++) {
    const k = (o.flute && i % 2 ? o.flute : 1) * (o.k ?? 1)
    m.face([P(i, y0, r0), P(i + 1, y0, r0), P(i + 1, y1, r1), P(i, y1, r1)], color, [x, (y0 + y1) / 2, z], k)
  }
  if (o.caps !== false) {
    const top: Pt[] = [], bot: Pt[] = []
    for (let i = 0; i < n; i++) {
      top.push(P(i, y1, r1))
      bot.push(P(i, y0, r0))
    }
    if (r1 > 0) m.face(top, color, [c[0], y0 - 1, c[2]], o.k)
    if (r0 > 0) m.face(bot, color, [c[0], y1 + 1, c[2]], o.k)
  }
}

/**
 * A strip of quads between two polylines given in world space (same length), oriented away from `from`
 * (or by winding). For vault bands, glazing and arch rings.
 */
export function strip(m: Mesh3, a: readonly Pt[], b: readonly Pt[], color: THREE.ColorRepresentation | ((i: number) => THREE.ColorRepresentation), from?: Pt | ((i: number) => Pt)) {
  for (let i = 0; i + 1 < a.length; i++) {
    const c = typeof color === 'function' ? color(i) : color
    const fr = typeof from === 'function' ? from(i) : from
    m.face([a[i], a[i + 1], b[i + 1], b[i]], c, fr)
  }
}

/** A thin bar (square section `w`) between two world points: lattice members, mullions, glazing bars. */
export function bar(m: Mesh3, p: Pt, q: Pt, w: number, color: THREE.ColorRepresentation, up: Pt = [0, 1, 0]) {
  const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]
  const len = Math.hypot(dx, dy, dz)
  if (len < 1e-6) return
  const t: Pt = [dx / len, dy / len, dz / len]
  // side = t × up, normalised (fall back to x if parallel)
  let sx = t[1] * up[2] - t[2] * up[1], sy = t[2] * up[0] - t[0] * up[2], sz = t[0] * up[1] - t[1] * up[0]
  let sl = Math.hypot(sx, sy, sz)
  if (sl < 1e-6) {
    sx = 1
    sy = 0
    sz = 0
    sl = 1
  }
  sx /= sl
  sy /= sl
  sz /= sl
  // other = side × t
  const ox = sy * t[2] - sz * t[1], oy = sz * t[0] - sx * t[2], oz = sx * t[1] - sy * t[0]
  const h = w / 2
  const corner = (base: Pt, i: number): Pt => {
    const a = i === 0 || i === 3 ? -h : h, b = i < 2 ? -h : h
    return [base[0] + sx * a + ox * b, base[1] + sy * a + oy * b, base[2] + sz * a + oz * b]
  }
  const c: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    m.face([corner(p, i), corner(p, j), corner(q, j), corner(q, i)], color, c)
  }
}

/**
 * Points along the circular arc through three 2D points (a, y), `n` segments from p0 to p2 by way of p1; with `dr`,
 * the same angles on the concentric arc dr further out (a rib's outer chord).
 */
export function arc3(p0: readonly [number, number], p1: readonly [number, number], p2: readonly [number, number], n: number, dr = 0): [number, number][] {
  const [ax, ay] = p0, [bx, by] = p1, [cx, cy] = p2
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by))
  if (Math.abs(d) < 1e-9) return Array.from({ length: n + 1 }, (_, i) => [ax + ((cx - ax) * i) / n, ay + ((cy - ay) * i) / n] as [number, number])
  const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy
  const ux = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d
  const uy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d
  const r = Math.hypot(ax - ux, ay - uy) + dr
  const t0 = Math.atan2(ay - uy, ax - ux), t1 = Math.atan2(by - uy, bx - ux), t2 = Math.atan2(cy - uy, cx - ux)
  // go from t0 to t2 the way that passes t1
  const norm = (t: number) => ((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  const ccw = norm(t1 - t0) < norm(t2 - t0)
  const span = ccw ? norm(t2 - t0) : -norm(t0 - t2)
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = t0 + (span * i) / n
    return [ux + Math.cos(t) * r, uy + Math.sin(t) * r] as [number, number]
  })
}
