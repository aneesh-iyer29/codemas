/**
 * The Centre's geometry kit. Everything in the clearing is static except a few animated things, so instead of
 * one draw call per prop type we bake every part straight into WORLD space and merge it into a handful of big
 * vertex-coloured geometries, one per material "layer":
 *   snow  lit, gathers snow on upward faces (propMaterial)      bare  lit, no snow (awnings, wares, signs)
 *   glow  unlit HDR (lamps, windows, stars)                     tw    unlit HDR that twinkles (string lights)
 *   ice   glassy ice with a cool rim glow (sculptures, ice gates)
 *   dsnow / dbare  small clutter (presents, wares, crates, berries, bollards): drawn like snow / bare but they
 *                  cast no shadow and are hidden when the camera is far from the clearing (Center.tsx)
 * Anything baked inside `b.detail(() => …)` goes to the clutter layers. A Bake built with `chunks > 1` splits
 * its big solid layers into angular slices round the tree so views looking out of the clearing cull the half
 * behind them. A Bake has a transform stack, so a prop is modelled in its own frame (y = 0 on the ground, +Z
 * toward the tree, +X clockwise) and placed with push()/pop().
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { groundHeight, rng } from '../../shape'
import { drawnGround } from '../../groundGrid'

export type V3 = [number, number, number]
export type Col = THREE.ColorRepresentation
/** colour from a vertex's position in the part's own (unscaled) geometry frame */
export type ColFn = (x: number, y: number, z: number) => Col
export type Layer = 'snow' | 'bare' | 'glow' | 'tw' | 'ice' | 'dsnow' | 'dbare'
export const LAYERS: Layer[] = ['snow', 'bare', 'glow', 'tw', 'ice', 'dsnow', 'dbare']
/** layers drawn with a lit material (they receive shadows); of these only snow/bare/ice cast them */
export const SOLID_LAYERS: Layer[] = ['snow', 'bare', 'ice', 'dsnow', 'dbare']
export const DETAIL_LAYERS: Layer[] = ['dsnow', 'dbare']
/** layers that are split into angular chunks when a Bake asks for them */
const CHUNKED: Layer[] = ['snow', 'bare', 'dsnow', 'dbare']

export const DEG = Math.PI / 180
/** clock angle of a spoke (radians, clockwise from 12 o'clock = −Z) */
export const TH = (hour: number) => (hour / 12) * Math.PI * 2
/** world x/z at clock angle `a` (radians) and radius r */
export const at = (a: number, r: number) => ({ x: Math.sin(a) * r, z: -Math.cos(a) * r })
/** yaw that turns a prop's +Z toward the tree when it stands at clock angle `a` (its +X then points clockwise) */
export const faceIn = (a: number) => -a
/**
 * The height the paving is laid on at (x, z): the true ground, or the drawn ground where that stands higher. The drawn
 * ground (drawnGround, groundGrid.ts) is Ground.tsx's mesh of 4 m triangles, which cuts straight across groundHeight's
 * curves: round the ring path it stands up to ~16 cm above it between its vertices, and paving laid on groundHeight
 * alone let the snow show through there.
 */
export function pavingBase(x: number, z: number) {
  return Math.max(groundHeight(x, z), drawnGround(x, z))
}
/**
 * The ground a thing in the Centre is set on (before its sink): where it is paved, the paving's bed (pavingBase), so
 * whatever stands on the paving rises with it; on bare snow, the true ground.
 */
export const groundY = (x: number, z: number) => (pavedLift(x, z) > 0 ? pavingBase(x, z) : groundHeight(x, z))

/** the 6 o'clock spawn→tree sightline: nothing taller than 1 m inside it */
export const inSight = (x: number, z: number, pad = 0) => z > -pad && z < 104 + pad && Math.abs(x) < 10 + 0.12 * z + pad
/** how tall something may be at (x, z): nothing inside r 30, 3.5 m to r 70, 9 m beyond, 1 m in the sightline */
export function heightLimit(x: number, z: number) {
  const r = Math.hypot(x, z)
  if (r < 30) return 0
  if (inSight(x, z)) return 1
  return r < 70 ? 3.5 : 9
}

/** lowest ground (groundY) under a footprint (half-sizes hw × hd, turned by yaw) so wide props never hover on slopes */
export function footY(x: number, z: number, yaw: number, hw: number, hd: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  let y = groundY(x, z)
  for (const [u, v] of [[hw, hd], [-hw, hd], [hw, -hd], [-hw, -hd]]) y = Math.min(y, groundY(x + u * c + v * s, z - u * s + v * c))
  return y
}

