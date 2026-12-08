/**
 * Geometry kit for the Frost Kingdom. A `Bag` collects coloured primitive parts (with optional vertical colour
 * gradients and flat-shaded facets for crystals), positioned in a local frame or under a pushed transform, and
 * merges them into one vertex-coloured solid geometry plus one glow geometry — the same `Prop` shape that
 * <PropInstances>/<PropMesh> draw. Landmarks build straight into world space with the same bag.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Prop } from '../scatter'
import { roughen } from '../../materials'
import { rng } from '../../shape'

type V3 = [number, number, number]
export type PartOpts = {
  pos?: V3
  rot?: V3
  scale?: number | V3
  /** colour at the top of the part (vertical gradient from `color` at its bottom) */
  top?: THREE.ColorRepresentation
  /** flat-shaded facets (crystals, shards, carved ice) */
  flat?: boolean
  glow?: boolean
  /** glow brightness (HDR, > 1 blooms); default 2.2 */
  intensity?: number
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _v = new THREE.Vector3()
const _s = new THREE.Vector3()
const _c0 = new THREE.Color()
const _c1 = new THREE.Color()

export type Bag = {
  add: (geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, o?: PartOpts) => void
  /** run `fn` with every add() placed under a transform (translation, yaw, optional uniform scale) */
  at: (x: number, y: number, z: number, yaw: number, fn: () => void, scale?: number, pitch?: number, roll?: number) => void
  /** add an already coloured geometry (a built prop's solid or glow) under matrix `m`, tinted by `tint` */
  raw: (geo: THREE.BufferGeometry, glow: boolean, m: THREE.Matrix4, tint?: THREE.Color) => void
  prop: () => Prop
  count: () => number
}

export function bag(): Bag {
  const solid: THREE.BufferGeometry[] = []
  const glow: THREE.BufferGeometry[] = []
  const stack: THREE.Matrix4[] = [new THREE.Matrix4()]
  const add = (geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, o: PartOpts = {}) => {
    let g = geo.index ? geo.toNonIndexed() : geo.clone()
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && (o.flat || name !== 'normal')) g.deleteAttribute(name)
    if (!g.attributes.normal) g.computeVertexNormals()
    // colour (gradient by the part's own height before it is moved)
    const p = g.attributes.position
    const n = p.count
    const col = new Float32Array(n * 3)
    _c0.set(color)
    if (o.top !== undefined) _c1.set(o.top)
    let y0 = Infinity, y1 = -Infinity
    if (o.top !== undefined) for (let i = 0; i < n; i++) {
      const y = p.getY(i)
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
    const k = o.glow ? (o.intensity ?? 2.2) : 1
    for (let i = 0; i < n; i++) {
      let r = _c0.r, gg = _c0.g, b = _c0.b
      if (o.top !== undefined) {
        const t = y1 > y0 ? (p.getY(i) - y0) / (y1 - y0) : 0
        r += (_c1.r - r) * t
        gg += (_c1.g - gg) * t
        b += (_c1.b - b) * t
      }
      col[i * 3] = r * k
      col[i * 3 + 1] = gg * k
      col[i * 3 + 2] = b * k
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const s = o.scale ?? 1
    _m.compose(_v.set(...(o.pos ?? [0, 0, 0])), _q.setFromEuler(_e.set(...(o.rot ?? [0, 0, 0]))), typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s))
    _m.premultiply(stack[stack.length - 1])
    g.applyMatrix4(_m)
    g.clearGroups()
    ;(o.glow ? glow : solid).push(g)
  }
  const at = (x: number, y: number, z: number, yaw: number, fn: () => void, scale = 1, pitch = 0, roll = 0) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), new THREE.Vector3(scale, scale, scale))
    stack.push(stack[stack.length - 1].clone().multiply(m))
    fn()
    stack.pop()
  }
  const merge = (list: THREE.BufferGeometry[]) => {
    if (!list.length) return null
    const g = mergeGeometries(list, false)
    if (!g) throw new Error('castle bag: could not merge parts')
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
  const raw = (geo: THREE.BufferGeometry, isGlow: boolean, m: THREE.Matrix4, tint?: THREE.Color) => {
    const g = geo.clone()
    g.applyMatrix4(_m.copy(m).premultiply(stack[stack.length - 1]))
    if (tint) {
      const c = g.attributes.color as THREE.BufferAttribute
      for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * tint.r, c.getY(i) * tint.g, c.getZ(i) * tint.b)
    }
    ;(isGlow ? glow : solid).push(g)
  }
  return { add, at, raw, prop: () => ({ solid: merge(solid), glow: merge(glow) }), count: () => solid.length + glow.length }
}

