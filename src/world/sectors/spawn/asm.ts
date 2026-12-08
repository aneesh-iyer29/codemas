/**
 * A small assembler for Hollyberry Village's vertex-coloured props: like scatter's buildProp, with a transform
 * stack (sub-assemblies can be placed, turned and reused) and three outputs — snowy solid (gathers snow on its
 * upward faces), bare solid (critters, awnings, interiors: no snow) and glow (unlit HDR: windows, bulbs, lanterns).
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Prop } from '../scatter'

export type V3 = [number, number, number]
export type Col = THREE.ColorRepresentation
export type Layer = 'snow' | 'bare' | 'glow'
export type Built = { snow: THREE.BufferGeometry | null; bare: THREE.BufferGeometry | null; glow: THREE.BufferGeometry | null }

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _c = new THREE.Color()

/** Euler order YXZ: tilt in the local frame first, then yaw. A number is a yaw. */
function compose(pos: V3 = [0, 0, 0], rot: V3 | number = 0, scale: number | V3 = 1, out = new THREE.Matrix4()) {
  const r = typeof rot === 'number' ? ([0, rot, 0] as V3) : rot
  _e.set(r[0], r[1], r[2], 'YXZ')
  _q.setFromEuler(_e)
  _s.set(...(typeof scale === 'number' ? ([scale, scale, scale] as V3) : scale))
  return out.compose(_p.set(...pos), _q, _s)
}

// ---------------------------------------------------------------------------------------------------------
// cached unit geometries (non-indexed, position + normal)

const cache = new Map<string, THREE.BufferGeometry>()
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = cache.get(key)
  if (!g) {
    g = make()
    if (g.index) g = g.toNonIndexed()
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    cache.set(key, g)
  }
  return g
}
export const G = {
  box: () => cached('box', () => new THREE.BoxGeometry(1, 1, 1)),
  /** cylinder of radius 1 (bottom) / ratio (top), height 1, centred */
  cyl: (ratio: number, seg: number, open = false) => cached(`cyl${ratio.toFixed(3)}:${seg}:${open}`, () => new THREE.CylinderGeometry(ratio, 1, 1, seg, 1, open)),
  cone: (seg: number) => cached(`cone${seg}`, () => new THREE.ConeGeometry(1, 1, seg, 1)),
  sph: (w: number, h: number) => cached(`sph${w}:${h}`, () => new THREE.SphereGeometry(1, w, h)),
  /** upper half sphere (a dome / snow cap) */
  dome: (w: number, h: number) => cached(`dome${w}:${h}`, () => new THREE.SphereGeometry(1, w, h, 0, Math.PI * 2, 0, Math.PI / 2)),
  ico: (d: number) => cached(`ico${d}`, () => new THREE.IcosahedronGeometry(1, d)),
  /** an octahedron (8 faces): the cheapest lump for small snowballs, berries and puffs */
  oct: () => cached('oct', () => new THREE.OctahedronGeometry(1, 0)),
  torus: (R: number, r: number, rs: number, ts: number, arc: number) => cached(`tor${R}:${r}:${rs}:${ts}:${arc.toFixed(3)}`, () => new THREE.TorusGeometry(R, r, rs, ts, arc)),
  /** triangular prism: a gable. Base 1 wide (x), 1 tall (apex at y = 1), 1 deep (z), base centred on the origin */
  prism: () =>
    cached('prism', () => {
      const s = new THREE.Shape()
      s.moveTo(-0.5, 0)
      s.lineTo(0.5, 0)
      s.lineTo(0, 1)
      s.closePath()
      return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5)
    }),
  /** a flat quad facing +Z, 1 × 1 */
  plane: () => cached('plane', () => new THREE.PlaneGeometry(1, 1)),
  /** a disc facing +Y */
  disc: (seg: number) => cached(`disc${seg}`, () => new THREE.CircleGeometry(1, seg).rotateX(-Math.PI / 2)),
  /** half a disc in the xy plane facing +Z, radius 1, flat side down (arched window tops, fanlights) */
  semi: () => cached('semi', () => new THREE.CircleGeometry(1, 8, 0, Math.PI)),
  /** a slice of an open cone (apex up, base radius 1 at y = 0, apex at y = 1), `arc` radians wide */
  wedge: (arc: number, seg = 3) => cached(`wedge${arc.toFixed(3)}:${seg}`, () => new THREE.ConeGeometry(1, 1, seg, 1, true, 0, arc).translate(0, 0.5, 0)),
}

