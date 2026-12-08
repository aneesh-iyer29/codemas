/**
 * The far forests: thousands of cheap trees over the far land's lower slopes, in groves, thinning in toward
 * the seam rather than starting in a hard front, and climbing the near range's lower slopes (dark pine forest
 * on the alpine face either side of the runs and on the 4 o'clock humps, hedgerow oaks along the field edges
 * on the downs' and the village's hills). Two kinds, one draw each: layered pines (45 triangles) and
 * round-crowned trees (28 triangles: hedgerow oaks on the downs, orchards by the village, junipers on the moor,
 * lollipop trees in candy land). Foliage takes a per-tree tint; snow on the tiers and crowns stays white (the
 * material tints only where aTint = 1).
 */
import * as THREE from 'three'
import { rng } from '../../shape'
import { fbm, noise, smoothstep } from '../biomes/util'
import type { Item } from '../scatter'
import { ALPINE, angDist, clockTheta, DEG, NEAR_PEAKS, nearRangeHeight, peakHeight, pisteAt, reach, TAU, type Peak } from './ranges'
import { CLEAR, liftDist, trackDist } from './sites'
import { farHeight, glacierAt, lakeAt, mix, seaMask, SEA_Y, VALLEY } from './terrain'
import { fieldColor, FIELDS } from './fields'

// ---------------------------------------------------------------------------------------------------------
// Geometry

type Tri = [number[], number[], number[]]

function finish(tris: { t: Tri; c: THREE.Color; tint: number }[]) {
  const pos: number[] = []
  const col: number[] = []
  const tint: number[] = []
  for (const { t, c, tint: k } of tris)
    for (const v of t) {
      pos.push(v[0], v[1], v[2])
      col.push(c.r, c.g, c.b)
      tint.push(k)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 1))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/** Three stacked five-sided tiers, unit height, the upper part of each tier snowy. */
function pineGeometry() {
  const leaf = new THREE.Color('#ffffff')
  const snow = new THREE.Color('#f1f5fa')
  const tris: { t: Tri; c: THREE.Color; tint: number }[] = []
  const tiers = [
    [0.06, 0.5, 0.42],
    [0.32, 0.76, 0.33],
    [0.58, 1.0, 0.23],
  ]
  const sides = 5
  tiers.forEach(([y0, y1, rad], ti) => {
    const ym = y0 + (y1 - y0) * 0.5
    const rm = rad * 0.5
    for (let j = 0; j < sides; j++) {
      const a0 = ((j + ti * 0.5) / sides) * TAU, a1 = ((j + 1 + ti * 0.5) / sides) * TAU
      const b0 = [Math.cos(a0) * rad, y0, Math.sin(a0) * rad], b1 = [Math.cos(a1) * rad, y0, Math.sin(a1) * rad]
      const m0 = [Math.cos(a0) * rm, ym, Math.sin(a0) * rm], m1 = [Math.cos(a1) * rm, ym, Math.sin(a1) * rm]
      const apex = [0, y1, 0]
      tris.push({ t: [b0, m1, b1], c: leaf, tint: 1 }, { t: [b0, m0, m1], c: leaf, tint: 1 }, { t: [m0, apex, m1], c: snow, tint: 0 })
    }
  })
  return finish(tris)
}

/** A round crown on a short trunk, unit height; the crown's upward faces carry snow. */
function roundGeometry() {
  const leaf = new THREE.Color('#ffffff')
  const snow = new THREE.Color('#f3f6fb')
  const bark = new THREE.Color('#4a3a30')
  const tris: { t: Tri; c: THREE.Color; tint: number }[] = []
  const crown = new THREE.IcosahedronGeometry(1, 0)
  const p = crown.attributes.position
  const v = (i: number) => [p.getX(i) * 0.5, 0.6 + p.getY(i) * 0.4, p.getZ(i) * 0.5]
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    const a = v(i), b = v(i + 1), c = v(i + 2)
    e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    const ny = e1.cross(e2).normalize().y
    const snowy = ny > 0.62
    tris.push({ t: [a, b, c], c: snowy ? snow : leaf, tint: snowy ? 0 : 1 })
  }
  // trunk: a four-sided post
  const w = 0.05
  const q = [
    [-w, -w],
    [w, -w],
    [w, w],
    [-w, w],
  ]
  for (let j = 0; j < 4; j++) {
    const [x0, z0] = q[j], [x1, z1] = q[(j + 1) % 4]
    tris.push({ t: [[x0, 0, z0], [x1, 0.3, z1], [x1, 0, z1]], c: bark, tint: 0 }, { t: [[x0, 0, z0], [x0, 0.3, z0], [x1, 0.3, z1]], c: bark, tint: 0 })
  }
  return finish(tris)
}

