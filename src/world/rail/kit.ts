/**
 * The rail feature's geometry kit (train.md §5.1, §5.6):
 * - the track's cross-section numbers, the station kit's (`sectors/station/track.ts`), so the ring matches Central's
 *   and the old station's tracks;
 * - `Geo`, the vertex-coloured mesh writer every static rail mesh is put together with (one buffer per chunk, growing
 *   as it goes, so a chunk's pieces can be written over several idle slices);
 * - the track frame: `trackAt(s)` gives the centreline, the bed under it and the heading, and `Frame` places
 *   car-local or track-local boxes and parts.
 *
 * Track frame: s along the line (clockwise), d across it, positive outward (left of travel), heights from the bed.
 * Pure three: no React, no scene.
 */
import * as THREE from 'three'
import { railPose, RAIL_TOP, type RailPose } from './route'

/** Ballast top above the bed, sleeper depth and rail height: RAIL_TOP (0.41) = 0.12 + 0.14 + 0.15. */
export const BALLAST_TOP = 0.12
export const SLEEPER_H = 0.14
export const RAIL_H = 0.15
export const SLEEPER_TOP = BALLAST_TOP + SLEEPER_H
export const GAUGE = 1.435

/** A point on the line: centreline x, z, the bed's height, the heading, and the forward and outward unit vectors. */
export type TrackAt = { s: number; x: number; z: number; bed: number; yaw: number; fx: number; fz: number; ox: number; oz: number }
export const newTrackAt = (): TrackAt => ({ s: 0, x: 0, z: 0, bed: 0, yaw: 0, fx: 1, fz: 0, ox: 0, oz: -1 })
const _rp: RailPose = { x: 0, y: 0, z: 0, yaw: 0, grade: 0 }
/**
 * The line at arc length s (any s; wraps). Forward is railPose's (cos yaw, 0, −sin yaw); outward is its left,
 * (−sin yaw, 0, −cos yaw), the car-local −z. Offsets along `ox, oz` keep the gauge true on curves, where route.ts's
 * `trackPoint` pushes along the radius (the two differ by a few centimetres at platform distances).
 */
export function trackAt(s: number, out: TrackAt): TrackAt {
  railPose(s, _rp)
  out.s = s
  out.x = _rp.x
  out.z = _rp.z
  out.bed = _rp.y - RAIL_TOP
  out.yaw = _rp.yaw
  const c = Math.cos(_rp.yaw), sn = Math.sin(_rp.yaw)
  out.fx = c
  out.fz = -sn
  out.ox = -sn
  out.oz = -c
  return out
}

/** Deterministic noise in 0..1 from two numbers (colour jitter that doesn't depend on how a chunk was cut). */
export function hash2(a: number, b: number): number {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return h - Math.floor(h)
}

export type Col = { r: number; g: number; b: number }
/** A linear vertex colour from a hex string (THREE.Color's sRGB conversion, as `buildProp` does). */
export const col = (hex: string): Col => new THREE.Color(hex)
export const mix = (a: Col, b: Col, t: number, out: Col = { r: 0, g: 0, b: 0 }): Col => {
  out.r = a.r + (b.r - a.r) * t
  out.g = a.g + (b.g - a.g) * t
  out.b = a.b + (b.b - a.b) * t
  return out
}

const _m = new THREE.Matrix4()
const _nm = new THREE.Matrix3()
const _v = new THREE.Vector3()

/**
 * A growing vertex-coloured, indexed mesh: positions, normals, colours. Write vertices and faces, then `build()` a
 * BufferGeometry once. Faces are counter-clockwise seen from the front; `quad` and `ribbon` check the winding against
 * the normal they are given, so callers needn't.
 */
export class Geo {
  private p: Float32Array
  private n: Float32Array
  private c: Float32Array
  private ix: Uint32Array
  private nv = 0
  private ni = 0

  constructor(verts = 4096) {
    this.p = new Float32Array(verts * 3)
    this.n = new Float32Array(verts * 3)
    this.c = new Float32Array(verts * 3)
    this.ix = new Uint32Array(verts * 2)
  }

  get vertexCount(): number {
    return this.nv
  }
  get triangleCount(): number {
    return this.ni / 3
  }

  private room(v: number, i: number) {
    if ((this.nv + v) * 3 > this.p.length) {
      const cap = Math.max((this.nv + v) * 3, this.p.length * 2)
      for (const k of ['p', 'n', 'c'] as const) {
        const a = new Float32Array(cap)
        a.set(this[k])
        this[k] = a
      }
    }
    if (this.ni + i > this.ix.length) {
      const a = new Uint32Array(Math.max(this.ni + i, this.ix.length * 2))
      a.set(this.ix)
      this.ix = a
    }
  }

