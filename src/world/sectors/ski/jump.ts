/**
 * The ski jump on the counter-clockwise flank: a timber in-run on steel trestles climbing ~30 m above the
 * knoll to a start house on a lattice tower, stairs alongside, flood-light masts, the judges' tower beside
 * the landing hill, coloured distance lines across the hill, and the out-run with nets and bleachers.
 * The terrain (landing hill + flat knoll) comes from the biome (JUMP).
 */
import * as THREE from 'three'
import { groundHeight } from '../../shape'
import { buildProp, type Part } from '../scatter'
import { fenceWall, type SkiShape } from './colliders'
import { JUMP } from '../biomes/ski'
import { bays, type Layer, makeBag, postBays, put } from './bag'
import { beam, box, C, cone, cyl, rod, type V3 } from './parts'
import { frameAt, minGround, P } from './layout'

const lazy = <T,>(make: () => T) => {
  let v: T | null = null
  return () => (v ??= make())
}

/** In-run profile: distance up the in-run from the lip (m) → height above the knoll at the lip (m). */
const PROFILE: [number, number][] = [
  [0, 2.5],
  [4, 3.28],
  [8, 4.58],
  [12, 6.45],
  [17, 9.45],
  [23, 13.65],
  [30, 18.55],
  [38, 24.15],
  [47, 30.45],
]
const TOP = 30.45
const hIn = (d: number) => {
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const [d0, y0] = PROFILE[i], [d1, y1] = PROFILE[i + 1]
    if (d <= d1) return y0 + ((y1 - y0) * (d - d0)) / (d1 - d0)
  }
  return TOP
}

/** The jump's frame: origin on the knoll at the take-off, local +Z down the axis toward the tree. */
const JUMP_FRAME = (() => {
  const o = P(JUMP.rTake, JUMP.rTake * JUMP.off)
  const dx = -Math.cos(JUMP.off), dz = -Math.sin(JUMP.off)
  const yaw = Math.atan2(dx, dz)
  return { x: o.x, y: o.y, z: o.z, yaw, toWorld: frameAt(o.x, o.z, yaw) }
})()