// ---------------------------------------------------------------------------------------------------------
// base geometries (position + normal only, cached)

const cache = new Map<string, THREE.BufferGeometry>()
function clean(g: THREE.BufferGeometry) {
  for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a)
  if (!g.attributes.normal) g.computeVertexNormals()
  return g
}
const get = (key: string, make: () => THREE.BufferGeometry) => {
  let g = cache.get(key)
  if (!g) cache.set(key, (g = clean(make())))
  return g
}
export const G = {
  box: () => get('box', () => new THREE.BoxGeometry(1, 1, 1)),
  /** unit-height cylinder centred at its middle; `top` = top radius relative to the bottom; hseg rows (for bands) */
  cyl: (seg = 10, top = 1, open = false, hseg = 1) => get(`cyl${seg},${top},${open},${hseg}`, () => new THREE.CylinderGeometry(top, 1, 1, seg, hseg, open)),
  /** unit box with subdivisions (for stripes) */
  boxS: (sx = 1, sy = 1, sz = 1) => get(`box${sx},${sy},${sz}`, () => new THREE.BoxGeometry(1, 1, 1, sx, sy, sz)),
  sph: (w = 10, h = 7) => get(`sph${w},${h}`, () => new THREE.SphereGeometry(1, w, h)),
  /** upper half sphere, flat side down at y = 0 */
  dome: (w = 10, h = 4) => get(`dome${w},${h}`, () => new THREE.SphereGeometry(1, w, h, 0, Math.PI * 2, 0, Math.PI / 2)),
  /** unit cone, base at y = −0.5, tip at +0.5 */
  cone: (seg = 8) => get(`cone${seg}`, () => new THREE.ConeGeometry(1, 1, seg)),
  /** the same cone without its base disc (for caps whose underside is always hidden) */
  coneOpen: (seg = 8) => get(`coneo${seg}`, () => new THREE.ConeGeometry(1, 1, seg, 1, true)),
  oct: () => get('oct', () => new THREE.OctahedronGeometry(1, 0)),
  ico: (d = 0) => get(`ico${d}`, () => new THREE.IcosahedronGeometry(1, d)),
  dodec: () => get('dodec', () => new THREE.DodecahedronGeometry(1, 0)),
  torus: (R: number, tube: number, arc = Math.PI * 2, rs = 6, ts = 18) => get(`tor${R},${tube},${arc},${rs},${ts}`, () => new THREE.TorusGeometry(R, tube, rs, ts, arc)),
  /** a flat 5- or n-pointed star prism, lying in XY, thickness along Z */
  star: (points = 5, inner = 0.45, depth = 0.25) =>
    get(`star${points},${inner},${depth}`, () => {
      const sh = new THREE.Shape()
      for (let i = 0; i < points * 2; i++) {
        const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2
        const r = i % 2 ? inner : 1
        if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r)
        else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      sh.closePath()
      const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false })
      g.translate(0, 0, -depth / 2)
      return g
    }),
  /** a lathe (surface of revolution) from [radius, y] pairs */
  lathe: (key: string, pts: [number, number][], seg = 12) => get(`lathe:${key}`, () => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg)),
  /** a flat outline (x, y pairs, counter-clockwise) extruded `depth` along Z, centred on z = 0 */
  extrude: (key: string, pts: [number, number][], depth: number, curveSegments = 1) =>
    get(`ext:${key}`, () => {
      const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))
      const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments })
      g.translate(0, 0, -depth / 2)
      return g
    }),
  /**
   * A spherical cap (a smooth snow hill) of base radius `base` and height `h`, sitting on y = 0, built as a
   * polar grid so its rim is a clean circle: `rings` rings out from the summit, `seg` segments round.
   */
  cap: (base: number, h: number, rings = 14, seg = 48) =>
    get(`cap${base},${h},${rings},${seg}`, () => {
      const R = (base * base + h * h) / (2 * h)
      const pos: number[] = [0, h, 0]
      const idx: number[] = []
      for (let k = 1; k <= rings; k++) {
        const rho = (base * k) / rings
        const y = Math.sqrt(Math.max(0, R * R - rho * rho)) - (R - h)
        for (let i = 0; i < seg; i++) {
          const a = (i / seg) * Math.PI * 2
          pos.push(Math.cos(a) * rho, Math.max(0, y), Math.sin(a) * rho)
        }
      }
      for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i)
      for (let k = 1; k < rings; k++) {
        const a0 = 1 + (k - 1) * seg, b0 = 1 + k * seg
        for (let i = 0; i < seg; i++) {
          const j = (i + 1) % seg
          idx.push(a0 + i, a0 + j, b0 + i, a0 + j, b0 + j, b0 + i)
        }
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setIndex(idx)
      g.computeVertexNormals()
      return g
    }),
}

