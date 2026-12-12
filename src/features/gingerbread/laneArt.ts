/**
 * Gingerbread Lane's fixed dressing (gingerbread.md §4.2, §4.3 and §5 "Tent and lane dressing"), in the bakery POI's
 * frame (plots.ts), with y measured from the POI's origin:
 * - each board's frosting skirt, from just under the board down to 0.25 m below the lowest ground under it;
 * - each plot's name plate: a gingerbread cookie with a cream icing face and a piped border, on a cane post at the
 *   board's path edge, facing the path and turned 20° toward the tree;
 * - the gateposts at the lane's tree end, cane pillars with lanterns, the left one carrying the "Gingerbread Lane"
 *   sign over the path's edge; and the "Decorating Tent" signpost by the h10 crossing, its arrow toward the tent;
 * - their colliders (skirts, posts, plates, gateposts), and the frames the words go on (`textQuads`).
 * Built once: one solid geometry (plain()), one glow geometry (the lanterns), no shadows cast.
 */
import * as THREE from 'three'
import type { Shape } from '../../world/sectors/scatter'
import { caneGeo } from '../../world/sectors/bakery/geo'
import { BOARD_T } from './format'
import { GATEPOSTS, PLATE_Y, SKIRT_DROP, TENT_SIGNPOST, type BoardLevel } from './laneSite'
import { Soup, box, latheY, lin, octa, put, shade, slab, type RGB, type V3 } from './mesh'
import { PLOTS } from './plots'

const GINGER = lin('#b8692f')
const GINGER_EDGE = lin('#8f4a1f')
const CREAM = lin('#fff4e2')
const ICING = lin('#fffaf6')
const PINK = lin('#ffb3cf')
const FROST = lin('#fff1f4')
const LANTERN = lin('#3a2a30')
const BULB: RGB = [2.4, 1.7, 0.9]

/** The skirt's radius: inside both a round board (3.5) and a square one's edges (±3.5). */
export const SKIRT_R = 3.42
/** A plate's cookie and the words on it (m). */
export const PLATE_W = 0.94
export const PLATE_H = 0.42
const PLATE_T = 0.05
export const TEXT_W = 0.8
export const TEXT_H = 0.3
const GATE_H = 2.6
const GATE_R = 0.2
/** The lane sign over the path's edge, hung off the left gatepost (m). */
const SIGN_W = 1.9
const SIGN_H = 0.64
const SIGN_Y = 2.25
/** The signpost's arrow board (m). */
const ARROW_W = 1.15
const ARROW_H = 0.38
const ARROW_Y = 1.45

/** A flat frame the words go on: centre, its right and up axes (unit) and its face normal, in the POI frame. */
export interface TextFrame {
  cell: number
  c: V3
  right: V3
  up: V3
  n: V3
  w: number
  h: number
}

export interface LaneArtInput {
  /** Each board's level (world y), laneSite.ts `boardLevels`. */
  levels: readonly BoardLevel[]
  /** Each plate post's ground (world y). */
  plateGround: readonly number[]
  /** Ground (world y) at POI-local (x, z). */
  groundAt: (x: number, z: number) => number
  /** The POI origin's world y: everything here is measured from it. */
  originY: number
  /** Atlas cells: the lane sign's and the signpost's. */
  signCell: number
  signpostCell: number
}

export interface LaneArt {
  solid: THREE.BufferGeometry
  glow: THREE.BufferGeometry | null
  colliders: Shape[]
  /** Where each plate's words go (cell i for plot i), then the signs' (both faces). */
  frames: TextFrame[]
  /** Each board's top in the POI frame (the houses' plot groups stand on it). */
  boardY: number[]
}

const UP: V3 = [0, 1, 0]
/** A yaw's facing (local +z) and its right (local +x), as rotation.y turns them. */
const facing = (yaw: number): V3 => [Math.sin(yaw), 0, Math.cos(yaw)]
const rightOf = (yaw: number): V3 => [Math.cos(yaw), 0, -Math.sin(yaw)]
const at = (c: V3, r: V3, n: V3, u: number, v: number, w: number): V3 => [
  c[0] + r[0] * u + n[0] * w,
  c[1] + v,
  c[2] + r[2] * u + n[2] * w,
]

