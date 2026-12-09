/**
 * Dev-only console helpers (window.__codemas), for walking around and checking the world:
 *   __codemas.go(hour, r, offDeg = 0, face = 'out' | 'in' | 'cw' | 'ccw')  teleport into a sector
 *   __codemas.goPoi(id, dist = 30)        stand in front of a POI looking at it
 *   __codemas.fly(hour, r, height, offDeg) pin the camera above/behind a sector point, looking at it
 *   __codemas.view(hour, name | spec)     pin the camera to a named review view (see VIEWS) or a polar spec
 *   __codemas.land()                       release the pinned camera
 *   __codemas.stats()                      draw calls, triangles, and a 1 s fps sample
 *   __codemas.census(part)                 what a part of the world costs and covers (part: 1..12, center, frontier),
 *                                          plus every mounted feature-<key> and activity-<id> group as its own part
 *   __codemas.terrain(hour)                heights, slopes and cost of a sector's biome terrain
 *   __codemas.drawCalls()                  draw calls + triangles for one render from the current camera
 * scripts/shoot.mjs drives these from a headless browser (with ?shot=1&focus=<part>).
 */
import * as THREE from 'three'
import { clockPos, faceTreeYaw, poiById, POIS, POI_RING, SPAWN } from '../lib/config'
import { useGame } from '../lib/store'
import { BIOMES } from './sectors/biomes'
import { blocked, polar, sectorAngle, SECTOR_INNER, SECTOR_OUTER } from './sectors/frame'
import { groundHeight, pathMask, POI_FLAT } from './shape'

type Cam = { pos: number[]; look: number[]; fov?: number; fog?: number }
type Api = Record<string, unknown> & {
  teleport?: (x: number, y: number, z: number, yaw?: number) => void
  gl?: THREE.WebGLRenderer
  scene?: THREE.Scene
  camera?: THREE.Camera
  colliderStates?: Map<number, { object: THREE.Object3D }>
  cam?: Cam | null
}
type W = { __codemas?: Api }

/**
 * Named review views for a sector, as [r, offDeg, height above ground] for the camera and for the point it
 * looks at (polar in that sector). `fog` is a multiplier on the normal fog.
 */
export const VIEWS: Record<string, { from: [number, number, number]; to: [number, number, number]; fov?: number; fog?: number; hour?: number }> = {
  /** the whole wedge from high above the tree side, like the landing orbit */
  aerial: { from: [40, 0, 300], to: [360, 0, 0], fov: 60, fog: 0.55 },
  /** looking almost straight down on the wedge */
  top: { from: [250, 0, 620], to: [330, 0, 0], fov: 55, fog: 0.4 },
  /** what you see walking in from the tree clearing */
  enter: { from: [96, 0, 3.5], to: [220, 0, 4], fov: 72 },
  /** the POI from the path, a little up */
  poi: { from: [262, 3, 9], to: [330, 0, 5], fov: 66 },
  /** across the left (counter-clockwise) half at eye level */
  left: { from: [185, -12, 4], to: [250, 2, 3], fov: 72 },
  /** across the right (clockwise) half at eye level */
  right: { from: [185, 12, 4], to: [250, -2, 3], fov: 72 },
  /** the outer reaches, from near the hills looking back at the tree */
  outer: { from: [500, 4, 10], to: [300, -2, 6], fov: 70 },
  /** low drone shot over the middle of the sector */
  drone: { from: [150, -6, 45], to: [300, 4, 0], fov: 65 },
  /** from out on the hills, looking in (the backdrop and how the sector reads from afar) */
  far: { from: [760, 0, 190], to: [330, 0, 0], fov: 60, fog: 0.55 },

  // the centre (these pick their own hour)
  /** the whole clearing from above the spawn side */
  'c-high': { hour: 6, from: [200, 0, 115], to: [10, 0, 6], fov: 60, fog: 0.6 },
  /** looking down on the clearing */
  'c-top': { hour: 6, from: [70, 0, 330], to: [0, 0, 0], fov: 55, fog: 0.4 },
  /** walking the ring path */
  'c-ring': { hour: 5, from: [99, -6, 3.2], to: [99, 9, 3], fov: 72 },
  /** standing in the clearing looking in at the tree */
  'c-plaza': { hour: 8, from: [78, 0, 3.5], to: [25, 20, 8], fov: 72 },
  /** standing near the tree looking out through a sector's gateway */
  'c-gate': { hour: 3, from: [50, 0, 3.5], to: [140, 0, 4], fov: 70 },
  /** low drone pass over the clearing */
  'c-drone': { hour: 10, from: [130, 20, 30], to: [20, -25, 4], fov: 65 },

  // the frontier: hills, backdrop and the far world (these pick their own hour)
  /** from the landing orbit's height, across the whole world to the backdrop on the far side (hour 10) */
  'f-orbit': { hour: 4, from: [620, 0, 430], to: [900, 180, 30], fov: 60, fog: 0.55 },
  /** from the edge of the walkable land, out at the hills */
  'f-edge': { hour: 9, from: [515, 0, 4], to: [900, 0, 70], fov: 70 },
  /** from inside the world, the skyline beyond a sector */
  'f-skyline': { hour: 1, from: [300, 0, 25], to: [1100, 0, 140], fov: 62 },
  /** from far out over the hills, looking back at the whole world */
  'f-high': { hour: 7, from: [1150, 0, 540], to: [0, 0, 0], fov: 55, fog: 0.5 },
}

