/**
 * The sled run's static geometry (sled.md §5, build-sled.md 15), in plain three with no React, so node can load it
 * (tests, timing): the ribbon of groomed snow, the walkers' colliders where they reach the run (s ≥ 268, inside the
 * world's edge wall), the treeline and young firs as instance data for Forest's CulledInstances, and the obstacles,
 * marker posts, start scene and finish arch merged by material (one snowy solid, one glow). World coordinates.
 *
 * Fairness (sled.md §3.4): every drawn obstacle is at least as big as its hitbox in run.ts, less 0.05 m for trunks.
 */
import * as THREE from 'three'
import { biomeAt, groundHeight, pathMask, rng, smoothstep } from '../../shape'
import { CLEARING_RADIUS } from '../../../lib/config'
import { BIOMES } from '../biomes'
import { snow } from '../biomes/util'
import type { ColliderDef, Prop } from '../scatter'
import { Asm, type ColorFn, type V3 } from './asm'
import { meshH } from './layout'
import * as P from './props'
import { curvatureAt, frameAt, halfWidth, midS, OBSTACLES, obstacleWorld, RUN_LEN, type RunFrame, surfaceY } from './run'
import { ACROSS, bermAt, LIP, LIP_D, LIP_H, ribbonRows, ribbonY, SKIRT } from './ground'

const PI = Math.PI
const F: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }

/** Height of the drawn run at (s, d) (world x, z): the analytic surface, never under the rendered ground, a 4 m grid of
 *  flat triangles that bulges a few centimetres above the surface where it curves (the shoulders' rise). */
export function runY(s: number, d: number, x: number, z: number): number {
  return Math.max(surfaceY(s, d), meshH(x, z) + 0.04)
}


// ---------------------------------------------------------------------------------------------------------------------
// The ribbon

// the columns across (ACROSS, ./ground.ts): the ruts', the edge's
const RUT0 = 2, RUT1 = 3, EDGE = 6
/** [side, ACROSS index], left to right. */
const COLS: (readonly [number, number])[] = []
for (let k = ACROSS.length - 1; k > 0; k--) COLS.push([-1, k])
for (let k = 0; k < ACROSS.length; k++) COLS.push([1, k])

const GROOMED = new THREE.Color('#f3f6fb'), POWDER = new THREE.Color('#ffffff'), LIP_C = new THREE.Color('#eef2f6'), RUT_C = new THREE.Color('#e2e6ec')
const TRODDEN = new THREE.Color('#c9c6dc')
const _ca = new THREE.Color(), _cb = new THREE.Color(), _c = new THREE.Color(), _cy = new THREE.Color()

/** The rendered ground's colour at (x, z), as Ground.tsx paints it (the rail's ballast tint never reaches the run). */
export function groundColor(x: number, z: number, out: THREE.Color): THREE.Color {
  const r = Math.hypot(x, z), b = biomeAt(x, z)
  BIOMES[b.a].color(x, z, r, b.off, _ca)
  if (b.w > 0) {
    BIOMES[b.b].color(x, z, r, b.offB, _cb)
    _ca.lerp(_cb, b.w)
  }
  snow(x, z, out)
  out.lerp(_ca, smoothstep(CLEARING_RADIUS - 6, CLEARING_RADIUS + 24, r))
  return out.lerp(TRODDEN, pathMask(x, z) * 0.7)
}

/**
 * The groomed ribbon (sled.md §5): 21 columns across (centre, the lane ruts, w − 1, w, the shoulder, the crash line, the
 * berm lip, and a skirt 0.3 m under the ground to hide the seam). Vertex colours: corduroy rows on the groomed centre,
 * powder shoulders, the lip, the ground's own colour at the skirt, and the yard's snow over the last 7 m, where the
 * ribbon also dips under the ground. One draw; it receives shadows only.
 */
