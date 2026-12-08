/**
 * Little scenes for the inner plaza, one per gap between walkways (r ≈ 60). Each is modelled in a local frame
 * (+Z toward the tree, +X clockwise, y = 0 on the flat clearing floor), fits in |x| ≤ 6.5, |z| ≤ 7, stays
 * under 3.4 m (the cinematic camera orbits just outside) and reports collider boxes through `col`. The two
 * gaps either side of 6 o'clock sit in the spawn sightline, so theirs stay under 1 m.
 */
import * as THREE from 'three'
import { G, capHeight, spiralY, type Bake, type V3 } from './kit'
import type { LocalBox } from './gateways'
import { PAL, bench, caneBollard, fir, giftPile, groundLight, hedge, holly, sled, snowLantern, snowballPile, snowbank, snowman } from './props'
import { reindeerStatue } from './market'

export type Col = (lb: LocalBox) => void
/** a ball collider (local centre and radius), for round snow hills you can walk over */
export type Ball = (s: { x: number; y: number; z: number; r: number }) => void
export type VignetteOut = { steam?: V3[]; perches?: V3[]; pigeons?: V3[] }
const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number): LocalBox => ({ x, y, z, hx, hy, hz })

/** a ribbon of trodden snow along a polyline (x, z pairs) lying `y` above the flat floor */
function snowTrail(b: Bake, pts: [number, number][], width: number, col: string, y = 0.02) {
  const pos: number[] = []
  const idx: number[] = []
  pts.forEach(([x, z], i) => {
    const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)]
    const L = Math.hypot(bx - ax, bz - az) || 1
    const nx = (bz - az) / L, nz = -(bx - ax) / L
    const w = (width / 2) * (i === 0 || i === pts.length - 1 ? 0.7 : 1)
    pos.push(x - nx * w, y, z - nz * w, x + nx * w, y, z + nz * w)
    if (i > 0) {
      const a = (i - 1) * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // whichever way the strip winds, face it up
  if ((g.attributes.normal as THREE.BufferAttribute).getY(0) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
    g.setIndex(idx)
    g.computeVertexNormals()
  }
  b.add('bare', g, col)
}

const at = (b: Bake, pos: V3, yaw: number, fn: () => void, s?: number) => {
  b.push(pos, yaw, s)
  fn()
  b.pop()
}

/** g0: a skating pond ringed with snowbanks, two firs, a bench with a pair of skates */
function pond(b: Bake, col: Col): VignetteOut {
  b.add('ice', G.cyl(28), (x, _y, z) => (Math.hypot(x, z) > 0.86 ? '#cdeefa' : (Math.floor((Math.atan2(z, x) + 7) * 3) % 2 ? '#a9dcf0' : '#b8e4f4')), [0, 0.04, 0], undefined, [5.0, 0.08, 5.0])
  b.tor('snow', PAL.snow, [0, 0.08, 0], 5.15, 0.28, [Math.PI / 2, 0, 0], Math.PI * 2, 5, 40)
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.3
    if (Math.abs(Math.sin(a)) < 0.3 && Math.cos(a) > 0) continue
    at(b, [Math.cos(a) * 5.9, 0, Math.sin(a) * 5.9], -a, () => snowbank(b, 1.6 + (i % 3) * 0.5, 0.45 + (i % 2) * 0.15))
  }
  for (const [x, z, s] of [[-4.6, -4.4, 0.62], [5.2, -3.8, 0.5]] as const) {
    at(b, [x, 0, z], x, () => fir(b, x, true), s)
    col(box(x, 1, z, 0.6, 1, 0.6))
  }
  at(b, [0, 0, 6.3], Math.PI, () => bench(b))
  col(box(0, 0.45, 6.3, 0.95, 0.45, 0.3))
  for (const x of [-1.6, 1.6]) at(b, [x, 0, 6.4], 0, () => snowLantern(b))
  b.detail(() => {
    // skates on the bench
    for (const s of [-1, 1]) {
      b.box('bare', '#f6f2ec', [s * 0.2 - 0.4, 0.62, 6.25], [0.12, 0.24, 0.3])
      b.box('bare', '#b8c2cc', [s * 0.2 - 0.4, 0.49, 6.25], [0.02, 0.04, 0.4])
    }
    // a curling stone set parked at the edge (two skaters glide figure-eights in the middle, see Center.tsx)
    for (let i = 0; i < 3; i++) {
      const x = 4.05 + (i % 2) * 0.35, z = -1.1 + i * 0.95
      b.cyl('bare', i % 2 ? '#c8323c' : '#2a4ea8', [x, 0.16, z], 0.2, 0.12, 12, undefined, 0.85)
      b.cyl('bare', '#6a6870', [x, 0.1, z], 0.22, 0.08, 12)
      b.box('bare', '#2b2b30', [x, 0.26, z], [0.2, 0.04, 0.05])
    }
  })
  return { pigeons: [[1.2, 0, 6.9], [-0.8, 0, 7.0]] }
}

