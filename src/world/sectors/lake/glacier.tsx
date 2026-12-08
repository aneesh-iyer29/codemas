/**
 * The backdrop: the Icefall (a fluted blue curtain draped down the glacier lip's cliff, ice columns hugging its
 * face, a frozen runout fanning from its foot down to the Upper Tarn, frozen spray mounds), seracs tumbled along
 * the lip and the terrace risers, and crevasse lines across the glacier treads. The glacier's shape and colour
 * are the biome's terrain; this adds the crisp ice on top.
 *
 * The curtain is built from the terrain rather than a fixed profile: for each column across the fall and each
 * height up the cliff it finds where the cliff reaches that height (a binary search along the column), then
 * stands the ice off the rock toward the tree (more on the flutes, the ledges and the apron at the foot).
 * Every vertex but the skirt that tucks the foot into the snow ends at least CLEAR above the ground.
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { glacierBow, glacierHalfWidth, glacierOff, ICEFALL, RISERS } from '../biomes/lake'
import { groundHeight, rng } from '../../shape'
import { type Item } from '../scatter'
import { at, DEG, decalMaterial, iceMaterial, Props, shade } from './kit'
import { Marks } from './ice'
import { makeMound, makeSerac } from './props'

const A1 = Math.PI / 6
const OFF0 = ICEFALL.off / DEG - 4.7, OFF1 = ICEFALL.off / DEG + 4.7
/** How far every curtain vertex (bar the skirt) stays above the ground, in metres. */
export const CLEAR = 0.4
const NI = 84, NJ = 24

let _fallMat: THREE.MeshStandardMaterial | null = null
/** The icefall's ice glows a little more: its face is in the low sun's shadow most of the day. */
function fallMaterial() {
  if (!_fallMat) {
    _fallMat = iceMaterial().clone()
    _fallMat.emissive = new THREE.Color('#2b7d9c')
    _fallMat.emissiveIntensity = 0.5
    _fallMat.envMapIntensity = 0.8
  }
  return _fallMat
}

const _deep = new THREE.Color('#5fa9c4'), _ice = new THREE.Color('#9fd4e6'), _frost = new THREE.Color(0.9, 0.96, 0.99)
/** Deep blue ice low down and in the recesses, clear ice up the face, frosted white only at the very lip. */
function iceGrade(t: number, bulge: number, out: THREE.Color) {
  out.copy(_deep).lerp(_ice, THREE.MathUtils.smoothstep(t, 0.04, 0.62) * (0.5 + 0.5 * bulge))
  out.lerp(_frost, THREE.MathUtils.smoothstep(t, 0.9, 1.0) * 0.85)
  out.offsetHSL(0, 0, (bulge - 0.5) * 0.08)
}

// ---------------------------------------------------------------------------------------------------------
// the cliff, read from the terrain

const gAt = (r: number, off: number) => {
  const [x, z] = at(r, off)
  return groundHeight(x, z)
}
const RB = ICEFALL.r0 - 8
/** Radius at which the cliff along column c reaches height y: it climbs monotonically from the foot to the brink. */
function isoR(y: number, c: Col) {
  let lo = RB, hi = c.rTop
  const off = c.off
  if (gAt(lo, off) >= y) return lo
  if (gAt(hi, off) <= y) return hi
  for (let k = 0; k < 20; k++) {
    const m = (lo + hi) * 0.5
    if (gAt(m, off) < y) lo = m
    else hi = m
  }
  return (lo + hi) * 0.5
}

/** One column of the fall: where it is, the foot and lip heights, the brink, how far it is from the ends. */
type Col = { s: number; off: number; yb: number; ylip: number; rTop: number; edge: number }
function frame(s: number): Col {
  const off = OFF0 + (OFF1 - OFF0) * s
  const edge = THREE.MathUtils.smoothstep(Math.min(s, 1 - s), 0, 0.12) // 0 at the ends, 1 inside
  const yb = gAt(ICEFALL.r0 - 1, off)
  let top = -1e9, rTop = ICEFALL.r1
  for (let r = ICEFALL.r1 - 8; r <= ICEFALL.r1 + 8; r += 0.5) {
    const g = gAt(r, off)
    if (g > top) [top, rTop] = [g, r]
  }
  return { s, off, yb, ylip: yb + (top - 0.35 - yb) * (0.7 + 0.3 * edge), rTop, edge }
}
/** 0..1: the fluting across the fall (pillars and recesses). */
const flute = (s: number) => {
  const i = s * NI
  return 0.5 + 0.25 * Math.sin(i * 0.95 + 0.8 * Math.sin(i * 0.31)) + 0.25 * Math.sin(i * 0.43 + 1.3)
}
/** 0..1: frozen cascade ledges, bands that bulge out of the face. */
const ledge = (s: number, t: number) => Math.max(0, Math.sin(t * 13.5 + 1.1 * Math.sin(s * 9.7))) ** 3
/** How far the ice stands off the rock toward the tree at (s, t): flutes, ledges, a bulging apron at the foot. */
function standOff(c: Col, t: number) {
  const f = flute(c.s)
  const body = 0.8 + f * 1.9 * (0.45 + 0.55 * t) + 2.4 * (1 - t) ** 3 + 0.7 * ledge(c.s, t) * (0.5 + f) + 1.1 * THREE.MathUtils.smoothstep(t, 0.84, 0.94)
  return 0.35 + (body - 0.35) * c.edge // the ends lie close on the rock
}
/** A point on the curtain's face: column c, fraction t of the way from the foot to the lip. Near the lip,
 * where the cliff rounds over, the ice rides a little higher so no face cuts into the shoulder between rows. */
