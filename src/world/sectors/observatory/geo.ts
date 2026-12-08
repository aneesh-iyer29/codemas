/**
 * Geometry helpers for the Starfall Highlands (observatory sector): primitive shapes, rounded granite slabs,
 * rough rocks, a two-sided radio-dish bowl, dressed and lichened megaliths, and a tiny Part builder so props read
 * as lists of shapes. Two shapes are built vertex-coloured instead (position, normal, colour, non-indexed, so
 * they merge straight into built props with `withVC`): the rough faceted menhirs of the stone circle and stone
 * rows, and the heather bushes, whose colour gradients a one-colour Part would lose.
 */
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Part } from '../scatter'

export type V3 = [number, number, number]

// ---- shared primitives (unit sized; scale them in parts) ---------------------------------------------------
export const BOX = new THREE.BoxGeometry(1, 1, 1)
export const CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6)
export const CYL8 = new THREE.CylinderGeometry(1, 1, 1, 8)
export const CYL12 = new THREE.CylinderGeometry(1, 1, 1, 12)
export const CYL20 = new THREE.CylinderGeometry(1, 1, 1, 20)
export const CONE6 = new THREE.ConeGeometry(1, 1, 6)
export const CONE8 = new THREE.ConeGeometry(1, 1, 8)
export const CONE4 = new THREE.ConeGeometry(1, 1, 4)
/** a three-sided open spike (3 triangles): flower spikes, grass blades */
export const SPIKE3 = new THREE.ConeGeometry(1, 1, 3, 1, true)
export const SPHERE = new THREE.SphereGeometry(1, 12, 8)
export const SPHERE_LO = new THREE.SphereGeometry(1, 8, 6)
export const HEMI = new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2)
export const ICO0 = new THREE.IcosahedronGeometry(1, 0)
export const ICO1 = new THREE.IcosahedronGeometry(1, 1)
export const OCTA = new THREE.OctahedronGeometry(1, 0)
export const DODECA = new THREE.DodecahedronGeometry(1, 0)
/** A thin ring in the XY plane (rotate it), radius 1, tube 0.06. */
export const RING = new THREE.TorusGeometry(1, 0.06, 5, 32)
export const PLANE = new THREE.PlaneGeometry(1, 1)

/** A part: geometry + colour + transform (rotation is Euler XYZ, radians). */
export function P(geo: THREE.BufferGeometry, color: string, pos: V3 = [0, 0, 0], scale: number | V3 = 1, rot: V3 = [0, 0, 0]): Part {
  return { geo, color, pos, scale, rot }
}
/** A glowing part (unlit HDR; intensity > 1 blooms). */
export function G(geo: THREE.BufferGeometry, color: string, pos: V3 = [0, 0, 0], scale: number | V3 = 1, rot: V3 = [0, 0, 0], intensity = 2.2): Part {
  return { geo, color, pos, scale, rot, glow: true, intensity }
}

/** A cylinder part from a to b (a stick, a strut, a leg). */
export function stick(a: V3, b: V3, radius: number, color: string, geo: THREE.BufferGeometry = CYL6, glow = false): Part {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
  const len = Math.hypot(dx, dy, dz) || 1e-6
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len))
  const e = new THREE.Euler().setFromQuaternion(q)
  return { geo, color, pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], scale: [radius, len, radius], rot: [e.x, e.y, e.z], glow }
}

/** Deterministic random numbers for geometry building. */
export function rand32(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function weld(g: THREE.BufferGeometry) {
  const bare = g.clone()
  bare.deleteAttribute('normal')
  bare.deleteAttribute('uv')
  return mergeVertices(bare)
}

/**
 * A rounded granite slab (a superellipsoid, unit half-size: scale it to w/2, h/2, d/2). `p` < 1 squares it off
 * (0.35 boxy … 1 round), `jitter` wobbles the surface so no two slabs match.
 */
export function slabGeo(seed: number, p = 0.42, jitter = 0.07, segW = 10, segH = 7) {
  const g = weld(new THREE.SphereGeometry(1, segW, segH))
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const f = (v: number) => Math.sign(v) * Math.abs(v) ** p
    const n = Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 + seed * 1.3) + 0.6 * Math.sin(y * 4.3 + x * 2.2 + seed * 0.7)
    pos.setXYZ(i, f(x) * (1 + jitter * n), f(y) * (1 + jitter * 0.6 * n), f(z) * (1 + jitter * n))
  }
  g.computeVertexNormals()
  return g
}