/** a nutcracker soldier, 3.25 m */
function nutcracker(b: Bake, coat = '#c8323c') {
  const white = '#f4f1ea', black = '#1d1c22', gold = '#e8b04a'
  b.cyl('snow', PAL.green, [0, 0.1, 0], 0.62, 0.2, 14)
  b.cyl('snow', gold, [0, 0.21, 0], 0.64, 0.03, 14)
  for (const s of [-1, 1]) {
    b.cyl('bare', black, [s * 0.18, 0.43, 0], 0.16, 0.45, 10)
    b.cyl('bare', white, [s * 0.17, 0.98, 0], 0.14, 0.7, 10)
    b.cyl('bare', coat, [s * 0.46, 1.72, 0], 0.11, 0.72, 8, [0, 0, s * 0.08])
    b.sph('bare', white, [s * 0.49, 1.33, 0.02], 0.1, 6)
    b.cyl('bare', gold, [s * 0.42, 2.12, 0], 0.13, 0.06, 10)
    b.sph('bare', black, [s * 0.09, 2.47, 0.25], 0.035, 5)
    b.sph('bare', '#e88080', [s * 0.15, 2.36, 0.24], 0.04, 5)
  }
  b.cyl('bare', black, [0, 1.36, 0], 0.36, 0.1, 14)
  b.box('bare', gold, [0, 1.36, 0.36], [0.16, 0.1, 0.03])
  b.cyl('bare', coat, [0, 1.76, 0], 0.37, 0.76, 14, undefined, 0.88)
  for (const y of [1.55, 1.72, 1.89, 2.05]) b.sph('bare', gold, [0, y, 0.34 - (y - 1.55) * 0.07], 0.035, 5)
  b.box('bare', gold, [0, 1.8, 0.33], [0.04, 0.6, 0.02])
  b.cyl('bare', '#f2d0b0', [0, 2.38, 0], 0.26, 0.44, 14)
  b.box('bare', white, [0, 2.2, 0.17], [0.4, 0.28, 0.16])
  b.box('bare', white, [0, 2.31, 0.26], [0.34, 0.06, 0.06])
  b.box('bare', black, [0, 2.24, 0.255], [0.16, 0.025, 0.02])
  b.cyl('bare', black, [0, 2.88, 0], 0.27, 0.56, 14, undefined, 1.05)
  b.cyl('bare', gold, [0, 2.66, 0], 0.285, 0.08, 14)
  b.add('bare', G.star(5, 0.45, 0.04), gold, [0, 2.86, 0.28], undefined, 0.09)
  b.sph('bare', coat, [0, 3.2, 0.06], 0.08, 6)
  b.cyl('bare', gold, [0.62, 1.45, 0.12], 0.03, 2.2, 5)
  b.cone('bare', '#d8dce4', [0.62, 2.62, 0.12], 0.05, 0.16, 4)
}

/** g1: two nutcracker guards flanking a pile of presents on a red carpet */
function nutcrackers(b: Bake, col: Col): VignetteOut {
  b.box('bare', '#a8232e', [0, 0.03, 0.5], [2.2, 0.04, 9.0])
  b.box('bare', '#e8b04a', [1.13, 0.035, 0.5], [0.06, 0.045, 9.0])
  b.box('bare', '#e8b04a', [-1.13, 0.035, 0.5], [0.06, 0.045, 9.0])
  for (const s of [-1, 1]) {
    at(b, [s * 2.6, 0, -1.2], 0, () => nutcracker(b, s < 0 ? '#c8323c' : '#2a4ea8'))
    col(box(s * 2.6, 1.6, -1.2, 0.62, 1.6, 0.62))
    at(b, [s * 4.4, 0, 0.6], s * 0.6, () => holly(b, 1.1))
  }
  at(b, [0, 0, -2.8], 0.2, () => giftPile(b, 5, 2))
  at(b, [-0.6, 0, -1.6], -0.4, () => giftPile(b, 3, 5))
  at(b, [0.8, 0, -1.9], 0.9, () => giftPile(b, 2, 8))
  for (const z of [3.5, 1.5]) for (const s of [-1, 1]) at(b, [s * 1.45, 0, z], 0, () => caneBollard(b))
  return {}
}