const yawFacing = (fx: number, fz: number, tx: number, tz: number) => Math.atan2(-(tx - fx), -(tz - fz))
const deg = Math.PI / 180

function viewCam(hour: number, spec: string | { from: number[]; to: number[]; fov?: number; fog?: number; hour?: number }): Cam {
  const v = typeof spec === 'string' ? VIEWS[spec] : spec
  if (!v) throw new Error(`unknown view ${spec}; known: ${Object.keys(VIEWS).join(', ')}`)
  const h = v.hour ?? hour
  const a = polar(h, v.from[0], v.from[1] * deg)
  const b = polar(h, v.to[0], v.to[1] * deg)
  return { pos: [a.x, a.y + v.from[2], a.z], look: [b.x, b.y + v.to[2], b.z], fov: v.fov, fog: v.fog }
}

/** The groups that make up a part of the world (see ?focus): a sector and its POI, or the centre/frontier. */
function partGroups(scene: THREE.Scene, part: string) {
  const out: { label: string; obj: THREE.Object3D }[] = []
  const add = (label: string, name: string) => {
    const o = scene.getObjectByName(name)
    if (o) out.push({ label, obj: o })
  }
  if (/^\d+$/.test(part)) {
    const hour = Number(part)
    add('sector', `sector-${hour}`)
    const poi = POIS.find((p) => p.hour === hour)
    if (poi) add('poi', `poi-${poi.id}`)
    if (hour === 6) add('spawn town', 'spawn')
  } else add(part, part)
  return out
}

/** Every mounted feature World (`feature-<key>`) and running activity World (`activity-<id>`): their own parts. */
function featureGroups(scene: THREE.Scene) {
  const out: { label: string; obj: THREE.Object3D }[] = []
  scene.traverse((o) => {
    if (/^(feature|activity)-/.test(o.name) && !out.some((g) => g.label === o.name)) out.push({ label: o.name, obj: o })
  })
  return out
}

function isUnder(o: THREE.Object3D | null, root: THREE.Object3D) {
  for (let p = o; p; p = p.parent) if (p === root) return true
  return false
}

function labelOf(o: THREE.Object3D, root: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p && p !== root; p = p.parent) if (p.name) return p.name
  return '(unnamed)'
}

const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3

type Tally = { draws: number; instances: number; triangles: number; shadow: number }

