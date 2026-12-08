/**
 * The Lantern Woods' one-off landmarks, each merged into a few geometries in its own local frame (origin on
 * the ground at its site, +z toward the side players arrive from) with its colliders in the same frame:
 * the Lantern Gate of giant books over the spoke path, the Scriptorium ruins, the Cipher Stones, the Book
 * Bridge over the ravine, the Great Tree with its walk-in hollow, the Hollow Log tunnel and the wishing well.
 */
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Asm, type Built, C, type ColorFn, compose, coneGeo, mixInto, pnoise, rand, type V3 } from './asm'
import { PAL, stoneFn } from './flora'
import { bookAt, glyphs, LEATHERS } from './kit'

const TAU = Math.PI * 2

/** A collider in a landmark's frame (y = centre; box half-extents; ry yaw). */
export type LShape = { kind: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; ry?: number } | { kind: 'cyl'; x: number; y: number; z: number; r: number; hh: number }
export type Landmark = { built: Built; cols: LShape[]; hooks?: V3[]; perches?: V3[]; anchors?: Record<string, V3> }

const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, ry = 0): LShape => ({ kind: 'box', x, y, z, hx, hy, hz, ry })
const cyl = (x: number, y: number, z: number, r: number, hh: number): LShape => ({ kind: 'cyl', x, y, z, r, hh })

/** Stone blocks: each block a slightly different grey, with moss on its lower sides. */
function blockFn(seed: number): ColorFn {
  const a = C(PAL.stone), l = C(PAL.stoneLt), d = C(PAL.stoneDk), m = C(PAL.moss)
  return (p, n, out) => {
    const k = Math.sin(Math.floor(p.x * 1.4 + 0.5) * 12.9898 + Math.floor(p.y * 2.2) * 78.233 + Math.floor(p.z * 1.4) * 37.719 + seed) * 43758.5453
    const f = k - Math.floor(k)
    mixInto(out, d, l, f)
    out.lerp(a, 0.35)
    if (n.y < 0.4 && p.y < 2.2) out.lerp(m, Math.max(0, (2.2 - p.y) / 2.2) * 0.5 * (0.5 + 0.5 * pnoise(p.x, p.y, p.z)))
  }
}

/** One dressed stone: a single value per block (varied greys, the odd warmer one), mottled, moss low down. */
function stoneBlock(seed: number): ColorFn {
  const h = Math.sin(seed * 12.9898 + 4.1) * 43758.5453
  const f = h - Math.floor(h)
  const a = C(PAL.stone), m = C(PAL.moss)
  const base = new THREE.Color()
  mixInto(base, C(PAL.stoneDk), C(PAL.stoneLt), 0.12 + 0.8 * f)
  if (f > 0.84) base.lerp(C('#a09682'), 0.5)
  return (p, n, out) => {
    out.copy(base).lerp(a, 0.1 + 0.14 * pnoise(p.x * 3.1, p.y * 3.1, p.z * 3.1))
    if (n.y < 0.4 && p.y < 2.4) out.lerp(m, ((2.4 - p.y) / 2.4) * 0.55 * (0.5 + 0.5 * pnoise(p.x * 1.3, p.y * 1.3, p.z * 1.3)))
  }
}

/**
 * One course of dressed blocks along local z (z0..z1) at height y, over a recessed dark mortar bed so every
 * joint reads; `stagger` starts the course with a half block (running bond).
 */
function course(a: Asm, x: number, y: number, z0: number, z1: number, depth: number, seed: number, stagger: boolean, r: () => number) {
  const H = 0.5, gap = 0.05
  a.box(depth - 0.12, H + gap, z1 - z0, '#3e403f', [x, y + (H + gap) / 2, (z0 + z1) / 2])
  let z = z0, first = true
  while (z < z1 - 0.2) {
    let len = first && stagger ? 0.5 + r() * 0.2 : 0.85 + r() * 0.5
    first = false
    if (z + len > z1 - 0.4) len = z1 - z
    a.box(depth + (r() - 0.5) * 0.05, H, len - gap, stoneBlock(seed + z * 7.3), [x + (r() - 0.5) * 0.04, y + gap / 2 + H / 2, z + len / 2], (r() - 0.5) * 0.025)
    z += len
  }
}

// ---------------------------------------------------------------------------------------------------------
// The Lantern Gate: two stacks of giant books with an open book laid across them, over the spoke path

/** The gate's open book: how far its front cover reaches toward the clearing (local +z). */
const D_FRONT = 3.56

