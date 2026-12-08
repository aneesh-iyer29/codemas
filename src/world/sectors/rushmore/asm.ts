/**
 * A tiny assembler for vertex-coloured props: like scatter's buildProp, but with a transform stack (so a
 * sub-assembly can be placed, rotated and reused), per-vertex colour functions (strata, bark plates, shading),
 * and three outputs: snowy solid, bare solid (no snow on top: blankets, interiors) and glow (unlit HDR).
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { roughen } from '../../materials'
import { rng } from '../../shape'
import type { Prop } from '../scatter'

export type V3 = [number, number, number]
export type Col = THREE.ColorRepresentation
/** Per-vertex colour: receives the vertex position (after the part's own transform) and its normal. */
export type ColorFn = (p: THREE.Vector3, n: THREE.Vector3, out: THREE.Color) => void

export type PartOpts = { pos?: V3; rot?: V3; scale?: number | V3; glow?: boolean; intensity?: number; bare?: boolean }

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _n = new THREE.Vector3()
const _c = new THREE.Color()

/** Rotations use Euler order YXZ: tilt (x) in the local frame first, then yaw (y) — no roll for planks. */
function compose(pos: V3 = [0, 0, 0], rot: V3 | number = 0, scale: number | V3 = 1, out = new THREE.Matrix4()) {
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

  /** Enter a local frame (position, yaw or [x, y, z] rotation, scale) until pop(). */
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
    this.pop()
    return this
  }

  /** Add a geometry with a flat colour or a per-vertex colour function. */
  add(geo: THREE.BufferGeometry, color: Col | ColorFn, o: PartOpts = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone()
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    if (!g.attributes.normal) g.computeVertexNormals()
    const local = compose(o.pos, o.rot ?? 0, o.scale ?? 1, _m)
    g.applyMatrix4(local)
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
    g.applyMatrix4(this.stack[this.stack.length - 1])
    g = g.index ? g.toNonIndexed() : g
    ;(o.glow ? this.glows : o.bare ? this.bares : this.solids).push(g)
    return this
  }

  /** A box centred at pos. */
  box(w: number, h: number, d: number, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, o: PartOpts = {}) {
    return this.add(unitBox(), color, { ...o, pos, rot: typeof rot === 'number' ? [0, rot, 0] : rot, scale: [w, h, d] })
  }
  /** A box standing on y = pos[1] (its base), centred in x/z. */
  post(w: number, h: number, d: number, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, o: PartOpts = {}) {
    this.push(pos, rot)
    this.box(w, h, d, color, [0, h / 2, 0], 0, o)
    return this.pop()
  }
  /** A cylinder (radius top/bottom) centred at pos, axis along local y. */
  cyl(rt: number, rb: number, h: number, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, seg = 8, o: PartOpts = {}) {
    return this.add(cylGeo(rt / Math.max(rb, 1e-4), seg), color, { ...o, pos, rot: typeof rot === 'number' ? [0, rot, 0] : rot, scale: [rb, h, rb] })
  }
  /** A cylinder between two points (beams, braces, logs, ropes). */
  beam(a: V3, b: V3, r: number, color: Col | ColorFn, seg = 6, o: PartOpts = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = d.length()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ')
    return this.cyl(r, r, len, color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [e.x, e.y, e.z], seg, o)
  }
  /** A square-section beam between two points (planks, rails, timbers). */
  bar(a: V3, b: V3, w: number, h: number, color: Col | ColorFn, o: PartOpts = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = d.length()
    const yaw = Math.atan2(d.x, d.z)
    const pitch = -Math.asin(d.y / Math.max(len, 1e-6))
    return this.box(w, h, len, color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [pitch, yaw, 0], o)
  }
  cone(r: number, h: number, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, seg = 8, o: PartOpts = {}) {
    return this.add(coneGeo(seg), color, { ...o, pos, rot: typeof rot === 'number' ? [0, rot, 0] : rot, scale: [r, h, r] })
  }
  /** An icosphere blob (scale may be per-axis). */
  blob(r: number | V3, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, detail = 1, o: PartOpts = {}) {
    return this.add(icoGeo(detail), color, { ...o, pos, rot: typeof rot === 'number' ? [0, rot, 0] : rot, scale: r })
  }
  /** A roughened rock (cached by seed). */
  rock(scale: number | V3, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, seed = 1, detail = 1, o: PartOpts = {}) {
    return this.add(rockGeo(seed, detail), color, { ...o, pos, rot: typeof rot === 'number' ? [0, rot, 0] : rot, scale })
  }
  torus(R: number, r: number, arc: number, color: Col | ColorFn, pos: V3 = [0, 0, 0], rot: V3 | number = 0, seg: [number, number] = [6, 12], o: PartOpts = {}) {
    return this.add(new THREE.TorusGeometry(R, r, seg[0], seg[1], arc), color, { ...o, pos, rot: typeof rot === 'number' ? [0, rot, 0] : rot })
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

// ---------------------------------------------------------------------------------------------------------
// Cached unit geometries

let _box: THREE.BufferGeometry | null = null
export const unitBox = () => (_box ??= new THREE.BoxGeometry(1, 1, 1).toNonIndexed())
const _cyl = new Map<string, THREE.BufferGeometry>()
export function cylGeo(ratio: number, seg: number) {
  const k = `${ratio.toFixed(3)}:${seg}`
  let g = _cyl.get(k)
  if (!g) _cyl.set(k, (g = new THREE.CylinderGeometry(ratio, 1, 1, seg, 1).toNonIndexed()))
  return g
}
const _cone = new Map<number, THREE.BufferGeometry>()
export function coneGeo(seg: number) {
  let g = _cone.get(seg)
  if (!g) _cone.set(seg, (g = new THREE.ConeGeometry(1, 1, seg, 1).toNonIndexed()))
  return g
}
const _ico = new Map<number, THREE.BufferGeometry>()
export function icoGeo(detail: number) {
  let g = _ico.get(detail)
  if (!g) _ico.set(detail, (g = new THREE.IcosahedronGeometry(1, detail))) // polyhedra are already non-indexed
  return g
}
const _rock = new Map<string, THREE.BufferGeometry>()
/** A unit-ish roughened icosphere, deterministic per seed. */
export function rockGeo(seed: number, detail = 1) {
  const k = `${seed}:${detail}`
  let g = _rock.get(k)
  if (!g) {
    g = roughen(new THREE.IcosahedronGeometry(1, detail), 0.16, 1.9, seed * 1.7).toNonIndexed()
    g.computeVertexNormals()
    _rock.set(k, g)
  }
  return g
}

// ---------------------------------------------------------------------------------------------------------
// Colour helpers (all in linear space, like THREE.Color)

export const C = (hex: string) => new THREE.Color(hex)
const _a = new THREE.Color()
/** out = lerp(a, b, t) */
export const mixInto = (out: THREE.Color, a: THREE.Color, b: THREE.Color, t: number) => out.copy(a).lerp(b, Math.min(1, Math.max(0, t)))
/** A colour function: vertical gradient from `bottom` (y0) to `top` (y1). */
export const vgrad = (bottom: string, top: string, y0: number, y1: number): ColorFn => {
  const a = C(bottom), b = C(top)
  return (p, _n, out) => {
    mixInto(out, a, b, (p.y - y0) / (y1 - y0 || 1))
  }
}
/** Horizontal strata bands of granite: base colour with darker/lighter layers by height. */
export const strata = (base: string, dark: string, light: string, freq = 1.6, seed = 0): ColorFn => {
  const a = C(base), d = C(dark), l = C(light)
  return (p, n, out) => {
    const s = Math.sin(p.y * freq + seed) + 0.5 * Math.sin(p.y * freq * 2.3 + seed * 2 + p.x * 0.3)
    out.copy(a)
    if (s > 0.9) out.lerp(d, 0.55)
    else if (s < -0.9) out.lerp(l, 0.45)
    // shadowed undersides read a touch darker (a hint of ambient occlusion)
    if (n.y < -0.3) out.lerp(d, 0.3)
  }
}
/** Deterministic random in [0, 1) from a seed; returns a generator. */
export const rand = rng

/** A colour tinted by a factor (for variation). */
export function shade(hex: string, k: number) {
  return _a.set(hex).multiplyScalar(k).getHex()
}
