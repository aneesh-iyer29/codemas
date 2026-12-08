/**
 * Hollyberry Village's buildings, each merged from coloured parts (asm.ts): five cottage designs, the shops on
 * Market Row, Christmas-market stalls and the farmsteads up on the backdrop hills. Every building faces +Z (its
 * door side); y = 0 is the ground at its centre, and a stone plinth runs 1 m down so it can be sunk on slopes.
 */
import { Asm, type Col, G } from './asm'

export const PAL = {
  cream: '#efe2c6',
  creamDk: '#dccbaa',
  plaster: '#f3ead8',
  timber: '#6b4a33',
  timberDk: '#4a3222',
  brick: '#a5503d',
  brickDk: '#86402f',
  stone: '#a49d90',
  stoneDk: '#7c766c',
  stoneLt: '#c9c2b4',
  red: '#9e3030',
  redLt: '#c23a36',
  falu: '#8e2f25',
  green: '#2f5e46',
  greenLt: '#3f7a58',
  holly: '#2e6b3a',
  hollyDk: '#1f4d2a',
  berry: '#c41e3a',
  gold: '#e8b04a',
  window: '#ffd99a',
  warm: '#ffb86a',
  snow: '#f6f7fa',
  white: '#f4f1ea',
  roofRed: '#8f3a2e',
  roofGreen: '#2f5546',
  roofSlate: '#58606c',
  roofBrown: '#5e4335',
  ochre: '#d6a24a',
  navy: '#2e4a7a',
  pink: '#e7a6b4',
  iron: '#2a2b30',
  wood: '#9a7350',
  woodLt: '#c49a6c',
  ice: '#dcecf6',
  bulbs: ['#ff5a4a', '#ffd27a', '#6fd06a', '#6aa8ff', '#ffffff'] as string[],
}
const P = PAL
const FL = 0.25 // floor level (top of the plinth)

// ---------------------------------------------------------------------------------------------------------
// details shared by the buildings (all in the current frame, facing +Z)

/** a glowing window with a frame, glazing bars, optional shutters and a window box; centred at (x, y) on the wall z */
export function windowAt(a: Asm, x: number, y: number, z: number, o: { w?: number; h?: number; frame?: Col; shutter?: Col; box?: boolean; glow?: Col; k?: number; arch?: boolean } = {}) {
  const w = o.w ?? 0.9, h = o.h ?? 1.05, f = o.frame ?? P.white
  a.quad('glow', o.glow ?? P.window, [x, y, z + 0.02], w, h, 0, o.k ?? 2.1)
  if (o.arch) a.add('glow', G.semi(), o.glow ?? P.window, [x, y + h / 2, z + 0.02], 0, [w / 2, w / 2, 1], o.k ?? 2.1)
  a.box('snow', f, [x, y + h / 2 + (o.arch ? w / 2 : 0) + 0.05, z + 0.04], [w + 0.22, 0.1, 0.1])
  a.box('snow', f, [x, y - h / 2 - 0.06, z + 0.07], [w + 0.32, 0.1, 0.22])
  a.box('snow', f, [x - w / 2 - 0.04, y, z + 0.04], [0.08, h, 0.08])
  a.box('snow', f, [x + w / 2 + 0.04, y, z + 0.04], [0.08, h, 0.08])
  a.box('snow', f, [x, y, z + 0.05], [0.05, h, 0.05])
  a.box('snow', f, [x, y + h * 0.15, z + 0.05], [w, 0.05, 0.05])
  if (o.shutter) for (const s of [-1, 1]) a.box('snow', o.shutter, [x + s * (w / 2 + 0.28), y, z + 0.05], [0.4, h + 0.04, 0.06])
  if (o.box) {
    a.box('snow', P.timber, [x, y - h / 2 - 0.25, z + 0.2], [w + 0.12, 0.22, 0.26])
    for (let i = 0; i < 3; i++) a.blob('snow', P.holly, [x - w / 3 + (i * w) / 3, y - h / 2 - 0.08, z + 0.22], [0.2, 0.14, 0.14])
    a.sph('bare', P.berry, [x - w / 6, y - h / 2 - 0.02, z + 0.32], 0.05, [5, 4])
    a.sph('bare', P.berry, [x + w / 5, y - h / 2 - 0.03, z + 0.33], 0.05, [5, 4])
  }
}

/** a holly wreath with a red bow, facing +Z, centred at pos */
export function wreath(a: Asm, pos: [number, number, number], R = 0.32) {
  a.torus('snow', P.holly, pos, R, R * 0.34, 0, [5, 12])
  for (let i = 0; i < 5; i++) {
    const t = 0.9 + i * 1.15
    a.sph('bare', P.berry, [pos[0] + Math.cos(t) * R, pos[1] + Math.sin(t) * R, pos[2] + R * 0.3], R * 0.12, [5, 4])
  }
  a.blob('bare', P.berry, [pos[0] - R * 0.28, pos[1] - R, pos[2] + 0.06], [R * 0.3, R * 0.2, R * 0.12])
  a.blob('bare', P.berry, [pos[0] + R * 0.28, pos[1] - R, pos[2] + 0.06], [R * 0.3, R * 0.2, R * 0.12])
  a.box('bare', P.berry, [pos[0] - R * 0.15, pos[1] - R * 1.45, pos[2] + 0.05], [R * 0.16, R * 0.75, 0.03], [0, 0, 0.3])
  a.box('bare', P.berry, [pos[0] + R * 0.15, pos[1] - R * 1.45, pos[2] + 0.05], [R * 0.16, R * 0.75, 0.03], [0, 0, -0.3])
}

