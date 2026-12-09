/**
 * The 12 gateways where each spoke path leaves the clearing, each themed to the land beyond it. Modelled in
 * a local frame: origin on the spoke at the gate, +Z toward the tree, +X clockwise, posts at x = ±4.3
 * (7 m clear between them), at most 8.7 m tall, nothing below 4.7 m over the opening. The 6 o'clock one
 * stays under 1 m (spawn sightline). Each returns its collider boxes (local) and robin perches.
 */
import { G, bandsY, sectorsY, spiralY, type Bake, type V3 } from './kit'
import { PAL, hedge, holly, litBollard, giftPile } from './props'

export type LocalBox = { x: number; y: number; z: number; hx: number; hy: number; hz: number }
export type GateOut = { boxes: LocalBox[]; perches: V3[]; steam?: V3[] }

const PX = 4.3
const post = (hx: number, hy: number, hz = hx): LocalBox[] => [-1, 1].map((s) => ({ x: s * PX, y: hy, z: 0, hx, hy, hz }))
const ellipse = (rx: number, ry: number, y0: number, n = 14): V3[] => Array.from({ length: n + 1 }, (_, i) => {
  const t = (i / n) * Math.PI
  return [Math.cos(t) * rx, y0 + Math.sin(t) * ry, 0] as V3
})

// 1 — Frozen Lake: leaning ice prisms, an icicle-fringed lintel, a pair of skates and a snowflake
function lake(b: Bake): GateOut {
  const ice = '#9fd4e6', deep = '#5fa9c4', frost = '#d8f0f7'
  for (const s of [-1, 1]) {
    b.cyl('ice', frost, [s * PX, 3.0, 0], 0.62, 6.0, 6, [0, 0.3, s * -0.03])
    b.cone('ice', frost, [s * (PX - 0.1), 6.34, 0], 0.62, 0.7, 6, [0, 0.3, s * -0.03])
    b.cyl('ice', ice, [s * 5.0, 2.3, -0.42], 0.44, 4.6, 6, [0.06, 0.9, s * -0.12])
    b.cone('ice', ice, [s * 5.3, 4.85, -0.46], 0.44, 0.6, 6, [0.06, 0.9, s * -0.12])
    b.cyl('ice', deep, [s * 5.05, 1.5, 0.55], 0.36, 3.0, 6, [-0.1, 0.2, s * -0.2])
    b.cone('ice', deep, [s * 5.4, 3.2, 0.73], 0.36, 0.5, 6, [-0.1, 0.2, s * -0.2])
    b.cyl('ice', ice, [s * 3.75, 0.9, 0.5], 0.3, 1.8, 6, [0.1, 0.5, s * 0.15])
    b.box('glow', '#7fe8ff', [s * PX, 3.0, 0.5], [0.08, 4.4, 0.04], undefined, 1.4)
    b.box('glow', '#7fe8ff', [s * (PX + 0.35), 2.2, 0.42], [0.06, 2.6, 0.04], [0, 0, s * 0.08], 1.2)
    // lintel half, tilted to a shallow peak
    b.box('ice', ice, [s * 2.3, 6.12, 0], [4.9, 0.72, 1.1], [0, 0, s * -0.07])
    b.box('ice', frost, [s * 2.3, 6.5, 0], [4.7, 0.12, 0.9], [0, 0, s * -0.07])
    b.sph('snow', PAL.snow, [s * PX, 0.1, 0.2], [1.3, 0.45, 1.0], 9)
  }
  for (let i = 0; i <= 16; i++) {
    const x = -3.8 + i * 0.475
    const bottom = 5.96 - Math.abs(x) * 0.07
    const len = 0.32 + ((i * 37) % 7) * 0.08
    b.cone('ice', i % 2 ? frost : ice, [x, bottom - len / 2, 0.1 * ((i % 3) - 1)], 0.09 + (i % 3) * 0.02, len, 5, [Math.PI, 0, 0])
  }
  // skates hanging by their laces
  for (const s of [-1, 1]) {
    b.cyl('bare', '#f4f1ea', [s * 0.42, 5.68, 0.3], 0.012, 0.56, 3)
    b.box('bare', '#f6f2ec', [s * 0.42, 5.27, 0.3], [0.13, 0.26, 0.3])
    b.box('bare', '#f6f2ec', [s * 0.42, 5.2, 0.42], [0.13, 0.12, 0.18])
    b.box('bare', '#b8c2cc', [s * 0.42, 5.07, 0.33], [0.025, 0.05, 0.42])
  }
  // snowflake
  for (let k = 0; k < 3; k++) {
    b.box('ice', frost, [0, 7.55, 0], [0.16, 1.7, 0.12], [0, 0, (k * Math.PI) / 3])
    for (const e of [-1, 1]) for (const d of [0.55])
      b.box('ice', ice, [Math.sin((k * Math.PI) / 3) * d * -e, 7.55 + Math.cos((k * Math.PI) / 3) * d * e, 0], [0.42, 0.08, 0.08], [0, 0, (k * Math.PI) / 3])
  }
  b.add('glow', G.ico(0), '#9ff4ff', [0, 7.55, 0], undefined, 0.2, 2.6)
  // the outer ice and deep prisms lean out past the post box. An upright box can't follow a lean, so each prism is
  // filled with upright boxes that start at different heights but all stop at one, about 2.5 m over the ground, each
  // inside the drawn prism to within a few cm, with one more box above them. A jump can't reach a top that high, and
  // with no tops lower down the filling has no step to climb by. Near the ground the prisms stick out too far to fill
  // that way, so all but the cw ice one also get short boxes up to 1.2 m (the ccw ice one two, one up its back
  // corner). A player can climb from those onto the boxes' tops, but none is over 3.5 m, too low to jump onto the
  // 6.2 m post tops from. The prisms turn the same way on both sides (not mirrored), so each side has its own boxes.
  const prisms: LocalBox[] = [
    // ccw ice: its short boxes, the filling, the box above it
    { x: -4.86, y: 0.63, z: -0.68, hx: 0.05, hy: 0.57, hz: 0.35 },
    { x: -4.94, y: 0.675, z: -0.72, hx: 0.29, hy: 0.525, hz: 0.18 },
    { x: -5.04, y: 1.825, z: -0.55, hx: 0.25, hy: 0.825, hz: 0.15 },
    { x: -5.02, y: 1.4, z: -0.63, hx: 0.18, hy: 1.25, hz: 0.11 },
    { x: -5.01, y: 2.825, z: -0.31, hx: 0.28, hy: 0.175, hz: 0.27 },
    // ccw deep: its short box, the filling, the box above it
    { x: -4.95, y: 0.685, z: 0.65, hx: 0.14, hy: 0.515, hz: 0.21 },
    { x: -5.25, y: 2.175, z: 0.56, hx: 0.14, hy: 0.475, hz: 0.22 },
    { x: -5.2, y: 1.875, z: 0.59, hx: 0.08, hy: 0.775, hz: 0.2 },
    { x: -5.12, y: 1.575, z: 0.59, hx: 0.06, hy: 1.075, hz: 0.15 },
    { x: -5.26, y: 2.82, z: 0.54, hx: 0.09, hy: 0.17, hz: 0.21 },
    // cw ice: the filling, the box above it
    { x: 5.02, y: 1.845, z: -0.36, hx: 0.26, hy: 0.845, hz: 0.24 },
    { x: 5.0, y: 1.375, z: -0.33, hx: 0.21, hy: 1.315, hz: 0.24 },
    { x: 5.1, y: 3.075, z: -0.41, hx: 0.28, hy: 0.385, hz: 0.27 },
    // cw deep: its short box, the filling, the box above it
    { x: 4.92, y: 0.645, z: 0.78, hx: 0.19, hy: 0.555, hz: 0.09 },
    { x: 5.25, y: 2.095, z: 0.49, hx: 0.12, hy: 0.495, hz: 0.22 },
    { x: 5.17, y: 1.695, z: 0.56, hx: 0.05, hy: 0.895, hz: 0.15 },
    { x: 5.26, y: 2.79, z: 0.51, hx: 0.09, hy: 0.2, hz: 0.14 },
  ]
  return { boxes: [...post(0.75, 3.1, 0.75), ...prisms], perches: [[-2.6, 6.54, 0], [2.4, 6.55, 0]] }
}