/** A rough boulder: a welded icosahedron pushed about with smooth noise, flattened a little. */
export function rockGeo(seed: number, detail = 1, amount = 0.2, flat = 0.7) {
  const g = weld(new THREE.IcosahedronGeometry(1, detail))
  const pos = g.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const n = Math.sin(v.x * 1.9 + seed) * Math.cos(v.y * 2.3 + seed * 2) * Math.sin(v.z * 1.7 + seed * 3) + 0.5 * Math.sin(v.x * 4.1 + v.z * 3.3 + seed)
    v.multiplyScalar(1 + n * amount)
    pos.setXYZ(i, v.x, v.y * flat, v.z)
  }
  g.computeVertexNormals()
  return g
}

/** A blobby foliage lump (welded icosahedron, gently noised). */
export function blobGeo(seed: number, detail = 1, amount = 0.16) {
  return rockGeo(seed, detail, amount, 1)
}

/**
 * A radio-telescope bowl, opening up the +Y axis: a paraboloid of radius `radius` and depth `depth`, with a
 * front (white, concave) skin, a back skin `thick` below it and a rim band. Built two-sided so the shared
 * single-sided materials work from every angle.
 */
export function dishGeo(radius: number, depth: number, thick: number, seg = 28, rings = 7) {
  const inner: THREE.Vector2[] = []
  const outer: THREE.Vector2[] = []
  for (let i = 0; i <= rings; i++) {
    const x = (i / rings) * radius
    const y = depth * (x / radius) ** 2
    inner.push(new THREE.Vector2(Math.max(x, 0.001), y))
    outer.push(new THREE.Vector2(Math.max(x, 0.001), y - thick))
  }
  const front = new THREE.LatheGeometry(inner.reverse(), seg)
  const back = new THREE.LatheGeometry(outer, seg)
  const rim = new THREE.CylinderGeometry(radius, radius, thick, seg, 1, true)
  rim.translate(0, depth - thick / 2, 0)
  return [front, back, rim]
}

/** A wedge/ramp shape (triangular prism) spanning x ∈ [−0.5, 0.5], y ∈ [0, 1], z ∈ [−0.5, 0.5] rising toward −z. */
export const WEDGE = (() => {
  const s = new THREE.Shape()
  s.moveTo(-0.5, 0)
  s.lineTo(0.5, 0)
  s.lineTo(-0.5, 1)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false })
  g.translate(0, 0, -0.5)
  g.rotateY(Math.PI / 2)
  return g
})()

const _e = new THREE.Euler()
const _q = new THREE.Quaternion()
/** Euler XYZ angles for: yaw about Y, then pitch about the prop's own X, then roll about its own Z. */
export function orient(yaw: number, pitch = 0, roll = 0) {
  _e.set(pitch, yaw, roll, 'YXZ')
  _q.setFromEuler(_e)
  _e.setFromQuaternion(_q, 'XYZ')
  return { rx: _e.x, ry: _e.y, rz: _e.z }
}

/** The same as `orient`, as a V3 for a Part's rot. */
export function orientV(yaw: number, pitch = 0, roll = 0): V3 {
  const o = orient(yaw, pitch, roll)
  return [o.rx, o.ry, o.rz]
}

/**
 * A rough standing stone, unit half-size (scale it to w/2, h/2, t/2): a squared-off block with evenly divided
 * faces that narrows a little upward, its top slanted off to one side, a few corners chipped away flat and its
 * faces knobbly, so no two read alike. The options override the seeded shape (a dressed trilithon pillar wants no
 * slant and no chips).
 */