export function buildRibbon(): THREE.BufferGeometry {
  const rows = ribbonRows(), nc = COLS.length
  const pos = new Float32Array(rows.length * nc * 3), col = new Float32Array(rows.length * nc * 3)
  let v = 0
  for (let i = 0; i < rows.length; i++) {
    const s = rows[i]
    frameAt(s, F)
    const hw = halfWidth(s), lip = bermAt(s)
    const ruts = smoothstep(470, 476, s) * (1 - smoothstep(497, 501, s))
    const yard = smoothstep(RUN_LEN - 7, RUN_LEN, s)
    const cord = i & 1 ? 0.98 : 1
    for (const [side, k] of COLS) {
      const [o, edge] = ACROSS[k]
      const d = side * (edge ? hw + o : o)
      const x = F.x + F.rx * d, z = F.z + F.rz * d
      const y = ribbonY(s, d, k, meshH(x, z))
      if (k === SKIRT) groundColor(x, z, _c)
      else if (k === LIP) _c.copy(POWDER).lerp(LIP_C, lip)
      else if (k >= EDGE) _c.copy(POWDER)
      else {
        _c.copy(GROOMED).multiplyScalar(cord)
        if (k === RUT0 || k === RUT1) _c.lerp(RUT_C, ruts)
      }
      if (yard > 0 && k !== SKIRT) _c.lerp(groundColor(x, z, _cy), yard)
      pos[v * 3] = x
      pos[v * 3 + 1] = y
      pos[v * 3 + 2] = z
      col[v * 3] = _c.r
      col[v * 3 + 1] = _c.g
      col[v * 3 + 2] = _c.b
      v++
    }
  }
  // columns run left to right (+R) and rows downhill (+T), so (a, b, c) faces up
  const idx: number[] = []
  for (let i = 0; i + 1 < rows.length; i++)
    for (let j = 0; j + 1 < nc; j++) {
      const a = i * nc + j, b = a + 1, c = a + nc, e = c + 1
      idx.push(a, b, c, b, e, c)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

// ---------------------------------------------------------------------------------------------------------------------
// Walkers' colliders

/** Where walkers can reach the run (inside the world's edge wall at r 594): from s 268 down (sled.md §11). */
export const WALK_S = 268
const COL_H: Record<string, number> = { fir: 4, birch: 6, boulder: 2.2, post: 1.6, wall: 1.1, hedge: 1.8, log: 0.8, bale: 1.5, cart: 1.9, snowman: 1.9 }

/** World point on a treeline row: `off` m past the edge on `side` at s. */
function rowXZ(s: number, side: number, off: number): [number, number] {
  frameAt(s, F)
  const d = side * (halfWidth(s) + off)
  return [F.x + F.rx * d, F.z + F.rz * d]
}

/**
 * The run's colliders for people on foot (the sled runs its own collision, so the part beyond the edge wall needs
 * none): every obstacle from s 268 (a cylinder, or a box along a capsule), and the treeline's inner row along the steep
 * (s 273–315) as thin boxes that follow the row and the drawn ground (`treelineBoxes`).
 */
export function buildColliders(): ColliderDef[] {
  const out: ColliderDef[] = []
  const w = [0, 0, 0, 0]
  for (const o of OBSTACLES) {
    if (midS(o) < WALK_S) continue
    obstacleWorld(o, w)
    const hh = (o.id.startsWith('arch') ? 3.6 : COL_H[o.kind]) / 2
    if (o.s2 === undefined) out.push({ shape: 'cylinder', args: [hh, o.r], position: [w[0], groundHeight(w[0], w[1]) + hh - 0.1, w[1]] })
    else {
      const dx = w[2] - w[0], dz = w[3] - w[1], len = Math.hypot(dx, dz), cx = (w[0] + w[2]) / 2, cz = (w[1] + w[3]) / 2
      const g = Math.min(groundHeight(w[0], w[1]), groundHeight(w[2], w[3]), groundHeight(cx, cz))
      out.push({ shape: 'cuboid', args: [o.r, hh + 0.15, len / 2 + o.r], position: [cx, g + hh, cz], rotation: [0, Math.atan2(dx, dz), 0] })
    }
  }
  out.push(...treelineBoxes())
  return out
}

/** The treeline's inner row that walkers meet along the steep: from s 273 to 315 on each side, 3.1 m past the edge. */
export const TREELINE_COL = { s0: 273, s1: 315, off: 3.1 } as const

/**
 * The inner row's walker boxes: 0.9 m thick, from 0.2 m under the drawn ground to 3.8 m over it. Each runs straight
 * between two points of the row, at most 5 m apart, as long as the row keeps within 0.15 m of that line and the drawn
 * ground within 3 cm of it, and is tilted along that chord as runBoxes tilts a boundary's (yaw, then pitch). Level boxes
 * of 21 m stood buried at their uphill ends on the 20–29% grade and left a ledge up to 3.9 m over the slope at their
 * downhill ones. They run on 0.6 m past the row's ends and 0.3 m past each joint, so the joints stay shut to the top
 * where the grade changes and the boxes' end faces lean apart.
 */
export function treelineBoxes(): ColliderDef[] {
  const { s0: S0, s1: S1, off } = TREELINE_COL
  const out: ColliderDef[] = []
  const pt = (s: number, side: number): V3 => {
    const [x, z] = rowXZ(s, side, off)
    return [x, meshH(x, z), z]
  }
  // does the line from the row at sa to the row at sb keep to the row and the drawn ground?
  const fits = (side: number, sa: number, sb: number) => {
    const a = pt(sa, side), b = pt(sb, side), dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz)
    if (len > 5) return false
    for (let s = sa + 0.25; s < sb - 1e-6; s += 0.25) {
      const [x, y, z] = pt(s, side), t = ((x - a[0]) * dx + (z - a[2]) * dz) / (len * len)
      if (Math.abs((x - a[0]) * dz - (z - a[2]) * dx) / len > 0.15 || Math.abs(y - (a[1] + (b[1] - a[1]) * t)) > 0.03) return false
    }
    return true
  }
  for (const side of [-1, 1])
    for (let sa: number = S0; sa < S1 - 1e-6; ) {
      let sb = Math.min(S1, sa + 0.5)
      while (sb < S1 - 1e-6 && fits(side, sa, Math.min(S1, sb + 0.5))) sb = Math.min(S1, sb + 0.5)
      const a = pt(sa, side), b = pt(sb, side)
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], slant = Math.hypot(dx, dy, dz), len = Math.hypot(dx, dz)
      const ea = sa === S0 ? 0.6 : 0.3, eb = sb >= S1 - 1e-6 ? 0.6 : 0.3
      // the axis from a (less ea) to b (plus eb), with the centre 1.8 m up the box's tilted y from it
      const th = Math.atan2(dy, len), m = (eb - ea) / 2 / slant, up = 1.8
      const cx = (a[0] + b[0]) / 2 + dx * m - (dx / len) * Math.sin(th) * up
      const cy = (a[1] + b[1]) / 2 + dy * m + Math.cos(th) * up
      const cz = (a[2] + b[2]) / 2 + dz * m - (dz / len) * Math.sin(th) * up
      out.push({ shape: 'cuboid', args: [0.45, 2, (slant + ea + eb) / 2], position: [cx, cy, cz], rotation: [-th, Math.atan2(dx, dz), 0, 'YXZ'] })
      sa = sb
    }
  return out
}