// 2 — The Old Mill: stone piers, a timber lychgate roof, a mill wheel, wheat sheaves
function mill(b: Bake): GateOut {
  const stone = '#8c8a86', stone2 = '#77756f', wood = '#8a6440', dark = '#5e4430', straw = '#d8b36a'
  for (const s of [-1, 1]) {
    b.box('snow', stone2, [s * PX, 0.2, 0], [1.65, 0.4, 1.65])
    for (let k = 0; k < 5; k++) b.box('snow', k % 2 ? stone : stone2, [s * PX + (k % 2 ? 0.03 : -0.03), 0.4 + k * 0.92 + 0.46, 0], [1.3 - (k % 2) * 0.06, 0.92, 1.3 - (k % 2) * 0.06])
    b.box('snow', stone2, [s * PX, 5.12, 0], [1.5, 0.2, 1.5])
    // knee brace: from the pier's inner face up to the underside of the beam
    b.box('snow', dark, [s * 3.2, 4.66, 0], [0.18, 1.32, 0.18], [0, 0, s * 0.78])
    // wheat sheaves leaning on the pier
    for (const z of [-0.45, 0.45]) {
      b.push([s * 5.25, 0, z], [z * 0.2, 0, s * 0.18])
      b.cyl('snow', straw, [0, 0.55, 0], 0.22, 1.1, 8, undefined, 1.25)
      b.cyl('snow', '#c49a55', [0, 1.3, 0], 0.32, 0.5, 8, undefined, 1.35)
      b.cyl('bare', PAL.ribbon, [0, 0.95, 0], 0.24, 0.1, 8)
      b.pop()
    }
    // lantern on a bracket
    b.box('snow', PAL.iron, [s * 3.5, 3.9, 0.55], [0.4, 0.05, 0.05])
    b.box('glow', '#ffcf80', [s * 3.32, 3.7, 0.55], [0.18, 0.28, 0.18], undefined, 2.6)
  }
  b.box('snow', wood, [0, 5.42, 0], [10.6, 0.6, 0.75])
  for (const s of [-1, 1]) {
    b.box('snow', '#7a5a44', [0, 6.08, s * 0.5], [10.9, 0.14, 1.3], [s * 0.55, 0, 0])
    b.box('snow', dark, [0, 5.78, s * 0.98], [10.9, 0.18, 0.08])
  }
  b.box('snow', dark, [0, 6.5, 0], [10.9, 0.14, 0.18])
  // the mill wheel standing on the ridge
  b.push([0, 7.42, 0])
  b.tor('snow', wood, [0, 0, 0], 0.8, 0.08, undefined, Math.PI * 2, 5, 20)
  b.tor('snow', wood, [0, 0, 0], 0.52, 0.05, undefined, Math.PI * 2, 4, 16)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    b.box('snow', dark, [Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0], [0.84, 0.07, 0.06], [0, 0, a])
    b.box('snow', wood, [Math.cos(a) * 0.92, Math.sin(a) * 0.92, 0], [0.12, 0.3, 0.3], [0, 0, a])
  }
  b.cyl('snow', PAL.iron, [0, 0, 0], 0.12, 0.3, 8, [Math.PI / 2, 0, 0])
  b.pop()
  b.box('snow', dark, [0, 6.75, 0], [0.18, 0.5, 0.18])
  for (let i = 0; i < 14; i++) b.bulb(i % 3 ? '#ffd27a' : '#ff8a4a', [-3.3 + i * 0.508, 5.08 - Math.sin((i / 13) * Math.PI) * 0.18, 0.42], 0.06)
  return { boxes: post(0.82, 2.6, 0.82), perches: [[-1.8, 6.57, 0], [2.6, 6.57, 0]] }
}

