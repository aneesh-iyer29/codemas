/**
 * Geometry helpers for the Frozen Coast props: coloured primitive parts for buildProp, rods between two
 * points, boat hulls, floes, icebergs and prisms, plus a merge that keeps hand-coloured geometry.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { roughen } from '../../materials'
import { rng } from '../../shape'
import { buildProp, type Part, type Prop } from '../scatter'

export type V3 = [number, number, number]

const BOX = new THREE.BoxGeometry(1, 1, 1)
const SPH = new THREE.SphereGeometry(1, 10, 7)
const SPH_LO = new THREE.SphereGeometry(1, 7, 5)
const HEMI = new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2)

/** A box part (w × h × d) centred at pos. */
export const box = (w: number, h: number, d: number, color: string, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]): Part => ({ geo: BOX, color, pos, rot, scale: [w, h, d] })
/** An ellipsoid part with radii (rx, ry, rz). */
export const ball = (rx: number, ry: number, rz: number, color: string, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], lo = false): Part => ({ geo: lo ? SPH_LO : SPH, color, pos, rot, scale: [rx, ry, rz] })
/** A dome (upper half ellipsoid), flat side down at pos. */
export const dome = (rx: number, ry: number, rz: number, color: string, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]): Part => ({ geo: HEMI, color, pos, rot, scale: [rx, ry, rz] })
/** A vertical cylinder / truncated cone part centred at pos. */
export const cyl = (rt: number, rb: number, h: number, color: string, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], seg = 8): Part => ({
  geo: new THREE.CylinderGeometry(rt, rb, h, seg),
  color,
  pos,
  rot,
})
export const cone = (r: number, h: number, color: string, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], seg = 8): Part => ({ geo: new THREE.ConeGeometry(r, h, seg), color, pos, rot })
export const torus = (R: number, r: number, color: string, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], arc = Math.PI * 2, seg = 12): Part => ({
  geo: new THREE.TorusGeometry(R, r, 5, seg, arc),
  color,
  pos,
  rot,
})
export const glow = (p: Part, intensity = 2.4): Part => ({ ...p, glow: true, intensity })

const UP = new THREE.Vector3(0, 1, 0)
/** A cylinder from a to b (ropes, rigging, rails, poles, bones). */
export function rod(a: V3, b: V3, r: number, color: string, seg = 5, r2 = r): Part {
  const va = new THREE.Vector3(...a)
  const vb = new THREE.Vector3(...b)
  const d = vb.clone().sub(va)
  const len = d.length() || 0.001
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()))
  const m = va.add(vb).multiplyScalar(0.5)
  return { geo: new THREE.CylinderGeometry(r2, r, len, seg, 1), color, pos: [m.x, m.y, m.z], rot: [e.x, e.y, e.z] }
}

/** A rough granite lump (for rocks, cairns, tors). `seed` varies the shape. */
export function lump(detail = 1, amount = 0.18, freq = 1.9, seed = 3) {
  return roughen(new THREE.IcosahedronGeometry(1, detail), amount, freq, seed)
}
export const rock = (rx: number, ry: number, rz: number, color: string, pos: V3, rot: V3 = [0, 0, 0], seed = 3): Part => ({
  geo: lump(1, 0.17, 1.9, seed),
  color,
  pos,
  rot,
  scale: [rx, ry, rz],
})

/** A triangular prism (gable): base w along X at y = 0, apex height h, depth d along Z, centred. */
export function prism(w: number, h: number, d: number) {
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(w / 2, 0)
  s.lineTo(0, h)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false })
  g.translate(0, 0, -d / 2)
  return g
}

/**
 * An open boat hull, bow toward +Z: length L, beam W, depth D, keel at y = 0, gunwale at y ≈ D (rising to the
 * bow). Both faces are built so the inside shows from above. `stern` is the transom's width fraction.
 */
