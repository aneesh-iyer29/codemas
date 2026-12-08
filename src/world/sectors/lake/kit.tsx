/**
 * Lake-sector helpers: primitive builders for props, a cheap seeded scatter (ground height only for accepted
 * points), sector materials (glossy ice, smoke) and an instancing wrapper whose glow isn't tinted by the
 * per-instance paint colour.
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { groundHeight, rng } from '../../shape'
import { blocked } from '../frame'
import { glowMaterial, InstancedProps, type Item, type Part, type Prop, propMaterial, propMaterialBare } from '../scatter'

export type V3 = [number, number, number]
export const HOUR = 1
const A1 = Math.PI / 6
export const DEG = Math.PI / 180

/** World x, z at radius r and `offDeg` degrees off the sector's centre line (no ground lookup). */
export function at(r: number, offDeg: number): [number, number] {
  const a = A1 + offDeg * DEG
  return [Math.sin(a) * r, -Math.cos(a) * r]
}
/** Radius and offset (degrees) of a world point in this sector's frame. */
export function polarOf(x: number, z: number) {
  let d = Math.atan2(x, -z) - A1
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return { r: Math.hypot(x, z), off: d / DEG }
}

// ---------------------------------------------------------------------------------------------------------
// primitive parts

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
export const cyl = (rt: number, rb: number, h: number, seg = 6, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)
export const cone = (r: number, h: number, seg = 6, open = false) => new THREE.ConeGeometry(r, h, seg, 1, open)
export const sph = (r: number, ws = 8, hs = 6) => new THREE.SphereGeometry(r, ws, hs)
export const ico = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d)
export const dome = (r: number, ws = 10, hs = 4) => new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, 0, Math.PI / 2)
export const disc = (r: number, seg = 10) => new THREE.CircleGeometry(r, seg).rotateX(-Math.PI / 2)
export const torus = (r: number, t: number, rs = 4, ts = 10, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc)

const UP = new THREE.Vector3(0, 1, 0)
const _d = new THREE.Vector3()
const _q = new THREE.Quaternion()
/** A tapered rod from a to b (radius r0 at a, r1 at b): branches, twigs, poles, legs, rails. */
export function stick(a: V3, b: V3, r0: number, r1: number, color: THREE.ColorRepresentation, seg = 5, open = true): Part {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const len = _d.length()
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, open).translate(0, len / 2, 0)
  g.applyQuaternion(_q.setFromUnitVectors(UP, _d.normalize()))
  g.translate(a[0], a[1], a[2])
  return { geo: g, color }
}

/** Seeded random helpers for prop building. */
export function rand(seed: number) {
  const r = rng(seed)
  return {
    r,
    range: (a: number, b: number) => a + (b - a) * r(),
    pick: <T,>(arr: readonly T[]) => arr[Math.floor(r() * arr.length) % arr.length],
  }
}

