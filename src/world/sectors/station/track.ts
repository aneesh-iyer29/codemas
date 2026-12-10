/**
 * Railway track geometry for the station sector: ballast ribbons, rails (one merged steel mesh for the whole
 * network) and sleeper placements, all built once from the shared rail network in biomes/station.ts.
 */
import * as THREE from 'three'
import { groundHeight, rng } from '../../shape'
import type { Item } from '../scatter'
import type { Track, TrackPt } from '../biomes/station'

/** rail-bed height at a track point: the deck on the viaduct, the profile in the tunnel, otherwise the ground */
export const bedY = (p: TrackPt) => (p.bridge || p.tunnel ? p.y : groundHeight(p.x, p.z))

export const BALLAST_TOP = 0.12
export const SLEEPER_H = 0.14
export const RAIL_H = 0.15
/** height of the rail head above the bed */
export const RAIL_TOP = BALLAST_TOP + SLEEPER_H + RAIL_H

export type Pt = { x: number; z: number; y: number; dx: number; dz: number }

/** Visible points of a track (drops the tunnel interior), with their bed heights; headings follow the point order. */
export function visiblePts(tr: Track): Pt[] {
  const pts = tr.pts.filter((p) => !p.tunnel)
  const flip = pts.length > 1 && (pts[1].x - pts[0].x) * pts[0].dx + (pts[1].z - pts[0].z) * pts[0].dz < 0 ? -1 : 1
  return pts.map((p) => ({ x: p.x, z: p.z, y: bedY(p), dx: p.dx * flip, dz: p.dz * flip }))
}

/** The laid runs of a track: its visible points split wherever it was taken up (TrackPt.cut) or runs in the
 * tunnel, each run with at least two points; headings follow the point order. */
export function visibleRuns(tr: Track): Pt[][] {
  const P = tr.pts
  const flip = P.length > 1 && (P[1].x - P[0].x) * P[0].dx + (P[1].z - P[0].z) * P[0].dz < 0 ? -1 : 1
  const runs: Pt[][] = []
  let cur: Pt[] = []
  for (const p of P) {
    if (p.tunnel || p.cut) {
      if (cur.length > 1) runs.push(cur)
      cur = []
      continue
    }
    cur.push({ x: p.x, z: p.z, y: bedY(p), dx: p.dx * flip, dz: p.dz * flip })
  }
  if (cur.length > 1) runs.push(cur)
  return runs
}

export type TrackSample = { x: number; z: number; y: number; dx: number; dz: number; u: number; v: number }
export const trackLen = (tr: Track) => tr.pts[tr.pts.length - 1].s

/** Position, unit heading (toward increasing s) and bed height at distance s along a track. */
export function trackAt(tr: Track, s: number): TrackSample {
  const P = tr.pts
  s = Math.max(0, Math.min(trackLen(tr), s))
  let lo = 0, hi = P.length - 1
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (P[m].s <= s) lo = m
    else hi = m
  }
  const a = P[lo], b = P[hi]
  const t = (s - a.s) / (b.s - a.s || 1)
  let dx = b.x - a.x, dz = b.z - a.z
  const l = Math.hypot(dx, dz) || 1
  dx /= l
  dz /= l
  const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t
  return { x, z, y: bedY(a) + (bedY(b) - bedY(a)) * t, dx, dz, u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t }
}