/** height of the cap built by G.cap(base, h) at horizontal distance rho from its axis (0 beyond the rim) */
export function capHeight(base: number, h: number, rho: number) {
  const R = (base * base + h * h) / (2 * h)
  return Math.max(0, Math.sqrt(Math.max(0, R * R - rho * rho)) - (R - h))
}

// ---------------------------------------------------------------------------------------------------------
// the baker

const _c = new THREE.Color()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _m = new THREE.Matrix4()

function compose(pos: V3 | undefined, rot: V3 | number | undefined, scale: number | V3 | undefined, out: THREE.Matrix4) {
  _p.set(pos?.[0] ?? 0, pos?.[1] ?? 0, pos?.[2] ?? 0)
  if (typeof rot === 'number') _e.set(0, rot, 0)
  else _e.set(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0)
  _q.setFromEuler(_e)
  if (scale === undefined || typeof scale === 'number') _s.setScalar(scale ?? 1)
  else _s.set(scale[0], scale[1], scale[2])
  return out.compose(_p, _q, _s)
}

/** each layer is one geometry, or several angular chunks of it */
export type Baked = Partial<Record<Layer, THREE.BufferGeometry[]>>

const DETAIL_OF: Partial<Record<Layer, Layer>> = { snow: 'dsnow', bare: 'dbare' }

