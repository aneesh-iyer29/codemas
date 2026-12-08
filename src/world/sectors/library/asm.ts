/**
 * A small assembler for the Lantern Woods' vertex-coloured props: like scatter's buildProp, plus a transform
 * stack (place/rotate/reuse sub-assemblies), per-vertex colour functions (bark, moss, shading), organic
 * tubes along curved spines (trunks, limbs, roots, logs) and three outputs: snowy solid (gathers snow on top),
 * bare solid (no snow: ferns, interiors, critters) and glow (unlit HDR: lanterns, glyphs, glowing caps).
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { roughen } from '../../materials'
import type { Prop } from '../scatter'

export type V3 = [number, number, number]
export type Col = THREE.ColorRepresentation
/** Per-vertex colour: receives the vertex position and normal in the prop's frame. */
export type ColorFn = (p: THREE.Vector3, n: THREE.Vector3, out: THREE.Color) => void
export type PartOpts = { glow?: boolean; intensity?: number; bare?: boolean }

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _n = new THREE.Vector3()
const _c = new THREE.Color()
const _nm = new THREE.Matrix3()

/** Rotations use Euler order YXZ (yaw last), so `[pitch, yaw, roll]` reads naturally for beams and planks. */
export function compose(pos: V3 = [0, 0, 0], rot: V3 | number = 0, scale: number | V3 = 1, out = new THREE.Matrix4()) {
  const r = typeof rot === 'number' ? ([0, rot, 0] as V3) : rot
  _e.set(r[0], r[1], r[2], 'YXZ')
  _q.setFromEuler(_e)
  _s.set(...(typeof scale === 'number' ? ([scale, scale, scale] as V3) : scale))
  return out.compose(_p.set(...pos), _q, _s)
}

export type Built = { prop: Prop; bare: Prop }

