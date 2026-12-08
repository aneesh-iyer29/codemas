/**
 * The far world's landmarks, one per clock direction, all baked into two merged geometries (lit + glowing),
 * plus the few moving parts (windmill sails, the train, lift cabins, the radio dish) and the smoke emitters.
 *
 *  12 granite needles and a rock arch · 1 seracs on the glacier snout, cabins and ice-fishing huts by the
 *  lakes · 2 windmills and farmsteads among the downs' fields · 3 the ski lift up the alpine peak (towers set
 *  by cable clearance) and the chalets of the ski village at its foot · 4 the world tree in its meadow
 *  clearing · 5 the railway viaduct, its tunnel mouths sunk into the hills with wing walls · 6 the village
 *  with its church and Christmas tree · 7 the volcano's crater glow, lava ribbons down its flank, vents and a
 *  plume · 8 a ship frozen in the ice, a beacon on an island, the lighthouse coast's granite columns and sea
 *  stacks carried on along both shores, a boathouse and jetty in each cove · 9 tors, a stone ring and the
 *  radio telescope · 10 candy canes, lollipops and a gingerbread house · 11 the ice palace.
 *
 *  Footprints are seated on the lowest ground under them (seat()), so nothing floats on a slope, and
 *  checkSites() (dev only) warns if a site ends up buried under a near peak.
 */
import * as THREE from 'three'
import { rng } from '../../shape'
import { roughen } from '../../materials'
import { noise, smoothstep } from '../biomes/util'
import { between, facet, Frame, Merger, PRIM, rock, T, type ColorFn, type V3 } from './geo'
import { DEG, nearRangeHeight, reach, TAU, VOLCANO } from './ranges'
import * as SITES from './sites'
import { surfaceAt } from './sites'
import { farHeight, GLACIERS, glacierAt, prepareFarLand, RAIL, SEA_Y } from './terrain'

export type Smoke = { x: number; y: number; z: number; w: number; h: number; dark: number; speed: number; seed: number; warm?: number }
export type Hub = { x: number; y: number; z: number; yaw: number; speed: number; phase: number }

const yawTo = (x: number, z: number) => Math.atan2(-x, -z)
const F = new Frame()
const cA = new THREE.Color()
const cB = new THREE.Color()

const WARM = '#ffc46b'

// ---------------------------------------------------------------------------------------------------------
// Colour functions

const GRANITE_A = new THREE.Color('#ad9585')
const GRANITE_B = new THREE.Color('#76645c')
const GRANITE_C = new THREE.Color('#cbb7a6')
const granite: ColorFn = (x, y, z, _lx, ly, _lz, out) => {
  const n = noise(x * 0.06, y * 0.05 + z * 0.06)
  out.copy(GRANITE_B).lerp(GRANITE_A, Math.min(1, Math.max(0, ly) * 1.2) * 0.7 + 0.3 * n)
  out.lerp(GRANITE_C, smoothstep(0.6, 0.95, Math.sin(y * 0.19 + n * 2.5) * 0.5 + 0.5) * 0.4)
}
const MOOR_A = new THREE.Color('#8b8794')
const MOOR_B = new THREE.Color('#5f5c69')
const moorStone: ColorFn = (x, y, z, _lx, _ly, _lz, out) => {
  out.copy(MOOR_B).lerp(MOOR_A, 0.5 + 0.5 * noise(x * 0.15, y * 0.2 + z * 0.15))
}
const BARK_A = new THREE.Color('#40332a')
const BARK_B = new THREE.Color('#5e4a3b')
const bark: ColorFn = (x, y, z, _lx, ly, _lz, out) => {
  out.copy(BARK_A).lerp(BARK_B, 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 3 + y * 0.05 + ly * 7))
}

// ---------------------------------------------------------------------------------------------------------
// 12 o'clock: granite needles and an arch

/** The lowest ground (far land or mountain) under a footprint: the centre and n points round it at radius rad. */
function seat(x: number, z: number, rad: number, n = 6) {
  let lo = surfaceAt(x, z)
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU
    lo = Math.min(lo, surfaceAt(x + Math.cos(a) * rad, z + Math.sin(a) * rad))
  }
  return lo
}

function needles(S: Merger) {
  const rand = rng(1201)
  for (const n of SITES.NEEDLES) {
    const geo = facet(roughen(new THREE.CylinderGeometry(0.14, 1, 1, 6, 4).translate(0, 0.5, 0), 0.07, 3.1, n.seed))
    const r = n.h * (0.15 + rand() * 0.05)
    // rooted at the lowest ground round its foot, so no edge of it floats on a slope
    const y0 = seat(n.x, n.z, r * 0.9, 8) - 6
    S.add(geo, T([n.x, y0, n.z], [(rand() - 0.5) * 0.12, rand() * TAU, (rand() - 0.5) * 0.12], [r, n.h + 6, r * (0.8 + rand() * 0.4)]), granite)
    // fallen blocks at its foot
    for (let k = 0; k < 3; k++) {
      const a = rand() * TAU, d = r * (1.1 + rand() * 0.8), s = r * (0.25 + rand() * 0.25)
      const x = n.x + Math.cos(a) * d, z = n.z + Math.sin(a) * d
      S.add(ROCKS[k % ROCKS.length], T([x, seat(x, z, s * 0.8, 4) - s * 0.3, z], [rand(), rand() * TAU, rand()], [s * 1.3, s, s * 1.1]), granite)
    }
  }
  // the arch turned so both its feet stand on ground of about the same height
  const a = SITES.ARCH
  let yaw = 0, best = Infinity, hl = 0, hr = 0
  for (let k = 0; k < 24; k++) {
    const y = (k / 24) * Math.PI
    F.set(a.x, 0, a.z, y)
    const [lx, , lz] = F.at(-a.span / 2, 0, 0)
    const [rx, , rz] = F.at(a.span / 2, 0, 0)
    const l = seat(lx, lz, 6, 4), r = seat(rx, rz, 6, 4)
    if (Math.abs(l - r) < best) {
      best = Math.abs(l - r)
      yaw = y
      hl = l
      hr = r
    }
  }
  const y0 = Math.min(hl, hr) - 10
  F.set(a.x, y0, a.z, yaw)
  const g = facet(roughen(new THREE.TorusGeometry(1, 0.2, 6, 16, Math.PI), 0.05, 3.3, 9))
  S.add(g, F.T([0, 0, 0], [0, 0, 0], [a.span / 2, a.h + 10 + Math.abs(hl - hr) * 0.5, 42]), granite)
}

const ROCKS = [rock(1, 0, 0.25), rock(2, 0, 0.3), rock(3, 0, 0.22), rock(4, 0, 0.28)]

// ---------------------------------------------------------------------------------------------------------
// 1 and 11 o'clock: seracs where the glaciers end; cabins by the big lake

function pointAlong(pts: [number, number][], f: number) {
  const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]))
  let d = f * lens.reduce((a, b) => a + b, 0)
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i] || i === lens.length - 1) {
      const t = Math.min(1, d / lens[i])
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx: (bx - ax) / lens[i], tz: (bz - az) / lens[i] }
    }
    d -= lens[i]
  }
  return { x: pts[0][0], z: pts[0][1], tx: 1, tz: 0 }
}

const ICE = ['#d6f1fb', '#b4e1f2', '#93cfe8', '#c4e9f7']
function seracs(S: Merger) {
  const rand = rng(1101)
  GLACIERS.forEach((gl) => {
    for (let k = 0; k < 60; k++) {
      const f = 0.35 + Math.pow(rand(), 0.6) * 0.62
      const p = pointAlong(gl.pts, f)
      const across = (rand() - 0.5) * 1.3
      const wd = gl.w0 + (gl.w1 - gl.w0) * f
      const x = p.x - p.tz * across * wd, z = p.z + p.tx * across * wd
      if (glacierAt(x, z).mask < 0.45) continue
      const s = (4 + rand() * 7) * (0.6 + f * 0.7)
      S.add(ROCKS[k % ROCKS.length], T([x, farHeight(x, z) - s * 0.35, z], [rand() * 0.6, rand() * TAU, rand() * 0.6], [s * (0.9 + rand() * 0.6), s * (1.1 + rand() * 1.2), s * (0.9 + rand() * 0.6)]), ICE[k % ICE.length])
    }
  })
}

function cabin(S: Merger, G: Merger, smokes: Smoke[], x: number, z: number, yaw: number, wall: string, seed: number) {
  const y = seat(x, z, 5.5) - 0.4
  F.set(x, y, z, yaw)
  S.add(PRIM.box, F.T([0, 0, 0], [0, 0, 0], [9, 5, 7]), wall)
  S.add(PRIM.roof, F.T([0, 5, 0], [0, 0, 0], [10.4, 3.8, 8.6]), '#4a3a34')
  S.add(PRIM.box, F.T([2.6, 6, 1], [0, 0, 0], [1.1, 3.6, 1.1]), '#5d4c45')
  G.add(PRIM.box, F.T([-2, 1.5, 3.56], [0, 0, 0], [1.6, 1.4, 0.14]), WARM, 3)
  G.add(PRIM.box, F.T([2, 1.5, 3.56], [0, 0, 0], [1.6, 1.4, 0.14]), WARM, 3)
  const [cx, cy, cz] = F.at(2.6, 9.8, 1)
  smokes.push({ x: cx, y: cy, z: cz, w: 14, h: 38, dark: 0.15, speed: 0.6, seed })
}