function buildJump() {
  const F = JUMP_FRAME
  const footY = (lx: number, lz: number) => {
    const [x, z] = F.toWorld(lx, lz)
    return groundHeight(x, z) - F.y - 0.3
  }
  const parts: Part[] = []
  // the in-run deck: timber slab, snow surface, ice tracks, side walls
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const [d0, y0] = PROFILE[i], [d1, y1] = PROFILE[i + 1]
    const len = Math.hypot(d1 - d0, y1 - y0)
    const pitch = Math.atan2(y1 - y0, d1 - d0)
    const mid: V3 = [0, (y0 + y1) / 2, -(d0 + d1) / 2]
    const n = (k: number, x = 0): V3 => [x, mid[1] + k * Math.cos(pitch), mid[2] + k * Math.sin(pitch)]
    const rot: V3 = [pitch, 0, 0]
    parts.push(box([3.2, 0.32, len + 0.06], C.wood, mid, rot))
    parts.push(box([2.9, 0.06, len + 0.06], C.snow, n(0.18), rot))
    for (const s of [-1, 1]) {
      parts.push(box([0.16, 0.05, len + 0.06], '#bcd3f0', n(0.22, s * 0.55), rot))
      parts.push(box([0.14, 0.8, len + 0.06], C.woodLight, n(0.5, s * 1.55), rot))
      parts.push(box([0.06, 0.06, len + 0.06], C.steelLight, n(1.25, s * 1.55), rot))
    }
    // the stairs beside the in-run (left), with stringers and a handrail
    const steps = Math.ceil((d1 - d0) / 0.6)
    for (let k = 0; k < steps; k++) {
      const d = d0 + (k + 0.5) * ((d1 - d0) / steps)
      parts.push(box([0.95, 0.07, 0.34], C.woodLight, [-2.25, hIn(d) - 0.45, -d]))
    }
    for (const x of [-2.75, -1.75]) parts.push(beam([x, y0 - 0.6, -d0], [x, y1 - 0.6, -d1], 0.12, C.steelDark))
    parts.push(beam([-2.75, y0 + 0.4, -d0], [-2.75, y1 + 0.4, -d1], 0.05, C.steelLight))
  }
  // the lip
  parts.push(box([3.3, 0.14, 0.16], C.red, [0, 2.5 + 0.2, 0.02]))
  parts.push(box([3.2, 2.6, 0.3], C.woodDark, [0, 1.2, -0.3]))
  parts.push(rod([-2.75, -0.3, 1.2], [-2.75, 2.1, 0], 0.05, C.steelDark, 4))
  for (let k = 0; k < 6; k++) parts.push(box([0.8, 0.05, 0.3], C.woodLight, [-2.25, 0.05 + k * 0.38, 1.0 - k * 0.2]))

  // steel trestles
  const ds = [3, 9, 15, 21, 27, 33, 39, 44]
  ds.forEach((d, i) => {
    const yd = hIn(d) - 0.25
    const spread = 1.7 + 0.11 * yd
    const fl = footY(-spread, -d), fr = footY(spread, -d)
    parts.push(box([3.6, 0.3, 0.34], C.steelDark, [0, yd - 0.1, -d]))
    parts.push(beam([-1.45, yd, -d], [-spread, fl, -d], 0.22, C.steel))
    parts.push(beam([1.45, yd, -d], [spread, fr, -d], 0.22, C.steel))
    parts.push(box([0.7, 0.4, 0.7], C.concrete, [-spread, fl + 0.1, -d]))
    parts.push(box([0.7, 0.4, 0.7], C.concrete, [spread, fr + 0.1, -d]))
    // X braces on the taller trestles
    const lvls = Math.floor(yd / 4.5)
    for (let k = 0; k < lvls; k++) {
      const t0 = k / (lvls + 0.5), t1 = (k + 1) / (lvls + 0.5)
      const at = (t: number, s: number): V3 => [s * (spread + (1.45 - spread) * t), fl + (yd - fl) * t, -d]
      parts.push(rod(at(t0, -1), at(t1, 1), 0.06, C.steelLight, 4))
      parts.push(rod(at(t0, 1), at(t1, -1), 0.06, C.steelLight, 4))
      parts.push(rod(at(t1, -1), at(t1, 1), 0.07, C.steelDark, 4))
    }
    // longitudinal ties to the next trestle
    if (i < ds.length - 1) {
      const d2 = ds[i + 1]
      for (const s of [-1, 1]) parts.push(rod([s * 1.45, yd - 0.15, -d], [s * 1.45, hIn(d2) - 0.4, -d2], 0.06, C.steelDark, 4))
    }
  })

  // the start tower and its platform
  const pz0 = -47, pz1 = -54
  parts.push(box([5.6, 0.4, pz0 - pz1], C.wood, [0, TOP - 0.1, (pz0 + pz1) / 2]))
  for (const sx of [-1, 1])
    for (const z of [pz0 - 0.4, pz1 + 0.4]) {
      const fx = sx * 3.6, fz = z + (z > (pz0 + pz1) / 2 ? 1 : -1)
      const fy = footY(fx, fz)
      parts.push(beam([sx * 2.5, TOP - 0.3, z], [fx, fy, fz], 0.32, C.steel))
      parts.push(box([0.9, 0.5, 0.9], C.concrete, [fx, fy + 0.15, fz]))
    }
  for (let y = 4; y < TOP - 2; y += 5.5) {
    const t = y / TOP
    const w = 3.6 + (2.5 - 3.6) * t, zf = pz0 - 0.4 + 1 - t, zb = pz1 + 0.4 - 1 + t
    parts.push(rod([-w, y, zf], [w, y, zf], 0.08, C.steelDark, 4))
    parts.push(rod([-w, y, zb], [w, y, zb], 0.08, C.steelDark, 4))
    parts.push(rod([-w, y, zf], [-w, y, zb], 0.08, C.steelDark, 4))
    parts.push(rod([w, y, zf], [w, y, zb], 0.08, C.steelDark, 4))
    parts.push(rod([-w, y, zf], [w, y + 5.5, zf], 0.05, C.steelLight, 4))
    parts.push(rod([w, y, zb], [-w, y + 5.5, zb], 0.05, C.steelLight, 4))
  }
  // start house: red timber hut with a pyramid roof and lit windows; start bar, flag masts, railing
  parts.push(box([3.6, 2.7, 3.2], C.red, [0, TOP + 1.45, -51.8]))
  parts.push(box([3.8, 0.2, 3.4], C.white, [0, TOP + 2.85, -51.8]))
  parts.push(cone(3.0, 1.6, '#4b3326', [0, TOP + 3.75, -51.8], [0, Math.PI / 4, 0], 4))
  parts.push(cone(2.8, 1.3, C.snow, [0, TOP + 3.95, -51.8], [0, Math.PI / 4, 0], 4))
  parts.push(box([2.2, 0.9, 0.05], '#ffc777', [0, TOP + 1.8, -50.17], [0, 0, 0], { glow: true, intensity: 2.2 }))
  for (const s of [-1, 1]) parts.push(box([0.05, 0.8, 1.4], '#ffc777', [s * 1.82, TOP + 1.8, -51.8], [0, 0, 0], { glow: true, intensity: 2 }))
  parts.push(box([3.2, 0.1, 0.1], C.yellow, [0, TOP + 0.75, -47.3]))
  for (const s of [-1, 1]) {
    parts.push(cyl(0.06, 6, C.white, [s * 2.6, TOP + 3, -53.4], [0, 0, 0], 5))
    parts.push(box([0.04, 0.8, 1.3], s > 0 ? C.blue : C.red, [s * 2.6, TOP + 5.5, -52.7]))
    parts.push(box([0.06, 1.0, 6.6], C.steelLight, [s * 2.75, TOP + 0.6, (pz0 + pz1) / 2]))
  }
  parts.push(box([5.6, 1.0, 0.06], C.steelLight, [0, TOP + 0.6, pz1 + 0.05]))

  // flood-light masts beside the in-run
  for (const [s, d] of [
    [-1, 18],
    [1, 30],
  ] as const) {
    const x = s * 6.5
    const fy = footY(x, -d)
    parts.push(cyl(0.18, 24 - fy, C.steelLight, [x, (24 + fy) / 2, -d], [0, 0, 0], 6, 0.6))
    parts.push(box([2.4, 0.9, 0.3], C.steelDark, [x, 24.3, -d], [0, 0, s * 0.15]))
    parts.push(box([2.2, 0.7, 0.05], '#fff2cc', [x, 24.3, -d + 0.18], [0, 0, s * 0.15], { glow: true, intensity: 2.6 }))
  }
  return buildProp(parts)
}

