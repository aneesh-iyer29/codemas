/**
 * The Christmas market: timber stalls with striped awnings and wares, the carousel, the cocoa cart, Santa's
 * sleigh, the North Pole post booth, the giant gift tower and the little toy-train station. All modelled in
 * local frames (+Z = front, toward the tree), y = 0 on the ground.
 */
import { G, sectorsY, type Bake, type Col, type V3 } from './kit'
import type { LocalBox } from './gateways'
import { BULB_COLS, PAL, WRAP_COLS, RIBBON_COLS, barrel, bench, crate, wreath } from './props'

export type StallKind = 'ornaments' | 'gingerbread' | 'cocoa' | 'candles' | 'toys' | 'wreaths' | 'scarves' | 'chestnuts' | 'stars' | 'carving' | 'sweets'
export type StallOut = { box: LocalBox; perches: V3[]; steam: V3[]; sign: V3 }

const ROOFS = ['#a8343a', '#2f6b45', '#7a4e30']
const mixRoof = ['#8a2a30', '#24573a', '#633e26']
const pickc = (a: Col[], i: number) => a[((i % a.length) + a.length) % a.length]

/** a market stall, 4.3 m wide, 2.7 m deep, 4.3 m tall; v picks roof/awning colours */
export function stall(b: Bake, kind: StallKind, v: number): StallOut {
  const roof = ROOFS[v % 3]
  const awnA = v % 2 ? '#2f6b45' : '#c8323c'
  const awnB = '#f3e7cf'
  const steam: V3[] = []
  b.box('snow', '#6e4a30', [0, 0.1, 0], [4.3, 0.2, 2.7])
  for (const x of [-2.0, 2.0]) for (const z of [-1.2, 1.2]) b.box('snow', PAL.timber, [x, 1.45, z], [0.16, 2.5, 0.16])
  for (let i = 0; i < 8; i++) b.box('snow', i % 2 ? '#8a5a3a' : '#7a4e32', [-1.84 + i * 0.526, 1.35, -1.25], [0.52, 2.3, 0.08])
  for (const s of [-1, 1]) b.box('snow', '#7a4e32', [s * 2.05, 0.72, 0], [0.08, 1.24, 2.5])
  // counter with a cloth
  b.box('snow', '#5c3a24', [0, 0.62, 1.05], [3.9, 0.84, 0.5])
  b.box('bare', '#f3e7cf', [0, 1.065, 1.08], [4.0, 0.05, 0.62])
  b.box('bare', awnA, [0, 0.93, 1.39], [4.0, 0.22, 0.02])
  // shelves on the back wall
  for (const y of [1.45, 1.95]) b.box('snow', '#5c3a24', [0, y, -1.05], [3.8, 0.05, 0.36])
  // roof: a front-facing gable of coloured shingles (no blanket of snow, so the market reads from the air),
  // with snow lying along the ridge and in a few drifts down each slope
  const dark = mixRoof[v % 3]
  for (const s of [-1, 1]) {
    b.push([s * 1.22, 3.22, 0.05], [0, 0, -s * 0.47])
    // seven shingle courses: the colour function sees the unit box (x in ±0.5), one course per 1/7
    b.add('bare', G.boxS(7, 1, 1), (x) => (Math.floor((x + 10) * 7 + 0.5) % 2 ? roof : dark), [0, 0, 0], undefined, [2.95, 0.14, 3.25])
    b.box('snow', PAL.snow, [-s * 1.18, 0.1, 0], [0.62, 0.07, 3.3])
    b.sph('snow', PAL.snow, [s * 0.35, 0.07, 0.75 - (v % 2) * 1.4], [0.42, 0.06, 0.55], 7)
    b.sph('snow', PAL.snow, [s * 0.9, 0.07, -0.9 + (v % 3) * 0.6], [0.3, 0.05, 0.4], 6)
    b.pop()
    b.box('snow', PAL.cream, [s * 1.18, 3.12, 1.68], [2.9, 0.12, 0.06], [0, 0, -s * 0.47])
  }
  b.add('snow', G.cyl(3), '#f0e2c4', [0, 3.02, 1.56], [-Math.PI / 2, 0, 0], [2.83, 0.08, 0.83])
  // sign board on the gable
  b.box('bare', '#5c3a24', [0, 3.05, 1.62], [1.7, 0.5, 0.05])
  b.box('bare', '#f6ecd4', [0, 3.05, 1.65], [1.56, 0.38, 0.02])
  // star on the ridge
  b.add('glow', G.star(5, 0.45, 0.1), '#ffd36a', [0, 4.08, 1.6], undefined, 0.24, 2.6)
  // awning: crisp stripes, sloping out over the counter
  for (let i = 0; i < 9; i++) b.box('bare', i % 2 ? awnB : awnA, [-2.0 + i * 0.5, 2.33, 1.86], [0.5, 0.05, 1.12], [0.42, 0, 0])
  for (let i = 0; i < 9; i++) b.dome('bare', i % 2 ? awnB : awnA, [-2.0 + i * 0.5, 2.1, 2.38], [0.25, 0.16, 0.03], 8, [Math.PI, 0, 0])
  // snow clumps on the awning
  b.sph('snow', PAL.snow, [-0.8, 2.42, 1.8], [0.5, 0.08, 0.3], 7)
  b.sph('snow', PAL.snow, [1.1, 2.4, 1.9], [0.4, 0.07, 0.25], 7)
  // hanging lanterns at the awning corners
  for (const s of [-1, 1]) {
    b.cyl('snow', PAL.iron, [s * 2.0, 2.05, 2.3], 0.012, 0.25, 3)
    b.box('glow', '#ffcf80', [s * 2.0, 1.82, 2.3], [0.17, 0.24, 0.17], undefined, 2.8)
    b.cone('snow', PAL.iron, [s * 2.0, 1.98, 2.3], 0.15, 0.1, 4, [0, Math.PI / 4, 0])
  }
  // garland along the gable rake, with bulbs and bows
  for (const s of [-1, 1]) {
    const pts: V3[] = []
    for (let i = 0; i <= 6; i++) {
      const t = i / 6
      pts.push([s * (0.1 + t * 2.35), 3.88 - t * 1.25 - Math.sin(t * Math.PI) * 0.1, 1.75])
    }
    b.tube('snow', PAL.greenDark, pts, 0.09, 12, 5)
    for (let i = 1; i < 6; i++) b.bulb(pickc(BULB_COLS, i + v + (s > 0 ? 3 : 0)), [pts[i][0], pts[i][1] - 0.1, 1.82], 0.055)
    b.box('bare', PAL.ribbon, [s * 2.42, 2.6, 1.8], [0.2, 0.14, 0.06])
  }
  b.add('snow', G.torus(0.24, 0.07, Math.PI * 2, 5, 12), PAL.green, [0, 3.6, 1.66])
  b.box('bare', PAL.ribbon, [0, 3.36, 1.7], [0.14, 0.09, 0.04])
  b.detail(() => wares(b, kind, v, steam))
  // the collider also takes in the crates and barrels stacked either side (stallClutter)
  return { box: { x: 0, y: 1.4, z: 0, hx: 3.05, hy: 1.4, hz: 1.4 }, perches: [[0, 4.0, -0.6], [0, 4.0, 0.55]], steam, sign: [0, 3.05, 1.67] }
}