// ---------------------------------------------------------------------------------------------------------
// 2 o'clock: windmills and farmsteads

function windmills(S: Merger, G: Merger, hubs: Hub[]) {
  const rand = rng(201)
  SITES.WINDMILLS.forEach(([x, z], i) => {
    const y = seat(x, z, 4) - 0.6
    const yaw = yawTo(x, z) + (rand() - 0.5) * 0.5
    F.set(x, y, z, yaw)
    S.add(PRIM.cyl8, F.T([0, -1, 0], [0, 0, 0], [6.4, 3.2, 6.4]), '#bdb2a2')
    S.add(PRIM.taper8, F.T([0, 0, 0], [0, 0, 0], [5.4, 24, 5.4]), i % 3 === 2 ? '#d9cbb6' : '#efe8dc')
    S.add(PRIM.cyl8, F.T([0, 11, 0], [0, 0, 0], [4.9, 0.8, 4.9]), '#6d5a4c')
    S.add(PRIM.cone8, F.T([0, 24, 0], [0, 0.4, 0], [4.5, 6.8, 4.5]), i % 2 ? '#7d3a2f' : '#3f4a5e')
    S.add(PRIM.boxC, F.T([0, 25.2, 3], [0, 0, 0], [1.7, 1.7, 3.2]), '#3b2f28')
    S.add(PRIM.box, F.T([0, 0, 5.1], [0, 0, 0], [2, 3.2, 1]), '#4b3a30')
    G.add(PRIM.box, F.T([0, 15.5, 4.05], [0, 0, 0], [1.3, 1.6, 0.14]), WARM, 3)
    G.add(PRIM.box, F.T([0, 6.5, 4.6], [0, 0, 0], [1.3, 1.6, 0.14]), WARM, 3)
    const [hx, hy, hz] = F.at(0, 25.2, 4.9)
    hubs.push({ x: hx, y: hy, z: hz, yaw, speed: 0.32 + rand() * 0.22, phase: rand() * TAU })
  })
}

/** One windmill's sails: four lattice blades about the local z axis (hub at the origin). */
function sailGeometry() {
  const M = new Merger()
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    const c = Math.cos(a), s = Math.sin(a)
    M.add(PRIM.boxC, T([c * 7.8, s * 7.8, 0], [0, 0, a], [15.6, 0.75, 0.55]), '#4a3a2e')
    M.add(PRIM.boxC, T([c * 9.4 - s * 1.75, s * 9.4 + c * 1.75, 0.15], [0, 0, a], [11.6, 3, 0.25]), '#f2e8d4')
    for (let k = 0; k < 4; k++) M.add(PRIM.boxC, T([c * (5 + k * 3.3) - s * 1.75, s * (5 + k * 3.3) + c * 1.75, 0.3], [0, 0, a], [0.3, 3.2, 0.2]), '#6b5545')
  }
  M.add(PRIM.boxC, T([0, 0, 0.2], [0, 0, Math.PI / 4], [1.8, 1.8, 1.2]), '#2e2620')
  return M.geometry()
}

function farm(S: Merger, G: Merger, smokes: Smoke[], x: number, z: number, seed: number) {
  const rand = rng(seed)
  const yaw = yawTo(x, z) + (rand() - 0.5) * 0.9
  const y = seat(x, z, 12, 8) - 0.5
  F.set(x, y, z, yaw)
  S.add(PRIM.box, F.T([-9, 0, 0], [0, 0, 0], [12, 8, 19]), '#9a3b2d')
  S.add(PRIM.roof, F.T([-9, 8, 0], [0, Math.PI / 2, 0], [20, 6.5, 13.4]), '#5b4038')
  S.add(PRIM.box, F.T([-9, 0, 9.6], [0, 0, 0], [5, 5.5, 0.4]), '#e9dfcf')
  S.add(PRIM.box, F.T([8, 0, 2], [0, 0, 0], [11, 7, 8]), '#e5d8c0')
  S.add(PRIM.roof, F.T([8, 7, 2], [0, 0, 0], [12, 4.6, 9.2]), '#4b3c38')
  S.add(PRIM.box, F.T([11, 8, 3], [0, 0, 0], [1.2, 4.2, 1.2]), '#6a5a52')
  for (const lx of [5.2, 10.8]) G.add(PRIM.box, F.T([lx, 2.2, 6.06], [0, 0, 0], [1.5, 1.4, 0.14]), WARM, 3)
  G.add(PRIM.box, F.T([8, 4.7, 6.06], [0, 0, 0], [1.5, 1.2, 0.14]), WARM, 3)
  S.add(PRIM.cyl8, F.T([0, 0, -11], [0, 0, 0], [3.3, 16, 3.3]), '#cfc6b6')
  S.add(PRIM.cone8, F.T([0, 16, -11], [0, 0, 0], [3.5, 3.2, 3.5]), '#7a3b30')
  // haystacks
  for (let k = 0; k < 3; k++) S.add(PRIM.ball1, F.T([-20 - k * 6, 1, 8 + (k % 2) * 6], [0, 0, 0], [3, 3.4, 3]), '#d8b56a')
  const [cx, cy, cz] = F.at(11, 12.4, 3)
  smokes.push({ x: cx, y: cy, z: cz, w: 15, h: 42, dark: 0.12, speed: 0.55, seed })
}

// ---------------------------------------------------------------------------------------------------------
// 3 o'clock: the ski lift

function skiLift(S: Merger, G: Merger) {
  const [bx, bz] = SITES.LIFT_BASE
  const [tx, tz] = SITES.LIFT_TOP
  const len = Math.hypot(tx - bx, tz - bz)
  const ux = (tx - bx) / len, uz = (tz - bz) / len
  const yaw = Math.atan2(ux, uz) // local +z uphill
  const left: V3[] = []
  const right: V3[] = []
  const anchor = (x: number, z: number, top: number) => {
    left.push([x - uz * 3.6, top, z + ux * 3.6])
    right.push([x + uz * 3.6, top, z - ux * 3.6])
  }
  // the highest ground under the cables (3.6 m either side of the line)
  const ground = (s: number) => {
    const x = bx + ux * s, z = bz + uz * s
    return Math.max(surfaceAt(x, z), surfaceAt(x - uz * 3.6, z + ux * 3.6), surfaceAt(x + uz * 3.6, z - ux * 3.6))
  }
  // stations
  const yb = seat(bx, bz, 9) - 0.6
  F.set(bx, yb, bz, yaw)
  S.add(PRIM.box, F.T([0, 0, -6], [0, 0, 0], [15, 7, 11]), '#8a4a36')
  S.add(PRIM.roof, F.T([0, 7, -6], [0, Math.PI / 2, 0], [12, 4, 16]), '#3d3a3e')
  S.add(PRIM.box, F.T([0, 0, 0], [0, 0, 0], [10, 10, 3]), '#5a5a62')
  for (const lx of [-4.5, 0, 4.5]) G.add(PRIM.box, F.T([lx, 2.4, -0.4], [0, 0, 0], [1.8, 1.6, 0.14]), WARM, 3)
  // the top station is dug into the slope: its floor at the ground under its front, the uphill end buried
  const yt = surfaceAt(tx, tz) - 0.6
  const topY = Math.max(yt + 9.5, ground(len) + 8.5)
  // towers wherever the cable would otherwise come within 9 m of the slope (the cabins hang 7.5 m under it)
  const H = 16, CLEAR = 9, STEP = 3
  anchor(bx, bz, yb + 10)
  let ls = 0, ly = yb + 10
  const clears = (s2: number, y2: number) => {
    for (let u = ls + STEP; u < s2 - 0.5; u += STEP) if (ly + ((y2 - ly) * (u - ls)) / (s2 - ls) - ground(u) < CLEAR) return false
    return true
  }
  for (let guard = 0; guard < 40 && !clears(len, topY); guard++) {
    // the farthest tower (at most 96 m on) whose span still clears the slope all the way
    let pick = -1, pickY = 0
    for (let s2 = ls + 15; s2 < Math.min(len - 8, ls + 96); s2 += STEP) {
      const y2 = ground(s2) + H
      if (!clears(s2, y2)) break
      pick = s2
      pickY = y2
    }
    if (pick < 0) {
      // even a short span would graze a hump: a taller tower just past it
      pick = Math.min(len - 8, ls + 15)
      pickY = Math.max(ground(pick) + H + 6, ly)
    }
    if (pick <= ls) break
    const x = bx + ux * pick, z = bz + uz * pick
    const gy = Math.min(ground(pick), seat(x, z, 2.5, 4)) - 2.5
    F.set(x, gy, z, yaw)
    S.add(PRIM.box, F.T([0, 0, 0], [0, 0, 0], [1.3, pickY - gy + 0.4, 1.3]), '#4c5058')
    S.add(PRIM.boxC, F.T([0, pickY - gy + 0.4, 0], [0, 0, 0], [9.6, 0.9, 0.9]), '#3c4048')
    anchor(x, z, pickY)
    ls = pick
    ly = pickY
  }
  F.set(tx, yt, tz, yaw)
  S.add(PRIM.box, F.T([0, 0, 5], [0, 0, 0], [13, 6.5, 10]), '#8a4a36')
  S.add(PRIM.roof, F.T([0, 6.5, 5], [0, Math.PI / 2, 0], [11, 3.6, 14]), '#3d3a3e')
  S.add(PRIM.box, F.T([0, 0, 0], [0, 0, 0], [10, 9.5, 3]), '#5a5a62')
  G.add(PRIM.box, F.T([0, 2.4, 0.4 - 1.6], [0, 0, 0], [3, 1.6, 0.14]), WARM, 3)
  anchor(tx, tz, topY)
  // cables
  for (const line of [left, right])
    for (let i = 0; i < line.length - 1; i++) S.add(PRIM.cyl4, between(line[i], line[i + 1], 0.22), '#2a2c30')
  // the cabin loop: up the right line, down the left
  const path = [...right, ...left.slice().reverse(), right[0]]
  return path
}