function surf(c: Col, t: number, wob = 0) {
  const y = c.yb + (c.ylip - c.yb) * t
  const r = isoR(y, c) - standOff(c, t)
  const [x, z] = at(r, c.off + wob)
  return { x, y: Math.max(y, groundHeight(x, z) + CLEAR + 0.5 * THREE.MathUtils.smoothstep(t, 0.85, 1)), z, r }
}

/** Clearance check of the last curtain built (vertices bar the skirt): count, lowest clearance, how many under CLEAR. */
export const curtainAudit = { verts: 0, minClear: Infinity, low: 0 }

type P = { x: number; y: number; z: number; t: number; b: number }
/** The curtain: a grid draped from the cliff's foot up over the lip, fluted into pillars, banded by ledges. */
function curtain() {
  const rows: P[][] = [] // rows[i] = column i from the skirt (k 0) through the face to the cap over the lip
  for (let i = 0; i <= NI; i++) {
    const c = frame(i / NI)
    const f = flute(c.s)
    const col: P[] = []
    const face: P[] = []
    for (let j = 0; j <= NJ; j++) {
      const t = 1 - (1 - j / NJ) ** 1.4 // rows closer together toward the lip, where the cliff rounds over
      const p = surf(c, t, Math.sin(j * 0.9 + i) * 0.03)
      face.push({ x: p.x, y: p.y, z: p.z, t, b: Math.min(1, f * 0.75 + ledge(c.s, t) * 0.4) })
    }
    // the skirt tucks the foot into the snow; the cap rolls back over the lip onto the glacier
    const foot = face[0]
    col.push({ ...foot, y: groundHeight(foot.x, foot.z) - 1 })
    col.push(...face)
    for (const [dr, lift] of [[0.8, 0.85], [4, 0.6]]) {
      const [cx, cz] = at(isoR(c.ylip, c) + dr, c.off)
      col.push({ x: cx, y: groundHeight(cx, cz) + CLEAR + lift, z: cz, t: 1, b: 0.5 })
    }
    rows.push(col)
  }
  // audit every vertex but the skirt
  curtainAudit.verts = 0
  curtainAudit.minClear = Infinity
  curtainAudit.low = 0
  for (const col of rows)
    for (let k = 1; k < col.length; k++) {
      const p = col[k]
      const cl = p.y - groundHeight(p.x, p.z)
      curtainAudit.verts++
      curtainAudit.minClear = Math.min(curtainAudit.minClear, cl)
      if (cl < CLEAR - 0.01) curtainAudit.low++
    }
  const pos: number[] = [], colr: number[] = []
  const c = new THREE.Color()
  const put = (p: P) => {
    pos.push(p.x, p.y, p.z)
    iceGrade(p.t, p.b, c)
    colr.push(c.r, c.g, c.b)
  }
  for (let i = 0; i < NI; i++)
    for (let k = 0; k < rows[i].length - 1; k++) {
      const a = rows[i][k], b = rows[i + 1][k], cc = rows[i][k + 1], d = rows[i + 1][k + 1]
      put(a)
      put(cc)
      put(b)
      put(b)
      put(cc)
      put(d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3))
  g.computeVertexNormals()
  // make sure the faces look toward the tree
  const n = g.attributes.normal, p = g.attributes.position
  const k = Math.floor(p.count / 2)
  if (n.getX(k) * p.getX(k) + n.getZ(k) * p.getZ(k) > 0) {
    const a = p.array as Float32Array, cl = g.attributes.color.array as Float32Array
    for (let i = 0; i < a.length; i += 9)
      for (let q = 0; q < 3; q++) {
        ;[a[i + 3 + q], a[i + 6 + q]] = [a[i + 6 + q], a[i + 3 + q]]
        ;[cl[i + 3 + q], cl[i + 6 + q]] = [cl[i + 6 + q], cl[i + 3 + q]]
      }
    g.computeVertexNormals()
  }
  return g
}

