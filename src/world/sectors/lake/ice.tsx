/**
 * The ice: every lake's flat sheet merged into one glossy vertex-coloured mesh (clear blue-green in the middle,
 * deep patches, frosted rims, snow-dusted streaks; the rim tucks under the banks so the terrain draws the
 * shoreline), and one merged mesh of marks lying on it (skate tracks, hockey lines, open water, the thin-ice
 * patch, the clear window over the fish, the frozen creek).
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CREEK, LAKES, type Lake, lakeById, lakeEdge, lakePoint } from '../biomes/lake'
import { noise, smoothstep } from '../biomes/util'
import { groundHeight, rng } from '../../shape'
import { decalMaterial, sheetMaterial } from './kit'
import { pointClear } from './corridor'
import { ICE_LIFT, iceUnder, iceY, lakeUV, lakeYaw, SHEET_EXT } from './coords'

// the lakes' coordinates and ice height live in coords.ts (light, for code outside the sector) and are re-exported here
export { ICE_LIFT, iceUnder, iceY, lakeUV, lakeYaw, SHEET_EXT }

const _c = new THREE.Color()
const ICE_CLEAR = new THREE.Color(0.36, 0.7, 0.84)
const ICE_DEEP = new THREE.Color(0.18, 0.48, 0.66)
const ICE_FROST = new THREE.Color(0.74, 0.89, 0.95)
const ICE_DUST = new THREE.Color(0.86, 0.94, 0.98)

function sheet(L: Lake) {
  const size = Math.max(L.a, L.b)
  const K = Math.max(4, Math.ceil(size / 4))
  const N = Math.max(36, Math.min(80, Math.round(size * 1.6)))
  const ext = SHEET_EXT
  const y = iceY(L)
  const pos: number[] = [], col: number[] = []
  const ring: [number, number][][] = []
  for (let j = 0; j < N; j++) {
    const th = (j / N) * Math.PI * 2
    // the margin that runs on under the bank stops short of the rail corridor (twinB's track side, train.md §4.8);
    // the ice you can see ends at the bank, before it
    let e = ext
    let p = lakePoint(L, th, e)
    while (e > 0 && !pointClear(p[0], p[1])) p = lakePoint(L, th, (e -= 0.05))
    ring.push([p as [number, number]])
  }
  const P = (k: number, j: number): [number, number] => {
    const [ex, ez] = ring[j % N][0]
    const f = k / K
    return [L.cx + (ex - L.cx) * f, L.cz + (ez - L.cz) * f]
  }
  const colour = (x: number, z: number, f: number) => {
    const n = noise(x * 0.07 + 11, z * 0.07 - 4)
    const streak = noise(x * 0.025 + z * 0.012, z * 0.09 - x * 0.02)
    _c.copy(ICE_CLEAR)
    _c.lerp(ICE_DEEP, smoothstep(-0.1, 0.5, n) * 0.75 * (1 - f * 0.6))
    _c.lerp(ICE_FROST, smoothstep(0.8, 0.97, f) * 0.8)
    _c.lerp(ICE_DUST, smoothstep(0.42, 0.8, streak) * 0.42)
    return _c
  }
  const push = (x: number, z: number, f: number) => {
    pos.push(x, y, z)
    const c = colour(x, z, f)
    col.push(c.r, c.g, c.b)
  }
  for (let k = 0; k < K; k++) {
    for (let j = 0; j < N; j++) {
      const a = P(k, j), b = P(k, j + 1), c = P(k + 1, j), d = P(k + 1, j + 1)
      const f0 = k / K, f1 = (k + 1) / K
      if (k === 0) {
        push(a[0], a[1], f0)
        push(d[0], d[1], f1)
        push(c[0], c[1], f1)
      } else {
        push(a[0], a[1], f0)
        push(b[0], b[1], f0)
        push(c[0], c[1], f1)
        push(b[0], b[1], f0)
        push(d[0], d[1], f1)
        push(c[0], c[1], f1)
      }
    }
  }
  // winding: make the faces point up
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  const nrm = g.attributes.normal
  if (nrm.getY(0) < 0) {
    const p = g.attributes.position.array as Float32Array, cc = g.attributes.color.array as Float32Array
    for (let i = 0; i < p.length; i += 9) {
      for (let k = 0; k < 3; k++) {
        const t = p[i + 3 + k]
        p[i + 3 + k] = p[i + 6 + k]
        p[i + 6 + k] = t
        const u = cc[i + 3 + k]
        cc[i + 3 + k] = cc[i + 6 + k]
        cc[i + 6 + k] = u
      }
    }
    g.computeVertexNormals()
  }
  return g
}

// ---------------------------------------------------------------------------------------------------------
// flat marks

export type Col = [number, number, number]
export const hex = (h: string): Col => {
  const c = new THREE.Color(h)
  return [c.r, c.g, c.b]
}

export class Marks {
  pos: number[] = []
  col: number[] = []
  tri(a: [number, number, number], b: [number, number, number], c: [number, number, number], col: Col) {
    // keep faces pointing up
    const ux = b[0] - a[0], uz = b[2] - a[2], vx = c[0] - a[0], vz = c[2] - a[2]
    const up = uz * vx - ux * vz
    const [p, q] = up >= 0 ? [b, c] : [c, b]
    this.pos.push(...a, ...p, ...q)
    for (let i = 0; i < 3; i++) this.col.push(...col)
  }
  /** A ribbon along a polyline at height y(x, z). */
  ribbon(pts: [number, number][], width: number, y: (x: number, z: number) => number, col: Col) {
    const L: [number, number, number][] = [], R: [number, number, number][] = []
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i]
      const [px, pz] = pts[Math.max(0, i - 1)], [nx, nz] = pts[Math.min(pts.length - 1, i + 1)]
      let dx = nx - px, dz = nz - pz
      const l = Math.hypot(dx, dz) || 1
      dx /= l
      dz /= l
      const lx = x - dz * width * 0.5, lz = z + dx * width * 0.5
      const rx = x + dz * width * 0.5, rz = z - dx * width * 0.5
      L.push([lx, y(lx, lz), lz])
      R.push([rx, y(rx, rz), rz])
    }
    for (let i = 0; i < pts.length - 1; i++) {
      this.tri(L[i], R[i], L[i + 1], col)
      this.tri(R[i], R[i + 1], L[i + 1], col)
    }
  }
  /** A filled polygon (convex-ish, fanned from its centroid) at height y. */
  poly(pts: [number, number][], y: number, col: Col, centre?: Col) {
    let cx = 0, cz = 0
    for (const [x, z] of pts) {
      cx += x
      cz += z
    }
    cx /= pts.length
    cz /= pts.length
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length]
      const start = this.pos.length
      this.tri([cx, y, cz], [a[0], y, a[1]], [b[0], y, b[1]], col)
      if (centre) {
        // colour the centre vertex differently (radial gradient)
        for (let k = 0; k < 3; k++) {
          const px = this.pos[start + k * 3], pz = this.pos[start + k * 3 + 2]
          if (Math.abs(px - cx) < 1e-6 && Math.abs(pz - cz) < 1e-6) this.col.splice(start + k * 3, 3, ...centre)
        }
      }
    }
  }
  /** A ring (annulus) at height y. */
  ring(cx: number, cz: number, r0: number, r1: number, y: number, col: Col, seg = 28, sx = 1) {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2
      const p = (r: number, t: number): [number, number, number] => [cx + Math.cos(t) * r * sx, y, cz + Math.sin(t) * r]
      this.tri(p(r0, a), p(r1, a), p(r1, b), col)
      this.tri(p(r0, a), p(r1, b), p(r0, b), col)
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeVertexNormals()
    return g
  }
}