/** Cost of everything under `root`, plus a per-name breakdown (name your props!). */
function cost(root: THREE.Object3D, colliderStates?: Map<number, { object: THREE.Object3D }>) {
  const total: Tally & { instancedMeshes: number; texts: number; pointLights: number; spotLights: number; otherLights: number; materials: number; geometries: number; colliders: number } = {
    draws: 0, instances: 0, triangles: 0, shadow: 0, instancedMeshes: 0, texts: 0, pointLights: 0, spotLights: 0, otherLights: 0, materials: 0, geometries: 0, colliders: 0,
  }
  const by: Record<string, Tally> = {}
  const mats = new Set<THREE.Material>()
  const geos = new Set<THREE.BufferGeometry>()
  root.traverse((o) => {
    const l = o as THREE.Light & { isPointLight?: boolean; isSpotLight?: boolean }
    if (l.isLight) {
      if (l.isPointLight) total.pointLights++
      else if (l.isSpotLight) total.spotLights++
      else total.otherLights++
      return
    }
    const m = o as THREE.Mesh & { isInstancedMesh?: boolean; count?: number; isPoints?: boolean; isLine?: boolean; isSprite?: boolean; text?: unknown; sync?: unknown }
    if (!(m.isMesh || m.isPoints || m.isLine || m.isSprite)) return
    if (typeof m.text === 'string' && typeof m.sync === 'function') total.texts++
    const nMat = Array.isArray(m.material) ? m.material.length : 1
    const inst = m.isInstancedMesh ? (m.count ?? 0) : 1
    const tris = m.geometry ? triCount(m.geometry) * inst : 0
    ;(Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x && mats.add(x))
    if (m.geometry) geos.add(m.geometry)
    const name = labelOf(o, root)
    const t = (by[name] ??= { draws: 0, instances: 0, triangles: 0, shadow: 0 })
    t.draws += nMat
    t.instances += inst
    t.triangles += tris
    if (m.castShadow) t.shadow += nMat
    total.draws += nMat
    total.instances += inst
    total.triangles += tris
    if (m.castShadow) total.shadow += nMat
    if (m.isInstancedMesh) total.instancedMeshes++
  })
  total.materials = mats.size
  total.geometries = geos.size
  if (colliderStates) for (const s of colliderStates.values()) if (isUnder(s.object, root)) total.colliders++
  const breakdown = Object.entries(by)
    .sort((a, b) => b[1].triangles - a[1].triangles)
    .map(([name, t]) => ({ name, ...t, triangles: Math.round(t.triangles) }))
  return { total: { ...total, triangles: Math.round(total.triangles) }, breakdown }
}

const _m = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _box = new THREE.Box3()

/** World-space origin + footprint radius of every drawn thing under root (instances expanded). */
function placements(root: THREE.Object3D, each: (x: number, y: number, z: number, radius: number, name: string, o: THREE.Object3D) => void) {
  root.updateWorldMatrix(true, true)
  root.traverse((o) => {
    const m = o as THREE.Mesh & { isInstancedMesh?: boolean; count?: number }
    if (!m.isMesh || !m.geometry) return
    const name = labelOf(o, root)
    if (name.endsWith('~glow')) return
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere()
    const br = m.geometry.boundingSphere?.radius ?? 1
    if (m.isInstancedMesh) {
      const im = o as THREE.InstancedMesh
      for (let i = 0; i < (m.count ?? 0); i++) {
        im.getMatrixAt(i, _m)
        _m.premultiply(im.matrixWorld)
        _m.decompose(_p, _q, _s)
        each(_p.x, _p.y, _p.z, br * Math.max(_s.x, _s.y, _s.z), name, o)
      }
    } else {
      _box.setFromObject(o)
      if (_box.isEmpty()) return
      const c = _box.getCenter(_p)
      const size = _box.getSize(_s)
      each(c.x, _box.min.y, c.z, Math.max(size.x, size.z) / 2, name, o)
    }
  })
}

/**
 * Ground-hugging check: instance origins (and mesh bottoms) more than 0.6 m above the ground, or more
 * than 2.5 m below it. Props whose name starts with 'air' (birds, clouds, lanterns on lines) are skipped.
 */
