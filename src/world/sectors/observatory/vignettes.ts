/**
 * Small composed scenes for the Starfall Highlands, in world coordinates (built through a landmark `Frame` so
 * everything sits on the real ground): the equipment yard beside the dish array's control hut, and a moorland
 * sheepfold (its wall goes into the dry-stone wall family; this file only plans its ring).
 */
import * as THREE from 'three'
import { GROUND_EDGE } from '../../Ground'
import { groundHeight } from '../../shape'
import type { Part, Shape } from '../scatter'
import { BOX, CONE4, CYL8, CYL20, G, ICO0, P, stick, type V3 } from './geo'
import { Frame } from './landmarks'
import { COL } from './props'

const ORANGE = '#d8642e'
const TRACK = '#2a2a32'

/** A tracked snowcat (~4 m long, nose toward local +Z): body, cab with lit windows, tracks, plough blade. */
function snowcatParts(): Part[] {
  const parts: Part[] = [
    P(BOX, ORANGE, [0, 1.05, -0.2], [2.1, 0.9, 3.4]),
    P(BOX, '#b8512a', [0, 0.62, -0.2], [2.16, 0.12, 3.46]),
    P(BOX, ORANGE, [0, 1.95, 0.55], [1.85, 0.95, 1.55]),
    P(BOX, '#2b3040', [0, 2.02, 1.34], [1.6, 0.6, 0.04]),
    P(BOX, '#2b3040', [0.93, 2.02, 0.55], [0.04, 0.6, 1.25]),
    P(BOX, '#2b3040', [-0.93, 2.02, 0.55], [0.04, 0.6, 1.25]),
    G(BOX, '#ffd9a0', [0, 2.0, 0.55], [1.6, 0.5, 1.2], [0, 0, 0], 0.9),
    P(BOX, COL.iron, [0, 2.48, 0.55], [1.2, 0.08, 0.3]),
    G(BOX, '#ffb347', [0, 2.55, 0.55], [1.0, 0.08, 0.16], [0, 0, 0], 2.6),
    P(BOX, '#9aa3b2', [0, 0.55, 2.05], [2.6, 0.75, 0.12], [-0.25, 0, 0]),
    stick([0.7, 0.75, 1.5], [0.7, 0.55, 1.98], 0.05, COL.iron),
    stick([-0.7, 0.75, 1.5], [-0.7, 0.55, 1.98], 0.05, COL.iron),
    stick([-0.75, 1.5, -1.4], [-0.75, 2.6, -1.4], 0.05, COL.iron),
  ]
  for (const sx of [-1, 1]) {
    parts.push(P(BOX, TRACK, [sx * 1.25, 0.36, -0.2], [0.55, 0.72, 3.9]))
    for (const z of [-1.6, -0.55, 0.5, 1.5]) parts.push(P(CYL8, '#4a5060', [sx * 1.54, 0.36, z - 0.2], [0.3, 0.06, 0.3], [0, 0, Math.PI / 2]))
  }
  return parts
}

/** A cable drum: two flanges and a wound core, lying on its side (axis along local Z) or standing. */
function drumParts(r: number, lying: boolean): Part[] {
  const w = r * 1.2
  const core: Part[] = [
    P(CYL20, '#8a6446', [0, 0, -w / 2], [r, 0.07, r], [Math.PI / 2, 0, 0]),
    P(CYL20, '#8a6446', [0, 0, w / 2], [r, 0.07, r], [Math.PI / 2, 0, 0]),
    P(CYL20, '#2e3240', [0, 0, 0], [r * 0.82, w - 0.1, r * 0.82], [Math.PI / 2, 0, 0]),
    P(CYL8, '#5e4330', [0, 0, 0], [r * 0.2, w + 0.12, r * 0.2], [Math.PI / 2, 0, 0]),
  ]
  // lying: stood on its rim (axis horizontal); standing: on a flange (axis vertical)
  return core.map((p) => {
    const [x, y, z] = p.pos ?? [0, 0, 0]
    return lying ? { ...p, pos: [x, y + r, z] as V3 } : { ...p, pos: [x, z + w / 2 + 0.035, y] as V3, rot: [0, 0, 0] as V3 }
  })
}