/** The judges' tower: timber legs, a glazed cabin looking across at the landing hill (local +Z). */
function buildJudges() {
  const parts: Part[] = []
  const H = 7.5
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box([0.3, H, 0.3], C.woodDark, [sx * 1.7, H / 2 - 0.3, sz * 1.5]))
  for (let y = 1.5; y < H; y += 2.6)
    for (const sz of [-1, 1]) {
      parts.push(rod([-1.7, y, sz * 1.5], [1.7, y + 2.2, sz * 1.5], 0.06, C.woodDark, 4))
      parts.push(rod([sz * 1.7, y, -1.5], [sz * 1.7, y + 2.2, 1.5], 0.06, C.woodDark, 4))
    }
  parts.push(box([4.6, 0.3, 4.0], C.wood, [0, H, 0]))
  parts.push(box([4.2, 2.6, 3.6], C.cream, [0, H + 1.45, -0.1]))
  parts.push(box([3.9, 1.2, 0.05], '#ffd28f', [0, H + 1.7, 1.72], [0, 0, 0], { glow: true, intensity: 1.8 }))
  for (const s of [-1, 1]) parts.push(box([0.05, 1.1, 2.6], '#ffd28f', [s * 2.12, H + 1.7, 0], [0, 0, 0], { glow: true, intensity: 1.6 }))
  parts.push(box([4.9, 0.25, 4.4], C.red, [0, H + 2.9, -0.1]))
  parts.push(box([5.0, 0.3, 4.5], C.snow, [0, H + 3.12, -0.1]))
  parts.push(box([4.6, 0.9, 0.06], C.steelLight, [0, H + 0.6, 1.98]))
  // the outside stair
  for (let k = 0; k < 14; k++) parts.push(box([0.9, 0.07, 0.32], C.woodLight, [2.75, 0.35 + k * 0.52, 1.6 - k * 0.24]))
  parts.push(beam([3.2, 0.4, 1.8], [3.2, H + 0.4, -1.7], 0.05, C.steelLight))
  // a scoreboard on the side
  parts.push(box([2.2, 1.2, 0.12], C.black, [0, H + 4.1, 0.9]))
  parts.push(box([1.8, 0.3, 0.05], '#ffb347', [0, H + 4.25, 0.98], [0, 0, 0], { glow: true, intensity: 2.4 }))
  parts.push(box([1.0, 0.2, 0.05], '#7fe3ff', [-0.3, H + 3.8, 0.98], [0, 0, 0], { glow: true, intensity: 2.4 }))
  for (const s of [-1, 1]) parts.push(box([0.1, 1.0, 0.1], C.steelDark, [s * 0.9, H + 3.5, 0.9]))
  return buildProp(parts)
}

export const jumpProp = lazy(buildJump)
export const judgesProp = lazy(buildJudges)