// 3 — Ski Lodge: timber posts, a broad alpine roof, crossed skis, red and blue piste flags
function ski(b: Bake): GateOut {
  const wood = '#7a4a2c', green = '#2f6b4a'
  for (const s of [-1, 1]) {
    b.box('snow', wood, [s * PX, 2.6, 0], [0.7, 5.2, 0.7])
    b.box('snow', '#5c3820', [s * PX, 0.25, 0], [0.9, 0.5, 0.9])
    b.box('snow', wood, [s * 3.52, 4.75, 0], [0.22, 1.25, 0.22], [0, 0, s * 0.76])
    // carved heart cut-out panels
    b.box('snow', green, [s * PX, 3.2, 0.36], [0.5, 0.9, 0.04])
    b.box('bare', '#d63a3a', [s * PX, 3.2, 0.39], [0.18, 0.18, 0.02], [0, 0, Math.PI / 4])
    // piste flags
    const flag = s < 0 ? '#d63a3a' : '#2a6fd6'
    for (const z of [0.9, -0.9]) {
      b.cyl('snow', '#e8e8ee', [s * 6.2, 1.3, z], 0.035, 2.6, 5)
      b.box('bare', flag, [s * 6.2 + s * 0.32, 2.3, z], [0.6, 0.42, 0.02])
    }
    // orange safety net panel
    b.box('bare', '#ff7a1a', [s * 7.2, 0.65, 0], [1.6, 0.9, 0.04])
    for (const x of [6.4, 8.0]) b.cyl('snow', '#e8e8ee', [s * x, 0.6, 0], 0.03, 1.2, 4)
    b.box('glow', '#ffcf80', [s * PX, 4.5, 0.42], [0.2, 0.3, 0.12], undefined, 2.6)
  }
  b.box('snow', wood, [0, 5.42, 0], [10.2, 0.45, 0.6])
  for (const s of [-1, 1]) {
    b.box('snow', '#6a4028', [0, 5.95, s * 0.82], [11.4, 0.16, 1.85], [s * 0.42, 0, 0])
    b.box('snow', green, [0, 5.56, s * 1.63], [11.4, 0.24, 0.07], [s * 0.42, 0, 0])
  }
  // crossed skis
  for (const [s, c] of [[-1, '#d63a3a'], [1, '#2a6fd6']] as const) {
    b.push([0, 7.25, 0.15], [0, 0, s * 0.42])
    b.box('bare', c, [0, 0, 0], [0.17, 2.9, 0.05])
    b.box('bare', c, [0, 1.5, 0.08], [0.17, 0.3, 0.05], [0.5, 0, 0])
    b.box('bare', '#f4f4f6', [0, -0.1, 0], [0.18, 0.5, 0.06])
    b.pop()
  }
  for (const s of [-1, 1]) b.cyl('snow', '#c8ccd4', [s * 0.25, 7.2, -0.1], 0.025, 2.3, 4, [0, 0, s * -0.2])
  for (let i = 0; i < 18; i++) {
    const x = -5.3 + i * 0.62
    b.bulb(['#ff5a4a', '#ffd27a', '#6ab0ff'][i % 3], [x, 5.42, 1.62], 0.06)
  }
  return { boxes: post(0.5, 2.6, 0.5), perches: [[-3.0, 6.4, 0], [3.4, 6.4, 0]] }
}

// 4 — Cozy Library: stone pedestals, a wrought-iron arch, amber lanterns and an open stone book
function library(b: Bake): GateOut {
  const iron = '#2e2e36', stone = '#8a8a80', page = '#e9dcc0'
  for (const s of [-1, 1]) {
    b.box('snow', stone, [s * PX, 0.6, 0], [1.3, 1.2, 1.3])
    b.box('snow', '#9a9a8e', [s * PX, 1.27, 0], [1.45, 0.15, 1.45])
    for (const dx of [-0.28, 0, 0.28]) b.box('snow', iron, [s * PX + dx, 3.3, 0], [0.1, 3.9, 0.1])
    for (const y of [1.9, 3.3, 4.7]) b.tor('snow', iron, [s * PX, y, 0], 0.22, 0.035, undefined, Math.PI * 2, 4, 12)
    b.box('glow', '#ffb347', [s * PX, 1.62, 0.5], [0.2, 0.3, 0.2], undefined, 2.4)
    b.cone('snow', iron, [s * PX, 1.86, 0.5], 0.2, 0.16, 4, [0, Math.PI / 4, 0])
    // ivy
    for (let i = 0; i < 6; i++) b.sph('snow', '#3d6b4f', [s * PX + Math.sin(i * 2.1) * 0.3, 1.6 + i * 0.6, 0.12 * Math.cos(i)], 0.13, 5)
    // hanging amber lantern
    const x = s * 2.6
    b.cyl('snow', iron, [x, 6.55, 0], 0.012, 0.75, 3)
    b.box('snow', iron, [x, 6.12, 0], [0.32, 0.05, 0.32])
    b.box('glow', '#ffb347', [x, 5.92, 0], [0.24, 0.34, 0.24], undefined, 2.8)
    b.cone('snow', iron, [x, 6.2, 0], 0.24, 0.18, 4, [0, Math.PI / 4, 0])
  }
  b.tube('snow', iron, ellipse(PX, 2.1, 5.25), 0.09, 30, 5)
  b.tube('snow', iron, ellipse(3.92, 1.72, 5.25), 0.05, 26, 4)
  for (let i = 1; i < 10; i++) {
    const t = (i / 10) * Math.PI
    b.tor('snow', iron, [Math.cos(t) * 4.1, 5.25 + Math.sin(t) * 1.92, 0], 0.13, 0.025, undefined, Math.PI * 2, 3, 10)
  }
  for (let i = 0; i < 12; i++) {
    const t = ((i + 0.5) / 12) * Math.PI
    b.bulb('#ffc070', [Math.cos(t) * PX, 5.25 + Math.sin(t) * 2.1 + 0.12, 0.1], 0.065)
  }
  // the open stone book standing on the apex
  b.push([0, 7.42, 0])
  b.box('snow', stone, [0, 0.1, 0], [0.5, 0.2, 0.5])
  for (const s of [-1, 1]) {
    b.box('snow', '#7a7466', [s * 0.5, 0.62, -0.02], [1.0, 0.95, 0.12], [0.12, s * -0.32, 0])
    b.box('bare', page, [s * 0.47, 0.64, 0.05], [0.92, 0.86, 0.06], [0.12, s * -0.32, 0])
    for (let k = 0; k < 4; k++) b.box('bare', '#a89c84', [s * 0.47, 0.84 - k * 0.14, 0.09], [0.6, 0.03, 0.01], [0.12, s * -0.32, 0])
  }
  b.pop()
  return { boxes: post(0.7, 1.9, 0.7), perches: [[0.5, 8.51, 0.04], [3.0, 6.84, 0]] }
}