export function megalithGeo(seed: number, o: { taper?: number; slant?: number; shear?: number; rough?: number; round?: number; chips?: number } = {}) {
  const R = rand32(seed * 31 + 7)
  const g = weld(new THREE.BoxGeometry(2, 2, 2, 4, 9, 3))
  const pos = g.attributes.position as THREE.BufferAttribute
  const q = o.round ?? 5 + R() * 3
  const taper = o.taper ?? 0.72 + R() * 0.22
  const slant = o.slant ?? (R() < 0.5 ? -1 : 1) * (0.12 + R() * 0.3)
  const shear = o.shear ?? (R() - 0.5) * 0.25
  const rough = o.rough ?? 0.05 + R() * 0.04
  const bulge = 0.04 + R() * 0.08
  const s1 = R() * 9, s2 = R() * 9, s3 = R() * 9
  // flat chips off the top corners and one edge (planes in the stone's unit space)
  const cuts: { n: THREE.Vector3; d: number }[] = []
  for (let k = 0, nc = o.chips ?? 2 + Math.floor(R() * 2); k < nc; k++) {
    const top = k < nc - 1
    const n = new THREE.Vector3(R() < 0.5 ? -1 : 1, top ? 0.9 + R() * 0.8 : (R() - 0.5) * 0.6, (R() - 0.5) * 1.2).normalize()
    cuts.push({ n, d: (top ? 0.95 : 0.9) + R() * 0.12 })
  }
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    // round the box off a little (a superellipsoid of power q), keeping its faces evenly divided
    const k = (Math.abs(x) ** q + Math.abs(y) ** q + Math.abs(z) ** q) ** (1 / q)
    x /= k
    y /= k
    z /= k
    const n = Math.sin(x * 2.3 + y * 1.7 + s1) * Math.cos(z * 2.9 - y * 1.3 + s2) + 0.45 * Math.sin(x * 5.3 - z * 4.1 + y * 3.7 + s3)
    x *= 1 + rough * n
    z *= 1 + rough * n
    y *= 1 + rough * 0.4 * n
    const t = (y + 1) / 2
    const w = (1 - (1 - taper) * t * t) * (1 + bulge * Math.sin(t * Math.PI))
    v.set(x * w + shear * t * t, y - Math.max(0, y) * slant * x * 0.5, z * w * (1 - 0.1 * t))
    for (const c of cuts) {
      const e = v.dot(c.n) - c.d
      if (e > 0) v.addScaledVector(c.n, -e)
    }
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

/**
 * Sort a geometry's triangles into `n` geometries by a test on each triangle's centroid (returning 0 … n−1),
 * normals kept: one stone becomes granite plus lichen blotches that follow its surface exactly.
 */
export function splitTris(geo: THREE.BufferGeometry, n: number, pick: (x: number, y: number, z: number) => number): THREE.BufferGeometry[] {
  const g = geo.index ? geo.toNonIndexed() : geo
  const pos = g.attributes.position as THREE.BufferAttribute
  const nor = g.attributes.normal as THREE.BufferAttribute
  const out = Array.from({ length: n }, () => ({ p: [] as number[], q: [] as number[] }))
  for (let t = 0; t < pos.count; t += 3) {
    const cx = (pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3
    const cy = (pos.getY(t) + pos.getY(t + 1) + pos.getY(t + 2)) / 3
    const cz = (pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2)) / 3
    const o = out[Math.max(0, Math.min(n - 1, pick(cx, cy, cz)))]
    for (let k = t; k < t + 3; k++) {
      o.p.push(pos.getX(k), pos.getY(k), pos.getZ(k))
      o.q.push(nor.getX(k), nor.getY(k), nor.getZ(k))
    }
  }
  return out.map(({ p, q }) => {
    const b = new THREE.BufferGeometry()
    b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    b.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3))
    return b
  })
}

/**
 * A lichen-stained stone as parts: `geo` (unit half-size) split into granite and two lichen colours. Lichen gathers
 * in blotches round the foot and up one edge, at a height of its own for every seed, never in the middle of a face.
 */
