/**
 * Shared toolkit for dressing the world cheaply. The rule of thumb: detail comes from MANY instances of a
 * FEW prop types, and every prop type is one or two draw calls.
 *
 *  - scatterWedge()      seeded, spacing-aware points over a sector's wedge (skips POI pads, paths, spawn and the
 *                        rail corridor).
 *  - buildProp()         merge many primitive parts (each with its own colour) into one vertex-coloured
 *                        geometry, plus an optional glowing part (lit windows, lanterns, crystals).
 *  - <PropInstances>     draw a built prop at many places: 1 draw call for the solid part, 1 for the glow.
 *  - <InstancedProps>    the same for a plain geometry + material, with optional per-instance colours.
 *  - cull                hide small props in ~140 m chunks once the camera is farther than `cull` metres.
 *  - groundDisc/Strip    world-space meshes that hug the terrain (ice sheets, moss, ponds, roads, rivers).
 *  - <StaticColliders>   many simple colliders in a single fixed rigid body (<FixedColliders>: any collider props).
 *
 * Everything here works in WORLD coordinates unless you put it inside a transformed group yourself.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RigidBody, type RapierCollider, type RapierRigidBody, useRapier } from '@react-three/rapier'
import type { ColliderDesc } from '@dimforge/rapier3d-compat'
import { groundHeight, rng } from '../shape'
import { railBlocked } from '../rail/route'
import { tagCollider } from '../../activity/colliders'
import { makeSnowyMaterial } from '../materials'
import { blocked, polar, SECTOR_HALF } from './frame'

type V3 = [number, number, number]

// ---------------------------------------------------------------------------------------------------------
// Placement

export type Spot = { x: number; y: number; z: number; r: number; off: number; t: number; u: number }
/**
 * A scatterWedge point. `i` is its index among the call's accepted points before the rail corridor drops any, so a
 * caller that picks a point's variant from `p.i` or draws its values from `rng(seed + p.i)` (rather than from one
 * stream shared by every returned point) keeps each point's look whatever the corridor removes. Drawing from a shared
 * stream per returned point reshuffles every later point when one is dropped; such a caller can pass `flagRail` and
 * make a flagged point's draws without placing anything. `rail` is set only under `flagRail`.
 */
export type WedgeSpot = Spot & { i: number; rail?: boolean }

export type ScatterOpts = {
  /** inner/outer radius from the tree (m) */
  r0: number
  r1: number
  /** fraction of the sector's half-angle to use (1 = right up to the border); default 0.92 */
  edge?: number
  /** extra keep-out around POI pads / spawn / paths (m), see frame.blocked(); default 0 */
  pad?: number
  /** minimum distance between points of THIS call (m); default 0 */
  spacing?: number
  /** acceptance probability 0..1 at a point — use it to cluster things (noise) or fade with radius */
  density?: (x: number, z: number, r: number, off: number) => number
  /** hard filter: return false to reject a point */
  filter?: (x: number, z: number, r: number, off: number) => boolean
  /** ignore frame.blocked() (e.g. for backdrop beyond the play area, or things that line a path) */
  ignoreBlocked?: boolean
  /** attempts per wanted point; default 12 */
  tries?: number
  /**
   * keep the rail corridor's points, flagged `rail: true`, instead of dropping them: for a caller that draws per point
   * from one shared stream, so it can make a flagged point's draws, place nothing, and leave the rest of the wedge
   * exactly as it was before the corridor
   */
  flagRail?: boolean
}

/**
 * Up to `n` points spread evenly by AREA over the wedge of sector `hour` between r0 and r1. Deterministic for
 * a given seed. `t` and `u` are extra random numbers per point (0..1) for size/rotation/variant choices.
 * Points in the rail corridor (railBlocked with the same pad, even with ignoreBlocked) are dropped after all the
 * draws (or flagged, with `flagRail`), so every other point keeps its place, its t and u, and its `i` (see WedgeSpot).
 */