/** The snowcat's place in the yard frame, and the curve of the lane it has worn: straight out past its blade,
 * then bending round toward the tree (heading per metre travelled). */
const CAT = { x: -3.0, z: 0.4, yaw: 0.55 }
const laneHeading = (d: number) => (d < 3 ? CAT.yaw : d < 9 ? CAT.yaw - ((d - 3) / 6) * 0.85 : -0.3)

/**
 * The equipment yard in front of the dish array's control hut: a snowcat with its blade down, a fuel tank on
 * saddles, cable drums, a stack of crates on a pallet, spare dish panels in a rack, cones and a work lamp.
 * Local +Z faces back down the moor toward the tree.
 */
export function equipmentYard(cx: number, cz: number, yaw: number) {
  const f = new Frame(cx, cz, yaw)
  const parts: Part[] = []
  const col: Shape[] = []
  const box = (lx: number, lz: number, hx: number, hy: number, hz: number, ry = 0) => {
    const [x, z] = f.xz(lx, lz)
    col.push({ kind: 'box', x, y: f.gy(lx, lz) + hy, z, hx, hy, hz, ry: f.yaw + ry })
  }
  const cyl = (lx: number, lz: number, r: number, hh: number) => {
    const [x, z] = f.xz(lx, lz)
    col.push({ kind: 'cyl', x, y: f.gy(lx, lz) + hh, z, r, hh })
  }
  parts.push(...f.ground(snowcatParts(), CAT.x, CAT.z, CAT.yaw, 1, 0.08))
  box(CAT.x, CAT.z, 1.5, 1.2, 2.1, CAT.yaw)
  // the fuel tank on its saddles, a red band, a hazard diamond and a hose
  const tank: Part[] = [
    P(CYL20, '#eceef3', [0, 1.05, 0], [0.78, 3.2, 0.78], [0, 0, Math.PI / 2]),
    P(CYL20, '#c8382e', [0, 1.05, 0], [0.8, 0.35, 0.8], [0, 0, Math.PI / 2]),
    P(CYL20, '#d8dbe2', [-1.62, 1.05, 0], [0.7, 0.06, 0.7], [0, 0, Math.PI / 2]),
    P(CYL20, '#d8dbe2', [1.62, 1.05, 0], [0.7, 0.06, 0.7], [0, 0, Math.PI / 2]),
    P(BOX, '#d8302a', [0.9, 1.15, 0.79], [0.3, 0.3, 0.02], [0, 0, Math.PI / 4]),
    P(CYL8, COL.iron, [-0.6, 1.88, 0], [0.12, 0.2, 0.12]),
    stick([-1.2, 0.9, 0.7], [-1.6, 0.05, 1.5], 0.04, '#1e1e26'),
    ...[-1.0, 1.0].map((x) => P(BOX, COL.steelDk, [x, 0.3, 0], [0.3, 0.6, 1.3])),
  ]
  parts.push(...f.ground(tank, 2.8, -2.2, 0.2, 1, 0.06))
  box(2.8, -2.2, 1.7, 0.95, 0.85, 0.2)
  // cable drums: one big one on its rim, two standing
  parts.push(...f.ground(drumParts(0.78, true), 1.2, 1.7, 0.3, 1, 0.05))
  cyl(1.2, 1.7, 0.95, 0.8)
  parts.push(...f.ground(drumParts(0.55, false), 3.6, 1.1, 0, 1, 0.03), ...f.ground(drumParts(0.5, false), 3.4, 2.5, 0.8, 1, 0.03))
  cyl(3.5, 1.8, 0.9, 0.4)
  // crates on a pallet, a tarp over one
  const crates: Part[] = [
    P(BOX, '#8a6446', [0, 0.07, 0], [2.2, 0.14, 1.3]),
    P(BOX, '#a8835a', [-0.52, 0.6, 0], [1.0, 0.9, 1.1]),
    P(BOX, '#9a7452', [0.55, 0.55, 0.05], [1.0, 0.8, 1.0], [0, 0.12, 0]),
    P(BOX, '#b08a5e', [-0.4, 1.47, 0.05], [0.85, 0.84, 0.9], [0, -0.2, 0]),
    P(BOX, '#3e5a8a', [0.55, 1.0, 0.05], [1.06, 0.1, 1.06], [0, 0.12, 0]),
    ...[-0.52, 0.55].map((x) => P(BOX, '#5e4330', [x, 0.6, 0.56], [1.02, 0.08, 0.02])),
  ]
  parts.push(...f.ground(crates, -0.2, -2.6, -0.15, 1, 0.04))
  box(-0.2, -2.6, 1.15, 0.95, 0.7, -0.15)
  // spare dish panels in a rack
  const rack: Part[] = [P(BOX, COL.steelDk, [0, 0.08, 0], [0.5, 0.16, 2.6])]
  for (let k = 0; k < 4; k++) rack.push(P(BOX, k % 2 ? COL.dish : '#dfe3ea', [0.08 + k * 0.1, 1.05, 0], [0.05, 1.9, 2.3], [0, 0, 0.22 + k * 0.04]))
  rack.push(stick([-0.2, 0.1, -1.2], [-0.2, 1.5, -1.2], 0.04, COL.steelDk), stick([-0.2, 0.1, 1.2], [-0.2, 1.5, 1.2], 0.04, COL.steelDk))
  parts.push(...f.ground(rack, -5.6, -2.0, 0.35, 1, 0.04))
  box(-5.5, -2.0, 0.6, 1.0, 1.3, 0.35)
  // cones, a work lamp on a tripod, a tool chest
  for (const [lx, lz] of [[-3.6, 4.3], [-2.9, 6.4], [-4.8, 2.4]] as [number, number][]) {
    parts.push(...f.ground([P(BOX, '#2a2a32', [0, 0.03, 0], [0.42, 0.06, 0.42]), P(CONE4, ORANGE, [0, 0.38, 0], [0.18, 0.7, 0.18]), P(CYL8, '#f2f2fa', [0, 0.42, 0], [0.12, 0.08, 0.12])], lx, lz, 0.3, 1, 0.02))
  }
  const lamp: Part[] = [
    ...[0, 2.09, 4.19].map((a) => stick([Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5], [0, 1.9, 0], 0.025, COL.iron)),
    P(BOX, COL.iron, [0, 2.05, 0.05], [0.42, 0.3, 0.16], [-0.3, 0, 0]),
    G(BOX, '#fff2c8', [0, 2.02, 0.14], [0.36, 0.24, 0.03], [-0.3, 0, 0], 2.8),
  ]
  parts.push(...f.ground(lamp, 0.4, 0.4, -0.6, 1, 0.02))
  parts.push(...f.ground([P(BOX, '#c8382e', [0, 0.32, 0], [0.9, 0.64, 0.5]), P(BOX, '#9a2a24', [0, 0.66, 0], [0.92, 0.06, 0.52]), P(BOX, COL.steel, [0, 0.45, 0.26], [0.5, 0.04, 0.02])], -1.4, -0.9, 0.9, 1, 0.03))
  // a few blocks of snow the blade pushed off the side of its lane (the tracks themselves: yardTrackLine)
  for (const [lx, lz, s] of [[-3.5, 3.6, 1.0], [-2.9, 4.4, 0.7], [-4.3, 3.1, 0.8]] as [number, number, number][]) {
    parts.push(...f.ground([P(ICO0, COL.snow, [0, 0.1, 0], [0.7 * s, 0.32 * s, 0.5 * s])], lx, lz, s, 1, 0.08))
  }
  return { parts, col, frame: f }
}