export function lanternGate(): Landmark {
  const r = rand(7)
  const a = new Asm()
  const cols: LShape[] = []
  const hooks: V3[] = []
  const stackTop: number[] = []
  for (const s of [-1, 1]) {
    let y = -0.2
    let w0 = 3.0
    const x0 = s * 6.4
    for (let i = 0; i < 9; i++) {
      const w = w0 * (0.9 + r() * 0.1), t = 0.55 + r() * 0.22, d = 2.4 + r() * 0.3
      bookAt(a, w, t, d, LEATHERS[(i * 3 + (s > 0 ? 1 : 0)) % LEATHERS.length], [x0 + (r() - 0.5) * 0.25, y, (r() - 0.5) * 0.25], [0, (r() - 0.5) * 0.35 + (s > 0 ? Math.PI : 0), 0])
      y += t
      w0 = Math.max(2.3, w * 0.985)
    }
    stackTop.push(y)
    cols.push(box(x0, y / 2, 0, 1.35, y / 2, 1.2))
    // ivy trailing down the stack
    for (let k = 0; k < 9; k++) a.lump([0.35, 0.45, 0.2], k % 2 ? '#2e5a36' : '#3f7444', [x0 + s * -1.2 + (r() - 0.5) * 0.4, y - 0.4 - k * 0.55, 1.15 + r() * 0.1], 0, 150 + (k % 4), 0, 0.2)
  }
  const top = Math.max(stackTop[0], stackTop[1])
  // the open book across the top: covers splayed, pages fanned up from the spine (spine along x)
  a.at([0, top, 0], 0, () => {
    const L = 16, D = 3.4
    for (const s of [-1, 1]) {
      a.box(L, 0.18, D, PAL.maroon, [0, 0.09, s * (D / 2 + 0.05)], [s * -0.12, 0, 0])
      // page blocks curving up toward the spine
      for (let k = 0; k < 4; k++) {
        const z = s * (0.35 + k * 0.78)
        a.box(L - 0.4, 0.28 + (3 - k) * 0.08, 0.8, k % 2 ? PAL.cream : '#f6efdc', [0, 0.3 + (3 - k) * 0.12 + Math.abs(z) * 0.08, z], [s * -0.12, 0, 0])
      }
      // faint lines of text on the pages
      for (let k = 0; k < 7; k++) a.box(L * 0.42, 0.01, 0.06, '#6b5a48', [s * L * 0.24, 0.84 + 0.0, s * (0.6 + k * 0.33)], [s * -0.12, 0, 0])
      for (let k = 0; k < 7; k++) a.box(L * 0.42, 0.01, 0.06, '#6b5a48', [-s * L * 0.24, 0.84, s * (0.6 + k * 0.33)], [s * -0.12, 0, 0])
    }
    a.cyl(0.32, 0.32, L + 0.1, PAL.maroon, [0, 0.12, 0], [0, 0, Math.PI / 2], 10)
    // a silk bookmark ribbon slipping out over the front cover, clear of the path and high over heads
    a.box(0.24, 0.04, 1.5, '#c9a23a', [3.7, 0.8, D - 0.62], [-0.32, 0, 0])
    a.box(0.24, 1.25, 0.03, '#c9a23a', [3.7, 0.3, D + 0.22], [0, 0, 0.04])
    a.box(0.24, 0.32, 0.03, '#c9a23a', [3.73, -0.42, D + 0.22], [0, 0, 0.5])
    a.box(0.24, 0.32, 0.03, '#b08a2a', [3.62, -0.42, D + 0.24], [0, 0, -0.45])
  })
  // hooks for lanterns under the book's overhang (just under the covers, in the gate's frame)
  for (const x of [-4.7, -3.3, 3.3, 4.7]) hooks.push([x, top - 0.05, 2.1])
  for (const x of [-3.2, 3.2]) hooks.push([x, top - 0.05, -2.1])
  cols.push(box(0, top + 0.5, 0, 8, 0.5, 3.6))
  // the signboard is bolted to the open book's front edge, carved and framed (its lettering is a Text in the
  // sector): high over the path, it sits inside the book's own silhouette instead of hanging in the vista
  const signY = top + 0.3
  a.at([0, signY, D_FRONT], 0, () => {
    for (const x of [-1.7, 1.7]) a.box(0.12, 0.14, 0.3, PAL.iron, [x, 0.1, -0.16])
    a.box(4.7, 1.0, 0.12, '#4a2e1e', [0, 0, 0])
    a.box(4.45, 0.8, 0.14, '#7a5236', [0, 0, 0.01])
    a.box(4.3, 0.04, 0.15, PAL.gold, [0, 0.33, 0.015])
    a.box(4.3, 0.04, 0.15, PAL.gold, [0, -0.33, 0.015])
    for (const x of [-2.32, 2.32]) a.blob(0.11, PAL.gold, [x, 0.5, 0], 0, 0)
    // a little lantern hanging under each end of the board
    for (const x of [-2.05, 2.05]) {
      a.beam([x, -0.5, 0.0], [x, -0.72, 0.0], 0.012, PAL.iron, 4)
      a.cone(0.17, 0.12, PAL.iron, [x, -0.74, 0.0], Math.PI / 4, 4)
      a.box(0.2, 0.26, 0.2, PAL.amber, [x, -0.93, 0.0], 0, { glow: true, intensity: 3 })
      a.box(0.18, 0.03, 0.18, PAL.iron, [x, -1.07, 0.0])
    }
  })
  return { built: a.build(), cols, hooks, anchors: { sign: [0, signY, D_FRONT + 0.09] } }
}

// ---------------------------------------------------------------------------------------------------------
// The Scriptorium ruins (local: x along the sector's u, z toward the spoke path; nave along z)

/** Points along a pointed (gothic) arch of half-span w, springing at y0: [x, y, angle] per voussoir centre. */
function pointedArch(w: number, y0: number, n: number) {
  const R = 1.6 * w, c = R - w
  const apex = Math.atan2(Math.sqrt(R * R - c * c), -c)
  const out: [number, number, number, number][] = []
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const p0 = Math.PI - (Math.PI - apex) * (i / n), p1 = Math.PI - (Math.PI - apex) * ((i + 1) / n)
      const pm = (p0 + p1) / 2
      const x = c + Math.cos(pm) * R, y = Math.sin(pm) * R
      out.push([s * -x, y0 + y, s * (pm - Math.PI / 2), R * (p0 - p1)])
    }
  }
  return out
}

/**
 * A smooth pointed-arch band in the xy plane (half-span w at the springing line y0, `t` deep radially), extruded
 * `d` thick along z (centred). Each half rises from its springing; fl/fr say how far up it survives (1 = to the
 * apex, where the two halves meet on the centre line).
 */
function archBand(w: number, y0: number, t: number, d: number, fl = 1, fr = 1, steps = 12) {
  const R = 1.6 * w, c = R - w
  const end = (rad: number) => Math.acos(-c / rad)
  const parts: THREE.BufferGeometry[] = []
  for (const [s, f] of [[-1, fl], [1, fr]] as [number, number][]) {
    if (f <= 0) continue
    const n = Math.max(2, Math.round(steps * f))
    const ro = R + t / 2, rI = R - t / 2, eo = end(ro), ei = end(rI)
    const pt = (rad: number, e: number, k: number) => {
      const phi = Math.PI - (Math.PI - e) * f * (k / n)
      return new THREE.Vector2(s * -(c + Math.cos(phi) * rad), y0 + Math.sin(phi) * rad)
    }
    const pts: THREE.Vector2[] = []
    for (let k = 0; k <= n; k++) pts.push(pt(ro, eo, k))
    for (let k = n; k >= 0; k--) pts.push(pt(rI, ei, k))
    if (s > 0) pts.reverse()
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: d, bevelEnabled: false })
    g.translate(0, 0, -d / 2)
    parts.push(g)
  }
  return parts
}