// ---------------------------------------------------------------------------------------------------------------------
// The treeline and the young firs (drawn by Forest's CulledInstances)

export type FirData = { matrices: Float32Array; spheres: Float32Array; colors: Float32Array; count: number; birches: [number, number, number][] }

/** Every obstacle's world shape once: [ax, az, bx, bz, r]. */
function obstacleShapes(): number[][] {
  const w = [0, 0, 0, 0]
  return OBSTACLES.map((o) => {
    obstacleWorld(o, w)
    return [w[0], w[1], w[2], w[3], o.r]
  })
}
/** Distance from (x, z) to the nearest obstacle's edge. */
function obstacleClear(shapes: number[][], x: number, z: number): number {
  let best = Infinity
  for (const [ax, az, bx, bz, r] of shapes) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz
    const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)) : 0
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - r)
  }
  return best
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3()
const _ax = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)

/**
 * The treeline (sled.md §5): two staggered rows a side at w + 3.1 and w + 5.7 m, 4.5–6 m apart, 8.5–12.5 m tall,
 * leaning up to 2°, from the start down to the berm at s 315. None on the village side at s 60–114 (the garden wall),
 * only the inner row on the steep from s 271, and none within 1.6 m of an obstacle. Birches take every third place of
 * the inner row in the birch drop (returned apart, for the merged art). Then the 9 young firs of the obstacle table at
 * 0.5–0.7. `bound` is the near pine model's bounding sphere (centre height and radius at scale 1).
 */
