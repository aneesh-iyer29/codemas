/**
 * The ring from afar (build-rail.md P0: beyond 220 m the ring is 1–2 ribbon draws, the trains simple shapes).
 *
 * `farRibbon` is the whole line in one mesh, built chunk by chunk like trackMesh.ts's chunks: per chunk the ballast and
 * sleepers as flat bands between snowy shoulders; the halts' platforms and shelter decks as slabs, each shelter a box
 * under its roof; the bridges' silhouettes (bridges.ts's `bridgeFar`); and, in Central's chunk, its two sidings.
 * Halts, bridges and sidings fall in the chunk that builds them for real. Every vertex carries its chunk's number, and
 * the vertex shader drops the triangles of each chunk `ChunkLod` shows, so a chunk and its stand-in are never drawn
 * together: no fighting surfaces, and nothing of the stand-in inside an open shelter.
 *
 * `ChunkLod` shows a chunk while any of its geometry comes within FAR of the camera (its vertices kept one per 8 m
 * cell: a few dozen points a chunk). The trains' far shapes are trainSet.ts's; while no chunk shows, Rail.tsx hides
 * the crossings' arms, the semaphores and the halt boards too (single draws for the whole ring, specks from afar).
 *
 * So from a far camera (a hilltop, the sky) the rail costs the ribbon, the lamps, the far trains and the steam: 4 draws.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { groundHeight } from '../shape'
import { bridgeFar } from './bridges'
import { HALT_SPECS } from './halts'
import { BALLAST_TOP, Geo, col, newTrackAt, trackAt, trackBox, type Col } from './kit'
import { PLATFORM_H } from './route'
import { CHUNKS, SIDINGS, chunkRange, inChunk, sidingD } from './trackMesh'

/** A chunk farther than this (m, from the camera to its nearest geometry) gives way to its stand-in. */
export const FAR = 220
/** ChunkLod's sampling cell (m): a chunk shows while a kept vertex is within FAR plus the cell's diagonal. */
const CELL = 8

// trackMesh.ts's ballast stone, the sleepers' brown, the snowy shoulders; halts.ts's stone, coping, snow and roof snow
const BALLAST = col('#6d655c'), SLEEPERS = col('#5f5045'), SHOULDER = col('#c8ccd3')
const STONE = col('#9a948a'), COPING = col('#b9b3a7'), SNOW = col('#dfe4e9'), ROOF_SNOW = col('#eef2f5')
const H = PLATFORM_H
/** trackBox's skip bits for a band: only its top. */
const TOP_ONLY = 1 | 4 | 8 | 16 | 32

/** Chunk c's stand-in, written into `g`. */
function farChunk(g: Geo, c: number) {
  const r = chunkRange(c), [a, b] = r
  const band = (d0: number, d1: number, y: number, k: Col) => trackBox(g, a, b, d0, d1, y, y, k, k, TOP_ONLY, 6)
  band(-2.0, -1.45, 0.05, SHOULDER)
  band(-1.45, -1.2, BALLAST_TOP, BALLAST)
  band(-1.2, 1.2, BALLAST_TOP, SLEEPERS)
  band(1.2, 1.45, BALLAST_TOP, BALLAST)
  band(1.45, 2.0, 0.05, SHOULDER)
  for (const h of HALT_SPECS) {
    if (inChunk(h.board, r) === null) continue
    trackBox(g, h.s0, h.s1, 1.75, 5.2, -0.3, H, STONE, SNOW, 1, 6)
    trackBox(g, h.shelter - 3.3, h.shelter + 3.3, 5.2, 8.35, -0.3, H, STONE, COPING, 1 | 16, 6)
    trackBox(g, h.shelter - 2.95, h.shelter + 2.95, 5.6, 8.0, H, H + 3.2, h.tint, h.tint, 1 | 2, 6)
    trackBox(g, h.shelter - 3.35, h.shelter + 3.35, 5.1, 8.5, H + 3.2, H + 3.85, h.dark, ROOF_SNOW, 0, 6)
  }
  bridgeFar(g, r)
  if (inChunk(SIDINGS.p0, r) !== null) sidings(g)
}