export function lichenStone(geo: THREE.BufferGeometry, seed: number, colors: [string, string, string], pos: V3, scale: V3, rot: V3 = [0, 0, 0]): Part[] {
  const R = rand32(seed * 13 + 5)
  const side = R() < 0.5 ? -1 : 1
  const hEdge = 0.3 + R() * 0.45
  const hFoot = 0.14 + R() * 0.1
  const s1 = R() * 9, s2 = R() * 9
  const parts = splitTris(geo, 3, (x, y, z) => {
    const v = (y + 1) / 2
    const n = Math.sin(x * 4.1 + s1) * Math.sin(y * 5.3 + s2) * Math.sin(z * 4.7 + s1 * 0.7 + s2)
    if (v < hFoot + 0.06 * n && n > 0.05) return 1
    if (x * side > 0.55 && Math.abs(v - hEdge) < 0.1 + 0.08 * n && n > -0.25) return 2
    if (x * side < -0.6 && Math.abs(v - (1 - hEdge * 0.6)) < 0.05 + 0.05 * n && n > 0.15) return 1
    return 0
  })
  return parts.filter((g) => g.attributes.position.count > 0).map((g) => P(g, colors[parts.indexOf(g)], pos, scale, rot))
}

/** Transform a list of parts by an extra offset/yaw (to assemble vignettes from sub-props). */
export function place(parts: Part[], at: V3, yaw = 0, s = 1): Part[] {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s))
  return parts.map((p) => {
    const sc = p.scale ?? 1
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(...(p.pos ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0]))),
      typeof sc === 'number' ? new THREE.Vector3(sc, sc, sc) : new THREE.Vector3(...sc),
    )
    const w = m.clone().multiply(local)
    const pos = new THREE.Vector3(), q = new THREE.Quaternion(), scl = new THREE.Vector3()
    w.decompose(pos, q, scl)
    const e = new THREE.Euler().setFromQuaternion(q)
    return { ...p, pos: [pos.x, pos.y, pos.z] as V3, rot: [e.x, e.y, e.z] as V3, scale: [scl.x, scl.y, scl.z] as V3 }
  })
}

// ---- vertex-coloured pieces (merged into built props, so they keep their own colour gradients) ------------
const _ta = new THREE.Vector3()
const _tb = new THREE.Vector3()
const _tc = new THREE.Vector3()
const _tn = new THREE.Vector3()
const ss01 = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** A list of triangles (each three corners and their colours) as a non-indexed position/normal/colour geometry. */
class TriBuf {
  p: number[] = []
  n: number[] = []
  c: number[] = []
  /** add a triangle, flipped if its face normal points against `out` (and flat-shaded unless `normals` are given) */
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ca: THREE.Color, cb: THREE.Color, cc: THREE.Color, out: THREE.Vector3, normals?: [THREE.Vector3, THREE.Vector3, THREE.Vector3]) {
    _tn.subVectors(b, a).cross(_ta.subVectors(c, a))
    const flip = _tn.dot(out) < 0
    if (flip) _tn.negate()
    _tn.normalize()
    const vs = flip ? [a, c, b] : [a, b, c]
    const cs = flip ? [ca, cc, cb] : [ca, cb, cc]
    const ns = normals ? (flip ? [normals[0], normals[2], normals[1]] : normals) : [_tn, _tn, _tn]
    for (let k = 0; k < 3; k++) {
      this.p.push(vs[k].x, vs[k].y, vs[k].z)
      this.n.push(ns[k].x, ns[k].y, ns[k].z)
      this.c.push(cs[k].r, cs[k].g, cs[k].b)
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    g.computeBoundingSphere()
    return g
  }
}

/**
 * A rough standing stone as one flat-faceted, vertex-coloured geometry (position, normal, colour, non-indexed, so
 * it merges straight into a built prop), unit half-size: scale it to w/2, h/2, t/2, foot at y = −1. An uneven
 * block of `sides` faces that flares at its foot and narrows upward, every corner knocked about so each facet
 * catches the light its own way, its crown a broken slope down to one side with a corner gone (and snow settles
 * there by itself). Coloured granite, darker and damp round the foot, with soft blotches of sage and ochre lichen
 * that wrap across the facets. `colors`: granite, damp granite, sage lichen, ochre lichen; `sdir` turns the crown's
 * slope to run down toward local (cos sdir, sin sdir) in x/z.
 */