/** The ski village under the lift: chalets with steep snowy roofs, balconies and lit windows. */
function chalets(S: Merger, G: Merger) {
  const rand = rng(303)
  const WALL = ['#8a5a3c', '#a0683f', '#7a4a32', '#b07a4a']
  SITES.CHALETS.forEach(([x, z], i) => {
    const [bx, bz] = SITES.LIFT_BASE
    const yaw = Math.atan2(bx - x, bz - z) + (rand() - 0.5) * 0.6 + Math.PI
    const w = 8 + rand() * 3, d = 7 + rand() * 2, h = 4.5 + rand() * 2
    F.set(x, seat(x, z, 5.5) - 0.4, z, yaw)
    S.add(PRIM.box, F.T([0, 0, 0], [0, 0, 0], [w, 1.4, d]), '#c9c2b8')
    S.add(PRIM.box, F.T([0, 1.4, 0], [0, 0, 0], [w, h, d]), WALL[i % WALL.length])
    S.add(PRIM.roof, F.T([0, 1.4 + h, 0], [0, Math.PI / 2, 0], [d + 2, 4.6 + rand() * 1.5, w + 2.2]), '#3b3436')
    S.add(PRIM.box, F.T([0, 2.6, d / 2 + 0.9], [0, 0, 0], [w * 0.8, 0.35, 1.8]), '#5a3a28')
    S.add(PRIM.box, F.T([w * 0.25, 1.4 + h + 2, -d * 0.2], [0, 0, 0], [1, 3.6, 1]), '#5f5550')
    for (const lx of [-w * 0.25, w * 0.25]) G.add(PRIM.box, F.T([lx, 3.6, d / 2 + 0.06], [0, 0, 0], [1.6, 1.5, 0.12]), WARM, 3)
    G.add(PRIM.box, F.T([0, 1.4 + h + 1.2, d / 2 + 0.7], [0, 0, 0], [1.2, 1.2, 0.12]), '#ffe2a8', 2.6)
  })
}

/** A gondola cabin hanging from its grip (origin at the cable). */
function cabinGeometry() {
  const M = new Merger()
  M.add(PRIM.box, T([0, -2.6, 0], [0, 0, 0], [0.35, 2.6, 0.35]), '#2e3036')
  M.add(PRIM.box, T([0, -5.8, 0], [0, 0, 0], [2.8, 3.3, 3.2]), '#d8392f')
  M.add(PRIM.box, T([0, -4.6, 0], [0, 0, 0], [2.9, 1.1, 3.3]), '#cfe6f2')
  return M.geometry()
}

// ---------------------------------------------------------------------------------------------------------
// 4 o'clock: the world tree

function worldTree(S: Merger, G: Merger) {
  const t = SITES.WORLD_TREE
  const rand = rng(404)
  const y0 = farHeight(t.x, t.z) - 2
  const yaw = yawTo(t.x, t.z)
  F.set(t.x, y0, t.z, yaw)
  const trunk = facet(roughen(new THREE.CylinderGeometry(0.42, 1, 1, 12, 7).translate(0, 0.5, 0), 0.05, 4.5, 3))
  S.add(trunk, F.T([0, 0, 0], [0, 0, 0], [21, 122, 21]), bark)
  // roots flaring out over the knoll
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + rand() * 0.4
    const P = F.at(Math.cos(a) * 9, 14 + rand() * 6, Math.sin(a) * 9)
    const d = 40 + rand() * 18
    const qx = Math.cos(a) * d, qz = Math.sin(a) * d
    const Q = F.at(qx, 0, qz)
    Q[1] = farHeight(Q[0], Q[2]) - 3
    S.add(PRIM.cone6, between(P, Q, 6 + rand() * 3), bark)
  }
  // great limbs, each holding a cloud of leaves
  const crowns: V3[] = []
  const NL = 10
  for (let i = 0; i < NL; i++) {
    const a = (i / NL) * TAU + rand() * 0.4
    const P = F.at(Math.cos(a) * 5, 62 + (i % 5) * 9, Math.sin(a) * 5)
    const reach = 52 + rand() * 26
    const Q = F.at(Math.cos(a) * reach, 108 + rand() * 34, Math.sin(a) * reach)
    S.add(PRIM.taper8, between(P, Q, 7.5 - (i % 5) * 0.5), bark)
    crowns.push(Q)
  }
  crowns.push(F.at(0, 158, 0), F.at(12, 188, -8), F.at(-22, 142, 24), F.at(24, 140, -22), F.at(-8, 176, 18))
  const LEAF = ['#2f6a4a', '#285c41', '#3a7553', '#21503a']
  crowns.forEach((c, i) => {
    const s = i >= NL ? 50 + rand() * 10 : 34 + rand() * 14
    const leaf = new THREE.Color(LEAF[i % LEAF.length])
    const shade = leaf.clone().multiplyScalar(0.6)
    const fn: ColorFn = (_x, _y, _z, _lx, ly, _lz, out) => {
      out.copy(shade).lerp(leaf, smoothstep(-0.8, 0.3, ly))
    }
    S.add(rock(40 + i, 1, 0.2), T([c[0], c[1], c[2]], [rand() * 0.4, rand() * TAU, rand() * 0.4], [s * 1.15, s * 0.72, s * 1.1]), fn)
  })
  // lanterns hanging under the boughs, a glowing door between the roots, standing stones around
  for (let i = 0; i < 36; i++) {
    const a = rand() * TAU, d = 20 + rand() * 52
    const p = F.at(Math.cos(a) * d, 86 + rand() * 34, Math.sin(a) * d)
    G.add(PRIM.ball0, T(p, [0, 0, 0], 1.5 + rand()), i % 3 ? '#ffd27a' : '#9ff2ff', 3.2)
  }
  G.add(PRIM.box, F.T([0, 0, 20.4], [0, 0, 0], [6, 11, 0.8]), '#ffcf86', 2.6)
  G.add(PRIM.ball0, F.T([0, 11, 20.4], [0, 0, 0], [3, 3, 0.8]), '#ffcf86', 2.6)
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU
    const x = t.x + Math.cos(a) * 62, z = t.z + Math.sin(a) * 62
    S.add(PRIM.box, T([x, farHeight(x, z) - 1, z], [0, a, (rand() - 0.5) * 0.15], [3.2, 7 + rand() * 4, 2]), moorStone)
  }
}

// ---------------------------------------------------------------------------------------------------------
// 5 o'clock: the viaduct across the rail valley, tunnel mouths at both ends