export function hullGeo(L: number, W: number, D: number, stern = 0.62, segL = 12, segR = 7) {
  const pos: number[] = []
  const rows: { x: number; y: number; z: number }[][] = []
  for (let i = 0; i <= segL; i++) {
    const t = i / segL
    const z = -L / 2 + t * L
    const w = (W / 2) * (t < 0.62 ? stern + (1 - stern) * Math.sin(Math.min(1, t / 0.45) * Math.PI * 0.5) : Math.cos(((t - 0.62) / 0.38) * Math.PI * 0.5) ** 0.8)
    const sheer = D * (1 + 0.22 * t * t)
    const deep = D * (0.82 + 0.18 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5))
    const row: { x: number; y: number; z: number }[] = []
    for (let j = 0; j <= segR; j++) {
      const a = (j / segR) * Math.PI
      row.push({ x: -Math.cos(a) * w, y: sheer - Math.sin(a) ** 0.7 * deep, z })
    }
    rows.push(row)
  }
  const quad = (a: { x: number; y: number; z: number }, b: typeof a, c: typeof a, d: typeof a, flip: boolean) => {
    const v = flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c]
    for (const p of v) pos.push(p.x, p.y, p.z)
  }
  for (let i = 0; i < segL; i++)
    for (let j = 0; j < segR; j++) {
      quad(rows[i][j], rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1], false)
      const s = 0.94
      const sc = (p: { x: number; y: number; z: number }) => ({ x: p.x * s, y: p.y + (D - p.y) * (1 - s) * 0.5 + 0.03, z: p.z * 0.985 })
      quad(sc(rows[i][j]), sc(rows[i][j + 1]), sc(rows[i + 1][j]), sc(rows[i + 1][j + 1]), true)
    }
  // transom
  const r0 = rows[0]
  for (let j = 0; j < segR; j++) {
    const a = r0[j], b = r0[j + 1]
    const c = { x: 0, y: D, z: a.z }
    pos.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z, a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

/** An irregular flat floe/slab outline extruded `thick` m, top at y = top. */
export function floeGeo(seed: number, n = 9, thick = 0.5, top = 0.14) {
  const rand = rng(seed)
  const s = new THREE.Shape()
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (rand() - 0.5) * (3 / n)
    const rr = 0.62 + rand() * 0.45 + 0.12 * Math.sin(i * 2.3 + seed)
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false })
  g.rotateX(-Math.PI / 2)
  g.translate(0, top - thick, 0)
  return g
}

/** Paint a geometry with a colour per vertex from fn(x, y, z, ny) → [r, g, b] (sRGB 0..1). Non-indexed out. */
export function paint(src: THREE.BufferGeometry, fn: (x: number, y: number, z: number, ny: number) => THREE.Color) {
  const g = src.index ? src.toNonIndexed() : src
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
  if (!g.attributes.normal) g.computeVertexNormals()
  const p = g.attributes.position
  const n = g.attributes.normal
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const c = fn(p.getX(i), p.getY(i), p.getZ(i), n.getY(i))
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

/** Like paint, but one colour per triangle (from its centroid and face normal): crisp low-poly facets. */
export function paintFaces(src: THREE.BufferGeometry, fn: (x: number, y: number, z: number, ny: number) => THREE.Color) {
  const g = src.index ? src.toNonIndexed() : src
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
  g.computeVertexNormals()
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3()
  for (let i = 0; i + 2 < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1)
    c.fromBufferAttribute(p, i + 2)
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize()
    const k = fn((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3, n.y)
    for (let j = 0; j < 3; j++) col.set([k.r, k.g, k.b], (i + j) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

/** buildProp, plus extra pre-coloured geometries (position, normal, color; non-indexed) merged into the solid. */
export function buildPropWith(parts: Part[], extras: THREE.BufferGeometry[], glowExtras: THREE.BufferGeometry[] = []): Prop {
  const p = buildProp(parts)
  const solid = [p.solid, ...extras].filter((g): g is THREE.BufferGeometry => !!g)
  const gl = [p.glow, ...glowExtras].filter((g): g is THREE.BufferGeometry => !!g)
  const m = (list: THREE.BufferGeometry[]) => {
    if (!list.length) return null
    const g = list.length === 1 ? list[0] : mergeGeometries(list, false)
    g.computeBoundingSphere()
    return g
  }
  return { solid: m(solid), glow: m(gl) }
}

/** Bake a part list into world space at (x, y, z) with yaw `ry` (and optional tilt), for merged scenes. */
export function place(parts: Part[], x: number, y: number, z: number, ry = 0, s = 1, rx = 0, rz = 0): Part[] {
  const M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s))
  return parts.map((p) => {
    const l = new THREE.Matrix4().compose(
      new THREE.Vector3(...(p.pos ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0]))),
      typeof p.scale === 'number' ? new THREE.Vector3(p.scale, p.scale, p.scale) : new THREE.Vector3(...(p.scale ?? [1, 1, 1])),
    )
    const g = (p.geo.index ? p.geo.toNonIndexed() : p.geo.clone()).applyMatrix4(M.clone().multiply(l))
    return { geo: g, color: p.color, glow: p.glow, intensity: p.intensity }
  })
}