export function scriptorium(): Landmark {
  const r = rand(11)
  const a = new Asm()
  const cols: LShape[] = []
  const perches: V3[] = []
  const W = 5.6, L = 12.5 // half-width and half-length of the nave
  // flagstone floor (some missing)
  for (let i = -5; i <= 5; i++)
    for (let j = -11; j <= 11; j++) {
      if (r() < 0.16) continue
      a.box(0.95, 0.12, 0.95, stoneFn(r() < 0.5 ? PAL.stoneLt : PAL.stone, 0.4), [i * 1.02 + (r() - 0.5) * 0.06, 0.02, j * 1.02 + (r() - 0.5) * 0.06], (r() - 0.5) * 0.08)
    }
  // the side walls: courses of blocks with broken tops and pointed window openings
  for (const s of [-1, 1]) {
    const x = s * W
    for (let seg = 0; seg < 5; seg++) {
      const z0 = -L + seg * 5, z1 = z0 + 5
      const hBase = [5.2, 3.6, 6.4, 2.2, 4.4][(seg + (s > 0 ? 2 : 0)) % 5]
      // a pier at the segment start, then wall courses either side of a window
      for (let c = 0; c < Math.ceil(hBase / 0.55); c++) {
        const y = c * 0.55
        const broken = y > hBase - 1.4 ? r() : 1
        const st = c % 2 === 1, sd = seg * 97 + c * 13 + (s > 0 ? 500 : 0)
        // left and right of the window opening (window from z0+1.6 to z1-1.6, above 1.4 m)
        const win = y > 1.4 && y < 4.6
        if (win) {
          course(a, x, y, z0, z0 + 1.6, 0.95, sd, st, r)
          if (broken > 0.35) course(a, x, y, z1 - 1.6, z1, 0.95, sd + 50, !st, r)
        } else if (broken > 0.3) {
          // a ragged top course has lost blocks off its ends
          const za = broken < 1 ? z0 + r() * 1.3 : z0, zb = broken < 1 ? z1 - r() * 1.3 : z1
          course(a, x, y, za, zb, 0.95, sd, st, r)
        }
      }
      if (hBase > 4.6) {
        // a pointed window head
        for (const g of archBand(0.9, 4.0, 0.5, 1.08, 1, 1, 8)) a.add(g, blockFn(seg * 3), {}, compose([x, 0, (z0 + z1) / 2], Math.PI / 2))
      }
      cols.push(box(x, hBase / 2, (z0 + z1) / 2, 0.5, hBase / 2, 2.5))
      if (hBase > 4) perches.push([x, hBase + 0.02, (z0 + z1) / 2 + (r() - 0.5) * 2])
    }
    // buttresses
    for (const z of [-L, -L + 10, -L + 20]) {
      a.box(1.1, 3.6, 1.0, blockFn(z), [x + s * 0.95, 1.8, z], 0)
      a.box(1.1, 0.6, 1.0, blockFn(z + 1), [x + s * 0.75, 3.8, z], [0, 0, s * 0.5])
      cols.push(box(x + s * 0.95, 1.8, z, 0.55, 1.8, 0.5))
    }
  }
  // transverse arches across the nave (the middle one broken)
  for (const [z, broken] of [[-6, false], [0, true], [6, false]] as [number, boolean][]) {
    for (const s of [-1, 1]) {
      a.box(1.0, 5.0, 1.0, blockFn(z * 3 + s), [s * (W - 0.6), 2.5, z])
      a.box(1.25, 0.3, 1.25, stoneFn(PAL.stoneLt), [s * (W - 0.6), 5.1, z])
      cols.push(box(s * (W - 0.6), 2.6, z, 0.5, 2.6, 0.5))
    }
    for (const g of archBand(W - 0.6, 5.25, 0.7, 0.95, broken ? 0.58 : 1, broken ? 0.4 : 1, 14)) a.add(g, blockFn(z + 9), {}, compose([0, 0, z]))
    // joints scored across the band: darker keystones every so often
    pointedArch(W - 0.6, 5.25, 7).forEach(([ax, ay, ang, len], i) => {
      if (broken && ((i > 3 && i < 7) || i > 9)) return
      if (i % 2 === 0) a.box(Math.min(0.5, len * 0.4), 0.74, 0.99, stoneFn(PAL.stoneDk, 0.3), [ax, ay, z], [0, 0, ang])
    })
  }
  // the rose-window gable at the far end (z = -L)
  {
    const z = -L
    const gw = W + 0.5
    for (let c = 0; c < 22; c++) {
      const y = c * 0.55
      const half = c < 12 ? gw : gw * Math.max(0.15, 1 - (c - 12) / 11)
      if (y > 3.2 && y < 9.2) {
        // around the rose opening (radius 2.9 at y 6.2)
        const dy = y + 0.275 - 6.2
        const open = Math.sqrt(Math.max(0, 2.95 * 2.95 - dy * dy))
        if (open < half - 0.3) {
          a.at([0, 0, z], Math.PI / 2, () => {
            course(a, 0, y, -half, -open, 1.0, c * 31, c % 2 === 1, r)
            course(a, 0, y, open, half, 1.0, c * 31 + 7, c % 2 === 0, r)
          })
        }
      } else if (c < 21 || r() < 0.5) a.at([0, 0, z], Math.PI / 2, () => course(a, 0, y, -half, half, 1.0, c * 31 + 3, c % 2 === 1, r))
    }
    // rose window frame: outer ring, inner ring, tracery spokes, petal rings
    a.at([0, 6.2, z + 0.1], 0, () => {
      a.torus(2.85, 0.24, TAU, PAL.stoneLt, [0, 0, 0], 0, [6, 28])
      a.torus(0.85, 0.16, TAU, PAL.stoneLt, [0, 0, 0], 0, [5, 16])
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * TAU
        a.box(2.0, 0.16, 0.22, PAL.stoneLt, [Math.cos(ang) * 1.85, Math.sin(ang) * 1.85, 0], [0, 0, ang])
        a.torus(0.55, 0.08, TAU, PAL.stoneLt, [Math.cos(ang + Math.PI / 8) * 1.95, Math.sin(ang + Math.PI / 8) * 1.95, 0], 0, [4, 10])
      }
      // a few panes of old glass still glowing faintly amber
      for (let i = 0; i < 8; i += 3) {
        const ang = (i / 8) * TAU + Math.PI / 8
        a.cyl(0.45, 0.45, 0.04, '#ffcf8a', [Math.cos(ang) * 1.95, Math.sin(ang) * 1.95, -0.02], [Math.PI / 2, 0, 0], 10, { glow: true, intensity: 1.4 })
      }
      a.cyl(0.7, 0.7, 0.04, '#9fd8ff', [0, 0, -0.02], [Math.PI / 2, 0, 0], 12, { glow: true, intensity: 1.2 })
    })
    cols.push(box(0, 6, z, gw, 6, 0.5))
    perches.push([-2.6, 12.1, z])
  }
  // the entrance piers with a half-fallen arch (z = +L)
  for (const s of [-1, 1]) {
    a.box(1.3, 4.6, 1.2, blockFn(40 + s), [s * 2.2, 2.3, L], 0)
    cols.push(box(s * 2.2, 2.3, L, 0.65, 2.3, 0.6))
  }
  for (const g of archBand(2.2, 4.6, 0.6, 1.1, 1, 0.38, 10)) a.add(g, blockFn(50), {}, compose([0, 0, L]))
  // columns down the nave: some standing, some broken stumps
  for (const s of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const z = -9 + k * 6 + 3
      const h = [4.2, 1.4, 2.8, 0.9][(k + (s > 0 ? 1 : 0)) % 4]
      a.cyl(0.42, 0.46, h, (p, _n, out) => out.set(Math.sin(Math.atan2(p.z - z, p.x - s * 3.2) * 8) > 0.5 ? PAL.stone : PAL.stoneLt), [s * 3.2, h / 2, z], 0, 12)
      a.box(1.0, 0.25, 1.0, stoneFn(PAL.stone), [s * 3.2, 0.12, z])
      cols.push(cyl(s * 3.2, h / 2, z, 0.48, h / 2))
    }
  // fallen column drums and tumbled blocks (some carved with letters)
  const drums: [number, number, number, number][] = [[1.4, 0.45, 4.5, 0.3], [2.6, 0.45, 5.9, 0.5], [-7.8, 0.45, 2, 1.3], [8.4, 0.45, -6, -0.4], [-1.5, 0.45, -3, 1.1]]
  for (const [x, y, z, yaw] of drums) a.cyl(0.45, 0.45, 1.3, PAL.stoneLt, [x, y, z], [Math.PI / 2, yaw, 0], 12)
  // the first two drums lie end to end: one collider for the pair
  cols.push(box(2.0, 0.45, 5.2, 0.75, 0.45, 1.55, Math.atan2(2.6 - 1.4, 5.9 - 4.5)))
  for (const [x, , z, yaw] of drums.slice(2)) cols.push(box(x, 0.45, z, 0.7, 0.45, 0.7, yaw))
  const blocks: [number, number, number][] = [[-7.6, -4, 0.4], [7.9, 3, 1.2], [-7.2, 8.5, 2.1], [6.8, 11, 0.7], [0.5, 14.5, 1.6], [-3.2, 15.3, 0.2], [3.5, -15, 2.5]]
  blocks.forEach(([x, z, yaw], i) => {
    a.at([x, 0, z], yaw, () => {
      a.box(1.3, 0.75, 0.85, blockFn(70 + i), [0, 0.3, 0], [0, 0, (i % 3) * 0.06])
      glyphs(a, 300 + i, 1.0, 0.5, 0.435, '#ffc070', 1.25, 0.05)
    })
    cols.push(box(x, 0.35, z, 0.65, 0.4, 0.45, yaw))
  })
  // the lectern with an open stone book, faintly glowing script, and two candle stubs
  a.at([0, 0.08, -L + 3], 0, () => {
    a.box(1.4, 0.3, 1.0, stoneFn(PAL.stoneLt), [0, 0.15, 0])
    a.cyl(0.32, 0.4, 1.0, stoneFn(PAL.stone, 0.4), [0, 0.8, 0], 0, 8)
    a.box(1.2, 0.18, 0.9, stoneFn(PAL.stoneLt), [0, 1.36, 0], [0.32, 0, 0])
    a.at([0, 1.5, 0.02], [0.32, 0, 0], () => {
      a.box(0.5, 0.12, 0.7, PAL.stoneLt, [-0.27, 0.04, 0], [0, 0, 0.1])
      a.box(0.5, 0.12, 0.7, PAL.stoneLt, [0.27, 0.04, 0], [0, 0, -0.1])
      for (let k = 0; k < 6; k++) for (const s of [-1, 1]) a.box(0.36, 0.01, 0.04, '#ffd89a', [s * 0.27, 0.105 - Math.abs(s) * 0.0, -0.24 + k * 0.095], [0, 0, -s * 0.1], { glow: true, intensity: 1.3 })
    })
    for (const s of [-1, 1]) {
      a.cyl(0.06, 0.07, 0.2, '#efe6d0', [s * 0.85, 0.4, 0.25], 0, 6)
      a.cone(0.03, 0.08, '#ffb347', [s * 0.85, 0.54, 0.25], 0, 5, { glow: true, intensity: 3 })
    }
  })
  cols.push(box(0, 0.75, -L + 3, 0.7, 0.75, 0.55))
  // a lettered stone tablet beside the entrance (the lettering is a Text in the sector)
  a.box(2.3, 0.35, 0.6, stoneFn(PAL.stoneDk, 0.5), [3.9, 0.15, L + 2.6])
  a.box(2.1, 1.05, 0.28, stoneFn(PAL.stoneLt, 0.3), [3.9, 0.85, L + 2.6], [-0.08, 0, 0])
  cols.push(box(3.9, 0.7, L + 2.6, 1.15, 0.7, 0.32))
  // ivy over the wall tops and down the faces
  for (let i = 0; i < 40; i++) {
    const s = r() < 0.5 ? -1 : 1
    const z = -L + r() * L * 2
    const y = 0.6 + r() * 3.6
    a.lump([0.28, 0.4, 0.22], i % 3 ? '#2e5a36' : '#3f7444', [s * (W + 0.52), y, z], [0, 0, 0], 150 + (i % 4), 0, 0.22)
  }
  return { built: a.build(), cols, perches, anchors: { plaque: [3.9, 0.92, L + 2.6 + 0.16] } }
}

