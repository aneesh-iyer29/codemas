import { BIOMES } from './sectors/biomes'
import { drift, edgeHill } from './sectors/biomes/util'
import { railHeight, setRailBase } from './rail/route'
import * as THREE from 'three'
import { CLEARING_RADIUS, clockPos, POIS, POI_RING, SPAWN, TREE } from '../lib/config'

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Deterministic pseudo-random generator, so the forest is the same for every player. */
export function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// --- Terrain -----------------------------------------------------------------------------------------------
export const BASIN_DEPTH = 1.1
/** POIs sit on a flat pad this wide (radius, m); the terrain eases back to normal over the next POI_BLEND m. */
export const POI_FLAT = 44
export const POI_BLEND = 22
const POI_XZ = POIS.map((p) => clockPos(p.hour))
const POI_REACH2 = (POI_FLAT + POI_BLEND) ** 2
const SECTOR = Math.PI / 6

/**
 * The two biomes that touch a point and how much of the second one to blend in (0 inside a sector,
 * rising to 0.5 right on a border). `off` is the offset from the first sector's centre line (radians).
 */
export function biomeAt(x: number, z: number) {
  let a = Math.atan2(x, -z) / SECTOR
  if (a < 0) a += 12
  const lo = Math.floor(a + 0.5)
  const f = a - lo
  const side = f > 0 ? 1 : -1
  const wrap = (k: number) => (((k % 12) + 12) % 12) || 12
  return { a: wrap(lo), b: wrap(lo + side), w: smoothstep(0.36, 0.5, Math.abs(f)) * 0.5, off: f * SECTOR, offB: (f - side) * SECTOR }
}

/** 0 where the land is held flat (tree clearing, POI pads, the spawn town), 1 where biomes shape it freely. */
export function freeMask(x: number, z: number, r = Math.hypot(x, z)) {
  let flat = smoothstep(CLEARING_RADIUS - 12, CLEARING_RADIUS + 18, r)
  if (flat === 0) return 0
  // (only places within reach of a pad change anything; this runs for every ground vertex and height lookup)
  for (const [px, pz] of POI_XZ) {
    const dx = x - px
    const dz = z - pz
    if (dx * dx + dz * dz < POI_REACH2) flat *= smoothstep(POI_FLAT, POI_FLAT + POI_BLEND, Math.hypot(dx, dz))
  }
  const dx = x - SPAWN.x
  const dz = z - (SPAWN.z - 10)
  if (dx * dx + dz * dz < 72 * 72) flat *= smoothstep(48, 72, Math.hypot(dx, dz))
  return flat
}

/** The terrain before the railway: soft snow drifts, each sector's biome terrain, flat plazas, hills at the edge. */
export function baseHeight(x: number, z: number, r = Math.hypot(x, z)): number {
  let h = drift(x, z)
  const free = freeMask(x, z, r)
  if (free > 0) {
    const s = biomeAt(x, z)
    let bh = BIOMES[s.a].height(x, z, r, s.off)
    if (s.w > 0) bh += (BIOMES[s.b].height(x, z, r, s.offB) - bh) * s.w
    h += bh
  }
  h *= free
  h -= BASIN_DEPTH * (1 - smoothstep(5, 21, r)) // a soft hollow under the tree where the presents sit
  return h + edgeHill(x, z, r)
}

/**
 * Ground height: the base terrain with the ring railway's bed and Central's level pad cut in (train.md §9.3). The
 * corridor is part of the world whatever the feature flags say, so terrain, scatter and placements always agree.
 */
export function groundHeight(x: number, z: number): number {
  const r = Math.hypot(x, z)
  return railHeight(x, z, r, baseHeight(x, z, r))
}
setRailBase(baseHeight)

export const RING_PATH = CLEARING_RADIUS + 8