export class Asm {
  private solids: THREE.BufferGeometry[] = []
  private bares: THREE.BufferGeometry[] = []
  private glows: THREE.BufferGeometry[] = []
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()]

  push(pos: V3 = [0, 0, 0], rot: V3 | number = 0, scale: number | V3 = 1) {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(compose(pos, rot, scale)))
    return this
  }
  pop() {
    if (this.stack.length > 1) this.stack.pop()
    return this
  }
  /** Run `fn` inside a local frame. */
  at(pos: V3, rot: V3 | number, fn: () => void, scale: number | V3 = 1) {
    this.push(pos, rot, scale)
    fn()
    return this.pop()
  }

  /** Add a geometry (already in place in the current frame, or moved by `local`) with a colour or colour fn. */
  add(geo: THREE.BufferGeometry, color: Col | ColorFn, o: PartOpts = {}, local?: THREE.Matrix4) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone()
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    if (!g.attributes.normal) g.computeVertexNormals()
    const top = this.stack[this.stack.length - 1]
    const m = local ? _m.multiplyMatrices(top, local) : top
    g.applyMatrix4(m)
    const n = g.attributes.position.count
    const col = new Float32Array(n * 3)
    const pos = g.attributes.position, nor = g.attributes.normal
    const mul = o.glow ? (o.intensity ?? 2.2) : 1
    if (typeof color === 'function') {
      for (let i = 0; i < n; i++) {
        _p.fromBufferAttribute(pos, i)
        _n.fromBufferAttribute(nor, i)
        color(_p, _n, _c)
        col[i * 3] = _c.r * mul
        col[i * 3 + 1] = _c.g * mul
        col[i * 3 + 2] = _c.b * mul
      }
    } else {
      _c.set(color)
      for (let i = 0; i < n; i++) {
        col[i * 3] = _c.r * mul
        col[i * 3 + 1] = _c.g * mul
        col[i * 3 + 2] = _c.b * mul
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    ;(o.glow ? this.glows : o.bare ? this.bares : this.solids).push(g)
    return this
  }

  private place(geo: THREE.BufferGeometry, color: Col | ColorFn, pos: V3, rot: V3 | number, scale: number | V3, o: PartOpts) {
    return this.add(geo, color, o, compose(pos, rot, scale, new THREE.Matrix4()))
  }
  /** A box centred at pos. */
  box(w: number, h: number, d: number, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, o: PartOpts = {}) {
    return this.place(unitBox(), color, pos, rot, [w, h, d], o)
  }
  /** A box standing on pos (its base), centred in x/z. */
  post(w: number, h: number, d: number, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, o: PartOpts = {}) {
    this.push(pos, rot)
    this.box(w, h, d, color, [0, h / 2, 0], 0, o)
    return this.pop()
  }
  /** A cylinder (radius top/bottom) centred at pos, axis along local y. */
  cyl(rt: number, rb: number, h: number, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, seg = 8, o: PartOpts = {}) {
    return this.place(cylGeo(rt / Math.max(rb, 1e-4), seg), color, pos, rot, [rb, h, rb], o)
  }
  /** A cylinder between two points (rods, rails, ropes, chains). */
  beam(a: V3, b: V3, r: number, color: Col | ColorFn, seg = 6, o: PartOpts = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = d.length()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
    const m = new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(r, len, r))
    return this.add(cylGeo(1, seg), color, o, m)
  }
  /** A square-section bar between two points (planks, rails, frames). */
  bar(a: V3, b: V3, w: number, h: number, color: Col | ColorFn, o: PartOpts = {}) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
    const len = Math.hypot(dx, dy, dz)
    const yaw = Math.atan2(dx, dz)
    const pitch = -Math.asin(dy / Math.max(len, 1e-6))
    return this.box(w, h, len, color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [pitch, yaw, 0], o)
  }
  cone(r: number, h: number, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, seg = 8, o: PartOpts = {}) {
    return this.place(coneGeo(seg), color, pos, rot, [r, h, r], o)
  }
  /** A smooth icosphere blob (scale may be per-axis). */
  blob(r: number | V3, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, detail = 1, o: PartOpts = {}) {
    return this.place(icoGeo(detail), color, pos, rot, r, o)
  }
  /** A lumpy blob (roughened icosphere, cached by seed): canopy masses, rocks, moss cushions. */
  lump(r: number | V3, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, seed = 1, detail = 1, rough = 0.16, o: PartOpts = {}) {
    return this.place(lumpGeo(seed, detail, rough), color, pos, rot, r, o)
  }
  /** Half a sphere (dome up), for caps, domes, snow mounds. */
  dome(r: number | V3, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, seg = 10, o: PartOpts = {}) {
    return this.place(domeGeo(seg), color, pos, rot, r, o)
  }
  torus(R: number, r: number, arc: number, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, seg: [number, number] = [6, 14], o: PartOpts = {}) {
    return this.place(torusGeo(R, r, arc, seg), color, pos, rot, 1, o)
  }
  /** A tube along a smooth spine through `pts`, radius per point (see tubeGeo). */
  tube(pts: V3[], radii: number[], color: Col | ColorFn, t: TubeOpts = {}, o: PartOpts = {}) {
    return this.add(tubeGeo(pts, radii, t), color, o)
  }
  /** A flat quad in the XZ plane (pages, cards), both faces. */
  sheet(w: number, d: number, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, o: PartOpts = {}) {
    return this.place(sheetGeo(), color, pos, rot, [w, 1, d], o)
  }
  /** A vertical flat quad facing +z (both faces): glyphs, window panes, faces of signs. */
  pane(w: number, h: number, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, o: PartOpts = {}) {
    return this.place(paneGeo(), color, pos, rot, [w, h, 1], o)
  }

  get empty() {
    return !this.solids.length && !this.bares.length && !this.glows.length
  }

  build(): Built {
    const merge = (list: THREE.BufferGeometry[]) => {
      if (!list.length) return null
      const g = mergeGeometries(list, false)
      if (!g) throw new Error('Asm: could not merge parts')
      g.computeBoundingSphere()
      g.computeBoundingBox()
      return g
    }
    return { prop: { solid: merge(this.solids), glow: merge(this.glows) }, bare: { solid: merge(this.bares), glow: null } }
  }
}

/** A built prop with its bare parts folded into the snowy solid (for when a dusting on top is fine). */
export function folded(b: Built): Prop {
  if (!b.bare.solid) return b.prop
  if (!b.prop.solid) return { solid: b.bare.solid, glow: b.prop.glow }
  const g = mergeGeometries([b.prop.solid, b.bare.solid], false)!
  g.computeBoundingSphere()
  return { solid: g, glow: b.prop.glow }
}
/** A built prop drawn entirely bare: its bare parts plus the glow. */
export const bareProp = (b: Built): Prop => ({ solid: b.bare.solid, glow: b.prop.glow })

// ---------------------------------------------------------------------------------------------------------
// Cached unit geometries (all non-indexed, position + normal only)