/** a front door with frame, wreath and step, centred at x on the wall z */
export function door(a: Asm, x: number, z: number, color: Col, o: { w?: number; h?: number; wreath?: boolean; fan?: boolean } = {}) {
  const w = o.w ?? 1.05, h = o.h ?? 2.05
  a.box('snow', P.timberDk, [x, FL + h / 2 + 0.04, z + 0.02], [w + 0.24, h + 0.14, 0.1])
  a.box('snow', color, [x, FL + h / 2, z + 0.06], [w, h, 0.08])
  a.box('snow', color, [x, FL + h * 0.72, z + 0.11], [w * 0.7, h * 0.32, 0.04])
  a.box('snow', color, [x, FL + h * 0.28, z + 0.11], [w * 0.7, h * 0.32, 0.04])
  a.sph('snow', P.gold, [x + w * 0.36, FL + h * 0.48, z + 0.14], 0.05, [5, 4])
  if (o.fan) {
    a.add('glow', G.semi(), P.window, [x, FL + h + 0.1, z + 0.03], 0, [w / 2, w / 2, 1], 2.0)
  }
  if (o.wreath !== false) wreath(a, [x, FL + h * 0.78, z + 0.16], 0.3)
  a.box('snow', P.stone, [x, 0.1, z + 0.38], [w + 0.7, 0.26, 0.62])
}

/** a string of coloured bulbs from p0 to p1, sagging in the middle */
export function lights(a: Asm, p0: [number, number, number], p1: [number, number, number], n: number, sag = 0.18, r = 0.055, k = 2.6) {
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const y = p0[1] + (p1[1] - p0[1]) * t - Math.sin(t * Math.PI) * sag
    a.blob('glow', P.bulbs[i % 4], [p0[0] + (p1[0] - p0[0]) * t, y, p0[2] + (p1[2] - p0[2]) * t], r, 0, 0, k)
  }
}

/** icicles hanging along an eave from x0 to x1 at height y, depth z */
export function icicles(a: Asm, x0: number, x1: number, y: number, z: number, n: number, seed = 1) {
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const len = 0.18 + (((i * 7 + seed * 3) % 5) / 5) * 0.32
    a.cone('snow', P.ice, [x0 + (x1 - x0) * t, y - len / 2, z], 0.045, len, 4, [Math.PI, 0, 0])
  }
}

/** a chimney rising from y0 to y1 at (x, z) */
export function chimney(a: Asm, x: number, z: number, y0: number, y1: number, color: Col = P.brick, w = 0.8) {
  a.box('snow', color, [x, (y0 + y1) / 2, z], [w, y1 - y0, w])
  a.box('snow', P.stoneDk, [x, y1 + 0.08, z], [w + 0.18, 0.16, w + 0.18])
  a.cyl('snow', '#3d3634', [x, y1 + 0.3, z], 0.15, 0.17, 0.32, 6)
}

/** a wall lantern: black box with a warm glow, on a bracket */
export function wallLantern(a: Asm, x: number, y: number, z: number) {
  a.box('snow', P.iron, [x, y + 0.26, z + 0.16], [0.07, 0.07, 0.3])
  a.box('snow', P.iron, [x, y + 0.24, z + 0.3], [0.24, 0.06, 0.24])
  a.box('glow', P.warm, [x, y, z + 0.3], [0.17, 0.3, 0.17], 0, 2.8)
  a.box('snow', P.iron, [x, y - 0.18, z + 0.3], [0.22, 0.06, 0.22])
}

/** foundation: stone plinth from 1 m under the ground to the floor level */
function plinth(a: Asm, w: number, d: number, color: Col = P.stone) {
  a.box('snow', color, [0, (FL - 1.05) / 2, 0], [w + 0.3, FL + 1.05, d + 0.3])
}

// ---------------------------------------------------------------------------------------------------------
// Cottages

/** A: cream plaster cottage, timber corners, red roof, two front windows with shutters and window boxes. */
export function cottageA() {
  const a = new Asm()
  const W = 7.2, D = 6.2, H = 3.3, top = FL + H
  plinth(a, W, D)
  a.box('snow', P.cream, [0, FL + H / 2, 0], [W, H, D])
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) a.box('snow', P.timber, [sx * W / 2, FL + H / 2, sz * D / 2], [0.24, H, 0.24])
  for (const sz of [-1, 1]) a.box('snow', P.timber, [0, top - 0.12, sz * D / 2], [W + 0.1, 0.24, 0.28])
  const rise = a.roof({ w: W, d: D, y: top, pitch: 0.8, over: 0.5, color: P.roofRed, wall: P.cream })
  chimney(a, 2.3, -1.2, top, top + rise + 0.9)
  door(a, 0, D / 2, P.green)
  // a little porch canopy over the door
  for (const s of [-1, 1]) a.box('snow', P.roofRed, [s * 0.42, FL + 2.62, D / 2 + 0.42], [0.95, 0.1, 0.9], [0, 0, s * -0.55])
  for (const s of [-1, 1]) a.box('snow', P.timber, [s * 0.75, FL + 2.3, D / 2 + 0.3], [0.08, 0.5, 0.5], [0.6, 0, 0])
  windowAt(a, -2.25, FL + 1.55, D / 2, { shutter: P.green, box: true })
  windowAt(a, 2.25, FL + 1.55, D / 2, { shutter: P.green, box: true })
  a.at([W / 2, 0, 0], Math.PI / 2, () => {
    windowAt(a, 0, FL + 1.55, 0, { shutter: P.green })
    windowAt(a, 0, top + 1.0, 0, { w: 0.7, h: 0.8 })
  })
  a.at([-W / 2, 0, 0], -Math.PI / 2, () => {
    windowAt(a, 0.6, FL + 1.55, 0, { shutter: P.green })
    windowAt(a, 0, top + 1.0, 0, { w: 0.7, h: 0.8 })
  })
  a.at([0, 0, -D / 2], Math.PI, () => windowAt(a, 1.6, FL + 1.55, 0, {}))
  wallLantern(a, 1.0, FL + 1.9, D / 2)
  const ey = top - 0.5 * Math.tan(0.8)
  lights(a, [-W / 2 - 0.3, ey - 0.08, D / 2 + 0.46], [W / 2 + 0.3, ey - 0.08, D / 2 + 0.46], 16, 0.12)
  icicles(a, -W / 2, W / 2, ey - 0.1, D / 2 + 0.5, 12, 1)
  return a.build()
}