/** 0..1, how much a ground point is on a trodden path (spokes from the clearing to each POI, plus a ring). */
export function pathMask(x: number, z: number): number {
  const r = Math.hypot(x, z)
  const ring = r > CLEARING_RADIUS - 4 ? smoothstep(3, 1.4, Math.abs(r - RING_PATH)) : 0
  let spoke = 0
  if (r > CLEARING_RADIUS - 6 && r < POI_RING - 10) {
    const a = Math.atan2(x, -z) // clockwise from 12 o'clock
    const step = Math.PI / 6
    const lateral = Math.abs(Math.sin(a - Math.round(a / step) * step) * r)
    spoke = smoothstep(2.6, 1.1, lateral) * smoothstep(CLEARING_RADIUS - 6, CLEARING_RADIUS, r) * smoothstep(POI_RING - 10, POI_RING - 18, r)
  }
  return Math.max(spoke, ring)
}

// --- Tree --------------------------------------------------------------------------------------------------
export const TIERS = Array.from({ length: 8 }, (_, i) => {
  const radius = TREE.baseRadius * (1 - i / 8.6)
  const yBase = TREE.skirtBottom + i * ((TREE.height - TREE.skirtBottom - 7) / 7)
  const top = i === 7 ? TREE.height : yBase + radius * 1.35
  return { radius, yBase, top }
})

/** Smooth outer envelope of the tree's cone of tiers (all scallops fit inside it). */
export function treeEnvelope(y: number): number {
  const t = (TREE.height - y) / (TREE.height - TREE.skirtBottom)
  return Math.max(0, TREE.baseRadius * Math.min(1, t)) * 1.09
}

/** Radius of the tree surface at height y (largest tier there), for placing lights and ornaments. */
export function treeSurface(y: number): number {
  let r = 0
  for (const t of TIERS) {
    if (y < t.yBase || y > t.top) continue
    r = Math.max(r, t.radius * ((t.top - y) / (t.top - t.yBase)))
  }
  return r
}

// --- Branch staircase (grows one segment per solved day; complete = path to the star for Day 12) ----------
export const RAMP = {
  segments: 11,
  width: 3.6,
  thickness: 0.8,
  startY: 0.05,
  endY: TREE.height - 2.2,
  slope: (11.5 * Math.PI) / 180,
  startAngle: Math.PI * 0.62, // begins near 5 o'clock, close to spawn
}

export const rampRadius = (y: number) => Math.max(treeEnvelope(Math.max(y, TREE.skirtBottom)), 0.8) + RAMP.width / 2 + 0.9

/** Points along the whole spiral: angle increases so the walking slope stays constant at every radius. */
export const RAMP_PATH = (() => {
  const pts: { y: number; angle: number; r: number }[] = []
  const steps = 1400
  let angle = RAMP.startAngle
  const dy = (RAMP.endY - RAMP.startY) / steps
  for (let i = 0; i <= steps; i++) {
    const y = RAMP.startY + i * dy
    const r = rampRadius(y)
    pts.push({ y, angle, r })
    angle += dy / (r * Math.tan(RAMP.slope))
  }
  return pts
})()

export function rampPoint(u: number): { pos: THREE.Vector3; angle: number; r: number } {
  // u in [0, 1] over the whole spiral
  const f = Math.min(1, Math.max(0, u)) * (RAMP_PATH.length - 1)
  const i = Math.floor(f)
  const a = RAMP_PATH[i]
  const b = RAMP_PATH[Math.min(i + 1, RAMP_PATH.length - 1)]
  const t = f - i
  const angle = a.angle + (b.angle - a.angle) * t
  const r = a.r + (b.r - a.r) * t
  const y = a.y + (b.y - a.y) * t
  // angle measured clockwise from 12 o'clock, like the clock layout
  return { pos: new THREE.Vector3(Math.sin(angle) * r, y, -Math.cos(angle) * r), angle, r }
}

export const TOP_PLATFORM = { y: RAMP.endY, radius: 5.2 }