/** A rounded-corner rectangle's outline, w × h, corner radius rr (counter-clockwise). */
function rounded(w: number, h: number, rr: number, seg = 3): [number, number][] {
  const out: [number, number][] = []
  const cs: [number, number, number][] = [
    [w / 2 - rr, h / 2 - rr, 0],
    [-w / 2 + rr, h / 2 - rr, Math.PI / 2],
    [-w / 2 + rr, -h / 2 + rr, Math.PI],
    [w / 2 - rr, -h / 2 + rr, (3 * Math.PI) / 2],
  ]
  for (const [cx, cy, a0] of cs)
    for (let k = 0; k <= seg; k++) {
      const a = a0 + (k / seg) * (Math.PI / 2)
      out.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr])
    }
  return out
}

/** A slab of outline `pts` (in its own u, v), t thick, standing at centre c facing n (right r); both faces. */
function board(s: Soup, pts: [number, number][], c: V3, r: V3, n: V3, t: number, face: RGB, side: RGB, back: RGB = face): void {
  const local = new Soup()
  slab(local, pts, -t / 2, t / 2, face, side, false)
  // slab() builds in x, y with its faces along ±z: turn that into (r, up, n) at c
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...r), new THREE.Vector3(...UP), new THREE.Vector3(...n))
  m.setPosition(c[0], c[1], c[2])
  const g = local.geometry()
  if (!g) return
  // the back face (normal −z in slab space) takes its own colour
  const nr = g.getAttribute('normal') as THREE.BufferAttribute
  const cl = g.getAttribute('color') as THREE.BufferAttribute
  for (let i = 0; i < nr.count; i++) if (nr.getZ(i) < -0.9) cl.setXYZ(i, back[0], back[1], back[2])
  s.addGeo(g, m.elements, 0, null)
  g.dispose()
}

/**
 * A cookie plate: a gingerbread body, a cream icing face with piped white beads round its edge in front, and (`both`)
 * the same face on the back.
 */
function cookie(s: Soup, c: V3, r: V3, n: V3, w: number, h: number, both = false): void {
  board(s, rounded(w, h, 0.09), c, r, n, PLATE_T, GINGER, GINGER_EDGE)
  icingFace(s, c, r, n, w, h)
  if (both) icingFace(s, c, [-r[0], 0, -r[2]], [-n[0], 0, -n[2]], w, h)
}

/** The cream face on the n side of a cookie centred at c, and its beads. */
function icingFace(s: Soup, c: V3, r: V3, n: V3, w: number, h: number): void {
  const face = at(c, r, n, 0, 0, PLATE_T / 2 + 0.004)
  board(s, rounded(w - 0.07, h - 0.07, 0.06), face, r, n, 0.008, CREAM, CREAM, CREAM)
  // the piped border: beads along the icing face's edge
  const bw = (w - 0.07) / 2 - 0.012
  const bh = (h - 0.07) / 2 - 0.012
  const per = 2 * (bw + bh) * 2
  const nb = Math.max(12, Math.round(per / 0.05))
  for (let k = 0; k < nb; k++) {
    const t = (k / nb) * per
    let u: number, v: number
    if (t < 2 * bw) {
      u = -bw + t
      v = bh
    } else if (t < 2 * bw + 2 * bh) {
      u = bw
      v = bh - (t - 2 * bw)
    } else if (t < 4 * bw + 2 * bh) {
      u = bw - (t - 2 * bw - 2 * bh)
      v = -bh
    } else {
      u = -bw
      v = -bh + (t - 4 * bw - 2 * bh)
    }
    octa(s, at(face, r, n, u, v, 0.008), 0.011, ICING, n, r, 0.8)
  }
}

/** The frosting skirt under plot i's board: a cylinder with a pink band and drips at its top. */
function skirt(s: Soup, x: number, z: number, top: number, low: number): void {
  const h = top - low
  if (h <= 0.02) return
  latheY(
    s,
    [
      [SKIRT_R, 0],
      [SKIRT_R, h],
      [0, h],
    ],
    28,
    (y) => (y > h - 0.06 ? PINK : FROST),
    [x, low, z],
  )
}