const _t = newTrackAt()
/**
 * Central's two sidings (trackMesh.ts's `sidingD`) as sleeper-brown strips on the pad, 2.4 m wide: only where a strip
 * has left the ring's band, and track 2 only where it has left track 3's diagonal (no strip over another).
 */
function sidings(g: Geo) {
  const { west, east } = SIDINGS
  const n = Math.ceil((east - west) / 4)
  for (const track of [2, 3] as const) {
    let prev: number[] | null = null
    for (let i = 0; i <= n; i++) {
      const s = west + ((east - west) * i) / n
      const d = sidingD(track, s)
      const apart = Math.abs(d) >= 2.5 && (track === 3 || Math.abs(d - sidingD(3, s)) >= 2.5)
      trackAt(s, _t)
      const x = _t.x + _t.ox * d, z = _t.z + _t.oz * d, y = groundHeight(x, z) + BALLAST_TOP
      const row = apart ? [x - _t.ox * 1.2, y, z - _t.oz * 1.2, x + _t.ox * 1.2, y, z + _t.oz * 1.2] : null
      if (prev && row) g.quad(prev[0], prev[1], prev[2], prev[3], prev[4], prev[5], row[3], row[4], row[5], row[0], row[1], row[2], 0, 1, 0, SLEEPERS)
      prev = row
    }
  }
}

/** The ribbon's geometry: every chunk's stand-in, its vertices numbered by chunk (attribute `chunk`). */
export function farRibbonGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let c = 0; c < CHUNKS; c++) {
    const g = new Geo(1 << 11)
    farChunk(g, c)
    const geo = g.build()
    if (!geo) continue
    geo.setAttribute('chunk', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(c), 1))
    parts.push(geo)
  }
  const geo = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  if (!geo) throw new Error('farLod: could not merge the ribbon')
  geo.computeBoundingSphere()
  return geo
}

/**
 * The ribbon as a mesh: `material` (the chunks' own) cloned, its vertex shader sending every triangle of a chunk that
 * `lod` shows outside the clip volume.
 */
export function farRibbon(material: THREE.Material, lod: ChunkLod): THREE.Mesh {
  const mat = material.clone()
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNear = lod.near
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float chunk;\nuniform int uNear;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n\tif ( ( ( uNear >> int( chunk + 0.5 ) ) & 1 ) == 1 ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );')
  }
  mat.customProgramCacheKey = () => 'rail-far-ribbon'
  const m = new THREE.Mesh(farRibbonGeometry(), mat)
  m.name = 'rail-far-ribbon'
  m.receiveShadow = true
  m.matrixAutoUpdate = false
  m.updateMatrix()
  return m
}

/** Shows each chunk only while some of its geometry is within FAR of the camera, and tells the ribbon which are shown. */
export class ChunkLod {
  /** The ribbon's uniform: bit c set while chunk c is shown. All set until the first update (the chunks show). */
  readonly near = { value: (1 << CHUNKS) - 1 }
  private readonly items: { mesh: THREE.Object3D; c: number; pts: Float32Array }[] = []
  /** Chunks shown after the last update (dev). */
  shown = 0

  /** Chunk c's mesh (its geometry in world space): its vertices, one kept per CELL-metre cell of the ground plan. */
  add(mesh: THREE.Mesh, c: number): void {
    const p = mesh.geometry.attributes.position
    const seen = new Set<number>(), pts: number[] = []
    for (let i = 0; i < p.count; i += 3) {
      const x = p.getX(i), z = p.getZ(i)
      const key = (Math.floor(x / CELL) + 4096) * 8192 + Math.floor(z / CELL) + 4096
      if (seen.has(key)) continue
      seen.add(key)
      pts.push(x, p.getY(i), z)
    }
    this.items.push({ mesh, c, pts: Float32Array.from(pts) })
  }

  update(cx: number, cy: number, cz: number): void {
    const reach = (FAR + CELL * Math.SQRT2) ** 2
    let mask = 0, shown = 0
    for (const it of this.items) {
      const q = it.pts
      let near = false
      for (let i = 0; i < q.length && !near; i += 3) near = (q[i] - cx) ** 2 + (q[i + 1] - cy) ** 2 + (q[i + 2] - cz) ** 2 < reach
      it.mesh.visible = near
      if (near) {
        mask |= 1 << it.c
        shown++
      }
    }
    this.near.value = mask
    this.shown = shown
  }
}