function wares(b: Bake, kind: StallKind, v: number, steam: V3[]) {
  const top = 1.09
  switch (kind) {
    case 'ornaments': {
      const cs = ['#d8283a', '#f0c040', '#3c78d8', '#e8e8f0', '#2a9a5a', '#c02a8a']
      for (let i = 0; i < 14; i++) b.sph('bare', cs[(i + v) % 6], [-1.6 + (i % 7) * 0.53, top + 0.1, 0.92 + Math.floor(i / 7) * 0.24], 0.1, 8)
      for (const y of [1.45, 1.95]) for (let i = 0; i < 9; i++) b.sph('bare', cs[(i * 2 + Math.round(y * 3)) % 6], [-1.6 + i * 0.4, y + 0.12, -1.05], 0.11, 8)
      // a line of hanging baubles along the awning front
      for (let i = 0; i < 8; i++) {
        b.cyl('snow', '#c8c0b0', [-1.75 + i * 0.5, 2.0, 2.25], 0.006, 0.24, 3)
        b.sph('glow', cs[(i + 2) % 6], [-1.75 + i * 0.5, 1.84, 2.25], 0.09, 8, undefined, 1.3)
      }
      break
    }
    case 'gingerbread': {
      for (let i = 0; i < 8; i++) {
        const x = -1.6 + i * 0.45
        b.cyl('bare', '#b9773f', [x, top + 0.03, 1.0], 0.17, 0.05, 10)
        b.tor('bare', '#fffaf5', [x, top + 0.06, 1.0], 0.13, 0.012, [Math.PI / 2, 0, 0], Math.PI * 2, 3, 10)
      }
      for (let i = 0; i < 3; i++) {
        const x = -1.2 + i * 1.2
        b.box('bare', '#b9773f', [x, 1.62, -1.02], [0.36, 0.28, 0.3])
        for (const s of [-1, 1]) b.box('bare', '#fffaf5', [x + s * 0.1, 1.86, -1.02], [0.26, 0.04, 0.34], [0, 0, s * 0.7])
        b.box('bare', '#e8344e', [x, 1.56, -0.86], [0.08, 0.14, 0.02])
      }
      // gingerbread hearts on ribbons
      for (let i = 0; i < 6; i++) {
        const x = -1.6 + i * 0.64
        b.cyl('bare', PAL.ribbon, [x, 2.0, 2.24], 0.008, 0.3, 3)
        b.add('bare', G.cyl(10), '#a8652f', [x, 1.78, 2.24], [Math.PI / 2, 0, 0], [0.14, 0.03, 0.14])
        b.tor('bare', '#fffaf5', [x, 1.78, 2.26], 0.1, 0.01, undefined, Math.PI * 2, 3, 10)
      }
      break
    }
    case 'cocoa': {
      for (const s of [-1, 1]) {
        b.cyl('bare', '#b8643a', [s * 1.1, top + 0.32, 0.95], 0.26, 0.6, 12, undefined, 0.85)
        b.cyl('bare', '#2e2e36', [s * 1.1, top + 0.66, 0.95], 0.2, 0.06, 12)
        b.sph('bare', PAL.brass, [s * 1.1, top + 0.72, 0.95], 0.05, 6)
        b.cyl('bare', PAL.brass, [s * 1.1, top + 0.14, 1.22], 0.03, 0.12, 5, [Math.PI / 2, 0, 0])
        steam.push([s * 1.1, top + 0.8, 0.95])
      }
      for (let i = 0; i < 6; i++) b.cyl('bare', i % 2 ? '#f3e7cf' : '#c8323c', [-0.4 + (i % 3) * 0.3, top + 0.06 + Math.floor(i / 3) * 0.13, 1.05], 0.06, 0.12, 8)
      for (let i = 0; i < 10; i++) b.cyl('bare', i % 3 ? '#f3e7cf' : '#c8323c', [-1.6 + i * 0.36, 1.53, -1.05], 0.065, 0.13, 8)
      b.box('bare', '#2b2b30', [1.2, 1.85, -1.1], [0.9, 0.62, 0.04])
      for (let k = 0; k < 3; k++) b.box('bare', '#f4ecd6', [1.2, 2.0 - k * 0.16, -1.07], [0.62, 0.04, 0.01])
      break
    }
    case 'candles': {
      for (let i = 0; i < 12; i++) {
        const h = 0.18 + ((i * 7) % 5) * 0.08
        const x = -1.65 + (i % 6) * 0.62 + (i > 5 ? 0.3 : 0)
        const z = i > 5 ? 0.88 : 1.12
        b.cyl('bare', i % 3 ? PAL.candle : '#c8323c', [x, top + h / 2, z], 0.07, h, 8)
        b.cone('glow', '#ffcc66', [x, top + h + 0.06, z], 0.03, 0.1, 4, undefined, 3)
      }
      for (const y of [1.45, 1.95]) for (let i = 0; i < 7; i++) {
        const h = 0.2 + (i % 3) * 0.08
        b.cyl('bare', (i + Math.round(y)) % 2 ? PAL.candle : '#2f6b45', [-1.5 + i * 0.5, y + h / 2 + 0.03, -1.05], 0.08, h, 8)
        b.cone('glow', '#ffcc66', [-1.5 + i * 0.5, y + h + 0.1, -1.05], 0.03, 0.1, 4, undefined, 3)
      }
      break
    }
    case 'toys': {
      for (let i = 0; i < 4; i++) {
        const x = -1.5 + i * 1.0
        b.cyl('bare', '#c8323c', [x, top + 0.22, 1.0], 0.09, 0.32, 8)
        b.sph('bare', '#f2d0b0', [x, top + 0.45, 1.0], 0.08, 8)
        b.cyl('bare', '#1d1c22', [x, top + 0.6, 1.0], 0.08, 0.18, 8)
        b.cyl('bare', '#1d1c22', [x, top + 0.04, 1.0], 0.1, 0.08, 8)
        b.box('bare', '#f0c040', [x, top + 0.24, 1.09], [0.04, 0.2, 0.02])
      }
      const bc = ['#d8283a', '#2a6fd6', '#f0c040', '#2a9a5a']
      for (let i = 0; i < 9; i++) b.box('bare', bc[i % 4], [-1.4 + (i % 5) * 0.62 + 0.3, 1.45 + 0.1 + Math.floor(i / 5) * 0.5, -1.05], [0.2, 0.2, 0.2], (i * 0.4) % 1)
      for (const x of [-0.9, 0.9]) {
        b.sph('bare', '#8a5a3a', [x, 2.1, -1.05], [0.16, 0.18, 0.14], 8)
        b.sph('bare', '#8a5a3a', [x, 2.32, -1.02], 0.11, 8)
        b.sph('bare', '#8a5a3a', [x - 0.08, 2.42, -1.02], 0.04, 5)
        b.sph('bare', '#8a5a3a', [x + 0.08, 2.42, -1.02], 0.04, 5)
      }
      // a rocking horse beside the stall
      b.push([2.75, 0, 0.9], 0.4)
      for (const s of [-1, 1]) b.add('bare', G.torus(0.6, 0.04, Math.PI * 0.55, 4, 10), '#7a4e32', [0, 0.62, s * 0.18], [0, 0, Math.PI * 1.225])
      b.sph('bare', '#f4ecd6', [0, 0.62, 0], [0.42, 0.18, 0.16], 8)
      b.sph('bare', '#f4ecd6', [0.38, 0.86, 0], [0.12, 0.2, 0.1], 8, [0, 0, -0.5])
      b.box('bare', '#c8323c', [0, 0.78, 0], [0.3, 0.06, 0.34])
      for (const sx of [-0.25, 0.25]) for (const s of [-1, 1]) b.cyl('bare', '#f4ecd6', [sx, 0.38, s * 0.1], 0.03, 0.4, 5)
      b.pop()
      break
    }
    case 'wreaths': {
      wreath(b, [-1.2, 1.95, -1.12], 0.34, 'bare')
      wreath(b, [0, 2.0, -1.12], 0.38, 'bare')
      wreath(b, [1.2, 1.95, -1.12], 0.34, 'bare')
      for (let i = 0; i < 5; i++) {
        const x = -1.6 + i * 0.8
        b.tor('bare', PAL.green, [x, top + 0.06, 1.02], 0.22, 0.07, [Math.PI / 2, 0, 0], Math.PI * 2, 4, 12)
        b.sph('bare', '#d01e36', [x + 0.12, top + 0.1, 1.1], 0.04, 4)
      }
      for (const s of [-1, 1]) wreath(b, [s * 2.0, 1.6, 1.32], 0.25, 'bare')
      break
    }
    case 'scarves': {
      const sc = ['#c8323c', '#2f6b45', '#2a4ea8', '#f0c040', '#7b2d8f', '#f3e7cf', '#d06a2a']
      for (let i = 0; i < 9; i++) {
        const x = -1.7 + i * 0.42
        b.box('bare', sc[i % 7], [x, 1.62, 2.0], [0.2, 0.75, 0.03])
        b.box('bare', sc[(i + 3) % 7], [x, 1.42, 2.01], [0.2, 0.08, 0.03])
        b.box('bare', sc[(i + 3) % 7], [x, 1.7, 2.01], [0.2, 0.08, 0.03])
      }
      b.box('snow', PAL.iron, [0, 2.02, 2.0], [4.0, 0.03, 0.03])
      for (let i = 0; i < 8; i++) b.box('bare', sc[(i + v) % 7], [-1.5 + i * 0.42, top + 0.05, 1.0], [0.34, 0.1, 0.4], (i * 0.3) % 1)
      for (let i = 0; i < 6; i++) b.sph('bare', sc[(i * 2) % 7], [-1.4 + i * 0.55, 1.58, -1.05], [0.12, 0.14, 0.06], 7)
      break
    }
    case 'chestnuts': {
      b.push([1.0, top, 0.95])
      b.cyl('bare', '#2b2b30', [0, 0.15, 0], 0.32, 0.3, 10)
      b.cyl('glow', '#ff6a2a', [0, 0.31, 0], 0.27, 0.04, 10, undefined, 1, 2.6)
      b.cyl('bare', '#55545c', [0, 0.52, 0], 0.26, 0.5, 10, [0, 0, Math.PI / 2])
      b.pop()
      steam.push([1.0, top + 1.0, 0.95])
      for (let i = 0; i < 6; i++) b.cone('bare', '#e9dcc0', [-1.6 + i * 0.3, top + 0.12, 1.05], 0.07, 0.24, 6, [Math.PI, 0, 0])
      for (let i = 0; i < 18; i++) b.sph('bare', '#6a3a22', [-1.4 + (i % 6) * 0.2, 1.52, -1.1 + Math.floor(i / 6) * 0.1], 0.05, 5)
      b.box('snow', '#7a4e32', [-0.6, top + 0.12, 1.0], [0.6, 0.24, 0.4])
      for (let i = 0; i < 8; i++) b.sph('bare', '#6a3a22', [-0.8 + (i % 4) * 0.13, top + 0.27, 0.92 + Math.floor(i / 4) * 0.13], 0.05, 5)
      break
    }
    case 'stars': {
      const sc = ['#ffd36a', '#fff1d6', '#ffb347', '#ff9ab0']
      for (let i = 0; i < 7; i++) {
        const x = -1.7 + i * 0.57
        b.cyl('snow', '#c8c0b0', [x, 2.0, 2.25], 0.006, 0.3 + (i % 3) * 0.12, 3)
        b.add('glow', G.star(5, 0.45, 0.12), sc[i % 4], [x, 1.78 - (i % 3) * 0.12, 2.25], [0, i * 0.5, 0], 0.17, 2.6)
      }
      for (let i = 0; i < 5; i++) b.add('glow', G.star(6, 0.5, 0.1), sc[(i + 1) % 4], [-1.4 + i * 0.7, top + 0.2, 1.0], [0.2, 0, 0], 0.17, 2.2)
      for (const y of [1.45, 1.95]) for (let i = 0; i < 6; i++) b.add('glow', G.star(5, 0.45, 0.1), sc[(i + Math.round(y)) % 4], [-1.5 + i * 0.6, y + 0.17, -1.05], undefined, 0.14, 2)
      break
    }
    case 'carving': {
      for (let i = 0; i < 6; i++) {
        const x = -1.6 + i * 0.64
        b.cone('bare', '#a07040', [x, top + 0.2, 1.0], 0.11, 0.38, 7)
        b.sph('bare', '#b8865a', [x, top + 0.42, 1.0], 0.07, 6)
      }
      // a carved reindeer
      b.push([0.5, 1.45, -1.0])
      b.sph('bare', '#9a6a44', [0, 0.25, 0], [0.32, 0.14, 0.12], 8)
      b.sph('bare', '#9a6a44', [0.32, 0.42, 0], [0.09, 0.08, 0.07], 6)
      for (const sx of [-0.2, 0.2]) b.cyl('bare', '#9a6a44', [sx, 0.1, 0], 0.03, 0.22, 4)
      for (const s of [-1, 1]) b.cyl('bare', '#5c3a24', [0.32, 0.6, s * 0.06], 0.012, 0.25, 3, [s * 0.4, 0, -0.3])
      b.pop()
      for (let i = 0; i < 5; i++) b.box('bare', '#b8865a', [-1.6 + i * 0.35, 1.58, -1.05], [0.12, 0.22, 0.12])
      for (let i = 0; i < 5; i++) b.cyl('bare', '#9a6a44', [-1.4 + i * 0.6, 2.05, -1.05], 0.1, 0.16, 8)
      break
    }
    case 'sweets': {
      const sc = ['#ff8fb8', '#9fe8c8', '#ffe27a', '#d9b8ff', '#e8344e']
      for (let i = 0; i < 6; i++) {
        const x = -1.6 + i * 0.64
        b.cyl('bare', '#f4ecd6', [x, top + 0.18, 1.0], 0.012, 0.36, 3)
        b.add('bare', G.cyl(12), sectorsY(sc[i % 5], '#fffaf5', 8), [x, top + 0.42, 1.0], [Math.PI / 2, 0, 0], [0.15, 0.04, 0.15])
      }
      for (const y of [1.45, 1.95]) for (let i = 0; i < 6; i++) {
        b.cyl('bare', '#e8f4f8', [-1.5 + i * 0.6, y + 0.13, -1.05], 0.12, 0.24, 10)
        b.sph('bare', sc[(i + Math.round(y * 2)) % 5], [-1.5 + i * 0.6, y + 0.1, -1.05], 0.08, 6)
      }
      break
    }
  }
}