function floatCheck(root: THREE.Object3D, hour: number) {
  const by: Record<string, { floating: number; buried: number; examples: string[] }> = {}
  const a0 = sectorAngle(hour)
  placements(root, (x, y, z, radius, name) => {
    if (/^air/i.test(name)) return
    if (radius > 60) return // ground sheets, roads, rivers: judged by eye
    const g = groundHeight(x, z)
    const dy = y - g
    if (dy <= 0.6 && dy >= -2.5) return
    const t = (by[name] ??= { floating: 0, buried: 0, examples: [] })
    if (dy > 0.6) t.floating++
    else t.buried++
    if (t.examples.length < 3) {
      let off = Math.atan2(x, -z) - a0
      while (off > Math.PI) off -= Math.PI * 2
      while (off < -Math.PI) off += Math.PI * 2
      t.examples.push(`r=${Math.hypot(x, z).toFixed(0)} off=${(off / deg).toFixed(1)}° dy=${dy.toFixed(1)}m`)
    }
  })
  return Object.entries(by).map(([name, t]) => ({ name, ...t }))
}

/**
 * A top-down text map of a sector (outer edge at the top, the tree side at the bottom, clockwise to the
 * right). Each 15 m cell shows how much is there and how many different things:
 *   first char  ' ' . : + * #   how much stuff (by footprint), from nothing to a lot
 *   second char 1..9           how many different named prop types (trees count as one)
 *   --  open ground with nothing at all on it (fill these!)
 *   ==  a path or plaza with nothing on it (fine)       PP  the POI's pad or the spawn town (fine)
 */
function coverage(hour: number, roots: THREE.Object3D[], forest: THREE.Object3D | undefined) {
  const CELL = 15
  const a = sectorAngle(hour)
  const dx = Math.sin(a), dz = -Math.cos(a) // outward
  const px = Math.cos(a), pz = Math.sin(a) // clockwise
  const rows = Math.ceil((SECTOR_OUTER - SECTOR_INNER) / CELL)
  const cols = 20
  const half = (cols * CELL) / 2
  const weight: number[][] = Array.from({ length: rows }, () => new Array(cols).fill(0))
  const kinds: Set<string>[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => new Set<string>()))
  const put = (x: number, z: number, radius: number, name: string) => {
    const u = x * dx + z * dz
    const v = x * px + z * pz
    const row = Math.floor((u - SECTOR_INNER) / CELL)
    const col = Math.floor((v + half) / CELL)
    if (row < 0 || row >= rows || col < 0 || col >= cols) return
    weight[row][col] += Math.min(40, Math.max(0.15, radius)) ** 1.5
    kinds[row][col].add(name.replace(/~glow$/, ''))
  }
  for (const r of roots) placements(r, (x, _y, z, radius, name) => put(x, z, radius, name))
  // the forest draws only what the camera can see, so it lists every tree and rock itself
  const all = forest?.userData.placements as ((each: (x: number, z: number, radius: number, name: string) => void) => void) | undefined
  if (all) all((x, z, radius, name) => put(x, z, radius * 0.5, name))
  else if (forest) placements(forest, (x, _y, z, radius, name) => put(x, z, radius * 0.5, name))
  const sym = ' .:+*#'
  const lines: string[] = []
  let open = 0, empty = 0, treesOnly = 0, varietySum = 0
  for (let row = rows - 1; row >= 0; row--) {
    let line = `${String(Math.round(SECTOR_INNER + (row + 0.5) * CELL)).padStart(4)} |`
    for (let col = 0; col < cols; col++) {
      const u = SECTOR_INNER + (row + 0.5) * CELL
      const v = -half + (col + 0.5) * CELL
      const x = u * dx + v * px, z = u * dz + v * pz
      const inWedge = Math.abs(Math.atan2(v, u)) < 15 * deg && Math.hypot(x, z) <= SECTOR_OUTER
      if (!inWedge) {
        line += '  '
        continue
      }
      const w = weight[row][col]
      const k = kinds[row][col]
      if (w === 0) {
        const nearPoi = POIS.some((p) => {
          const [qx, qz] = clockPos(p.hour, p.id === 'rushmore' ? POI_RING + 18 : POI_RING)
          return Math.hypot(x - qx, z - qz) < POI_FLAT + 10
        }) || Math.hypot(x - SPAWN.x, z - SPAWN.z) < 80
        if (nearPoi) line += 'PP'
        else if (pathMask(x, z) > 0.25) line += '=='
        else {
          line += '--'
          open++
          empty++
        }
        continue
      }
      if (!blocked(x, z)) {
        open++
        if ([...k].every((n) => n === 'pines' || n === 'rocks')) treesOnly++
        varietySum += k.size
      }
      const lvl = Math.min(sym.length - 1, 1 + Math.floor(Math.log2(1 + w) / 1.6))
      line += sym[lvl] + String(Math.min(9, k.size))
    }
    lines.push(line)
  }
  lines.push(`     +${'-'.repeat(cols * 2)}`)
  lines.push(`      counter-clockwise side  <-   ->  clockwise side   (top = outer edge, bottom = tree side; 15 m cells)`)
  return {
    map: lines.join('\n'),
    openCells: open,
    emptyCells: empty,
    treesOnlyCells: treesOnly,
    meanVariety: open ? +(varietySum / Math.max(1, open - empty)).toFixed(2) : 0,
  }
}