function viaduct(S: Merger) {
  const { ax, az, bx, bz, len } = SITES.TRACK
  const ux = (bx - ax) / len, uz = (bz - az) / len
  const yaw = Math.atan2(ux, uz)
  const ground = (s: number) => farHeight(ax + ux * s, az + uz * s)
  // the deck runs level with the higher of the valley's rims (the terrain raised the tunnel hills over it)
  const deck = RAIL.deck
  // tunnel mouths: where the ground first rises 6 m over the deck on each side, set 6 m into the hill
  let s0 = NaN, s1 = NaN
  for (let s = len / 2; s >= -60; s -= 2) if (ground(s) > deck + 6) { s0 = s + 6; break }
  for (let s = len / 2; s <= len + 60; s += 2) if (ground(s) > deck + 6) { s1 = s - 6; break }
  if (Number.isNaN(s0) || Number.isNaN(s1)) {
    if (import.meta.env.DEV) console.warn('[frontier] the viaduct found no hillside to tunnel into; its portals stand at the track ends')
    if (Number.isNaN(s0)) s0 = 0
    if (Number.isNaN(s1)) s1 = len
  }
  const P = (s: number, y: number): V3 => [ax + ux * s, y, az + uz * s]
  // deck, parapets, ballast
  F.set(...P((s0 + s1) / 2, deck), yaw)
  const L = s1 - s0
  S.add(PRIM.box, F.T([0, -3, 0], [0, 0, 0], [8, 3, L]), '#a39787')
  for (const sx of [-3.7, 3.7]) S.add(PRIM.box, F.T([sx, 0, 0], [0, 0, 0], [0.6, 1.2, L]), '#8c8072')
  S.add(PRIM.box, F.T([0, 0, 0], [0, 0, 0], [4.4, 0.35, L]), '#5d5650')
  // piers and arches where the valley drops away
  const span = 24
  const piers: { s: number; g: number }[] = []
  for (let s = s0 + 10; s < s1 - 4; s += span) {
    const g = ground(s)
    if (g < deck - 7) piers.push({ s, g })
  }
  const R = (span - 4.6) / 2
  piers.forEach((p, i) => {
    F.set(...P(p.s, p.g - 4), yaw)
    const hgt = deck - 3 - (p.g - 4)
    S.add(PRIM.box, F.T([0, 0, 0], [0, 0, 0], [8.4, hgt * 0.35, 6.2]), '#9a8e7f')
    S.add(PRIM.box, F.T([0, 0, 0], [0, 0, 0], [7.4, hgt, 4.6]), '#a89c8c')
    const next = piers[i + 1]
    if (next && Math.abs(next.s - p.s - span) < 1) {
      F.set(...P(p.s + span / 2, deck - 3 - R - 0.8), yaw)
      S.add(ARCH, F.T([0, 0, 0], [0, Math.PI / 2, 0], [R, R, 21]), '#a39787')
    }
  })
  // tunnel mouths: a stone headwall round a dark bore, sunk into the slope
  for (const [s, dir] of [
    [s0, 1],
    [s1, -1],
  ] as const) {
    F.set(...P(s, deck - 3), yaw + (dir > 0 ? 0 : Math.PI))
    S.add(PRIM.box, F.T([-6.2, -4, 0], [0, 0, 0], [4.4, 18, 3.4]), '#8f8476')
    S.add(PRIM.box, F.T([6.2, -4, 0], [0, 0, 0], [4.4, 18, 3.4]), '#8f8476')
    S.add(PRIM.box, F.T([0, 10.5, 0], [0, 0, 0], [16.8, 5, 3.4]), '#8f8476')
    S.add(PRIM.box, F.T([0, -2, -1.2], [0, 0, 0], [8.2, 12.6, 2.4]), '#17130f')
    S.add(PRIM.box, F.T([0, 15.5, 0.2], [0, 0, 0], [18, 1.2, 4]), '#7b7166')
    // wing walls holding back the cutting either side
    for (const sx of [-1, 1]) S.add(PRIM.box, F.T([sx * 9.8, -4, 3.4], [0, sx * 0.5, 0], [3, 13, 9]), '#8a7f72')
  }
  // the train (≈ 78 m long, front leading) sets off with its front 14 m inside the first hill and wraps round
  // once its tail is 14 m inside the second, so it is wholly under the hills at both ends of its run
  const TRAIN = 78
  const hidden = (front: number) => {
    for (let u = 0; u <= TRAIN; u += 2) if (ground(front - u) < deck + 8) return false
    return true
  }
  if (import.meta.env.DEV && (!hidden(s0 - 14) || !hidden(s1 + TRAIN + 14))) console.warn('[frontier] a railway tunnel is too short to hide the train')
  return { deck, s0: s0 - 14, s1: s1 + TRAIN + 14, p0: s0, p1: s1, ax, az, ux, uz, yaw }
}

const ARCH = new THREE.TorusGeometry(1, 0.17, 4, 10, Math.PI)

/** The train: a locomotive and four carriages along local +x (the front at the origin). */
function trainGeometry() {
  const M = new Merger()
  // locomotive
  M.add(PRIM.box, T([-7, 0.6, 0], [0, 0, 0], [14, 1.2, 3.6]), '#2a2a2e')
  M.add(PRIM.cyl12, T([-1, 3.4, 0], [0, 0, Math.PI / 2], [1.7, 10, 1.7]), '#2f4f3e')
  M.add(PRIM.box, T([-11, 1.2, 0], [0, 0, 0], [5, 5.4, 3.7]), '#2f4f3e')
  M.add(PRIM.box, T([-11, 6.6, 0], [0, 0, 0], [5.6, 0.6, 4.1]), '#1d1d20')
  M.add(PRIM.cyl8, T([-2.5, 5, 0], [0, 0, 0], [0.7, 2.6, 0.7]), '#1d1d20')
  M.add(PRIM.box, T([-0.6, 0, 0], [0, 0, 0], [1.2, 2.2, 3.4]), '#b8322a')
  // carriages
  const COACH = ['#a1332b', '#8b2a25', '#a1332b', '#8b2a25']
  for (let i = 0; i < 4; i++) {
    const x0 = -16 - i * 15.5
    M.add(PRIM.box, T([x0 - 7, 0.9, 0], [0, 0, 0], [14.4, 4.4, 3.7]), COACH[i])
    M.add(PRIM.box, T([x0 - 7, 3.2, 0], [0, 0, 0], [13, 1.1, 3.8]), '#efd9a8')
    M.add(PRIM.box, T([x0 - 7, 5.3, 0], [0, 0, 0], [14.8, 0.5, 3.9]), '#3a3a40')
  }
  return M.geometry()
}

// ---------------------------------------------------------------------------------------------------------
// 6 o'clock: the village

const WALLS = ['#e6d5b8', '#d4a373', '#b5523b', '#efe6d6', '#c48f65', '#9a7356', '#e9c46a', '#d9bfa0']
const ROOFS = ['#4a3530', '#3e4a5c', '#5c3b2e', '#6b4a3a', '#43383a']