/** extras scattered around a stall (crates, barrels, a sack), in the stall's frame */
export function stallClutter(b: Bake, seed: number) {
  const s = seed % 2 ? 1 : -1
  b.push([s * 2.75, 0, -0.6], 0.3 * s)
  crate(b, 0.62)
  b.push([0.05, 0.53, 0.02], 0.4)
  crate(b, 0.45, '#c09060')
  b.pop()
  b.pop()
  b.push([s * 2.7, 0, 0.5])
  barrel(b)
  b.pop()
  b.push([-s * 2.6, 0, -0.9], 1.1)
  crate(b, 0.55)
  b.pop()
  b.detail(() => {
    b.sph('snow', '#d9c8a4', [-s * 2.5, 0.25, 0.1], [0.3, 0.3, 0.26], 7)
    b.box('bare', '#b8323a', [-s * 2.5, 0.52, 0.1], [0.1, 0.05, 0.1])
  })
}

// ---------------------------------------------------------------------------------------------------------
// the carousel (8.6 m): a static base, a rotor that turns, and mounts that bob on their poles

export const CAROUSEL = { r: 6.0, mountR: 4.1, mounts: 12, mountY: 1.55 }

export function carouselBase(b: Bake) {
  b.add('snow', G.cyl(28), sectorsY('#9e3030', '#f0c050', 28), [0, 0.3, 0], undefined, [6.3, 0.6, 6.3])
  b.cyl('snow', '#7a2a2a', [0, 0.05, 0], 6.6, 0.1, 28)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.6
    b.box('snow', '#8a5a3a', [Math.cos(a) * 6.75, 0.15, Math.sin(a) * 6.75], [1.6, 0.3, 0.7], [0, -a + Math.PI / 2, 0])
  }
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    b.bulb(i % 2 ? '#ffd27a' : '#fff1d6', [Math.cos(a) * 6.33, 0.45, Math.sin(a) * 6.33], 0.06, 2.4)
  }
}