let mat: THREE.MeshStandardMaterial | null = null
/** Vertex-coloured, instance-tinted only where aTint = 1 (foliage), so snow stays white. */
export function farTreeMaterial() {
  if (mat) return mat
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTint;')
      .replace(
        '#include <color_vertex>',
        `vColor = vec4(1.0);
#ifdef USE_COLOR
  vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
  vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, aTint);
#endif`,
      )
  }
  m.customProgramCacheKey = () => 'frontier-far-tree'
  return (mat = m)
}

// ---------------------------------------------------------------------------------------------------------
// Where they grow

/** Pines and round trees per clock direction (0 = 12 o'clock): how thick they grow. */
const PINE = [0.5, 0.26, 0.1, 0.72, 1.0, 0.6, 0.42, 0.14, 0, 0.16, 0, 0.3]
const ROUND = [0.03, 0.04, 0.24, 0.04, 0.06, 0.18, 0.3, 0.02, 0, 0.16, 0.3, 0.03]
/** Highest ground trees climb to, per direction. */
const TREELINE = [230, 200, 200, 250, 300, 230, 220, 150, 0, 200, 260, 220]

const PINE_TINT = ['#3f5f4a', '#4d6e66', '#47643f', '#2d5240', '#1f4038', '#435a40', '#3b6347', '#4b4a3f', '#3d5a4a', '#4c5a4a', '#3d6650', '#4f7a7a']
const ROUND_TINT: string[][] = [
  ['#5f6e4a'],
  ['#64786a'],
  ['#58703f', '#6b7d45', '#4e6a3c', '#7a8248'],
  ['#4d6a4a'],
  ['#2f5143'],
  ['#6a7346', '#5b6a40'],
  ['#55753f', '#648246', '#4a6b3d', '#8a8a4a'],
  ['#5a5a48'],
  ['#5a6a50'],
  ['#3e5a48', '#4a6650', '#6b5a78'],
  ['#ffb3d1', '#a6ecd0', '#d6bfff', '#ffe08f', '#ffbfb0', '#b3e0ff', '#ffc9e8'],
  ['#6b8a8a'],
]

const tA = new THREE.Color()

function slope(x: number, z: number, h: number) {
  const hx = farHeight(x + 7, z), hz = farHeight(x, z + 7)
  return Math.hypot(hx - h, hz - h) / 7
}

function clear(x: number, z: number) {
  for (const [cx, cz, r] of CLEAR) {
    const dx = x - cx, dz = z - cz
    if (dx * dx + dz * dz < r * r) return false
  }
  return true
}