/** A cane pillar with a lantern on top (its bulb in the glow soup). */
function gatepost(s: Soup, g: Soup, x: number, y: number, z: number): void {
  const pole = caneGeo({ h: GATE_H, k: 0, r: GATE_R, along: 30, radial: 8, hook: false, pitch: 0.7, band: 0.45 })
  put(s, pole, null, [x, y, z])
  pole.dispose()
  const X: V3 = [1, 0, 0]
  const Z: V3 = [0, 0, 1]
  const top = y + GATE_H
  box(s, [x, top + 0.02, z], X, UP, Z, 0.24, 0.02, 0.24, LANTERN)
  for (const [dx, dz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ])
    box(s, [x + dx * 0.16, top + 0.2, z + dz * 0.16], X, UP, Z, 0.02, 0.18, 0.02, LANTERN)
  box(s, [x, top + 0.4, z], X, UP, Z, 0.22, 0.025, 0.22, LANTERN)
  octa(s, [x, top + 0.52, z], 0.1, shade(PINK, 0.9))
  octa(g, [x, top + 0.2, z], 0.12, BULB, UP, X, 1.3)
}

/** Builds the dressing. Node runs it (no canvas, no React). */
export function buildLaneArt(o: LaneArtInput): LaneArt {
  const s = new Soup()
  const g = new Soup()
  const colliders: Shape[] = []
  const frames: TextFrame[] = []
  const oy = o.originY
  const boardY = o.levels.map((l) => l.top - oy)

  PLOTS.forEach((p, i) => {
    const lv = o.levels[i]
    const top = lv.top - oy - BOARD_T
    const low = lv.low - oy - SKIRT_DROP
    skirt(s, p.x, p.z, top, low)
    if (top - low > 0.02) colliders.push({ kind: 'cyl', x: p.x, y: (top + low) / 2, z: p.z, r: SKIRT_R, hh: (top - low) / 2 })

    // the plate: a post and a cookie facing the path, turned toward the tree
    const gy = (o.plateGround[i] ?? lv.low) - oy
    const [px, pz] = p.plate
    const n = facing(p.plateYaw)
    const r = rightOf(p.plateYaw)
    const post = caneGeo({ h: PLATE_Y, k: 0, r: 0.045, along: 16, radial: 6, hook: false, pitch: 0.36 })
    // the post stands behind the plate, so the cookie hides it
    const back = at([px, gy, pz], r, n, 0, 0, -0.06)
    put(s, post, null, back)
    post.dispose()
    const c: V3 = [px, gy + PLATE_Y, pz]
    cookie(s, c, r, n, PLATE_W, PLATE_H)
    frames.push({ cell: i, c: at(c, r, n, 0, 0, PLATE_T / 2 + 0.016), right: r, up: UP, n, w: TEXT_W, h: TEXT_H })
    colliders.push({ kind: 'cyl', x: back[0], y: gy + PLATE_Y / 2, z: back[2], r: 0.12, hh: PLATE_Y / 2 })
    colliders.push({ kind: 'box', x: px, y: gy + PLATE_Y, z: pz, hx: PLATE_W / 2, hy: PLATE_H / 2, hz: PLATE_T, ry: p.plateYaw })
  })

  // the gateposts, and the lane sign hung off the left one over the path's edge, facing the tree (+z) on both sides
  GATEPOSTS.forEach(([x, z]) => {
    const y = o.groundAt(x, z) - oy - 0.05
    gatepost(s, g, x, y, z)
    colliders.push({ kind: 'cyl', x, y: y + GATE_H / 2, z, r: 0.3, hh: GATE_H / 2 })
  })
  {
    const [x, z] = GATEPOSTS[0]
    const y = o.groundAt(x, z) - oy + SIGN_Y
    const c: V3 = [x + GATE_R + SIGN_W / 2 - 0.05, y, z]
    const r: V3 = [1, 0, 0]
    const n: V3 = [0, 0, 1]
    // the arm it hangs from, and two chains of icing
    box(s, [x + (SIGN_W + 0.2) / 2, y + SIGN_H / 2 + 0.12, z], r, UP, n, (SIGN_W + 0.2) / 2, 0.035, 0.035, GINGER_EDGE)
    for (const u of [-SIGN_W / 2 + 0.15, SIGN_W / 2 - 0.15])
      box(s, at(c, r, n, u, SIGN_H / 2 + 0.05, 0), r, UP, n, 0.012, 0.06, 0.012, ICING)
    // iced on both faces, so it reads from the tent's side too
    cookie(s, c, r, n, SIGN_W, SIGN_H, true)
    const nb: V3 = [0, 0, -1]
    const rb: V3 = [-1, 0, 0]
    const tw = SIGN_W * 0.86
    frames.push({ cell: o.signCell, c: at(c, r, n, 0, 0, PLATE_T / 2 + 0.016), right: r, up: UP, n, w: tw, h: (tw * 3) / 8 })
    frames.push({ cell: o.signCell, c: at(c, r, n, 0, 0, -(PLATE_T / 2 + 0.018)), right: rb, up: UP, n: nb, w: tw, h: (tw * 3) / 8 })
  }

  // the tent signpost: a post and an arrow board pointing +x (ahead and right, walking toward the tent)
  {
    const [x, z] = TENT_SIGNPOST
    const y = o.groundAt(x, z) - oy - 0.05
    const post = caneGeo({ h: ARROW_Y + ARROW_H / 2 + 0.08, k: 0, r: 0.05, along: 18, radial: 6, hook: false, pitch: 0.4 })
    put(s, post, null, [x, y, z - 0.05])
    post.dispose()
    const n: V3 = [0, 0, 1]
    const r: V3 = [1, 0, 0]
    const c: V3 = [x + 0.12, y + ARROW_Y, z]
    const w = ARROW_W / 2
    const h = ARROW_H / 2
    const arrow: [number, number][] = [
      [-w, -h],
      [w - 0.2, -h],
      [w, 0],
      [w - 0.2, h],
      [-w, h],
    ]
    board(s, arrow, c, r, n, PLATE_T, GINGER, GINGER_EDGE)
    const face: [number, number][] = arrow.map(([u, v]) => [u * 0.93 - 0.01, v * 0.82])
    board(s, face, at(c, r, n, 0, 0, PLATE_T / 2 + 0.004), r, n, 0.008, CREAM, CREAM, CREAM)
    board(s, face, at(c, r, n, 0, 0, -(PLATE_T / 2 + 0.004)), r, n, 0.008, CREAM, CREAM, CREAM)
    const tw = ARROW_W * 0.8
    frames.push({ cell: o.signpostCell, c: at(c, r, n, -0.06, 0, PLATE_T / 2 + 0.016), right: r, up: UP, n, w: tw, h: (tw * 3) / 8 })
    const nb: V3 = [0, 0, -1]
    const rb: V3 = [-1, 0, 0]
    frames.push({ cell: o.signpostCell, c: at(c, r, n, -0.06, 0, -(PLATE_T / 2 + 0.016)), right: rb, up: UP, n: nb, w: tw, h: (tw * 3) / 8 })
    colliders.push({ kind: 'cyl', x, y: y + (ARROW_Y + 0.3) / 2, z: z - 0.05, r: 0.1, hh: (ARROW_Y + 0.3) / 2 })
  }

  return { solid: s.geometry()!, glow: g.geometry(), colliders, frames, boardY }
}

/** The words' quads: one per frame, textured by `uv(cell)` = [u0, v0, u1, v1]. Front faces only. */
export function textQuads(frames: readonly TextFrame[], uv: (cell: number) => readonly number[]): THREE.BufferGeometry {
  const pos: number[] = []
  const nor: number[] = []
  const uvs: number[] = []
  const idx: number[] = []
  for (const f of frames) {
    const [u0, v0, u1, v1] = uv(f.cell)
    const base = pos.length / 3
    const hw = f.w / 2
    const hh = f.h / 2
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      pos.push(f.c[0] + f.right[0] * a * hw + f.up[0] * b * hh, f.c[1] + f.right[1] * a * hw + f.up[1] * b * hh, f.c[2] + f.right[2] * a * hw + f.up[2] * b * hh)
      nor.push(f.n[0], f.n[1], f.n[2])
    }
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v1)
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(idx)
  geo.computeBoundingSphere()
  return geo
}