/** The hockey rink on Long Lake's near end, in the lake's u/v metres. */
export const RINK = { lake: 'long', u: -27, v: 0.5, len: 21, wid: 10.5 }
/** The clear window over the fish (Long Lake, off the boathouse dock). */
export const FISH_WINDOW = { lake: 'long', u: 21, v: 4.6, r: 3.2 }
/** The open water near the icefall (Upper Tarn), where the ducks paddle. */
export const OPEN_WATER = { lake: 'tarn', fu: 0.6, fv: 0.18, r: 5.2 }
/** The ice-cutting field on Twin Pond A (u/v metres): scored blocks, one row already cut out. */
export const ICE_CUT = { lake: 'twinA', u: -3.6, v: 3.4, len: 6, wid: 2.6 }

function skateLoops(L: Lake, seed: number, n: number, scale: number, m: Marks, y: number) {
  const R = rng(seed)
  const white: Col = [0.97, 0.99, 1]
  for (let k = 0; k < n; k++) {
    const A = (0.25 + R() * 0.45) * scale, B = (0.2 + R() * 0.45) * scale
    const cu = (R() - 0.5) * 0.4 * scale, cv = (R() - 0.5) * 0.4 * scale
    const ph = R() * 6, ps = R() * 6, kind = R()
    const pts: [number, number][] = []
    for (let i = 0; i <= 90; i++) {
      const t = (i / 90) * Math.PI * 2
      const fu = cu + A * Math.sin(t + ph)
      const fv = cv + B * (kind < 0.5 ? Math.sin(2 * t + ps) : Math.cos(t + ps)) + 0.03 * Math.sin(t * 7 + k)
      // keep inside the floor
      const q = Math.hypot(fu, fv)
      const e = lakeEdge(L, Math.atan2(fv, fu)) * 0.8
      const s = q > e ? e / q : 1
      pts.push(lakeUV(L, fu * s * L.a, fv * s * L.b))
    }
    m.ribbon(pts, 0.11 + R() * 0.06, () => y + 0.022, white)
  }
}