export class Bake {
  private lists: Partial<Record<Layer, THREE.BufferGeometry[]>> = {}
  private stack: THREE.Matrix4[] = []
  private cur = new THREE.Matrix4()
  private rand: () => number
  private detailDepth = 0
  private chunks: number
  tris = 0
  /** `chunks` > 1 splits the snow/bare/clutter layers into that many angular slices round the tree */
  constructor(seed = 1, chunks = 1) {
    this.rand = rng(seed)
    this.chunks = chunks
  }
  /** bake everything `fn` adds as small clutter (no shadow, hidden from afar) */
  detail(fn: () => void) {
    this.detailDepth++
    try {
      fn()
    } finally {
      this.detailDepth--
    }
    return this
  }
  /** a deterministic random number 0..1 */
  r() {
    return this.rand()
  }
  /** enter a local frame (relative to the current one) */
  push(pos?: V3, rot?: V3 | number, scale?: number | V3) {
    this.stack.push(this.cur.clone())
    this.cur.multiply(compose(pos, rot, scale, new THREE.Matrix4()))
    return this
  }
  pop() {
    this.cur = this.stack.pop() ?? new THREE.Matrix4()
    return this
  }
  /**
   * A part: `geo` (in its own frame) coloured, then placed by pos/rot/scale inside the current frame. A colour
   * function is evaluated per FACE (at its centroid) so stripes and bands stay crisp.
   */
  add(layer: Layer, geo: THREE.BufferGeometry, color: Col | ColFn, pos?: V3, rot?: V3 | number, scale?: number | V3, glow = 2.2, phase?: number) {
    if (this.detailDepth > 0) layer = DETAIL_OF[layer] ?? layer
    const fn = typeof color === 'function'
    const src = fn && geo.index ? geo.toNonIndexed() : geo
    const p0 = src.attributes.position as THREE.BufferAttribute
    const n = p0.count
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', p0.clone())
    g.setAttribute('normal', (src.attributes.normal as THREE.BufferAttribute).clone())
    const col = new Float32Array(n * 3)
    const k = layer === 'glow' || layer === 'tw' ? glow : 1
    if (typeof color === 'function') {
      for (let i = 0; i + 2 < n; i += 3) {
        const cx = (p0.getX(i) + p0.getX(i + 1) + p0.getX(i + 2)) / 3
        const cy = (p0.getY(i) + p0.getY(i + 1) + p0.getY(i + 2)) / 3
        const cz = (p0.getZ(i) + p0.getZ(i + 1) + p0.getZ(i + 2)) / 3
        _c.set(color(cx, cy, cz))
        for (let v = i; v < i + 3; v++) {
          col[v * 3] = _c.r * k
          col[v * 3 + 1] = _c.g * k
          col[v * 3 + 2] = _c.b * k
        }
      }
    } else {
      _c.set(color)
      for (let i = 0; i < n; i++) {
        col[i * 3] = _c.r * k
        col[i * 3 + 1] = _c.g * k
        col[i * 3 + 2] = _c.b * k
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    if (layer === 'tw') g.setAttribute('phase', new THREE.BufferAttribute(new Float32Array(n).fill(phase ?? this.rand() * 100), 1))
    let idx: number[] | Uint16Array | Uint32Array
    if (src.index) idx = (src.index.array as Uint16Array | Uint32Array).slice()
    else idx = Array.from({ length: n }, (_, i) => i)
    const m = compose(pos, rot, scale, _m).premultiply(this.cur)
    if (m.determinant() < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
    g.setIndex(Array.from(idx))
    g.applyMatrix4(m)
    ;(this.lists[layer] ??= []).push(g)
    this.tris += idx.length / 3
    return this
  }

  // --- shorthands (all positions are part centres in the current frame) ---
  box(L: Layer, c: Col | ColFn, pos: V3, size: V3, rot?: V3 | number, glow?: number) {
    return this.add(L, G.box(), c, pos, rot, size, glow)
  }
  cyl(L: Layer, c: Col | ColFn, pos: V3, r: number, h: number, seg = 10, rot?: V3 | number, top = 1, glow?: number) {
    return this.add(L, G.cyl(seg, top), c, pos, rot, [r, h, r], glow)
  }
  sph(L: Layer, c: Col | ColFn, pos: V3, r: number | V3, seg = 10, rot?: V3 | number, glow?: number, phase?: number) {
    return this.add(L, G.sph(seg, Math.max(4, Math.round(seg * 0.7))), c, pos, rot, typeof r === 'number' ? [r, r, r] : r, glow, phase)
  }
  dome(L: Layer, c: Col | ColFn, pos: V3, r: number | V3, seg = 10, rot?: V3 | number) {
    return this.add(L, G.dome(seg, Math.max(3, Math.round(seg * 0.4))), c, pos, rot, typeof r === 'number' ? [r, r, r] : r)
  }
  cone(L: Layer, c: Col | ColFn, pos: V3, r: number, h: number, seg = 8, rot?: V3 | number, glow?: number) {
    return this.add(L, G.cone(seg), c, pos, rot, [r, h, r], glow)
  }
  tor(L: Layer, c: Col | ColFn, pos: V3, R: number, tube: number, rot?: V3 | number, arc = Math.PI * 2, rs = 6, ts = 18, glow?: number) {
    return this.add(L, G.torus(R, tube, arc, rs, ts), c, pos, rot, 1, glow)
  }
  /** a tube through points (Catmull-Rom), e.g. candy canes, ropes, garlands, arches */
  tube(L: Layer, c: Col | ColFn, pts: V3[], radius: number, seg = 24, rs = 6, closed = false) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), closed)
    return this.add(L, clean(new THREE.TubeGeometry(curve, seg, radius, rs, closed)), c)
  }
  /** a glowing point light-bulb (twinkles in the 'tw' layer) */
  bulb(c: Col, pos: V3, r = 0.07, glow = 2.6, L: Layer = 'tw') {
    return this.add(L, G.oct(), c, pos, undefined, r, glow)
  }

  /** merge each layer into one geometry (or one per angular chunk round the tree) */
  build(): Baked {
    const out: Baked = {}
    const merge = (list: THREE.BufferGeometry[], L: Layer) => {
      const g = mergeGeometries(list, false)
      if (!g) throw new Error(`centre: could not merge layer ${L}`)
      // glow and twinkle colours are pre-multiplied above 1 for the bloom, so only the plain layers go to bytes
      if (L !== 'glow' && L !== 'tw') compactColors(g)
      g.computeBoundingSphere()
      g.computeBoundingBox()
      return g
    }
    for (const L of LAYERS) {
      const list = this.lists[L]
      if (!list?.length) continue
      const n = CHUNKED.includes(L) ? this.chunks : 1
      if (n <= 1) {
        out[L] = [merge(list, L)]
        continue
      }
      // slices start half a slice clockwise of 12 o'clock so their seams fall between walkways
      const buckets: THREE.BufferGeometry[][] = Array.from({ length: n }, () => [])
      for (const g of list) {
        if (!g.boundingBox) g.computeBoundingBox()
        const bb = g.boundingBox!
        const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2
        let a = Math.atan2(cx, -cz) / (Math.PI * 2) + 0.5 / n
        a -= Math.floor(a)
        buckets[Math.min(n - 1, Math.floor(a * n))].push(g)
      }
      out[L] = buckets.filter((b) => b.length).map((b) => merge(b, L))
    }
    this.lists = {}
    return out
  }
}