export function scatterWedge(hour: number, seed: number, n: number, o: ScatterOpts): WedgeSpot[] {
  const rand = rng(seed)
  const edge = (o.edge ?? 0.92) * SECTOR_HALF
  const out: WedgeSpot[] = []
  const cell = Math.max(o.spacing ?? 0, 1)
  const grid = new Map<string, Spot[]>()
  const key = (x: number, z: number) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`
  const near = (x: number, z: number) => {
    if (!o.spacing) return false
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const b = grid.get(`${cx + i},${cz + j}`)
        if (b) for (const p of b) if ((p.x - x) ** 2 + (p.z - z) ** 2 < o.spacing * o.spacing) return true
      }
    return false
  }
  const tries = n * (o.tries ?? 12)
  const a0 = o.r0 * o.r0, a1 = o.r1 * o.r1
  for (let i = 0; i < tries && out.length < n; i++) {
    const r = Math.sqrt(a0 + rand() * (a1 - a0))
    const off = (rand() * 2 - 1) * edge
    const t = rand(), u = rand(), d = rand()
    const p = polar(hour, r, off)
    if (!o.ignoreBlocked && blocked(p.x, p.z, o.pad ?? 0)) continue
    if (o.filter && !o.filter(p.x, p.z, r, off)) continue
    if (o.density && d > o.density(p.x, p.z, r, off)) continue
    if (near(p.x, p.z)) continue
    const s: WedgeSpot = { x: p.x, y: p.y, z: p.z, r, off, t, u, i: out.length }
    out.push(s)
    if (o.spacing) {
      const k = key(p.x, p.z)
      const b = grid.get(k)
      if (b) b.push(s)
      else grid.set(k, [s])
    }
  }
  if (!o.flagRail) return out.filter((s) => !railBlocked(s.x, s.z, o.pad ?? 0))
  for (const s of out) if (railBlocked(s.x, s.z, o.pad ?? 0)) s.rail = true
  return out
}

/** Points every `step` metres along the sector's centre line (its trodden path), offset `side` m sideways. */
export function alongPath(hour: number, r0: number, r1: number, step: number, side: number) {
  const out: Spot[] = []
  for (let r = r0, i = 0; r <= r1; r += step, i++) {
    const s = i % 2 ? side : -side
    const p = polar(hour, r, Math.asin(Math.max(-1, Math.min(1, s / r))))
    out.push({ ...p, r, off: s / r, t: (i * 0.618) % 1, u: (i * 0.382) % 1 })
  }
  return out
}

/** Up to `n` points in a disc (clusters: a hamlet, a grove, a rock garden), skipping blocked ground. */
export function scatterDisc(cx: number, cz: number, radius: number, seed: number, n: number, o: { spacing?: number; ignoreBlocked?: boolean; pad?: number; filter?: (x: number, z: number) => boolean; tries?: number } = {}) {
  const rand = rng(seed)
  const out: Spot[] = []
  const tries = n * (o.tries ?? 12)
  for (let i = 0; i < tries && out.length < n; i++) {
    const a = rand() * Math.PI * 2
    const d = Math.sqrt(rand()) * radius
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d
    const t = rand(), u = rand()
    if (!o.ignoreBlocked && blocked(x, z, o.pad ?? 0)) continue
    if (o.filter && !o.filter(x, z)) continue
    if (o.spacing && out.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < o.spacing! ** 2)) continue
    const r = Math.hypot(x, z)
    out.push({ x, y: groundHeight(x, z), z, r, off: 0, t, u })
  }
  return out
}

/** Points every `step` m along a polyline of [x, z] pairs, `side` m to its left (−) or right (+). */
export function scatterAlong(pts: [number, number][], step: number, side = 0, jitter = 0, seed = 1) {
  const rand = rng(seed)
  const out: Spot[] = []
  let next = 0 // distance into the current segment of the next point
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
    const len = Math.hypot(bx - ax, bz - az)
    if (len < 1e-6) continue
    const dx = (bx - ax) / len, dz = (bz - az) / len
    let d = next
    for (; d < len; d += step) {
      const j = (rand() * 2 - 1) * jitter
      const x = ax + dx * d - dz * (side + j), z = az + dz * d + dx * (side + j)
      out.push({ x, y: groundHeight(x, z), z, r: Math.hypot(x, z), off: 0, t: rand(), u: rand() })
    }
    next = d - len
  }
  return out
}

/** Ground height with a lift, as a position triple. */
export const onGround = (x: number, z: number, lift = 0): V3 => [x, groundHeight(x, z) + lift, z]

/** Terrain slope at (x, z) in degrees (0 = flat). Use it to keep buildings and ponds on level ground. */
export function slopeAt(x: number, z: number) {
  const e = 1
  const gx = (groundHeight(x + e, z) - groundHeight(x - e, z)) / (2 * e)
  const gz = (groundHeight(x, z + e) - groundHeight(x, z - e)) / (2 * e)
  return (Math.atan(Math.hypot(gx, gz)) * 180) / Math.PI
}

/** Yaw (rotation about Y) that turns a prop's local +Z from (x, z) toward (tx, tz). */
export const yawToward = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z)

/** Yaw that turns a prop's local +Z toward the tree (the centre of the world). */
export const yawToTree = (x: number, z: number) => Math.atan2(-x, -z)

// ---------------------------------------------------------------------------------------------------------
// Instances

export type Item = {
  x: number
  y: number
  z: number
  /** uniform scale, or per-axis sx/sy/sz */
  s?: number
  sx?: number
  sy?: number
  sz?: number
  rx?: number
  ry?: number
  rz?: number
  /** per-instance colour (multiplies vertex colours / material colour) */
  color?: THREE.ColorRepresentation
}

const _o = new THREE.Object3D()
const _c = new THREE.Color()
function writeInstances(mesh: THREE.InstancedMesh, items: Item[]) {
  const colored = items.some((it) => it.color !== undefined)
  items.forEach((it, i) => {
    _o.position.set(it.x, it.y, it.z)
    _o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
    const s = it.s ?? 1
    _o.scale.set(it.sx ?? s, it.sy ?? s, it.sz ?? s)
    _o.updateMatrix()
    mesh.setMatrixAt(i, _o.matrix)
    if (colored) mesh.setColorAt(i, _c.set(it.color ?? '#ffffff'))
  })
  mesh.count = items.length
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.computeBoundingBox()
  mesh.computeBoundingSphere()
}

function Chunk({ geometry, material, items, castShadow, receiveShadow }: { geometry: THREE.BufferGeometry; material: THREE.Material; items: Item[]; castShadow: boolean; receiveShadow: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    if (ref.current) writeInstances(ref.current, items)
  }, [items])
  if (!items.length) return null
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow={castShadow} receiveShadow={receiveShadow} />
}

/**
 * Draws `geometry` at every item. With `cull`, items are split into square chunks of `cell` metres and a
 * chunk is hidden while the camera is more than `cull` m from it — use for small props (tufts, pebbles,
 * fence posts, footprints) that can't be seen from far away anyway. Without `cull` it's one draw call.
 */
export function InstancedProps({
  geometry,
  material,
  items,
  castShadow = false,
  receiveShadow = true,
  cull,
  cell = 140,
  name,
}: {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  items: Item[]
  castShadow?: boolean
  receiveShadow?: boolean
  cull?: number
  cell?: number
  /** a short label for the dev census (e.g. 'reeds', 'fence'); names starting with 'air' skip the float check */
  name?: string
}) {
  const chunks = useMemo(() => {
    if (!cull) return [{ cx: 0, cz: 0, items }]
    const m = new Map<string, { cx: number; cz: number; items: Item[] }>()
    for (const it of items) {
      const kx = Math.floor(it.x / cell), kz = Math.floor(it.z / cell)
      const k = `${kx},${kz}`
      let c = m.get(k)
      if (!c) m.set(k, (c = { cx: (kx + 0.5) * cell, cz: (kz + 0.5) * cell, items: [] }))
      c.items.push(it)
    }
    return [...m.values()]
  }, [items, cull, cell])
  const group = useRef<THREE.Group>(null)
  useFrame(({ camera }) => {
    if (!cull || !group.current) return
    const lim = (cull + cell * 0.71) ** 2
    const kids = group.current.children
    for (let i = 0; i < kids.length && i < chunks.length; i++) {
      const c = chunks[i]
      const dx = camera.position.x - c.cx, dz = camera.position.z - c.cz
      kids[i].visible = dx * dx + dz * dz < lim
    }
  })
  return (
    <group ref={group} name={name}>
      {chunks.map((c, i) => (
        <Chunk key={i} geometry={geometry} material={material} items={c.items} castShadow={castShadow} receiveShadow={receiveShadow} />
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------------------------------------
// Props built from coloured parts

export type Part = {
  geo: THREE.BufferGeometry
  color?: THREE.ColorRepresentation
  /** glowing part (window pane, lantern, crystal core): drawn unlit and bright */
  glow?: boolean
  /** glow brightness multiplier (HDR, >1 blooms); default 2.2 */
  intensity?: number
  pos?: V3
  rot?: V3
  scale?: number | V3
}

/** A prop merged from parts: `solid` (lit, collects snow on top) and `glow` (unlit HDR). Either may be null. */
export type Prop = { solid: THREE.BufferGeometry | null; glow: THREE.BufferGeometry | null }

function prepPart(p: Part, glow: boolean) {
  let g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone()
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
  if (!g.attributes.normal) g.computeVertexNormals()
  const m = new THREE.Matrix4()
  const s = p.scale ?? 1
  m.compose(
    new THREE.Vector3(...(p.pos ?? [0, 0, 0])),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0]))),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
  )
  g.applyMatrix4(m)
  const c = new THREE.Color(p.color ?? '#ffffff')
  if (glow) c.multiplyScalar(p.intensity ?? 2.2)
  const n = g.attributes.position.count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.clearGroups()
  return g
}

/**
 * Merge parts into one prop. Build it once (module level or useMemo) and draw it many times with
 * <PropInstances>. Parts are positioned in the prop's own local frame (y = 0 is where it meets the ground).
 */
export function buildProp(parts: Part[]): Prop {
  const solid = parts.filter((p) => !p.glow).map((p) => prepPart(p, false))
  const glow = parts.filter((p) => p.glow).map((p) => prepPart(p, true))
  const merge = (list: THREE.BufferGeometry[]) => {
    if (!list.length) return null
    const g = mergeGeometries(list, false)
    if (!g) throw new Error('buildProp: could not merge parts')
    g.computeBoundingSphere()
    return g
  }
  return { solid: merge(solid), glow: merge(glow) }
}

let _propMat: THREE.Material | null = null
let _propMatBare: THREE.Material | null = null
let _glowMat: THREE.Material | null = null
/** Lit, vertex-coloured material that gathers snow on upward faces (the default for props). */
export function propMaterial() {
  if (!_propMat) {
    const m = makeSnowyMaterial('#ffffff', { threshold: 0.62 })
    m.vertexColors = true
    _propMat = m
  }
  return _propMat
}
/** Lit, vertex-coloured material with no snow (interiors, water, things that shouldn't be white on top). */
export function propMaterialBare() {
  return (_propMatBare ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }))
}
/** Unlit HDR vertex-coloured material for glowing parts. */
export function glowMaterial() {
  return (_glowMat ??= new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))
}

/** Draw a built prop at many places: one draw call for its solid parts, one for its glowing parts. */
export function PropInstances({
  prop,
  items,
  castShadow = false,
  cull,
  cell,
  snow = true,
  name,
}: {
  prop: Prop
  items: Item[]
  castShadow?: boolean
  cull?: number
  cell?: number
  /** false = use the bare material (no snow on top faces) */
  snow?: boolean
  /** a short label for the dev census; names starting with 'air' skip the float check */
  name?: string
}) {
  return (
    <>
      {prop.solid && <InstancedProps name={name} geometry={prop.solid} material={snow ? propMaterial() : propMaterialBare()} items={items} castShadow={castShadow} cull={cull} cell={cell} />}
      {prop.glow && <InstancedProps name={name && `${name}~glow`} geometry={prop.glow} material={glowMaterial()} items={items} receiveShadow={false} cull={cull} cell={cell} />}
    </>
  )
}

/** A single built prop as plain meshes (for one-off landmarks). */
export function PropMesh({ prop, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, castShadow = true, snow = true, name }: { prop: Prop; position?: V3; rotation?: V3; scale?: number | V3; castShadow?: boolean; snow?: boolean; name?: string }) {
  return (
    <group position={position} rotation={rotation} scale={scale} name={name}>
      {prop.solid && <mesh geometry={prop.solid} material={snow ? propMaterial() : propMaterialBare()} castShadow={castShadow} receiveShadow />}
      {prop.glow && <mesh geometry={prop.glow} material={glowMaterial()} />}
    </group>
  )
}

// ---------------------------------------------------------------------------------------------------------
// Geometry that hugs the ground (world space)

/**
 * A disc of radius `radius` centred at (cx, cz) whose vertices sit `lift` m above the terrain. `wobble`
 * (0..0.5) makes the outline irregular (puddles, moss patches, ice sheets). Use propMaterialBare-like
 * materials or your own; lift ≥ 0.05 to avoid z-fighting with the ground.
 */
export function groundDisc(cx: number, cz: number, radius: number, o: { seg?: number; rings?: number; lift?: number; wobble?: number; seed?: number; flatY?: number } = {}) {
  const seg = o.seg ?? 28, rings = o.rings ?? 6, lift = o.lift ?? 0.06, wob = o.wobble ?? 0, seed = o.seed ?? 1
  const pos: number[] = []
  const idx: number[] = []
  pos.push(cx, (o.flatY ?? groundHeight(cx, cz)) + lift, cz)
  for (let k = 1; k <= rings; k++) {
    const f = k / rings
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2
      const w = 1 + wob * (Math.sin(a * 3 + seed) * 0.6 + Math.sin(a * 7 + seed * 2.3) * 0.4) * f
      const x = cx + Math.cos(a) * radius * f * w
      const z = cz + Math.sin(a) * radius * f * w
      pos.push(x, (o.flatY ?? groundHeight(x, z)) + lift, z)
    }
  }
  for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i)
  for (let k = 1; k < rings; k++) {
    const a0 = 1 + (k - 1) * seg, a1 = 1 + k * seg
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg
      idx.push(a0 + i, a0 + j, a1 + i, a0 + j, a1 + j, a1 + i)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/**
 * A ribbon `width` m wide following the polyline `pts` ([x, z] pairs) over the terrain — roads, rivers,
 * rail beds, ski runs, footpaths. `step` resamples long segments so it follows the ground (default 3 m).
 * `v` (0..1 along the length) and `side` (−1..1 across) are written as a uv attribute for textures/colour.
 * Its triangles face up.
 */
export function groundStrip(pts: [number, number][], width: number, o: { lift?: number; step?: number; flatY?: number } = {}) {
  const lift = o.lift ?? 0.07, step = o.step ?? 3
  const dense: [number, number][] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step))
    for (let k = 0; k < n; k++) dense.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n])
  }
  dense.push(pts[pts.length - 1])
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  let len = 0
  for (let i = 0; i < dense.length; i++) {
    const [x, z] = dense[i]
    const [px, pz] = dense[Math.max(0, i - 1)], [nx, nz] = dense[Math.min(dense.length - 1, i + 1)]
    let dx = nx - px, dz = nz - pz
    const l = Math.hypot(dx, dz) || 1
    dx /= l
    dz /= l
    if (i > 0) len += Math.hypot(x - dense[i - 1][0], z - dense[i - 1][1])
    for (const side of [-1, 1]) {
      const sx = x - dz * side * width * 0.5, sz = z + dx * side * width * 0.5
      pos.push(sx, (o.flatY ?? groundHeight(sx, sz)) + lift, sz)
      uv.push(side * 0.5 + 0.5, len)
    }
    if (i > 0) {
      const a = (i - 1) * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) // wound to face up (it used to face down and vanish from above)
    }
  }
  for (let i = 1; i < uv.length; i += 2) uv[i] /= len || 1
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ---------------------------------------------------------------------------------------------------------
// Colliders

export type Shape =
  | { kind: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; ry?: number }
  | { kind: 'cyl'; x: number; y: number; z: number; r: number; hh: number }
  | { kind: 'ball'; x: number; y: number; z: number; r: number }

/** A shared shape as collider props (a box turns about Y only). */
function shapeDef(s: Shape): ColliderDef {
  if (s.kind === 'box') return { shape: 'cuboid', args: [s.hx, s.hy, s.hz], position: [s.x, s.y, s.z], rotation: [0, s.ry ?? 0, 0] }
  if (s.kind === 'cyl') return { shape: 'cylinder', args: [s.hh, s.r], position: [s.x, s.y, s.z] }
  return { shape: 'ball', args: [s.r], position: [s.x, s.y, s.z] }
}

/**
 * Many static colliders in one fixed rigid body. y is the CENTRE of each shape. `tag` tags every one of them
 * (activity/colliders.ts: 'rideable', 'water', 'ice' or a feature's own). Pass the same `shapes` array on every render
 * (memoised, or built once): a new array rebuilds every collider.
 */
export function StaticColliders({ shapes, tag }: { shapes: Shape[]; tag?: string }) {
  const defs = useMemo(() => shapes.map(shapeDef), [shapes])
  return <FixedColliders colliders={defs} tag={tag} />
}

type EulerProp = readonly [number, number, number] | readonly [number, number, number, THREE.EulerOrder]

/**
 * One collider as a react-three-rapier collider component takes it: the shape, its args (a trimesh's may carry its
 * flags), and the position and rotation (an Euler, order XYZ unless given) or quaternion of the component. `frame` is a
 * group the component sat in inside the body, when it did.
 */
export type ColliderDef = {
  position?: V3
  rotation?: EulerProp
  quaternion?: readonly [number, number, number, number]
  frame?: { position?: V3; rotation?: EulerProp }
} & (
  | { shape: 'cuboid'; args: readonly [number, number, number] }
  | { shape: 'cylinder'; args: readonly [number, number] }
  | { shape: 'ball'; args: readonly [number] }
  | { shape: 'convexHull'; args: readonly [Float32Array] }
  | { shape: 'trimesh'; args: readonly [Float32Array, Uint32Array, number?] }
)

const ONE = new THREE.Vector3(1, 1, 1)
const _cp = new THREE.Vector3()
const _cq = new THREE.Quaternion()
const _ce = new THREE.Euler()
const _cLocal = new THREE.Matrix4()
const _cFrame = new THREE.Matrix4()
const _cWorld = new THREE.Matrix4()
const _cInv = new THREE.Matrix4()
const _cBodyScale = new THREE.Vector3()
const _cFrameScale = new THREE.Vector3()
const _cScale = new THREE.Vector3()
const _cT = new THREE.Vector3()
const _cR = new THREE.Quaternion()
const _cV = new THREE.Vector3()
const _cQ = new THREE.Quaternion()

/** The local matrix three.js gives an object3D with these position / rotation / quaternion props. */
function propMatrix(out: THREE.Matrix4, position?: V3, rotation?: EulerProp, quaternion?: readonly [number, number, number, number]) {
  if (position) _cp.set(position[0], position[1], position[2])
  else _cp.set(0, 0, 0)
  if (quaternion) _cq.set(quaternion[0], quaternion[1], quaternion[2], quaternion[3])
  else if (rotation) _cq.setFromEuler(_ce.set(rotation[0], rotation[1], rotation[2], rotation[3] ?? 'XYZ'))
  else _cq.identity()
  return out.compose(_cp, _cq, ONE)
}

/** Vertices times a world scale, as react-three-rapier scales a hull's or trimesh's (left as they are at scale 1). */
function scaledVertices(v: Float32Array, s: THREE.Vector3): Float32Array {
  if (s.x === 1 && s.y === 1 && s.z === 1) return v
  const out = new Float32Array(v.length)
  for (let i = 0; i < v.length; i += 3) {
    out[i] = v[i] * s.x
    out[i + 1] = v[i + 1] * s.y
    out[i + 2] = v[i + 2] * s.z
  }
  return out
}

/** The first name up from o (a part's group, such as 'sector-7'), to say where a collider was left out. */
function placeOf(o: THREE.Object3D | null): string {
  for (; o; o = o.parent) if (o.name) return o.name
  return 'an unnamed body'
}

/**
 * Colliders made straight in Rapier, all on one fixed rigid body, in one effect: one collider component (and the empty
 * Object3D it adds to the scene, walked by three.js every frame) per shape cost the frame time, and React rendered
 * them all again on every pass of a load. Each comes out exactly as the component would have made it: its args times
 * its world scale, created at the body, then moved to its position and rotation relative to the body. colliderStates
 * holds each with `object` = an anchor Object3D in the body, which is how the census, rail.conflicts and the detector
 * find the part a collider belongs to. `tag` tags them all (activity/colliders.ts). `colliders` must be the same array
 * on every render (memoised or a module constant): a new array rebuilds them all. `children` go in the body as well.
 */
export function FixedColliders({ colliders, tag, children }: { colliders: readonly ColliderDef[]; tag?: string; children?: ReactNode }) {
  const body = useRef<RapierRigidBody>(null)
  const anchor = useRef<THREE.Object3D>(null)
  const { world, rapier, colliderStates } = useRapier()
  useEffect(() => {
    const b = body.current, o = anchor.current, owner = o?.parent
    if (!b || !o || !owner) return
    // react-three-rapier's sums, for a collider object3D under the body's object: its matrixWorld, its world scale
    // (scales the args), its parent's world scale (scales the translation) and the decomposed body-relative matrix
    owner.updateWorldMatrix(true, false)
    _cInv.copy(owner.matrixWorld).invert()
    owner.getWorldScale(_cBodyScale)
    const made: RapierCollider[] = []
    const lost: string[] = []
    for (const [i, d] of colliders.entries()) {
      let parentWorld = owner.matrixWorld, parentScale = _cBodyScale
      if (d.frame) {
        _cFrame.multiplyMatrices(owner.matrixWorld, propMatrix(_cLocal, d.frame.position, d.frame.rotation))
        _cFrame.decompose(_cV, _cQ, _cFrameScale)
        parentWorld = _cFrame
        parentScale = _cFrameScale
      }
      _cWorld.multiplyMatrices(parentWorld, propMatrix(_cLocal, d.position, d.rotation, d.quaternion))
      _cWorld.decompose(_cV, _cQ, _cScale)
      const s = _cScale
      let desc: ColliderDesc | null
      if (d.shape === 'cuboid') desc = rapier.ColliderDesc.cuboid(s.x * d.args[0], s.y * d.args[1], s.z * d.args[2])
      else if (d.shape === 'cylinder') desc = rapier.ColliderDesc.cylinder(s.x * d.args[0], s.y * d.args[1])
      else if (d.shape === 'ball') desc = rapier.ColliderDesc.ball(s.x * d.args[0])
      else if (d.shape === 'convexHull') desc = rapier.ColliderDesc.convexHull(scaledVertices(d.args[0], s))
      else desc = rapier.ColliderDesc.trimesh(scaledVertices(d.args[0], s), d.args[1], d.args[2])
      // Rapier builds a hull or trimesh only in createCollider, and throws there when the points can't make one (too
      // few, or all on a line): leave that collider out and keep the rest, with their cleanup
      let c: RapierCollider | null = null
      let why = ''
      try {
        if (desc) c = world.createCollider(desc, b)
      } catch (e) {
        // kept for the message: points that can't make a shape fail Rapier's class check, while a bad trimesh index
        // traps inside its wasm, and the two point at different bugs
        why = e instanceof Error ? e.message : String(e)
      }
      if (!c) {
        lost.push(`#${i} ${d.shape}${why ? ` (${why.slice(0, 80)})` : ''}`)
        continue
      }
      _cWorld.premultiply(_cInv).decompose(_cT, _cR, _cV)
      c.setTranslationWrtParent({ x: _cT.x * parentScale.x, y: _cT.y * parentScale.y, z: _cT.z * parentScale.z })
      c.setRotationWrtParent(_cR)
      colliderStates.set(c.handle, { collider: c, object: o, worldParent: owner })
      if (tag) tagCollider(c.handle, tag)
      made.push(c)
    }
    // each one left out is a hole in the collisions: say where, once a build, in production too so it gets noticed
    if (lost.length) {
      const what = lost.length > 5 ? `${lost.slice(0, 5).join(', ')} and ${lost.length - 5} more` : lost.join(', ')
      console.error(`[FixedColliders] ${placeOf(owner)}${tag ? ` (tag ${tag})` : ''}: Rapier could not build ${what}, left out`)
    }
    return () => {
      for (const c of made) {
        colliderStates.delete(c.handle)
        if (tag) tagCollider(c.handle, '')
        // the body may have gone first (taking its colliders with it); handles are reused, so match the collider itself
        if (world.getCollider(c.handle) === c) world.removeCollider(c, true)
      }
    }
  }, [world, rapier, colliderStates, colliders, tag])
  return (
    <RigidBody ref={body} type="fixed" colliders={false}>
      <object3D ref={anchor} />
      {children}
    </RigidBody>
  )
}