function village(S: Merger, G: Merger, smokes: Smoke[]) {
  const v = SITES.VILLAGE
  const rand = rng(606)
  const vy = yawTo(v.x, v.z)
  const V = new Frame().set(v.x, 0, v.z, vy)
  const houses: [number, number][] = []
  // the square at the centre, the church behind it (away from the tree)
  for (let tries = 0; tries < 900 && houses.length < 30; tries++) {
    const lx = (rand() - 0.5) * 230, lz = (rand() - 0.5) * 200
    const d = Math.hypot(lx, lz)
    if (d > 112 || d < 24) continue
    if (Math.hypot(lx, lz + 44) < 30) continue
    if (houses.some(([hx, hz]) => Math.hypot(hx - lx, hz - lz) < 19)) continue
    houses.push([lx, lz])
  }
  houses.forEach(([lx, lz], i) => {
    const [x, , z] = V.at(lx, 0, lz)
    if (Math.hypot(x, z) < 905) return
    const y = seat(x, z, 5) - 0.4
    const yaw = vy + Math.atan2(-lx, -lz) + (rand() - 0.5) * 0.3
    const w = 8 + rand() * 5, d = 7 + rand() * 3, h = 5.5 + rand() * 3
    F.set(x, y, z, yaw)
    S.add(PRIM.box, F.T([0, 0, 0], [0, 0, 0], [w, h, d]), WALLS[i % WALLS.length])
    S.add(PRIM.roof, F.T([0, h, 0], [0, 0, 0], [w + 1.2, 3.5 + rand() * 2.5, d + 1.4]), ROOFS[i % ROOFS.length])
    S.add(PRIM.box, F.T([w * 0.28, h + 1, -d * 0.18], [0, 0, 0], [1.1, 4.4, 1.1]), '#5f4f48')
    for (let k = 0; k < 3; k++) if (rand() < 0.8) G.add(PRIM.box, F.T([(k - 1) * w * 0.3, h * 0.38, d / 2 + 0.06], [0, 0, 0], [1.4, 1.4, 0.12]), k === 1 && rand() < 0.4 ? '#ffe2a8' : WARM, 3)
    for (const k of [-1, 1]) G.add(PRIM.box, F.T([k * w * 0.22, h * 0.4, -d / 2 - 0.06], [0, 0, 0], [1.4, 1.4, 0.12]), WARM, 3)
    if (i % 4 === 0) {
      const [cx, cy, cz] = F.at(w * 0.28, h + 5.6, -d * 0.18)
      smokes.push({ x: cx, y: cy, z: cz, w: 15, h: 40, dark: 0.12, speed: 0.5 + rand() * 0.2, seed: i * 3.1 })
    }
  })
  // the church
  {
    const [x, , z] = V.at(0, 0, -46)
    const y = farHeight(x, z) - 0.5
    F.set(x, y, z, vy)
    S.add(PRIM.box, F.T([0, 0, -4], [0, 0, 0], [13, 12, 28]), '#e8e0d2')
    S.add(PRIM.roof, F.T([0, 12, -4], [0, Math.PI / 2, 0], [29, 7.5, 14.4]), '#3e4654')
    S.add(PRIM.box, F.T([0, 0, 12], [0, 0, 0], [8, 27, 8]), '#ece5d8')
    S.add(PRIM.cone4, F.T([0, 27, 12], [0, Math.PI / 4, 0], [6.2, 22, 6.2]), '#3e4654')
    G.add(PRIM.ball1, F.T([0, 19, 16.1], [0, 0, 0], [2.2, 2.2, 0.4]), '#ffe3a1', 2.6)
    G.add(PRIM.box, F.T([0, 0, 16.05], [0, 0, 0], [2.8, 4.4, 0.14]), WARM, 2.6)
    for (let k = 0; k < 4; k++)
      for (const sx of [-6.56, 6.56]) G.add(PRIM.box, F.T([sx, 4, -14 + k * 6], [0, 0, 0], [0.14, 4.8, 1.6]), k % 2 ? '#ffd27a' : '#ffbf73', 2.8)
    G.add(PRIM.ball0, F.T([0, 50.5, 12], [0, 0, 0], 0.9), '#ffe9b0', 4)
  }
  // the Christmas tree in the square, lamps around it
  {
    const [x, , z] = V.at(0, 0, 0)
    const y = farHeight(x, z) - 0.3
    F.set(x, y, z, vy)
    for (let k = 0; k < 3; k++) S.add(PRIM.cone8, F.T([0, 1.5 + k * 5.2, 0], [0, k * 0.4, 0], [7 - k * 1.9, 8.5 - k * 1.2, 7 - k * 1.9]), '#1f4a33')
    const BAUBLE = ['#ff4040', '#ffd34d', '#55b8ff', '#ff7ad9', '#7dff9b']
    for (let k = 0; k < 18; k++) {
      const yy = 2.5 + rand() * 13.5, rr = (7 - (yy / 17) * 6.4) * 0.92
      const a = rand() * TAU
      G.add(PRIM.ball0, F.T([Math.cos(a) * rr, yy, Math.sin(a) * rr], [0, 0, 0], 0.55), BAUBLE[k % BAUBLE.length], 3.5)
    }
    G.add(PRIM.ball0, F.T([0, 19.6, 0], [0, 0, 0], 1.2), '#fff1b8', 4.5)
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU
      const lx = Math.cos(a) * 17, lz = Math.sin(a) * 17
      S.add(PRIM.box, F.T([lx, 0, lz], [0, 0, 0], [0.35, 5, 0.35]), '#2b2a2e')
      G.add(PRIM.ball0, F.T([lx, 5.3, lz], [0, 0, 0], 0.6), '#ffd890', 3.5)
    }
  }
}

// ---------------------------------------------------------------------------------------------------------
// 7 o'clock: the volcano's glow and steam vents

function volcano(S: Merger, G: Merger, smokes: Smoke[]) {
  const V = VOLCANO
  const crater = V.w * 0.105
  G.add(PRIM.cyl12, T([V.x, V.h * 0.845, V.z], [0, 0, 0], [crater, 2.4, crater]), '#ff5a1f', 2.4)
  G.add(PRIM.cyl12, T([V.x, V.h * 0.85, V.z], [0, 0, 0], [crater * 0.55, 2.4, crater * 0.55]), '#ffb347', 3)
  // lava streams down the side facing the tree: glowing ribbons laid on the cone, wide and bright at the
  // crater lip, narrowing and cooling to a dull red where they peter out on the lower slopes
  const inward = Math.atan2(-V.z, -V.x)
  const rand = rng(707)
  const hot = new THREE.Color('#ffb04a'), mid = new THREE.Color('#ff6a24'), cool = new THREE.Color('#b8321c')
  for (const [off, reachT, w0] of [
    [-0.42, 0.74, 15],
    [0.36, 0.8, 13],
    [0.02, 0.5, 9],
  ]) {
    let a = inward + off
    const pts: V3[] = []
    for (let k = 0; k <= 48; k++) {
      const t = 0.115 + k * 0.0145
      if (t > reachT) break
      a += (rand() - 0.5) * 0.035
      const dist = t * reach(V, a)
      const x = V.x + Math.cos(a) * dist, z = V.z + Math.sin(a) * dist
      if (nearRangeHeight(x, z) < farHeight(x, z) + 2) break
      pts.push([x, 0, z])
    }
    if (pts.length < 3) continue
    const n = pts.length
    const widths = pts.map((_, i) => w0 * (1 - 0.65 * (i / (n - 1))) * (0.85 + 0.3 * rand()))
    const cols = pts.map((_, i) => {
      const f = i / (n - 1)
      return (f < 0.4 ? hot.clone().lerp(mid, f / 0.4) : mid.clone().lerp(cool, (f - 0.4) / 0.6)).multiplyScalar(2.3 - f * 0.9)
    })
    G.add(ribbon(pts, widths, cols, 1.6), IDENTITY, 'vertex')
  }
  // the plume: a few billowing puffs over the crater rather than one column
  smokes.push({ x: V.x, y: V.h * 0.86, z: V.z, w: 150, h: 400, dark: 0.48, speed: 0.17, seed: 7, warm: 1 })
  smokes.push({ x: V.x + 30, y: V.h * 0.88, z: V.z - 18, w: 115, h: 300, dark: 0.36, speed: 0.24, seed: 17, warm: 0.7 })
  smokes.push({ x: V.x - 26, y: V.h * 0.87, z: V.z + 16, w: 105, h: 330, dark: 0.42, speed: 0.21, seed: 27, warm: 0.6 })
  smokes.push({ x: V.x + 8, y: V.h * 0.97, z: V.z + 6, w: 175, h: 470, dark: 0.3, speed: 0.14, seed: 37, warm: 0.25 })
  for (const [x, z] of SITES.VENTS) {
    const y = surfaceAt(x, z)
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + 0.3
      const px = x + Math.cos(a) * 7, pz = z + Math.sin(a) * 7
      S.add(ROCKS[k], T([px, surfaceAt(px, pz) - 1.5, pz], [k, a, 0], [5, 3.2, 4.5]), '#3a3b42')
    }
    G.add(PRIM.cyl8, T([x, y - 0.4, z], [0, 0, 0], [3.5, 1, 3.5]), '#ff7a33', 2)
    smokes.push({ x, y: y + 2, z, w: 26, h: 120, dark: 0.08, speed: 0.4, seed: x * 0.01 })
  }
}

const IDENTITY = new THREE.Matrix4()

/** A flat strip draped over the ground along a path (each edge vertex `lift` m over the surface), with a
 *  width and colour per point. Faces up. */