export function carouselRotor(b: Bake) {
  // platform floor + centre drum
  b.cyl('bare', '#c9a07a', [0, 0.66, 0], 5.9, 0.1, 28)
  b.add('bare', G.cyl(16), sectorsY('#f3e7cf', '#c8323c', 16), [0, 2.6, 0], undefined, [1.15, 3.9, 1.15])
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    b.box('glow', '#ffe0a0', [Math.cos(a) * 1.17, 2.7, Math.sin(a) * 1.17], [0.42, 1.6, 0.04], [0, -a + Math.PI / 2, 0], 1.6)
  }
  b.cyl('bare', '#2f6b45', [0, 4.6, 0], 1.3, 0.25, 16)
  // brass poles
  for (let i = 0; i < CAROUSEL.mounts; i++) {
    const a = (i / CAROUSEL.mounts) * Math.PI * 2
    b.add('bare', G.cyl(6, 1, false, 8), (_x, y) => (Math.floor((y + 10) / 0.12) % 2 ? '#e8c060' : '#c9a23a'), [Math.cos(a) * CAROUSEL.mountR, 2.7, Math.sin(a) * CAROUSEL.mountR], undefined, [0.045, 4.0, 0.045])
  }
  // canopy: striped cone, scalloped valance with bulbs, a flag on top
  b.add('bare', G.cyl(24, 0.02, false, 1), sectorsY('#c8323c', '#f3e7cf', 12), [0, 5.75, 0], undefined, [6.3, 1.9, 6.3])
  b.add('snow', G.cyl(24, 1, true), sectorsY('#c8323c', '#f3e7cf', 12), [0, 4.62, 0], undefined, [6.3, 0.36, 6.3])
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * Math.PI * 2
    b.push([Math.cos(a) * 6.3, 4.44, Math.sin(a) * 6.3], -a + Math.PI / 2)
    b.dome('bare', i % 2 ? '#f3e7cf' : '#c8323c', [0, 0, 0], [0.82, 0.3, 0.06], 8, [Math.PI, 0, 0])
    b.pop()
    b.bulb(i % 2 ? '#ffd27a' : '#fff1d6', [Math.cos(a) * 6.36, 4.62, Math.sin(a) * 6.36], 0.07, 2.6)
    b.bulb('#ffd27a', [Math.cos(a) * 4.0, 5.95, Math.sin(a) * 4.0], 0.06, 2.4)
  }
  b.cyl('snow', '#c9a23a', [0, 6.85, 0], 0.4, 0.3, 12)
  b.cyl('snow', '#c9a23a', [0, 7.6, 0], 0.04, 1.3, 4)
  b.box('bare', '#2f6b45', [0.42, 8.0, 0], [0.75, 0.42, 0.03])
  b.sph('snow', '#e8c060', [0, 8.3, 0], 0.12, 8)
}

/** a carousel horse (cream, red saddle) in its own frame, facing +X (the direction of travel) */
export function horse(b: Bake, coat: Col = '#f4ecd6', mane: Col = '#c9a23a', saddle: Col = '#c8323c') {
  b.sph('bare', coat, [0, 0, 0], [0.62, 0.26, 0.22], 10)
  b.sph('bare', coat, [0.58, 0.3, 0], [0.13, 0.26, 0.13], 8, [0, 0, -0.5])
  b.sph('bare', coat, [0.82, 0.5, 0], [0.24, 0.12, 0.11], 8, [0, 0, -0.35])
  b.box('bare', mane, [0.55, 0.42, 0], [0.32, 0.12, 0.06], [0, 0, -0.9])
  b.cone('bare', coat, [0.68, 0.66, 0.06], 0.04, 0.12, 4)
  b.box('bare', saddle, [0, 0.24, 0], [0.42, 0.06, 0.46])
  b.box('bare', '#f0c050', [0, 0.18, 0], [0.44, 0.02, 0.48])
  for (const [x, rx] of [[0.42, 0.7], [0.32, 0.3], [-0.38, -0.5], [-0.46, -0.9]]) b.cyl('bare', coat, [x, -0.32, 0], 0.05, 0.5, 5, [0, 0, rx * 0.6])
  b.cone('bare', mane, [-0.66, -0.1, 0], 0.08, 0.5, 5, [0, 0, 1.0])
}

/** a carousel reindeer (brown, antlers, red nose for one of them) */
export function reindeerMount(b: Bake) {
  horse(b, '#8a5a3a', '#f4ecd6', '#2f6b45')
  for (const s of [-1, 1]) {
    b.cyl('bare', '#e8dcc0', [0.66, 0.84, s * 0.08], 0.022, 0.4, 4, [s * 0.4, 0, -0.3])
    b.cyl('bare', '#e8dcc0', [0.6, 0.98, s * 0.17], 0.018, 0.22, 4, [s * 1.0, 0, 0.4])
  }
  b.sph('glow', '#ff3a2a', [1.05, 0.48, 0], 0.05, 6, undefined, 2.4)
}

// ---------------------------------------------------------------------------------------------------------
// vignettes and one-offs

/** hot-cocoa cart with a striped umbrella and a steaming urn (steam point returned) */
export function cocoaCart(b: Bake): V3 {
  b.box('snow', '#c8323c', [0, 0.75, 0], [1.6, 0.7, 0.8])
  b.box('snow', '#f3e7cf', [0, 0.75, 0.41], [1.4, 0.4, 0.02])
  b.box('snow', '#8a5a3a', [0, 1.12, 0], [1.75, 0.06, 0.95])
  for (const s of [-1, 1]) {
    b.cyl('snow', '#2b2b30', [s * 0.55, 0.3, 0.45], 0.3, 0.06, 14, [Math.PI / 2, 0, 0])
    b.cyl('snow', '#2b2b30', [s * 0.55, 0.3, -0.45], 0.3, 0.06, 14, [Math.PI / 2, 0, 0])
  }
  b.box('snow', '#2b2b30', [-1.05, 0.95, 0], [0.5, 0.04, 0.04])
  b.cyl('bare', '#b8643a', [0.35, 1.45, 0], 0.22, 0.6, 12, undefined, 0.85)
  b.sph('bare', PAL.brass, [0.35, 1.8, 0], 0.06, 6)
  for (let i = 0; i < 4; i++) b.cyl('bare', i % 2 ? '#f3e7cf' : '#c8323c', [-0.25 - (i % 2) * 0.18, 1.21 + Math.floor(i / 2) * 0.12, 0.1], 0.055, 0.11, 8)
  b.cyl('snow', '#d8d0c0', [0, 1.9, -0.2], 0.03, 1.6, 4)
  b.add('bare', G.cyl(16, 0.04, false, 1), sectorsY('#c8323c', '#f3e7cf', 8), [0, 2.75, -0.2], undefined, [1.25, 0.5, 1.25])
  b.box('glow', '#ffcf80', [0, 2.35, -0.2], [0.14, 0.2, 0.14], undefined, 2.6)
  return [0.35, 1.9, 0]
}

/**
 * Santa's sleigh (3.6 m long, facing +X): scrolled red side panels with gold trim on curled gold runners, a
 * velvet seat, a tartan blanket, a bulging sack of presents and two carriage lamps. Returns where a robin
 * can sit (the top of the back rest), in the sleigh's frame.
 */