/** Hedgerow lines of the downs' field grid (2 o'clock), as in the terrain's patchwork. */
function hedgerowTrees(out: Item[], rand: () => number) {
  for (let iu = 3; iu < 14; iu++)
    for (let iv = -18; iv < -5; iv++) {
      // one edge of each field: along u at v = 74 iv, from u = 92 iu to 92 (iu + 1)
      for (let e = 0; e < 2; e++) {
        if (rand() < 0.35) continue
        const n = 5
        for (let k = 0; k < n; k++) {
          if (rand() < 0.3) continue
          const f = (k + 0.5 + (rand() - 0.5) * 0.5) / n
          const u = e === 0 ? 92 * (iu + f) : 92 * iu
          const v = e === 0 ? 74 * iv : 74 * (iv + f)
          const x = u * 0.94 - v * 0.34, z = u * 0.34 + v * 0.94
          const r = Math.hypot(x, z)
          if (r < 900 || r > 1400) continue
          const th = clockTheta(x, z) / (TAU / 12)
          if (th < 1.55 || th > 2.45) continue
          if (!clear(x, z) || lakeAt(x, z) > 0) continue
          const h = farHeight(x, z)
          if (h > 210 || nearRangeHeight(x, z) > h - 1) continue
          const s = 11 + rand() * 7
          tA.set(ROUND_TINT[2][Math.floor(rand() * 4)]).multiplyScalar(0.85 + rand() * 0.3)
          out.push({ x, y: h - 0.6, z, s, sx: s * (0.95 + rand() * 0.3), ry: rand() * TAU, color: tA.clone() })
        }
      }
    }
}

/** Scatter both kinds over the far land (deterministic). ≈ 7k pines and 2.5k round trees. */
export function placeFarTrees() {
  const rand = rng(4021)
  const pines: Item[] = []
  const rounds: Item[] = []
  const bands = [
    { r0: 886, r1: 1150, cell: 12 },
    { r0: 1150, r1: 1450, cell: 16 },
    { r0: 1450, r1: 1800, cell: 24 },
  ]
  for (const b of bands) {
    for (let r = b.r0 + b.cell / 2; r < b.r1; r += b.cell) {
      const n = Math.floor((TAU * r) / b.cell)
      for (let i = 0; i < n; i++) {
        const th = ((i + rand()) / n) * TAU
        const rr = r + (rand() - 0.5) * b.cell
        const x = Math.sin(th) * rr, z = -Math.cos(th) * rr
        const m = mix(x, z, th)
        const w = m.w
        const pd = PINE[m.k0] * (1 - w) + PINE[m.k1] * w
        const rd = ROUND[m.k0] * (1 - w) + ROUND[m.k1] * w
        // groves: a clumping field, tighter where the forest is thin
        const g = fbm(x * 0.0075 + 3.1, z * 0.0075 - 8.4, 3)
        // thin toward the seam (no hard front where the far forest begins) and toward the horizon
        const fringe = (1 - smoothstep(1500, 1800, rr) * 0.5) * (0.15 + 0.85 * smoothstep(880, 990, rr))
        const pick = rand()
        const pineP = pd * smoothstep(0.38 - pd * 0.5, 0.62 - pd * 0.35, 0.5 + g) * fringe
        const roundP = rd * smoothstep(0.4 - rd * 0.4, 0.62 - rd * 0.3, 0.5 - g * 0.8 + 0.25 * noise(x * 0.02, z * 0.02)) * fringe
        const isPine = pick < pineP
        const isRound = !isPine && pick < pineP + roundP
        if (!isPine && !isRound) continue
        if (seaMask(rr, th) > 0.01) continue
        if (!clear(x, z) || trackDist(x, z) < 22 || liftDist(x, z) < 16) continue
        if (lakeAt(x, z) > 0.001 || glacierAt(x, z).mask > 0.02) continue
        const vd = angDist(th, VALLEY.theta)
        const h = farHeight(x, z)
        if (h < SEA_Y + 3) continue
        const k = w < 0.5 ? m.k0 : m.k1
        if (h > TREELINE[k] + 25 * noise(x * 0.01, z * 0.01)) continue
        if (nearRangeHeight(x, z) > h - 1) continue
        const sl = slope(x, z, h)
        if (sl > (vd < 16 * DEG ? 0.95 : 0.7)) continue
        const near = Math.hypot(x - ALPINE.x, z - ALPINE.z) < ALPINE.w * 1.4 ? 1.1 : 1
        if (isPine) {
          const s = (15 + rand() * 13) * near * (k === 4 ? 1.25 : 1)
          tA.set(PINE_TINT[k]).multiplyScalar(0.8 + rand() * 0.4)
          pines.push({ x, y: h - 0.8, z, sy: s, sx: s * (0.85 + rand() * 0.3), sz: s * (0.85 + rand() * 0.3), ry: rand() * TAU, color: tA.clone() })
        } else {
          const list = ROUND_TINT[k]
          const candy = k === 10
          const s = candy ? 15 + rand() * 10 : 9 + rand() * 8
          tA.set(list[Math.floor(rand() * list.length)]).multiplyScalar(candy ? 1 : 0.85 + rand() * 0.3)
          rounds.push({ x, y: h - 0.6, z, s, sx: s * (0.9 + rand() * 0.3), ry: rand() * TAU, color: tA.clone() })
        }
      }
    }
  }
  hedgerowTrees(rounds, rand)
  for (const p of NEAR_PEAKS) if (p.trees && p.treeLine > 0) peakTrees(p, p.trees === 'pine' ? pines : rounds, rand)
  return { pines, rounds }
}