const strip = (g: THREE.BufferGeometry) => {
  const n = g.index ? g.toNonIndexed() : g
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k)
  return n
}
let _box: THREE.BufferGeometry | null = null
export const unitBox = () => (_box ??= strip(new THREE.BoxGeometry(1, 1, 1)))
const _cyl = new Map<string, THREE.BufferGeometry>()
export function cylGeo(ratio: number, seg: number) {
  const k = `${ratio.toFixed(3)}:${seg}`
  let g = _cyl.get(k)
  if (!g) _cyl.set(k, (g = strip(new THREE.CylinderGeometry(ratio, 1, 1, seg, 1))))
  return g
}
const _cone = new Map<number, THREE.BufferGeometry>()
export function coneGeo(seg: number) {
  let g = _cone.get(seg)
  if (!g) _cone.set(seg, (g = strip(new THREE.ConeGeometry(1, 1, seg, 1))))
  return g
}
const _ico = new Map<number, THREE.BufferGeometry>()
export function icoGeo(detail: number) {
  let g = _ico.get(detail)
  if (!g) _ico.set(detail, (g = strip(new THREE.IcosahedronGeometry(1, detail))))
  return g
}
const _dome = new Map<number, THREE.BufferGeometry>()
export function domeGeo(seg: number) {
  let g = _dome.get(seg)
  if (!g) _dome.set(seg, (g = strip(new THREE.SphereGeometry(1, seg, Math.max(3, seg >> 1), 0, Math.PI * 2, 0, Math.PI / 2))))
  return g
}
const _lump = new Map<string, THREE.BufferGeometry>()
/** A unit roughened icosphere, deterministic per seed. */
export function lumpGeo(seed: number, detail = 1, rough = 0.16) {
  const k = `${seed}:${detail}:${rough}`
  let g = _lump.get(k)
  if (!g) {
    g = roughen(new THREE.IcosahedronGeometry(1, detail), rough, 1.9, seed * 1.7).toNonIndexed()
    g.computeVertexNormals()
    _lump.set(k, strip(g))
  }
  return g
}
const _torus = new Map<string, THREE.BufferGeometry>()
function torusGeo(R: number, r: number, arc: number, seg: [number, number]) {
  const k = `${R}:${r}:${arc}:${seg[0]}:${seg[1]}`
  let g = _torus.get(k)
  if (!g) _torus.set(k, (g = strip(new THREE.TorusGeometry(R, r, seg[0], seg[1], arc))))
  return g
}
let _sheet: THREE.BufferGeometry | null = null
function sheetGeo() {
  if (!_sheet) {
    const a = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    const b = new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2)
    _sheet = mergeGeometries([strip(a), strip(b)], false)!
  }
  return _sheet
}
let _pane: THREE.BufferGeometry | null = null
function paneGeo() {
  if (!_pane) {
    const a = new THREE.PlaneGeometry(1, 1)
    const b = new THREE.PlaneGeometry(1, 1).rotateY(Math.PI)
    _pane = mergeGeometries([strip(a), strip(b)], false)!
  }
  return _pane
}

// ---------------------------------------------------------------------------------------------------------
// Tubes along curved spines

export type TubeOpts = {
  /** sides around the tube */
  seg?: number
  /** samples per span between spine points */
  steps?: number
  /** radial gnarl amount (fraction of the radius) */
  gnarl?: number
  /** gnarl frequency around/along */
  freq?: number
  seed?: number
  /** close the far end with a cone tip / flat cap */
  capEnd?: boolean
  capStart?: boolean
  /** squash the cross-section: [sx, sy] in the frame's normal/binormal */
  squash?: [number, number]
}

const _t = new THREE.Vector3()
const _nrm = new THREE.Vector3()
const _bin = new THREE.Vector3()
const _prevT = new THREE.Vector3()
const _axis = new THREE.Vector3()

/**
 * A tube through `pts` (Catmull-Rom), with the radius interpolated from `radii` (one per point). Frames are
 * parallel-transported so limbs never twist. Vertex normals are smooth.
 */