export function sleigh(b: Bake): V3 {
  const red = '#b81d2e', deep = '#8e1424', gold = '#e8b04a', velvet = '#6a1420'
  // the side profile (x along the sleigh, y up), counter-clockwise from the back of the bottom edge
  const side: [number, number][] = [
    [-1.45, 0.42], [0.95, 0.42], [1.3, 0.52], [1.52, 0.78], [1.55, 1.08], [1.42, 1.3], [1.22, 1.36], [1.12, 1.22],
    [1.18, 1.08], [1.0, 1.0], [0.55, 0.92], [-0.55, 0.92], [-0.85, 1.05], [-1.0, 1.45], [-1.12, 1.78], [-1.32, 1.92],
    [-1.55, 1.86], [-1.62, 1.6], [-1.58, 1.0],
  ]
  const top: [number, number][] = side.slice(4, 17)
  for (const s of [-1, 1]) {
    b.add('snow', G.extrude('sleigh-side', side, 0.07), red, [0, 0, s * 0.62])
    b.tube('bare', gold, top.map(([x, y]) => [x, y + 0.01, s * 0.665] as V3), 0.035, 24, 4)
    b.box('bare', gold, [-0.25, 0.47, s * 0.665], [2.4, 0.06, 0.02])
    // a gold scroll on each side panel
    b.tor('bare', gold, [0.15, 0.68, s * 0.665], 0.16, 0.02, [0, 0, 0], Math.PI * 1.6, 3, 10)
    b.tor('bare', gold, [-0.4, 0.68, s * 0.665], 0.12, 0.02, [0, 0, Math.PI], Math.PI * 1.6, 3, 10)
    // runners curling up at the front and at the back, on gold struts
    b.tube('bare', gold, [[-1.68, 0.32], [-1.8, 0.16], [-1.62, 0.05], [-1.0, 0.05], [0.6, 0.05], [1.35, 0.1], [1.75, 0.32], [1.86, 0.62], [1.74, 0.86], [1.52, 0.8], [1.52, 0.64]].map(([x, y]) => [x, y, s * 0.6] as V3), 0.045, 34, 5)
    for (const x of [-1.1, -0.1, 0.8]) b.cyl('bare', gold, [x, 0.24, s * 0.6], 0.03, 0.4, 5)
    // a carriage lamp on each front corner
    b.cyl('bare', '#2b2b30', [1.02, 1.12, s * 0.74], 0.02, 0.28, 4)
    b.box('bare', '#2b2b30', [1.02, 1.32, s * 0.74], [0.16, 0.04, 0.16])
    b.box('glow', '#ffcf80', [1.02, 1.42, s * 0.74], [0.12, 0.17, 0.12], undefined, 2.7)
    b.cone('bare', '#2b2b30', [1.02, 1.56, s * 0.74], 0.12, 0.1, 4, [0, Math.PI / 4, 0])
  }
  // floor, dashboard, seat and back rest between the panels
  b.box('snow', deep, [-0.3, 0.5, 0], [2.5, 0.08, 1.2])
  b.box('snow', deep, [1.12, 0.78, 0], [0.07, 0.6, 1.2], [0, 0, 0.35])
  b.box('snow', deep, [-1.05, 0.72, 0], [0.62, 0.4, 1.2])
  b.box('bare', velvet, [-1.05, 0.98, 0], [0.64, 0.14, 1.16])
  b.box('snow', red, [-1.44, 1.32, 0], [0.12, 1.06, 1.22])
  b.box('bare', velvet, [-1.36, 1.3, 0], [0.06, 0.62, 1.0])
  b.add('bare', G.star(5, 0.45, 0.03), gold, [-1.37, 1.62, 0], [0, -Math.PI / 2, 0], 0.13)
  // a tartan blanket over the near side
  b.add('bare', G.boxS(5, 3, 1), (x, y) => ((Math.floor((x + 10) * 5 + 0.5) + Math.floor((y + 10) * 3 + 0.5)) % 2 ? '#2f6b45' : '#1d4632'), [-0.25, 0.86, 0.69], [0.12, 0, 0], [1.0, 0.56, 0.03])
  b.box('bare', '#c8323c', [-0.25, 0.86, 0.705], [1.0, 0.04, 0.01], [0.12, 0, 0])
  // the sack, tied at the neck, with presents peeking out; more presents in the footwell
  b.sph('snow', '#9a6a44', [-0.3, 1.06, -0.12], [0.55, 0.52, 0.47], 10)
  b.cyl('snow', '#9a6a44', [-0.36, 1.6, -0.12], 0.13, 0.2, 7)
  b.tor('bare', '#c8323c', [-0.36, 1.56, -0.12], 0.14, 0.025, [Math.PI / 2, 0, 0], Math.PI * 2, 3, 9)
  b.detail(() => {
    for (let i = 0; i < 5; i++) {
      const c = WRAP_COLS[(i * 3 + 1) % WRAP_COLS.length]
      const rc = RIBBON_COLS[i % RIBBON_COLS.length]
      const [x, y, z, w, h, r] = ([[-0.05, 1.62, 0.18, 0.3, 0.26, 0.5], [-0.62, 1.5, 0.12, 0.26, 0.24, -0.3], [0.62, 0.68, -0.25, 0.38, 0.3, 0.2], [0.55, 0.66, 0.28, 0.34, 0.26, -0.4], [0.2, 0.7, 0.32, 0.3, 0.32, 0.8]] as const)[i]
      b.box('bare', c, [x, y, z], [w, h, w * 0.9], [i * 0.2, r, 0.1])
      b.box('bare', rc, [x, y, z], [w + 0.02, h + 0.02, 0.05], [i * 0.2, r, 0.1])
    }
  })
  return [-1.44, 1.86, 0.3]
}

/** a reindeer statue standing (2.1 m with antlers), facing +X */
export function reindeerStatue(b: Bake, nose: Col = '#2b2b30') {
  const coat = '#8a5a3a'
  b.sph('snow', coat, [0, 1.15, 0], [0.62, 0.32, 0.28], 10)
  b.sph('snow', coat, [0.62, 1.48, 0], [0.13, 0.32, 0.13], 8, [0, 0, -0.45])
  b.sph('snow', coat, [0.86, 1.78, 0], [0.24, 0.13, 0.13], 8, [0, 0, -0.2])
  b.sph(nose === '#2b2b30' ? 'bare' : 'glow', nose, [1.1, 1.74, 0], 0.06, 6, undefined, 2.6)
  for (const [x, s] of [[0.45, 1], [0.45, -1], [-0.45, 1], [-0.45, -1]]) b.cyl('snow', coat, [x, 0.5, s * 0.14], 0.06, 1.0, 5)
  b.sph('snow', '#f4ecd6', [-0.6, 1.25, 0], 0.1, 6)
  for (const s of [-1, 1]) {
    b.cyl('snow', '#e8dcc0', [0.8, 2.12, s * 0.12], 0.025, 0.5, 4, [s * 0.35, 0, -0.25])
    b.cyl('snow', '#e8dcc0', [0.72, 2.25, s * 0.22], 0.02, 0.3, 4, [s * 1.0, 0, 0.3])
    b.cyl('snow', '#e8dcc0', [0.92, 2.3, s * 0.2], 0.02, 0.25, 4, [s * 0.8, 0, -0.6])
  }
  b.box('bare', '#c8323c', [0.3, 1.3, 0], [0.3, 0.08, 0.6])
  b.sph('bare', '#e8b04a', [0.62, 1.32, 0.16], 0.06, 6)
}

/**
 * The North Pole post booth (3.4 m) with a big red mailbox and parcels. Returns the centre of its name board
 * (for the sign text) and one collider box that takes in the booth, the mailbox and the parcels.
 */
export function postBooth(b: Bake): { sign: V3; box: LocalBox } {
  b.box('snow', '#c8323c', [0, 1.3, 0], [2.4, 2.6, 1.8])
  b.box('snow', '#f3e7cf', [0, 0.95, 0.91], [2.2, 0.06, 0.02])
  b.box('glow', '#ffd890', [0, 1.72, 0.91], [1.6, 0.64, 0.03], undefined, 1.6)
  b.box('snow', '#5c3a24', [0, 1.36, 1.05], [2.0, 0.08, 0.3])
  for (const s of [-1, 1]) b.box('snow', '#2f6b45', [s * 0.62, 2.95, 0], [1.5, 0.12, 2.2], [0, 0, -s * 0.5])
  // the gable is filled in cream, with a star; the name board runs under the eaves
  b.add('snow', G.cyl(3), '#f3e7cf', [0, 2.857, 0.9], [-Math.PI / 2, 0, 0], [1.386, 0.06, 0.514])
  b.add('glow', G.star(5, 0.45, 0.08), '#ffd36a', [0, 2.86, 0.95], undefined, 0.2, 2.6)
  b.box('bare', '#5c3a24', [0, 2.36, 0.925], [2.4, 0.48, 0.05])
  b.box('bare', '#f6ecd4', [0, 2.36, 0.955], [2.28, 0.38, 0.02])
  // the mailbox
  b.push([1.75, 0, 0.8])
  b.cyl('snow', PAL.iron, [0, 0.5, 0], 0.07, 1.0, 6)
  b.box('snow', '#d01e36', [0, 1.3, 0], [0.55, 0.6, 0.45])
  b.cyl('snow', '#d01e36', [0, 1.6, 0], 0.275, 0.45, 12, [Math.PI / 2, 0, 0])
  b.box('snow', '#1d1c22', [0, 1.38, 0.23], [0.32, 0.04, 0.02])
  b.box('snow', '#e8b04a', [0, 1.12, 0.23], [0.4, 0.06, 0.02])
  b.pop()
  // parcels and a sack of letters
  b.detail(() => {
    for (let i = 0; i < 4; i++) b.box('bare', ['#c4a070', '#d8b888', '#b08858'][i % 3], [-1.5 + (i % 2) * 0.4, 0.15 + Math.floor(i / 2) * 0.28, 0.9 - (i % 2) * 0.3], [0.38, 0.28, 0.3], i * 0.4)
    b.sph('snow', '#d9c8a4', [-1.55, 0.3, -0.3], [0.32, 0.32, 0.28], 8)
    for (let i = 0; i < 6; i++) b.box('bare', '#fffaf0', [-1.55 + Math.sin(i) * 0.12, 0.62 + i * 0.01, -0.3 + Math.cos(i * 2) * 0.1], [0.18, 0.01, 0.12], [0, i, 0.3])
  })
  return { sign: [0, 2.36, 0.968], box: { x: 0.05, y: 1.3, z: 0.12, hx: 2.0, hy: 1.3, hz: 1.08 } }
}

