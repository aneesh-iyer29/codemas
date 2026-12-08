/**
 * Geometry helpers for Sugarplum Hollow: props merged from parts that may carry their own per-vertex or
 * per-face colours (stripes, swirls, pinwheels, checkers), plus the candy shapes they're made of.
 * Everything returns plain BufferGeometry in the prop's local frame (y = 0 is where it meets the ground).
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Prop } from '../scatter'

export type V3 = [number, number, number]
export type CPart = {
  geo: THREE.BufferGeometry
  /** multiplies the geometry's own colours (or sets them if it has none) */
  color?: THREE.ColorRepresentation
  glow?: boolean
  intensity?: number
  pos?: V3
  rot?: V3
  scale?: number | V3
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _v = new THREE.Vector3()
const _s = new THREE.Vector3()

function prep(p: CPart, glow: boolean) {
  const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone()
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') g.deleteAttribute(name)
  if (!g.attributes.normal) g.computeVertexNormals()
  const s = p.scale ?? 1
  _m.compose(_v.set(...(p.pos ?? [0, 0, 0])), _q.setFromEuler(_e.set(...(p.rot ?? [0, 0, 0]))), typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s))
  g.applyMatrix4(_m)
  const n = g.attributes.position.count
  const c = new THREE.Color(p.color ?? '#ffffff')
  if (glow) c.multiplyScalar(p.intensity ?? 2.2)
  const col = new Float32Array(n * 3)
  const src = g.attributes.color as THREE.BufferAttribute | undefined
  for (let i = 0; i < n; i++) {
    if (src) {
      col[i * 3] = src.getX(i) * c.r
      col[i * 3 + 1] = src.getY(i) * c.g
      col[i * 3 + 2] = src.getZ(i) * c.b
    } else {
      col[i * 3] = c.r
      col[i * 3 + 1] = c.g
      col[i * 3 + 2] = c.b
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.clearGroups()
  return g
}

/** Merge parts into a prop (solid + glow), keeping any colours the parts already carry. */
export function build(parts: CPart[]): Prop {
  const solid = parts.filter((p) => !p.glow).map((p) => prep(p, false))
  const glow = parts.filter((p) => p.glow).map((p) => prep(p, true))
  const merge = (list: THREE.BufferGeometry[]) => {
    if (!list.length) return null
    const g = mergeGeometries(list, false)
    if (!g) throw new Error('bakery build: could not merge parts')
    g.computeBoundingSphere()
    return g
  }
  return { solid: merge(solid), glow: merge(glow) }
}

/** Merge already-coloured geometries (all must have position, normal, color, non-indexed). */
export function mergeColored(list: THREE.BufferGeometry[]) {
  const g = mergeGeometries(list.map((x) => prep({ geo: x }, false)), false)!
  g.computeBoundingSphere()
  return g
}

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const _n = new THREE.Vector3()
const _col = new THREE.Color()

/** Colour every triangle by its centroid and normal (makes crisp stripes, swirls and checkers). */
export function paintFaces(src: THREE.BufferGeometry, fn: (c: THREE.Vector3, n: THREE.Vector3, out: THREE.Color, face: number) => void) {
  const g = src.index ? src.toNonIndexed() : src.clone()
  if (!g.attributes.normal) g.computeVertexNormals()
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  for (let f = 0; f < p.count / 3; f++) {
    _a.fromBufferAttribute(p, f * 3)
    _b.fromBufferAttribute(p, f * 3 + 1)
    _c.fromBufferAttribute(p, f * 3 + 2)
    const cx = (_a.x + _b.x + _c.x) / 3, cy = (_a.y + _b.y + _c.y) / 3, cz = (_a.z + _b.z + _c.z) / 3
    _n.subVectors(_c, _b).cross(_a.sub(_b)).normalize()
    _c.set(cx, cy, cz)
    _col.set('#ffffff')
    fn(_c, _n, _col, f)
    for (let k = 0; k < 3; k++) col.set([_col.r, _col.g, _col.b], (f * 3 + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

/** Colour every vertex (smooth gradients). */
export function paintVerts(src: THREE.BufferGeometry, fn: (p: THREE.Vector3, out: THREE.Color) => void) {
  const g = src.index ? src.toNonIndexed() : src.clone()
  if (!g.attributes.normal) g.computeVertexNormals()
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    _a.fromBufferAttribute(p, i)
    _col.set('#ffffff')
    fn(_a, _col)
    col.set([_col.r, _col.g, _col.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

/** A lathe from [radius, y] pairs (bottom to top), `seg` around. */
export function lathe(profile: [number, number][], seg = 12, phase = 0) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y)), seg, phase)
}

/** Gumdrop: a sugared dome, 1 m wide and ~0.85 m tall. */
export const gumdropGeo = (seg = 12) =>
  lathe([[0, 0], [0.5, 0], [0.52, 0.08], [0.5, 0.32], [0.44, 0.55], [0.33, 0.72], [0.18, 0.82], [0, 0.85]], seg)

/**
 * A tube along a planar curve in the XY plane, coloured per face by `paint(s, a)` with s = arc length (m) and
 * a = angle around (0..1). Closed at the far end with a small cap.
 */
export function planarTube(pts: [number, number][], radius: number, radial: number, paint: (s: number, a: number, out: THREE.Color) => void, capEnd = true) {
  const pos: number[] = []
  const nor: number[] = []
  const cols: number[] = []
  const rings: { p: V3; n: V3 }[][] = []
  const lens: number[] = [0]
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  let lastT: [number, number] = [0, 1]
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
    let tx = b[0] - a[0], ty = b[1] - a[1]
    const l = Math.hypot(tx, ty) || 1
    tx /= l
    ty /= l
    lastT = [tx, ty]
    const nx = -ty, ny = tx
    const ring: { p: V3; n: V3 }[] = []
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * Math.PI * 2
      const c = Math.cos(th), s = Math.sin(th)
      ring.push({ p: [pts[i][0] + nx * c * radius, pts[i][1] + ny * c * radius, s * radius], n: [nx * c, ny * c, s] })
    }
    rings.push(ring)
  }
  const tmp = new THREE.Color()
  const push = (v: { p: V3; n: V3 }) => {
    pos.push(...v.p)
    nor.push(...v.n)
  }
  for (let i = 0; i < pts.length - 1; i++)
    for (let j = 0; j < radial; j++) {
      const a = rings[i][j], b = rings[i][j + 1], c = rings[i + 1][j], d = rings[i + 1][j + 1]
      tmp.set('#ffffff')
      paint((lens[i] + lens[i + 1]) / 2, (j + 0.5) / radial, tmp)
      push(a), push(b), push(c), push(b), push(d), push(c)
      for (let k = 0; k < 6; k++) cols.push(tmp.r, tmp.g, tmp.b)
    }
  if (capEnd) {
    const last = rings[rings.length - 1]
    const p = pts[pts.length - 1]
    const centre = { p: [p[0], p[1], 0] as V3, n: [lastT[0], lastT[1], 0] as V3 }
    tmp.set('#ffffff')
    paint(lens[lens.length - 1], 0, tmp)
    for (let j = 0; j < radial; j++) {
      push(centre), push({ p: last[j].p, n: centre.n }), push({ p: last[j + 1].p, n: centre.n })
      for (let k = 0; k < 3; k++) cols.push(tmp.r, tmp.g, tmp.b)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  return g
}

/** A candy cane: straight shaft of height h, a hook of radius k curling toward +X, diagonal stripes. */
export function caneGeo(o: { h: number; k: number; r: number; along?: number; radial?: number; pitch?: number; red?: string; white?: string; hook?: boolean; band?: number }) {
  const along = o.along ?? 22, radial = o.radial ?? 7
  const pts: [number, number][] = []
  const shaftN = Math.max(3, Math.round(along * 0.55))
  for (let i = 0; i <= shaftN; i++) pts.push([0, (i / shaftN) * o.h])
  if (o.hook !== false) {
    const hookN = along - shaftN
    for (let i = 1; i <= hookN; i++) {
      const a = (i / hookN) * Math.PI * 1.08
      pts.push([o.k - Math.cos(a) * o.k, o.h + Math.sin(a) * o.k])
    }
  }
  const red = new THREE.Color(o.red ?? '#e8344e'), white = new THREE.Color(o.white ?? '#fffaf5')
  const pitch = o.pitch ?? o.r * 5.5
  const band = o.band ?? 0.42
  return planarTube(pts, o.r, radial, (s, a, out) => out.copy(((s / pitch + a) % 1 + 1) % 1 < band ? red : white))
}

/**
 * A lollipop head: a disc of radius r (thickness t) in the XY plane facing ±Z, with a spiral of `colors`.
 * `rings` radial bands × `seg` around per face.
 */
export function swirlDisc(r: number, t: number, seg: number, rings: number, colors: string[], arms = 1, turns = 1.6) {
  const pos: number[] = []
  const cols: number[] = []
  const cs = colors.map((c) => new THREE.Color(c))
  const pick = (rho: number, th: number) => {
    const f = th / (Math.PI * 2) * arms + (rho / r) * turns
    return cs[Math.floor(((f % 1) + 1) % 1 * cs.length) % cs.length]
  }
  const pt = (rho: number, th: number, z: number): V3 => [Math.cos(th) * rho, Math.sin(th) * rho, z]
  const tri = (a: V3, b: V3, c: V3, col: THREE.Color) => {
    pos.push(...a, ...b, ...c)
    for (let k = 0; k < 3; k++) cols.push(col.r, col.g, col.b)
  }
  for (const side of [1, -1]) {
    const z = (side * t) / 2
    for (let k = 0; k < rings; k++) {
      const r0 = (k / rings) * r, r1 = ((k + 1) / rings) * r
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2
        const col = pick((r0 + r1) / 2, (a0 + a1) / 2)
        if (k === 0) {
          if (side > 0) tri([0, 0, z], pt(r1, a0, z), pt(r1, a1, z), col)
          else tri([0, 0, z], pt(r1, a1, z), pt(r1, a0, z), col)
        } else if (side > 0) {
          tri(pt(r0, a0, z), pt(r1, a0, z), pt(r1, a1, z), col)
          tri(pt(r0, a0, z), pt(r1, a1, z), pt(r0, a1, z), col)
        } else {
          tri(pt(r0, a0, z), pt(r1, a1, z), pt(r1, a0, z), col)
          tri(pt(r0, a0, z), pt(r0, a1, z), pt(r1, a1, z), col)
        }
      }
    }
  }
  // rim
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2
    const col = pick(r, (a0 + a1) / 2)
    tri(pt(r, a0, t / 2), pt(r, a0, -t / 2), pt(r, a1, -t / 2), col)
    tri(pt(r, a0, t / 2), pt(r, a1, -t / 2), pt(r, a1, t / 2), col)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  g.computeVertexNormals()
  return g
}

/** A pinwheel disc (wedges alternating a/b), radius 1, thickness t, facing ±Z. Cheap. */
export function pinwheelDisc(seg: number, t: number, a: string, b: string, swirl = 0.0) {
  return swirlDisc(1, t, seg, 1, [a, b], seg / 2, swirl)
}

/** A peppermint ball: sphere with curved red wedges, flattened. */
export function mintBall(w = 20, h = 10, red = '#e8344e', white = '#fffaf5', wedges = 8, flat = 0.55) {
  const g = new THREE.SphereGeometry(1, w, h)
  g.scale(1, flat, 1)
  const R = new THREE.Color(red), W = new THREE.Color(white)
  return paintFaces(g, (c, _n, out) => {
    const rho = Math.hypot(c.x, c.z)
    const th = Math.atan2(c.z, c.x) + rho * 1.1
    const f = ((th / (Math.PI * 2)) * wedges) % 1
    out.copy((f + 1) % 1 < 0.5 && Math.abs(c.y) < flat * 0.93 ? R : W)
  })
}

/** Hexagonal crystal with a pointed tip, radius 1 m, height h (y up). */
export function crystalGeo(h: number, tip = 0.45) {
  const body = new THREE.CylinderGeometry(1, 0.88, h, 6, 1, true).toNonIndexed()
  body.translate(0, h / 2, 0)
  const cap = new THREE.ConeGeometry(1, tip * 2, 6, 1, true).toNonIndexed()
  cap.translate(0, h + tip, 0)
  body.computeVertexNormals()
  cap.computeVertexNormals()
  return mergeColored([body, cap])
}

/** Squash/rotate helpers returning new geometries. */
export function tf(g: THREE.BufferGeometry, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: number | V3 = 1) {
  const c = g.clone()
  const s = scale
  _m.compose(_v.set(...pos), _q.setFromEuler(_e.set(...rot)), typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s))
  c.applyMatrix4(_m)
  return c
}

/** Simple deterministic generator for building geometry. */
export function grng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Sprinkles: tiny rods scattered over a surface given by `at(u, v)` → [pos, normal]. */
export const SPRINKLE_COLORS = ['#ff5c8a', '#ffd23f', '#5cc8ff', '#7be07b', '#b98cff', '#ff9d3f', '#fffaf5']