// 5 — Train Station: lattice girder columns, a station clock, a semaphore signal and a crossing sign
function station(b: Bake): GateOut {
  const steel = '#7d828c', rust = '#9a4b2e'
  for (const s of [-1, 1]) {
    for (const [dx, dz] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) b.box('snow', steel, [s * PX + dx, 2.95, dz], [0.12, 5.9, 0.12])
    for (let k = 0; k < 3; k++) {
      const y = 1.0 + k * 1.95
      for (const z of [-0.36, 0.36]) b.box('snow', rust, [s * PX, y, z], [0.06, 2.0, 0.06], [0, 0, (k % 2 ? 1 : -1) * 0.34])
      for (const x of [-0.36, 0.36]) b.box('snow', rust, [s * PX + x, y, 0], [0.06, 2.0, 0.06], [(k % 2 ? 1 : -1) * 0.34, 0, 0])
    }
    b.box('snow', '#4a4d55', [s * PX, 0.2, 0], [1.1, 0.4, 1.1])
  }
  for (const y of [5.35, 6.15]) for (const z of [-0.3, 0.3]) b.box('snow', steel, [0, y, z], [10.4, 0.14, 0.12])
  for (let i = 0; i <= 11; i++) {
    const x = -4.95 + i * 0.9
    for (const z of [-0.3, 0.3]) {
      b.box('snow', rust, [x, 5.75, z], [0.06, 0.8, 0.06])
      if (i < 11) b.box('snow', steel, [x + 0.45, 5.75, z], [0.05, 1.05, 0.05], [0, 0, i % 2 ? 0.75 : -0.75])
    }
  }
  // station clock on top
  b.box('snow', steel, [0, 6.5, 0], [0.3, 0.6, 0.3])
  b.cyl('snow', '#2b2b30', [0, 7.25, 0], 0.68, 0.22, 16, [Math.PI / 2, 0, 0])
  for (const z of [0.12, -0.12]) {
    b.cyl('bare', '#f4ecd6', [0, 7.25, z], 0.58, 0.02, 16, [Math.PI / 2, 0, 0])
    b.box('bare', '#1d1d22', [0.12, 7.32, z * 1.15], [0.04, 0.4, 0.01], [0, 0, -0.6])
    b.box('bare', '#1d1d22', [-0.08, 7.25, z * 1.15], [0.03, 0.5, 0.01], [0, 0, 1.2])
  }
  b.sph('snow', PAL.brass, [0, 8.0, 0], 0.12, 6)
  // semaphore signal
  b.cyl('snow', '#4a4d55', [-6.1, 4.0, 0.6], 0.08, 8.0, 6)
  b.box('bare', '#c0302a', [-5.55, 7.55, 0.66], [1.15, 0.2, 0.05], [0, 0, 0.35])
  b.box('bare', '#f4f1ea', [-5.25, 7.66, 0.69], [0.2, 0.21, 0.02], [0, 0, 0.35])
  b.box('snow', '#2b2b30', [-6.1, 7.05, 0.72], [0.36, 0.7, 0.18])
  b.sph('glow', '#ff4030', [-6.1, 7.22, 0.82], 0.1, 8, undefined, 3)
  b.sph('glow', '#40ff70', [-6.1, 6.9, 0.82], 0.1, 8, undefined, 2.4)
  b.cone('snow', '#2b2b30', [-6.1, 8.14, 0.6], 0.12, 0.25, 6)
  // railway crossing sign
  b.cyl('snow', '#f4f1ea', [6.1, 1.6, 0.6], 0.06, 3.2, 6)
  for (const r of [0.62, -0.62]) {
    b.box('bare', '#c0302a', [6.1, 2.95, 0.66], [1.5, 0.26, 0.03], [0, 0, r])
    b.box('bare', '#f4f1ea', [6.1, 2.95, 0.69], [1.4, 0.18, 0.02], [0, 0, r])
  }
  for (let i = 0; i < 16; i++) b.bulb(i % 2 ? '#ffd27a' : '#ff5a4a', [-4.9 + i * 0.653, 5.18, 0.38], 0.06)
  return { boxes: post(0.55, 3.0, 0.55), perches: [[-3.2, 6.22, 0.3], [1.6, 6.22, 0.3]] }
}

// 6 — Hollyberry village (spawn sightline: under 1 m): holly hedges, lit bollards, presents
function spawn(b: Bake): GateOut {
  for (const s of [-1, 1]) {
    b.push([s * 6.0, 0, 0])
    hedge(b, 4.6)
    b.pop()
    for (const z of [-0.65, 0.65]) {
      b.push([s * 3.25, 0, z])
      litBollard(b)
      b.pop()
    }
    b.push([s * 8.9, 0, 0.3])
    holly(b, 0.95)
    b.pop()
    b.push([s * 6.2, 0, 1.45], s * 0.4)
    giftPile(b, 3, s > 0 ? 3 : 7)
    b.pop()
  }
  // the lit bollards stand only 0.72-0.77 m over the ground here, under the 0.8 m line, so they stay walk-through
  return { boxes: [-1, 1].map((s) => ({ x: s * 6.0, y: 0.42, z: 0, hx: 2.3, hy: 0.42, hz: 0.45 })), perches: [] }
}