function ribbon(pts: V3[], widths: number[], cols: THREE.Color[], lift: number) {
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
    let tx = b[0] - a[0], tz = b[2] - a[2]
    const l = Math.hypot(tx, tz) || 1
    tx /= l
    tz /= l
    const w = widths[i] / 2
    for (const sd of [-1, 1]) {
      const x = pts[i][0] - tz * w * sd, z = pts[i][2] + tx * w * sd
      pos.push(x, surfaceAt(x, z) + lift, z)
      col.push(cols[i].r, cols[i].g, cols[i].b)
    }
    if (i) {
      const k = (i - 1) * 2
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ---------------------------------------------------------------------------------------------------------
// 8 o'clock: a ship frozen into the sea, a beacon on the island

function ship(S: Merger, G: Merger) {
  const s = SITES.SHIP
  F.set(s.x, SEA_Y - 1.6, s.z, s.yaw)
  const hull = '#4a3328'
  S.add(PRIM.box, F.T([0, 0, 0], [0.04, 0, 0.07], [7, 5, 24]), hull)
  S.add(PRIM.cone4, F.between([0, 2.5, 12], [0, 2.5, 20], 3.5, 2.5), hull)
  S.add(PRIM.box, F.T([0, 4.2, 0], [0.04, 0, 0.07], [7.4, 0.7, 24.6]), '#c7a54a')
  S.add(PRIM.box, F.T([0, 5, -8], [0.04, 0, 0.07], [6, 3.5, 6]), '#5b4033')
  for (const [mz, mh] of [
    [5, 24],
    [-3, 20],
  ]) {
    S.add(PRIM.cyl6, F.T([0, 4, mz], [0.04, 0, 0.12], [0.45, mh, 0.45]), '#3a2a22')
    S.add(PRIM.boxC, F.T([mh * 0.12, 4 + mh * 0.7, mz], [0, 0, 0.12], [9, 0.4, 0.4]), '#3a2a22')
    S.add(PRIM.boxC, F.T([mh * 0.1, 4 + mh * 0.62, mz], [0, 0, 0.12], [8.4, 1.6, 0.5]), '#efe7da')
  }
  G.add(PRIM.box, F.T([0, 5.6, -4.9], [0, 0, 0], [1.2, 1, 0.14]), WARM, 2.5)
  // a beacon tower on the island's crown
  const b = SITES.BEACON
  const y = farHeight(b.x, b.z) - 1
  F.set(b.x, y, b.z, 0)
  const bands: ColorFn = (_x, _y, _z, _lx, ly, _lz, out) => {
    out.set(Math.floor(ly * 5) % 2 ? '#c8352c' : '#f4f1ea')
  }
  S.add(PRIM.taper8, F.T([0, 0, 0], [0, 0, 0], [3.4, 24, 3.4]), bands)
  S.add(PRIM.cyl8, F.T([0, 24, 0], [0, 0, 0], [2.6, 0.8, 2.6]), '#2b2b30')
  G.add(PRIM.cyl8, F.T([0, 24.8, 0], [0, 0, 0], [1.7, 3, 1.7]), '#fff2c4', 4)
  S.add(PRIM.cone8, F.T([0, 27.8, 0], [0, 0, 0], [2.4, 2.6, 2.4]), '#c8352c')
  S.add(PRIM.box, F.T([5, 0, 0], [0, 0, 0], [6, 4, 5]), '#e9e2d6')
  S.add(PRIM.roof, F.T([5, 4, 0], [0, 0, 0], [6.6, 2.4, 5.6]), '#c8352c')
}

// ---------------------------------------------------------------------------------------------------------
// 8 o'clock, at the seam: the lighthouse coast's granite columns carried on along both shores of the fjord,
// sea stacks off them, and a boathouse with a jetty and a harbour light in each shore's cove

const COLUMN_PAINT: ColorFn[] = ['#5d646d', '#6b727b', '#545b64', '#737a82'].map((hex) => {
  const c = new THREE.Color(hex)
  const light = new THREE.Color('#9aa1a9')
  const wet = new THREE.Color('#353b42')
  return (x, y, _z, _lx, ly, _lz, out) => {
    out.copy(c)
    if (ly > 0.98) out.lerp(light, 0.4)
    else if (y < SEA_Y + 1.6) out.lerp(wet, 0.55)
    else if (Math.sin(y * 1.3 + x * 0.4) > 0.85) out.multiplyScalar(0.82)
  }
})
const HEX = new THREE.CylinderGeometry(1, 1.06, 1, 6, 1).translate(0, 0.5, 0)

function coastColumns(S: Merger) {
  const rand = rng(808)
  for (const [from, dir] of [
    [226, 1],
    [254, -1],
  ] as const) {
    for (let r = 884; r <= 1100; r += 4.2) {
      const ds = SITES.shoreAt(from, r, dir, SEA_Y + 1)
      const inland = (m: number) => farHeight(...SITES.at(ds - (dir * m) / (r * DEG), r))
      // a wall of columns at the water's edge as tall as the slope 9 m inland, in three rows stepping down
      // toward the sea like the lighthouse coast's cliff blocks; the snowy headland carries on above it
      // (dipping in long, uneven swells along the shore so the wall never reads as a fence)
      const dip = 3.2 * Math.max(0, Math.sin(r * 0.043 + dir * 1.7)) + 1.4 * Math.max(0, Math.sin(r * 0.121 + 0.6))
      const top = Math.max(SEA_Y + 5, inland(9) + 0.5 - dip)
      for (const [back, drop] of [
        [5, -0.5],
        [1.5, 1.2],
        [-2, 3.5],
      ] as const) {
        const [x, z] = SITES.at(ds - (dir * (back + (rand() - 0.5) * 1.6)) / (r * DEG), r + (rand() - 0.5) * 2.4)
        const y1 = top - drop - rand() * (1 + drop * 0.5)
        if (y1 < SEA_Y + 1.2) continue
        const rad = 2.1 + rand() * 0.4
        S.add(HEX, T([x, SEA_Y - 2.5, z], [0, rand() * 1.05, 0], [rad, y1 - SEA_Y + 2.5, rad]), COLUMN_PAINT[(rand() * 4) | 0])
      }
    }
    // sea stacks off the cliffs
    for (let k = 0; k < 3; k++) {
      const r = 905 + k * 62 + rand() * 30
      const ds = SITES.shoreAt(from, r, dir, SEA_Y + 1) + dir * (1.2 + rand() * 1.6)
      const [cx, cz] = SITES.at(ds, r)
      const H = 12 + rand() * 16
      const ring: [number, number, number][] = [[0, 0, 1]]
      for (let i = 0; i < 6; i++) ring.push([Math.cos(i * 1.047 + 0.3) * 3.3, Math.sin(i * 1.047 + 0.3) * 3.3, 0.62 + rand() * 0.3])
      for (let i = 0; i < 5; i++) ring.push([Math.cos(i * 1.26 + 0.9) * 5.8, Math.sin(i * 1.26 + 0.9) * 5.8, 0.12 + rand() * 0.25])
      for (const [ox, oz, h] of ring) S.add(HEX, T([cx + ox, SEA_Y - 2, cz + oz], [0, rand(), 0], [1.9, H * h + 2, 1.9]), COLUMN_PAINT[(rand() * 4) | 0])
    }
  }
}

function harbours(S: Merger, G: Merger) {
  const rand = rng(818)
  for (const hb of SITES.HARBOURS) {
    const ds = SITES.shoreAt(hb.deg, hb.r, hb.dir, SEA_Y + 1)
    const th = ds * DEG
    const sx = Math.cos(th) * hb.dir, sz = Math.sin(th) * hb.dir // seaward
    const [px, pz] = SITES.at(ds, hb.r)
    const yaw = Math.atan2(sx, sz) // local +z out to sea
    const floor = SEA_Y + 2.6
    // the boathouse on stilts over the water's edge
    F.set(px + sx * 3, floor, pz + sz * 3, yaw)
    for (const [lx, lz] of [
      [-4.4, -3.4],
      [4.4, -3.4],
      [-4.4, 3.4],
      [4.4, 3.4],
    ])
      S.add(PRIM.box, F.T([lx, SEA_Y - 2.5 - floor, lz], [0, 0, 0], [0.7, SEA_Y + 2.5 - (SEA_Y - 2.5) + 0.2, 0.7]), '#4a3a2e')
    S.add(PRIM.box, F.T([0, -0.4, 0], [0, 0, 0], [10.4, 0.4, 8.4]), '#6b5240')
    S.add(PRIM.box, F.T([0, 0, -0.6], [0, 0, 0], [9.6, 4.6, 6.4]), hb.dir > 0 ? '#9c3b2c' : '#355a78')
    S.add(PRIM.roof, F.T([0, 4.6, -0.6], [0, Math.PI / 2, 0], [8, 3.4, 11]), '#3b3436')
    S.add(PRIM.box, F.T([0, 0, 2.66], [0, 0, 0], [5, 3.6, 0.2]), '#2a2420')
    G.add(PRIM.box, F.T([-3.2, 1.8, 2.7], [0, 0, 0], [1.3, 1.2, 0.12]), WARM, 3)
    // the jetty out over the ice, on posts, with a harbour light at its end
    const L = 30
    F.set(px + sx * 7, SEA_Y + 1.8, pz + sz * 7, yaw)
    S.add(PRIM.box, F.T([0, 0, L / 2], [0, 0, 0], [3, 0.35, L]), '#7a5c44')
    for (let k = 0; k <= L; k += 6) for (const lx of [-1.6, 1.6]) S.add(PRIM.box, F.T([lx, -4.2, k], [0, 0, 0], [0.45, 4.8, 0.45]), '#4a3a2e')
    S.add(PRIM.box, F.T([1.2, 0.35, L - 0.6], [0, 0, 0], [0.4, 6.5, 0.4]), '#2e3036')
    S.add(PRIM.boxC, F.T([1.2, 7.1, L - 0.6], [0, 0, 0], [1.2, 1.2, 1.2]), '#2e3036')
    G.add(PRIM.ball0, F.T([1.2, 7.1, L - 0.6], [0, 0, 0], 0.75), '#ffe2a0', 4)
    // a rowing boat frozen in beside it, barrels on the boards
    S.add(PRIM.boxC, F.T([-4.6, -1.6, L * 0.55], [0.06, 0.2, 0.05], [2.4, 1, 6.4]), '#8a4a2e')
    S.add(PRIM.boxC, F.T([-4.6, -1.05, L * 0.55], [0.06, 0.2, 0.05], [1.9, 0.2, 5.6]), '#c9a77a')
    for (let k = 0; k < 3; k++) S.add(PRIM.cyl8, F.T([0.6 - k * 0.9, 0.35, 3 + rand() * 4], [0, 0, 0], [0.45, 1.1, 0.45]), '#6b4a30')
  }
}

// ---------------------------------------------------------------------------------------------------------
// 9 o'clock: tors and the radio telescope

function tors(S: Merger) {
  const rand = rng(909)
  for (const [x, z] of SITES.TORS) {
    let y = seat(x, z, 7) - 2
    const n = 3 + Math.floor(rand() * 3)
    let s = 9 + rand() * 4
    let ox = 0, oz = 0
    for (let k = 0; k < n; k++) {
      S.add(ROCKS[(k + Math.floor(rand() * 4)) % 4], T([x + ox, y + s * 0.42, z + oz], [rand() * 0.3, rand() * TAU, rand() * 0.3], [s * 1.25, s * 0.55, s * 1.05]), moorStone)
      y += s * 0.78
      s *= 0.82
      ox += (rand() - 0.5) * 3
      oz += (rand() - 0.5) * 3
    }
    for (let k = 0; k < 4; k++) {
      const a = rand() * TAU, d = 10 + rand() * 9
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
      const ss = 2.5 + rand() * 3
      S.add(ROCKS[k], T([px, farHeight(px, pz) - ss * 0.3, pz], [rand(), rand() * TAU, 0], [ss * 1.3, ss * 0.7, ss]), moorStone)
    }
  }
}

/** A ring of standing stones on the moor, a few of them capped with lintels, an altar stone in the middle. */
function stoneRing(S: Merger) {
  const rand = rng(919)
  const c = SITES.STONE_RING
  const N = 13
  const tops: V3[] = []
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + (rand() - 0.5) * 0.08
    const x = c.x + Math.cos(a) * c.r, z = c.z + Math.sin(a) * c.r
    const h = 6.5 + rand() * 3
    const y = seat(x, z, 1.6, 4) - 0.8
    S.add(PRIM.box, T([x, y, z], [(rand() - 0.5) * 0.08, -a + Math.PI / 2, (rand() - 0.5) * 0.1], [3.2, h, 1.7]), moorStone)
    tops.push([x, y + h, z])
  }
  for (const i of [0, 3, 7, 10]) {
    const p = tops[i], q = tops[(i + 1) % N]
    const yTop = Math.min(p[1], q[1]) + 0.6
    S.add(PRIM.boxC, between([p[0], yTop, p[2]], [q[0], yTop, q[2]], 0.75, 1.3), moorStone)
  }
  S.add(PRIM.box, T([c.x, seat(c.x, c.z, 3, 4) - 0.3, c.z], [0, rand() * TAU, 0], [5.5, 1.6, 2.8]), moorStone)
}

/** Ice-fishing huts out on the frozen lakes (1 o'clock), each with a stovepipe, a lit window and a hole. */
function fishingHuts(S: Merger, G: Merger) {
  const rand = rng(111)
  const WALL = ['#c0392b', '#2e86c1', '#e1b12c', '#27ae60', '#d35400', '#8e44ad', '#16a085', '#c0392b']
  SITES.FISHING_HUTS.forEach(([x, z], i) => {
    const yaw = rand() * TAU
    F.set(x, farHeight(x, z) - 0.2, z, yaw)
    S.add(PRIM.box, F.T([0, 0, 0], [0, 0, 0], [4.2, 3.2, 3.6]), WALL[i % WALL.length])
    S.add(PRIM.roof, F.T([0, 3.2, 0], [0, 0, 0], [4.8, 1.5, 4.2]), '#3b3436')
    S.add(PRIM.cyl6, F.T([1.2, 3.6, -0.6], [0, 0, 0], [0.22, 2.4, 0.22]), '#2e3036')
    G.add(PRIM.box, F.T([0, 1.6, 1.86], [0, 0, 0], [1, 0.9, 0.1]), WARM, 3)
    S.add(PRIM.cyl8, F.T([3.6, 0.02, 2.2], [0, 0, 0], [0.9, 0.08, 0.9]), '#24323c')
    S.add(PRIM.box, F.T([-3, 0, 1.4], [0, 0.3, 0], [0.7, 0.9, 0.7]), '#7a5c44')
  })
}

function dishBase(S: Merger, G: Merger) {
  const d = SITES.DISH
  const y = farHeight(d.x, d.z) - 1
  F.set(d.x, y, d.z, yawTo(d.x, d.z))
  S.add(PRIM.cyl8, F.T([0, 0, 0], [0, 0, 0], [11, 4, 11]), '#bdbab4')
  S.add(PRIM.taper8, F.T([0, 4, 0], [0, 0, 0], [7, 16, 7]), '#e6e3dc')
  S.add(PRIM.box, F.T([24, 0, 10], [0, 0.3, 0], [14, 6, 9]), '#d9d4c9')
  S.add(PRIM.roof, F.T([24, 6, 10], [0, 0.3, 0], [15, 2.6, 10]), '#5a5d66')
  for (const lx of [19, 24, 29]) G.add(PRIM.box, F.T([lx, 2.4, 14.6], [0, 0.3, 0], [1.6, 1.3, 0.14]), '#ffe0a0', 2.8)
  return { x: d.x, y: y + 20, z: d.z }
}

/** The telescope's turning part: yoke and dish (pointing 35° up toward local −z), origin at the bearing. */
function dishGeometry() {
  const M = new Merger()
  M.add(PRIM.cyl12, T([0, -1, 0], [0, 0, 0], [6, 2.4, 6]), '#c9c6bf')
  for (const sx of [-9, 9]) M.add(PRIM.box, T([sx, 0, 0], [0, 0, 0], [1.6, 13, 3.4]), '#e9e6df')
  const tilt = 0.61 // 35° above the horizon
  const D = new Frame()
  D.m.makeRotationX(tilt).setPosition(0, 12, 0)
  const R = 30, f = 21
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 6; i++) {
    const r = (i / 6) * R
    pts.push(new THREE.Vector2(Math.max(r, 0.01), (r * r) / (4 * f)))
  }
  const bowl = new THREE.LatheGeometry(pts, 22)
  const back = bowl.clone()
  const bi = back.index!
  for (let i = 0; i < bi.count; i += 3) {
    const a = bi.getX(i)
    bi.setX(i, bi.getX(i + 1))
    bi.setX(i + 1, a)
  }
  back.computeVertexNormals()
  bowl.computeVertexNormals()
  // the lathe opens up along +y: lay it on its back toward −z, then tilt
  const toFace = new THREE.Matrix4().makeRotationX(-Math.PI / 2)
  const m = new THREE.Matrix4()
  m.multiplyMatrices(D.m, toFace)
  M.add(bowl, m, '#f4f2ee')
  M.add(back, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.4, 0)), '#cfccc5')
  // feed legs to the focus
  const focus = new THREE.Vector3(0, f, 0).applyMatrix4(m)
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.5
    const rim = new THREE.Vector3(Math.cos(a) * R * 0.92, (R * R * 0.85) / (4 * f), Math.sin(a) * R * 0.92).applyMatrix4(m)
    M.add(PRIM.cyl4, between([rim.x, rim.y, rim.z], [focus.x, focus.y, focus.z], 0.35), '#b8b5ae')
  }
  M.add(PRIM.boxC, T([focus.x, focus.y, focus.z], [0, 0, 0], [2.6, 2.6, 2.6]), '#d6d3cc')
  M.add(PRIM.ball0, T([focus.x, focus.y + 1.8, focus.z], [0, 0, 0], 0.7), '#ff3b2f', 3.5)
  return M.geometry()
}