export function tubeGeo(pts: V3[], radii: number[], o: TubeOpts = {}) {
  const seg = o.seg ?? 8, steps = o.steps ?? 3, gn = o.gnarl ?? 0, fq = o.freq ?? 2.3, seed = o.seed ?? 0
  const sq = o.squash ?? [1, 1]
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal')
  const n = (pts.length - 1) * steps + 1
  const pos: number[] = []
  const idx: number[] = []
  _prevT.set(0, 0, 0)
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1)
    const c = curve.getPoint(u)
    curve.getTangent(u, _t).normalize()
    if (i === 0) {
      // any vector not parallel to the tangent
      _nrm.set(Math.abs(_t.y) < 0.9 ? 0 : 1, Math.abs(_t.y) < 0.9 ? 1 : 0, 0)
      _nrm.sub(_axis.copy(_t).multiplyScalar(_nrm.dot(_t))).normalize()
    } else {
      // parallel transport: rotate the previous normal by the rotation from the previous tangent to this one
      _axis.crossVectors(_prevT, _t)
      const sin = _axis.length()
      if (sin > 1e-6) {
        _axis.divideScalar(sin)
        const ang = Math.atan2(sin, _prevT.dot(_t))
        _nrm.applyAxisAngle(_axis, ang)
      }
    }
    _prevT.copy(_t)
    _bin.crossVectors(_t, _nrm).normalize()
    const f = u * (pts.length - 1)
    const k = Math.min(pts.length - 2, Math.floor(f))
    const r = radii[k] + (radii[k + 1] - radii[k]) * (f - k)
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2
      const w = gn ? 1 + gn * (Math.sin(a * 3 + seed + i * 0.7 * fq) * 0.6 + Math.sin(a * 5 - seed * 1.3 + i * 0.37 * fq) * 0.4) : 1
      const ca = Math.cos(a) * r * w * sq[0], sa = Math.sin(a) * r * w * sq[1]
      pos.push(c.x + _nrm.x * ca + _bin.x * sa, c.y + _nrm.y * ca + _bin.y * sa, c.z + _nrm.z * ca + _bin.z * sa)
    }
  }
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j, b = i * seg + ((j + 1) % seg), c = a + seg, d = b + seg
      idx.push(a, c, b, b, c, d)
    }
  const base = pos.length / 3
  if (o.capEnd) {
    const e = curve.getPoint(1)
    curve.getTangent(1, _t)
    const rEnd = radii[radii.length - 1]
    pos.push(e.x + _t.x * rEnd * 0.6, e.y + _t.y * rEnd * 0.6, e.z + _t.z * rEnd * 0.6)
    const last = (n - 1) * seg
    for (let j = 0; j < seg; j++) idx.push(last + j, base, last + ((j + 1) % seg))
  }
  if (o.capStart) {
    const s = curve.getPoint(0)
    const tip = pos.length / 3
    pos.push(s.x, s.y, s.z)
    for (let j = 0; j < seg; j++) idx.push(j, (j + 1) % seg, tip)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ---------------------------------------------------------------------------------------------------------
// Colour helpers (linear space, like THREE.Color)

export const C = (hex: string) => new THREE.Color(hex)
/** out = lerp(a, b, t) with t clamped */
export const mixInto = (out: THREE.Color, a: THREE.Color, b: THREE.Color, t: number) => out.copy(a).lerp(b, Math.min(1, Math.max(0, t)))
/** Vertical gradient from `bottom` (y0) to `top` (y1). */
export const vgrad = (bottom: string, top: string, y0: number, y1: number): ColorFn => {
  const a = C(bottom), b = C(top)
  return (p, _n, out) => {
    mixInto(out, a, b, (p.y - y0) / (y1 - y0 || 1))
  }
}
/** A colour darkened on faces turned down (cheap ambient occlusion for blobs). */
export const shaded = (hex: string, under = 0.55): ColorFn => {
  const a = C(hex)
  return (_p, n, out) => {
    out.copy(a).multiplyScalar(n.y < 0 ? 1 - (1 - under) * -n.y : 1)
  }
}
/** Deterministic random generator. */
export function rand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** A hex colour scaled by k (variation). */
export function shade(hex: string, k: number) {
  return '#' + _c.set(hex).multiplyScalar(k).getHexString()
}
/** Cheap smooth pseudo-noise in [-1, 1] for colour patterns on props (moss patches, bark plates). */
export const pnoise = (x: number, y: number, z: number) => Math.sin(x * 1.7 + Math.sin(z * 1.3)) * Math.cos(y * 1.1 + Math.sin(x * 0.9)) * 0.7 + Math.sin(z * 2.3 + y * 0.7) * 0.3

/** Transform a normal by the matrix (for colour fns that need world-ish normals). */
export const normalOf = (m: THREE.Matrix4, n: THREE.Vector3) => n.applyMatrix3(_nm.getNormalMatrix(m)).normalize()