export function menhirGeo(seed: number, colors: [string, string, string, string], o: { sides?: number; taper?: number; slope?: number; flare?: number; lichen?: number; sdir?: number } = {}) {
  const R = rand32(seed * 29 + 3)
  const n = o.sides ?? 7
  const LV = [0, 0.22, 0.44, 0.66, 1]
  const taper = o.taper ?? 0.66 + R() * 0.2
  const flare = o.flare ?? 0.08 + R() * 0.1
  const slope = o.slope ?? 0.1 + R() * 0.2
  const sr = R() * Math.PI * 2
  const sa = o.sdir ?? sr, sdx = Math.cos(sa), sdz = Math.sin(sa)
  const chip = Math.floor(R() * n), chipD = 0.08 + R() * 0.1
  const wx = (R() - 0.5) * 0.18, wz = (R() - 0.5) * 0.12
  const s1 = R() * 9, s2 = R() * 9, s3 = R() * 9
  const side = R() < 0.5 ? -1 : 1
  const lichen = o.lichen ?? 1
  // the outline: a squarish ring of corners, each pushed round a little
  const a0 = R() * Math.PI * 2
  const out: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + (R() - 0.5) * 0.45) / n) * Math.PI * 2
    const c = Math.cos(a), s = Math.sin(a)
    out.push([Math.sign(c) * Math.abs(c) ** 0.6, Math.sign(s) * Math.abs(s) ** 0.6])
  }
  const rings = LV.map((t, j) => {
    const top = j === LV.length - 1
    const w = (1 + flare * (1 - t) ** 3) * (1 - (1 - taper) * t ** 1.4)
    return out.map(([bx, bz], i) => {
      const k = w * (0.92 + R() * 0.14)
      let x = bx * k + wx * t * t, z = bz * k + wz * t * t
      let y = -1 + 2 * t + (j > 0 && !top ? (R() - 0.5) * 0.1 : 0)
      if (top) {
        y = 1 - (slope * (1 + Math.max(-1, Math.min(1, bx * sdx + bz * sdz)))) / 2
        if (i === chip || i === (chip + 1) % n) {
          y -= chipD
          x *= 0.86
          z *= 0.86
        }
      }
      return new THREE.Vector3(x, y, z)
    })
  })
  const g0 = new THREE.Color(colors[0]), dk = new THREE.Color(colors[1]), li = new THREE.Color(colors[2]), ly = new THREE.Color(colors[3])
  const colour = (v: THREE.Vector3) => {
    const t = (v.y + 1) / 2
    const c = new THREE.Color().copy(g0).multiplyScalar(1 + 0.07 * Math.sin(v.x * 5.1 + s1) * Math.sin(v.y * 3.3 + s2) + 0.04 * Math.sin(v.z * 7.3 + s3))
    c.lerp(dk, 0.6 * ss01(0.3, 0, t))
    const n1 = Math.sin(v.x * 2.6 + s1) * Math.sin(v.y * 2.1 + s2) * Math.sin(v.z * 2.9 + s3) + 0.4 * Math.sin(v.x * 5.2 - v.z * 4.3 + v.y * 3.1 + s2)
    c.lerp(li, lichen * 0.9 * ss01(0.02, 0.32, n1) * (0.45 + 0.55 * ss01(0.05, 0.3, t)))
    const n2 = Math.sin(v.x * 3.7 + s3) * Math.sin(v.y * 3.9 + s1) * Math.sin(v.z * 3.3 + s2)
    c.lerp(ly, lichen * 0.85 * ss01(0.12, 0.4, n2) * (v.x * side > -0.3 ? 1 : 0.35))
    return c
  }
  const cols = rings.map((r) => r.map(colour))
  const B = new TriBuf()
  const mid = new THREE.Vector3()
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < n; i++) {
      const i2 = (i + 1) % n
      const a = rings[j][i], b = rings[j][i2], c = rings[j + 1][i2], d = rings[j + 1][i]
      mid.copy(a).add(b).add(c).add(d).multiplyScalar(0.25)
      _tb.set(mid.x - wx * ((mid.y + 1) / 2) ** 2, 0, mid.z - wz * ((mid.y + 1) / 2) ** 2)
      B.tri(a, b, c, cols[j][i], cols[j][i2], cols[j + 1][i2], _tb)
      B.tri(a, c, d, cols[j][i], cols[j + 1][i2], cols[j + 1][i], _tb)
    }
  }
  // crown: a fan to a point a little above the top ring's middle; foot: a fan underneath (seen on the fallen one)
  const top = rings[rings.length - 1], foot = rings[0]
  const crown = top.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / n)
  crown.y += 0.03 + R() * 0.05
  const footC = foot.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / n)
  const cCrown = colour(crown), cFoot = colour(footC)
  _tc.set(0, 1, 0)
  for (let i = 0; i < n; i++) B.tri(crown, top[i], top[(i + 1) % n], cCrown, cols[cols.length - 1][i], cols[cols.length - 1][(i + 1) % n], _tc)
  const down = new THREE.Vector3(0, -1, 0)
  for (let i = 0; i < n; i++) B.tri(footC, foot[i], foot[(i + 1) % n], cFoot, cols[0][i], cols[0][(i + 1) % n], down)
  return B.geometry()
}