/** B: two-storey timber-frame house: brick ground floor, jettied plaster upper floor, green roof, stone chimney. */
export function cottageB() {
  const a = new Asm()
  const W = 7.6, D = 6.4, H1 = 2.7, H2 = 2.4
  const y1 = FL + H1, y2 = y1 + 0.24 + H2
  plinth(a, W, D, P.stoneDk)
  a.box('snow', P.brick, [0, FL + H1 / 2, 0], [W, H1, D])
  a.box('snow', P.timberDk, [0, y1 + 0.12, 0], [W + 0.7, 0.24, D + 0.7])
  a.box('snow', P.plaster, [0, y1 + 0.24 + H2 / 2, 0], [W + 0.5, H2, D + 0.5])
  // the upper floor's timber frame (front and back)
  for (const sz of [-1, 1]) {
    const z = sz * (D / 2 + 0.27)
    for (let i = 0; i <= 6; i++) a.box('snow', P.timberDk, [-(W + 0.5) / 2 + (i * (W + 0.5)) / 6, y1 + 0.24 + H2 / 2, z], [0.18, H2, 0.06])
    a.box('snow', P.timberDk, [0, y1 + 0.24 + H2 * 0.45, z], [W + 0.5, 0.14, 0.06])
    for (const i of [0, 5]) {
      const x0 = -(W + 0.5) / 2 + (i * (W + 0.5)) / 6, x1 = x0 + (W + 0.5) / 6
      a.bar('snow', P.timberDk, [x0, y1 + 0.3, z], [x1, y2 - 0.1, z], 0.14, 0.06)
    }
  }
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 + 0.27)
    for (let i = 0; i <= 4; i++) a.box('snow', P.timberDk, [x, y1 + 0.24 + H2 / 2, -(D + 0.5) / 2 + (i * (D + 0.5)) / 4], [0.06, H2, 0.18])
  }
  const rise = a.roof({ w: W + 0.5, d: D + 0.5, y: y2, pitch: 0.82, over: 0.45, color: P.roofGreen, wall: P.plaster })
  // stone chimney up the right gable
  a.box('snow', P.stoneDk, [W / 2 + 0.75, (y2 + rise + 1.2) / 2, -0.6], [1.0, y2 + rise + 1.2, 1.1])
  a.box('snow', P.stone, [W / 2 + 0.75, y2 + rise + 1.28, -0.6], [1.2, 0.16, 1.3])
  a.cyl('snow', '#3d3634', [W / 2 + 0.75, y2 + rise + 1.5, -0.6], 0.16, 0.18, 0.34, 6)
  door(a, -1.2, D / 2, P.red)
  windowAt(a, 1.6, FL + 1.45, D / 2, { w: 1.4, h: 1.15, frame: P.cream, box: true })
  windowAt(a, -3.0, FL + 1.45, D / 2, { w: 0.7, h: 1.0, frame: P.cream })
  for (const x of [-2.5, 0, 2.5]) windowAt(a, x, y1 + 0.24 + H2 * 0.5, D / 2 + 0.25, { w: 0.8, h: 0.95, frame: P.timberDk })
  for (const x of [-1.6, 1.6]) a.at([0, 0, -D / 2 - 0.25], Math.PI, () => windowAt(a, x, y1 + 0.24 + H2 * 0.5, 0, { w: 0.8, h: 0.95, frame: P.timberDk }))
  a.at([-W / 2 - 0.25, 0, 0], -Math.PI / 2, () => {
    windowAt(a, 0, y1 + 0.24 + H2 * 0.5, 0, { w: 0.8, h: 0.95, frame: P.timberDk })
    windowAt(a, 0, y2 + 1.1, 0, { w: 0.6, h: 0.75, frame: P.timberDk })
  })
  a.at([-W / 2, 0, 0], -Math.PI / 2, () => windowAt(a, 1.2, FL + 1.45, 0, { frame: P.cream }))
  wallLantern(a, -0.2, FL + 1.95, D / 2)
  const ey = y2 - 0.45 * Math.tan(0.82)
  lights(a, [-(W + 0.5) / 2 - 0.3, ey - 0.08, (D + 0.5) / 2 + 0.42], [(W + 0.5) / 2 + 0.3, ey - 0.08, (D + 0.5) / 2 + 0.42], 16, 0.12)
  icicles(a, -(W + 0.5) / 2, (W + 0.5) / 2, ey - 0.1, (D + 0.5) / 2 + 0.46, 13, 2)
  // a garland along the jetty beam
  for (let i = 0; i < 9; i++) a.blob('snow', P.holly, [-W / 2 + (i * W) / 8, y1 + 0.02 - Math.sin((i / 8) * Math.PI * 4) ** 2 * 0.12, D / 2 + 0.42], [0.22, 0.14, 0.12])
  return a.build()
}

