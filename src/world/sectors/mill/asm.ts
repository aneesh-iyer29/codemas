/**
 * A small assembler for the mill sector's vertex-coloured props and landmarks: like scatter's buildProp, but
 * with a transform stack (sub-assemblies can be placed, turned and reused), per-part colour jitter or colour
 * functions, and three outputs: snowy solid (gathers snow on top), bare solid (no snow: ice, interiors, hay
 * under a roof) and glow (unlit HDR: windows, lanterns).
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { roughen } from '../../materials'
import { rng } from '../../shape'
import type { Prop } from '../scatter'

export type V3 = [number, number, number]
export type Col = THREE.ColorRepresentation
/** Per-vertex colour from the vertex position (in the part's assembled frame) and normal. */
export type ColorFn = (p: THREE.Vector3, n: THREE.Vector3, out: THREE.Color) => void
export type PartOpts = { pos?: V3; rot?: V3 | number; scale?: number | V3; glow?: boolean; intensity?: number; bare?: boolean; jitter?: number }

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _n = new THREE.Vector3()
const _c = new THREE.Color()

/** Matrix from position, rotation (yaw number or [x, y, z] in YXZ order: roll, pitch, then yaw) and scale. */
export function compose(pos: V3 = [0, 0, 0], rot: V3 | number = 0, scale: number | V3 = 1, out = new THREE.Matrix4()) {
  const r = typeof rot === 'number' ? ([0, rot, 0] as V3) : rot
  _e.set(r[0], r[1], r[2], 'YXZ')
  _q.setFromEuler(_e)
  if (typeof scale === 'number') _s.set(scale, scale, scale)
  else _s.set(scale[0], scale[1], scale[2])
  return out.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s)
}

// shared unit primitives (cloned per part)
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new Map<string, THREE.BufferGeometry>(),
  cyl: new Map<string, THREE.BufferGeometry>(),
  cone: new Map<number, THREE.BufferGeometry>(),
}
const ballGeo = (w: number, h: number) => {
  const k = `${w},${h}`
  let g = G.ball.get(k)
  if (!g) G.ball.set(k, (g = new THREE.SphereGeometry(0.5, w, h)))
  return g
}
const cylGeo = (rt: number, seg: number, open = false) => {
  const k = `${rt.toFixed(3)},${seg},${open}`
  let g = G.cyl.get(k)
  if (!g) G.cyl.set(k, (g = new THREE.CylinderGeometry(rt, 1, 1, seg, 1, open)))
  return g
}
const coneGeo = (seg: number) => {
  let g = G.cone.get(seg)
  if (!g) G.cone.set(seg, (g = new THREE.ConeGeometry(1, 1, seg)))
  return g
}

export type Built = { prop: Prop; bare: Prop }