// ---------------------------------------------------------------------------------------------------------
// colour helpers

/** horizontal bands along the part's local y (period in local units) */
export const bandsY = (a: Col, b: Col, period: number, offset = 0): ColFn => (_x, y) => (Math.floor((y + offset + 1000) / period) % 2 ? b : a)
/** a candy-cane spiral around the local y axis */
export const spiralY = (a: Col, b: Col, period: number, turns = 1): ColFn => (x, y, z) => {
  const t = (y / period + (Math.atan2(z, x) / (Math.PI * 2)) * turns + 1000) % 1
  return t < 0.5 ? a : b
}
/** stripes around the axis (vertical stripes on a cone/cylinder, like a carousel canopy) */
export const sectorsY = (a: Col, b: Col, n: number): ColFn => (x, _y, z) => (Math.floor(((Math.atan2(z, x) / (Math.PI * 2)) * n + n) % n) % 2 ? b : a)
/** stripes along local x (awnings) */
export const stripesX = (a: Col, b: Col, period: number): ColFn => (x) => (Math.floor((x + 1000) / period) % 2 ? b : a)

export function mix(a: Col, b: Col, t: number) {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()
}

// ---------------------------------------------------------------------------------------------------------
// ground mosaics: crisp coloured quads lying on the terrain

/**
 * Quads over a (u, v) grid mapped onto the ground: `place(u, v)` gives world [x, z], `color(i, j)` a flat
 * colour per quad (crisp mosaics, not blurry vertex blends). y is `lift` above pavingBase (so the drawn ground's
 * triangles never poke through), or above yAt(x, z) or flatY when given.
 */
export function groundQuads(nu: number, nv: number, place: (u: number, v: number) => [number, number], color: (i: number, j: number) => Col | null, lift = 0.06, flatY?: number, yAt?: (x: number, z: number) => number) {
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const P: [number, number][][] = []
  const Y: number[][] = []
  for (let i = 0; i <= nu; i++) {
    P.push([])
    Y.push([])
    for (let j = 0; j <= nv; j++) {
      const p = place(i / nu, j / nv)
      P[i].push(p)
      Y[i].push((yAt ? yAt(p[0], p[1]) : flatY ?? pavingBase(p[0], p[1])) + lift)
    }
  }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const c = color(i, j)
      if (c === null) continue
      _c.set(c)
      const base = pos.length / 3
      for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) {
        pos.push(P[a][b][0], Y[a][b], P[a][b][1])
        col.push(_c.r, _c.g, _c.b)
      }
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // make sure every quad faces up whatever the mapping's handedness
  const nrm = g.attributes.normal
  let flip = false
  for (let i = 0; i < nrm.count; i++) if (nrm.getY(i) < 0) flip = true
  if (flip) {
    const a = g.index!.array as Uint32Array | Uint16Array
    for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]]
    g.index!.needsUpdate = true
    g.computeVertexNormals()
  }
  return g
}

/** an annulus r0..r1 around (cx, cz), nu segments around × nv bands across */
export const ringQuads = (cx: number, cz: number, r0: number, r1: number, nu: number, nv: number, color: (i: number, j: number) => Col | null, lift = 0.06, a0 = 0, a1 = Math.PI * 2) =>
  groundQuads(nu, nv, (u, v) => {
    const a = a0 + (a1 - a0) * u
    const r = r0 + (r1 - r0) * v
    return [cx + Math.sin(a) * r, cz - Math.cos(a) * r]
  }, color, lift)

/** merge plain geometries that already carry position/normal/color (ground mosaics) */
export function mergePlain(list: THREE.BufferGeometry[]) {
  const g = mergeGeometries(list.filter((x) => x.attributes.position.count > 0), false)
  if (!g) throw new Error('centre: could not merge ground geometry')
  compactColors(g)
  g.computeBoundingSphere()
  return g
}