  /** One vertex; returns its index. */
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, k: Col): number {
    this.room(1, 0)
    const o = this.nv * 3
    this.p[o] = x
    this.p[o + 1] = y
    this.p[o + 2] = z
    this.n[o] = nx
    this.n[o + 1] = ny
    this.n[o + 2] = nz
    this.c[o] = k.r
    this.c[o + 1] = k.g
    this.c[o + 2] = k.b
    return this.nv++
  }

  tri(a: number, b: number, c: number) {
    this.room(0, 3)
    this.ix[this.ni++] = a
    this.ix[this.ni++] = b
    this.ix[this.ni++] = c
  }

  /** a b c d in order round the quad; flipped if their winding faces away from (nx, ny, nz). */
  quadIdx(a: number, b: number, c: number, d: number, nx: number, ny: number, nz: number) {
    const P = this.p
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2]
    const wx = P[d * 3] - P[a * 3], wy = P[d * 3 + 1] - P[a * 3 + 1], wz = P[d * 3 + 2] - P[a * 3 + 2]
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx
    if (cx * nx + cy * ny + cz * nz >= 0) {
      this.tri(a, b, d)
      this.tri(b, c, d)
    } else {
      this.tri(a, d, b)
      this.tri(b, d, c)
    }
  }

  /** A flat quad through four corners (in order round it), facing (nx, ny, nz). */
  quad(
    ax: number, ay: number, az: number, bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number, dx: number, dy: number, dz: number,
    nx: number, ny: number, nz: number, k: Col,
  ) {
    const a = this.vert(ax, ay, az, nx, ny, nz, k)
    const b = this.vert(bx, by, bz, nx, ny, nz, k)
    const c = this.vert(cx, cy, cz, nx, ny, nz, k)
    const d = this.vert(dx, dy, dz, nx, ny, nz, k)
    this.quadIdx(a, b, c, d, nx, ny, nz)
  }

  /**
   * A box in a frame: centre o, unit axes F (length hx), U (height hy) and S (width hz), as plain numbers. `skip` drops
   * faces by bit: 1 −U (bottom), 2 +U, 4 −F, 8 +F, 16 −S, 32 +S.
   */
  box(o: readonly number[], F: readonly number[], U: readonly number[], S: readonly number[], hx: number, hy: number, hz: number, k: Col, skip = 0) {
    const corner = (i: number, j: number, l: number, out: number[]) => {
      out[0] = o[0] + F[0] * hx * i + U[0] * hy * j + S[0] * hz * l
      out[1] = o[1] + F[1] * hx * i + U[1] * hy * j + S[1] * hz * l
      out[2] = o[2] + F[2] * hx * i + U[2] * hy * j + S[2] * hz * l
      return out
    }
    const a: number[] = [0, 0, 0], b: number[] = [0, 0, 0], c: number[] = [0, 0, 0], d: number[] = [0, 0, 0]
    const face = (n: readonly number[], sign: number, ii: number[], jj: number[], ll: number[]) => {
      corner(ii[0], jj[0], ll[0], a)
      corner(ii[1], jj[1], ll[1], b)
      corner(ii[2], jj[2], ll[2], c)
      corner(ii[3], jj[3], ll[3], d)
      this.quad(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2], n[0] * sign, n[1] * sign, n[2] * sign, k)
    }
    if (!(skip & 1)) face(U, -1, [-1, 1, 1, -1], [-1, -1, -1, -1], [-1, -1, 1, 1])
    if (!(skip & 2)) face(U, 1, [-1, 1, 1, -1], [1, 1, 1, 1], [-1, -1, 1, 1])
    if (!(skip & 4)) face(F, -1, [-1, -1, -1, -1], [-1, 1, 1, -1], [-1, -1, 1, 1])
    if (!(skip & 8)) face(F, 1, [1, 1, 1, 1], [-1, 1, 1, -1], [-1, -1, 1, 1])
    if (!(skip & 16)) face(S, -1, [-1, 1, 1, -1], [-1, -1, 1, 1], [-1, -1, -1, -1])
    if (!(skip & 32)) face(S, 1, [-1, 1, 1, -1], [-1, -1, 1, 1], [1, 1, 1, 1])
  }

  /**
   * Strips between consecutive rows of points (each row the same length, flattened x, y, z, …), with one normal per
   * row point (flattened too) and a colour per point from `colorAt(row, k)`. Smooth across the row, as the station
   * kit's ballast is.
   */
  ribbon(rows: Float32Array[], normals: Float32Array[], colorAt: (row: number, k: number) => Col) {
    if (rows.length < 2) return
    const w = rows[0].length / 3
    const base = this.nv
    rows.forEach((row, r) => {
      const nr = normals[r]
      for (let k = 0; k < w; k++) this.vert(row[k * 3], row[k * 3 + 1], row[k * 3 + 2], nr[k * 3], nr[k * 3 + 1], nr[k * 3 + 2], colorAt(r, k))
    })
    for (let r = 1; r < rows.length; r++)
      for (let k = 0; k < w - 1; k++) {
        const a = base + (r - 1) * w + k, b = a + 1, d = base + r * w + k, c = d + 1
        const o = a * 3
        this.quadIdx(a, b, c, d, (this.n[o] + this.n[o + 3]) / 2, (this.n[o + 1] + this.n[o + 4]) / 2, (this.n[o + 2] + this.n[o + 5]) / 2)
      }
  }

  /** Appends a built geometry (position, normal, colour; indexed or not), moved by `m`, its colours times `tint`. */
  add(g: THREE.BufferGeometry, m: THREE.Matrix4 | null = null, tint: Col | null = null) {
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), cl = g.getAttribute('color')
    if (!pos) return
    const nv = pos.count
    const index = g.getIndex()
    const ni = index ? index.count : nv
    this.room(nv, ni)
    const base = this.nv
    if (m) _nm.getNormalMatrix(m)
    for (let i = 0; i < nv; i++) {
      _v.set(pos.getX(i), pos.getY(i), pos.getZ(i))
      if (m) _v.applyMatrix4(m)
      const o = (base + i) * 3
      this.p[o] = _v.x
      this.p[o + 1] = _v.y
      this.p[o + 2] = _v.z
      if (nor) {
        _v.set(nor.getX(i), nor.getY(i), nor.getZ(i))
        if (m) _v.applyMatrix3(_nm).normalize()
      } else _v.set(0, 1, 0)
      this.n[o] = _v.x
      this.n[o + 1] = _v.y
      this.n[o + 2] = _v.z
      const r = cl ? cl.getX(i) : 1, gg = cl ? cl.getY(i) : 1, b = cl ? cl.getZ(i) : 1
      this.c[o] = tint ? r * tint.r : r
      this.c[o + 1] = tint ? gg * tint.g : gg
      this.c[o + 2] = tint ? b * tint.b : b
    }
    this.nv += nv
    if (index) for (let i = 0; i < ni; i++) this.ix[this.ni++] = base + index.getX(i)
    else for (let i = 0; i < ni; i++) this.ix[this.ni++] = base + i
  }

  /** `add` with the matrix composed from a position, a yaw about +Y and a uniform scale. */
  addAt(g: THREE.BufferGeometry, x: number, y: number, z: number, yaw: number, scale = 1, tint: Col | null = null) {
    _m.makeRotationY(yaw).scale(_v.set(scale, scale, scale)).setPosition(x, y, z)
    this.add(g, _m, tint)
  }

  /** The finished geometry (exact-length copies; the writer can be dropped). Null when nothing was written. */
  build(): THREE.BufferGeometry | null {
    if (!this.ni) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, this.nv * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(this.n.slice(0, this.nv * 3), 3))
    g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, this.nv * 3), 3))
    g.setIndex(new THREE.BufferAttribute(this.nv > 65535 ? this.ix.slice(0, this.ni) : Uint16Array.from(this.ix.subarray(0, this.ni)), 1))
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  }
}