// ---------------------------------------------------------------------------------------------------------
// The Cipher Stones: a ring of runestones with glowing glyphs, a stone cipher wheel at the centre

export const CIPHER = { R: 9.6, N: 11 }

/** A standing-stone slab (centred, w × h × d) narrowing to k of its width at the top; faces stay flat. */
function taperSlab(w: number, h: number, d: number, k: number) {
  const g = new THREE.BoxGeometry(w, h, d, 1, 2, 1).toNonIndexed()
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) + h / 2) / h
    p.setX(i, p.getX(i) * (1 - (1 - k) * t * t))
  }
  g.computeVertexNormals()
  return g
}

export function cipherStones(): Landmark {
  const r = rand(17)
  const a = new Asm()
  const cols: LShape[] = []
  const tops: V3[] = []
  const gateStone = (i: number) => i === 0 || i === CIPHER.N - 1
  for (let i = 0; i < CIPHER.N; i++) {
    const ang = ((i + 0.5) / CIPHER.N) * TAU
    const x = Math.sin(ang) * CIPHER.R, z = Math.cos(ang) * CIPHER.R
    const rh = r()
    const h = gateStone(i) ? 3.85 : 2.7 + rh * 1.1, w = 1.25 + r() * 0.3, d = 0.62
    // each stone faces the centre: local +z toward the middle
    a.at([x, 0, z], ang + Math.PI, () => {
      const k = 0.72 + r() * 0.16
      a.add(taperSlab(w, h, d, k), stoneFn(i % 3 ? PAL.stone : '#7d827e', 0.5), {}, compose([0, h / 2 - 0.25, 0], [(r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.06]))
      a.box(w * k * 0.95, 0.26, d * 0.92, stoneFn(PAL.stoneLt, 0.3), [0, h - 0.24, 0], [0, 0, (r() - 0.5) * 0.18])
      glyphs(a, 500 + i, w * 0.62, h * 0.55, d / 2 + 0.012, PAL.mushTeal, 2.5, 0.058)
      a.lump([0.6, 0.28, 0.4], stoneFn(PAL.stoneDk, 0.8), [w * 0.3, 0.02, d * 0.5], 0, 600 + i, 1, 0.2)
      // moss cushions round the foot on the weather side, ivy up some of the stones
      for (let j = 0; j < 3; j++) a.lump([0.26 + r() * 0.12, 0.14, 0.12], j % 2 ? '#3f6e4c' : '#4f7a4a', [(j - 1) * w * 0.32, 0.05 + r() * 0.12, -d / 2], r(), 160 + j, 0, 0.25, { bare: true })
      if (i % 3 === 1) {
        for (let j = 0; j < 7; j++) a.lump([0.2, 0.26, 0.16], j % 2 ? '#2e5a36' : '#3f7444', [w * 0.5 - j * 0.02, 0.15 + j * h * 0.11, (r() - 0.5) * d * 0.6], 0, 150 + (j % 4), 0, 0.22)
      }
    })
    cols.push(box(x, h / 2, z, w / 2, h / 2, d / 2 + 0.05, ang))
    tops.push([x, h - 0.05, z])
  }
  // a trilithon over the entrance gap (local +z, toward the trail): a lintel across the two gate stones
  {
    const a0 = (0.5 / CIPHER.N) * TAU, a1 = ((CIPHER.N - 0.5) / CIPHER.N) * TAU
    const p0: V3 = [Math.sin(a0) * (CIPHER.R + 0.5), 3.9, Math.cos(a0) * (CIPHER.R + 0.5)], p1: V3 = [Math.sin(a1) * (CIPHER.R + 0.5), 3.9, Math.cos(a1) * (CIPHER.R + 0.5)]
    a.bar(p0, p1, 1.0, 0.6, stoneFn(PAL.stone, 0.4))
    // the lintel's lettering, on its outer face (it used to be buried in the dais)
    a.at([0, 3.9, (p0[2] + p1[2]) / 2 + 0.5], 0, () => glyphs(a, 777, 3.4, 0.4, 0.012, PAL.mushTeal, 2.3, 0.05))
  }
  // the centre: a low round dais with a stone cipher wheel (two rings of letter ticks) glowing on top
  a.cyl(2.5, 2.7, 0.5, stoneFn(PAL.stoneLt, 0.35), [0, 0.2, 0], 0, 20)
  a.cyl(1.7, 1.75, 0.18, stoneFn(PAL.stone, 0.2), [0, 0.54, 0], 0.13, 20)
  const g = { glow: true, intensity: 2.0 }
  a.torus(2.2, 0.035, TAU, PAL.mushTeal, [0, 0.47, 0], [Math.PI / 2, 0, 0], [3, 40], g)
  a.torus(1.55, 0.03, TAU, PAL.mushTeal, [0, 0.645, 0], [Math.PI / 2, 0, 0], [3, 36], g)
  a.torus(0.9, 0.03, TAU, PAL.mushTeal, [0, 0.645, 0], [Math.PI / 2, 0, 0], [3, 28], g)
  for (let i = 0; i < 26; i++) {
    const ang = (i / 26) * TAU
    a.box(0.05, 0.02, i % 2 ? 0.28 : 0.42, PAL.mushTeal, [Math.sin(ang) * 1.9, 0.48, Math.cos(ang) * 1.9], ang, g)
    a.box(0.04, 0.02, 0.36, PAL.mushTeal, [Math.sin(ang + 0.12) * 1.22, 0.655, Math.cos(ang + 0.12) * 1.22], ang + 0.12, g)
  }
  a.box(0.08, 0.03, 1.5, '#ffd28a', [0.35, 0.66, 0.55], 0.6, { glow: true, intensity: 2.2 })
  cols.push(cyl(0, 0.3, 0, 2.6, 0.3))
  return { built: a.build(), cols, perches: tops }
}

// ---------------------------------------------------------------------------------------------------------
// The Book Bridge: giant books laid as a gently arched deck on book-stack piers; pencil railings

/** Deck profile: [z, top y] per deck book (local z along the bridge, y above the bridge's base level). */
export function bridgeDeck(span: number, rise: number) {
  const n = 9
  const out: { z: number; y: number; len: number }[] = []
  for (let i = 0; i < n; i++) {
    const z = -span / 2 + (i + 0.5) * (span / n)
    out.push({ z, y: rise * (1 - (z / (span / 2)) ** 2), len: span / n + 0.15 })
  }
  return out
}

/**
 * The bridge in its own frame: z along the deck (−z toward the POI side), y = 0 the rim level, the deck at
 * `deckY`; piers stand down to `floorY` (the ravine floor). `endZ` is where the steps meet the ground.
 */
export function bookBridge(span: number, deckY: number, floorY: number, groundAt: (z: number) => number): Landmark {
  const r = rand(23)
  const a = new Asm()
  const cols: LShape[] = []
  const hooks: V3[] = []
  const W = 3.6
  const deck = bridgeDeck(span, 0.9)
  deck.forEach((d, i) => {
    const y = deckY + d.y
    bookAt(a, W + 0.6, 0.62, d.len, LEATHERS[(i * 5) % LEATHERS.length], [0, y - 0.62, d.z], [0, (i % 2 ? Math.PI : 0) + (r() - 0.5) * 0.05, 0], true)
    // the three books at the crown of the arch are nearly level: they share one collider
    const mid = (deck.length - 1) / 2
    if (Math.abs(i - mid) === 1) return
    if (i === mid) cols.push(box(0, y - 0.31, d.z, (W + 0.6) / 2, 0.31, (d.len * 3) / 2))
    else cols.push(box(0, y - 0.31, d.z, (W + 0.6) / 2, 0.31, d.len / 2))
  })
  // steps of stacked books at both ends down to the ground
  for (const s of [-1, 1]) {
    const endDeckY = deckY + deck[s < 0 ? 0 : deck.length - 1].y
    const z0 = s * (span / 2)
    let y = endDeckY
    let k = 0
    while (y - groundAt(z0 + s * (k + 1) * 1.05) > 0.3 && k < 8) {
      const z = z0 + s * (k + 0.5) * 1.05
      const g = groundAt(z)
      const t = Math.min(0.42, y - g)
      const top = y - t
      const h = top - g + 0.4
      bookAt(a, W + 0.2 - k * 0.1, h, 1.2, LEATHERS[(k * 3 + (s > 0 ? 2 : 5)) % LEATHERS.length], [0, g - 0.4, z], [0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0], false)
      cols.push(box(0, (top + g - 0.4) / 2, z, (W + 0.2) / 2, (top - g + 0.4) / 2, 0.55))
      y = top
      k++
    }
  }
  // piers: stacks of giant books from the ravine floor up under the deck
  for (const pz of [-span * 0.17, span * 0.17]) {
    let y = floorY - 0.3
    const topY = deckY + 0.9 * (1 - (pz / (span / 2)) ** 2) - 0.62
    let i = 0
    while (y < topY - 0.2 && i < 14) {
      const t = Math.min(0.75, topY - y)
      bookAt(a, 3.3 - (i % 3) * 0.2, t, 2.4, LEATHERS[(i * 7 + 1) % LEATHERS.length], [(r() - 0.5) * 0.2, y, pz], [0, (r() - 0.5) * 0.3 + Math.PI / 2, 0])
      y += t
      i++
    }
    cols.push(box(0, (floorY + topY) / 2, pz, 1.4, (topY - floorY) / 2, 1.4))
  }
  // pencil railings: upright pencils as posts, long pencils as rails
  const pencil = (p0: V3, p1: V3, rr: number) => {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2]
    const len = Math.hypot(dx, dy, dz)
    const ux = dx / len, uy = dy / len, uz = dz / len
    const body = len * 0.84, tip = len * 0.12
    const b1: V3 = [p0[0] + ux * body, p0[1] + uy * body, p0[2] + uz * body]
    a.beam(p0, [p0[0] + ux * 0.25, p0[1] + uy * 0.25, p0[2] + uz * 0.25], rr * 1.02, '#e88a9a', 6)
    a.beam([p0[0] + ux * 0.25, p0[1] + uy * 0.25, p0[2] + uz * 0.25], [p0[0] + ux * 0.4, p0[1] + uy * 0.4, p0[2] + uz * 0.4], rr * 1.04, '#b8b8c0', 6)
    a.beam([p0[0] + ux * 0.4, p0[1] + uy * 0.4, p0[2] + uz * 0.4], b1, rr, '#f2c230', 6)
    const t1: V3 = [b1[0] + ux * tip, b1[1] + uy * tip, b1[2] + uz * tip]
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(ux, uy, uz))
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ')
    a.cone(rr, tip, '#e8c9a0', [(b1[0] + t1[0]) / 2, (b1[1] + t1[1]) / 2, (b1[2] + t1[2]) / 2], [e.x, e.y, e.z], 6)
    a.cone(rr * 0.35, tip * 0.35, '#2a2a2e', [t1[0] + ux * tip * 0.05, t1[1] + uy * tip * 0.05, t1[2] + uz * tip * 0.05], [e.x, e.y, e.z], 6)
  }
  for (const s of [-1, 1]) {
    const x = s * (W / 2 + 0.1)
    const posts = [0, 2, 4, 6, 8].map((i) => deck[i])
    for (const d of posts) {
      const y = deckY + d.y
      pencil([x, y + 1.35, d.z], [x, y - 0.05, d.z], 0.09)
    }
    for (let i = 0; i < posts.length - 1; i++) {
      const d0 = posts[i], d1 = posts[i + 1]
      pencil([x, deckY + d0.y + 1.05, d0.z - 0.1], [x, deckY + d1.y + 1.05, d1.z + 0.1], 0.075)
    }
    hooks.push([x, deckY + posts[2].y + 1.4, posts[2].z])
    cols.push(box(x, deckY + 0.9, 0, 0.12, 0.7, span / 2))
  }
  return { built: a.build(), cols, hooks }
}