// 7 — Hot Springs: a red torii with upswept black kasagi, stone lanterns, steam
function springs(b: Bake): GateOut {
  const red = '#b8322a', black = '#2b2d33', stone = '#9a958c'
  for (const s of [-1, 1]) {
    b.cyl('snow', red, [s * PX, 3.1, 0], 0.42, 6.2, 12, undefined, 0.88)
    b.cyl('snow', black, [s * PX, 0.3, 0], 0.52, 0.6, 12)
    // stone lantern (toro)
    b.push([s * 6.7, 0, 1.3])
    b.box('snow', stone, [0, 0.12, 0], [0.85, 0.24, 0.85])
    b.cyl('snow', stone, [0, 0.7, 0], 0.15, 0.95, 8)
    b.box('snow', stone, [0, 1.25, 0], [0.72, 0.15, 0.72])
    b.box('snow', stone, [0, 1.55, 0], [0.52, 0.45, 0.52])
    b.box('glow', '#ffb060', [0, 1.55, 0], [0.3, 0.26, 0.56], undefined, 2.6)
    b.box('glow', '#ffb060', [0, 1.55, 0], [0.56, 0.26, 0.3], undefined, 2.6)
    b.cone('snow', stone, [0, 1.98, 0], 0.62, 0.42, 4, [0, Math.PI / 4, 0])
    b.sph('snow', stone, [0, 2.28, 0], 0.1, 6)
    b.pop()
    // warm stones by the base
    b.sph('snow', '#3a3d45', [s * 5.4, 0.15, -0.6], [0.5, 0.3, 0.4], 7)
  }
  b.box('snow', red, [0, 5.05, 0], [10.2, 0.42, 0.36])
  b.box('snow', red, [0, 5.72, 0], [0.42, 0.95, 0.3])
  b.box('snow', black, [0, 5.72, 0.18], [0.85, 0.75, 0.08])
  b.box('bare', '#d9a520', [0, 5.72, 0.23], [0.66, 0.56, 0.02])
  b.box('snow', red, [0, 6.42, 0], [11.4, 0.4, 0.5])
  b.box('snow', black, [0, 6.86, 0], [8.4, 0.46, 0.72])
  for (const s of [-1, 1]) b.box('snow', black, [s * 5.1, 6.98, 0], [2.4, 0.46, 0.72], [0, 0, s * 0.13])
  return {
    boxes: [...post(0.48, 3.1, 0.48), ...[-1, 1].map((s) => ({ x: s * 6.7, y: 1.1, z: 1.3, hx: 0.42, hy: 1.1, hz: 0.42 }))],
    perches: [[-2.4, 7.1, 0], [1.5, 7.1, 0]],
    steam: [[-5.4, 0.4, -0.6], [5.4, 0.4, -0.6], [-6.7, 2.4, 1.3], [6.7, 2.4, 1.3]],
  }
}

// 8 — Lighthouse: two striped mini lighthouses, a rope with buoys and pennants, a ship's wheel
function lighthouse(b: Bake): GateOut {
  const wood = '#8f7f6c', rope = '#b8a27a'
  for (const s of [-1, 1]) {
    const x = s * 4.4
    b.add('snow', G.cyl(14, 0.69, false, 7), bandsY('#c0392b', '#f4f1ea', 1 / 7, 0.5), [x, 2.8, 0], undefined, [0.8, 5.6, 0.8])
    b.cyl('snow', '#2b2d33', [x, 5.66, 0], 0.78, 0.12, 14)
    b.tor('snow', '#2b2d33', [x, 5.95, 0], 0.74, 0.03, [Math.PI / 2, 0, 0], Math.PI * 2, 3, 18)
    b.cyl('glow', '#fff3c4', [x, 6.06, 0], 0.4, 0.6, 10, undefined, 1, 2.8)
    b.cone('snow', '#c0392b', [x, 6.66, 0], 0.56, 0.6, 12)
    b.sph('snow', PAL.brass, [x, 7.02, 0], 0.08, 6)
    b.add('bare', G.torus(0.32, 0.09, Math.PI * 2, 5, 16), sectorsY('#e03a2a', '#f4f1ea', 8), [x, 2.4, 0.66])
    b.box('snow', '#3a3a40', [x, 3.4, 0.62], [0.36, 0.5, 0.06])
    b.box('glow', '#ffd27a', [x, 3.4, 0.66], [0.22, 0.32, 0.04], undefined, 2.4)
  }
  b.box('snow', wood, [0, 6.2, 0], [8.0, 0.34, 0.34])
  // rope swag with buoys and signal pennants
  const sw: V3[] = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12
    return [-3.75 + 7.5 * t, 5.75 - Math.sin(t * Math.PI) * 0.38, 0.32] as V3
  })
  b.tube('snow', rope, sw, 0.055, 24, 5)
  const flags = ['#d63a3a', '#f4f1ea', '#2a6fd6', '#f0c040', '#3c9a5a']
  for (let i = 1; i < 12; i++) {
    const p = sw[i]
    if (i % 3 === 0) {
      b.cyl('snow', rope, [p[0], p[1] - 0.12, p[2]], 0.012, 0.22, 3)
      b.sph('bare', i === 6 ? '#f08a24' : '#e03a2a', [p[0], p[1] - 0.34, p[2]], [0.17, 0.2, 0.17], 8)
      b.box('bare', '#f4f1ea', [p[0], p[1] - 0.34, p[2]], [0.35, 0.06, 0.35])
    } else b.box('bare', flags[i % 5], [p[0], p[1] - 0.22, p[2] + 0.02], [0.3, 0.3, 0.02], [0, 0, Math.PI / 4])
  }
  // ship's wheel
  b.push([0, 7.25, 0.05])
  b.tor('snow', wood, [0, 0, 0], 0.7, 0.07, undefined, Math.PI * 2, 5, 20)
  b.tor('snow', wood, [0, 0, 0], 0.2, 0.06, undefined, Math.PI * 2, 4, 12)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    b.box('snow', wood, [Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0], [0.5, 0.06, 0.06], [0, 0, a])
    b.cyl('snow', '#7a6a58', [Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0], 0.045, 0.32, 6, [0, 0, a - Math.PI / 2])
  }
  b.cyl('snow', PAL.brass, [0, 0, 0], 0.1, 0.18, 8, [Math.PI / 2, 0, 0])
  b.pop()
  b.box('snow', wood, [0, 6.42, 0], [0.22, 0.25, 0.22])
  // the towers stand at x = ±4.4, not on the shared post line, and taper from 0.8 to 0.55
  return { boxes: [-1, 1].map((s) => ({ x: s * 4.4, y: 3.0, z: 0, hx: 0.6, hy: 3.0, hz: 0.6 })), perches: [[-4.4, 7.12, 0], [2.4, 6.4, 0]] }
}