/** g2: a grove of little decorated firs with presents underneath */
function firGrove(b: Bake, col: Col): VignetteOut {
  const firs: [number, number, number][] = [[0, -1.5, 0.78], [-3.4, 0.4, 0.62], [3.3, -0.2, 0.66], [-1.6, 3.2, 0.5], [2.0, 3.4, 0.55], [-4.2, -3.6, 0.56], [4.4, -3.9, 0.5]]
  firs.forEach(([x, z, s], i) => {
    at(b, [x, 0, z], i * 1.3, () => fir(b, i * 0.37, true), s)
    col(box(x, 1.2, z, 0.5 + s * 0.4, 1.2, 0.5 + s * 0.4))
    at(b, [x + 0.9 * s, 0, z + 0.9 * s], i, () => giftPile(b, 2 + (i % 3), i))
  })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    at(b, [Math.cos(a) * 6.2, 0, Math.sin(a) * 5.6 - 0.2], 0, () => snowLantern(b))
  }
  return {}
}

/** g3: a little reindeer paddock: two reindeer, hay bales, a trough and a rail fence */
function paddock(b: Bake, col: Col): VignetteOut {
  const wood = '#7a4e32'
  const fence: [number, number, number, number][] = [[-5, -4, 5, -4], [-5, -4, -5, 3], [5, -4, 5, 3], [-5, 3, -1.6, 3], [1.6, 3, 5, 3]]
  for (const [x0, z0, x1, z1] of fence) {
    const len = Math.hypot(x1 - x0, z1 - z0)
    const yaw = Math.atan2(x1 - x0, z1 - z0)
    const n = Math.max(1, Math.round(len / 2.2))
    for (let i = 0; i <= n; i++) b.box('snow', wood, [x0 + ((x1 - x0) * i) / n, 0.55, z0 + ((z1 - z0) * i) / n], [0.14, 1.1, 0.14])
    for (const y of [0.5, 0.95]) b.box('snow', '#8a5a3a', [(x0 + x1) / 2, y, (z0 + z1) / 2], [0.07, 0.1, len], yaw)
    col(box((x0 + x1) / 2, 0.6, (z0 + z1) / 2, Math.abs(x1 - x0) / 2 + 0.1, 0.6, Math.abs(z1 - z0) / 2 + 0.1))
  }
  for (const s of [-1, 1]) {
    b.box('snow', wood, [s * 1.6, 0.75, 3], [0.18, 1.5, 0.18])
    b.sph('bare', PAL.ribbon, [s * 1.6, 1.55, 3.05], 0.1, 6)
  }
  at(b, [-1.8, 0, -0.8], 0.4, () => reindeerStatue(b, '#2b2b30'))
  at(b, [1.8, 0, -1.8], 2.6, () => reindeerStatue(b, '#ff3a2a'))
  col(box(-1.8, 1.2, -0.8, 0.9, 1.2, 0.5))
  col(box(1.8, 1.2, -1.8, 0.9, 1.2, 0.5))
  const straw = '#d8b36a'
  for (const [x, y, z, r] of [[3.3, 0.3, -2.8, 0.2], [3.9, 0.3, -1.9, 1.2], [3.6, 0.85, -2.4, 0.7], [-3.6, 0.3, -3.0, 0.1]] as const) {
    b.box('snow', straw, [x, y, z], [1.0, 0.55, 0.6], r)
    b.box('bare', '#a07a3a', [x, y, z], [1.02, 0.08, 0.62], r)
  }
  b.box('snow', wood, [0, 0.35, -3.2], [1.8, 0.5, 0.6])
  b.box('bare', '#c9a24a', [0, 0.58, -3.2], [1.6, 0.06, 0.45])
  for (const x of [-3.8, 3.8]) at(b, [x, 0, 4.2], 0, () => holly(b, 0.9))
  return { perches: [[-5, 1.11, 0.67], [5, 1.11, -1.67]] }
}