const tF = new THREE.Color()
/** Trees on a near peak's lower slopes, up to its tree line: pine forest in clumps (never on the ski runs or
 *  under the lift), or, on the downs' and the village's hills, hedgerow trees along the field edges and the
 *  odd copse. Sampled in rings over the part of the peak that stands above the far land. */
function peakTrees(p: Peak, out: Item[], rand: () => number) {
  const fieldy = p.style === 'fields' || p.style === 'village'
  const cell = fieldy ? 8 : p.kind === 'alpine' ? 10 : 14
  const k = Math.round(p.theta / (TAU / 12)) % 12
  for (let t = 0.12; t < 0.97; t += cell / p.w) {
    const R0 = t * p.w
    const n = Math.max(12, Math.floor((TAU * R0) / cell))
    for (let i = 0; i < n; i++) {
      const phi = ((i + rand()) / n) * TAU
      const tt = t + (rand() - 0.5) * (cell / p.w) * 0.8
      const d = tt * reach(p, phi)
      const x = p.x + Math.cos(phi) * d, z = p.z + Math.sin(phi) * d
      const h = peakHeight(p, x, z)
      if (h === -Infinity || h > p.treeLine + 18 * noise(x * 0.012, z * 0.012)) continue
      if (h < farHeight(x, z) + 1.5 || nearRangeHeight(x, z) > h + 0.5) continue
      if (!clear(x, z) || liftDist(x, z) < 16 || trackDist(x, z) < 22) continue
      if (p.pistes) {
        const pz = pisteAt(x, z)
        if (pz.m > 0.01 || pz.edge > 0.2) continue
      }
      const sl = Math.hypot(peakHeight(p, x + 6, z) - h, peakHeight(p, x, z + 6) - h) / 6
      if (!(sl < (p.kind === 'alpine' ? 1.7 : 1.1))) continue
      const clump = fbm(x * 0.011 + p.seed, z * 0.011 - p.seed, 2)
      if (fieldy) {
        fieldColor(p.style === 'village' ? 'village' : 'downs', x, z, 0, 0, tF)
        const hedge = FIELDS.hedge > 0.45 && rand() < 0.6
        const copse = clump > 0.3 && rand() < 0.35
        if (!hedge && !copse) continue
        const list = ROUND_TINT[k]
        const s = 9 + rand() * 7
        tA.set(list[Math.floor(rand() * list.length)]).multiplyScalar(0.85 + rand() * 0.3)
        out.push({ x, y: h - 0.6, z, s, sx: s * (0.9 + rand() * 0.3), ry: rand() * TAU, color: tA.clone() })
      } else {
        if (rand() > 0.85 * smoothstep(-0.3, 0.15, clump)) continue
        const s = (15 + rand() * 12) * (p.kind === 'alpine' ? 1.1 : 1)
        tA.set(PINE_TINT[k]).multiplyScalar(0.75 + rand() * 0.35)
        out.push({ x, y: h - 0.8, z, sy: s, sx: s * (0.85 + rand() * 0.3), sz: s * (0.85 + rand() * 0.3), ry: rand() * TAU, color: tA.clone() })
      }
    }
  }
}

export function farTreeGeometries() {
  return { pine: pineGeometry(), round: roundGeometry() }
}