export function buildFirs(bound: { cy: number; r: number }, tint: THREE.ColorRepresentation): FirData {
  const rand = rng(4242)
  const shapes = obstacleShapes()
  type T = { x: number; z: number; sc: number; sy: number; yaw: number; lean: number; dir: number }
  const trees: T[] = []
  const birches: [number, number, number][] = []
  for (const side of [-1, 1])
    for (const row of [0, 1]) {
      let k = 0
      for (let s = -3 + row * 2.6 + rand() * 1.5; s < 314; s += 4.5 + rand() * 1.5) {
        const sc = 0.85 + rand() * 0.4, sy = sc * (0.95 + rand() * 0.1), yaw = rand() * 2 * PI, lean = rand() * 0.035, dir = rand() * 2 * PI
        if ((side < 0 && s > 60 && s < 114) || (row === 1 && s > 271)) continue
        const [x, z] = rowXZ(s, side, row ? 5.7 : 3.1)
        if (obstacleClear(shapes, x, z) < 1.6) continue
        if (row === 0 && s > 105 && s < 175 && k++ % 3 === 1) birches.push([x, z, yaw])
        else trees.push({ x, z, sc, sy, yaw, lean, dir })
      }
    }
  const w = [0, 0, 0, 0]
  for (const o of OBSTACLES) {
    if (o.kind !== 'fir') continue
    obstacleWorld(o, w)
    const sc = (o.scale ?? 6) / 10
    trees.push({ x: w[0], z: w[1], sc, sy: sc, yaw: (o.seed ?? 0) * 0.7, lean: 0, dir: 0 })
  }
  const n = trees.length
  const matrices = new Float32Array(n * 16), spheres = new Float32Array(n * 4), colors = new Float32Array(n * 3)
  const c = new THREE.Color(tint)
  trees.forEach((t, i) => {
    const y = groundHeight(t.x, t.z) - 0.2
    _qt.setFromAxisAngle(_ax.set(Math.cos(t.dir), 0, Math.sin(t.dir)), t.lean)
    _q.setFromAxisAngle(UP, t.yaw).premultiply(_qt)
    _m.compose(_p.set(t.x, y, t.z), _q, _s.set(t.sc, t.sy, t.sc)).toArray(matrices, i * 16)
    spheres.set([t.x, y + bound.cy * t.sy, t.z, bound.r * Math.max(t.sc, t.sy)], i * 4)
    colors.set([c.r, c.g, c.b], i * 3)
  })
  return { matrices, spheres, colors, count: n, birches }
}

// ---------------------------------------------------------------------------------------------------------------------
// New props: boulder, snowman, posts, the arch, the bench and the sign

/** A snow-capped boulder about 3 m across (sled.md §5): a roughened icosahedron, snow on its upper faces. */
function boulder(seed: number): Prop {
  const a = new Asm(seed)
  const col: ColorFn = (_p, n, out) => {
    out.set(n.y > 0.55 ? '#f3f5f8' : n.y > 0.3 ? '#c4c7ce' : '#7b7e87')
  }
  a.blob(3.15, 2.1, 3.0, col, { pos: [0, 0.75, 0], detail: 2, rough: 0.12, seed })
  return a.prop()
}

/** A snowman with a red scarf (sled.md §5), facing +z: three balls (the bottom one 0.72 m across its radius, wider than
 *  its 0.65 m hitbox), coal eyes and buttons, a carrot, stick arms. */