/** g4: a gingerbread playhouse with icing, candy canes and gumdrops */
function playhouse(b: Bake, col: Col): VignetteOut {
  const ginger = '#b9773f', icing = '#fffaf5'
  b.push([0, 0, -1.2])
  b.box('bare', ginger, [0, 0.95, 0], [3.2, 1.9, 2.6])
  b.box('bare', '#a0652f', [0, 0.08, 0], [3.3, 0.16, 2.7])
  for (const s of [-1, 1]) {
    b.box('bare', icing, [s * 0.9, 2.42, 0], [2.0, 0.16, 3.1], [0, 0, -s * 0.62])
    b.box('bare', '#ff9ab8', [s * 0.9, 2.32, 0], [1.96, 0.06, 3.0], [0, 0, -s * 0.62])
    for (let i = 0; i < 5; i++) b.dome('bare', ['#ff8fb8', '#9fe8c8', '#ffe27a', '#d9b8ff', '#ff6a7a'][(i + (s > 0 ? 2 : 0)) % 5], [s * (0.35 + i * 0.3), 2.86 - i * 0.21, 1.4], [0.14, 0.12, 0.14], 8)
  }
  // the front gable (a triangle) with a round window
  b.add('bare', G.cyl(3), ginger, [0, 2.2, 1.29], [-Math.PI / 2, 0, 0], [1.95, 0.04, 0.62])
  b.cyl('glow', '#ffd890', [0, 2.25, 1.32], 0.24, 0.03, 12, [Math.PI / 2, 0, 0], 1, 2)
  b.tor('bare', icing, [0, 2.25, 1.33], 0.26, 0.04, undefined, Math.PI * 2, 4, 14)
  b.box('bare', '#6a3a1e', [0, 0.75, 1.31], [0.8, 1.4, 0.04])
  b.tor('bare', icing, [0, 1.45, 1.33], 0.4, 0.04, undefined, Math.PI, 4, 10)
  for (const s of [-1, 1]) {
    b.box('glow', '#ffd890', [s * 1.05, 1.1, 1.31], [0.55, 0.55, 0.03], undefined, 1.8)
    b.box('bare', icing, [s * 1.05, 1.1, 1.33], [0.62, 0.05, 0.03])
    b.box('bare', icing, [s * 1.05, 1.1, 1.33], [0.05, 0.62, 0.03])
    // icing drips along the eaves
    for (let i = 0; i < 6; i++) b.sph('bare', icing, [s * (0.3 + i * 0.25), 1.92 - (i % 2) * 0.05, 1.32], [0.08, 0.12, 0.05], 5)
    // candy canes either side of the door
    b.add('bare', G.cyl(8, 1, false, 14), spiralY('#e8344e', '#fffaf5', 0.2, 1), [s * 2.0, 0.85, 1.6], undefined, [0.09, 1.7, 0.09])
    b.tor('bare', (x, y) => (Math.floor((Math.atan2(y, x) + 7) / 0.45) % 2 ? '#e8344e' : '#fffaf5'), [s * 2.0 - s * 0.2, 1.7, 1.6], 0.2, 0.09, [0, s > 0 ? Math.PI : 0, 0], Math.PI, 6, 10)
  }
  b.box('bare', '#8a4a2a', [0.9, 2.9, -0.5], [0.38, 0.7, 0.38])
  b.box('bare', icing, [0.9, 3.27, -0.5], [0.46, 0.08, 0.46])
  b.pop()
  col(box(0, 1.2, -1.2, 1.7, 1.2, 1.4))
  for (let i = 0; i < 5; i++) {
    const x = -2.6 + i * 1.3
    b.dome('bare', ['#ff8fb8', '#9fe8c8', '#ffe27a', '#d9b8ff', '#ff6a7a'][i], [x, 0, 2.6 + (i % 2) * 0.4], [0.3, 0.38, 0.3], 10)
  }
  at(b, [-4.2, 0, 1.0], 0.4, () => giftPile(b, 4, 3))
  at(b, [4.3, 0, 0.6], 1.2, () => giftPile(b, 3, 6))
  return {}
}

/** g5 (spawn sightline, < 1 m): a tiny holly-hedge maze with presents in the middle */
function maze(b: Bake, col: Col): VignetteOut {
  const runs: [number, number, number, number][] = [
    [-5, -5, 5, -5], [-5, 5, -1.2, 5], [1.2, 5, 5, 5], [-5, -5, -5, 5], [5, -5, 5, 5],
    [-3, -3, 1.2, -3], [3, -3, 3, 3], [-3, 3, 3, 3], [-3, -3, -3, 1.2],
    [-1, -1, 1, -1], [-1, -1, -1, 1], [1, 1, 1, -0.2],
  ]
  for (const [x0, z0, x1, z1] of runs) {
    const len = Math.hypot(x1 - x0, z1 - z0)
    const alongX = Math.abs(x1 - x0) > 0.01
    at(b, [(x0 + x1) / 2, 0, (z0 + z1) / 2], alongX ? 0 : Math.PI / 2, () => hedge(b, len + 0.9))
    const half = (len + 0.9) / 2
    col(box((x0 + x1) / 2, 0.45, (z0 + z1) / 2, alongX ? half : 0.45, 0.45, alongX ? 0.45 : half))
  }
  at(b, [0, 0, 0], 0.4, () => giftPile(b, 4, 4))
  for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) b.sph('bare', '#e8b04a', [x, 0.95, z], 0.05, 6)
  for (const s of [-1, 1]) at(b, [s * 1.9, 0, 5.8], 0, () => groundLight(b))
  return {}
}

/** g6 (spawn sightline, < 1 m): a ring of presents around a star of ground lights */
function giftGarden(b: Bake, _col: Col): VignetteOut {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2
    at(b, [Math.cos(a) * 4.2, 0, Math.sin(a) * 4.2], -a, () => giftPile(b, 2 + (i % 4), i * 3))
    at(b, [Math.cos(a + 0.39) * 5.6, 0, Math.sin(a + 0.39) * 5.6], 0, () => (i % 2 ? caneBollard(b) : snowLantern(b)))
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const r = i % 2 ? 1.2 : 2.6
    at(b, [Math.cos(a) * r, 0, Math.sin(a) * r], 0, () => groundLight(b, i % 2 ? '#ff8a5a' : '#ffd27a'))
  }
  b.add('glow', G.star(8, 0.5, 0.1), '#ffd27a', [0, 0.06, 0], [-Math.PI / 2, 0, 0], 0.7, 1.6)
  return {}
}