// ---------------------------------------------------------------------------------------------------------
// Shapes (all with their base at y = 0 unless noted)

const shapeCache = new Map<string, THREE.BufferGeometry>()
const cached = (key: string, make: () => THREE.BufferGeometry) => {
  let g = shapeCache.get(key)
  if (!g) shapeCache.set(key, (g = make()))
  return g
}

/** A hexagonal crystal: a prism of radius r and height h with a pointed tip (open bottom, sink it). */
export function crystal(r = 0.5, h = 2, tip = 0.7, taper = 0.92, sides = 6) {
  return cached(`cr${r}|${h}|${tip}|${taper}|${sides}`, () => {
    const body = new THREE.CylinderGeometry(r * taper, r, h, sides, 1, true)
    body.translate(0, h / 2, 0)
    const cap = new THREE.ConeGeometry(r * taper, tip, sides, 1, true)
    cap.translate(0, h + tip / 2, 0)
    return mergeGeometries([body.toNonIndexed(), cap.toNonIndexed()])!
  })
}
/** A closed hexagonal (or n-sided) column with a flat top. */
export function column(r = 0.5, h = 1, sides = 6, taper = 1) {
  return cached(`co${r}|${h}|${sides}|${taper}`, () => {
    const g = new THREE.CylinderGeometry(r * taper, r, h, sides, 1, false)
    g.translate(0, h / 2, 0)
    return g
  })
}
/** A box with its base at y = 0. */
export function block(w = 1, h = 1, d = 1) {
  return cached(`bx${w}|${h}|${d}`, () => {
    const g = new THREE.BoxGeometry(w, h, d)
    g.translate(0, h / 2, 0)
    return g
  })
}
/** A centred box (for parts placed by their centre). */
export function box(w = 1, h = 1, d = 1) {
  return cached(`bc${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d))
}
/** A centred cylinder. */
export function cyl(rt = 0.5, rb = 0.5, h = 1, seg = 8, open = false) {
  return cached(`cy${rt}|${rb}|${h}|${seg}|${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open))
}
/** A centred cone pointing up (rotate [π,0,0] to hang it as an icicle). */
export function cone(r = 0.5, h = 1, seg = 6) {
  return cached(`cn${r}|${h}|${seg}`, () => new THREE.ConeGeometry(r, h, seg))
}
export function sphere(r = 0.5, w = 10, h = 7) {
  return cached(`sp${r}|${w}|${h}`, () => new THREE.SphereGeometry(r, w, h))
}
/** Upper half of a sphere (drifts, domes, snow caps), base at y = 0. */
export function dome(r = 0.5, w = 12, h = 5) {
  return cached(`dm${r}|${w}|${h}`, () => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, Math.PI / 2))
}
export function torus(r = 1, tube = 0.1, rs = 6, ts = 16, arc = Math.PI * 2) {
  return cached(`to${r}|${tube}|${rs}|${ts}|${arc}`, () => new THREE.TorusGeometry(r, tube, rs, ts, arc))
}
export function octa(r = 0.5, detail = 0) {
  return cached(`oc${r}|${detail}`, () => new THREE.OctahedronGeometry(r, detail))
}
/** A craggy lump of ice or rock (roughened icosahedron), centred. */
export function lump(r = 1, detail = 1, amount = 0.22, freq = 1.7, seed = 1) {
  return cached(`lu${r}|${detail}|${amount}|${freq}|${seed}`, () => roughen(new THREE.IcosahedronGeometry(r, detail), amount * r, freq / r, seed))
}
/** A jagged ice shard: an irregular 5-sided spike, base at y = 0, ~1 m tall. */
export function shard(seed = 1) {
  return cached(`sh${seed}`, () => {
    const g = new THREE.ConeGeometry(0.28, 1, 5, 2, true)
    g.translate(0, 0.5, 0)
    const rand = rng(seed * 977 + 13)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      if (y < 0.99) {
        p.setX(i, p.getX(i) * (0.75 + rand() * 0.5))
        p.setZ(i, p.getZ(i) * (0.75 + rand() * 0.5))
      } else p.setX(i, p.getX(i) + (rand() - 0.5) * 0.08)
    }
    return g.toNonIndexed()
  })
}
/** A lathe (profile of [radius, y] pairs revolved). */
export function lathe(key: string, pts: [number, number][], seg = 16) {
  return cached(`la${key}|${seg}`, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg))
}
/** An extruded 2D outline (in the XY plane, extruded along +Z by depth, centred in Z). */
export function extrude(key: string, outline: [number, number][], depth: number, bevel = 0) {
  return cached(`ex${key}|${depth}|${bevel}`, () => {
    const sh = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 })
    g.translate(0, 0, -depth / 2)
    return g
  })
}
/** A tube along a list of points. */
export function tube(key: string, pts: V3[], r: number, seg = 16, rs = 6) {
  return cached(`tu${key}|${r}|${seg}|${rs}`, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rs, false))
}
/** A tube swept along points (in any plane) with a radius per point; open ends. */
export function sweep(pts: V3[], radii: number[], sides = 10) {
  const pos: number[] = []
  const rings: THREE.Vector3[][] = []
  const up = new THREE.Vector3(0, 0, 1)
  for (let i = 0; i < pts.length; i++) {
    const p = new THREE.Vector3(...pts[i])
    const a = new THREE.Vector3(...pts[Math.max(0, i - 1)]), c = new THREE.Vector3(...pts[Math.min(pts.length - 1, i + 1)])
    const t = c.sub(a).normalize()
    let b = up.clone()
    if (Math.abs(t.dot(b)) > 0.95) b = new THREE.Vector3(1, 0, 0)
    const n = new THREE.Vector3().crossVectors(b, t).normalize()
    b = new THREE.Vector3().crossVectors(t, n).normalize()
    const ring: THREE.Vector3[] = []
    for (let k = 0; k < sides; k++) {
      const f = (k / sides) * Math.PI * 2
      ring.push(p.clone().addScaledVector(n, Math.cos(f) * radii[i]).addScaledVector(b, Math.sin(f) * radii[i]))
    }
    rings.push(ring)
  }
  for (let i = 0; i < rings.length - 1; i++)
    for (let k = 0; k < sides; k++) {
      const a = rings[i][k], b = rings[i][(k + 1) % sides], c = rings[i + 1][k], d = rings[i + 1][(k + 1) % sides]
      pos.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  // make sure the faces point outward (away from the centre line)
  const nrm = g.attributes.normal, P = g.attributes.position
  const mid = new THREE.Vector3(...pts[0]).lerp(new THREE.Vector3(...pts[1]), 0.5)
  const v = new THREE.Vector3(P.getX(0), P.getY(0), P.getZ(0)).sub(mid)
  if (v.dot(new THREE.Vector3(nrm.getX(0), nrm.getY(0), nrm.getZ(0))) < 0) {
    for (let i = 0; i < P.count; i += 3) {
      const x = P.getX(i + 1), y = P.getY(i + 1), z = P.getZ(i + 1)
      P.setXYZ(i + 1, P.getX(i + 2), P.getY(i + 2), P.getZ(i + 2))
      P.setXYZ(i + 2, x, y, z)
    }
    g.computeVertexNormals()
  }
  return g
}
/** A flat plane (XY, facing +Z), centred. */
export function plane(w = 1, h = 1) {
  return cached(`pl${w}|${h}`, () => new THREE.PlaneGeometry(w, h))
}

/** Hang a row of icicles under an edge from a to b (local coords; y = the edge's underside). */
export function icicles(b: Bag, a: V3, c: V3, n: number, len: number, seed: number, color = '#dff6ff', r = 0.07) {
  const rand = rng(seed)
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const l = len * (0.4 + rand() * 0.8)
    const rr = r * (0.7 + rand() * 0.6)
    b.add(cone(1, 1, 5), color, { pos: [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - l / 2, a[2] + (c[2] - a[2]) * t], rot: [Math.PI, rand() * 3, 0], scale: [rr, l, rr], top: '#f4fcff' })
  }
}