// 9 — Observatory: indigo obelisks with brass bands and star glows, a brass arch, an armillary sphere
function observatory(b: Bake): GateOut {
  const indigo = '#3b3a6b', brass = '#c9a23a'
  for (const s of [-1, 1]) {
    const x = s * PX
    b.add('snow', G.cyl(4, 0.66), indigo, [x, 2.7, 0], [0, Math.PI / 4, 0], [0.82, 5.4, 0.82])
    for (const y of [0.35, 2.9, 5.0]) b.add('snow', G.cyl(4, 1), brass, [x, y, 0], [0, Math.PI / 4, 0], [0.9 - y * 0.06, 0.14, 0.9 - y * 0.06])
    b.add('snow', G.cone(4), brass, [x, 5.66, 0], [0, Math.PI / 4, 0], [0.6, 0.55, 0.6])
    // a constellation on each pillar face
    const pts: [number, number][] = [[-0.1, 1.2], [0.12, 1.65], [-0.05, 2.15], [0.15, 3.5], [-0.12, 3.95], [0.05, 4.4]]
    for (const [dx, y] of pts) b.add('glow', G.oct(), s < 0 ? '#8ff3ff' : '#c9a0ff', [x + dx, y, 0.52 - y * 0.035], undefined, 0.07, 2.6)
    b.box('bare', '#cbbcf2', [x, 1.9, 0.46], [0.02, 0.9, 0.01], [0, 0, 0.35])
  }
  b.tube('snow', brass, ellipse(PX, 2.0, 5.4), 0.1, 30, 6)
  b.tube('snow', brass, ellipse(3.96, 1.68, 5.4), 0.045, 26, 4)
  for (let i = 1; i < 9; i++) {
    const t = (i / 9) * Math.PI
    b.add('glow', G.star(5, 0.45, 0.06), i % 2 ? '#8ff3ff' : '#c9a0ff', [Math.cos(t) * 4.15, 5.4 + Math.sin(t) * 1.85, 0], undefined, 0.15, 2.4)
  }
  // armillary sphere
  b.push([0, 7.95, 0])
  b.tor('snow', brass, [0, 0, 0], 0.62, 0.035, undefined, Math.PI * 2, 4, 22)
  b.tor('snow', brass, [0, 0, 0], 0.62, 0.035, [0, Math.PI / 2, 0], Math.PI * 2, 4, 22)
  b.tor('snow', brass, [0, 0, 0], 0.58, 0.05, [Math.PI / 2 + 0.4, 0, 0], Math.PI * 2, 4, 22)
  b.cyl('snow', brass, [0, 0, 0], 0.02, 1.5, 4, [0, 0, 0.4])
  b.add('glow', G.star(5, 0.42, 0.12), '#8ff3ff', [0, 0, 0], undefined, 0.3, 3)
  b.pop()
  b.cyl('snow', brass, [0, 7.35, 0], 0.08, 0.3, 6)
  return { boxes: post(0.62, 2.8, 0.62), perches: [[-4.3, 5.95, 0], [4.3, 5.95, 0]] }
}

// 10 — Gingerbread Bakery: giant candy canes, a frosting arch with a gingerbread man, gumdrops
function bakery(b: Bake): GateOut {
  const red = '#e8344e', white = '#fffaf5', ginger = '#b9773f', icing = '#fffaf5'
  const stripe = (x: number, y: number) => (Math.floor((y * 1.0 + Math.abs(x) * 0.8 + 100) / 0.32) % 2 ? red : white)
  for (const s of [-1, 1]) {
    const x = s * PX
    b.add('bare', G.cyl(12, 1, false, 30), spiralY(red, white, 0.07, 1), [x, 2.9, 0], undefined, [0.34, 5.8, 0.34])
    const hook: V3[] = Array.from({ length: 10 }, (_, i) => {
      const t = (i / 9) * Math.PI
      return [s * (PX - 1.2 + Math.cos(t) * 1.2), 5.75 + Math.sin(t) * 1.2, 0] as V3
    })
    hook.push([s * (PX - 2.4), 5.35, 0])
    b.tube('bare', stripe, hook, 0.34, 22, 10)
    b.add('bare', G.cyl(12), sectorsY('#ffb3cf', '#b8f0d8', 12), [x, 0.22, 0], undefined, [0.62, 0.44, 0.62])
    // gumdrops round the outer side of each cane (the opening stays 6 m+ clear)
    const gd = ['#ff8fb8', '#9fe8c8', '#ffe27a', '#d9b8ff', '#ff6a7a']
    const spots: [number, number][] = [[0.95, 0.45], [1.25, -0.35], [0.55, -0.95], [-0.3, 1.05], [0.2, 1.4]]
    spots.forEach(([dx, dz], i) => {
      const k = s > 0 ? i : 4 - i
      b.dome('bare', gd[k], [x + s * dx, 0, dz], [0.32 + (i % 3) * 0.1, 0.42 + (i % 2) * 0.12, 0.32 + (i % 3) * 0.1], 10)
    })
  }
  // frosting arch between the hook tops
  const arch: V3[] = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10
    return [-3.1 + 6.2 * t, 6.95 + Math.sin(t * Math.PI) * 0.35, 0] as V3
  })
  b.tube('bare', '#ffb3cf', arch, 0.2, 20, 8)
  for (let i = 0; i < 11; i++) b.sph('bare', ['#8fd3ff', '#ffe27a', '#b8f0d8', '#ff6a7a'][i % 4], [arch[i][0], arch[i][1] + 0.2, 0.08 * ((i % 3) - 1)], 0.06, 5)
  // the gingerbread man standing on the arch
  b.push([0, 7.32, 0], 0, 1)
  b.sph('bare', ginger, [0, 1.12, 0], [0.28, 0.28, 0.12], 10)
  b.sph('bare', ginger, [0, 0.62, 0], [0.3, 0.36, 0.13], 10)
  for (const s of [-1, 1]) {
    b.cyl('bare', ginger, [s * 0.36, 0.78, 0], 0.11, 0.5, 8, [0, 0, s * 1.05])
    b.cyl('bare', ginger, [s * 0.15, 0.2, 0], 0.12, 0.5, 8, [0, 0, s * 0.3])
    b.sph('bare', icing, [s * 0.1, 1.17, 0.11], 0.035, 5)
    b.tor('bare', icing, [s * 0.52, 0.86, 0.04], 0.07, 0.015, [0, 0, s * 1.05], Math.PI * 2, 3, 8)
  }
  for (const y of [0.78, 0.6, 0.42]) b.sph('bare', ['#e8344e', '#9fe8c8', '#ffe27a'][Math.round(y * 10) % 3], [0, y, 0.13], 0.045, 5)
  b.tor('bare', icing, [0, 1.06, 0.1], 0.1, 0.015, [0, 0, Math.PI], Math.PI, 3, 8)
  b.pop()
  for (let i = 0; i < 10; i++) {
    const t = (i + 0.5) / 10
    b.bulb(['#ffc6f0', '#b8f0d8', '#ffe27a'][i % 3], [-3.1 + 6.2 * t, 6.95 + Math.sin(t * Math.PI) * 0.35 - 0.24, 0.12], 0.06)
  }
  return { boxes: post(0.45, 2.9, 0.45), perches: [[-3.1, 7.3, 0], [3.1, 7.3, 0]] }
}