function buildMarks() {
  const m = new Marks()
  const long = lakeById('long'), mirror = lakeById('mirror'), twinA = lakeById('twinA'), tarn = lakeById('tarn')
  // skate tracks on the smaller ponds and the middle of Long Lake
  skateLoops(mirror, 11, 5, 1, m, iceY(mirror))
  skateLoops(twinA, 12, 2, 0.7, m, iceY(twinA))
  skateLoops(lakeById('twinB'), 14, 3, 0.9, m, iceY(lakeById('twinB')))
  {
    const y = iceY(long) + 0.022
    const R = rng(13)
    for (let k = 0; k < 6; k++) {
      const pts: [number, number][] = []
      const u0 = -12 + R() * 6, len = 18 + R() * 14, amp = 1.5 + R() * 3, ph = R() * 6
      for (let i = 0; i <= 40; i++) {
        const u = u0 + (i / 40) * len
        if (u > 3 && u < 9) continue
        pts.push(lakeUV(long, u, -2 + k * 0.7 + amp * Math.sin(u * 0.25 + ph)))
      }
      if (pts.length > 2) m.ribbon(pts, 0.12, () => y, [0.97, 0.99, 1])
    }
  }
  // hockey rink: cleared ice, red centre line, blue lines, centre circle, creases
  {
    const y = iceY(long) + 0.016
    const { u, v, len, wid } = RINK
    const rr = 1.8
    const out: [number, number][] = []
    for (let c = 0; c < 4; c++) {
      const cu = u + (c === 0 || c === 3 ? len / 2 - rr : -len / 2 + rr) * 1
      const cv = v + (c < 2 ? wid / 2 - rr : -wid / 2 + rr)
      const a0 = [0, Math.PI / 2, Math.PI, Math.PI * 1.5][c]
      for (let i = 0; i <= 5; i++) {
        const a = a0 + (i / 5) * (Math.PI / 2)
        out.push(lakeUV(long, cu + Math.cos(a) * rr, cv + Math.sin(a) * rr))
      }
    }
    m.poly(out, y, [0.72, 0.86, 0.94]) // cleared, polished ice: a touch bluer than the snowy sheet so it reads
    const line = (uu: number, w: number, col: Col) => m.ribbon([lakeUV(long, uu, v - wid / 2 + 0.3), lakeUV(long, uu, v + wid / 2 - 0.3)], w, () => y + 0.004, col)
    line(u, 0.3, hex('#c8382c'))
    line(u - 3.6, 0.28, hex('#3b6fc4'))
    line(u + 3.6, 0.28, hex('#3b6fc4'))
    const [ccx, ccz] = lakeUV(long, u, v)
    m.ring(ccx, ccz, 1.9, 2.05, y + 0.006, hex('#3b6fc4'))
    for (const s of [-1, 1]) {
      const [gx, gz] = lakeUV(long, u + s * (len / 2 - 2.2), v)
      const pts: [number, number][] = []
      for (let i = 0; i <= 10; i++) {
        const a = -Math.PI / 2 + (i / 10) * Math.PI
        pts.push(lakeUV(long, u + s * (len / 2 - 2.2) - s * Math.cos(a) * 1.5, v + Math.sin(a) * 1.5))
      }
      pts.push([gx, gz])
      m.poly(pts, y + 0.003, [0.68, 0.82, 0.96])
    }
  }
  // the clear window over the fish: a sandy-teal lake bed seen through clear ice, darker toward its rim, a few
  // pebbles on it (the dark fish swim over it, under a clear disc)
  {
    const L = lakeById(FISH_WINDOW.lake)
    const [x, z] = lakeUV(L, FISH_WINDOW.u, FISH_WINDOW.v)
    const pts: [number, number][] = []
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2
      pts.push([x + Math.cos(a) * FISH_WINDOW.r * (1 + 0.08 * Math.sin(a * 3)), z + Math.sin(a) * FISH_WINDOW.r])
    }
    const y = iceY(L) + 0.008
    m.poly(pts, y, [0.2, 0.33, 0.33], [0.38, 0.55, 0.52])
    const R = rng(3307)
    const pebble: Col[] = [[0.52, 0.5, 0.44], [0.3, 0.33, 0.31], [0.6, 0.62, 0.56], [0.44, 0.4, 0.34]]
    for (let k = 0; k < 9; k++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * FISH_WINDOW.r * 0.72
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
      const pr = 0.14 + R() * 0.2
      const peb: [number, number][] = []
      for (let i = 0; i < 6; i++) {
        const b = (i / 6) * Math.PI * 2 + R() * 0.5
        peb.push([px + Math.cos(b) * pr * (0.8 + R() * 0.4), pz + Math.sin(b) * pr * 0.75])
      }
      m.poly(peb, y + 0.002, pebble[k % 4])
    }
    const ringPts = pts.concat([pts[0]])
    m.ribbon(ringPts, 0.35, () => iceY(L) + 0.012, [0.86, 0.95, 0.99])
  }
  // open water near the icefall, with a slushy rim, and the cracked thin ice around it
  {
    const fu = OPEN_WATER.fu, fv = OPEN_WATER.fv
    const ox = tarn.cx + fu * tarn.a * tarn.ax - fv * tarn.b * tarn.az
    const oz = tarn.cz + fu * tarn.a * tarn.az + fv * tarn.b * tarn.ax
    const y = iceY(tarn)
    // thin ice: paler, glassy grey patch
    const thin: [number, number][] = []
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      const r = 12 * (1 + 0.18 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 5))
      thin.push([ox + Math.cos(a) * r, oz + Math.sin(a) * r])
    }
    m.poly(thin, y + 0.006, [0.52, 0.72, 0.8], [0.4, 0.6, 0.7])
    const water: [number, number][] = []
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2
      const r = OPEN_WATER.r * (1 + 0.12 * Math.sin(a * 3) + 0.08 * Math.sin(a * 5 + 2))
      water.push([ox + Math.cos(a) * r, oz + Math.sin(a) * r])
    }
    m.poly(water, y + 0.012, [0.04, 0.16, 0.22], [0.02, 0.09, 0.13])
    m.ribbon(water.concat([water[0]]), 0.5, () => y + 0.016, [0.9, 0.96, 0.99])
    // a web of dark cracks across the thin ice
    const R = rng(77)
    for (let k = 0; k < 16; k++) {
      let a = R() * Math.PI * 2
      let px = ox + Math.cos(a) * (OPEN_WATER.r + 0.3), pz = oz + Math.sin(a) * (OPEN_WATER.r + 0.3)
      const pts: [number, number][] = [[px, pz]]
      for (let s = 0; s < 6; s++) {
        a += (R() - 0.5) * 0.9
        const st = 0.8 + R() * 1.4
        px += Math.cos(a) * st
        pz += Math.sin(a) * st
        pts.push([px, pz])
      }
      m.ribbon(pts, 0.07, () => y + 0.018, [0.18, 0.4, 0.5])
    }
  }
  // the ice-cutting field: a scraped rectangle scored into blocks, the row nearest the bank already cut out
  {
    const L = lakeById(ICE_CUT.lake)
    const y = iceY(L) + 0.01
    const { u, v, len, wid } = ICE_CUT
    const P = (du: number, dv: number) => lakeUV(L, u + du, v + dv)
    m.poly([P(-len / 2 - 0.3, -wid / 2 - 0.3), P(len / 2 + 0.3, -wid / 2 - 0.3), P(len / 2 + 0.3, wid / 2 + 0.3), P(-len / 2 - 0.3, wid / 2 + 0.3)], y, [0.6, 0.84, 0.93])
    const score: Col = [0.26, 0.52, 0.64]
    for (let k = 0; k <= 7; k++) m.ribbon([P(-len / 2 + k * (len / 7), -wid / 2), P(-len / 2 + k * (len / 7), wid / 2 - 0.62)], 0.05, () => y + 0.004, score)
    for (let k = 0; k <= 3; k++) m.ribbon([P(-len / 2, -wid / 2 + k * ((wid - 0.62) / 3)), P(len / 2, -wid / 2 + k * ((wid - 0.62) / 3))], 0.05, () => y + 0.004, score)
    // the open channel where a row of blocks was lifted out
    m.poly([P(-len / 2, wid / 2 - 0.62), P(len / 2, wid / 2 - 0.62), P(len / 2, wid / 2), P(-len / 2, wid / 2)], y + 0.006, [0.04, 0.17, 0.23])
    m.ribbon([P(-len / 2 - 0.1, wid / 2 + 0.08), P(len / 2 + 0.1, wid / 2 + 0.08)], 0.16, () => y + 0.008, [0.9, 0.96, 0.99])
  }
  // tracks: a fox's line of prints across Twin Pond B to its fishing hole, sled runners across the tarn
  {
    const L = lakeById('twinB')
    const y = iceY(L) + 0.02
    const R = rng(91)
    for (let k = 0; k < 22; k++) {
      const t = k / 21
      const [x, z] = lakeUV(L, -1.8 + 9 * (1 - t) * Math.cos(t * 1.3 + 0.4) * 0.8, -2.4 + 6.5 * (1 - t) * Math.sin(t * 2.2 + 0.6))
      const s = k % 2 ? 0.13 : -0.13
      m.ring(x + s * 0.7, z + s * 0.7, 0, 0.06 + R() * 0.015, y, [0.62, 0.78, 0.86], 6)
    }
    const T = lakeById('tarn')
    const ty = iceY(T) + 0.022
    for (const side of [-0.32, 0.32]) {
      const pts: [number, number][] = []
      for (let i = 0; i <= 30; i++) {
        const t = i / 30
        pts.push(lakeUV(T, -30 + 26 * t + 3 * Math.sin(t * 4), 24 - 40 * t + side + 4 * Math.sin(t * 3 + 1)))
      }
      m.ribbon(pts, 0.07, () => ty, [0.86, 0.94, 0.98])
    }
  }
  // the frozen creek from the tarn down to the Creek Pool
  {
    const dense: [number, number][] = []
    for (let i = 0; i < CREEK.length - 1; i++) {
      const [ax, az] = CREEK[i], [bx, bz] = CREEK[i + 1]
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2.5)
      for (let k = 0; k < n; k++) dense.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n])
    }
    dense.push(CREEK[CREEK.length - 1])
    m.ribbon(dense, 3.0, (x, z) => groundHeight(x, z) + 0.1, [0.66, 0.85, 0.92])
    m.ribbon(dense, 1.1, (x, z) => groundHeight(x, z) + 0.13, [0.5, 0.74, 0.84])
  }
  return m.geometry()
}

export function Ice() {
  const { sheets, marks } = useMemo(() => {
    const g = mergeGeometries(LAKES.map(sheet))!
    g.computeBoundingSphere()
    const mk = buildMarks()
    mk.computeBoundingSphere()
    return { sheets: g, marks: mk }
  }, [])
  return (
    <group name="ice">
      <mesh name="ice-sheets" geometry={sheets} material={sheetMaterial()} receiveShadow />
      <mesh name="ice-marks" geometry={marks} material={decalMaterial()} receiveShadow />
    </group>
  )
}