/**
 * Place a vertex-coloured piece: scale it, offset it by `pos`, turn it by `rot` (Euler XYZ, about the origin, so
 * a stone set with its foot at the origin leans about its foot), then turn it by `yaw` and move it to `at`.
 */
export function vcPut(geo: THREE.BufferGeometry, pos: V3, scale: V3, rot: V3, at: V3, yaw = 0) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1))
  m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)))
  m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion(), new THREE.Vector3(...scale)))
  return geo.clone().applyMatrix4(m)
}

/** A built prop with vertex-coloured pieces merged into its solid (same attributes: position, normal, colour). */
export function withVC(prop: { solid: THREE.BufferGeometry | null; glow: THREE.BufferGeometry | null }, pieces: THREE.BufferGeometry[]) {
  if (!pieces.length) return prop
  const solid = mergeGeometries(prop.solid ? [prop.solid, ...pieces] : pieces, false)
  if (!solid) throw new Error('withVC: could not merge')
  solid.computeBoundingSphere()
  return { solid, glow: prop.glow }
}

/**
 * A heather bush as one vertex-coloured geometry (non-indexed; kind 0 ≈ 0.85 m across and 0.45 m high, 50
 * triangles; kind 1 ≈ 1.4 m across and 0.6 m high, 84 triangles): a low dark dome (two for the wide kind) packed
 * round with small leafy scales, each scale a triangle seen from both sides, crowding thickest over the top. Colour
 * runs up the bush from dark plum-brown wood at the foot through purple to mauve bloom on the crown, mottled scale
 * by scale, a few scales on top white with frost. Every normal bends out from a point under the middle of the bush,
 * so the whole clump lights as one soft mound while its outline stays ragged: a shrub, not a stone or a crystal.
 */