/**
 * The snowcat's lane out of the equipment yard as a centre line in world x, z (a point every 0.5 m), starting
 * under the cat so its tread marks run out from under its tracks. Pure plan maths, so the layout can keep the
 * lane clear of plants before anything is placed.
 */
export function yardTrackLine(cx: number, cz: number, yaw: number, length = 22): [number, number][] {
  const f = new Frame(cx, cz, yaw, 0)
  const pts: [number, number][] = []
  let x = CAT.x + Math.sin(CAT.yaw) * 0.9, z = CAT.z + Math.cos(CAT.yaw) * 0.9
  for (let d = 0; d <= length; d += 0.5) {
    pts.push(f.xz(x, z))
    const h = laneHeading(d)
    x += Math.sin(h) * 0.5
    z += Math.cos(h) * 0.5
  }
  return pts
}

/** The drawn ground's height (the shared ground mesh: 4 m cells, each split along its (x0, z0 + 4)–(x0 + 4, z0)
 * diagonal), so a decal can hug the triangles you actually see rather than the smooth height field. */
const GROUND_HALF = GROUND_EDGE
/** must match Ground.tsx's SEG (440 cells across the ground plane; not exported there) */
const GROUND_SEG = 440
const CELL = (2 * GROUND_HALF) / GROUND_SEG
export function drawnHeight(x: number, z: number) {
  const fx = (x + GROUND_HALF) / CELL, fz = (z + GROUND_HALF) / CELL
  const ix = Math.floor(fx), iz = Math.floor(fz)
  const u = fx - ix, v = fz - iz
  const x0 = ix * CELL - GROUND_HALF, z0 = iz * CELL - GROUND_HALF
  const hb = groundHeight(x0, z0 + CELL), hd = groundHeight(x0 + CELL, z0)
  if (u + v <= 1) {
    const ha = groundHeight(x0, z0)
    return ha + u * (hd - ha) + v * (hb - ha)
  }
  const hc = groundHeight(x0 + CELL, z0 + CELL)
  return hc + (1 - u) * (hb - hc) + (1 - v) * (hd - hc)
}