// ---------------------------------------------------------------------------------------------------------
// 10 o'clock: candy canes, lollipops, a gingerbread house

function caneGeometry(h: number) {
  const r = h * 0.12
  const pts = [
    new THREE.Vector3(0, -2, 0),
    new THREE.Vector3(0, h * 0.4, 0),
    new THREE.Vector3(0, h - r * 1.6, 0),
  ]
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI - (i / 8) * Math.PI
    pts.push(new THREE.Vector3(r + Math.cos(a) * r, h - r + Math.sin(a) * r, 0))
  }
  pts.push(new THREE.Vector3(r * 2, h - r * 2.1, 0))
  const curve = new THREE.CatmullRomCurve3(pts)
  const tubular = 40, radial = 7
  const g = new THREE.TubeGeometry(curve, tubular, h * 0.045, radial, false)
  const n = g.attributes.position.count
  const col = new Float32Array(n * 3)
  const red = new THREE.Color('#e3263c'), white = new THREE.Color('#fbf6f2')
  for (let i = 0; i < n; i++) {
    const u = Math.floor(i / (radial + 1)) / tubular, v = (i % (radial + 1)) / radial
    const c = (u * 14 + v) % 1 < 0.5 ? red : white
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

const SWIRL = [
  ['#ff5d8f', '#fff4f8'],
  ['#7a5cff', '#ffe066'],
  ['#20c4a0', '#fff4f8'],
  ['#ff8a3d', '#ffe9d6'],
  ['#ff4fa3', '#8fd3ff'],
]
function candy(S: Merger, G: Merger, smokes: Smoke[]) {
  const rand = rng(1010)
  for (const c of SITES.CANES) {
    const y = seat(c.x, c.z, c.h * 0.06, 4) - 1
    S.add(caneGeometry(c.h), T([c.x, y, c.z], [0, rand() * TAU, (rand() - 0.5) * 0.1], 1), 'vertex')
  }
  SITES.LOLLIES.forEach((l, i) => {
    const y = seat(l.x, l.z, 2, 4) - 1
    const R = l.h * 0.3
    const yaw = yawTo(l.x, l.z) + (rand() - 0.5) * 0.6
    F.set(l.x, y, l.z, yaw)
    S.add(PRIM.cyl8, F.T([0, 0, 0], [0, 0, 0], [R * 0.07, l.h - R, R * 0.07]), '#fbf6f2')
    const [a, b] = SWIRL[i % SWIRL.length]
    cA.set(a)
    cB.set(b)
    const swirl: ColorFn = (_x, _y, _z, lx, _ly, lz, out) => {
      const ang = Math.atan2(lz, lx) / TAU, rr = Math.hypot(lx, lz)
      out.copy((ang * 2 + rr * 2.2 + 10) % 1 < 0.5 ? cA : cB)
    }
    S.add(DISC, F.T([0, l.h - R, 0], [Math.PI / 2, 0, 0], [R, R * 0.16, R]), swirl)
  })
  // a gingerbread house among the gumdrops
  const [hx, hz] = SITES.GINGERBREAD
  const y = seat(hx, hz, 9) - 0.5
  F.set(hx, y, hz, yawTo(hx, hz))
  S.add(PRIM.box, F.T([0, 0, 0], [0, 0, 0], [16, 10, 12]), '#a8643a')
  S.add(PRIM.roof, F.T([0, 10, 0], [0, 0, 0], [18, 8, 14.4]), '#fff3f6')
  S.add(PRIM.box, F.T([0, 0, 6.05], [0, 0, 0], [3.4, 5.4, 0.3]), '#6b3a22')
  S.add(PRIM.box, F.T([4, 13, -2], [0, 0, 0], [1.6, 6, 1.6]), '#a8643a')
  for (const [lx, cc] of [
    [-5, '#ff6fa8'],
    [5, '#7dffcb'],
  ] as const)
    G.add(PRIM.box, F.T([lx, 4, 6.08], [0, 0, 0], [2.6, 2.6, 0.12]), cc, 2.6)
  for (let k = 0; k < 7; k++) G.add(PRIM.ball0, F.T([-7.2 + k * 2.4, 10.3, 7.3], [0, 0, 0], 0.55), ['#ff3b5c', '#47d16c', '#ffd23f'][k % 3], 3)
  const [cx, cy, cz] = F.at(4, 19.5, -2)
  smokes.push({ x: cx, y: cy, z: cz, w: 15, h: 40, dark: 0.05, speed: 0.55, seed: 10.1 })
}

const DISC = new THREE.CylinderGeometry(1, 1, 1, 24, 1)

// ---------------------------------------------------------------------------------------------------------
// 11 o'clock: the ice palace

function palace(S: Merger, G: Merger) {
  const p = SITES.PALACE
  const y = farHeight(p.x, p.z) - 1
  const yaw = yawTo(p.x, p.z)
  F.set(p.x, y, p.z, yaw, 1.35)
  const wall = '#d9f2fd', wall2 = '#b9e3f6', spire = '#9fd6f2', violet = '#b5a8f2'
  const CYAN = '#7fe7ff', VIO = '#c99cff'
  const tower = (lx: number, lz: number, r: number, h: number, cap: number, col: string, capCol: string, win: string) => {
    S.add(PRIM.cyl6, F.T([lx, 0, lz], [0, 0, 0], [r, h, r]), col)
    S.add(PRIM.cyl6, F.T([lx, h, lz], [0, 0, 0], [r * 1.15, 1.6, r * 1.15]), wall)
    S.add(PRIM.cone6, F.T([lx, h + 1.6, lz], [0, 0, 0], [r * 1.12, cap, r * 1.12]), capCol)
    for (let k = 0; k < Math.floor(h / 12); k++) {
      G.add(PRIM.box, F.T([lx, 6 + k * 11, lz + r * 0.9], [0, 0, 0], [r * 0.45, 3.2, 0.3]), k % 2 ? win : CYAN, 2.4)
    }
  }
  // keep and great spire
  tower(0, -8, 15, 62, 58, wall, spire, VIO)
  G.add(PRIM.ball0, F.T([0, 126, -8], [0, 0, 0], [3.2, 6, 3.2]), '#bff6ff', 3.5)
  // four corner towers and turrets
  for (const [lx, lz] of [
    [-40, -40],
    [40, -40],
    [-38, 22],
    [38, 22],
  ])
    tower(lx, lz, 8, 44, 32, wall2, lz < 0 ? violet : spire, VIO)
  for (const [lx, lz, h] of [
    [-22, -30, 34],
    [22, -30, 34],
    [-24, 4, 28],
    [24, 4, 28],
    [0, 26, 24],
    [0, -44, 40],
  ])
    tower(lx, lz, 4.5, h, 18, wall, violet, CYAN)
  // curtain walls with battlements
  const walls: [number, number, number, number][] = [
    [-40, -40, 40, -40],
    [40, -40, 38, 22],
    [38, 22, -38, 22],
    [-38, 22, -40, -40],
  ]
  for (const [x0, z0, x1, z1] of walls) {
    const len = Math.hypot(x1 - x0, z1 - z0)
    const wy = Math.atan2(x1 - x0, z1 - z0)
    S.add(PRIM.box, F.T([(x0 + x1) / 2, 0, (z0 + z1) / 2], [0, wy, 0], [5, 22, len]), wall2)
    for (let k = 1; k < len / 6; k++) {
      const f = k / Math.ceil(len / 6)
      S.add(PRIM.box, F.T([x0 + (x1 - x0) * f, 22, z0 + (z1 - z0) * f], [0, wy, 0], [5.4, 2.4, 2.4]), wall)
    }
  }
  // the gate on the side facing the tree
  G.add(PRIM.box, F.T([0, 0, 22.6], [0, 0, 0], [7, 11, 0.4]), CYAN, 2.2)
  G.add(PRIM.ball1, F.T([0, 11, 22.6], [0, 0, 0], [3.5, 3.5, 0.4]), CYAN, 2.2)
  // ice shards bursting from the snow around it
  const rand = rng(1111)
  for (let k = 0; k < 22; k++) {
    const a = rand() * TAU, d = 88 + rand() * 42
    const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d
    const h = 10 + rand() * 22
    S.add(PRIM.cone6, T([x, farHeight(x, z) - 2, z], [(rand() - 0.5) * 0.5, rand() * TAU, (rand() - 0.5) * 0.5], [h * 0.22, h, h * 0.22]), ICE[k % ICE.length])
  }
}

// ---------------------------------------------------------------------------------------------------------

export function buildLandmarks() {
  prepareFarLand()
  SITES.checkSites()
  const S = new Merger()
  const G = new Merger()
  const smokes: Smoke[] = []
  const hubs: Hub[] = []
  needles(S)
  seracs(S)
  SITES.CABINS.forEach(([x, z], i) => cabin(S, G, smokes, x, z, yawTo(x, z) + i * 0.4 - 0.4, ['#a33b2e', '#3f5f7a', '#b8873e'][i], 100 + i))
  windmills(S, G, hubs)
  SITES.FARMS.forEach(([x, z], i) => farm(S, G, smokes, x, z, 220 + i))
  const liftPath = skiLift(S, G)
  chalets(S, G)
  worldTree(S, G)
  const track = viaduct(S)
  village(S, G, smokes)
  volcano(S, G, smokes)
  ship(S, G)
  coastColumns(S)
  harbours(S, G)
  tors(S)
  stoneRing(S)
  fishingHuts(S, G)
  const dish = dishBase(S, G)
  candy(S, G, smokes)
  palace(S, G)

  // the lift path as flat arrays with cumulative lengths, for the cabins
  const path = new Float32Array(liftPath.length * 3)
  const cum = new Float32Array(liftPath.length)
  liftPath.forEach((p, i) => {
    path.set(p, i * 3)
    if (i) cum[i] = cum[i - 1] + Math.hypot(p[0] - liftPath[i - 1][0], p[1] - liftPath[i - 1][1], p[2] - liftPath[i - 1][2])
  })
  return {
    solid: S.geometry(),
    glow: G.geometry(),
    smokes,
    sails: { geo: sailGeometry(), hubs },
    train: { geo: trainGeometry(), ...track, speed: 7 },
    lift: { geo: cabinGeometry(), path, cum, total: cum[cum.length - 1], count: Math.max(8, Math.round(cum[cum.length - 1] / 34)), yaw: Math.atan2(liftPath[1][0] - liftPath[0][0], liftPath[1][2] - liftPath[0][2]) },
    dish: { geo: dishGeometry(), ...dish },
    tris: S.triangles + G.triangles,
  }
}

export type FarLandmarks = ReturnType<typeof buildLandmarks>