/** Heights, slopes and cost of a sector's terrain (as the player walks it: groundHeight, all masks applied). */
function terrain(hour: number) {
  const out = { hour, min: Infinity, max: -Infinity, maxNearPoi90: 0, maxNearPoi130: 0, maxSlope: 0, steep30: 0, steep40: 0, unclimbable52: 0, pits: 0, samples: 0, spoke: [] as string[], spokeMaxSlope: 0, spokeEdgeMaxSlope: 0, msPer100k: { height: 0, color: 0 } }
  const poi = POIS.find((p) => p.hour === hour)
  const [qx, qz] = poi ? clockPos(hour, poi.id === 'rushmore' ? POI_RING + 18 : POI_RING) : [SPAWN.x, SPAWN.z]
  const slope = (x: number, z: number) => {
    const gx = (groundHeight(x + 1, z) - groundHeight(x - 1, z)) / 2
    const gz = (groundHeight(x, z + 1) - groundHeight(x, z - 1)) / 2
    return Math.atan(Math.hypot(gx, gz)) / deg
  }
  for (let r = SECTOR_INNER; r <= SECTOR_OUTER; r += 3) {
    for (let o = -14.5; o <= 14.5; o += 3 / r / deg) {
      const p = polar(hour, r, o * deg)
      const h = p.y
      out.samples++
      out.min = Math.min(out.min, h)
      out.max = Math.max(out.max, h)
      const d = Math.hypot(p.x - qx, p.z - qz)
      if (d < 90) out.maxNearPoi90 = Math.max(out.maxNearPoi90, Math.abs(h))
      if (d < 130) out.maxNearPoi130 = Math.max(out.maxNearPoi130, Math.abs(h))
      const s = slope(p.x, p.z)
      out.maxSlope = Math.max(out.maxSlope, s)
      if (s > 30) out.steep30++
      if (s > 40) out.steep40++
      if (s > 52) out.unclimbable52++
    }
  }
  // pits: coarse local minima at least 2.5 m below every neighbour 12 m away
  for (let r = SECTOR_INNER + 12; r < SECTOR_OUTER - 12; r += 9) {
    for (let o = -13; o <= 13; o += 9 / r / deg) {
      const c = polar(hour, r, o * deg)
      let pit = true
      for (let k = 0; k < 8 && pit; k++) {
        const ang = (k / 8) * Math.PI * 2
        if (groundHeight(c.x + Math.cos(ang) * 12, c.z + Math.sin(ang) * 12) < c.y + 2.5) pit = false
      }
      if (pit) out.pits++
    }
  }
  for (let r = 96; r <= POI_RING; r += 2) {
    const p = polar(hour, r, 0)
    out.spokeMaxSlope = Math.max(out.spokeMaxSlope, slope(p.x, p.z))
    // the path's edges, 2 m either side: a crease running along the path (a rail width change) shows only there
    for (const side of [-2, 2]) {
      const e = polar(hour, r, Math.asin(side / r))
      out.spokeEdgeMaxSlope = Math.max(out.spokeEdgeMaxSlope, slope(e.x, e.z))
    }
    if (r % 30 === 0) out.spoke.push(`r${r}:${p.y.toFixed(1)}m`)
  }
  const pct = (n: number) => +((n / out.samples) * 100).toFixed(1)
  const b = BIOMES[hour]
  const c = new THREE.Color()
  let t0 = performance.now()
  let sink = 0
  for (let i = 0; i < 100000; i++) {
    const r = SECTOR_INNER + (i % 450)
    const o = ((i % 97) / 97 - 0.5) * 0.5
    sink += b.height(Math.sin(o) * r, -Math.cos(o) * r, r, o)
  }
  out.msPer100k.height = +(performance.now() - t0).toFixed(1)
  t0 = performance.now()
  for (let i = 0; i < 100000; i++) {
    const r = SECTOR_INNER + (i % 450)
    const o = ((i % 97) / 97 - 0.5) * 0.5
    b.color(Math.sin(o) * r, -Math.cos(o) * r, r, o, c)
  }
  out.msPer100k.color = +(performance.now() - t0).toFixed(1)
  if (sink === 1.2345) console.log(sink)
  return {
    ...out,
    min: +out.min.toFixed(1),
    max: +out.max.toFixed(1),
    maxNearPoi90: +out.maxNearPoi90.toFixed(2),
    maxNearPoi130: +out.maxNearPoi130.toFixed(2),
    maxSlope: +out.maxSlope.toFixed(1),
    spokeMaxSlope: +out.spokeMaxSlope.toFixed(1),
    steep30: `${pct(out.steep30)}%`,
    steep40: `${pct(out.steep40)}%`,
    unclimbable52: `${pct(out.unclimbable52)}%`,
    notes: 'heights include the shared drifts and the hills past r=550; maxNearPoi* are |height| within 90/130 m of the POI centre',
  }
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  const w = window as unknown as W
  let frame = 0
  const tick = () => {
    frame++
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  const api = {
    go(hour: number, r: number, offDeg = 0, face: 'out' | 'in' | 'cw' | 'ccw' = 'out') {
      const p = polar(hour, r, offDeg * deg)
      const ahead = face === 'out' ? polar(hour, r + 20, offDeg * deg) : face === 'in' ? polar(hour, Math.max(1, r - 20), offDeg * deg) : polar(hour, r, (offDeg + (face === 'cw' ? 6 : -6)) * deg)
      useGame.setState({ mode: 'play' })
      w.__codemas?.teleport?.(p.x, p.y + 2, p.z, yawFacing(p.x, p.z, ahead.x, ahead.z))
      return p
    },
    goPoi(id: string, dist = 30) {
      const poi = poiById(id)
      if (!poi) return null
      const [cx, cz] = clockPos(poi.hour, POI_RING)
      const yaw = faceTreeYaw(poi.hour)
      const x = cx + Math.sin(yaw) * dist, z = cz + Math.cos(yaw) * dist
      useGame.setState({ mode: 'play' })
      w.__codemas?.teleport?.(x, groundHeight(x, z) + 2, z, yawFacing(x, z, cx, cz))
      return { x, z }
    },
    fly(hour: number, r: number, height = 120, offDeg = 0, back = 140) {
      const at = polar(hour, r, offDeg * deg)
      const from = polar(hour, Math.max(0, r - back), offDeg * deg)
      w.__codemas!.cam = { pos: [from.x, at.y + height, from.z], look: [at.x, at.y, at.z] }
      return at
    },
    /** Pin the camera: view(hour, 'aerial') or view(hour, { from: [r, offDeg, h], to: [r, offDeg, h], fov?, fog? }) or view(null, { pos, look }) */
    view(hour: number | null, spec: string | { from?: number[]; to?: number[]; pos?: number[]; look?: number[]; fov?: number; fog?: number }) {
      const cam = typeof spec === 'object' && spec.pos && spec.look ? (spec as Cam) : viewCam(hour ?? 12, spec as string | { from: number[]; to: number[] })
      w.__codemas!.cam = cam
      return cam
    },
    views: VIEWS,
    land() {
      w.__codemas!.cam = null
    },
    /** resolves after n more rendered frames */
    frames(n = 10) {
      const target = frame + n
      return new Promise<number>((resolve) => {
        const check = () => (frame >= target ? resolve(frame) : requestAnimationFrame(check))
        check()
      })
    },
    /** true once the world has rendered and every focused part has been built */
    ready(parts: string[] = []) {
      const scene = w.__codemas?.scene
      if (!useGame.getState().worldReady || !scene) return false
      return parts.every((p) => partGroups(scene, p).length > 0)
    },
    stats() {
      const gl = w.__codemas?.gl
      return new Promise((resolve) => {
        let frames = 0
        const t0 = performance.now()
        const tick2 = () => {
          frames++
          if (performance.now() - t0 < 1000) requestAnimationFrame(tick2)
          else resolve({ fps: frames, calls: gl?.info.render.calls, triangles: gl?.info.render.triangles, geometries: gl?.info.memory.geometries, textures: gl?.info.memory.textures })
        }
        requestAnimationFrame(tick2)
      })
    },
    /**
     * Draw calls and triangles for one plain render (main pass + shadow pass, no post effects) from the
     * current camera, with and without `part` (to see what that part adds from here).
     */
    drawCalls(part?: string) {
      const { gl, scene, camera } = w.__codemas ?? {}
      if (!gl || !scene || !camera) return null
      const measure = () => {
        gl.info.autoReset = false
        gl.info.reset()
        gl.shadowMap.needsUpdate = true
        gl.render(scene, camera)
        const r = { calls: gl.info.render.calls, triangles: gl.info.render.triangles }
        gl.info.autoReset = true
        return r
      }
      const all = measure()
      if (!part) return all
      const groups = [...partGroups(scene, part), ...featureGroups(scene)]
      const each: Record<string, { calls: number; triangles: number }> = {}
      for (const g of groups) {
        // a hidden group (a feature still warming up, a latched part not yet shown) adds nothing, and stays hidden
        const was = g.obj.visible
        if (!was) {
          each[g.label] = { calls: 0, triangles: 0 }
          continue
        }
        g.obj.visible = false
        const without = measure()
        g.obj.visible = was
        each[g.label] = { calls: all.calls - without.calls, triangles: all.triangles - without.triangles }
      }
      return { total: all, groups: each }
    },
    /** What a part costs (draw calls if all visible, triangles, colliders, lights, texts) and, for sectors, a coverage map. */
    census(part: string | number) {
      const p = String(part)
      const scene = w.__codemas?.scene
      if (!scene) return null
      const groups = partGroups(scene, p)
      const result: Record<string, unknown> = { part: p }
      for (const g of groups) result[g.label] = cost(g.obj, w.__codemas?.colliderStates)
      // feature and activity Worlds sit outside the parts (FEATURES.md §2.14): each is reported as its own part
      for (const g of featureGroups(scene)) result[g.label] = cost(g.obj, w.__codemas?.colliderStates)
      if (/^\d+$/.test(p)) {
        const hour = Number(p)
        const sector = groups.find((g) => g.label === 'sector')
        if (sector) result.float = floatCheck(sector.obj, hour)
        const forest = scene.getObjectByName('forest')
        result.coverage = coverage(
          hour,
          groups.map((g) => g.obj),
          forest,
        )
      }
      return result
    },
    terrain,
  }
  w.__codemas = { ...w.__codemas, ...api }
}