type GiftBox = { w: number; h: number; d: number; x: number; z: number; yaw: number; c: Col; rc: Col; pat: 'plain' | 'stripe' | 'diamonds' | 'star' }

/** one big present: paper (plain, striped, diamonds or a star), a ribbon cross, a bow and a dusting of snow */
function present(b: Bake, g: GiftBox, bow = true) {
  const { w, h, d, c, rc } = g
  if (g.pat === 'stripe') b.add('bare', G.boxS(8, 1, 8), (x, _y, z) => (Math.floor(((Math.abs(x) > 0.49 ? z : x) + 0.5) * 8) % 2 ? c : '#f4ecd6'), [0, h / 2, 0], undefined, [w, h, d])
  else b.box('bare', c, [0, h / 2, 0], [w, h, d])
  if (g.pat === 'diamonds') {
    for (let i = 0; i < 6; i++)
      for (const s of [-1, 1]) {
        const u = ((i % 3) - 1) * w * 0.3, v = (Math.floor(i / 3) - 0.5) * h * 0.45
        b.add('bare', G.oct(), '#f4ecd6', [u, h / 2 + v, s * (d / 2)], undefined, [0.13, 0.13, 0.02])
      }
  }
  if (g.pat === 'star') for (const s of [-1, 1]) b.add('bare', G.star(5, 0.45, 0.03), '#e8c766', [-w * 0.25, h * 0.55, s * (d / 2 + 0.01)], s > 0 ? 0 : Math.PI, Math.min(w, h) * 0.2)
  b.box('bare', rc, [0, h / 2, 0], [w + 0.04, h + 0.04, 0.2])
  b.box('bare', rc, [0, h / 2, 0], [0.2, h + 0.04, d + 0.04])
  b.box('snow', PAL.snow, [0.05 * w, h + 0.03, -0.04 * d], [w * 0.86, 0.06, d * 0.8])
  if (!bow) return
  const k = Math.min(1, w / 2.4) + 0.25
  for (const s of [-1, 1]) {
    b.tor('bare', rc, [s * 0.24 * k, h + 0.26 * k, 0], 0.27 * k, 0.07 * k, [0, 0, s * 0.75], Math.PI * 2, 4, 10)
    b.box('bare', rc, [s * 0.2 * k, h + 0.02, 0.32 * k], [0.12 * k, 0.03, 0.55 * k], [0, s * 0.4, 0])
  }
  b.sph('bare', rc, [0, h + 0.1 * k, 0], 0.12 * k, 6)
}

/**
 * A giant stack of presents (8.75 m with its star): the market's photo spot. Three boxes on the snow, three
 * stacked on top each turned a little further, a spiral of lights, a gift tag, and opened and fallen
 * presents round the foot (one with a teddy peeping out). Returns the collider boxes.
 */
export function giftTower(b: Bake): LocalBox[] {
  const base: GiftBox[] = [
    { w: 4.0, h: 2.4, d: 3.6, x: 0, z: 0, yaw: 0.18, c: '#b3203a', rc: '#f2d27a', pat: 'stripe' },
    { w: 2.4, h: 1.7, d: 2.2, x: 2.95, z: 1.1, yaw: -0.35, c: '#1f6b4a', rc: '#c8213a', pat: 'diamonds' },
    { w: 2.0, h: 1.35, d: 1.9, x: -2.8, z: 0.9, yaw: 0.55, c: '#2b4f9e', rc: '#f4e9d0', pat: 'star' },
  ]
  const stack: GiftBox[] = [
    { w: 3.0, h: 2.1, d: 2.7, x: 0.1, z: 0.05, yaw: -0.3, c: '#f1ece1', rc: '#c8213a', pat: 'diamonds' },
    { w: 2.1, h: 1.6, d: 1.9, x: -0.05, z: 0.15, yaw: 0.36, c: '#7b2d8f', rc: '#e8c766', pat: 'star' },
    { w: 1.35, h: 1.15, d: 1.25, x: 0.1, z: 0.2, yaw: -0.22, c: '#d9a520', rc: '#c8213a', pat: 'stripe' },
  ]
  for (const g of base) {
    b.push([g.x, 0, g.z], g.yaw)
    present(b, g, g !== base[0])
    b.pop()
  }
  let y = base[0].h
  stack.forEach((g, i) => {
    b.push([g.x, y, g.z], g.yaw)
    present(b, g, i === stack.length - 1)
    b.pop()
    y += g.h
  })
  // a gold stalk out of the top bow carries the star
  b.cyl('bare', PAL.brass, [0.1, y + 0.45, 0.2], 0.05, 0.6, 5)
  b.add('glow', G.star(5, 0.45, 0.2), '#ffd36a', [0.1, y + 0.95, 0.2], undefined, 0.55, 3)
  // a gift tag hanging off the ribbon of the big box
  b.push([0, 0, 0], 0.18)
  b.cyl('bare', '#f4ecd6', [0.75, 1.9, 1.82], 0.006, 0.36, 3, [0, 0, 0.3])
  b.box('bare', '#f4ecd6', [0.82, 1.58, 1.83], [0.36, 0.24, 0.02], [0, 0, 0.12])
  b.box('bare', '#c8213a', [0.82, 1.58, 1.845], [0.22, 0.03, 0.005], [0, 0, 0.12])
  b.pop()
  for (let i = 0; i < 26; i++) {
    const a = i * 0.9
    const yy = 0.4 + (i / 26) * 6.9
    const r = 2.45 - (i / 26) * 1.55
    b.bulb(BULB_COLS[i % BULB_COLS.length], [Math.cos(a) * r, yy, Math.sin(a) * r], 0.08)
  }
  b.detail(() => {
    // an opened present: its lid leaning on it, tissue paper and a teddy peeping out
    b.push([1.0, 0, 2.75], -0.4)
    b.box('bare', '#c46a1d', [0, 0.3, 0], [0.7, 0.6, 0.6])
    b.box('bare', '#f4e9d0', [0, 0.3, 0], [0.72, 0.62, 0.08])
    b.box('bare', '#c46a1d', [0.52, 0.32, 0.1], [0.08, 0.66, 0.7], [0, 0, -0.25])
    for (let i = 0; i < 4; i++) b.sph('bare', '#fbf3e6', [-0.2 + i * 0.14, 0.62 + (i % 2) * 0.05, -0.1 + (i % 3) * 0.08], 0.11, 5)
    b.sph('bare', '#9a6a44', [0, 0.78, 0.05], 0.16, 7)
    for (const s of [-1, 1]) b.sph('bare', '#9a6a44', [s * 0.12, 0.92, 0.05], 0.055, 5)
    b.sph('bare', '#d8b888', [0, 0.75, 0.19], 0.06, 5)
    b.sph('bare', '#1a1a1e', [0, 0.76, 0.245], 0.018, 4)
    b.pop()
    // presents that tumbled off the stack
    for (const [x, z, w, h, r, k] of [[-1.3, 2.6, 0.5, 0.36, 0.9, 1], [2.0, 2.7, 0.44, 0.5, 0.3, 4], [-3.6, 2.2, 0.42, 0.34, 1.6, 7], [3.9, -0.6, 0.5, 0.42, 0.5, 2]] as const) {
      b.push([x, 0, z], r)
      b.box('bare', WRAP_COLS[k], [0, h / 2, 0], [w, h, w * 0.85], [0, 0, k === 7 ? 0.35 : 0])
      b.box('bare', RIBBON_COLS[k % RIBBON_COLS.length], [0, h / 2, 0], [w + 0.02, h + 0.02, 0.06], [0, 0, k === 7 ? 0.35 : 0])
      b.pop()
    }
  })
  return [
    { x: 0, y: 2.25, z: 0, hx: 2.3, hy: 2.25, hz: 2.15 },
    { x: 2.95, y: 0.85, z: 1.1, hx: 1.5, hy: 0.85, hz: 1.45 },
    { x: -2.8, y: 0.68, z: 0.9, hx: 1.35, hy: 0.68, hz: 1.33 },
  ]
}