/** Squash/shift every vertex of a geometry by a function of its position (organic shapes). */
export function warp(g: THREE.BufferGeometry, f: (v: THREE.Vector3) => void) {
  const p = g.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    f(v)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

/**
 * Give a geometry per-vertex colours from a function of its (local) position: for props whose colour should
 * grade (icefalls, glacier ice, spray). Returns a non-indexed geometry with position, normal and color only.
 */
export function shade(src: THREE.BufferGeometry, f: (x: number, y: number, z: number, out: THREE.Color) => void) {
  const g = src.index ? src.toNonIndexed() : src.clone()
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
  if (!g.attributes.normal) g.computeVertexNormals()
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    f(p.getX(i), p.getY(i), p.getZ(i), c)
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

// ---------------------------------------------------------------------------------------------------------
// placement

export type Spot = { x: number; y: number; z: number; r: number; off: number; t: number; u: number }

/**
 * Up to n seeded points over the sector between r0 and r1 (and offDeg range), spread evenly by area. Filters run
 * on x/z first; the ground height is looked up only for accepted points (cheap at load).
 */
export function scatter(
  seed: number,
  n: number,
  o: {
    r0: number
    r1: number
    off0?: number
    off1?: number
    spacing?: number
    pad?: number
    density?: (x: number, z: number, r: number, off: number) => number
    filter?: (x: number, z: number, r: number, off: number) => boolean
    ignoreBlocked?: boolean
    tries?: number
    avoid?: Spot[][]
    avoidR?: number
  },
): Spot[] {
  const rnd = rng(seed)
  const off0 = o.off0 ?? -13.6, off1 = o.off1 ?? 13.6
  const out: Spot[] = []
  const sp2 = (o.spacing ?? 0) ** 2
  const cell = Math.max(o.spacing ?? 0, 2)
  const grid = new Map<number, Spot[]>()
  const key = (x: number, z: number) => Math.floor(x / cell) * 73856 + Math.floor(z / cell)
  const avoid = o.avoid?.flat() ?? []
  const av2 = (o.avoidR ?? 0) ** 2
  const a0 = o.r0 * o.r0, a1 = o.r1 * o.r1
  const tries = n * (o.tries ?? 14)
  for (let i = 0; i < tries && out.length < n; i++) {
    const r = Math.sqrt(a0 + rnd() * (a1 - a0))
    const off = off0 + rnd() * (off1 - off0)
    const t = rnd(), u = rnd(), d = rnd()
    const [x, z] = at(r, off)
    if (!o.ignoreBlocked && blocked(x, z, o.pad ?? 0)) continue
    if (o.filter && !o.filter(x, z, r, off)) continue
    if (o.density && d > o.density(x, z, r, off)) continue
    if (sp2) {
      const cx = Math.floor(x / cell), cz = Math.floor(z / cell)
      let hit = false
      for (let a = -1; a <= 1 && !hit; a++)
        for (let b = -1; b <= 1 && !hit; b++) {
          const list = grid.get((cx + a) * 73856 + cz + b)
          if (list) for (const p of list) if ((p.x - x) ** 2 + (p.z - z) ** 2 < sp2) hit = true
        }
      if (hit) continue
    }
    if (av2 && avoid.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < av2)) continue
    const s: Spot = { x, y: groundHeight(x, z), z, r, off, t, u }
    out.push(s)
    if (sp2) {
      const k = key(x, z)
      const list = grid.get(k)
      if (list) list.push(s)
      else grid.set(k, [s])
    }
  }
  return out
}

/** Points in a disc around (cx, cz), seeded; filter on x/z before the ground lookup. */
export function cluster(cx: number, cz: number, radius: number, seed: number, n: number, o: { spacing?: number; filter?: (x: number, z: number) => boolean; ignoreBlocked?: boolean; inner?: number } = {}): Spot[] {
  const rnd = rng(seed)
  const out: Spot[] = []
  const sp2 = (o.spacing ?? 0) ** 2
  for (let i = 0; i < n * 14 && out.length < n; i++) {
    const a = rnd() * Math.PI * 2
    const inner = o.inner ?? 0
    const d = Math.sqrt(inner * inner + rnd() * (radius * radius - inner * inner))
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d
    const t = rnd(), u = rnd()
    if (!o.ignoreBlocked && blocked(x, z)) continue
    if (o.filter && !o.filter(x, z)) continue
    if (sp2 && out.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < sp2)) continue
    const p = polarOf(x, z)
    out.push({ x, y: groundHeight(x, z), z, r: p.r, off: p.off, t, u })
  }
  return out
}

/** Points every `step` m along a polyline (x, z pairs), offset sideways, seeded jitter. */
export function along(pts: [number, number][], step: number, side = 0, jitter = 0, seed = 1): Spot[] {
  const rnd = rng(seed)
  const out: Spot[] = []
  let carry = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
    const len = Math.hypot(bx - ax, bz - az)
    if (len < 1e-6) continue
    const dx = (bx - ax) / len, dz = (bz - az) / len
    let d = carry
    for (; d < len; d += step) {
      const j = (rnd() * 2 - 1) * jitter
      const x = ax + dx * d - dz * (side + j), z = az + dz * d + dx * (side + j)
      const p = polarOf(x, z)
      out.push({ x, y: groundHeight(x, z), z, r: p.r, off: p.off, t: rnd(), u: rnd() })
    }
    carry = d - len
  }
  return out
}