// ---------------------------------------------------------------------------------------------------------
// The Hollow Log: a fallen giant you can walk through (axis along local z, centred at the origin)

export const LOG = { len: 21, R: 2.75, r: 2.2, axisY: 1.45 }

/** A welded, smooth-shaded quad grid: `at(i, k)` gives vertex (column i, row k); `flip` turns faces inward. */
function gridGeo(nc: number, nr: number, at: (i: number, k: number) => V3, flip: boolean) {
  const pos: number[] = [], idx: number[] = []
  for (let i = 0; i <= nc; i++) for (let k = 0; k <= nr; k++) pos.push(...at(i, k))
  const R = nr + 1
  for (let i = 0; i < nc; i++)
    for (let k = 0; k < nr; k++) {
      const p = i * R + k, q = p + 1, r = p + R, t = r + 1
      if (flip) idx.push(p, q, r, q, t, r)
      else idx.push(p, r, q, q, r, t)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  const m = mergeVertices(g, 1e-4)
  m.computeVertexNormals()
  return m
}

export function hollowLog(): Landmark {
  const r = rand(23)
  const a = new Asm()
  const cols: LShape[] = []
  const { len, R, r: ri, axisY } = LOG
  const NA = 42, NZ = 18
  // gently ragged broken ends, and the heartwood rotted a little way back from the bark at each end
  const endZ = (ang: number, s: number) => s * (len / 2 + 0.2 * Math.sin(ang * 3 + s * 1.7) + 0.1 * Math.sin(ang * 7 + s * 2.3))
  const inZ = (ang: number, s: number) => endZ(ang, s) - s * (0.16 + 0.08 * Math.sin(ang * 5 + s))
  // bark: 14 deep ridges round the log, twisting slowly along it
  const ridgeK = (ang: number, z: number) => Math.abs(Math.sin(ang * 7 + z * 0.06 + Math.sin(z * 0.4 + ang * 2) * 0.25))
  const outerRad = (ang: number, z: number) => R * (1 + 0.04 * (ridgeK(ang, z) * 2 - 1) + 0.025 * Math.sin(ang * 3 + z * 0.25))
  const innerRad = (ang: number, z: number) => ri * (1 + 0.03 * Math.sin(ang * 4 + z * 0.9))
  const angOf = (i: number) => (i / NA) * TAU
  const ring = (ang: number, rad: number, z: number): V3 => [Math.cos(ang) * rad, axisY + Math.sin(ang) * rad, z]
  const outer = gridGeo(NA, NZ, (i, k) => {
    const ang = angOf(i), z = endZ(ang, -1) + (endZ(ang, 1) - endZ(ang, -1)) * (k / NZ)
    return ring(ang, outerRad(ang, z), z)
  }, false)
  const inner = gridGeo(NA, NZ, (i, k) => {
    const ang = angOf(i), z = inZ(ang, -1) + (inZ(ang, 1) - inZ(ang, -1)) * (k / NZ)
    return ring(ang, innerRad(ang, z), z)
  }, true)
  // the broken ends: an annulus from the bark's edge in to the rotted heartwood (3 rings across)
  const ends = [-1, 1].map((s) =>
    gridGeo(NA, 3, (i, k) => {
      const ang = angOf(i), t = k / 3
      const zo = endZ(ang, s), zi = inZ(ang, s)
      const ro = outerRad(ang, zo), rI = innerRad(ang, zi)
      // the bark's own thickness stays square to the axis, then the wood dips back toward the heart
      const rad = t < 1 / 3 ? ro - (ro - (ro - 0.22)) * (t * 3) : ro - 0.22 - (ro - 0.22 - rI) * ((t - 1 / 3) * 1.5)
      const z = t < 1 / 3 ? zo : zo + (zi - zo) * ((t - 1 / 3) * 1.5)
      return ring(ang, rad, z)
    }, s < 0),
  )
  const barkA = C(PAL.bark), barkD = C(PAL.barkDk), barkL = C(PAL.barkLt), mossC = C(PAL.moss), mossL = C(PAL.mossLt), lichen = C('#a7a07c')
  const bark: ColorFn = (p, n, out) => {
    const ang = Math.atan2(p.y - axisY, p.x)
    mixInto(out, barkA, barkL, 0.3 + 0.3 * pnoise(p.x * 0.7, p.y * 0.7, p.z * 0.31))
    out.lerp(barkD, (1 - ridgeK(ang, p.z)) * 0.6)
    // moss on the shaded flanks, in patches, thickest low down
    const m = Math.max(0, 1 - Math.abs(n.y + 0.05) * 1.6) * (0.55 + 0.45 * pnoise(p.x * 0.6 + 2, p.y * 0.8, p.z * 0.45))
    if (m > 0.25) out.lerp(pnoise(p.x * 1.7, p.y * 1.7, p.z * 1.7) > 0.3 ? mossL : mossC, Math.min(1, (m - 0.25) * 1.6) * 0.85)
    if (pnoise(p.x * 1.3 + 5, p.y * 1.3, p.z * 1.3) > 0.66) out.lerp(lichen, 0.35)
  }
  a.add(outer, bark)
  const wood = C('#c79a63'), woodD = C('#8a6038'), rot = C('#5a3a24')
  for (const e of ends)
    a.add(e, (p, _n, out) => {
      const rad = Math.hypot(p.x, p.y - axisY)
      if (rad > R - 0.2) {
        bark(p, _n, out)
        out.lerp(barkD, 0.35)
        return
      }
      // growth rings in pale wood, darkening into the rotted heart
      mixInto(out, wood, woodD, 0.5 + 0.5 * Math.sin(rad * 19 + Math.sin(Math.atan2(p.y - axisY, p.x) * 3) * 0.6))
      out.lerp(rot, Math.max(0, 1 - (rad - ri) / 0.35) * 0.7)
    })
  const rotD = C('#24170f'), rotL = C('#4a3222')
  a.add(inner, (p, _n, out) => {
    mixInto(out, rotL, C('#3a271c'), 0.5 + 0.5 * Math.sin(p.z * 2.3 + p.x * 1.1))
    if (Math.sin(p.z * 5.1 + Math.atan2(p.y - axisY, p.x) * 9) > 0.6) out.lerp(rotD, 0.5)
  }, { bare: true })
  // a drift of snow along the crown of the log
  for (const [z, l] of [[-5.5, 3.6], [0.5, 4.2], [6, 3.2]] as [number, number][]) a.lump([1.15, 0.28, l], PAL.snow, [0.1, axisY + R * 1.02 + 0.05, z], 0, 180 + l, 1, 0.12)
  // icicles under the top of each broken end
  for (const s of [-1, 1])
    for (let k = 0; k < 6; k++) {
      const ang = Math.PI / 2 + (k - 2.5) * 0.17
      const z = endZ(ang, s) - s * 0.08, rad = R * 0.98
      const h = 0.25 + r() * 0.4
      a.cone(0.05 + r() * 0.03, h, '#dff2ff', [Math.cos(ang) * rad, axisY + Math.sin(ang) * rad - h / 2 - 0.02, z], [Math.PI, 0, 0], 5)
    }
  // branch stubs, broken off
  const stub = (ang: number, z: number, lenS: number, rad: number, tilt: number) => {
    const ox = Math.cos(ang), oy = Math.sin(ang)
    const base: V3 = [ox * R * 0.85, axisY + oy * R * 0.85, z]
    const tip: V3 = [ox * (R + lenS), axisY + oy * (R + lenS) + tilt, z + tilt * 0.6]
    a.tube([base, [(base[0] + tip[0]) / 2, (base[1] + tip[1]) / 2 + 0.1, (base[2] + tip[2]) / 2], tip], [rad, rad * 0.8, rad * 0.62], bark, { seg: 7, steps: 2, capEnd: true, gnarl: 0.08, seed: z })
    // the broken end: pale splintered wood poking out of the bark
    const dir = new THREE.Vector3(tip[0] - base[0], tip[1] - base[1], tip[2] - base[2]).normalize()
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...tip), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), new THREE.Vector3(rad * 0.55, 0.4, rad * 0.55))
    a.add(coneGeo(5), '#c79a63', {}, m)
  }
  stub(1.15, -4.2, 1.3, 0.5, 0.6)
  stub(2.1, 5.2, 1.0, 0.45, 0.5)
  stub(0.25, 1.6, 0.8, 0.36, 0.2)
  stub(2.85, -1.8, 0.7, 0.34, 0.15)
  // bracket fungi stepping up the flanks in clusters, a few glowing teal ones by each mouth
  const shelf = C('#c9a46a'), shelfD = C('#8f6a3e'), cream = C('#efe0bf')
  const fungus = (ang: number, z: number, n: number, glow: boolean) => {
    for (let k = 0; k < n; k++) {
      const ag = ang + (k - n / 2) * 0.1, zz = z + (r() - 0.5) * 0.7
      const rad = outerRad(ag, zz) - 0.03, w = 0.28 + r() * 0.22
      // a shelf: a flattened dome standing out level from the bark
      const pos: V3 = [Math.cos(ag) * rad, axisY + Math.sin(ag) * rad, zz]
      if (glow) {
        a.dome([w * 0.8, w * 0.28, w * 0.6], PAL.mushTeal, pos, 0, 8, { glow: true, intensity: 2.2 })
        a.dome([w * 0.78, w * 0.06, w * 0.58], '#bfffee', pos, [Math.PI, 0, 0], 8, { glow: true, intensity: 1.6 })
      } else {
        a.dome([w, w * 0.32, w * 0.72], (p, nn, out) => {
          mixInto(out, shelfD, shelf, 0.6 + 0.4 * nn.y)
          if (Math.sin(Math.hypot(p.x - pos[0], p.z - pos[2]) * 40) > 0.6) out.lerp(cream, 0.3)
        }, pos, 0, 9)
        // the pale gills underneath
        a.dome([w * 0.97, w * 0.07, w * 0.7], cream, pos, [Math.PI, 0, 0], 9)
      }
    }
  }
  fungus(0.55, -6.5, 4, false)
  fungus(0.15, 2.8, 3, false)
  fungus(2.6, -3.2, 4, false)
  fungus(2.95, 4.6, 3, false)
  fungus(3.35, 8.2, 3, true)
  fungus(6.1, -8.6, 3, true)
  // inside: moss on the floor, glowing mushrooms along the walls, a little lantern halfway
  for (let i = 0; i < 9; i++) {
    const z = -len / 2 + 2 + i * 2.1
    const s = i % 2 ? 1 : -1
    const fy = 0.08
    a.lump([0.6, 0.12, 0.9], '#3f6e4c', [s * 1.05, fy, z], 0, 170 + (i % 3), 1, 0.2, { bare: true })
    a.cyl(0.03, 0.04, 0.2, PAL.stem, [s * 1.25, fy + 0.12, z + 0.4], 0, 5, { bare: true })
    a.dome([0.11, 0.07, 0.11], PAL.mushTeal, [s * 1.25, fy + 0.22, z + 0.4], 0, 8, { glow: true, intensity: 2.2 })
  }
  a.beam([0, axisY + ri - 0.05, 0.5], [0, axisY + ri - 0.55, 0.5], 0.012, PAL.iron, 4)
  a.box(0.18, 0.26, 0.18, PAL.amber, [0, axisY + ri - 0.75, 0.5], 0, { glow: true, intensity: 3 })
  a.cone(0.16, 0.14, PAL.iron, [0, axisY + ri - 0.57, 0.5], Math.PI / 4, 4, { bare: true })
  // walls: walk-through between them; the floor inside is the ground
  for (const s of [-1, 1]) cols.push(box(s * (ri * 0.74 + 0.6), 1.8, 0, 0.62, 1.8, len / 2))
  cols.push(box(0, axisY + R - 0.3, 0, R * 0.8, 0.35, len / 2))
  return { built: a.build(), cols }
}