function snowman(): Prop {
  const a = new Asm(458)
  const white = '#f4f5f8', coal = '#1d1c22', red = '#c62f2a', stick = '#4a3428'
  a.ball(1.44, 1.3, 1.44, white, { pos: [0, 0.58, 0], w: 12, h: 8 })
  a.ball(1.02, 0.96, 1.02, white, { pos: [0, 1.36, 0], w: 10, h: 7 })
  a.ball(0.7, 0.68, 0.7, white, { pos: [0, 1.96, 0], w: 10, h: 7 })
  for (const x of [-0.11, 0.11]) a.ball(0.07, 0.07, 0.05, coal, { pos: [x, 2.03, 0.31], w: 5, h: 3 })
  for (const [y, zz] of [[1.2, 0.47], [1.36, 0.51], [1.52, 0.48]]) a.ball(0.08, 0.08, 0.05, coal, { pos: [0, y, zz], w: 5, h: 3 })
  a.cone(0.05, 0.24, 6, '#e07a2c', { pos: [0, 1.96, 0.32], rot: [PI / 2, 0, 0] })
  a.limb([0.42, 1.46, 0], [1.05, 1.84, 0.1], 0.035, 0.02, 4, stick)
  a.limb([-0.42, 1.46, 0], [-1.0, 1.74, -0.12], 0.035, 0.02, 4, stick)
  a.add(new THREE.TorusGeometry(0.31, 0.075, 6, 14), red, { pos: [0, 1.72, 0], rot: [PI / 2, 0, 0] })
  a.box(0.16, 0.44, 0.05, red, { pos: [0.16, 1.28, 0.42], rot: [0.32, 0, 0.12] })
  return a.prop()
}

/** A wooden post of radius r, h tall (0.15 m of it underground), with an optional band of colour at the top. */
function post(seed: number, r: number, h: number, band?: string, bandH = 0.25): Prop {
  const a = new Asm(seed)
  a.cyl(r * 0.92, r, h, 8, P.PAL.woodDark, { pos: [0, -0.15, 0], jitter: 0.06 })
  if (band) a.cyl(r * 0.95, r * 1.02, bandH, 8, band, { pos: [0, h - 0.15 - bandH - 0.02, 0] })
  return a.prop()
}

/** A square stone gate pillar 0.64 m wide (its hitbox is 0.35), 1.45 m tall, with a cap stone. */
function pillar(seed: number): Prop {
  const a = new Asm(seed)
  a.box(0.64, 1.45, 0.64, '#8a8782', { pos: [0, -0.12, 0], jitter: 0.05 })
  a.box(0.8, 0.14, 0.8, '#9a968e', { pos: [0, 1.33, 0] })
  return a.prop()
}

/** The finish arch's garland, local x across the run (the posts are placed apart, each on its own ground): a fir-green
 *  tube from post top to post top (±7.5 m at 3.35 m) rising to 4.6 m, tufts along it, and 24 glowing bulbs in red,
 *  green, gold and blue at HDR 2.5 so they bloom. */
function garland(): Prop {
  const a = new Asm(498)
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    pts.push(new THREE.Vector3(-7.5 + 15 * t, 3.35 + 1.25 * Math.sin(PI * t), 0))
  }
  const curve = new THREE.CatmullRomCurve3(pts)
  a.add(new THREE.TubeGeometry(curve, 60, 0.22, 7, false), '#2f5a3c')
  for (let i = 0; i < 31; i++) {
    const p = curve.getPoint(i / 30)
    a.blob(0.52, 0.38, 0.5, i % 2 ? '#335f40' : '#3d6b47', { pos: [p.x, p.y, p.z], detail: 0, rough: 0.2 })
  }
  const cols = ['#ff3b30', '#34c759', '#ffcc33', '#3b82ff']
  for (let i = 0; i < 24; i++) {
    const p = curve.getPoint((i + 0.5) / 24)
    a.ball(0.16, 0.2, 0.16, cols[i % 4], { pos: [p.x, p.y - 0.3, p.z], glow: true, intensity: 2.5, w: 6, h: 4 })
  }
  return a.prop()
}