/** g7: a snowman family with a sled and a scarf on a stick */
function snowmen(b: Bake, col: Col): VignetteOut {
  const fam: [number, number, number, string, 'top' | 'knit' | 'none', boolean][] = [
    [-2.2, -0.6, 0.3, '#c8323c', 'top', false], [0.2, -1.4, -0.2, '#2f6b45', 'knit', false], [2.3, -0.2, -0.5, '#2a4ea8', 'knit', true], [1.0, 1.0, 0.1, '#f0c040', 'none', true], [-3.8, 2.2, 0.6, '#7b2d8f', 'top', true],
  ]
  for (const [x, z, yaw, c, hat, small] of fam) {
    at(b, [x, 0, z], yaw, () => snowman(b, c, hat, small))
    col(box(x, small ? 0.5 : 1, z, small ? 0.3 : 0.55, small ? 0.5 : 1, small ? 0.3 : 0.55))
  }
  at(b, [3.6, 0, 2.4], 1.1, () => sled(b, '#b8323a'))
  at(b, [-1.0, 0, 2.8], 0.3, () => sled(b, '#2f6b45'))
  at(b, [4.6, 0, -2.2], 0.3, () => snowballPile(b, 3))
  // the next snowman on its way: a big rolled snowball, a mitten dropped on it, and the trail it left
  snowTrail(b, [[5.7, 4.0], [5.0, 4.5], [4.1, 4.6], [3.2, 4.3], [2.5, 3.8]], 0.95, '#dde1ee')
  b.sph('snow', '#f4f6fb', [1.95, 0.5, 3.45], 0.55, 12)
  b.box('bare', '#c8323c', [1.9, 1.05, 3.42], [0.11, 0.035, 0.15], [0, 0.5, 0])
  at(b, [-4.6, 0, -2.4], 0, () => snowbank(b, 2.4, 0.5))
  at(b, [4.8, 0, -3.6], 0.6, () => snowbank(b, 1.8, 0.4))
  return { perches: [[-2.2, 2.12, -0.6]] }
}

/** g8: a frozen three-tier fountain with icicles */
function fountain(b: Bake, col: Col): VignetteOut {
  const stone = '#a8a2ac', stone2 = '#938d98'
  b.add('snow', G.cyl(16), stone, [0, 0.35, 0], undefined, [2.6, 0.7, 2.6])
  b.add('ice', G.cyl(16), '#b8e4f4', [0, 0.66, 0], undefined, [2.42, 0.06, 2.42])
  b.tor('snow', stone2, [0, 0.72, 0], 2.6, 0.12, [Math.PI / 2, 0, 0], Math.PI * 2, 4, 28)
  b.cyl('snow', stone2, [0, 1.15, 0], 0.32, 1.0, 10)
  b.cyl('snow', stone, [0, 1.7, 0], 1.2, 0.22, 14, undefined, 1.25)
  b.add('ice', G.cyl(14), '#c4ecfa', [0, 1.83, 0], undefined, [1.16, 0.05, 1.16])
  b.cyl('snow', stone2, [0, 2.2, 0], 0.2, 0.7, 8)
  b.cyl('snow', stone, [0, 2.55, 0], 0.6, 0.16, 12, undefined, 1.3)
  b.add('ice', G.cyl(12), '#c4ecfa', [0, 2.64, 0], undefined, [0.58, 0.04, 0.58])
  b.sph('ice', '#d8f4ff', [0, 2.86, 0], 0.18, 8)
  b.cone('ice', '#d8f4ff', [0, 3.12, 0], 0.08, 0.36, 6)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    const len = 0.3 + (i % 3) * 0.12
    b.cone('ice', i % 2 ? '#d8f4ff' : '#a8dcf0', [Math.cos(a) * 1.42, 1.62 - len / 2, Math.sin(a) * 1.42], 0.06, len, 5, [Math.PI, 0, 0])
    if (i % 2 === 0) b.cone('ice', '#d8f4ff', [Math.cos(a) * 0.72, 2.49 - len / 3, Math.sin(a) * 0.72], 0.045, len * 0.6, 5, [Math.PI, 0, 0])
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2
    b.cone('ice', '#c4ecfa', [Math.cos(a) * 0.9, 0.95, Math.sin(a) * 0.9], 0.14, 0.6, 5, [Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4])
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    at(b, [Math.cos(a) * 4.0, 0, Math.sin(a) * 4.0], -a + Math.PI / 2, () => bench(b))
    col(box(Math.cos(a) * 4.0, 0.45, Math.sin(a) * 4.0, 0.95, 0.45, 0.95))
  }
  col(box(0, 1.5, 0, 2.3, 1.5, 2.3))
  return { pigeons: [[2.9, 0, 0.4], [-0.5, 0, 3.0], [-2.8, 0, -1.2]] }
}