/** the toy-train station: a little platform with a hut, a clock and a lamp (3.3 m) */
export function trainStation(b: Bake) {
  b.box('snow', '#9a958c', [0, 0.18, 0], [8.4, 0.36, 2.2])
  b.box('snow', '#f0e8d8', [0, 0.37, -1.05], [8.4, 0.04, 0.1])
  b.push([0, 0.36, 0.2])
  b.box('snow', '#efe2c6', [0, 1.1, 0], [3.0, 2.2, 1.6])
  b.box('snow', '#6b4a33', [0, 0.1, 0], [3.1, 0.2, 1.7])
  for (const s of [-1, 1]) b.box('snow', '#9e3030', [s * 0.85, 2.5, 0], [1.95, 0.12, 2.3], [0, 0, -s * 0.5])
  b.box('glow', '#ffd080', [-0.75, 1.25, -0.81], [0.7, 0.8, 0.03], undefined, 1.8)
  b.box('glow', '#ffd080', [0.75, 1.25, -0.81], [0.7, 0.8, 0.03], undefined, 1.8)
  b.box('snow', '#6b4a33', [0, 0.9, 0.81], [0.7, 1.6, 0.04])
  b.cyl('snow', '#2b2b30', [0, 2.15, -0.82], 0.3, 0.06, 14, [Math.PI / 2, 0, 0])
  b.cyl('bare', '#f4ecd6', [0, 2.15, -0.86], 0.25, 0.02, 14, [Math.PI / 2, 0, 0])
  b.cyl('snow', '#6b4a33', [1.1, 2.8, 0.3], 0.14, 0.6, 6)
  // garlands with lights along the eaves, a wreath between the windows
  for (const s of [-1, 1]) {
    b.tube('snow', PAL.green, [[s * 1.72, 1.98, -1.1], [s * 1.79, 1.86, 0], [s * 1.72, 1.98, 1.1]], 0.06, 8, 5)
    for (let i = 0; i < 6; i++) b.bulb(BULB_COLS[(i + (s > 0 ? 3 : 0)) % BULB_COLS.length], [s * 1.81, 1.9 - Math.sin((i / 5) * Math.PI) * 0.09, -1.0 + i * 0.4], 0.055)
  }
  b.tor('snow', PAL.green, [0, 1.3, -0.86], 0.22, 0.065, undefined, Math.PI * 2, 5, 12)
  b.box('bare', PAL.ribbon, [0, 1.12, -0.9], [0.13, 0.08, 0.04])
  // a round window and a wreath on each end wall
  for (const s of [-1, 1]) {
    b.cyl('snow', '#6b4a33', [s * 1.505, 1.55, 0], 0.26, 0.03, 12, [0, 0, Math.PI / 2])
    b.cyl('glow', '#ffd080', [s * 1.52, 1.55, 0], 0.2, 0.02, 12, [0, 0, Math.PI / 2], undefined, 1.8)
    b.tor('snow', PAL.green, [s * 1.54, 0.85, 0], 0.2, 0.06, [0, Math.PI / 2, 0], Math.PI * 2, 5, 12)
    b.box('bare', PAL.ribbon, [s * 1.57, 0.68, 0], [0.04, 0.08, 0.12])
  }
  b.pop()
  b.push([-2.25, 0.36, 0.35], Math.PI)
  bench(b, '#7a4e32')
  b.pop()
  // lamp, bench and luggage on the platform
  b.push([-3.2, 0.36, -0.4])
  b.cyl('snow', PAL.iron, [0, 1.2, 0], 0.05, 2.4, 6)
  b.box('glow', '#ffcf80', [0, 2.5, 0], [0.22, 0.3, 0.22], undefined, 2.6)
  b.cone('snow', PAL.iron, [0, 2.74, 0], 0.22, 0.16, 4, [0, Math.PI / 4, 0])
  b.pop()
  b.push([2.9, 0.36, -0.3])
  b.box('bare', '#6b3a2a', [0, 0.25, 0], [0.6, 0.45, 0.25])
  b.box('bare', '#2a4ea8', [0.15, 0.6, 0], [0.4, 0.28, 0.2])
  b.box('bare', '#e8b04a', [0, 0.5, 0], [0.12, 0.03, 0.27])
  b.pop()
}

/** a gift-wrapping table: paper rolls, ribbons, a half-wrapped box */
export function wrapTable(b: Bake) {
  b.box('snow', '#8a5a3a', [0, 0.78, 0], [2.0, 0.06, 0.9])
  for (const [x, z] of [[-0.9, -0.38], [0.9, -0.38], [-0.9, 0.38], [0.9, 0.38]]) b.box('snow', '#5c3a24', [x, 0.38, z], [0.07, 0.76, 0.07])
  const rolls = ['#c8323c', '#2f6b45', '#2b4f9e', '#f0c040', '#7b2d8f']
  for (let i = 0; i < 5; i++) b.cyl('bare', rolls[i], [-0.7 + i * 0.12, 0.86, -0.25 + (i % 2) * 0.1], 0.05, 0.9, 8, [0, 0, Math.PI / 2])
  b.box('bare', '#c46a1d', [0.45, 0.98, 0.05], [0.4, 0.34, 0.36])
  b.box('bare', '#f4e9d0', [0.45, 0.98, 0.05], [0.42, 0.36, 0.06])
  b.box('bare', '#f4e9d0', [0.35, 0.82, 0.3], [0.5, 0.01, 0.3], [0, 0.4, 0])
  b.tor('bare', '#c8213a', [-0.1, 0.83, 0.25], 0.1, 0.03, [Math.PI / 2, 0, 0], Math.PI * 2, 4, 10)
  for (let i = 0; i < 3; i++) b.box('bare', WRAP_COLS[i * 2], [-0.4 + i * 0.5, 0.18, 0.8], [0.32, 0.36, 0.3], i)
}

/** a sled rack with three sleds leaning on it */
export function sledRack(b: Bake, sledFn: (b: Bake, c: Col, lean: number) => void) {
  b.box('snow', '#6b4a33', [0, 0.9, -0.2], [2.4, 0.08, 0.08])
  for (const x of [-1.15, 1.15]) b.box('snow', '#6b4a33', [x, 0.45, -0.2], [0.08, 0.9, 0.08])
  const cs = ['#b8323a', '#2f6b45', '#2a4ea8']
  for (let i = 0; i < 3; i++) {
    b.push([-0.75 + i * 0.75, 0, 0.25])
    sledFn(b, cs[i], -1.15)
    b.pop()
  }
}

/** a carol singers' stand: music stands with sheet music and a lantern on a pole */
export function carolStand(b: Bake) {
  for (let i = 0; i < 3; i++) {
    const x = -1.2 + i * 1.2
    b.cyl('snow', PAL.iron, [x, 0.6, 0], 0.025, 1.2, 4)
    b.box('snow', PAL.iron, [x, 1.25, 0.05], [0.5, 0.36, 0.03], [-0.4, 0, 0])
    b.box('bare', '#fffaf0', [x, 1.27, 0.08], [0.42, 0.3, 0.01], [-0.4, 0, 0])
  }
  b.cyl('snow', PAL.timberDark, [1.9, 1.2, -0.3], 0.05, 2.4, 6)
  b.box('snow', PAL.timberDark, [1.7, 2.35, -0.3], [0.5, 0.05, 0.05])
  b.box('glow', '#ffcf80', [1.5, 2.12, -0.3], [0.2, 0.3, 0.2], undefined, 2.8)
  b.cone('snow', PAL.iron, [1.5, 2.34, -0.3], 0.18, 0.12, 4, [0, Math.PI / 4, 0])
}