/** A log bench on two stumps, its seat along local x. */
function bench(): Prop {
  const a = new Asm(91)
  for (const x of [-0.85, 0.85]) a.cyl(0.24, 0.27, 0.55, 8, P.PAL.woodDark, { pos: [x, -0.1, 0], jitter: 0.08 })
  a.add(new THREE.CylinderGeometry(0.22, 0.22, 2.3, 8), '#6b5240', { pos: [0, 0.6, 0], rot: [0, 0, PI / 2] })
  return a.prop()
}

/** The start sign: a weathered plank on two stakes, its front facing local +z, with a carved arrow pointing along local
 *  +x (down the hill as placed). The word on it is course.tsx's Text, at SIGN_TEXT. */
function sign(): Prop {
  const a = new Asm(17)
  for (const x of [-0.7, 0.7]) a.box(0.1, 1.5, 0.1, P.PAL.woodDark, { pos: [x, -0.2, -0.06] })
  a.box(1.8, 0.62, 0.07, '#a88d72', { pos: [0, 0.82, 0], jitter: 0.04 })
  const arrow = new THREE.Shape()
  arrow.moveTo(-0.42, -0.045)
  arrow.lineTo(0.22, -0.045)
  arrow.lineTo(0.22, -0.12)
  arrow.lineTo(0.42, 0)
  arrow.lineTo(0.22, 0.12)
  arrow.lineTo(0.22, 0.045)
  arrow.lineTo(-0.42, 0.045)
  arrow.closePath()
  a.add(new THREE.ExtrudeGeometry(arrow, { depth: 0.02, bevelEnabled: false }), '#3a2a1e', { pos: [0, 0.97, 0.035] })
  return a.prop()
}
/** Where the start sign stands: (s, d) and how far its face turns from the run's centre toward the top (rad). Like
 *  everything decorative near the start it stands behind the start line, where no sled goes (no hitbox needed). */
const SIGN_AT = { s: -1.2, d: -6.6, turn: 0.55 }
/** The sign's text anchor (centre of the board's upper half) and yaw (+z out of the board), for course.tsx. */
export function signText(): { pos: V3; yaw: number } {
  frameAt(SIGN_AT.s, F)
  const x = F.x + F.rx * SIGN_AT.d, z = F.z + F.rz * SIGN_AT.d
  const nx = Math.cos(SIGN_AT.turn) * F.rx - Math.sin(SIGN_AT.turn) * F.tx, nz = Math.cos(SIGN_AT.turn) * F.rz - Math.sin(SIGN_AT.turn) * F.tz
  return { pos: [x + nx * 0.045, meshH(x, z) + 1.27, z + nz * 0.045], yaw: Math.atan2(nx, nz) }
}

/** The two start posts (red-topped) the start ribbon hangs between: world x, y (ground), z of each, left then right. */
export function startPosts(): [V3, V3] {
  frameAt(0.2, F)
  const out = [-3.6, 3.6].map((d) => {
    const x = F.x + F.rx * d, z = F.z + F.rz * d
    return [x, runY(0.2, d, x, z), z] as V3
  })
  return [out[0], out[1]]
}

// ---------------------------------------------------------------------------------------------------------------------
// The merged art

/**
 * Everything static along the run but the firs, merged by material: the obstacles (birches 1.2× wide so their trunks
 * cover the 0.3 m hitbox, the boulder, the gate's pillars and walls, the fallen trunk, the hedge spurs, bales, the
 * cart without its shafts and 1.3× long, the snowman), two oaks framing the R2 and R3 gaps, the garden wall on the
 * village side, the birches of the treeline's inner row, the red-topped marker posts on the berm, the start scene
 * (half-buried logs, a bench, a lantern, an old oak, two boulders, the start posts, the sign) and the finish arch.
 */