/**
 * A fluted ice column hugging the curtain at fraction s across the fall, `h` tall from the foot, base radius
 * `rad`: at every height its axis sits just proud of the curtain's face, so it leans back with the cliff.
 */
function iceColumn(s: number, h: number, rad: number, seed: number) {
  const c = frame(s)
  const g = new THREE.CylinderGeometry(rad * 0.5, rad, h + 1.2, 10, 14).translate(0, (h + 1.2) / 2 - 1.2, 0)
  const p = g.attributes.position
  const a = A1 + c.off * DEG
  const fx = -Math.sin(a), fz = Math.cos(a) // toward the tree
  const tx = Math.cos(a), tz = Math.sin(a) // along the cliff
  const span = c.ylip - c.yb
  for (let i = 0; i < p.count; i++) {
    let lx = p.getX(i), lz = p.getZ(i)
    const ly = p.getY(i)
    const yy = Math.max(0, ly)
    const t = Math.min(1, yy / span)
    const k = 1 + 0.16 * Math.sin(Math.atan2(lz, lx) * 7 + seed) + 0.1 * Math.sin(t * 9 + seed)
    lx *= k
    lz *= k
    const radY = rad * (1 - 0.5 * (yy / h))
    const r = isoR(c.yb + yy, c) - standOff(c, t) - radY * 0.7
    const [bx, bz] = at(r, c.off)
    p.setXYZ(i, bx + lx * tx + lz * fx, c.yb + ly, bz + lx * tz + lz * fz)
  }
  g.computeVertexNormals()
  return shade(g, (_x, y, _z, out) => iceGrade(Math.min(1, Math.max(0, (y - c.yb) / span)), 0.8, out))
}

function icefallGeometry() {
  const R = rng(4401)
  const parts: THREE.BufferGeometry[] = [curtain()]
  // columns hugging the face: most run nearly the full height of the cliff, a few are broken off short
  for (let k = 0; k < 12; k++) {
    const s = 0.1 + (k / 11) * 0.8 + (R() - 0.5) * 0.04
    const c = frame(s)
    const full = c.ylip - c.yb - 0.8
    const h = k % 4 === 1 ? full * (0.4 + R() * 0.2) : full * (0.74 + R() * 0.26)
    parts.push(iceColumn(s, h, 1.3 + R() * 1.1, k))
  }
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!
  g.computeBoundingSphere()
  return g
}

// ---------------------------------------------------------------------------------------------------------
// ground marks: crevasses on the glacier, the frozen runout below the fall

/** Radius of a point at fraction f across the glacier that lies `d` m up-glacier of riser rk (risers bow). */
const bowed = (rk: number, f: number, d: number) => rk + d - glacierBow(f)

function marks() {
  const m = new Marks()
  const R = rng(4402)
  // crevasse fields where the ice stretches over the top of each icefall, and a few near the snout
  const fields: [number, number][] = RISERS.map((rk) => [rk + 7, 5] as [number, number]).concat([[603, 3]])
  for (const [base, n] of fields) {
    for (let c = 0; c < n; c++) {
      const d = c * 4.2 + R() * 2
      const d0 = -0.86 + R() * 0.55, d1 = Math.min(0.88, d0 + 0.45 + R() * 0.9)
      const pts: [number, number][] = []
      for (let s = 0; s <= 14; s++) {
        const f = d0 + ((d1 - d0) * s) / 14
        const r = bowed(base, f, d)
        const off = glacierOff(r) + (f * glacierHalfWidth(r)) / r
        pts.push(at(r, off / DEG))
      }
      const w = 1.1 + R() * 1.5
      m.ribbon(pts, w + 1.3, (x, z) => groundHeight(x, z) + 0.3, [0.55, 0.76, 0.87])
      m.ribbon(pts, w, (x, z) => groundHeight(x, z) + 0.36, [0.12, 0.3, 0.46])
    }
  }
  // the frozen runout: tongues of blue ice fanning from the fall's foot across the shelf and down onto the tarn
  for (const [o0, o1, w] of [[2.2, 2.0, 11], [0.2, -1.4, 6.5], [4.4, 5.6, 7], [-1.6, -2.4, 4], [6.0, 7.2, 4.5]] as const) {
    const pts: [number, number][] = []
    for (let s = 0; s <= 12; s++) {
      const r = ICEFALL.r0 - 1 - s * 3.1
      pts.push(at(r, o0 + (o1 - o0) * (s / 12) + Math.sin(s * 0.9 + o0) * 0.25))
    }
    m.ribbon(pts, w + 2.4, (x, z) => groundHeight(x, z) + 0.1, [0.62, 0.82, 0.9])
    m.ribbon(pts, w, (x, z) => groundHeight(x, z) + 0.14, [0.36, 0.66, 0.8])
  }
  return m.geometry()
}