/**
 * Store a merged geometry's vertex colours as normalised bytes: a quarter of the memory and upload of 32-bit
 * floats. Every face is flat-coloured, so the 1/255 linear step only nudges the darkest tones by a level or two.
 */
function compactColors(g: THREE.BufferGeometry) {
  const c = g.getAttribute('color')
  if (!c || c.array instanceof Uint8Array) return
  const src = c.array
  const out = new Uint8Array(src.length)
  for (let i = 0; i < src.length; i++) out[i] = Math.round(Math.min(1, Math.max(0, src[i])) * 255)
  g.setAttribute('color', new THREE.BufferAttribute(out, c.itemSize, true))
}

// ---------------------------------------------------------------------------------------------------------
// materials owned by the centre

let _paving: THREE.MeshStandardMaterial | null = null
/** vertex-coloured paving that sits just above the snow */
export function pavingMaterial() {
  return (_paving ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
}

let _ice: THREE.MeshStandardMaterial | null = null
/** glassy ice: shiny vertex-coloured surfaces with a cool glowing rim (fresnel), no snow */
export function iceMaterial() {
  if (_ice) return _ice
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.22, envMapIntensity: 1.4 })
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float iceRim = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.4);
      totalEmissiveRadiance += vec3(0.32, 0.62, 0.85) * iceRim * 1.15 + diffuseColor.rgb * vec3(0.10, 0.16, 0.22);`,
    )
  }
  m.customProgramCacheKey = () => 'centre-ice'
  return (_ice = m)
}

/** shared clock for the twinkling lights (updated by the centre's single useFrame) */
export const twinkleTime = { value: 0 }
let _tw: THREE.MeshBasicMaterial | null = null
/** unlit HDR vertex colours that twinkle: each bulb has its own phase and speed (attribute `phase`) */
export function twinkleMaterial() {
  if (_tw) return _tw
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTwinkle = twinkleTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float phase;\nvarying float vPhase;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPhase = phase;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTwinkle;\nvarying float vPhase;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float twSpeed = 0.7 + fract(vPhase * 0.137) * 1.9;
        float tw = 0.5 + 0.5 * sin(uTwinkle * twSpeed + vPhase);
        diffuseColor.rgb *= 0.42 + 0.78 * tw * tw;`,
      )
  }
  m.customProgramCacheKey = () => 'centre-twinkle'
  return (_tw = m)
}

let _wire: THREE.LineBasicMaterial | null = null
export const wireMaterial = () => (_wire ??= new THREE.LineBasicMaterial({ color: '#46424e' }))

let _puff: THREE.MeshBasicMaterial | null = null
/** soft white steam / smoke puffs */
export const puffMaterial = () => (_puff ??= new THREE.MeshBasicMaterial({ color: '#f4f2f6', transparent: true, opacity: 0.36, depthWrite: false }))

// ---------------------------------------------------------------------------------------------------------
// where the paving is (its lift above its bed, pavingBase), for things that stand on it

/** the paved bands round the tree: [r0, r1, lift] (walkways and pads are checked separately) */
export const PAVED_RINGS: [number, number, number][] = [
  [30.05, 35.5, 0.05], // tree ring
  [36.9, 39.1, 0.07], // track ballast
  [44.2, 46.6, 0.055], // promenade
  [76.5, 91.5, 0.05], // market square
  [95.3, 100.7, 0.05], // ring path
]
/** half-width of the paved walkways along the spokes, and their radial extent */
export const WALK = { half: 1.8, r0: 35.5, r1: 95.5, lift: 0.065 }
/** lateral distance (m, signed, clockwise +) from (x, z) to the nearest spoke line, and that spoke's hour */
export function spokeOffset(x: number, z: number) {
  const r = Math.hypot(x, z)
  let a = Math.atan2(x, -z) / DEG
  if (a < 0) a += 360
  const d = ((((a + 15) % 30) + 30) % 30) - 15
  return { lat: Math.sin(d * DEG) * r, hour: Math.round(a / 30) % 12 || 12, r }
}
/** how far above its bed (pavingBase) the paving's top sits at (x, z): 0 on bare snow (so groundY + pavedLift is the top) */
export function pavedLift(x: number, z: number) {
  const { lat, r } = spokeOffset(x, z)
  if (r >= WALK.r0 && r <= WALK.r1 && Math.abs(lat) <= WALK.half) return WALK.lift
  for (const [r0, r1, lift] of PAVED_RINGS) if (r >= r0 && r <= r1) return lift
  return 0
}