/**
 * Tread marks along a centre line: two bands of packed snow (`gauge` either side of it) crossed by darker
 * grouser ribs, both fading into the snow over the last quarter. Vertex-coloured, lying just on the ground.
 */
export function treadGeometry(line: [number, number][], gauge = 1.25, width = 0.55) {
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  const BAND = new THREE.Color('#c9c3dd'), RIB = new THREE.Color('#9f98bf'), SNOW = new THREE.Color('#e9e5f1')
  const c = new THREE.Color()
  // a quad from four x, z corners in order round it, facing up whichever way round they were given
  const quad = (q: [number, number][], tint: THREE.Color, lift: number) => {
    const [a, b, d] = [q[0], q[1], q[2]]
    const up = (d[1] - b[1]) * (a[0] - b[0]) - (d[0] - b[0]) * (a[1] - b[1]) > 0
    const order = up ? q : [q[0], q[3], q[2], q[1]]
    const base = pos.length / 3
    for (const [x, z] of order) {
      pos.push(x, drawnHeight(x, z) + lift, z)
      col.push(tint.r, tint.g, tint.b)
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  // stations along the line with their unit side vectors and distance travelled
  const st = line.map(([x, z], i) => {
    const [px, pz] = line[Math.max(0, i - 1)], [nx, nz] = line[Math.min(line.length - 1, i + 1)]
    const l = Math.hypot(nx - px, nz - pz) || 1
    return { x, z, sx: (nz - pz) / l, sz: -(nx - px) / l }
  })
  let total = 0
  const dist = [0]
  for (let i = 1; i < st.length; i++) dist.push((total += Math.hypot(st[i].x - st[i - 1].x, st[i].z - st[i - 1].z)))
  const fade = (s: number) => Math.min(1, Math.max(0, (s - total * 0.72) / (total * 0.28)))
  for (const side of [-1, 1]) {
    const o0 = side * gauge - width / 2, o1 = side * gauge + width / 2
    for (let i = 0; i < st.length - 1; i++) {
      const p = st[i], q = st[i + 1]
      c.copy(BAND).lerp(SNOW, fade(dist[i]))
      quad([[p.x + p.sx * o0, p.z + p.sz * o0], [p.x + p.sx * o1, p.z + p.sz * o1], [q.x + q.sx * o1, q.z + q.sz * o1], [q.x + q.sx * o0, q.z + q.sz * o0]], c, 0.03)
    }
    // ribs every 0.42 m: short bars across the band
    for (let s = 0.2; s < total - 0.2; s += 0.42) {
      let i = 0
      while (i < dist.length - 2 && dist[i + 1] < s) i++
      const t = (s - dist[i]) / Math.max(1e-6, dist[i + 1] - dist[i])
      const x = st[i].x + (st[i + 1].x - st[i].x) * t, z = st[i].z + (st[i + 1].z - st[i].z) * t
      const sx = st[i].sx, sz = st[i].sz
      const ax = -sz * 0.07, az = sx * 0.07 // along the line, half the rib's depth
      const cx = x + sx * side * gauge, cz = z + sz * side * gauge
      const hw = width / 2 - 0.02
      c.copy(RIB).lerp(SNOW, fade(s))
      quad([[cx - sx * hw - ax, cz - sz * hw - az], [cx + sx * hw - ax, cz + sz * hw - az], [cx + sx * hw + ax, cz + sz * hw + az], [cx - sx * hw + ax, cz - sz * hw + az]], c, 0.04)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/** Inside the sheepfold: a hay rack on legs and a stone water trough with ice in it. */
export function foldFurniture(cx: number, cz: number, yaw: number): Part[] {
  const f = new Frame(cx, cz, yaw)
  const rack: Part[] = [
    ...[-0.9, 0.9].flatMap((x) => [stick([x, 0, -0.4], [x, 1.3, 0], 0.05, COL.woodDk), stick([x, 0, 0.4], [x, 1.3, 0], 0.05, COL.woodDk)]),
    P(BOX, COL.wood, [0, 1.3, 0], [2.0, 0.08, 0.1]),
    P(BOX, COL.wood, [0, 0.55, 0], [1.9, 0.06, 0.6]),
    ...[-0.6, -0.2, 0.2, 0.6].map((x) => stick([x, 0.58, -0.28], [x, 1.28, -0.04], 0.02, COL.woodDk)),
    ...[-0.6, -0.2, 0.2, 0.6].map((x) => stick([x, 0.58, 0.28], [x, 1.28, 0.04], 0.02, COL.woodDk)),
    P(ICO0, '#d8c690', [0, 0.85, 0], [0.85, 0.32, 0.22]),
    P(ICO0, '#c9b27a', [0.3, 1.0, 0], [0.5, 0.22, 0.18]),
  ]
  const trough: Part[] = [
    P(BOX, COL.granite[1], [0, 0.25, 0], [1.6, 0.5, 0.7]),
    P(BOX, '#b6c9ea', [0, 0.47, 0], [1.4, 0.04, 0.5]),
  ]
  return [...f.ground(rack, -1.6, -1.2, 0.3, 1, 0.04), ...f.ground(trough, 2.0, 0.6, -0.4, 1, 0.08), ...f.ground([P(ICO0, '#d8c690', [0, 0.08, 0], [0.6, 0.12, 0.5])], -1.2, 0.1, 0, 1, 0.03)]
}

/** A circular sheepfold (a stone pound) as a wall line with a gap toward `gapYaw`: points for the wall family. */
export function sheepfoldRing(cx: number, cz: number, rad: number, gapYaw: number): [number, number][] {
  const pts: [number, number][] = []
  const n = 14
  for (let i = 0; i <= n; i++) {
    const a = gapYaw + 0.42 + (i / n) * (Math.PI * 2 - 0.84)
    pts.push([cx + Math.sin(a) * rad, cz + Math.cos(a) * rad])
  }
  return pts
}