/** g9: a fire pit with log seats, firewood, marshmallow sticks and a black cat */
function firePit(b: Bake, col: Col): VignetteOut {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    b.add('snow', G.dodec(), i % 2 ? '#7d7773' : '#9a948e', [Math.cos(a) * 1.05, 0.14, Math.sin(a) * 1.05], [i, i * 1.7, 0], 0.26)
  }
  b.cyl('glow', '#ff7a2a', [0, 0.08, 0], 0.8, 0.06, 12, undefined, 1, 2.2)
  for (let k = 0; k < 3; k++) b.cyl('snow', '#5a3a26', [0, 0.22, 0], 0.08, 1.2, 6, [Math.PI / 2, (k * Math.PI) / 3, 0.25])
  b.cone('glow', '#ffb347', [0, 0.62, 0], 0.42, 0.95, 7, undefined, 2.8)
  b.cone('glow', '#ff6a2a', [0.18, 0.5, 0.12], 0.26, 0.7, 6, undefined, 2.6)
  b.cone('glow', '#ffd27a', [-0.15, 0.48, -0.1], 0.2, 0.55, 6, undefined, 3)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5
    b.push([Math.cos(a) * 3.0, 0, Math.sin(a) * 3.0], -a)
    b.cyl('snow', '#7a4e32', [0, 0.28, 0], 0.28, 2.0, 10, [Math.PI / 2, 0, 0])
    b.cyl('snow', '#c9a07a', [0, 0.28, 1.0], 0.26, 0.02, 10, [Math.PI / 2, 0, 0])
    b.cyl('snow', '#c9a07a', [0, 0.28, -1.0], 0.26, 0.02, 10, [Math.PI / 2, 0, 0])
    b.pop()
    col(box(Math.cos(a) * 3.0, 0.3, Math.sin(a) * 3.0, 0.9, 0.3, 0.9))
    // a marshmallow stick leaning in toward the fire
    b.detail(() => b.cyl('snow', '#8a5a3a', [Math.cos(a + 0.4) * 2.1, 0.45, Math.sin(a + 0.4) * 2.1], 0.015, 1.4, 3, [Math.sin(a + 0.4) * 0.9, 0, -Math.cos(a + 0.4) * 0.9]))
  }
  // firewood stack under a little roof
  b.push([4.2, 0, -3.2], 0.5)
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6 - row; i++) b.cyl('snow', i % 2 ? '#8a5a3a' : '#7a4e32', [-0.75 + i * 0.3 + row * 0.15, 0.15 + row * 0.27, 0], 0.14, 1.0, 7, [Math.PI / 2, 0, 0])
  b.box('snow', '#5c3a24', [0, 1.45, 0], [2.2, 0.08, 1.3], [0.15, 0, 0])
  for (const x of [-1, 1]) b.box('snow', '#5c3a24', [x, 0.72, -0.5], [0.08, 1.44, 0.08])
  b.pop()
  col(box(4.2, 0.7, -3.2, 1.2, 0.7, 0.8))
  // the black cat curled up by the warm stones
  b.detail(() => {
    b.push([1.6, 0, -0.9], 0.8)
    b.sph('bare', '#1e1d24', [0, 0.13, 0], [0.24, 0.13, 0.18], 8)
    b.sph('bare', '#1e1d24', [0.2, 0.2, 0.08], 0.1, 7)
    for (const s of [-1, 1]) b.cone('bare', '#1e1d24', [0.24, 0.3, 0.08 + s * 0.05], 0.03, 0.07, 4)
    b.tor('bare', '#1e1d24', [-0.05, 0.05, 0], 0.22, 0.035, [Math.PI / 2, 0, 0], Math.PI * 1.2, 4, 10)
    b.box('bare', '#c8323c', [0.14, 0.15, 0.08], [0.04, 0.04, 0.16])
    b.pop()
  })
  at(b, [-4.6, 0, -2.6], 0.3, () => snowbank(b, 2.0, 0.5))
  return { steam: [[0, 1.2, 0]], perches: [[4.2, 1.5, -3.2]] }
}

/** g10: a round snow hill you can climb (a ball collider follows its surface), a polished sled run with two
 * runner grooves down the front onto the flat, straw bales to stop at, sleds, a flag on top, a trail of boot
 * prints up the side and a snow angel at the bottom */