export class Asm {
  private solids: THREE.BufferGeometry[] = []
  private bares: THREE.BufferGeometry[] = []
  private glows: THREE.BufferGeometry[] = []
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()]
  readonly rand: () => number

  constructor(seed = 1) {
    this.rand = rng(seed)
  }

  /** Enter a local frame until pop(). */
  push(pos: V3 = [0, 0, 0], rot: V3 | number = 0, scale: number | V3 = 1) {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(compose(pos, rot, scale)))
    return this
  }
  pop() {
    if (this.stack.length > 1) this.stack.pop()
    return this
  }
  /** Run fn inside a local frame. */
  at(pos: V3, rot: V3 | number, fn: () => void, scale: number | V3 = 1) {
    this.push(pos, rot, scale)
    fn()
    this.pop()
    return this
  }
  /** Random in [a, b). */
  r(a = 0, b = 1) {
    return a + (b - a) * this.rand()
  }

  /** Add a geometry with a flat colour (optionally jittered) or a per-vertex colour function. */
  add(geo: THREE.BufferGeometry, color: Col | ColorFn, o: PartOpts = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone()
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    if (!g.attributes.normal) g.computeVertexNormals()
    g.applyMatrix4(this.stack[this.stack.length - 1].clone().multiply(compose(o.pos, o.rot ?? 0, o.scale ?? 1, _m)))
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
      if (o.jitter) _c.multiplyScalar(1 + (this.rand() * 2 - 1) * o.jitter)
      for (let i = 0; i < n; i++) {
        col[i * 3] = _c.r * mul
        col[i * 3 + 1] = _c.g * mul
        col[i * 3 + 2] = _c.b * mul
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.clearGroups()
    ;(o.glow ? this.glows : o.bare ? this.bares : this.solids).push(g)
    return this
  }

  /** Add a ready-made non-indexed geometry that carries its own colours (position, normal and color only). */
  raw(geo: THREE.BufferGeometry, o: { bare?: boolean; glow?: boolean } = {}) {
    const g = geo.clone()
    g.applyMatrix4(this.stack[this.stack.length - 1])
    ;(o.glow ? this.glows : o.bare ? this.bares : this.solids).push(g)
    return this
  }

  /** A box w × h × d whose base sits at pos (y = bottom). */
  box(w: number, h: number, d: number, color: Col | ColorFn, o: PartOpts = {}) {
    const p = o.pos ?? [0, 0, 0]
    this.push(p, o.rot ?? 0)
    this.add(G.box, color, { ...o, pos: [0, h / 2, 0], rot: 0, scale: [w, h, d] })
    return this.pop()
  }
  /** A box centred at pos. */
  cbox(w: number, h: number, d: number, color: Col | ColorFn, o: PartOpts = {}) {
    return this.add(G.box, color, { ...o, scale: [w, h, d] })
  }
  /** A cylinder (radius top/bottom, height) standing on pos. */
  cyl(rTop: number, rBot: number, h: number, seg: number, color: Col | ColorFn, o: PartOpts & { open?: boolean } = {}) {
    const p = o.pos ?? [0, 0, 0]
    this.push(p, o.rot ?? 0)
    this.add(cylGeo(rTop / Math.max(rBot, 1e-4), seg, o.open), color, { ...o, pos: [0, h / 2, 0], rot: 0, scale: [rBot, h, rBot] })
    return this.pop()
  }
  /** A cylinder centred at pos, its axis along local Y (rotate it with rot). */
  ccyl(r: number, h: number, seg: number, color: Col | ColorFn, o: PartOpts = {}) {
    return this.add(cylGeo(1, seg), color, { ...o, scale: [r, h, r] })
  }
  /** A cone standing on pos. */
  cone(r: number, h: number, seg: number, color: Col | ColorFn, o: PartOpts = {}) {
    const p = o.pos ?? [0, 0, 0]
    this.push(p, o.rot ?? 0)
    this.add(coneGeo(seg), color, { ...o, pos: [0, h / 2, 0], rot: 0, scale: [r, h, r] })
    return this.pop()
  }
  /** An ellipsoid of size sx × sy × sz centred at pos. */
  ball(sx: number, sy: number, sz: number, color: Col | ColorFn, o: PartOpts & { w?: number; h?: number } = {}) {
    return this.add(ballGeo(o.w ?? 8, o.h ?? 6), color, { ...o, scale: [sx, sy, sz] })
  }
  /** A box beam from a to b (thickness t, or [t, depth]), e.g. timber framing, branches as boxes. */
  beam(a: V3, b: V3, t: number | [number, number], color: Col | ColorFn, o: PartOpts = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = d.length()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ')
    const [tw, td] = typeof t === 'number' ? [t, t] : t
    return this.add(G.box, color, { ...o, pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], rot: [e.x, e.y, e.z], scale: [tw, len, td] })
  }
  /** A round limb from a to b (radius ra at a, rb at b), for trunks and branches. */
  limb(a: V3, b: V3, ra: number, rb: number, seg: number, color: Col | ColorFn, o: PartOpts = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = d.length()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ')
    return this.add(cylGeo(rb / Math.max(ra, 1e-4), seg), color, { ...o, pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], rot: [e.x, e.y, e.z], scale: [ra, len, ra] })
  }
  /** A lumpy blob (roughened icosphere) of size sx × sy × sz: bushes, stones, snow drifts, hay. */
  blob(sx: number, sy: number, sz: number, color: Col | ColorFn, o: PartOpts & { detail?: number; rough?: number; seed?: number } = {}) {
    const g = roughen(new THREE.IcosahedronGeometry(0.5, o.detail ?? 1), o.rough ?? 0.08, 3.1, o.seed ?? Math.floor(this.rand() * 100))
    return this.add(g, color, { ...o, scale: [sx, sy, sz] })
  }

  /** Merge everything added so far. */
  build(): Built {
    const merge = (list: THREE.BufferGeometry[]) => {
      if (!list.length) return null
      const g = mergeGeometries(list, false)
      if (!g) throw new Error('mill asm: could not merge parts')
      g.computeBoundingSphere()
      return g
    }
    return { prop: { solid: merge(this.solids), glow: merge(this.glows) }, bare: { solid: merge(this.bares), glow: null } }
  }
  /** Merge everything into one Prop, folding the bare parts in with the snowy ones. */
  prop(): Prop {
    const b = this.build()
    if (!b.bare.solid) return b.prop
    if (!b.prop.solid) return { solid: b.bare.solid, glow: b.prop.glow }
    const g = mergeGeometries([b.prop.solid, b.bare.solid], false)
    g.computeBoundingSphere()
    return { solid: g, glow: b.prop.glow }
  }
}

/** Vertical gradient colour: `lo` at y ≤ y0 to `hi` at y ≥ y1. */
export function vgrad(lo: Col, hi: Col, y0: number, y1: number): ColorFn {
  const a = new THREE.Color(lo), b = new THREE.Color(hi)
  return (p, _n, out) => {
    const t = Math.min(1, Math.max(0, (p.y - y0) / (y1 - y0)))
    out.copy(a).lerp(b, t)
  }
}