/** C: single-storey brick cottage with white quoins, a dormer, slate roof, a fanlight over the door. */
export function cottageC() {
  const a = new Asm()
  const W = 6.6, D = 7.0, H = 3.1, top = FL + H, pitch = 0.72
  plinth(a, W, D)
  a.box('snow', P.brick, [0, FL + H / 2, 0], [W, H, D])
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const y = FL + 0.3 + i * 0.62
        const big = i % 2 === 0
        a.box('snow', P.stoneLt, [sx * (W / 2 - (big ? 0.12 : 0.08)), y, sz * (D / 2 + 0.02)], [big ? 0.5 : 0.34, 0.3, 0.08])
        a.box('snow', P.stoneLt, [sx * (W / 2 + 0.02), y, sz * (D / 2 - (big ? 0.08 : 0.12))], [0.08, 0.3, big ? 0.34 : 0.5])
      }
  const rise = a.roof({ w: W, d: D, y: top, pitch, over: 0.45, color: P.roofSlate, wall: P.brick })
  chimney(a, -W / 2 + 1.0, 0, top, top + rise + 0.8, P.brickDk, 0.9)
  chimney(a, W / 2 - 1.0, 0, top, top + rise + 0.6, P.brickDk, 0.7)
  // dormer on the front slope
  const dz = D / 4 + 0.1, dy = top + (D / 2 - dz) * Math.tan(pitch)
  a.box('snow', P.white, [0, dy + 0.55, dz + 0.2], [1.7, 1.5, 1.6])
  a.at([0, dy + 1.3, dz + 0.2], Math.PI / 2, () => a.roof({ w: 1.6, d: 1.7, y: 0, pitch: 0.7, over: 0.2, color: P.roofSlate, wall: P.white, thick: 0.14, snowK: 0.7 }))
  windowAt(a, 0, dy + 0.62, dz + 1.0, { w: 0.8, h: 0.8 })
  door(a, 0, D / 2, P.greenLt, { fan: true })
  a.box('snow', P.white, [0, FL + 1.1, D / 2 + 0.03], [1.55, 2.4, 0.06])
  for (const x of [-2.1, 2.1]) windowAt(a, x, FL + 1.55, D / 2, { shutter: P.red, box: x < 0 })
  a.at([W / 2, 0, 0], Math.PI / 2, () => windowAt(a, -1.2, FL + 1.55, 0, { shutter: P.red }))
  a.at([-W / 2, 0, 0], -Math.PI / 2, () => windowAt(a, 1.2, FL + 1.55, 0, { shutter: P.red }))
  a.at([0, 0, -D / 2], Math.PI, () => {
    windowAt(a, -1.5, FL + 1.55, 0, {})
    windowAt(a, 1.5, FL + 1.55, 0, {})
  })
  const ey = top - 0.45 * Math.tan(pitch)
  lights(a, [-W / 2 - 0.3, ey - 0.06, D / 2 + 0.42], [W / 2 + 0.3, ey - 0.06, D / 2 + 0.42], 14, 0.1)
  icicles(a, -W / 2, W / 2, ey - 0.08, D / 2 + 0.44, 11, 3)
  return a.build()
}

/**
 * D and E: gable-fronted wooden houses with a steep roof. D is falu red with white trim and a porch with a bench;
 * E is ochre with green trim and a woodshed lean-to.
 */
function gableHouse(kind: 'D' | 'E') {
  const a = new Asm()
  const W = 5.8, D = 6.6, H = 3.5, top = FL + H, pitch = 0.95
  const wall = kind === 'D' ? P.falu : P.ochre
  const trim = kind === 'D' ? P.white : P.green
  const roofC = kind === 'D' ? '#4b4440' : P.roofRed
  plinth(a, W, D, P.stoneDk)
  a.box('snow', wall, [0, FL + H / 2, 0], [W, H, D])
  // siding lines
  for (let i = 1; i < 9; i++) for (const sz of [-1, 1]) a.box('snow', kind === 'D' ? '#7a271f' : '#bd8c3c', [0, FL + i * 0.4, sz * (D / 2 + 0.01)], [W, 0.04, 0.02])
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) a.box('snow', trim, [sx * W / 2, FL + H / 2, sz * D / 2], [0.18, H, 0.18])
  // roof ridge along z: the gable faces the front
  const rise = (W / 2) * Math.tan(pitch)
  a.at([0, 0, 0], Math.PI / 2, () => a.roof({ w: D, d: W, y: top, pitch, over: 0.4, color: roofC, wall }))
  // gable trim boards
  for (const sz of [-1, 1])
    for (const s of [-1, 1]) a.bar('snow', trim, [s * (W / 2 + 0.35), top - 0.3, sz * (D / 2 + 0.42)], [0, top + rise + 0.12, sz * (D / 2 + 0.42)], 0.16, 0.1)
  chimney(a, -1.0, -D / 2 + 1.4, top, top + rise + 0.3, P.brick, 0.7)
  windowAt(a, 0, top + rise * 0.38, D / 2, { w: 0.8, h: 0.9, frame: trim })
  windowAt(a, 1.65, FL + 1.55, D / 2, { frame: trim, shutter: kind === 'D' ? P.green : P.red, box: true })
  door(a, -1.2, D / 2, kind === 'D' ? P.green : P.red, { w: 0.95 })
  for (const s of [-1, 1]) a.at([s * W / 2, 0, 0], s * Math.PI / 2, () => {
    windowAt(a, -1.3, FL + 1.55, 0, { frame: trim })
    windowAt(a, 1.3, FL + 1.55, 0, { frame: trim })
  })
  a.at([0, 0, -D / 2], Math.PI, () => windowAt(a, 0, top + rise * 0.38, 0, { w: 0.7, h: 0.8, frame: trim }))
  if (kind === 'D') {
    // porch: two posts, a little roof, a bench and a lantern
    const pz = D / 2 + 1.1
    for (const x of [-2.4, 0.1]) a.post('snow', P.white, [x, FL, pz + 0.55], [0.14, 2.35, 0.14])
    a.box('snow', P.wood, [-1.15, FL - 0.05, pz], [3.0, 0.14, 1.5])
    for (const s of [-1, 1]) a.box('snow', roofC, [-1.15, FL + 2.55, pz + 0.05], [3.2, 0.12, 1.75], [s > 0 ? 0.32 : 0.3, 0, 0])
    a.post('snow', P.wood, [-1.9, FL, pz + 0.1], [1.0, 0.45, 0.4])
    // cookies and a glass of milk left out on the porch bench
    a.cyl('bare', P.white, [-2.05, FL + 0.46, pz + 0.1], 0.15, 0.13, 0.02, 10)
    for (let i = 0; i < 3; i++) a.cyl('bare', '#b9773e', [-2.1 + (i % 2) * 0.08, FL + 0.48 + i * 0.015, pz + 0.06 + i * 0.04], 0.045, 0.045, 0.015, 8)
    a.cyl('bare', '#f7f5ef', [-1.72, FL + 0.51, pz + 0.12], 0.035, 0.03, 0.12, 8)
    wallLantern(a, 0.25, FL + 1.95, D / 2)
  } else {
    // woodshed lean-to on the right with a stack of logs
    const x = W / 2 + 0.9
    a.post('snow', P.timberDk, [x + 0.7, 0, 1.6], [0.14, 2.0, 0.14])
    a.post('snow', P.timberDk, [x + 0.7, 0, -1.6], [0.14, 2.0, 0.14])
    a.box('snow', roofC, [x, 2.25, 0], [2.2, 0.12, 3.8], [0, 0, -0.3])
    for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) a.cyl('snow', i % 2 ? '#8a6446' : '#a07a55', [x - 0.1 + (r % 2) * 0.1, 0.22 + r * 0.36, -1.25 + i * 0.5], 0.17, 0.17, 1.4, 6, [Math.PI / 2, 0, 0])
    wallLantern(a, -0.25, FL + 1.95, D / 2)
  }
  const ey = top - 0.3
  lights(a, [-W / 2 - 0.25, ey, D / 2 + 0.45], [0, top + rise - 0.1, D / 2 + 0.45], 7, 0.04)
  lights(a, [0, top + rise - 0.1, D / 2 + 0.45], [W / 2 + 0.25, ey, D / 2 + 0.45], 7, 0.04)
  for (const s of [-1, 1]) a.at([s * (W / 2 + 0.36), 0, 0], Math.PI / 2, () => icicles(a, -D / 2, D / 2, top - 0.4 * Math.tan(pitch) - 0.05, 0, 10, s > 0 ? 4 : 5))
  return a.build()
}
export function cottageD() {
  return gableHouse('D')
}
export function cottageE() {
  return gableHouse('E')
}