function snowHill(b: Bake, col: Col, ball: Ball): VignetteOut {
  // the hill and a lower shoulder: spherical caps (rim slopes 50° and 34°, so both can be walked up)
  const caps = [
    { x: 0, z: -1.0, base: 5.6, h: 2.6, c: PAL.snow },
    { x: -3.7, z: 2.7, base: 2.6, h: 0.8, c: '#eef2fa' },
  ].map((k) => ({ ...k, R: (k.base * k.base + k.h * k.h) / (2 * k.h) }))
  for (const k of caps) {
    b.add('snow', G.cap(k.base, k.h, k === caps[0] ? 14 : 8, k === caps[0] ? 48 : 32), k.c, [k.x, 0, k.z])
    ball({ x: k.x, y: k.h - k.R, z: k.z, r: k.R })
  }
  const hillY = (x: number, z: number) => Math.max(...caps.map((k) => capHeight(k.base, k.h, Math.hypot(x - k.x, z - k.z))))
  /** the surface normal under (x, z): the sphere of whichever cap is on top there */
  const normalAt = (x: number, z: number, out: THREE.Vector3) => {
    let best = 0
    out.set(0, 1, 0)
    for (const k of caps) {
      const y = capHeight(k.base, k.h, Math.hypot(x - k.x, z - k.z))
      if (y > best) {
        best = y
        out.set(x - k.x, y - (k.h - k.R), z - k.z).normalize()
      }
    }
    return out
  }
  // the sled run: a strip that hugs the hill (3 cm up), coloured by distance from its centre line
  const runX = 1.1, z0 = -0.2, z1 = 6.0, rows = 30
  const across = [-0.56, -0.32, -0.18, 0.18, 0.32, 0.56]
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= rows; i++)
    for (const dx of across) {
      const x = runX + dx, z = z0 + ((z1 - z0) * i) / rows
      pos.push(x, hillY(x, z) + 0.03, z)
    }
  const nc = across.length
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < nc - 1; j++) {
      const a = i * nc + j, c = a + nc
      idx.push(a, c, a + 1, a + 1, c, c + 1)
    }
  const run = new THREE.BufferGeometry()
  run.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  run.setIndex(idx)
  run.computeVertexNormals()
  b.add('bare', run, (x) => {
    const d = Math.abs(x - runX)
    return d < 0.18 ? '#dfe2ef' : d < 0.32 ? '#c3c7dc' : '#e9ebf4'
  })
  // straw bales across the end of the run
  for (const [x, y, w] of [[0.55, 0.27, 1.0], [1.65, 0.27, 1.0], [1.1, 0.8, 1.0]] as const) {
    b.box('snow', '#d8b36a', [x, y, 6.55], [w, 0.53, 0.55])
    b.box('bare', '#a07a3a', [x, y, 6.55], [w + 0.02, 0.07, 0.57])
  }
  col(box(1.1, 0.54, 6.55, 1.08, 0.54, 0.3))
  // a flag on the summit (3.4 m)
  b.cyl('snow', '#5c3a24', [0, 2.98, -1.0], 0.03, 0.85, 4)
  b.add('bare', G.extrude('pennant', [[0, 0], [0.55, 0.12], [0, 0.26]], 0.02), '#c8323c', [0.03, 3.1, -1.0])
  b.sph('bare', PAL.brass, [0, 3.42, -1.0], 0.04, 5)
  // sleds: one at the bottom of the run, two parked on the flat
  at(b, [1.1, 0, 5.4], 0.05, () => sled(b, '#b8323a'))
  at(b, [3.5, 0, 3.7], 1.3, () => sled(b, '#2a4ea8'))
  at(b, [-1.0, 0, 5.6], -0.5, () => sled(b, '#2f6b45'))
  // boot prints up the side of the hill to the top, every print laid on the slope
  const n = new THREE.Vector3(), t = new THREE.Vector3(), r = new THREE.Vector3()
  const m = new THREE.Matrix4(), e = new THREE.Euler()
  const trail: [number, number][] = [[-1.7, 5.9], [-1.5, 4.0], [-1.25, 2.4], [-0.9, 0.9], [-0.45, -0.4]]
  b.detail(() => {
    let k = 0
    for (let s = 0; s < trail.length - 1; s++) {
      const [ax, az] = trail[s], [bx, bz] = trail[s + 1]
      const L = Math.hypot(bx - ax, bz - az)
      const dx = (bx - ax) / L, dz = (bz - az) / L
      for (let u = 0; u < L; u += 0.34, k++) {
        const side = k % 2 ? 0.1 : -0.1
        const x = ax + dx * u + dz * side, z = az + dz * u - dx * side
        normalAt(x, z, n)
        t.set(dx, 0, dz).addScaledVector(n, -(dx * n.x + dz * n.z)).normalize()
        r.crossVectors(n, t)
        e.setFromRotationMatrix(m.makeBasis(r, n, t))
        b.add('bare', G.box(), '#cdd0e2', [x, hillY(x, z) + 0.012, z], [e.x, e.y, e.z], [0.1, 0.014, 0.2])
      }
    }
    // a snow angel by the run-out
    b.push([-0.1, 0.008, 6.3], 0.2)
    b.sph('bare', '#dde0ee', [0, 0, 0], [0.2, 0.008, 0.42], 8)
    b.sph('bare', '#dde0ee', [0, 0, -0.55], [0.15, 0.008, 0.15], 8)
    for (const sd of [-1, 1]) {
      b.sph('bare', '#dde0ee', [sd * 0.42, 0, -0.18], [0.4, 0.008, 0.2], 8, [0, sd * 0.45, 0])
      b.sph('bare', '#dde0ee', [sd * 0.18, 0, 0.45], [0.14, 0.008, 0.32], 8, [0, -sd * 0.35, 0])
    }
    b.pop()
  })
  at(b, [5.2, 0, 2.6], 0.4, () => snowballPile(b, 3))
  for (const [x, z] of [[-5.2, -3.6], [5.4, -3.2]]) at(b, [x, 0, z], 0, () => fir(b, x, true), 0.55)
  col(box(-5.2, 1, -3.6, 0.6, 1, 0.6))
  col(box(5.4, 1, -3.2, 0.6, 1, 0.6))
  // a robin on the summit beside the flag
  return { perches: [[0.5, 2.58, -1.2]] }
}