export function Glacier() {
  const { fall, cracks, mounds, seracs } = useMemo(() => {
    const R = rng(4403)
    const mounds: Item[] = []
    for (let k = 0; k < 18; k++) {
      const off = OFF0 + 0.3 + R() * (OFF1 - OFF0 - 0.6)
      const r = ICEFALL.r0 - 6 - R() * 13
      const [x, z] = at(r, off)
      const s = 2.4 + R() * 4.2
      mounds.push({ x, y: groundHeight(x, z) - s * 0.25, z, sx: s * (1 + R() * 0.4), sy: s * (0.55 + R() * 0.35), sz: s, ry: R() * 6 })
    }
    const seracs: Item[] = []
    const addSerac = (r: number, offRad: number, big: number, sink = 1.2) => {
      const [x, z] = at(r, offRad / DEG)
      const w = (2.5 + R() * 3.5) * big
      seracs.push({ x, y: groundHeight(x, z) - Math.min(2.3, sink + R() * 1.4 * big), z, sx: w, sy: (2.6 + R() * 5.4) * big, sz: w * (0.7 + R() * 0.5), ry: R() * 6, rx: (R() - 0.5) * 0.8, rz: (R() - 0.5) * 0.8 })
    }
    // tumbled back from the lip in broken clumps (a few singles), never a row along the brink
    for (let k = 0; k < 13; k++) {
      const r0 = ICEFALL.r1 + 7 + R() * 24
      const W = glacierHalfWidth(r0)
      const off0 = glacierOff(r0) + ((R() * 2 - 1) * 0.85 * W) / r0
      const n = k % 4 === 0 ? 1 : 2 + Math.floor(R() * 3)
      for (let q = 0; q < n; q++) addSerac(r0 + (R() - 0.5) * 9, off0 + ((R() - 0.5) * 12) / r0, 0.7 + R() * 0.55)
    }
    // tumbling down each icefall (riser) in broken clumps, not rows, and plenty strewn over the treads
    for (const rk of RISERS)
      for (let s = 0; s < 30; s++) {
        const f = R() * 1.84 - 0.92
        if (Math.sin(f * 7.3 + rk * 0.37) + Math.sin(f * 13.1 - rk) < -0.6) continue
        const r = bowed(rk, f, (R() - 0.5) * 26)
        addSerac(r, glacierOff(r) + (f * glacierHalfWidth(r)) / r, (0.75 + (rk - 640) / 500) * (0.7 + R() * 0.6))
      }
    for (let s = 0; s < 64; s++) {
      const r = 600 + R() * 235
      addSerac(r, glacierOff(r) + ((R() * 2 - 1) * 0.85 * glacierHalfWidth(r)) / r, 0.35 + R() * 0.4)
    }
    const fall = icefallGeometry()
    if (import.meta.env.DEV && curtainAudit.low > 0) console.warn(`icefall: ${curtainAudit.low} of ${curtainAudit.verts} curtain vertices are less than ${CLEAR} m above the ground`)
    return { fall, cracks: marks(), mounds, seracs }
  }, [])
  const moundProp = useMemo(makeMound, [])
  const seracProp = useMemo(() => makeSerac(5), [])
  return (
    <group name="icefall-glacier">
      <mesh name="air-icefall" geometry={fall} material={fallMaterial()} castShadow receiveShadow />
      <mesh name="crevasses" geometry={cracks} material={decalMaterial()} />
      <Props name="spray-mounds" prop={moundProp} items={mounds} />
      <Props name="seracs" prop={seracProp} items={seracs} material={iceMaterial()} />
    </group>
  )
}

/** Colliders along the icefall's foot, for the sector's StaticColliders. */
export function icefallColliders() {
  const out: { kind: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; ry: number }[] = []
  for (let k = 0; k <= 12; k++) {
    const off = OFF0 + 0.4 + (k / 12) * (OFF1 - OFF0 - 0.8)
    const [x, z] = at(ICEFALL.r0 - 0.5, off)
    out.push({ kind: 'box', x, y: groundHeight(x, z) + 6, z, hx: 4.6, hy: 7, hz: 1.6, ry: -(30 + off) * DEG })
  }
  return out
}

/** For checks: the icefall's merged geometry (curtain + columns), built exactly as the sector builds it. */
export const icefallForCheck = icefallGeometry