/** two snow forts mid snowball fight */
export function snowFort(b: Bake) {
  b.box('snow', PAL.snow, [0, 0.45, 0], [2.6, 0.9, 0.6])
  for (let i = 0; i < 4; i++) b.box('snow', '#eef2fa', [-1.0 + i * 0.66, 1.0, 0], [0.4, 0.25, 0.6])
  for (const s of [-1, 1]) b.box('snow', PAL.snow, [s * 1.45, 0.4, -0.5], [0.6, 0.8, 1.4])
  // a pyramid of snowballs behind the wall
  let k = 0
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 3 - row; i++) {
      b.sph('snow', '#f4f6fb', [-0.3 + i * 0.25 + row * 0.12, 0.12 + row * 0.2, -0.65 + (k++ % 2) * 0.02], 0.12, 6)
    }
  b.cyl('snow', '#5c3a24', [0.9, 1.1, -0.1], 0.025, 1.3, 4, [0.2, 0, 0.1])
  b.box('bare', '#c8323c', [1.1, 1.65, -0.08], [0.4, 0.26, 0.01])
}

/** a ladder against a pole with a crate of spare bulbs (someone is fixing the lights) */
export function ladderScene(b: Bake) {
  b.push([0, 0, 0.45], [-0.18, 0, 0])
  for (const x of [-0.25, 0.25]) b.box('snow', '#8a5a3a', [x, 1.6, 0], [0.06, 3.2, 0.06])
  for (let i = 0; i < 9; i++) b.box('snow', '#8a5a3a', [0, 0.25 + i * 0.35, 0], [0.5, 0.04, 0.05])
  b.pop()
  crate(b, 0.5)
  for (let i = 0; i < 6; i++) b.bulb(BULB_COLS[i], [-0.15 + (i % 3) * 0.15, 0.5, -0.1 + Math.floor(i / 3) * 0.2], 0.05, 1.6)
  b.tor('bare', '#2b2a33', [0.6, 0.06, 0.1], 0.22, 0.02, [Math.PI / 2, 0, 0], Math.PI * 2, 3, 10)
}

// ---------------------------------------------------------------------------------------------------------
// a Christmas pyramid (8.5 m): a static frame with candles; tiers of figures and a propeller turn inside

const PYR = [
  { y: 0.66, r: 3.0 },
  { y: 2.5, r: 2.45 },
  { y: 4.2, r: 1.9 },
  { y: 5.7, r: 1.4 },
]
export function pyramidFrame(b: Bake) {
  const wood = '#7a4e32', gold = '#c9a23a'
  b.add('snow', G.cyl(8), wood, [0, 0.3, 0], [0, Math.PI / 8, 0], [3.3, 0.6, 3.3])
  b.add('snow', G.cyl(8), gold, [0, 0.62, 0], [0, Math.PI / 8, 0], [3.35, 0.05, 3.35])
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    const c = Math.cos(a), s = Math.sin(a)
    b.tube('snow', wood, [[c * 3.05, 0.6, s * 3.05], [c * 1.25, 6.6, s * 1.25]], 0.07, 1, 5)
    // candles on the corners of each ledge
    PYR.forEach((t, i) => {
      if (i === 0) return
      const r = 3.05 - (t.y - 0.6) * 0.3
      b.cyl('bare', PAL.candle, [c * r, t.y + 0.22, s * r], 0.06, 0.36, 8)
      b.cone('glow', '#ffcc66', [c * r, t.y + 0.48, s * r], 0.04, 0.13, 4, undefined, 3)
    })
    b.cyl('bare', PAL.candle, [c * 3.05, 0.88, s * 3.05], 0.07, 0.46, 8)
    b.cone('glow', '#ffcc66', [c * 3.05, 1.2, s * 3.05], 0.045, 0.15, 4, undefined, 3)
  }
  // ledges
  PYR.forEach((t, i) => {
    if (i === 0) return
    const r = 3.05 - (t.y - 0.6) * 0.3
    b.add('snow', G.cyl(8, 1, true), gold, [0, t.y, 0], [0, Math.PI / 8 * 0, 0], [r, 0.08, r])
  })
  b.add('snow', G.cyl(8), wood, [0, 6.65, 0], undefined, [1.35, 0.12, 1.35])
}

/** the turning part of the pyramid: tier discs with little figures, the shaft and the propeller */
export function pyramidRotor(b: Bake) {
  b.cyl('snow', '#5c3a24', [0, 4.0, 0], 0.07, 7.4, 6)
  const figs = (y: number, r: number, n: number, fn: (i: number) => void) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      b.push([Math.cos(a) * r, y, Math.sin(a) * r], Math.PI / 2 - a)
      fn(i)
      b.pop()
    }
  }
  PYR.forEach((t, k) => {
    const r = t.r - 0.35
    b.add('bare', G.cyl(16), '#c9a07a', [0, t.y + 0.1, 0], undefined, [r, 0.06, r])
    b.add('bare', G.cyl(16), (x, _y, z) => (Math.floor((Math.atan2(z, x) + 7) * 2.5) % 2 ? '#c8323c' : '#2f6b45'), [0, t.y + 0.06, 0], undefined, [r + 0.02, 0.04, r + 0.02])
    const y = t.y + 0.13
    if (k === 0) figs(y, r * 0.75, 5, (i) => {
      // reindeer
      const c = i % 2 ? '#8a5a3a' : '#a06a44'
      b.sph('bare', c, [0, 0.42, 0], [0.12, 0.1, 0.26], 6)
      b.sph('bare', c, [0, 0.58, 0.24], [0.07, 0.07, 0.09], 5)
      for (const [x, z] of [[0.06, 0.15], [-0.06, 0.15], [0.06, -0.15], [-0.06, -0.15]]) b.cyl('bare', c, [x, 0.17, z], 0.025, 0.34, 4)
      b.cyl('bare', '#e8dcc0', [0, 0.72, 0.22], 0.012, 0.2, 3, [0.5, 0, 0])
    })
    if (k === 1) figs(y, r * 0.72, 5, (i) => {
      // snowmen with coloured scarves
      b.sph('bare', '#f4f6fb', [0, 0.17, 0], 0.17, 7)
      b.sph('bare', '#f4f6fb', [0, 0.43, 0], 0.12, 7)
      b.tor('bare', ['#c8323c', '#2f6b45', '#2a4ea8', '#f0c040', '#7b2d8f'][i], [0, 0.34, 0], 0.1, 0.03, [Math.PI / 2, 0, 0], Math.PI * 2, 4, 8)
      b.cyl('bare', '#1d1c22', [0, 0.6, 0], 0.08, 0.14, 8)
    })
    if (k === 2) figs(y, r * 0.7, 4, () => {
      // angels with golden haloes
      b.cone('bare', '#f4efe6', [0, 0.3, 0], 0.16, 0.6, 8)
      b.sph('bare', '#f2d0b0', [0, 0.66, 0], 0.08, 6)
      b.tor('bare', '#e8b04a', [0, 0.8, 0], 0.07, 0.012, [Math.PI / 2, 0, 0], Math.PI * 2, 3, 10)
      for (const s of [-1, 1]) b.sph('bare', '#f8f4ec', [s * 0.12, 0.42, -0.08], [0.1, 0.16, 0.03], 6, [0, s * 0.5, 0])
    })
    if (k === 3) {
      b.cone('bare', PAL.needle, [0, y + 0.4, 0], 0.4, 0.8, 8)
      b.add('glow', G.star(5, 0.45, 0.06), '#ffd36a', [0, y + 0.9, 0], undefined, 0.12, 2.6)
    }
  })
  // the propeller
  b.cyl('snow', PAL.brass, [0, 7.75, 0], 0.16, 0.18, 10)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    b.push([Math.cos(a) * 1.0, 7.72, Math.sin(a) * 1.0], -a)
    b.box('bare', '#ecd8a8', [0, 0, 0], [1.5, 0.03, 0.42], [0.45, 0, 0])
    b.pop()
  }
  b.add('glow', G.star(5, 0.45, 0.1), '#ffd36a', [0, 8.2, 0], [0, Math.PI / 2, 0], 0.26, 2.6)
}