// 11 — Ice Castle: hexagonal crystal clusters, a silver lintel with icicles, a crown, royal banners
function castle(b: Bake): GateOut {
  const c1 = '#a8e6ff', c2 = '#8fd0ec', c3 = '#3f8fc6', silver = '#c8d4e0', royal = '#2a4ea8'
  for (const s of [-1, 1]) {
    const x = s * PX
    b.cyl('ice', c2, [x, 2.8, 0], 0.56, 5.6, 6)
    b.cone('ice', c1, [x, 6.2, 0], 0.56, 1.2, 6)
    b.cyl('ice', c1, [x + s * 0.72, 2.0, 0.25], 0.38, 4.0, 6, [0.1, 0.3, s * -0.16])
    b.cone('ice', c1, [x + s * 1.05, 4.38, 0.45], 0.38, 0.8, 6, [0.1, 0.3, s * -0.16])
    b.cyl('ice', c3, [x + s * 0.55, 1.3, -0.55], 0.3, 2.6, 6, [-0.25, 0.6, s * -0.3])
    b.cone('ice', c3, [x + s * 0.95, 2.82, -0.95], 0.3, 0.6, 6, [-0.25, 0.6, s * -0.3])
    b.cyl('ice', c1, [x - s * 0.62, 0.7, 0.4], 0.24, 1.4, 6, [0.3, 0, s * 0.3])
    b.box('glow', '#a8f0ff', [x, 3.2, 0.48], [0.06, 4.0, 0.04], undefined, 1.5)
    // banner on a silver pole
    b.cyl('snow', silver, [s * 6.5, 2.4, 0.6], 0.05, 4.8, 6)
    b.sph('snow', silver, [s * 6.5, 4.86, 0.6], 0.1, 6)
    b.box('snow', silver, [s * 6.5 - s * 0.45, 4.55, 0.6], [0.9, 0.05, 0.05])
    b.box('bare', royal, [s * 6.5 - s * 0.45, 3.65, 0.6], [0.8, 1.7, 0.03])
    b.box('bare', silver, [s * 6.5 - s * 0.45, 2.78, 0.6], [0.8, 0.08, 0.035])
    b.add('bare', G.star(5, 0.45, 0.04), silver, [s * 6.5 - s * 0.45, 3.85, 0.63], undefined, 0.22)
  }
  b.box('snow', silver, [0, 5.55, 0], [9.6, 0.5, 0.6])
  b.box('snow', '#e2eaf2', [0, 5.86, 0], [9.8, 0.12, 0.7])
  for (let i = 0; i <= 14; i++) {
    const x = -3.5 + i * 0.5
    const len = 0.3 + ((i * 29) % 5) * 0.09
    b.cone('ice', i % 2 ? c1 : c2, [x, 5.3 - len / 2, 0], 0.08, len, 5, [Math.PI, 0, 0])
  }
  // crown
  b.push([0, 5.92, 0])
  b.cyl('snow', '#dde4ee', [0, 0.25, 0], 0.72, 0.5, 14, undefined, 1.06)
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2
    b.cone('snow', '#dde4ee', [Math.cos(a) * 0.7, 0.78, Math.sin(a) * 0.7], 0.15, 0.62, 5)
    b.add('glow', G.oct(), '#6ac8ff', [Math.cos(a) * 0.72, 1.12, Math.sin(a) * 0.72], undefined, 0.08, 2.4)
    b.add('glow', G.oct(), k % 2 ? '#6ac8ff' : '#b48cff', [Math.cos(a + 0.45) * 0.77, 0.28, Math.sin(a + 0.45) * 0.77], undefined, 0.07, 2.2)
  }
  b.sph('snow', '#dde4ee', [0, 0.95, 0], 0.32, 10)
  b.box('snow', '#dde4ee', [0, 1.45, 0], [0.08, 0.5, 0.08])
  b.box('snow', '#dde4ee', [0, 1.5, 0], [0.3, 0.08, 0.08])
  b.pop()
  // the outer crystal and the dark back crystal lean out past the post box. An upright box can't follow a lean, so the
  // outer crystal is filled with upright boxes that start at different heights but all stop at one, about 2.5 m over
  // the ground, each inside the drawn crystal to within a few cm, with one more box above them that stops at 3.05 m,
  // too low to jump onto the 5.6 m post tops from. A jump can't reach the filling's top, and with no tops lower down
  // there's no step to climb by. The back crystal leans too far to fill all the way down, so its boxes start 1.6-1.8 m
  // up and stop at about 2.5 m: on the cw side that top is out of a jump's reach, and on the ccw side the box is tucked
  // into the post's corner, which keeps a player off it. Lower down the back crystal stands out about 0.2 m past the
  // post at most and is left open, as a box there would leave a ledge to climb from. The crystals turn the same way
  // on both sides (not mirrored), so each side has its own boxes.
  const lean: LocalBox[] = [
    // ccw outer: the filling, the box above it
    { x: -5.17, y: 2.23, z: 0.25, hx: 0.1, hy: 0.53, hz: 0.24 },
    { x: -5.14, y: 1.93, z: 0.18, hx: 0.05, hy: 0.83, hz: 0.18 },
    { x: -5.07, y: 1.63, z: 0.08, hx: 0.06, hy: 1.13, hz: 0.06 },
    { x: -5.18, y: 2.905, z: 0.41, hx: 0.25, hy: 0.145, hz: 0.25 },
    // ccw back
    { x: -5.08, y: 2.15, z: -0.6, hx: 0.14, hy: 0.4, hz: 0.15 },
    // cw outer: the filling, the box above it
    { x: 5.06, y: 2.065, z: 0.23, hx: 0.21, hy: 0.465, hz: 0.2 },
    { x: 5.01, y: 1.665, z: 0.19, hx: 0.15, hy: 0.865, hz: 0.17 },
    { x: 5.18, y: 2.79, z: 0.26, hx: 0.19, hy: 0.26, hz: 0.27 },
    // cw back
    { x: 5.06, y: 2.16, z: -0.93, hx: 0.11, hy: 0.36, hz: 0.06 },
    { x: 5.06, y: 2.06, z: -0.9, hx: 0.05, hy: 0.46, hz: 0.11 },
  ]
  return { boxes: [...post(0.75, 2.8, 0.7), ...lean], perches: [[-2.8, 5.92, 0], [3.4, 5.92, 0]] }
}