/** Minimum ground height over a footprint (for sinking props so no side hovers on a slope). */
export function groundMin(x: number, z: number, rad: number) {
  let m = groundHeight(x, z)
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2
    m = Math.min(m, groundHeight(x + Math.cos(a) * rad, z + Math.sin(a) * rad))
  }
  return m
}

// ---------------------------------------------------------------------------------------------------------
// materials

let _ice: THREE.MeshStandardMaterial | null = null
/** Glossy vertex-coloured ice (sheets, slabs, columns): reflects the sky, never goes murky in shadow. */
export function iceMaterial() {
  if (!_ice) {
    _ice = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.04, emissive: new THREE.Color('#123f52'), emissiveIntensity: 0.55, envMapIntensity: 1.25 })
  }
  return _ice
}
let _sheet: THREE.MeshStandardMaterial | null = null
/**
 * Ice for ground-hugging sheets: rougher and less mirror-like than the ice props (seen at grazing angles it
 * would otherwise just reflect the pale sky), pulled forward in depth so it never flickers against the bed.
 */
export function sheetMaterial() {
  if (!_sheet) {
    _sheet = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0, emissive: new THREE.Color('#0f3c50'), emissiveIntensity: 0.5, envMapIntensity: 0.55 })
    _sheet.polygonOffset = true
    _sheet.polygonOffsetFactor = -2
    _sheet.polygonOffsetUnits = -6
  }
  return _sheet
}
let _decal: THREE.MeshStandardMaterial | null = null
/** Marks lying on the ice (cracks, bubbles, skate tracks, holes): pulled further forward than the sheet. */
export function decalMaterial() {
  if (!_decal) {
    _decal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 })
  }
  return _decal
}
let _smoke: THREE.MeshStandardMaterial | null = null
/**
 * Chimney smoke: faint, matte, and soft at the edges (the opacity falls away where a puff turns from the
 * camera), so puffs read as wisps rather than glassy balls.
 */
export function smokeMaterial() {
  if (!_smoke) {
    _smoke = new THREE.MeshStandardMaterial({ color: '#e9ebf0', roughness: 1, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, envMapIntensity: 0.2 })
    _smoke.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n  diffuseColor.a *= smoothstep(0.05, 0.75, abs(dot(normal, normalize(vViewPosition))));',
      )
    }
    _smoke.customProgramCacheKey = () => 'lake-smoke-soft'
  }
  return _smoke
}

// ---------------------------------------------------------------------------------------------------------
// instancing

/**
 * Like PropInstances, but per-instance colours paint only the solid part (glow stays its own colour), and the
 * solid part may use a custom material (e.g. glossy ice).
 */
export function Props({ prop, items, name, cull, cell, castShadow = false, snow = true, material }: { prop: Prop; items: Item[]; name: string; cull?: number; cell?: number; castShadow?: boolean; snow?: boolean; material?: THREE.Material }) {
  const plain = useMemo(() => (items.some((i) => i.color !== undefined) ? items.map(({ color: _c, ...rest }) => rest) : items), [items])
  if (!items.length) return null
  return (
    <>
      {prop.solid && <InstancedProps name={name} geometry={prop.solid} material={material ?? (snow ? propMaterial() : propMaterialBare())} items={items} castShadow={castShadow} cull={cull} cell={cell} />}
      {prop.glow && <InstancedProps name={`${name}~glow`} geometry={prop.glow} material={glowMaterial()} items={plain} receiveShadow={false} cull={cull} cell={cell} />}
    </>
  )
}