/** Ballast ribbons for every track (a low trapezoid of grey-brown stone with snowy shoulders). */
export function ballastGeometry(tracks: Pt[][], o: { half?: number; top?: number } = {}) {
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  const rand = rng(51)
  const half = o.half ?? 2.0, topHalf = half - 0.55, top = o.top ?? BALLAST_TOP
  const across = [
    [-half - 0.25, -0.12],
    [-half, -0.02],
    [-topHalf, top],
    [topHalf, top],
    [half, -0.02],
    [half + 0.25, -0.12],
  ]
  const stone = new THREE.Color('#6d655c'), dark = new THREE.Color('#4f4944'), snowC = new THREE.Color('#e4e2e6'), c = new THREE.Color()
  for (const pts of tracks) {
    const base = pos.length / 3
    pts.forEach((p, i) => {
      const nx = -p.dz, nz = p.dx
      across.forEach(([l, dy], k) => {
        pos.push(p.x + nx * l, p.y + dy, p.z + nz * l)
        const edge = k === 0 || k === 5
        const shoulder = k === 1 || k === 4
        c.copy(stone).lerp(dark, rand() * 0.5)
        if (edge) c.lerp(snowC, 0.85)
        else if (shoulder) c.lerp(snowC, 0.35 + rand() * 0.3)
        else if (rand() < 0.18) c.lerp(snowC, 0.5)
        col.push(c.r, c.g, c.b)
      })
      if (i > 0) {
        const a = base + (i - 1) * 6, b = base + i * 6
        for (let k = 0; k < 5; k++) idx.push(a + k, a + k + 1, b + k, a + k + 1, b + k + 1, b + k)
      }
    })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Both rails of every track as one mesh: a box section with a bright worn top. */
export function railGeometry(tracks: { pts: Pt[]; gauge: number }[], o: { w?: number; h?: number; lift?: number } = {}) {
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  const w = o.w ?? 0.075, h = o.h ?? RAIL_H, lift = o.lift ?? BALLAST_TOP + SLEEPER_H
  const side = new THREE.Color('#5e5552'), top = new THREE.Color('#c9ced8')
  for (const { pts, gauge } of tracks) {
    for (const s of [-1, 1]) {
      const base = pos.length / 3
      const off = (s * gauge) / 2
      pts.forEach((p, i) => {
        const nx = -p.dz, nz = p.dx
        const cx = p.x + nx * off, cz = p.z + nz * off
        const lx = cx - nx * w * 0.5, lz = cz - nz * w * 0.5, rx = cx + nx * w * 0.5, rz = cz + nz * w * 0.5
        const y0 = p.y + lift, y1 = y0 + h
        // left face (2), top (2), right face (2)
        pos.push(lx, y0, lz, lx, y1, lz, lx, y1, lz, rx, y1, rz, rx, y1, rz, rx, y0, rz)
        col.push(side.r, side.g, side.b, side.r, side.g, side.b, top.r, top.g, top.b, top.r, top.g, top.b, side.r, side.g, side.b, side.r, side.g, side.b)
        if (i > 0) {
          const a = base + (i - 1) * 6, b = base + i * 6
          for (const k of [0, 2, 4]) idx.push(a + k, a + k + 1, b + k, a + k + 1, b + k + 1, b + k)
        }
      })
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

const SLEEPER_COLORS = ['#5a4636', '#4e3c2f', '#664f3c', '#57483d', '#4a3a30']

/** Sleeper placements every `step` m along each track. */
export function sleeperItems(tracks: { pts: Pt[]; gauge: number }[], step = 0.72, seed = 7, base = BALLAST_TOP): Item[] {
  const rand = rng(seed)
  const out: Item[] = []
  for (const { pts, gauge } of tracks) {
    let carry = 0
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i]
      const len = Math.hypot(b.x - a.x, b.z - a.z)
      let d = carry
      for (; d < len; d += step) {
        const t = d / len
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t
        const y = a.y + (b.y - a.y) * t
        const dx = a.dx + (b.dx - a.dx) * t, dz = a.dz + (b.dz - a.dz) * t
        const k = gauge / 1.435
        out.push({
          x: x + (rand() - 0.5) * 0.04,
          y: y + base + SLEEPER_H * 0.5 - 0.01,
          z,
          sx: 2.5 * k,
          sy: 1,
          sz: 1,
          ry: Math.atan2(dx, dz) + (rand() - 0.5) * 0.05,
          color: SLEEPER_COLORS[Math.floor(rand() * SLEEPER_COLORS.length)],
        })
      }
      carry = d - len
    }
  }
  return out
}