// 12 — Mount Rushmore: stacked granite blocks, a trilithon lintel, crossed pickaxes, ochre pennants
function rushmore(b: Bake): GateOut {
  const g1 = '#b49a8c', g2 = '#a08a7e', g3 = '#8e7a72', ochre = '#c9a066', iron = '#4a4a50', wood = '#7a5a3e'
  const blocks: [number, number, number][] = [[1.75, 1.3, 1.65], [1.55, 1.25, 1.5], [1.65, 1.3, 1.55], [1.45, 1.2, 1.4]]
  for (const s of [-1, 1]) {
    let y = 0
    blocks.forEach(([w, h, d], k) => {
      b.box('snow', [g1, g2, g3, g2][k], [s * PX + (k % 2 ? 0.06 : -0.05) * s, y + h / 2, (k % 2 ? 0.05 : -0.04)], [w, h, d], [0, (k % 2 ? 0.06 : -0.05), 0])
      y += h
    })
    // pennant
    b.cyl('snow', wood, [s * 6.6, 2.2, 0.5], 0.05, 4.4, 6)
    b.add('bare', G.cone(3), ochre, [s * 6.6 + s * 0.55, 4.0, 0.5], [0, 0, s * -Math.PI / 2], [0.32, 1.1, 0.04])
    // rubble
    for (let i = 0; i < 4; i++) b.add('snow', G.dodec(), [g2, g3][i % 2], [s * (5.3 + (i % 2) * 0.5), 0.15, -0.8 + i * 0.5], [i, i * 2, 0], 0.22 + (i % 3) * 0.07)
  }
  b.box('snow', g1, [0, 5.6, 0], [11.0, 1.0, 1.7])
  b.box('snow', g2, [0, 6.16, 0], [10.6, 0.14, 1.5])
  // crossed pickaxes
  for (const s of [-1, 1]) {
    b.push([0, 7.12, 0.25], [0, 0, s * 0.62])
    b.box('snow', wood, [0, 0, 0], [0.13, 2.3, 0.13])
    b.push([0, 1.1, 0])
    b.box('snow', iron, [0, 0, 0], [1.05, 0.16, 0.15])
    b.cone('snow', iron, [0.62, 0, 0], 0.08, 0.3, 5, [0, 0, -Math.PI / 2])
    b.cone('snow', iron, [-0.62, 0, 0], 0.08, 0.3, 5, [0, 0, Math.PI / 2])
    b.pop()
    b.pop()
  }
  // lantern on the lintel face
  b.box('glow', '#ffc070', [0, 5.6, 0.88], [0.32, 0.4, 0.04], undefined, 2.4)
  b.box('snow', iron, [0, 5.84, 0.88], [0.4, 0.06, 0.08])
  // a little ore cart at the clockwise post
  b.push([6.1, 0, 1.5], 0.3)
  b.box('snow', '#5a4a40', [0, 0.62, 0], [1.1, 0.55, 0.7])
  for (const [x, z] of [[-0.35, 0.36], [0.35, 0.36], [-0.35, -0.36], [0.35, -0.36]]) b.cyl('snow', iron, [x, 0.2, z], 0.18, 0.06, 10, [Math.PI / 2, 0, 0])
  for (let i = 0; i < 5; i++) b.add('snow', G.dodec(), '#6a6670', [(i % 3) * 0.3 - 0.3, 0.98, (i % 2) * 0.2 - 0.1], [i, i, 0], 0.2)
  b.pop()
  return { boxes: [...post(0.85, 2.6, 0.8), { x: 6.1, y: 0.55, z: 1.5, hx: 0.6, hy: 0.55, hz: 0.45 }], perches: [[-3.0, 6.23, 0], [2.0, 6.23, 0]] }
}

/** gateway builders per clock hour */
export const GATEWAYS: Record<number, (b: Bake) => GateOut> = {
  1: lake, 2: mill, 3: ski, 4: library, 5: station, 6: spawn, 7: springs, 8: lighthouse, 9: observatory, 10: bakery, 11: castle, 12: rushmore,
}