// ---------------------------------------------------------------------------------------------------------

export class Asm {
  private parts: Record<Layer, THREE.BufferGeometry[]> = { snow: [], bare: [], glow: [] }
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()]

  push(pos: V3 = [0, 0, 0], rot: V3 | number = 0, scale: number | V3 = 1) {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(compose(pos, rot, scale)))
    return this
  }
  pop() {
    if (this.stack.length > 1) this.stack.pop()
    return this
  }
  /** run fn inside a local frame */
  at(pos: V3, rot: V3 | number, fn: () => void, scale: number | V3 = 1) {
    this.push(pos, rot, scale)
    fn()
    return this.pop()
  }

  /** add a unit geometry, scaled/turned/placed, in one colour (glow colours are multiplied by `k`) */
  add(layer: Layer, geo: THREE.BufferGeometry, color: Col, pos: V3 = [0, 0, 0], rot: V3 | number = 0, scale: number | V3 = 1, k = 2.2) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone()
    for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal') g.deleteAttribute(key)
    if (!g.attributes.normal) g.computeVertexNormals()
    g.applyMatrix4(compose(pos, rot, scale, _m))
    g.applyMatrix4(this.stack[this.stack.length - 1])
    const n = g.attributes.position.count
    _c.set(color)
    if (layer === 'glow') _c.multiplyScalar(k)
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      col[i * 3] = _c.r
      col[i * 3 + 1] = _c.g
      col[i * 3 + 2] = _c.b
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    this.parts[layer].push(g)
    return this
  }

  /** a box centred at pos (w × h × d) */
  box(layer: Layer, color: Col, pos: V3, size: V3, rot: V3 | number = 0, k?: number) {
    return this.add(layer, G.box(), color, pos, rot, size, k)
  }
  /** a box standing on pos (its base centre) */
  post(layer: Layer, color: Col, pos: V3, size: V3, rot: V3 | number = 0, k?: number) {
    this.push(pos, rot)
    this.add(layer, G.box(), color, [0, size[1] / 2, 0], 0, size, k)
    return this.pop()
  }
  /** a cylinder centred at pos: bottom radius rb, top radius rt, height h */
  cyl(layer: Layer, color: Col, pos: V3, rt: number, rb: number, h: number, seg = 8, rot: V3 | number = 0, k?: number) {
    return this.add(layer, G.cyl(rb > 0 ? rt / rb : 1, seg), color, pos, rot, [rb, h, rb], k)
  }
  /** a cone standing with its base centred at pos[1] - h/2 (centred at pos) */
  cone(layer: Layer, color: Col, pos: V3, r: number, h: number, seg = 8, rot: V3 | number = 0, k?: number) {
    return this.add(layer, G.cone(seg), color, pos, rot, [r, h, r], k)
  }
  /** a (possibly squashed) sphere */
  sph(layer: Layer, color: Col, pos: V3, r: number | V3, seg: [number, number] = [8, 6], rot: V3 | number = 0, k?: number) {
    return this.add(layer, G.sph(seg[0], seg[1]), color, pos, rot, r, k)
  }
  /** a low-poly blob (icosahedron) */
  blob(layer: Layer, color: Col, pos: V3, r: number | V3, detail = 0, rot: V3 | number = 0, k?: number) {
    return this.add(layer, G.ico(detail), color, pos, rot, r, k)
  }
  /** an 8-faced lump (octahedron, its points `r` from the centre) */
  lump(layer: Layer, color: Col, pos: V3, r: number | V3, rot: V3 | number = 0, k?: number) {
    return this.add(layer, G.oct(), color, pos, rot, r, k)
  }
  dome(layer: Layer, color: Col, pos: V3, r: number | V3, seg: [number, number] = [10, 4], rot: V3 | number = 0) {
    return this.add(layer, G.dome(seg[0], seg[1]), color, pos, rot, r)
  }
  torus(layer: Layer, color: Col, pos: V3, R: number, r: number, rot: V3 | number = 0, seg: [number, number] = [5, 14], arc = Math.PI * 2, k?: number) {
    return this.add(layer, G.torus(1, r / R, seg[0], seg[1], arc), color, pos, rot, R, k)
  }
  /** a cylinder from a to b (logs, rails, poles, ropes) */
  beam(layer: Layer, color: Col, a: V3, b: V3, r: number, seg = 6, k?: number) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = d.length()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ')
    return this.add(layer, G.cyl(1, seg), color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [e.x, e.y, e.z], [r, len, r], k)
  }
  /** a square-section bar from a to b (planks, rails, timbers), w wide and h thick */
  bar(layer: Layer, color: Col, a: V3, b: V3, w: number, h: number, k?: number) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
    const len = Math.hypot(dx, dy, dz)
    const yaw = Math.atan2(dx, dz)
    const pitch = -Math.asin(dy / Math.max(len, 1e-6))
    return this.box(layer, color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [w, h, len], [pitch, yaw, 0], k)
  }
  /** a gable triangle (prism) with its base centred at pos: w wide (x), h tall, d deep (z) */
  gable(layer: Layer, color: Col, pos: V3, w: number, h: number, d: number, rot: V3 | number = 0) {
    return this.add(layer, G.prism(), color, pos, rot, [w, h, d])
  }
  /** a flat quad facing +Z (rotate to face elsewhere) */
  quad(layer: Layer, color: Col, pos: V3, w: number, h: number, rot: V3 | number = 0, k?: number) {
    return this.add(layer, G.plane(), color, pos, rot, [w, h, 1], k)
  }
  /** a flat disc facing up */
  disc(layer: Layer, color: Col, pos: V3, r: number | V3, seg = 12, rot: V3 | number = 0, k?: number) {
    return this.add(layer, G.disc(seg), color, pos, rot, typeof r === 'number' ? [r, 1, r] : r, k)
  }

  /**
   * A gable roof whose ridge runs along x: eaves at height y over a w × d footprint, pitch in radians.
   * Two coloured slabs, a thick snow blanket on each, the ridge cap and (optionally) the gable ends in `wall`.
   */
  roof(o: { w: number; d: number; y: number; pitch: number; over?: number; color: Col; wall?: Col; snow?: Col; thick?: number; snowK?: number }) {
    const over = o.over ?? 0.45
    const half = o.d / 2 + over
    const tan = Math.tan(o.pitch), cos = Math.cos(o.pitch)
    const rise = (o.d / 2) * tan
    const slope = half / cos
    const t = o.thick ?? 0.24
    const snow = o.snow ?? '#f5f7fb'
    const sk = o.snowK ?? 1
    for (const s of [1, -1]) {
      // the slab's underside rests on the wall top at z = ±d/2 and runs out over the eaves
      this.push([0, o.y + ((o.d / 2 - over) / 2) * tan + t / 2 / cos, (s * half) / 2], [s * o.pitch, 0, 0])
      this.box('snow', o.color, [0, 0, 0], [o.w + over * 2, t, slope + 0.05])
      this.box('snow', snow, [0, t / 2 + 0.11 * sk, -s * 0.06], [o.w + over * 2 - 0.1, 0.22 * sk, slope - 0.1])
      this.pop()
    }
    // ridge cap: a rounded bead of snow
    this.cyl('snow', snow, [0, o.y + rise + t / cos + 0.12 * sk, 0], 0.2 * sk, 0.2 * sk, o.w + over * 2 - 0.1, 6, [0, 0, Math.PI / 2])
    // the attic between the gables
    if (o.wall) this.gable('snow', o.wall, [0, o.y - 0.01, 0], o.d, rise, o.w, Math.PI / 2)
    return rise
  }

  get empty() {
    return !this.parts.snow.length && !this.parts.bare.length && !this.parts.glow.length
  }

  build(): Built {
    const merge = (list: THREE.BufferGeometry[]) => {
      if (!list.length) return null
      const g = mergeGeometries(list, false)
      if (!g) throw new Error('spawn asm: could not merge parts')
      g.computeBoundingSphere()
      g.computeBoundingBox()
      return g
    }
    return { snow: merge(this.parts.snow), bare: merge(this.parts.bare), glow: merge(this.parts.glow) }
  }
}

/** The snowy solid + glow of a built thing, as a scatter Prop. */
export const snowProp = (b: Built): Prop => ({ solid: b.snow, glow: b.glow })
/** The bare solid of a built thing, as a scatter Prop (no glow). */
export const bareProp = (b: Built): Prop => ({ solid: b.bare, glow: null })
/** Everything solid folded into one (snowy) geometry, plus the glow. */
export function foldProp(b: Built): Prop {
  if (!b.bare) return { solid: b.snow, glow: b.glow }
  if (!b.snow) return { solid: b.bare, glow: b.glow }
  const g = mergeGeometries([b.snow, b.bare], false)!
  g.computeBoundingSphere()
  return { solid: g, glow: b.glow }
}

/** Deterministic random in [0, 1) from a seed. */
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