export function buildArt(birchSpots: readonly (readonly [number, number, number])[]): Prop {
  const a = new Asm(5150)
  const place = (prop: Prop, x: number, y: number, z: number, rot: number | V3 = 0, scale: number | V3 = 1) => {
    a.push([x, y, z], rot, scale)
    if (prop.solid) a.raw(prop.solid)
    if (prop.glow) a.raw(prop.glow, { glow: true })
    a.pop()
  }
  const birches = [P.birch(51), P.birch(52)], hedge = P.hedge(11), wall = P.wall(13), log = P.log(9), bale = P.bale(71)
  const rock = boulder(250), oak = P.oak(23, false)
  /** local +x along the line (dx, dz) */
  const yawX = (dx: number, dz: number) => Math.atan2(-dz, dx)
  const w = [0, 0, 0, 0]
  const at = (s: number, d: number) => {
    frameAt(s, F)
    const x = F.x + F.rx * d, z = F.z + F.rz * d
    return [x, runY(s, d, x, z), z] as const
  }
  /** a linear prop of nominal length L0 laid in pieces from (ax, az) to (bx, bz), each on its own ground */
  const line = (prop: Prop, L0: number, ax: number, az: number, bx: number, bz: number, sink: number) => {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(len / (L0 * 1.05)))
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n, x = ax + dx * f, z = az + dz * f
      place(prop, x, meshH(x, z) - sink, z, yawX(dx, dz), [(len / n / L0) * 1.04, 1, 1])
    }
  }
  let bi = 0
  for (const o of OBSTACLES) {
    obstacleWorld(o, w)
    const sm = midS(o)
    frameAt(sm, F)
    const [x, z] = [w[0], w[1]]
    switch (o.kind) {
      case 'birch':
        place(birches[bi++ % 2], x, runY(o.s, o.d, x, z) - 0.15, z, (o.seed ?? 0) * 1.3, [1.2, 1 + (bi % 3) * 0.05, 1.2])
        break
      case 'boulder':
        place(rock, x, runY(o.s, o.d, x, z) - 0.4, z, (o.seed ?? 0) * 0.9)
        break
      case 'post':
        if (o.id.startsWith('gate')) place(pillar(o.seed ?? 1), x, runY(o.s, o.d, x, z), z, yawX(F.rx, F.rz))
        else if (o.id.startsWith('lane')) place(post(o.seed ?? 2, 0.26, 1.75), x, runY(o.s, o.d, x, z), z)
        else place(post(o.seed ?? 3, 0.28, 3.75), x, meshH(x, z), z)
        break
      case 'wall': {
        // from the gate pillar out to the crash line, then an end pillar just past it
        const ux = (w[2] - w[0]) / Math.hypot(w[2] - w[0], w[3] - w[1]), uz = (w[3] - w[1]) / Math.hypot(w[2] - w[0], w[3] - w[1])
        line(wall, 2.8, w[0] - ux * 0.3, w[1] - uz * 0.3, w[2], w[3], 0.12)
        place(pillar(o.seed ?? 4), w[2] + ux * 0.45, meshH(w[2] + ux * 0.45, w[3] + uz * 0.45), w[3] + uz * 0.45, yawX(ux, uz))
        break
      }
      case 'hedge': {
        // covering the capsule's caps: from r before its gap end to r past its outer end
        const dx = w[2] - w[0], dz = w[3] - w[1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l
        line(hedge, 3.9, w[0] - ux * o.r, w[1] - uz * o.r, w[2] + ux * o.r, w[3] + uz * o.r, 0.15)
        break
      }
      case 'log': {
        const dx = w[2] - w[0], dz = w[3] - w[1], l = Math.hypot(dx, dz)
        for (const f of [0.25, 0.75]) {
          const lx = w[0] + dx * f, lz = w[1] + dz * f
          place(log, lx, meshH(lx, lz) + 0.04, lz, yawX(dx, dz) + (f < 0.5 ? 0 : PI), [(l / 2 / 4.2) * 1.03, 1.12, 1.12])
        }
        break
      }
      case 'bale':
        place(bale, x, runY(o.s, o.d, x, z) - 0.12, z, (o.seed ?? 0) * 0.7)
        break
      case 'cart': {
        const cx = (w[0] + w[2]) / 2, cz = (w[1] + w[3]) / 2
        place(P.cart(75, true, false), cx, runY(sm, 0, cx, cz) - 0.05, cz, Math.atan2(w[2] - w[0], w[3] - w[1]), [1, 1, 1.3])
        break
      }
      case 'snowman':
        place(snowman(), x, runY(o.s, o.d, x, z) - 0.12, z, Math.atan2(-F.tx, -F.tz))
        break
    }
  }
  // two oaks framing the R2 and R3 gaps from outside the crash line
  for (const [s, d, yaw] of [[384, 12.6, 0.4], [435, -12.6, 2.1]]) {
    const [x, , z] = at(s, d)
    place(oak, x, meshH(x, z) - 0.1, z, yaw)
  }
  // the garden wall along the village side, s 62 to 112, 3 m past the edge, each piece along its own stretch
  for (let s = 62; s < 112; ) {
    const c = curvatureAt(s), d = -(halfWidth(s) + 3)
    const ds = 2.8 / Math.max(0.5, 1 - c * d)
    const [ax, , az] = at(s, -(halfWidth(s) + 3)), [bx, , bz] = at(s + ds, -(halfWidth(s + ds) + 3))
    line(wall, 2.8, ax, az, bx, bz, 0.12)
    s += ds
  }
  // birches in the treeline's inner row (the birch drop)
  birchSpots.forEach(([x, z, yaw], i) => place(birches[i % 2], x, meshH(x, z) - 0.15, z, yaw, [1.1, 0.95 + (i % 3) * 0.08, 1.1]))
  // red-topped marker posts on the berm lip every 6 m, both sides
  const marker = post(64, 0.06, 1.2, '#c8322d', 0.25)
  for (let s = 318; s <= 492; s += 6)
    for (const side of [-1, 1]) {
      const d = side * (halfWidth(s) + LIP_D)
      frameAt(s, F)
      const x = F.x + F.rx * d, z = F.z + F.rz * d
      place(marker, x, Math.max(surfaceY(s, d) + LIP_H * bermAt(s), meshH(x, z)) - 0.12, z)
    }
  // the start scene on the platform (s −8 … 0)
  {
    frameAt(-8.8, F)
    const yR = yawX(F.rx, F.rz)
    for (const d of [-4.6, 0, 4.6]) {
      const [x, , z] = at(-8.8, d)
      place(log, x, meshH(x, z) - 0.2, z, yR + (d > 0 ? PI : 0), [1.05, 1.18, 1.18])
    }
    const [bx, , bz] = at(-4.5, 6.4)
    frameAt(-4.5, F)
    place(bench(), bx, meshH(bx, bz), bz, yawX(F.tx, F.tz))
    const [lx, , lz] = at(-2.4, -6.8)
    frameAt(-2.4, F)
    place(P.lamp(5), lx, meshH(lx, lz) - 0.05, lz, yawX(F.rx, F.rz))
    const [ox, , oz] = at(-12, 10.8)
    place(oak, ox, meshH(ox, oz) - 0.15, oz, 0.6, 1.4)
    const [r1x, , r1z] = at(-10.5, -8.6)
    place(rock, r1x, meshH(r1x, r1z) - 0.35, r1z, 1.1, 0.8)
    const [r2x, , r2z] = at(-6, -10.8)
    place(rock, r2x, meshH(r2x, r2z) - 0.3, r2z, 2.3, 0.6)
    const sp = post(40, 0.08, 1.3, '#c8322d', 0.22)
    for (const p of startPosts()) place(sp, p[0], p[1] - 0.05, p[2])
    frameAt(SIGN_AT.s, F)
    const nx = Math.cos(SIGN_AT.turn) * F.rx - Math.sin(SIGN_AT.turn) * F.tx, nz = Math.cos(SIGN_AT.turn) * F.rz - Math.sin(SIGN_AT.turn) * F.tz
    const sx = F.x + F.rx * SIGN_AT.d, sz = F.z + F.rz * SIGN_AT.d
    place(sign(), sx, meshH(sx, sz), sz, Math.atan2(nx, nz))
  }
  // the finish arch: two posts (the obstacle loop placed them) and the garland between their tops
  {
    const [lx, , lz] = at(498, -7.5), [rx, , rz] = at(498, 7.5)
    place(garland(), (lx + rx) / 2, (meshH(lx, lz) + meshH(rx, rz)) / 2 + 0.05, (lz + rz) / 2, yawX(rx - lx, rz - lz))
  }
  return a.prop()
}