const _ta = newTrackAt(), _tb = newTrackAt()
/**
 * A block laid along the line: s0..s1 (straight pieces at most `seg` m long, so it follows the curve), d0..d1 across,
 * y0..y1 above the bed (which it follows along s). Sides take `side`, the top `top`. `skip` drops faces by bit: 1 the
 * bottom, 2 the top, 4 the s0 end, 8 the s1 end, 16 the d0 side, 32 the d1 side.
 */
export function trackBox(g: Geo, s0: number, s1: number, d0: number, d1: number, y0: number, y1: number, side: Col, top: Col = side, skip = 0, seg = 3) {
  const n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / seg))
  for (let i = 0; i < n; i++) {
    const a = trackAt(s0 + ((s1 - s0) * i) / n, _ta), b = trackAt(s0 + ((s1 - s0) * (i + 1)) / n, _tb)
    const X = (t: TrackAt, d: number) => t.x + t.ox * d, Z = (t: TrackAt, d: number) => t.z + t.oz * d
    const ox = (a.ox + b.ox) / 2, oz = (a.oz + b.oz) / 2, fx = (a.fx + b.fx) / 2, fz = (a.fz + b.fz) / 2
    if (!(skip & 2)) g.quad(X(a, d0), a.bed + y1, Z(a, d0), X(a, d1), a.bed + y1, Z(a, d1), X(b, d1), b.bed + y1, Z(b, d1), X(b, d0), b.bed + y1, Z(b, d0), 0, 1, 0, top)
    if (!(skip & 1)) g.quad(X(a, d0), a.bed + y0, Z(a, d0), X(a, d1), a.bed + y0, Z(a, d1), X(b, d1), b.bed + y0, Z(b, d1), X(b, d0), b.bed + y0, Z(b, d0), 0, -1, 0, side)
    if (!(skip & 16)) g.quad(X(a, d0), a.bed + y0, Z(a, d0), X(b, d0), b.bed + y0, Z(b, d0), X(b, d0), b.bed + y1, Z(b, d0), X(a, d0), a.bed + y1, Z(a, d0), -ox, 0, -oz, side)
    if (!(skip & 32)) g.quad(X(a, d1), a.bed + y0, Z(a, d1), X(b, d1), b.bed + y0, Z(b, d1), X(b, d1), b.bed + y1, Z(b, d1), X(a, d1), a.bed + y1, Z(a, d1), ox, 0, oz, side)
    if (i === 0 && !(skip & 4)) g.quad(X(a, d0), a.bed + y0, Z(a, d0), X(a, d1), a.bed + y0, Z(a, d1), X(a, d1), a.bed + y1, Z(a, d1), X(a, d0), a.bed + y1, Z(a, d0), -fx, 0, -fz, side)
    if (i === n - 1 && !(skip & 8)) g.quad(X(b, d0), b.bed + y0, Z(b, d0), X(b, d1), b.bed + y0, Z(b, d1), X(b, d1), b.bed + y1, Z(b, d1), X(b, d0), b.bed + y1, Z(b, d0), fx, 0, fz, side)
  }
}