/** g11: a timber bell frame with three brass bells, holly and presents */
function bells(b: Bake, col: Col): VignetteOut {
  const wood = '#7a4e32'
  for (const s of [-1, 1]) {
    b.box('snow', wood, [s * 1.9, 1.5, 0], [0.26, 3.0, 0.26])
    b.box('snow', wood, [s * 1.9, 0.12, 0], [0.7, 0.24, 0.7])
    b.box('snow', wood, [s * 1.5, 2.55, 0], [0.12, 0.8, 0.12], [0, 0, s * 0.8])
    at(b, [s * 2.9, 0, 0.6], s, () => holly(b, 1.0))
    col(box(s * 1.9, 1.5, 0, 0.3, 1.5, 0.3))
  }
  b.box('snow', wood, [0, 2.9, 0], [4.4, 0.24, 0.3])
  for (const s of [-1, 1]) b.box('snow', '#9e3030', [s * 0.62, 3.12, 0], [1.5, 0.08, 0.9], [0, 0, -s * 0.42])
  const bell = G.lathe('bell', [[0.02, 0], [0.42, 0], [0.4, 0.06], [0.3, 0.2], [0.24, 0.45], [0.22, 0.62], [0.14, 0.7], [0.02, 0.72]], 14)
  for (const [x, k] of [[-1.05, 0.8], [0, 1], [1.05, 0.8]] as const) {
    b.cyl('snow', PAL.iron, [x, 2.68, 0], 0.03, 0.22, 4)
    b.add('bare', bell, '#d8a83a', [x, 2.6 - 0.72 * k, 0], undefined, k)
    b.sph('bare', '#9a7420', [x, 2.6 - 0.72 * k - 0.04, 0], 0.07 * k, 6)
    b.box('bare', PAL.ribbon, [x, 2.62, 0.18], [0.3, 0.12, 0.05])
  }
  // garland along the beam
  const pts: V3[] = Array.from({ length: 9 }, (_, i) => [-2.0 + i * 0.5, 2.72 - Math.sin((i / 8) * Math.PI) * 0.25, 0.2] as V3)
  b.tube('snow', PAL.greenDark, pts, 0.08, 16, 5)
  for (let i = 1; i < 8; i++) b.bulb(['#ffd27a', '#ff5a4a', '#fff1d6'][i % 3], [pts[i][0], pts[i][1] - 0.1, 0.26], 0.05)
  at(b, [-0.9, 0, 1.9], 0.3, () => giftPile(b, 4, 9))
  at(b, [1.3, 0, 2.4], 1.0, () => giftPile(b, 3, 1))
  for (const x of [-4.6, 4.6]) at(b, [x, 0, -2.4], 0, () => fir(b, x, true), 0.6)
  col(box(-4.6, 1, -2.4, 0.6, 1, 0.6))
  col(box(4.6, 1, -2.4, 0.6, 1, 0.6))
  return { perches: [[2.0, 3.02, 0], [-1.9, 3.02, 0]] }
}

/** inner-plaza scene per gap (gap g spans clock angles 30g..30g+30) */
export const VIGNETTES: ((b: Bake, col: Col, ball: Ball) => VignetteOut)[] = [pond, nutcrackers, firGrove, paddock, playhouse, maze, giftGarden, snowmen, fountain, firePit, snowHill, bells]