/** A farmstead for the backdrop hills: a white farmhouse and a red barn with a haystack, readable from far off. */
export function farmstead() {
  const a = new Asm()
  // house
  a.box('snow', P.stone, [0, -0.6, 0], [8.4, 1.6, 6.4])
  a.box('snow', P.white, [0, 2.0, 0], [8, 3.6, 6])
  a.roof({ w: 8, d: 6, y: 3.8, pitch: 0.75, over: 0.5, color: P.roofRed, wall: P.white })
  chimney(a, 2.6, -1, 3.8, 7.4)
  for (const x of [-2.6, -0.4, 2.0]) a.quad('glow', P.window, [x, 2.0, 3.03], 1.0, 1.1, 0, 2.3)
  for (const x of [-1.6, 1.6]) a.at([0, 0, -3], Math.PI, () => a.quad('glow', P.window, [x, 2.0, 0.03], 1.0, 1.1, 0, 2.3))
  a.at([4, 0, 0], Math.PI / 2, () => a.quad('glow', P.window, [0, 4.6, 0.03], 0.9, 0.9, 0, 2.3))
  a.box('snow', P.green, [1.0, 1.15, 3.03], [1.0, 2.0, 0.06])
  // barn
  a.push([-10.5, 0, -2], 0.15)
  a.box('snow', P.stone, [0, -0.6, 0], [7.4, 1.6, 10.4])
  a.box('snow', '#a33a2e', [0, 2.4, 0], [7, 4.8, 10])
  a.at([0, 0, 0], Math.PI / 2, () => a.roof({ w: 10, d: 7, y: 4.8, pitch: 0.85, over: 0.4, color: '#5b4438', wall: '#a33a2e' }))
  a.box('snow', P.white, [0, 2.0, 5.02], [3.2, 3.8, 0.06])
  a.box('snow', '#a33a2e', [0, 2.0, 5.06], [2.8, 3.4, 0.06])
  a.quad('glow', P.warm, [0, 6.0, 5.05], 0.8, 0.8, 0, 2.0)
  a.pop()
  // haystack and a fence
  a.blob('snow', '#d2b064', [5.6, 0.9, -2.5], [1.8, 1.6, 1.8], 1)
  for (let i = 0; i < 6; i++) a.post('snow', P.timber, [-6 + i * 2.6, 0, 5.5], [0.14, 1.2, 0.14])
  a.box('snow', P.timber, [0.5, 0.9, 5.5], [13, 0.1, 0.08])
  a.box('snow', P.timber, [0.5, 0.5, 5.5], [13, 0.1, 0.08])
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Market Row: shops facing the plaza (front +Z)

type ShopKind = 'bakery' | 'toys' | 'sweets' | 'post'

/** A two-storey shop with a big glowing display window, an awning, a painted fascia and a hanging sign with an icon. */
export function shop(kind: ShopKind) {
  const a = new Asm()
  const W = 8.4, D = 7.6, H1 = 3.4, H2 = 2.8
  const y1 = FL + H1, y2 = y1 + H2
  const C = {
    bakery: { wall: P.cream, trim: P.timber, roof: P.roofBrown, a1: P.redLt, a2: P.white, door: P.timber },
    toys: { wall: '#b8382f', trim: P.green, roof: P.roofGreen, a1: P.green, a2: P.white, door: P.green },
    sweets: { wall: P.pink, trim: P.white, roof: '#8a3b52', a1: '#d8436b', a2: P.white, door: '#d8436b' },
    post: { wall: P.navy, trim: P.white, roof: P.roofSlate, a1: P.red, a2: P.red, door: P.red },
  }[kind]
  plinth(a, W, D)
  a.box('snow', C.wall, [0, FL + (H1 + H2) / 2, 0], [W, H1 + H2, D])
  for (const sx of [-1, 1]) a.box('snow', C.trim, [sx * W / 2, FL + (H1 + H2) / 2, D / 2], [0.3, H1 + H2, 0.3])
  a.box('snow', C.trim, [0, y1, D / 2 + 0.06], [W + 0.1, 0.3, 0.2])
  // the gable faces the street
  const rise = (W / 2) * Math.tan(0.78)
  a.at([0, 0, 0], Math.PI / 2, () => a.roof({ w: D, d: W, y: y2, pitch: 0.78, over: 0.45, color: C.roof, wall: C.wall }))
  chimney(a, -2.2, -2, y2, y2 + rise + 0.6, P.brickDk)
  // fascia board (the painted sign band) and the display window
  a.box('snow', C.trim, [0, y1 - 0.55, D / 2 + 0.12], [W - 1.0, 0.7, 0.12])
  a.box('bare', kind === 'post' ? P.gold : C.wall, [0, y1 - 0.55, D / 2 + 0.19], [W - 1.5, 0.42, 0.03])
  a.quad('glow', P.window, [1.3, FL + 1.4, D / 2 + 0.03], 3.6, 1.9, 0, 2.2)
  a.box('snow', C.trim, [1.3, FL + 0.38, D / 2 + 0.15], [3.9, 0.3, 0.3])
  for (const x of [-0.5, 1.3, 3.1]) a.box('snow', C.trim, [x, FL + 1.4, D / 2 + 0.06], [0.1, 1.95, 0.08])
  // goods in the window
  if (kind === 'bakery') for (let i = 0; i < 5; i++) a.cyl('bare', i % 2 ? '#c98a4a' : '#f0d9b5', [-0.2 + i * 0.75, FL + 0.75, D / 2 - 0.1], 0.28, 0.3, 0.3, 8)
  if (kind === 'toys') for (let i = 0; i < 6; i++) a.box('bare', P.bulbs[i % 4], [-0.3 + i * 0.6, FL + 0.7 + (i % 2) * 0.3, D / 2 - 0.12], [0.36, 0.36, 0.2])
  if (kind === 'sweets') for (let i = 0; i < 5; i++) a.sph('glow', i % 2 ? '#ff9ab8' : '#fff1a8', [-0.2 + i * 0.75, FL + 0.8, D / 2 - 0.1], 0.2, [6, 5], 0, 1.6)
  if (kind === 'post') for (let i = 0; i < 4; i++) a.box('bare', i % 2 ? '#c9a77a' : '#e6d3b3', [-0.1 + i * 0.85, FL + 0.7, D / 2 - 0.12], [0.6, 0.42, 0.3])
  // door on the left with a wreath
  door(a, -2.6, D / 2, C.door, { h: 2.3 })
  // the awning over the window: stripes
  for (let i = 0; i < 8; i++) {
    const x = 1.3 - 1.9 + 0.475 / 2 + i * 0.475
    a.box('bare', i % 2 ? C.a2 : C.a1, [x, FL + 2.75, D / 2 + 0.6], [0.475, 0.06, 1.25], [0.45, 0, 0])
  }
  for (let i = 0; i < 8; i++) a.box('bare', i % 2 ? C.a2 : C.a1, [1.3 - 1.9 + 0.475 / 2 + i * 0.475, FL + 2.38, D / 2 + 1.14], [0.475, 0.22, 0.04])
  // upper windows
  for (const x of [-2.2, 0.4, 2.8]) windowAt(a, x, y1 + 1.35, D / 2, { w: 0.85, h: 1.1, frame: C.trim, box: x !== 0.4 })
  windowAt(a, 0, y2 + rise * 0.4, D / 2, { w: 0.8, h: 0.8, frame: C.trim, arch: true })
  for (const s of [-1, 1]) a.at([s * W / 2, 0, 0], s * Math.PI / 2, () => {
    windowAt(a, 0, FL + 1.55, 0, { frame: C.trim })
    windowAt(a, 0, y1 + 1.35, 0, { frame: C.trim })
  })
  // hanging sign on a bracket with the shop's icon
  a.push([-W / 2 + 0.2, y1 + 0.9, D / 2 + 0.2])
  a.box('snow', P.iron, [0, 0.55, 0.65], [0.06, 0.06, 1.3])
  a.box('snow', P.iron, [0, 0.25, 0.25], [0.05, 0.6, 0.05], [0.9, 0, 0])
  a.box('snow', P.white, [0, -0.15, 0.9], [0.08, 0.95, 0.95])
  a.box('bare', C.a1, [0, -0.15, 0.9], [0.1, 0.8, 0.8])
  a.at([0, -0.15, 0.9], Math.PI / 2, () => signIcon(a, kind))
  a.pop()
  // lights along the eaves and the gable
  const ey = y2 - 0.25
  lights(a, [-W / 2 - 0.3, ey, D / 2 + 0.5], [0, y2 + rise, D / 2 + 0.5], 9, 0.05)
  lights(a, [0, y2 + rise, D / 2 + 0.5], [W / 2 + 0.3, ey, D / 2 + 0.5], 9, 0.05)
  lights(a, [-W / 2 + 0.6, FL + 3.25, D / 2 + 0.25], [W / 2 - 0.6, FL + 3.25, D / 2 + 0.25], 14, 0.1)
  return a.build()
}

/** the icon on a shop's hanging sign, drawn on both faces (the board lies in the local xy plane) */
function signIcon(a: Asm, kind: ShopKind) {
  for (const z of [0.06, -0.06]) {
    if (kind === 'bakery') {
      a.torus('bare', P.gold, [-0.13, 0.04, z], 0.15, 0.05, 0, [4, 10])
      a.torus('bare', P.gold, [0.13, 0.04, z], 0.15, 0.05, 0, [4, 10])
      a.torus('bare', P.gold, [0, -0.12, z], 0.12, 0.05, 0, [4, 10])
    } else if (kind === 'toys') {
      // a rocking horse
      a.box('bare', '#f0e2c0', [0, 0.05, z], [0.4, 0.16, 0.04])
      a.box('bare', '#f0e2c0', [0.2, 0.2, z], [0.1, 0.24, 0.04], [0, 0, -0.4])
      a.box('bare', '#f0e2c0', [0.27, 0.3, z], [0.16, 0.1, 0.04])
      a.torus('bare', P.gold, [0, -0.15, z], 0.28, 0.025, [0, 0, Math.PI], [3, 10], Math.PI)
    } else if (kind === 'sweets') {
      a.cyl('bare', P.white, [0, -0.12, z], 0.025, 0.025, 0.32, 5)
      a.cyl('bare', '#ff6f9a', [0, 0.1, z], 0.17, 0.17, 0.05, 12, [Math.PI / 2, 0, 0])
      a.torus('bare', P.white, [0, 0.1, z], 0.1, 0.022, 0, [3, 10])
    } else {
      a.box('bare', P.white, [0, 0.02, z], [0.48, 0.32, 0.04])
      a.box('bare', '#c9c2b4', [-0.11, 0.07, z * 1.3], [0.3, 0.04, 0.03], [0, 0, -0.55])
      a.box('bare', '#c9c2b4', [0.11, 0.07, z * 1.3], [0.3, 0.04, 0.03], [0, 0, 0.55])
      a.sph('bare', P.berry, [0, 0.0, z * 1.5], 0.06, [6, 4])
    }
  }
}

/** A Christmas-market stall: a wooden hut with an open counter, a coloured roof, lights and glowing wares. */
export function stall(variant: 0 | 1) {
  const a = new Asm()
  const W = 3.4, D = 2.4, H = 2.3
  const roofC = variant ? P.roofGreen : P.roofRed
  a.box('snow', P.wood, [0, -0.2, 0], [W + 0.1, 0.6, D + 0.1])
  // back and sides
  a.box('snow', P.woodLt, [0, 0.1 + H / 2, -D / 2 + 0.06], [W, H, 0.12])
  for (const s of [-1, 1]) a.box('snow', P.woodLt, [s * (W / 2 - 0.06), 0.1 + H / 2, 0], [0.12, H, D])
  for (const s of [-1, 1]) a.box('snow', P.timber, [s * W / 2, 0.1 + H / 2, D / 2], [0.16, H, 0.16])
  // counter
  a.box('snow', P.timber, [0, 0.58, D / 2 - 0.15], [W - 0.2, 1.0, 0.3])
  a.box('snow', P.wood, [0, 1.12, D / 2 - 0.08], [W, 0.08, 0.5])
  // roof
  a.at([0, 0, 0], 0, () => a.roof({ w: W, d: D, y: 0.1 + H, pitch: 0.6, over: 0.55, color: roofC, wall: P.woodLt, thick: 0.16, snowK: 0.85 }))
  // wares: glowing baubles and candles, gingerbread hearts
  const glowC = variant ? ['#ffcf6a', '#ffefc0', '#ffb04a'] : ['#ff5a4a', '#ffd27a', '#6aa8ff', '#6fd06a']
  for (let i = 0; i < 7; i++) {
    const x = -W / 2 + 0.45 + i * ((W - 0.9) / 6)
    a.beam('snow', '#444', [x, 0.1 + H - 0.05, D / 2 - 0.25], [x, 0.1 + H - 0.4 - (i % 3) * 0.1, D / 2 - 0.25], 0.008, 3)
    a.blob('glow', glowC[i % glowC.length], [x, 0.1 + H - 0.48 - (i % 3) * 0.1, D / 2 - 0.25], 0.09, 0, 0, 2.4)
  }
  for (let i = 0; i < 4; i++) a.box('bare', '#a9673a', [-1.1 + i * 0.7, 1.32, D / 2 - 0.1], [0.3, 0.3, 0.05], [0, 0, Math.PI / 4])
  a.quad('glow', variant ? '#ffcf8a' : '#ffd99a', [0, 1.5, -D / 2 + 0.13], W - 0.4, 1.4, 0, 0.9)
  lights(a, [-W / 2 - 0.4, 0.1 + H - 0.15, D / 2 + 0.5], [W / 2 + 0.4, 0.1 + H - 0.15, D / 2 + 0.5], 10, 0.08)
  // a sign board on top of the gable front with a simple emblem
  a.box('snow', P.white, [0, 0.1 + H + 0.95, D / 2 + 0.6], [1.3, 0.5, 0.06])
  a.box('bare', variant ? '#7a4a2a' : P.berry, [0, 0.1 + H + 0.95, D / 2 + 0.64], [1.1, 0.32, 0.03])
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// The farms round the village's outskirts

/**
 * A red farm barn (9.6 m across its gable front, 7.4 m deep): Falu-red boards with white trim, a snowy gambrel
 * roof, the big cross-braced doors under the gable with one leaf open on a warm, lit inside full of hay, a glowing
 * hay-loft door, a lantern and a wreath, windows down one side and a cart lean-to on the other.
 */
export function farmBarn() {
  const a = new Asm()
  const W = 9.6, D = 7.4, H = 3.6
  const red = P.falu, trim = P.white, roof = P.roofBrown, snow = '#f5f7fb'
  plinth(a, W, D, P.stoneDk)
  a.box('snow', red, [0, FL + H / 2, 0], [W, H, D])
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) a.box('snow', trim, [sx * W / 2, FL + H / 2, sz * D / 2], [0.22, H, 0.22])
  // gambrel roof, ridge front to back: steep lower slopes from the eaves, shallow upper ones to the ridge
  const y0 = FL + H
  const xk = 3.955, yk = y0 + 1.635, yr = y0 + 3.4
  for (const s of [-1, 1]) {
    a.push([s * 4.45, y0 + 0.77, 0], [0, 0, -s * 1.05])
    a.box('snow', roof, [0, 0, 0], [2.0, 0.2, D + 0.8])
    a.pop()
    a.push([s * 1.98, y0 + 2.52, 0], [0, 0, -s * 0.42])
    a.box('snow', roof, [0, 0, 0], [4.36, 0.2, D + 0.8])
    a.box('snow', snow, [0, 0.21, 0], [4.3, 0.22, D + 0.7])
    a.pop()
  }
  a.cyl('snow', snow, [0, yr + 0.22, 0], 0.2, 0.2, D + 0.7, 6, [Math.PI / 2, 0, 0])
  // the gable ends, filled with red boards
  for (const sz of [-1, 1]) {
    const z = sz * (D / 2 - 0.04)
    a.box('snow', red, [0, y0 + 0.81, z], [xk * 2, 1.635, 0.1])
    for (const sx of [-1, 1]) a.gable('snow', red, [sx * xk, y0, z], 1.69, 1.635, 0.1)
    a.gable('snow', red, [0, yk, z], xk * 2, yr - yk, 0.1)
  }
  // the front (z+): hay-loft door glowing, the big doors (the left leaf open), a lantern, a wreath
  a.at([0, 0, D / 2], 0, () => {
    a.box('snow', trim, [0, y0 + 1.2, 0.06], [1.5, 1.4, 0.06])
    a.quad('glow', P.warm, [0, y0 + 1.2, 0.1], 1.2, 1.1, 0, 1.9)
    a.box('snow', trim, [0, FL + 1.55, 0.05], [4.2, 3.1, 0.06])
    a.quad('glow', '#ffc27a', [-0.95, FL + 1.42, 0.09], 1.9, 2.84, 0, 1.25)
    a.box('snow', red, [0.95, FL + 1.42, 0.1], [1.9, 2.84, 0.08])
    a.bar('snow', trim, [0.1, FL + 0.1, 0.16], [1.8, FL + 2.75, 0.16], 0.16, 0.06)
    a.bar('snow', trim, [1.8, FL + 0.1, 0.16], [0.1, FL + 2.75, 0.16], 0.16, 0.06)
    a.box('snow', red, [-2.0, FL + 1.42, 0.98], [0.08, 2.84, 1.9])
    a.bar('snow', trim, [-2.0, FL + 0.1, 0.1], [-2.0, FL + 2.75, 1.86], 0.1, 0.16)
    a.blob('snow', '#d2b064', [-0.9, FL + 0.5, 0.25], [0.8, 0.5, 0.35])
    wallLantern(a, 2.5, FL + 2.7, 0.02)
    wreath(a, [0, y0 + 2.45, 0.1], 0.34)
  })
  icicles(a, -2.1, 2.1, FL + 3.25, D / 2 + 0.1, 6, 4)
  // windows down the long side (x+)
  a.at([W / 2, 0, 0], Math.PI / 2, () => {
    for (const z of [-1.9, 1.9]) windowAt(a, z, FL + 2.0, 0.02, { w: 0.8, h: 0.8, frame: trim })
  })
  // the cart lean-to on the x− side
  a.at([-W / 2 - 1.5, 0, 0.2], 0, () => {
    for (const z of [-2.4, 2.4]) a.post('snow', P.timber, [-1.3, 0, z], [0.16, 2.3, 0.16])
    a.box('snow', roof, [0, 2.65, 0], [3.4, 0.16, 5.6], [0, 0, 0.32])
    a.box('snow', snow, [0, 2.8, 0], [3.3, 0.16, 5.5], [0, 0, 0.32])
    a.box('snow', P.wood, [0.2, 0.7, 0], [1.6, 0.14, 2.6])
    for (const z of [-1, 1]) a.torus('snow', P.timberDk, [0.95, 0.42, z * 0.9], 0.42, 0.05, [0, Math.PI / 2, 0], [3, 10])
  })
  return a.build()
}

/** An open-fronted woodshed (3.6 m wide) stacked full of split logs, a lantern on its post. */
export function woodshed() {
  const a = new Asm()
  const W = 3.6, D = 2.0
  for (const sx of [-1, 1]) {
    a.post('snow', P.timber, [sx * W / 2, 0, D / 2], [0.16, 2.4, 0.16])
    a.post('snow', P.timber, [sx * W / 2, 0, -D / 2], [0.16, 1.9, 0.16])
    a.box('snow', P.wood, [sx * W / 2, 1.0, 0], [0.08, 1.9, D])
  }
  a.box('snow', P.wood, [0, 1.0, -D / 2], [W, 1.9, 0.08])
  a.box('snow', P.roofBrown, [0, 2.32, 0.1], [W + 0.6, 0.14, D + 0.9], [-0.25, 0, 0])
  a.box('snow', '#f5f7fb', [0, 2.46, 0.08], [W + 0.5, 0.16, D + 0.8], [-0.25, 0, 0])
  // the logs: a block of end grain filling the front
  a.box('snow', '#7d5a3e', [0, 0.8, -0.05], [W - 0.2, 1.55, D - 0.3])
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 7; i++) a.disc('bare', (i + row) % 2 ? '#d8b98a' : '#c4a072', [-1.45 + i * 0.48 + (row % 2) * 0.24 - 0.12, 0.2 + row * 0.38, D / 2 - 0.14], 0.2, 6, [Math.PI / 2, 0, i])
  a.box('snow', P.iron, [W / 2 + 0.1, 2.0, D / 2 + 0.12], [0.06, 0.06, 0.26])
  a.box('glow', P.warm, [W / 2 + 0.1, 1.8, D / 2 + 0.24], [0.16, 0.26, 0.16], 0, 2.8)
  return a.build()
}