export function heatherGeo(seed: number, kind: 0 | 1, colors: { foot: string; stem: string; bloom: string[]; frost: string }) {
  const R = rand32(seed * 7 + 2)
  const H = kind ? 0.56 : 0.42
  const foot = new THREE.Color(colors.foot), stem = new THREE.Color(colors.stem), frost = new THREE.Color(colors.frost)
  const bloom = colors.bloom.map((c) => new THREE.Color(c))
  const C = new THREE.Vector3(0, -H * 0.55, 0)
  const B = new TriBuf()
  const fol = (v: THREE.Vector3) => new THREE.Vector3().subVectors(v, C).normalize()
  /** colour by height up the bush (t 0 foot … 1 crown), `m` a mottle in −1 … 1, `b` which bloom */
  const shade = (t: number, m: number, b: number) => {
    const c = new THREE.Color().copy(foot).lerp(stem, ss01(0, 0.5, t + 0.15 * m))
    return c.lerp(bloom[b % bloom.length], 0.85 * ss01(0.35, 0.95, t + 0.2 * m))
  }
  // the core domes: a ring at the foot, a ring part way up, a crown point (18 triangles each)
  const cores: [number, number, number, number][] = kind ? [[-0.16, -0.04, 0.5, 0.48], [0.24, 0.12, 0.36, 0.38]] : [[0, 0, 0.34, 0.36]]
  for (const [cx, cz, cr, ch] of cores) {
    const n = 6, a0 = R() * 6.3
    const r0: THREE.Vector3[] = [], r1: THREE.Vector3[] = []
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2, k = 0.9 + R() * 0.2
      r0.push(new THREE.Vector3(cx + Math.cos(a) * cr * k, -0.05, cz + Math.sin(a) * cr * k))
      r1.push(new THREE.Vector3(cx + Math.cos(a + 0.5) * cr * 0.78 * k, ch * (0.55 + R() * 0.1), cz + Math.sin(a + 0.5) * cr * 0.78 * k))
    }
    const top = new THREE.Vector3(cx, ch, cz)
    const c0 = r0.map(() => shade(0, R() - 0.5, 0)), c1 = r1.map((v) => shade(v.y / H, R() - 0.5, Math.floor(R() * 5))), ct = shade(ch / H, 0, Math.floor(R() * 5))
    for (let i = 0; i < n; i++) {
      const i2 = (i + 1) % n
      _tb.set(r0[i].x + r0[i2].x - 2 * cx, 0, r0[i].z + r0[i2].z - 2 * cz)
      B.tri(r0[i], r0[i2], r1[i], c0[i], c0[i2], c1[i], _tb, [fol(r0[i]), fol(r0[i2]), fol(r1[i])])
      _tb.set(r1[i].x + r0[i2].x - 2 * cx, 0, r1[i].z + r0[i2].z - 2 * cz)
      B.tri(r1[i], r0[i2], r1[i2], c1[i], c0[i2], c1[i2], _tb, [fol(r1[i]), fol(r0[i2]), fol(r1[i2])])
      _tb.set(0, 1, 0)
      B.tri(r1[i], r1[i2], top, c1[i], c1[i2], ct, _tb, [fol(r1[i]), fol(r1[i2]), fol(top)])
    }
  }
  // the leafy scales: small triangles lying over the domes (both faces), ragged where they overhang the outline
  const K = kind ? 24 : 16
  const n0 = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), p = new THREE.Vector3()
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const UP = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < K; i++) {
    const [cx, cz, cr, ch] = cores[kind && R() < 0.4 ? 1 : 0]
    const th = Math.acos(1 - R() * 0.85), ph = i * 2.39996 + R() * 0.8
    const lift = 1.0 + R() * 0.12
    p.set(cx + Math.sin(th) * Math.cos(ph) * cr * lift, Math.max(0.03, Math.cos(th) * ch * lift), cz + Math.sin(th) * Math.sin(ph) * cr * lift)
    n0.set((p.x - cx) / (cr * cr), p.y / (ch * ch), (p.z - cz) / (cr * cr)).normalize()
    n0.x += (R() - 0.5) * 0.7
    n0.y += (R() - 0.5) * 0.4
    n0.z += (R() - 0.5) * 0.7
    n0.normalize()
    t1.crossVectors(n0, UP)
    if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0)
    t1.normalize()
    t2.crossVectors(n0, t1).normalize()
    const size = (kind ? 0.16 : 0.125) * (0.8 + R() * 0.45)
    const al = R() * 6.3
    for (let k = 0; k < 3; k++) {
      const a = al + (k * Math.PI * 2) / 3
      v[k].copy(p).addScaledVector(t1, Math.cos(a) * size).addScaledVector(t2, Math.sin(a) * size * 0.85).addScaledVector(n0, (R() - 0.5) * 0.05)
      if (v[k].y < -0.03) v[k].y = -0.03
    }
    const m = R() - 0.5, b = Math.floor(R() * 5)
    const cs = v.map((q) => shade(Math.max(0, q.y) / H, m, b))
    if (p.y > H * 0.6 && R() < 0.25) for (const c of cs) c.lerp(frost, 0.35)
    const ns: [THREE.Vector3, THREE.Vector3, THREE.Vector3] = [fol(v[0]), fol(v[1]), fol(v[2])]
    B.tri(v[0], v[1], v[2], cs[0], cs[1], cs[2], n0, ns)
    _tc.copy(n0).negate()
    B.tri(v[0], v[1], v[2], cs[0], cs[1], cs[2], _tc, ns)
  }
  return B.geometry()
}