/** Coloured distance lines across the landing hill: one ground-hugging geometry around the K-line centre. */
export function distanceLines() {
  const o = P(402, 402 * JUMP.off)
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  const c = new THREE.Color()
  const lines: [number, string][] = [
    [386, '#2a6fd6'],
    [394, '#2a6fd6'],
    [402, '#d63a3a'],
    [410, '#2a6fd6'],
    [418, '#2f9a4a'],
  ]
  for (const [r, hex] of lines) {
    c.set(hex)
    const base = pos.length / 3
    let n = 0
    for (let t = -10; t <= 10; t += 1, n++) {
      for (const dr of [0.22, -0.22]) {
        const p = P(r + dr, (r + dr) * JUMP.off + t)
        pos.push(p.x - o.x, p.y + 0.1 - o.y, p.z - o.z)
        col.push(c.r, c.g, c.b)
      }
      if (n > 0) {
        const a = base + (n - 1) * 2
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // make sure the faces point up
  if ((g.attributes.normal as THREE.BufferAttribute).getY(0) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
    g.setIndex(idx)
    g.computeVertexNormals()
  }
  g.computeBoundingSphere()
  return { geometry: g, items: [{ x: o.x, y: o.y, z: o.z }] }
}

export const jumpData = lazy((): Layer => {
  const b = makeBag()
  const colliders: SkiShape[] = []
  const F = JUMP_FRAME
  put(b, 'jump', { x: F.x, y: F.y, z: F.z, ry: F.yaw })
  // trestle feet and the start tower
  for (const d of [3, 9, 15, 21, 27, 33, 39, 44]) {
    const spread = 1.7 + 0.11 * (hIn(d) - 0.25)
    for (const s of [-1, 1]) {
      const [x, z] = F.toWorld(s * spread, -d)
      colliders.push({ kind: 'cyl', x, y: groundHeight(x, z) + 1.5, z, r: 0.45, hh: 1.6 })
    }
  }
  {
    const [x, z] = F.toWorld(0, -50.5)
    colliders.push({ kind: 'box', x, y: groundHeight(x, z) + 2, z, hx: 3.9, hy: 2.2, hz: 4.6, ry: F.yaw })
  }
  {
    const [x, z] = F.toWorld(0, -0.5)
    colliders.push({ kind: 'box', x, y: F.y + 1.3, z, hx: 1.7, hy: 1.4, hz: 0.5, ry: F.yaw })
  }
  // the judges' tower beside the landing hill, looking across it
  {
    const r = 404, p = P(r, r * JUMP.off + 22)
    const t = P(r + 4, (r + 4) * JUMP.off)
    const yaw = Math.atan2(t.x - p.x, t.z - p.z)
    put(b, 'judges', { x: p.x, y: minGround(p.x, p.z, 2.4) - 0.1, z: p.z, ry: yaw })
    colliders.push({ kind: 'box', x: p.x, y: p.y + 4, z: p.z, hx: 2.3, hy: 4.5, hz: 2.1, ry: yaw })
  }
  // the out-run: a U of safety nets, bunting along its sides, bleachers on the lodge side
  const axis = (r: number, t: number) => {
    const p = P(r, r * JUMP.off + t)
    return [p.x, p.z] as [number, number]
  }
  // (16 m either side keeps the U inside the wedge: its outer corner sits at 14.7° off the centre line)
  const NET = 16
  const net = (a: [number, number], c: [number, number], flip: boolean) => {
    bays(b, 'net', a[0], a[1], c[0], c[1], 6, groundHeight, 0.12, flip)
    const m: [number, number] = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]
    colliders.push(fenceWall(a[0], a[1], m[0], m[1], groundHeight, 1.9, 0.12), fenceWall(m[0], m[1], c[0], c[1], groundHeight, 1.9, 0.12))
  }
  net(axis(340, -NET), axis(340, NET), false)
  for (const s of [-1, 1]) {
    net(axis(341, s * NET), axis(376, s * NET), s > 0)
    postBays(b, 'bunting', [axis(378, s * 12), axis(392, s * 12.5), axis(404, s * 13)], 5, groundHeight)
  }
  for (const r of [350, 362]) {
    const p = P(r, r * JUMP.off + 23)
    const t = P(r, r * JUMP.off)
    const yaw = Math.atan2(t.x - p.x, t.z - p.z)
    put(b, 'bleacher', { x: p.x, y: minGround(p.x, p.z, 3) - 0.05, z: p.z, ry: yaw })
    colliders.push({ kind: 'box', x: p.x, y: p.y + 1, z: p.z, hx: 3.1, hy: 1.1, hz: 1.0, ry: yaw })
  }
  return { bag: b, colliders }
})