/**
 * A local frame on the line: origin at track coordinates (s, d) and height y above the bed there, axes F forward, U up,
 * S outward. `p(lx, ly, lz)` is a world point (lx forward, ly up, lz outward); `box` writes a box centred at local
 * (lx, ly, lz) (boxes are written face by face, so the left-handed (F, U, S) is harmless there; `matrix` is the proper
 * rotation for three.js parts). For things a few metres long the line's curvature (r ≈ 280 m) doesn't show.
 */
export class Frame {
  o = [0, 0, 0]
  F = [1, 0, 0]
  U = [0, 1, 0]
  S = [0, 0, -1]
  bed = 0
  yaw = 0
  private readonly t = newTrackAt()

  /** On the line at s, d metres out, with the bed's height at the centreline. Returns this. */
  at(s: number, d = 0, y = 0): this {
    const t = trackAt(s, this.t)
    this.bed = t.bed
    this.yaw = t.yaw
    this.o[0] = t.x + t.ox * d
    this.o[1] = t.bed + y
    this.o[2] = t.z + t.oz * d
    this.F[0] = t.fx
    this.F[2] = t.fz
    this.S[0] = t.ox
    this.S[2] = t.oz
    return this
  }

  /** Anywhere: origin (x, y, z), forward at `yaw` (railPose's convention), outward its left. */
  set(x: number, y: number, z: number, yaw: number): this {
    this.o[0] = x
    this.o[1] = y
    this.o[2] = z
    this.yaw = yaw
    const c = Math.cos(yaw), sn = Math.sin(yaw)
    this.F[0] = c
    this.F[2] = -sn
    this.S[0] = -sn
    this.S[2] = -c
    return this
  }

  p(lx: number, ly: number, lz: number, out: number[] = [0, 0, 0]): number[] {
    out[0] = this.o[0] + this.F[0] * lx + this.S[0] * lz
    out[1] = this.o[1] + ly
    out[2] = this.o[2] + this.F[2] * lx + this.S[2] * lz
    return out
  }

  private readonly c = [0, 0, 0]
  box(g: Geo, lx: number, ly: number, lz: number, hx: number, hy: number, hz: number, k: Col, skip = 0) {
    g.box(this.p(lx, ly, lz, this.c), this.F, this.U, this.S, hx, hy, hz, k, skip)
  }

  /**
   * The matrix that takes a three.js part to the world, placed at local (lx, ly, lz) of this frame. The part's own axes
   * are the car convention, a proper rotation: x forward, y up, z to the right of travel (inward, so −z is outward).
   */
  matrix(out: THREE.Matrix4, lx = 0, ly = 0, lz = 0): THREE.Matrix4 {
    const q = this.p(lx, ly, lz, this.c)
    // columns: F, U, −S, then the origin (Ry(yaw), as a car's matrix)
    return out.set(this.F[0], 0, -this.S[0], q[0], 0, 1, 0, q[1], this.F[2], 0, -this.S[2], q[2], 0, 0, 0, 1)
  }
}