// ---------------------------------------------------------------------------------------------------------
// The wishing well of Atlas Hollow

export function wishingWell(): Landmark {
  const a = new Asm()
  const cols: LShape[] = []
  const r = rand(37)
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * TAU + (c % 2) * 0.26
      a.box(0.62, 0.24, 0.36, stoneFn(r() < 0.5 ? PAL.stone : PAL.stoneLt, 0.45), [Math.sin(ang) * 1.12, 0.12 + c * 0.25, Math.cos(ang) * 1.12], ang)
    }
  }
  a.cyl(0.95, 0.95, 0.04, '#1e3a44', [0, 0.55, 0], 0, 16, { bare: true })
  a.cyl(0.9, 0.9, 0.02, '#5fd3c8', [0, 0.57, 0], 0, 16, { glow: true, intensity: 0.7 })
  for (let i = 0; i < 6; i++) a.cyl(0.05, 0.05, 0.01, '#e8c050', [Math.sin(i * 2.1) * 0.5, 0.59, Math.cos(i * 1.7) * 0.5], 0, 8, { glow: true, intensity: 1.6 })
  for (const s of [-1, 1]) a.cyl(0.09, 0.11, 2.4, PAL.woodDk, [s * 1.15, 1.2, 0], 0, 6)
  a.cyl(0.07, 0.07, 2.5, PAL.wood, [0, 1.95, 0], [0, 0, Math.PI / 2], 6)
  a.beam([1.25, 1.95, 0], [1.25, 1.65, 0.3], 0.03, PAL.iron, 4)
  a.beam([0.1, 1.95, 0], [0.1, 1.05, 0], 0.012, '#c9a66b', 4)
  a.cyl(0.16, 0.13, 0.26, PAL.wood, [0.1, 0.92, 0], 0, 8)
  // a shingled roof
  for (const s of [-1, 1]) a.box(1.0, 0.07, 2.9, '#6a3a2a', [s * 0.42, 2.72, 0], [0, 0, s * 0.72])
  a.box(0.12, 0.12, 2.95, '#4a2a1e', [0, 3.05, 0])
  cols.push(cyl(0, 0.5, 0, 1.4, 0.5))
  return { built: a.build(), cols }
}
