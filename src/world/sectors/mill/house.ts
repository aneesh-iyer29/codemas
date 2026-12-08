/**
 * The house at the bottom of the hill (the POI's centrepiece, from the ending of Lois Lowry's *The Giver*): a warm red
 * cottage deep in snow, every window glowing amber, strings of coloured lights along its eaves, gables, porch and
 * fence, a wreath over the door, a sled leaning on the porch rail, smoke from the chimney; and through the open
 * doorway one cosy room: a fire in the hearth, the decorated tree behind the big front window, an armchair, a table
 * with a lamp, a rug, shelves, a window seat with a toy cart, a spinning wheel by the fire. In front, a picket-fenced
 * yard with a lit fir, a snowman, a lantern-hung arbour over the gate.
 *
 * Everything is built into the POI's assemblers in POI-local coordinates; the house's own frame is only shifted to
 * (HOUSE.x, HOUSE.z), never turned: +Z is its front (toward the tree), y = 0 the pad.
 */
import * as THREE from 'three'
import { Asm, type ColorFn, type V3 } from './asm'
import * as P from './props'
import type { PShape } from './poi'

const { sin, cos, atan2, hypot, abs, max, floor, PI } = Math

/** The house: footprint centre (POI-local), outside size, wall thickness, floor/ceiling/eave heights, roof rise. */
export const HOUSE = { x: 0, z: 0.5, w: 9, d: 11, t: 0.3, floor: 0.12, ceil: 3.5, eave: 3.9, rise: 4.8 }
const HW = HOUSE.w / 2, HD = HOUSE.d / 2, T = HOUSE.t
const IX = HW - T, IZ = HD - T // inside half sizes (4.2, 5.2)
const F = HOUSE.floor, CEIL = HOUSE.ceil, E = HOUSE.eave, RISE = HOUSE.rise
const ANG = atan2(RISE, HW)
const TAN = Math.tan(ANG)
const OV = 0.55, GV = 0.45, RT = 0.26 // roof overhang at the eaves and gables, slab thickness
const SPAN = HW + OV
/** The porch: deck depth in front of the wall, roof heights at the wall and at its front edge. */
const PORCH = { d: 2.25, y0: 3.45, y1: 2.95 }

/** Openings in the front wall (house-local): the doorway (1.6 × 2.5 m above the floor, its leaves folded back
 *  inside) and the two front windows, open to the room behind faint glass. */
const DOOR = { x0: -0.8, x1: 0.8, y1: 2.62 }
const WIN_L = { x0: -3.75, x1: -1.45, y0: 0.9, y1: 2.4 }
const WIN_R = { x0: 1.3, x1: 3.7, y0: 0.85, y1: 2.5 }
/** The tree indoors (behind the big front window), the window seat, the hearth, the toy cart on the seat. */
const TREE_IN = { x: 2.5, z: 3.55, h: 2.8, r: 1.18, skirt: 0.86 }
const SEAT = { x0: -3.85, x1: -1.4, z0: 4.0, z1: IZ, top: 0.6 }
const HEARTH = { hw: 1.4, z0: -IZ, z1: -IZ + 0.8, fw: 0.7, fh: 1.05 }
const CART_IN = { x: -2.6, z: 4.62, wheel: 0.11, bed: 0.95 }
/** The ceiling beams (z), clear of the tree's star. */
const BEAMS = [-3.9, -1.3, 1.3, 3.95]

/** Where the day's gift may hide, house-local (the POI adds the house's offset). */
export const HOUSE_SPOTS = {
  /** on the floor between the chimney breast and the spinning wheel */
  wheel: [-2.2, F, -4.5] as V3,
  /** under the tree's lowest boughs, behind the sack of presents */
  sacks: [3.35, F, 2.85] as V3,
  /** in the bed of the toy cart on the window seat */
  cart: [CART_IN.x, SEAT.top + 2 * CART_IN.wheel + 0.005, CART_IN.z] as V3,
}
/** The room's one point light (the fire's glow, cast from above the rug so it fills the room), house-local. */
export const HEARTH_LIGHT: V3 = [0, 2.5, -1.7]
/** The chimney's top, house-local (for the smoke). */
export const HOUSE_CHIMNEY: V3 = [0, E + RISE + 2.25, -HD - 0.42]

/** The yard in front of the house (POI-local): picket fence front and sides, returning to the house's flanks;
 *  the front gate's half-width and the side gate (on the east fence) where a sled run may come in later. */
export const YARD = { x0: -9, x1: 9, z0: 3.0, z1: 17.5, gate: 1.2, side0: 8.0, side1: 10.2 }
/** The lit fir and the snowman in the yard (POI-local). */
const YARD_FIR = { x: 5.7, z: 12.8, h: 5.6, r: 2.0, skirt: 0.75 }
const SNOWMAN = { x: -5.3, z: 12.6, yaw: 0.35 }

/** Christmas-light colours: red, green, gold, blue. */
export const BULB_COLS = ['#ff3b30', '#34c759', '#ffcc33', '#3a7bff']

// ---------------------------------------------------------------------------------------------------------
// Bulbs: their own mesh, so each can twinkle (a phase and speed per bulb, read by mats.twinkleMaterial)

const _bc = new THREE.Color()
const BULB_GEO = new THREE.IcosahedronGeometry(0.5, 0)
const BULB_TALL = new THREE.SphereGeometry(0.5, 6, 4).toNonIndexed().scale(0.8, 1.25, 0.8)

export class Bulbs {
  pos: number[] = []
  col: number[] = []
  tw: number[] = []
  /** Added to every bulb (the current builder's frame offset). */
  off: V3 = [0, 0, 0]
  /** A bulb of diameter `size` at p (colour × intensity, HDR), twinkling with phase/speed. `tall`: a C9 teardrop. */
  add(p: V3, color: string, size: number, phase: number, speed = 2.2, intensity = 3.2, tall = false) {
    const a = (tall ? BULB_TALL : BULB_GEO).attributes.position
    _bc.set(color).multiplyScalar(intensity)
    const [x, y, z] = [p[0] + this.off[0], p[1] + this.off[1], p[2] + this.off[2]]
    for (let i = 0; i < a.count; i++) {
      this.pos.push(x + a.getX(i) * size, y + a.getY(i) * size, z + a.getZ(i) * size)
      this.col.push(_bc.r, _bc.g, _bc.b)
      this.tw.push(phase, speed)
    }
  }
  geo() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('aTw', new THREE.Float32BufferAttribute(this.tw, 2))
    g.computeBoundingSphere()
    return g
  }
}

/**
 * A string of lights from a to b (in the wire Asm's current frame; the bulbs follow `bulbs.off`): bulbs every `step`
 * m hanging off a dark wire that sags `sag` m between hooks (`hooks` sags per run), colours cycling red/green/gold/blue.
 */
export function lightString(wire: Asm, bulbs: Bulbs, a: V3, b: V3, o: { step?: number; sag?: number; hooks?: number; size?: number; tall?: boolean; phase?: number; start?: number; intensity?: number } = {}) {
  const step = o.step ?? 0.42, sag = o.sag ?? 0.12, hooks = max(1, o.hooks ?? 1), size = o.size ?? 0.15
  const L = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const n = max(2, Math.round(L / step))
  const pt = (t: number): V3 => {
    const f = (t * hooks) % 1
    const s = sag * 4 * f * (1 - f)
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - s, a[2] + (b[2] - a[2]) * t]
  }
  const segs = max(hooks * 4, 4)
  let prev = pt(0)
  for (let i = 1; i <= segs; i++) {
    const q = pt(i / segs)
    wire.beam(prev, q, 0.025, '#1d2a22', { bare: true })
    prev = q
  }
  const k0 = o.start ?? 0
  for (let i = 0; i < n; i++) {
    const p = pt((i + 0.5) / n)
    bulbs.add([p[0], p[1] - size * 0.6, p[2]], BULB_COLS[(i + k0) % 4], size, (o.phase ?? 0) + i * 1.7, 1.6 + ((i * 7) % 5) * 0.35, o.intensity ?? 3.2, o.tall)
  }
  return n
}

// ---------------------------------------------------------------------------------------------------------
// Colour helpers

/** Boards: a colour with darker seams every `w` m along an axis, each board a touch lighter or darker. */
function boardsFn(base: string, w: number, axis: 'x' | 'y' | 'z', seam = 0.74): ColorFn {
  const c = new THREE.Color(base)
  return (p, _n, out) => {
    const t = (axis === 'x' ? p.x : axis === 'y' ? p.y : p.z) / w
    const f = t - floor(t)
    const k = sin(floor(t) * 12.9898) * 43758.5453
    out.copy(c).multiplyScalar(f < 0.08 ? seam : 0.93 + 0.12 * (k - floor(k)))
  }
}
/** Rough coursed stones (the plinth, the chimney, the hearth). */
function stoneFn(base: string, course = 0.3): ColorFn {
  const c = new THREE.Color(base)
  return (p, _n, out) => {
    const row = floor(p.y / course)
    const col = floor((p.x + p.z + (row % 2) * 0.27) / 0.55)
    const k = sin(row * 12.9898 + col * 78.233) * 43758.5453
    out.copy(c).multiplyScalar(0.8 + 0.28 * (k - floor(k)))
  }
}

const RED = boardsFn('#a8352c', 0.22, 'y', 0.72)
const WHITE = '#f4efe6'
const SLATE = '#43404a'
const GREEN = '#2f5a3a'

// ---------------------------------------------------------------------------------------------------------
// Pieces

/** Boxes filling a wall rectangle (x0..x1, y0..y1, z0..z1) round rectangular holes [x0, x1, y0, y1]. */
function holedWall(a: Asm, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, holes: [number, number, number, number][], col: string | ColorFn) {
  const xs = [...new Set([x0, x1, ...holes.flatMap((h) => [h[0], h[1]])])].filter((x) => x >= x0 && x <= x1).sort((p, q) => p - q)
  for (let i = 0; i < xs.length - 1; i++) {
    const xa = xs[i], xb = xs[i + 1]
    if (xb - xa < 1e-3) continue
    const cover = holes.filter((h) => h[0] <= xa + 1e-4 && h[1] >= xb - 1e-4).sort((p, q) => p[2] - q[2])
    let cur = y0
    const fill = (ya: number, yb: number) => {
      if (yb - ya > 1e-3) a.box(xb - xa, yb - ya, z1 - z0, col, { pos: [(xa + xb) / 2, ya, (z0 + z1) / 2] })
    }
    for (const h of cover) {
      fill(cur, max(y0, h[2]))
      cur = max(cur, h[3])
    }
    fill(cur, y1)
  }
}

/**
 * A lit window through a wall: an amber pane filling the opening (it glows from outside), a pale daylight pane on
 * the room side, a white frame, glazing bars and a deep sill outside, shutters if given, a painted frame and sill
 * inside. `axis`: the wall's normal axis ('z' front/back, 'x' sides); `out`: +1 if the outside is toward +axis.
 */
function litWindow(ext: Asm, inside: Asm, axis: 'x' | 'z', out: number, wallC: number, u: number, y0: number, y1: number, w: number, shutters: string | null) {
  const h = y1 - y0, yc = (y0 + y1) / 2
  const part = (a: Asm, du: number, dy: number, dn: number, sw: number, sh: number, sd: number, col: string, glow = 0) => {
    const pos: V3 = axis === 'z' ? [u + du, yc + dy, wallC + dn * out] : [wallC + dn * out, yc + dy, u + du]
    const size: V3 = axis === 'z' ? [sw, sh, sd] : [sd, sh, sw]
    a.cbox(size[0], size[1], size[2], col, { pos, glow: glow > 0, intensity: glow })
  }
  part(ext, 0, 0, 0, w, h, T + 0.02, '#ffbe6a', 1.65)
  for (const s of [-1, 1]) part(ext, s * (w / 2 + 0.06), 0, T / 2 + 0.04, 0.12, h + 0.1, 0.08, WHITE)
  part(ext, 0, h / 2 + 0.07, T / 2 + 0.05, w + 0.36, 0.14, 0.1, WHITE)
  part(ext, 0, -h / 2 - 0.07, T / 2 + 0.1, w + 0.3, 0.1, 0.24, WHITE)
  part(ext, 0, 0, T / 2 + 0.03, 0.06, h, 0.05, WHITE)
  part(ext, 0, h * 0.12, T / 2 + 0.03, w, 0.06, 0.05, WHITE)
  if (shutters) for (const s of [-1, 1]) part(ext, s * (w / 2 + 0.42), 0, T / 2 + 0.05, 0.55, h + 0.06, 0.06, shutters)
  // the room side: snow-light through the glass, a painted frame and sill, the glazing bars
  part(inside, 0, 0, -(T / 2 + 0.04), w, h, 0.012, '#d6e6f2', 1.15)
  for (const s of [-1, 1]) part(inside, s * (w / 2 + 0.05), 0, -T / 2 - 0.03, 0.1, h + 0.08, 0.06, '#efe4cf')
  part(inside, 0, h / 2 + 0.05, -T / 2 - 0.03, w + 0.2, 0.1, 0.06, '#efe4cf')
  part(inside, 0, -h / 2 - 0.05, -T / 2 - 0.1, w + 0.2, 0.06, 0.2, '#8a6440')
  part(inside, 0, 0, -T / 2 - 0.055, 0.05, h, 0.02, '#efe4cf')
  part(inside, 0, h * 0.12, -T / 2 - 0.055, w, 0.05, 0.02, '#efe4cf')
}

/** A tiered fir (in the current frame, standing on its origin): `h` tall, base radius `r`, lowest boughs at `skirt`. */
function firTree(a: Asm, h: number, r: number, skirt: number, bare = false) {
  a.cyl(0.09 * r + 0.04, 0.12 * r + 0.05, skirt + 0.3, 6, '#4a3626', { bare })
  const tiers = 5
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers
    a.cone(r * (1 - t * 0.78), (h - skirt) * 0.34, 9, i % 2 ? '#2c4a33' : '#33553b', { pos: [0, skirt + t * (h - skirt) * 0.86, 0], rot: i * 0.7, bare, jitter: 0.04 })
  }
}

/** Lights on a fir built by firTree at `base` (in the Asm's current frame; bulbs follow `bulbs.off`): a spiral of
 *  bulbs, glowing baubles, a star on top. */
function decorateFir(a: Asm, bulbs: Bulbs, base: V3, h: number, r: number, skirt: number, o: { turns: number; n: number; baubles: number; size: number; seed: number; intensity?: number }) {
  const coneR = (y: number) => max(0.08, r * (1 - ((y - skirt) / (h - skirt)) * 0.86)) * 0.97
  for (let i = 0; i < o.n; i++) {
    const f = (i + 0.5) / o.n
    const y = skirt + 0.12 + f * (h - skirt - 0.55)
    const ang = f * o.turns * PI * 2 + o.seed
    const rr = coneR(y) * (0.9 + 0.08 * sin(i * 2.7))
    bulbs.add([base[0] + cos(ang) * rr, base[1] + y - 0.06, base[2] + sin(ang) * rr], BULB_COLS[i % 4], o.size, i * 1.3, 1.2 + (i % 5) * 0.4, o.intensity ?? 3.0)
  }
  for (let i = 0; i < o.baubles; i++) {
    const f = (i + 0.3 + 0.4 * sin(i * 3.1)) / o.baubles
    const y = skirt + 0.25 + f * (h - skirt - 0.9)
    const ang = i * 2.39996 + o.seed
    const rr = coneR(y) * 0.88
    a.ball(o.size * 1.6, o.size * 1.6, o.size * 1.6, ['#d8262c', '#e8b23a', '#2f6fd6', '#f1efe8', '#3fa34d'][i % 5], { pos: [base[0] + cos(ang) * rr, base[1] + y - 0.18, base[2] + sin(ang) * rr], w: 7, h: 5, glow: true, intensity: 1.5 })
  }
  // the star: five glowing points round a bright heart, facing +Z
  const sy = base[1] + h + 0.1
  const sr = 0.12 + h * 0.025
  for (let k = 0; k < 5; k++) {
    const t = (k / 5) * PI * 2
    a.cone(sr * 0.32, sr, 4, '#ffd65a', { pos: [base[0], sy, base[2]], rot: [0, 0, -t], glow: true, intensity: 3.4 })
  }
  a.ball(sr * 0.75, sr * 0.75, sr * 0.3, '#ffe08a', { pos: [base[0], sy, base[2]], w: 6, h: 4, glow: true, intensity: 3.8 })
}

/** A wreath (frame: its centre, facing +Z): a ring of dark-green clumps, berries, a red bow with tails. */
function wreath(a: Asm, R: number) {
  const n = 16
  for (let i = 0; i < n; i++) {
    const t = (i / n) * PI * 2
    a.blob(R * 0.6, R * 0.6, R * 0.42, i % 2 ? '#2a4a30' : '#335a38', { pos: [cos(t) * R, sin(t) * R, 0], detail: 0, rough: 0.25 })
    if (i % 3 === 0) a.ball(0.07, 0.07, 0.07, '#c4262b', { pos: [cos(t + 0.2) * R * 1.05, sin(t + 0.2) * R * 1.05, R * 0.24], w: 5, h: 3 })
  }
  for (const s of [-1, 1]) {
    a.cone(0.09, 0.2, 4, '#c42a2a', { pos: [s * 0.1, -R - 0.02, R * 0.25], rot: [0, 0, s * (PI / 2)] })
    a.beam([s * 0.03, -R - 0.02, R * 0.26], [s * 0.12, -R - 0.32, R * 0.24], [0.07, 0.02], '#b82626')
  }
  a.ball(0.09, 0.09, 0.07, '#a82020', { pos: [0, -R - 0.02, R * 0.28], w: 6, h: 4 })
}

/** A red wooden sled (frame: on the ground, nose toward +X): slats on runners that curl up at the front; a tow rope
 *  trailing on the snow unless it's stood on end. */
export function sled(a: Asm, len = 1.3, rope = true) {
  const red = '#b8312b'
  for (const s of [-1, 1]) {
    a.box(len, 0.05, 0.05, red, { pos: [0, 0, s * 0.24] })
    a.beam([len / 2 - 0.02, 0.03, s * 0.24], [len / 2 + 0.16, 0.22, s * 0.24], 0.05, red)
    a.beam([len / 2 + 0.16, 0.22, s * 0.24], [len / 2 + 0.06, 0.34, s * 0.24], 0.05, red)
    for (const x of [-len * 0.35, 0, len * 0.35]) a.box(0.05, 0.16, 0.05, '#5b4331', { pos: [x, 0.03, s * 0.24] })
  }
  for (let i = 0; i < 6; i++) a.box(len / 6 - 0.03, 0.04, 0.6, '#c89a62', { pos: [-len / 2 + (i + 0.5) * (len / 6), 0.19, 0], jitter: 0.06 })
  a.cbox(0.04, 0.04, 0.5, '#5b4331', { pos: [len / 2 + 0.08, 0.3, 0] })
  if (rope) {
    a.beam([len / 2 + 0.08, 0.3, -0.2], [len / 2 + 0.55, 0.02, 0.05], 0.018, '#d9cdb0')
    a.beam([len / 2 + 0.55, 0.02, 0.05], [len / 2 + 0.95, 0.02, 0.4], 0.018, '#d9cdb0')
  }
}

/** A snowman (frame on the ground, facing +Z): three balls, coal eyes and buttons, a carrot, a hat with a red band,
 *  a red knitted scarf with a tail, stick arms. */
export function snowman(a: Asm, s = 1) {
  a.ball(1.15 * s, 1.0 * s, 1.15 * s, '#f6f5f2', { pos: [0, 0.48 * s, 0], w: 12, h: 8 })
  a.ball(0.82 * s, 0.76 * s, 0.82 * s, '#f6f5f2', { pos: [0, 1.28 * s, 0], w: 12, h: 8 })
  a.ball(0.58 * s, 0.56 * s, 0.58 * s, '#f6f5f2', { pos: [0, 1.88 * s, 0], w: 10, h: 8 })
  a.cone(0.06 * s, 0.32 * s, 6, '#e07a2a', { pos: [0, 1.9 * s, 0.27 * s], rot: [PI / 2, 0, 0] })
  for (const k of [-1, 1]) a.ball(0.07 * s, 0.07 * s, 0.07 * s, '#222', { pos: [k * 0.1 * s, 1.98 * s, 0.25 * s], w: 5, h: 3 })
  for (let i = 0; i < 3; i++) a.ball(0.06 * s, 0.06 * s, 0.06 * s, '#222', { pos: [0, (1.12 + i * 0.16) * s, 0.4 * s], w: 5, h: 3 })
  a.cyl(0.2 * s, 0.2 * s, 0.32 * s, 10, '#2b2a2e', { pos: [0, 2.1 * s, 0] })
  a.cyl(0.32 * s, 0.32 * s, 0.04 * s, 10, '#2b2a2e', { pos: [0, 2.1 * s, 0] })
  a.cyl(0.205 * s, 0.205 * s, 0.07 * s, 10, '#b8312b', { pos: [0, 2.15 * s, 0] })
  a.add(new THREE.TorusGeometry(0.3 * s, 0.075 * s, 5, 12), '#b8312b', { pos: [0, 1.6 * s, 0], rot: [PI / 2, 0, 0] })
  a.beam([0.18 * s, 1.58 * s, 0.24 * s], [0.3 * s, 1.08 * s, 0.38 * s], [0.14 * s, 0.04 * s], '#b8312b')
  for (const k of [-1, 1]) {
    a.beam([k * 0.36 * s, 1.3 * s, 0], [k * 1.0 * s, 1.72 * s, 0.1 * s], 0.04 * s, '#5a4434')
    a.beam([k * 0.85 * s, 1.62 * s, 0.08 * s], [k * 0.98 * s, 1.88 * s, 0.12 * s], 0.025 * s, '#5a4434')
  }
}

// ---------------------------------------------------------------------------------------------------------
// The house

/**
 * Build the house into `ext` (the snowy outside: walls, roof, porch, chimney, wires; its glow: window panes,
 * lanterns), `inside` (the room, drawn without snow; its glow: the fire, lamp, candles, baubles, window light) and
 * `bulbs` (every coloured light, outside and in). Colliders (POI-local) go into `cs`.
 */
export function buildHouse(ext: Asm, inside: Asm, bulbs: Bulbs, cs: PShape[]) {
  const ox = HOUSE.x, oz = HOUSE.z
  const col = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    cs.push({ kind: 'box', x: ox + (x0 + x1) / 2, y: (y0 + y1) / 2, z: oz + (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2 })
  const plinthC = stoneFn('#8f877c')
  ext.push([ox, 0, oz])
  inside.push([ox, 0, oz])
  bulbs.off = [ox, 0, oz]

  // ---- the shell: a stone plinth, red clapboard walls, the front wall cut for the door and the two front windows
  const front: [number, number, number, number][] = [
    [DOOR.x0, DOOR.x1, -1, DOOR.y1],
    [WIN_L.x0, WIN_L.x1, WIN_L.y0, WIN_L.y1],
    [WIN_R.x0, WIN_R.x1, WIN_R.y0, WIN_R.y1],
  ]
  holedWall(ext, -HW, HW, 0.55, E, IZ, HD, front, RED)
  holedWall(ext, -HW, HW, 0, 0.55, IZ, HD - 0.02, front, plinthC)
  ext.box(HOUSE.w, E, T, RED, { pos: [0, 0, -IZ - T / 2] })
  for (const s of [-1, 1]) ext.box(T, E, 2 * IZ, RED, { pos: [s * (IX + T / 2), 0, 0] })
  // plinth (stone, a little proud), white corner boards, a white band under the eaves
  holedWall(ext, -HW - 0.06, HW + 0.06, 0, 0.55, HD - 0.02, HD + 0.06, [[DOOR.x0 - 0.1, DOOR.x1 + 0.1, -1, 1]], plinthC)
  ext.box(HOUSE.w + 0.12, 0.55, 0.08, plinthC, { pos: [0, 0, -HD - 0.02] })
  for (const s of [-1, 1]) ext.box(0.08, 0.55, HOUSE.d + 0.12, plinthC, { pos: [s * (HW + 0.02), 0, 0] })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) ext.box(0.2, E - 0.55, 0.2, WHITE, { pos: [sx * (HW - 0.06), 0.55, sz * (HD - 0.06)] })
  for (const s of [-1, 1]) ext.box(0.08, 0.22, HOUSE.d, WHITE, { pos: [s * (HW + 0.02), E - 0.22, 0] })
  // the gables: clapboard triangles front and back, a white band at their foot, a round attic window that glows
  {
    const sh = new THREE.Shape()
    sh.moveTo(-HW, 0)
    sh.lineTo(HW, 0)
    sh.lineTo(0, RISE)
    sh.closePath()
    const g = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false })
    for (const s of [-1, 1]) {
      ext.add(g, RED, { pos: [0, E, s > 0 ? IZ : -HD] })
      const zf = s * (HD + 0.02)
      ext.cbox(HOUSE.w + 0.14, 0.2, 0.08, WHITE, { pos: [0, E + 0.04, zf] })
      ext.at([0, E + 2.2, zf], s > 0 ? 0 : PI, () => {
        ext.add(new THREE.TorusGeometry(0.47, 0.08, 6, 18), WHITE, {})
        ext.ccyl(0.42, 0.06, 18, '#ffbe6a', { rot: [PI / 2, 0, 0], glow: true, intensity: 1.7 })
        ext.cbox(0.84, 0.05, 0.08, WHITE, { pos: [0, 0, 0.02] })
        ext.cbox(0.05, 0.84, 0.08, WHITE, { pos: [0, 0, 0.02] })
      })
    }
  }
  // ---- the roof: two snowy slate slabs (ridge along Z), white bargeboards with finials, soft snow at the eaves
  {
    const Ls = SPAN / cos(ANG)
    const len = HOUSE.d + 2 * GV
    for (const s of [-1, 1]) {
      const xm = (-s * SPAN) / 2, ym = E + RISE - (SPAN * TAN) / 2
      ext.cbox(Ls + 0.08, RT, len, SLATE, { pos: [xm - s * sin(ANG) * (RT / 2), ym + cos(ANG) * (RT / 2), 0], rot: [0, 0, s * ANG] })
      const ex = -s * (SPAN + 0.02), ey = E - OV * TAN + 0.05
      for (let z = -len / 2 + 0.5; z < len / 2; z += 1.05) ext.blob(0.55, 0.32, 1.25, '#f7f6f3', { pos: [ex + s * 0.1, ey + 0.14, z + ext.r(-0.15, 0.15)], detail: 1, rough: 0.07, bare: true })
      for (let z = -len / 2 + 0.3; z < len / 2; z += 0.37) {
        const l = 0.12 + ext.rand() * ext.rand() * 0.7
        ext.cone(0.035 + l * 0.05, l, 5, '#d8eef8', { pos: [ex + s * 0.02, ey - 0.08, z], rot: [PI, 0, 0], bare: true })
      }
    }
    ext.cbox(0.34, 0.26, len + 0.1, '#34323a', { pos: [0, E + RISE + RT * 0.9, 0] })
    ext.blob(0.9, 0.5, len + 0.3, '#f7f6f3', { pos: [0, E + RISE + RT + 0.12, 0], detail: 1, rough: 0.05 })
    for (const s of [-1, 1]) {
      const z = s * (HD + GV - 0.05)
      for (const k of [-1, 1]) ext.beam([k * (SPAN + 0.05), E - OV * TAN - 0.08, z], [0, E + RISE + 0.12, z], [0.34, 0.1], WHITE)
      ext.cyl(0.07, 0.09, 0.7, 6, WHITE, { pos: [0, E + RISE + 0.1, z] })
      ext.ball(0.18, 0.18, 0.18, '#d9b24a', { pos: [0, E + RISE + 0.86, z], w: 6, h: 4 })
    }
  }
  // ---- the chimney: a stone stack up the back gable, a cap and two pots
  {
    const z0 = -HD - 0.85, z1 = -HD + 0.02, zc = (z0 + z1) / 2
    ext.box(1.7, 0.6, z1 - z0 + 0.1, plinthC, { pos: [0, 0, zc] })
    ext.box(1.5, E + RISE + 1.6, z1 - z0, stoneFn('#9a9083', 0.34), { pos: [0, 0, zc] })
    ext.box(1.8, 0.22, z1 - z0 + 0.3, '#c9c0ae', { pos: [0, E + RISE + 1.6, zc] })
    for (const x of [-0.32, 0.32]) ext.cyl(0.17, 0.21, 0.5, 8, '#a0573c', { pos: [x, E + RISE + 1.8, zc] })
    col(-0.75, 0.75, 0, E, z0, z1)
  }
  // ---- the front: door frame and threshold, the wreath, a garland round the door, window boxes, the porch
  {
    const zf = HD + 0.02
    for (const s of [-1, 1]) ext.cbox(0.16, DOOR.y1, 0.36, WHITE, { pos: [s * (DOOR.x1 + 0.08), DOOR.y1 / 2, HD - 0.1] })
    ext.cbox(DOOR.x1 * 2 + 0.5, 0.2, 0.36, WHITE, { pos: [0, DOOR.y1 + 0.1, HD - 0.1] })
    ext.box(DOOR.x1 * 2 + 0.3, F + 0.02, 0.6, '#9a9083', { pos: [0, 0, HD - 0.05] })
    ext.at([0, DOOR.y1 + 0.38, zf + 0.12], 0, () => wreath(ext, 0.24))
    // garland swagged round the doorway, bulbs in it
    for (let i = 0; i <= 18; i++) {
      const t = i / 18
      const [x, y] = t < 0.3 ? [DOOR.x0 - 0.22, (t / 0.3) * DOOR.y1] : t > 0.7 ? [DOOR.x1 + 0.22, ((1 - t) / 0.3) * DOOR.y1] : [DOOR.x0 - 0.22 + ((t - 0.3) / 0.4) * (DOOR.x1 - DOOR.x0 + 0.44), DOOR.y1 + 0.16]
      ext.blob(0.32, 0.3, 0.22, i % 2 ? '#2a4a30' : '#34573a', { pos: [x, y + 0.08, zf + 0.14], detail: 0, rough: 0.25 })
      if (i % 2 === 0) bulbs.add([x + 0.05, y + 0.12, zf + 0.3], BULB_COLS[(i / 2) % 4], 0.1, i * 0.9, 2.4, 3.0)
    }
    // the open windows: frames, glazing bars, window boxes with holly and berries
    for (const w of [WIN_L, WIN_R]) {
      const cx = (w.x0 + w.x1) / 2, wl = w.x1 - w.x0
      ext.cbox(wl + 0.36, 0.14, 0.1, WHITE, { pos: [cx, w.y1 + 0.07, zf + 0.03] })
      for (const s of [-1, 1]) ext.cbox(0.12, w.y1 - w.y0 + 0.1, 0.1, WHITE, { pos: [s * (wl / 2 + 0.06) + cx, (w.y0 + w.y1) / 2, zf + 0.03] })
      for (const f of [1 / 3, 2 / 3]) ext.cbox(0.06, w.y1 - w.y0, 0.06, WHITE, { pos: [w.x0 + f * wl, (w.y0 + w.y1) / 2, HD - T / 2] })
      ext.cbox(wl, 0.06, 0.06, WHITE, { pos: [cx, w.y0 + (w.y1 - w.y0) * 0.55, HD - T / 2] })
      ext.box(wl + 0.2, 0.26, 0.3, GREEN, { pos: [cx, w.y0 - 0.36, zf + 0.15] })
      for (let k = 0; k < 6; k++) ext.blob(0.34, 0.28, 0.26, '#2e4d34', { pos: [cx - wl / 2 + 0.2 + (k * (wl - 0.4)) / 5, w.y0 - 0.08, zf + 0.16], detail: 0, rough: 0.2 })
      for (let k = 0; k < 7; k++) ext.ball(0.07, 0.07, 0.07, '#c4262b', { pos: [cx - wl / 2 + 0.25 + (k * (wl - 0.5)) / 6, w.y0 + 0.02, zf + 0.27], w: 5, h: 3 })
    }
    // the porch: a plank deck under a lean-to roof on four posts, rails either side of the steps
    const pz0 = HD, pz1 = HD + PORCH.d, ry0 = PORCH.y0, ry1 = PORCH.y1, pzR = pz1 + 0.3
    ext.box(HOUSE.w - 0.2, F, pz1 - pz0, boardsFn('#9a7652', 0.24, 'x'), { pos: [0, 0, (pz0 + pz1) / 2], bare: true })
    ext.box(2.4, 0.07, 0.5, '#9a9083', { pos: [0, 0, pz1 + 0.25] })
    const postZ = pz1 - 0.18
    const postY = ry0 - ((postZ - pz0) / (pzR - pz0)) * (ry0 - ry1)
    for (const x of [-4.05, -1.25, 1.25, 4.05]) {
      ext.box(0.18, postY, 0.18, WHITE, { pos: [x, 0, postZ] })
      cs.push({ kind: 'cyl', x: ox + x, y: postY / 2, z: oz + postZ, r: 0.14, hh: postY / 2 })
      for (let k = 0; k < 9; k++) {
        const t = k / 8, ang = t * PI * 5
        const p: V3 = [x + cos(ang) * 0.14, 0.3 + t * (postY - 0.45), postZ + sin(ang) * 0.14]
        ext.blob(0.22, 0.2, 0.22, '#2e4d34', { pos: p, detail: 0, rough: 0.25 })
        bulbs.add([p[0] + cos(ang) * 0.1, p[1], p[2] + sin(ang) * 0.1], BULB_COLS[(k + (x > 0 ? 2 : 0)) % 4], 0.1, k * 1.1 + x, 2.0, 3.0)
      }
    }
    {
      const ang = atan2(ry0 - ry1, pzR - pz0), len = hypot(pzR - pz0, ry0 - ry1)
      ext.cbox(HOUSE.w + 0.2, 0.16, len + 0.1, SLATE, { pos: [0, (ry0 + ry1) / 2 + 0.08, (pz0 + pzR) / 2], rot: [ang, 0, 0] })
      ext.cbox(HOUSE.w + 0.2, 0.22, 0.08, WHITE, { pos: [0, ry1 - 0.02, pzR] })
      ext.cbox(HOUSE.w - 0.1, 0.16, 0.16, WHITE, { pos: [0, postY - 0.08, postZ] })
      for (let x = -HW; x <= HW + 0.01; x += 0.75) ext.blob(0.8, 0.26, 0.5, '#f7f6f3', { pos: [x + ext.r(-0.1, 0.1), ry1 + 0.16, pzR - 0.05], detail: 1, rough: 0.07, bare: true })
      for (let x = -HW; x <= HW; x += 0.33) {
        const l = 0.1 + ext.rand() * ext.rand() * 0.45
        ext.cone(0.03 + l * 0.05, l, 5, '#d8eef8', { pos: [x, ry1 - 0.12, pzR + 0.02], rot: [PI, 0, 0], bare: true })
      }
    }
    for (const [x0, x1] of [[-4.05, -1.25], [1.25, 4.05]]) {
      ext.cbox(x1 - x0, 0.1, 0.12, WHITE, { pos: [(x0 + x1) / 2, 0.95, postZ] })
      ext.cbox(x1 - x0, 0.08, 0.1, WHITE, { pos: [(x0 + x1) / 2, 0.25, postZ] })
      for (let x = x0 + 0.2; x < x1 - 0.1; x += 0.2) ext.box(0.05, 0.7, 0.05, WHITE, { pos: [x, 0.25, postZ] })
      col(x0, x1, 0, 1.0, postZ - 0.08, postZ + 0.08)
    }
    // porch life: a bench, a lantern by the door, boots, a broom, a basket of fir cones
    ext.at([-2.6, F, HD + 0.45], 0, () => {
      for (const x of [-0.7, 0.7]) ext.box(0.1, 0.42, 0.38, '#5b4331', { pos: [x, 0, 0], bare: true })
      ext.box(1.6, 0.06, 0.42, '#8a6440', { pos: [0, 0.42, 0], bare: true })
      ext.blob(0.5, 0.12, 0.36, '#b8312b', { pos: [0.3, 0.5, 0], detail: 0, rough: 0.05, bare: true })
    })
    ext.at([1.07, 1.9, zf + 0.12], 0, () => {
      ext.cbox(0.05, 0.05, 0.22, '#2b2a2e', { pos: [0, 0.3, -0.06] })
      ext.cbox(0.22, 0.3, 0.22, '#2b2a2e', { pos: [0, 0.1, 0.08] })
      ext.cbox(0.16, 0.22, 0.16, '#ffc070', { pos: [0, 0.1, 0.08], glow: true, intensity: 2.8 })
      ext.cone(0.18, 0.12, 4, '#2b2a2e', { pos: [0, 0.25, 0.08], rot: PI / 4 })
    })
    for (const [x, yaw] of [[1.55, 0.2], [1.72, -0.1]] as [number, number][]) ext.at([x, F, HD + 0.35], yaw, () => {
      ext.box(0.12, 0.28, 0.24, '#3b2a22', { bare: true })
      ext.box(0.12, 0.08, 0.14, '#3b2a22', { pos: [0, 0, 0.16], bare: true })
    })
    ext.beam([3.5, F, HD + 0.2], [3.75, F + 1.45, HD + 0.08], 0.035, '#a07a50', { bare: true })
    ext.cone(0.14, 0.42, 6, '#c9a35a', { pos: [3.5, F + 0.42, HD + 0.2], rot: [PI, 0, 0], bare: true })
    ext.at([-1.3, F, HD + 1.55], 0, () => {
      ext.cyl(0.24, 0.2, 0.3, 10, '#8a6440', { bare: true })
      for (let k = 0; k < 6; k++) ext.ball(0.13, 0.17, 0.13, '#6b4a2e', { pos: [cos(k) * 0.1, 0.34, sin(k) * 0.1], w: 5, h: 4, bare: true })
    })
    // the sled stood on its tail against the porch rail, right of the steps, nose up
    ext.at([2.75, 0.63, postZ + 0.22], [-0.35, 0, 0], () => ext.at([0, 0, 0], [0, PI / 2, PI / 2], () => sled(ext, 1.3, false)))
    cs.push({ kind: 'box', x: ox + 2.75, y: 0.6, z: oz + postZ + 0.3, hx: 0.35, hy: 0.6, hz: 0.2 })
  }
  // ---- the side and back windows (glowing panes), green shutters on the sides
  for (const s of [-1, 1]) for (const z of s < 0 ? [-3.9, 1.4] : [-2.9, 0]) litWindow(ext, inside, 'x', s, s * (IX + T / 2), z, 1.1, 2.3, 1.0, GREEN)
  for (const x of [-3.0, 3.0]) litWindow(ext, inside, 'z', -1, -(IZ + T / 2), x, 1.2, 2.25, 0.9, null)
  // a woodpile under the west eave, snow banked against the walls
  {
    const wp = P.woodpile(931)
    ext.at([-HW - 0.75, 0, -1.6], 0, () => {
      if (wp.solid) ext.raw(wp.solid)
    })
    col(-HW - 1.4, -HW - 0.05, 0, 1.3, -2.75, -0.45)
    for (const [x, z, sx, sz] of [[HW + 0.4, -2.5, 1.0, 4.2], [-HW - 0.5, 2.4, 0.9, 2.6], [HW + 0.35, 3.4, 0.8, 2.2], [-2.6, -HD - 0.4, 2.4, 0.8], [2.8, -HD - 0.4, 2.0, 0.8]] as [number, number, number, number][])
      ext.blob(sx, 0.6, sz, '#f6f5f2', { pos: [x, 0.02, z], detail: 1, rough: 0.06 })
  }
  // ---- strings of lights: the gable rakes front and back, the side eaves, the porch roof's edge
  {
    const ey = E - OV * TAN - 0.12
    const top = E + RISE - 0.08
    for (const s of [-1, 1]) {
      const z = s * (HD + GV + 0.1)
      lightString(ext, bulbs, [-SPAN - 0.02, ey, z], [0, top, z], { step: 0.4, sag: 0.08, hooks: 6, size: 0.19, tall: true, phase: s })
      lightString(ext, bulbs, [0, top, z], [SPAN + 0.02, ey, z], { step: 0.4, sag: 0.08, hooks: 6, size: 0.19, tall: true, phase: s + 3, start: 2 })
      lightString(ext, bulbs, [s * (SPAN + 0.05), ey, -HD - GV], [s * (SPAN + 0.05), ey, HD + GV], { step: 0.42, sag: 0.1, hooks: 8, size: 0.19, tall: true, phase: s * 5 })
    }
    lightString(ext, bulbs, [-HW - 0.05, PORCH.y1 - 0.18, HD + PORCH.d + 0.42], [HW + 0.05, PORCH.y1 - 0.18, HD + PORCH.d + 0.42], { step: 0.38, sag: 0.1, hooks: 4, size: 0.17, tall: true, phase: 7 })
  }

  // ---- colliders: walls (the doorway open), the porch floor, the ceiling
  col(-HW, DOOR.x0, 0, E, IZ, HD)
  col(DOOR.x1, HW, 0, E, IZ, HD)
  col(-HW, HW, 0, E, -HD, -IZ)
  for (const s of [-1, 1]) col(s > 0 ? IX : -HW, s > 0 ? HW : -IX, 0, E, -IZ, IZ)
  col(-IX, IX, -0.3, F, -IZ, HD + PORCH.d)
  col(-IX, IX, CEIL, CEIL + 0.3, -IZ, IZ)

  // =========================================================================================================
  // Inside
  const a = inside
  const plaster = '#f0d9ae', wains = boardsFn('#9a6a40', 0.16, 'x'), wainsZ = boardsFn('#9a6a40', 0.16, 'z')
  a.box(2 * IX, 0.02, 2 * IZ, boardsFn('#a36b36', 0.2, 'x', 0.7), { pos: [0, F - 0.02, 0] })
  a.box(2 * IX, 0.06, 2 * IZ, boardsFn('#8a6a4a', 0.22, 'x'), { pos: [0, CEIL, 0] })
  for (const z of BEAMS) a.box(2 * IX, 0.2, 0.24, '#5a4130', { pos: [0, CEIL - 0.2, z] })
  a.box(0.26, 0.24, 2 * IZ, '#5a4130', { pos: [0, CEIL - 0.24, 0] })
  // the walls' inner faces: plaster above a boarded wainscot and a dado rail (the front cut round its openings)
  const inn = 0.025
  holedWall(a, -IX, IX, F, 1.05, IZ - inn, IZ, front, wains)
  holedWall(a, -IX, IX, 1.05, CEIL, IZ - inn, IZ, front, plaster)
  a.box(2 * IX, 1.05 - F, inn, wains, { pos: [0, F, -IZ + inn / 2] })
  a.box(2 * IX, CEIL - 1.05, inn, plaster, { pos: [0, 1.05, -IZ + inn / 2] })
  for (const s of [-1, 1]) {
    a.box(inn, 1.05 - F, 2 * IZ, wainsZ, { pos: [s * (IX - inn / 2), F, 0] })
    a.box(inn, CEIL - 1.05, 2 * IZ, plaster, { pos: [s * (IX - inn / 2), 1.05, 0] })
    a.box(0.05, 0.07, 2 * IZ, '#5a4130', { pos: [s * (IX - 0.04), 1.02, 0] })
  }
  holedWall(a, -IX, IX, 1.02, 1.09, IZ - 0.05, IZ - inn, front, '#5a4130')
  a.box(2 * IX, 0.07, 0.05, '#5a4130', { pos: [0, 1.02, -IZ + 0.04] })
  // the doorway inside: a painted frame, the two door leaves folded back against the jambs, a mat, coat pegs
  for (const s of [-1, 1]) a.cbox(0.12, DOOR.y1 - F, 0.06, '#5a3a2a', { pos: [s * (DOOR.x1 + 0.06), (DOOR.y1 + F) / 2, IZ - 0.04] })
  a.cbox(DOOR.x1 * 2 + 0.24, 0.14, 0.06, '#5a3a2a', { pos: [0, DOOR.y1 + 0.07, IZ - 0.04] })
  for (const s of [-1, 1])
    a.at([s * (DOOR.x1 - 0.04), F, IZ - 0.42], 0, () => {
      a.box(0.06, DOOR.y1 - F - 0.04, 0.8, '#2f5a46', {})
      for (const y of [0.35, 1.25]) a.cbox(0.08, 0.6, 0.62, '#36664f', { pos: [0, y + 0.3, 0] })
      a.cbox(0.08, 0.5, 0.5, '#cfe0ea', { pos: [0, 2.0, 0], glow: true, intensity: 0.9 })
      a.ball(0.06, 0.06, 0.06, '#c9a54a', { pos: [-s * 0.05, 1.05, -0.3], w: 5, h: 4 })
    })
  for (const s of [-1, 1]) cs.push({ kind: 'box', x: ox + s * (DOOR.x1 - 0.04), y: 1.3, z: oz + IZ - 0.42, hx: 0.04, hy: 1.2, hz: 0.4 })
  a.box(1.3, 0.015, 0.8, boardsFn('#8a3a2c', 0.08, 'x', 0.8), { pos: [0, F, IZ - 0.65] })
  a.cbox(0.4, 0.07, 0.05, '#5a4130', { pos: [-1.15, 1.75, IZ - 0.05] })
  a.beam([-1.05, 1.72, IZ - 0.12], [-1.03, 0.95, IZ - 0.14], [0.16, 0.04], '#b8312b')
  a.ball(0.26, 0.2, 0.26, '#3d5a40', { pos: [-1.25, 1.86, IZ - 0.16], w: 8, h: 5 })

  // ---- the hearth: a stone chimney breast on the back wall, the firebox, the fire, a mantel with stockings
  {
    const { hw, z0, z1, fw, fh } = HEARTH
    const st = stoneFn('#a39684', 0.26)
    for (const s of [-1, 1]) a.box(hw - fw, fh, z1 - z0, st, { pos: [s * (fw + (hw - fw) / 2), F, (z0 + z1) / 2] })
    a.box(2 * hw, CEIL - F - fh, z1 - z0, st, { pos: [0, F + fh, (z0 + z1) / 2] })
    a.box(2 * fw, fh, 0.25, '#2a1f1a', { pos: [0, F, z0 + 0.125] })
    for (const s of [-1, 1]) a.box(0.05, fh, z1 - z0 - 0.25, '#3a2c24', { pos: [s * (fw - 0.025), F, z0 + 0.25 + (z1 - z0 - 0.25) / 2] })
    a.box(2 * fw, 0.05, z1 - z0 - 0.25, '#3a2c24', { pos: [0, F + fh - 0.05, z0 + 0.25 + (z1 - z0 - 0.25) / 2] })
    a.box(2 * hw + 0.6, 0.08, 0.6, '#8f857a', { pos: [0, F, z1 + 0.3] })
    a.box(2 * fw + 0.2, 0.06, z1 - z0 - 0.2, '#6e655a', { pos: [0, F, (z0 + z1) / 2 + 0.1] })
    a.box(2 * hw + 0.3, 0.1, 0.36, '#5a3a2a', { pos: [0, F + 1.32, z1 + 0.13] })
    a.box(2 * hw + 0.36, 0.06, 0.42, '#6b4a35', { pos: [0, F + 1.42, z1 + 0.15] })
    // the fire: andirons, three logs, embers, flames (the flickering ones are bulbs on a fast twinkle)
    const fz = z0 + 0.45
    for (const s of [-1, 1]) a.box(0.05, 0.2, 0.42, '#1e1e22', { pos: [s * 0.32, F, fz] })
    a.add(new THREE.CylinderGeometry(0.1, 0.11, 0.9, 7), '#5a4030', { pos: [0, F + 0.22, fz - 0.06], rot: [0, 0, PI / 2] })
    a.add(new THREE.CylinderGeometry(0.09, 0.1, 0.8, 7), '#4a3426', { pos: [0.05, F + 0.33, fz + 0.06], rot: [0, 0.4, PI / 2] })
    a.add(new THREE.CylinderGeometry(0.08, 0.09, 0.7, 7), '#5a4030', { pos: [-0.05, F + 0.42, fz - 0.02], rot: [0, -0.5, PI / 2] })
    a.box(0.9, 0.06, 0.4, '#ff5a1a', { pos: [0, F + 0.06, fz], glow: true, intensity: 2.2 })
    for (const [x, h, r, c] of [[-0.18, 0.5, 0.13, '#ff8a2a'], [0.12, 0.62, 0.15, '#ffa236'], [0.0, 0.46, 0.18, '#ffd36a'], [0.26, 0.36, 0.1, '#ffb040']] as [number, number, number, string][]) {
      a.cone(r, h, 6, c, { pos: [x, F + 0.32, fz], glow: true, intensity: 2.4 })
      bulbs.add([x, F + 0.36 + h * 0.4, fz + 0.04], c, r * 1.5, x * 9, 7 + h * 6, 2.6)
    }
    // on the mantel: a garland with lights, candles, a clock; a picture above; four stockings hung below
    for (let i = 0; i <= 12; i++) {
      const x = -hw - 0.1 + (i / 12) * (2 * hw + 0.2)
      a.blob(0.3, 0.2, 0.22, i % 2 ? '#2a4a30' : '#34573a', { pos: [x, F + 1.5, z1 + 0.22], detail: 0, rough: 0.25 })
      if (i % 2 === 1) bulbs.add([x, F + 1.5, z1 + 0.36], BULB_COLS[((i - 1) / 2) % 4], 0.07, i, 2.2, 2.8)
      a.blob(0.22, 0.16, 0.16, '#2e4d34', { pos: [x, F + 1.36 - 0.18 * sin(((i % 4) / 4) * PI), z1 + 0.34], detail: 0, rough: 0.25 })
    }
    for (const x of [-1.25, 1.25]) {
      a.cyl(0.06, 0.06, 0.32, 8, '#efe6d2', { pos: [x, F + 1.45, z1 + 0.16] })
      a.cone(0.035, 0.1, 5, '#ffd98a', { pos: [x, F + 1.78, z1 + 0.16], glow: true, intensity: 3 })
    }
    a.box(0.36, 0.34, 0.16, '#6b4a35', { pos: [0.55, F + 1.45, z1 + 0.1] })
    a.cyl(0.13, 0.13, 0.02, 12, '#efe6d2', { pos: [0.55, F + 1.62, z1 + 0.19], rot: [PI / 2, 0, 0] })
    // the picture: a snowy hill with a sled track running down to a little red house with one lit window
    a.at([0, F + 2.35, z1 + 0.02], 0, () => {
      a.cbox(1.3, 0.9, 0.05, '#7a5233', {})
      a.cbox(1.14, 0.74, 0.02, '#a8c4dc', { pos: [0, 0, 0.03] })
      a.cbox(1.14, 0.3, 0.02, '#f4f2ee', { pos: [0, -0.22, 0.04] })
      a.cbox(0.7, 0.04, 0.02, '#f4f2ee', { pos: [-0.15, -0.02, 0.045], rot: [0, 0, 0.42] })
      a.cbox(0.16, 0.12, 0.02, '#b8312b', { pos: [0.34, -0.2, 0.05] })
      a.cbox(0.05, 0.05, 0.02, '#ffcf6a', { pos: [0.34, -0.21, 0.06], glow: true, intensity: 1.6 })
    })
    for (const [x, c] of [[-1.3, '#b8312b'], [-0.98, '#2f6a3c'], [0.98, '#b8312b'], [1.3, '#2f6a3c']] as [number, string][])
      a.at([x, F + 1.3, z1 + 0.33], 0, () => {
        a.cbox(0.18, 0.42, 0.08, c, { pos: [0, -0.24, 0] })
        a.cbox(0.3, 0.13, 0.08, c, { pos: [0.06, -0.45, 0], rot: [0, 0, 0.2] })
        a.cbox(0.22, 0.1, 0.1, '#f4f0e6', { pos: [0, -0.02, 0] })
      })
    col(-hw, hw, 0, CEIL, z0, z1)
  }
  // ---- the spinning wheel by the hearth, a basket of wool
  a.at([-3.15, F, -3.95], 0.12, () => {
    const wood = '#8a5a36'
    a.beam([0, 0.42, -0.42], [0, 0.32, 0.45], [0.16, 0.08], wood)
    for (const [z, x] of [[-0.38, 0.12], [-0.38, -0.12], [0.4, 0]] as [number, number][]) a.beam([x * 1.6, 0, z], [x, 0.4, z * 0.95], 0.04, wood)
    for (const s of [-1, 1]) a.beam([s * 0.05, 0.38, -0.25], [s * 0.05, 0.86, -0.18], 0.035, wood)
    a.at([0, 0.88, -0.18], [0, PI / 2, 0], () => {
      a.add(new THREE.TorusGeometry(0.34, 0.025, 4, 18), wood, {})
      for (let k = 0; k < 6; k++) a.at([0, 0, 0], [0, 0, (k * PI) / 6], () => a.cbox(0.012, 0.66, 0.015, wood, {}))
      a.ccyl(0.05, 0.12, 8, wood, { rot: [PI / 2, 0, 0] })
    })
    a.beam([0, 0.38, 0.28], [0, 0.98, 0.33], 0.03, wood)
    a.ball(0.1, 0.14, 0.1, '#e9dfcc', { pos: [0, 0.98, 0.33], w: 6, h: 4 })
    a.beam([0, 0.6, 0.2], [0.02, 1.22, 0.05], 0.022, wood)
    a.blob(0.16, 0.28, 0.16, '#f2ece0', { pos: [0.02, 1.2, 0.05], detail: 0, rough: 0.12 })
    a.beam([0, 0.06, -0.15], [0, 0.04, 0.2], [0.24, 0.04], wood)
  })
  a.at([-3.7, F, -3.15], 0, () => {
    a.cyl(0.24, 0.2, 0.26, 10, '#a07a50')
    for (const [x, z, c] of [[-0.07, 0.04, '#c0392f'], [0.08, -0.05, '#e8e2d4'], [0.02, 0.1, '#3f7a4a']] as [number, number, string][]) a.ball(0.18, 0.17, 0.18, c, { pos: [x, 0.3, z], w: 7, h: 5 })
  })
  // ---- the armchair turned to the fire, a little table with a book and a cup; a long-case clock in the corner
  const chairYaw = atan2(-2.5, -1.3)
  a.at([2.5, F, -3.15], chairYaw, () => {
    const plaid: ColorFn = (p, _n, out) => out.set((floor(p.x * 6 + 40) + floor(p.y * 6 + 40)) % 2 ? '#a8322c' : '#7d2622')
    a.box(0.95, 0.42, 0.88, plaid, {})
    a.box(0.82, 0.14, 0.72, '#b8443a', { pos: [0, 0.42, 0.05] })
    a.box(0.95, 0.85, 0.18, plaid, { pos: [0, 0.42, -0.35] })
    a.ball(0.95, 0.4, 0.2, plaid, { pos: [0, 1.26, -0.35], w: 10, h: 5 })
    for (const s of [-1, 1]) {
      a.box(0.16, 0.3, 0.86, plaid, { pos: [s * 0.4, 0.42, 0] })
      a.ball(0.18, 0.18, 0.86, '#9a2e28', { pos: [s * 0.4, 0.72, 0], w: 8, h: 4 })
      a.box(0.1, 0.5, 0.3, plaid, { pos: [s * 0.44, 0.75, -0.3] })
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) a.box(0.07, 0.1, 0.07, '#4a3020', { pos: [sx * 0.4, -0.1, sz * 0.36] })
    a.beam([-0.35, 1.2, -0.3], [-0.3, 0.45, 0.32], [0.55, 0.04], '#e2d6bc')
    a.box(0.4, 0.12, 0.3, '#2f5a3a', { pos: [0.1, 0.56, -0.18], rot: 0.3 })
  })
  a.at([3.6, F, -2.15], 0, () => {
    a.cyl(0.25, 0.25, 0.04, 10, '#7a5233', { pos: [0, 0.6, 0] })
    a.cyl(0.04, 0.06, 0.6, 6, '#5a3a2a')
    a.box(0.24, 0.05, 0.17, '#7a2e2a', { pos: [-0.04, 0.64, 0.02], rot: 0.4 })
    a.cyl(0.05, 0.04, 0.09, 8, '#f1efe8', { pos: [0.1, 0.64, -0.06] })
  })
  cs.push({ kind: 'box', x: ox + 2.5, y: 0.55, z: oz - 3.15, hx: 0.5, hy: 0.55, hz: 0.48, ry: chairYaw })
  a.at([3.92, F, -4.85], -PI / 2, () => {
    a.box(0.5, 0.3, 0.36, '#5a3a2a', {})
    a.box(0.42, 1.2, 0.3, '#6b4a35', { pos: [0, 0.3, 0] })
    a.box(0.52, 0.55, 0.38, '#5a3a2a', { pos: [0, 1.5, 0] })
    a.cyl(0.18, 0.18, 0.02, 14, '#efe6d2', { pos: [0, 1.78, 0.19], rot: [PI / 2, 0, 0] })
    a.cbox(0.02, 0.14, 0.01, '#2b2a2e', { pos: [0, 1.82, 0.2] })
    a.cbox(0.1, 0.02, 0.01, '#2b2a2e', { pos: [0.04, 1.78, 0.2] })
    a.cbox(0.2, 0.08, 0.36, '#5a3a2a', { pos: [0, 2.08, 0] })
    a.cyl(0.07, 0.07, 0.01, 10, '#c9a54a', { pos: [0, 0.8, 0.155], rot: [PI / 2, 0, 0] })
  })
  col(3.65, 4.2, 0, 2.1, -5.1, -4.6)
  // ---- the rug before the fire, the cat asleep on it
  {
    const rug = new THREE.RingGeometry(0.001, 1, 40, 10)
    rug.rotateX(-PI / 2)
    const cz = -2.35
    const rings: ColorFn = (p, _n, out) => {
      const q = hypot((p.x - ox) / 1.75, (p.z - oz - cz) / 1.15)
      out.set(q > 0.92 ? '#2f5a3a' : q > 0.82 ? '#e8d9b8' : q > 0.7 ? '#9a2a26' : q > 0.6 ? '#e8d9b8' : q > 0.32 ? '#a8322c' : '#d9a03a')
    }
    a.add(rug, rings, { pos: [0, F + 0.006, cz], scale: [1.75, 1, 1.15] })
    a.at([-0.75, F, -3.05], 0.6, () => {
      a.blob(0.5, 0.22, 0.38, '#d98a3a', { pos: [0, 0.11, 0], detail: 1, rough: 0.06 })
      a.ball(0.2, 0.17, 0.19, '#d98a3a', { pos: [0.24, 0.12, 0.08], w: 7, h: 5 })
      for (const s of [-1, 1]) a.cone(0.035, 0.08, 4, '#c27a30', { pos: [0.27, 0.19, 0.08 + s * 0.06] })
      a.beam([-0.2, 0.06, 0.14], [0.18, 0.04, 0.22], 0.05, '#c27a30')
    })
  }
  // ---- the table with its lamp, two chairs
  {
    const tx = -2.35, tz = 0.4
    a.at([tx, F, tz], 0, () => {
      a.cyl(0.08, 0.1, 0.72, 8, '#6b4a35')
      a.cyl(0.36, 0.42, 0.06, 10, '#6b4a35')
      a.cyl(0.66, 0.7, 0.2, 18, '#a82c27', { pos: [0, 0.58, 0], open: true })
      a.cyl(0.705, 0.71, 0.05, 18, '#f1ebde', { pos: [0, 0.53, 0], open: true })
      a.cyl(0.66, 0.66, 0.03, 18, '#b8312b', { pos: [0, 0.76, 0] })
      a.cyl(0.11, 0.13, 0.12, 10, '#b8913c', { pos: [0.12, 0.79, -0.08] })
      a.cyl(0.05, 0.08, 0.16, 8, '#b8913c', { pos: [0.12, 0.91, -0.08] })
      a.cyl(0.06, 0.07, 0.24, 8, '#ffc370', { pos: [0.12, 1.06, -0.08], glow: true, intensity: 2.8 })
      a.cyl(0.12, 0.22, 0.18, 10, '#f4e6c4', { pos: [0.12, 1.22, -0.08], open: true, glow: true, intensity: 1.35 })
      a.cyl(0.18, 0.18, 0.015, 12, '#e8e2d4', { pos: [-0.22, 0.79, 0.15] })
      for (let k = 0; k < 5; k++) a.cyl(0.045, 0.045, 0.02, 8, '#b77b3e', { pos: [-0.22 + cos(k * 1.26) * 0.08, 0.81, 0.15 + sin(k * 1.26) * 0.08] })
      for (const [x, z] of [[0.3, 0.3], [-0.38, -0.26]] as [number, number][]) a.cyl(0.05, 0.045, 0.1, 8, '#b8312b', { pos: [x, 0.79, z] })
    })
    for (const [x, z, yaw] of [[tx + 0.9, tz + 0.15, -PI / 2 + 0.2], [tx - 0.85, tz - 0.3, PI / 2 + 0.3]] as V3[])
      a.at([x, F, z], yaw, () => {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) a.box(0.05, 0.45, 0.05, '#6b4a35', { pos: [sx * 0.19, 0, sz * 0.19] })
        a.box(0.46, 0.05, 0.46, '#7a5233', { pos: [0, 0.45, 0] })
        a.blob(0.4, 0.07, 0.4, GREEN, { pos: [0, 0.52, 0], detail: 0, rough: 0.03 })
        for (const sx of [-1, 1]) a.box(0.05, 0.5, 0.05, '#6b4a35', { pos: [sx * 0.19, 0.5, -0.21] })
        for (const y of [0.7, 0.92]) a.box(0.42, 0.06, 0.04, '#6b4a35', { pos: [0, y, -0.21] })
      })
    cs.push({ kind: 'cyl', x: ox + tx, y: 0.45, z: oz + tz, r: 0.7, hh: 0.45 })
  }
  // ---- the shelves on the west wall: books, jars of preserves, a toy drum, a clock, greenery along the top
  {
    const x0 = -IX, x1 = -IX + 0.38, z0 = -2.95, z1 = -0.95, H = 2.3
    a.box(x1 - x0, H, 0.05, '#6b4a35', { pos: [(x0 + x1) / 2, F, z0] })
    a.box(x1 - x0, H, 0.05, '#6b4a35', { pos: [(x0 + x1) / 2, F, z1] })
    a.box(x1 - x0, 0.06, z1 - z0 + 0.06, '#6b4a35', { pos: [(x0 + x1) / 2, F + H, (z0 + z1) / 2] })
    const bookC = ['#7a2e2a', '#2f5a3a', '#3a4e7a', '#b8913c', '#6b3a5a', '#8a5a36', '#2e4d6b', '#a8442c']
    for (let k = 0; k < 5; k++) {
      const y = F + 0.08 + k * 0.46
      a.box(x1 - x0, 0.04, z1 - z0, '#7a5233', { pos: [(x0 + x1) / 2, y - 0.04, (z0 + z1) / 2] })
      if (k === 4) continue
      let z = z0 + 0.06
      let i = 0
      while (z < z1 - 0.1) {
        const bw = 0.04 + a.rand() * 0.05, bh = 0.24 + a.rand() * 0.14
        if (k === 1 && i === 7) {
          for (let j = 0; j < 3; j++) {
            a.cyl(0.06, 0.06, 0.16, 8, ['#a8322c', '#c88a2c', '#6b2a4a'][j], { pos: [x0 + 0.2, y, z + 0.07 + j * 0.15] })
            a.cyl(0.065, 0.065, 0.03, 8, '#e8dcc4', { pos: [x0 + 0.2, y + 0.16, z + 0.07 + j * 0.15] })
          }
          z += 0.48
        } else if (k === 2 && i === 4) {
          a.cyl(0.13, 0.13, 0.16, 10, '#b8312b', { pos: [x0 + 0.2, y, z + 0.15] })
          a.cyl(0.135, 0.135, 0.025, 10, '#f1efe8', { pos: [x0 + 0.2, y + 0.16, z + 0.15] })
          z += 0.34
        } else {
          const lean = i % 9 === 8 ? 0.25 : 0
          a.box(0.26, bh, bw, bookC[(i * 5 + k * 3) % bookC.length], { pos: [x0 + 0.17, y, z + bw / 2], rot: [lean, 0, 0], jitter: 0.08 })
          z += bw + 0.008 + (lean ? 0.08 : 0)
        }
        i++
      }
    }
    a.box(0.18, 0.3, 0.24, '#5a3a2a', { pos: [x0 + 0.2, F + 2.36, (z0 + z1) / 2] })
    a.cyl(0.09, 0.09, 0.02, 10, '#efe6d2', { pos: [x0 + 0.3, F + 2.53, (z0 + z1) / 2], rot: [0, 0, PI / 2] })
    for (let k = 0; k < 6; k++) a.blob(0.2, 0.14, 0.18, '#2e4d34', { pos: [x0 + 0.24, F + 2.42, z0 + 0.15 + k * 0.33], detail: 0, rough: 0.25 })
    col(x0, x1 + 0.02, 0, F + H, z0, z1)
  }
  // ---- the sideboard on the east wall: plates, a jug, a gingerbread house
  {
    const x0 = IX - 0.46, x1 = IX, z0 = -0.85, z1 = 0.85, H = 0.92
    a.box(x1 - x0, H, z1 - z0, boardsFn('#7a5233', 0.42, 'z'), { pos: [(x0 + x1) / 2, F, 0] })
    a.box(x1 - x0 + 0.06, 0.05, z1 - z0 + 0.08, '#8a6440', { pos: [(x0 + x1) / 2, F + H, 0] })
    for (const z of [-0.42, 0.42]) a.cbox(0.02, 0.6, 0.7, '#6b4a35', { pos: [x0 - 0.005, F + 0.42, z] })
    for (const [z, r] of [[-0.55, 0.16], [-0.2, 0.19], [0.18, 0.16]] as [number, number][]) a.cyl(r, r, 0.025, 14, '#e8eef4', { pos: [x1 - 0.08, F + H + 0.05 + r, z], rot: [0, 0, PI / 2 - 0.15] })
    a.cyl(0.09, 0.11, 0.24, 10, '#3a5a8a', { pos: [x0 + 0.2, F + H + 0.05, 0.5] })
    a.at([x0 + 0.24, F + H + 0.05, -0.05], 0, () => {
      a.box(0.22, 0.14, 0.18, '#a8642a', {})
      for (const s of [-1, 1]) a.cbox(0.24, 0.025, 0.14, '#f4f0e6', { pos: [0, 0.19, s * 0.05], rot: [s * 0.75, 0, 0] })
    })
    col(x0, x1, 0, F + H, z0, z1)
  }
  // ---- the window seat under the west front window: a padded bench, cushions at its ends, the toy cart
  {
    const { x0, x1, z0, z1, top } = SEAT
    a.box(x1 - x0, top - 0.1, z1 - z0, boardsFn('#7a5233', 0.3, 'x'), { pos: [(x0 + x1) / 2, F - 0.02, (z0 + z1) / 2] })
    a.blob(x1 - x0 - 0.04, 0.16, z1 - z0 - 0.04, '#b8443a', { pos: [(x0 + x1) / 2, top - 0.04, (z0 + z1) / 2], detail: 1, rough: 0.02 })
    for (const s of [-1, 1]) a.box(0.08, 0.95, z1 - z0, '#7a5233', { pos: [s < 0 ? x0 - 0.04 : x1 + 0.04, F - 0.02, (z0 + z1) / 2] })
    for (const [x, c, yaw] of [[x0 + 0.3, GREEN, 0.3], [x1 - 0.28, '#e8d9b8', -0.3]] as [number, string, number][]) a.blob(0.42, 0.42, 0.18, c, { pos: [x, top + 0.24, z1 - 0.18], rot: [0, yaw, 0], detail: 1, rough: 0.04 })
    // the toy cart: a red wagon with low sides and four little wheels, its handle laid along the cushion
    const w = CART_IN.wheel, hb = CART_IN.bed / 2
    a.at([CART_IN.x, top, CART_IN.z], 0, () => {
      const bedY = 2 * w
      a.box(2 * hb, 0.03, 2 * hb, '#c0392f', { pos: [0, bedY - 0.03, 0] })
      for (const s of [-1, 1]) {
        a.box(2 * hb, 0.14, 0.03, '#c0392f', { pos: [0, bedY - 0.02, s * (hb + 0.015)] })
        a.box(0.03, 0.14, 2 * hb, '#c0392f', { pos: [s * (hb + 0.015), bedY - 0.02, 0] })
        for (const t of [-1, 1]) {
          a.ccyl(w, 0.04, 10, '#2b2a2e', { pos: [t * (hb - 0.14), w, s * (hb + 0.05)], rot: [PI / 2, 0, 0] })
          a.ccyl(w * 0.4, 0.05, 8, '#d9b24a', { pos: [t * (hb - 0.14), w, s * (hb + 0.06)], rot: [PI / 2, 0, 0] })
        }
      }
      a.beam([hb, bedY, 0], [hb + 0.42, 0.04, 0.05], 0.03, '#3a2a20')
      a.add(new THREE.TorusGeometry(0.06, 0.015, 4, 10), '#3a2a20', { pos: [hb + 0.45, 0.05, 0.05], rot: [PI / 2, 0, 0] })
    })
    // sills inside both front windows; candles on the big window's
    for (const win of [WIN_L, WIN_R]) a.box(win.x1 - win.x0 + 0.2, 0.05, 0.24, '#8a6440', { pos: [(win.x0 + win.x1) / 2, win.y0 - 0.05, IZ - 0.07] })
    for (const x of [WIN_R.x0 + 0.25, WIN_R.x1 - 0.25]) {
      a.cyl(0.05, 0.05, 0.22, 8, '#f1efe8', { pos: [x, WIN_R.y0, IZ - 0.08] })
      a.cone(0.03, 0.08, 5, '#ffd98a', { pos: [x, WIN_R.y0 + 0.22, IZ - 0.08], glow: true, intensity: 3.2 })
    }
    cs.push({ kind: 'box', x: ox + (x0 + x1) / 2, y: top / 2, z: oz + (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: top / 2, hz: (z1 - z0) / 2 })
  }
  // ---- the tree in the room: in a tub behind the big front window, lights, baubles, a star; presents and a sack
  {
    const { x, z, h, r, skirt } = TREE_IN
    a.at([x, F, z], 0, () => {
      a.cyl(0.36, 0.3, 0.38, 12, '#8a5a36')
      a.cyl(0.38, 0.38, 0.04, 12, '#5a3a2a', { pos: [0, 0.3, 0] })
      a.cyl(0.55, 0.55, 0.02, 16, '#b8312b', { pos: [0, 0.005, 0] })
      firTree(a, h, r, skirt, true)
    })
    decorateFir(a, bulbs, [x, F, z], h, r, skirt, { turns: 4.2, n: 46, baubles: 16, size: 0.11, seed: 1.3 })
    const [gx, , gz] = HOUSE_SPOTS.sacks
    const wrap = ['#c0392f', '#2f6a3c', '#d9b24a', '#3a5aa8', '#f1efe8', '#8a3a6a']
    const rib = ['#f1d47a', '#f1efe8', '#c0392f', '#f1efe8', '#c0392f', '#f1d47a']
    let k = 0
    for (let i = 0; i < 14 && k < 8; i++) {
      const ang = i * 0.9 + 0.4
      const d = 0.66 + (i % 3) * 0.2
      const px = x + cos(ang) * d, pz = z + sin(ang) * d
      const s = 0.28 + ((i * 7) % 5) * 0.05
      if (abs(px - gx) < 0.42 + s * 0.75 && abs(pz - gz) < 0.42 + s * 0.75) continue
      if (px > IX - s * 0.75 || pz > IZ - s * 0.75) continue
      a.at([px, F, pz], ang, () => {
        a.box(s, s * 0.8, s, wrap[k % 6], {})
        a.box(s + 0.01, s * 0.8 + 0.01, 0.05, rib[k % 6], {})
        a.box(0.05, s * 0.8 + 0.01, s + 0.01, rib[k % 6], {})
        for (const t of [-1, 1]) a.cone(0.04, 0.09, 4, rib[k % 6], { pos: [t * 0.04, s * 0.8, 0], rot: [0, 0, t * 1.1] })
      })
      k++
    }
    // the sack of presents, between the room and the gift's hiding place
    a.at([gx - 0.76, F, gz - 0.65], 0.5, () => {
      a.blob(0.62, 0.66, 0.58, '#b89a6a', { pos: [0, 0.33, 0], detail: 1, rough: 0.08 })
      a.cyl(0.1, 0.16, 0.14, 8, '#a8895c', { pos: [0, 0.64, 0] })
      a.add(new THREE.TorusGeometry(0.11, 0.025, 4, 8), '#c0392f', { pos: [0, 0.72, 0], rot: [PI / 2, 0, 0] })
      a.box(0.2, 0.2, 0.2, '#2f6a3c', { pos: [0.08, 0.68, 0.06], rot: 0.4 })
      a.box(0.16, 0.22, 0.16, '#d9b24a', { pos: [-0.1, 0.66, -0.04], rot: -0.3 })
    })
    cs.push({ kind: 'cyl', x: ox + x, y: (F + h) / 2, z: oz + z, r: 0.38, hh: (F + h) / 2 })
  }
  // ---- warm lights strung along the ceiling beams
  BEAMS.forEach((z, i) => lightString(a, bulbs, [-IX + 0.1, CEIL - 0.32, z + 0.16], [IX - 0.1, CEIL - 0.32, z + 0.16], { step: 0.45, sag: 0.25, hooks: 3, size: 0.08, phase: i * 2, intensity: 2.6 }))

  ext.pop()
  inside.pop()
  bulbs.off = [0, 0, 0]
}

// ---------------------------------------------------------------------------------------------------------
// The yard

/** A picket run from (ax, az) to (bx, bz) (POI-local): white pickets with pointed tops on two rails, square posts
 *  with caps every ~2.4 m, one collider. Returns the post positions (for strings of lights). */
function picketRun(a: Asm, cs: PShape[], ax: number, az: number, bx: number, bz: number): [number, number][] {
  const L = hypot(bx - ax, bz - az)
  const yaw = atan2(bx - ax, bz - az) - PI / 2
  const n = max(1, floor(L / 0.19))
  for (let i = 1; i < n; i++) {
    const t = i / n
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t
    const h = 0.9 + (i % 2) * 0.05
    a.box(0.085, h, 0.04, WHITE, { pos: [x, -0.05, z], rot: yaw })
    a.cone(0.06, 0.1, 4, WHITE, { pos: [x, h - 0.05, z], rot: yaw + PI / 4 })
  }
  for (const y of [0.25, 0.68]) a.cbox(L, 0.07, 0.045, '#e9e2d4', { pos: [(ax + bx) / 2, y, (az + bz) / 2], rot: [0, yaw, 0] })
  const np = max(1, Math.round(L / 2.4))
  const posts: [number, number][] = []
  for (let i = 0; i <= np; i++) {
    const t = i / np
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t
    a.box(0.14, 1.12, 0.14, WHITE, { pos: [x, -0.05, z], rot: yaw })
    a.box(0.2, 0.06, 0.2, WHITE, { pos: [x, 1.07, z], rot: yaw })
    posts.push([x, z])
  }
  cs.push({ kind: 'box', x: (ax + bx) / 2, y: 0.55, z: (az + bz) / 2, hx: L / 2, hy: 0.55, hz: 0.08, ry: yaw })
  return posts
}

/** A string of lights along a fence top through its posts (POI-local; the wire hangs between posts). */
function fenceLights(a: Asm, bulbs: Bulbs, posts: [number, number][], phase: number) {
  for (let i = 0; i + 1 < posts.length; i++) {
    const [ax, az] = posts[i], [bx, bz] = posts[i + 1]
    lightString(a, bulbs, [ax, 1.1, az], [bx, 1.1, bz], { step: 0.36, sag: 0.16, hooks: 1, size: 0.13, phase: phase + i * 3, start: i })
  }
}

/** A built prop placed in an Asm's frame. */
function putProp(a: Asm, prop: { solid: THREE.BufferGeometry | null; glow: THREE.BufferGeometry | null }, pos: V3, yaw: number, scale: number) {
  a.at(
    pos,
    yaw,
    () => {
      if (prop.solid) a.raw(prop.solid)
      if (prop.glow) a.raw(prop.glow, { glow: true })
    },
    scale,
  )
}

/** Build the yard into `yard` (fence, gates and arbour, the lit fir, the snowman, a sled, shrubs and drifts) and
 *  `bulbs`; colliders into `cs`. POI-local. */
export function buildYard(yard: Asm, bulbs: Bulbs, cs: PShape[]) {
  const { x0, x1, z0, z1, gate, side0, side1 } = YARD
  bulbs.off = [0, 0, 0]
  // the fence: front either side of the gate, the sides (a gate in the east one), back to the house's flanks
  const fl = picketRun(yard, cs, x0, z1, -gate - 0.15, z1)
  const fr = picketRun(yard, cs, gate + 0.15, z1, x1, z1)
  const sl = picketRun(yard, cs, x0, z0, x0, z1)
  picketRun(yard, cs, x1, z0, x1, side0)
  const sr = picketRun(yard, cs, x1, side1, x1, z1)
  picketRun(yard, cs, -HW - 0.05, z0, x0, z0)
  picketRun(yard, cs, HW + 0.05, z0, x1, z0)
  fenceLights(yard, bulbs, fl, 0)
  fenceLights(yard, bulbs, fr, 11)
  fenceLights(yard, bulbs, sl, 23)
  fenceLights(yard, bulbs, sr, 37)
  // the side gate, standing open into the yard
  yard.at([x1, 0, side1 - 0.05], -1.25, () => {
    for (let i = 0; i < 10; i++) yard.box(0.085, 0.92, 0.04, WHITE, { pos: [-0.12 - i * 0.2, -0.05, 0] })
    for (const y of [0.25, 0.68]) yard.cbox(2.05, 0.07, 0.045, '#e9e2d4', { pos: [-1.05, y, 0] })
    yard.beam([-0.15, 0.25, 0.03], [-1.95, 0.68, 0.03], [0.07, 0.04], '#e9e2d4')
  })
  // the front gate: two leaves swung inward, an arched arbour over it wound with garland and lights, lanterns
  for (const s of [-1, 1])
    yard.at([s * (gate + 0.1), 0, z1], s < 0 ? 1.2 : -1.2 + PI, () => {
      for (let i = 0; i < 6; i++) yard.box(0.085, 0.86, 0.04, WHITE, { pos: [-0.1 - i * 0.19, -0.05, 0] })
      for (const y of [0.25, 0.64]) yard.cbox(1.15, 0.07, 0.045, '#e9e2d4', { pos: [-0.6, y, 0] })
    })
  {
    const ax = gate + 0.18, top = 2.55, rise = 0.6
    for (const s of [-1, 1]) {
      yard.box(0.16, top, 0.16, WHITE, { pos: [s * ax, -0.05, z1] })
      cs.push({ kind: 'cyl', x: s * ax, y: 1.25, z: z1, r: 0.12, hh: 1.25 })
    }
    const pts: V3[] = []
    for (let i = 0; i <= 12; i++) {
      const t = (i / 12) * PI
      pts.push([-cos(t) * ax, top + sin(t) * rise, z1])
    }
    for (let i = 0; i < 12; i++) yard.beam(pts[i], pts[i + 1], [0.12, 0.16], WHITE)
    for (let i = 0; i <= 24; i++) {
      const t = i / 24
      let p: V3
      if (t < 0.3) p = [-ax, 0.3 + (t / 0.3) * (top - 0.3), z1]
      else if (t > 0.7) p = [ax, 0.3 + ((1 - t) / 0.3) * (top - 0.3), z1]
      else {
        const u = ((t - 0.3) / 0.4) * PI
        p = [-cos(u) * ax, top + sin(u) * rise, z1]
      }
      yard.blob(0.34, 0.3, 0.3, i % 2 ? '#2a4a30' : '#34573a', { pos: [p[0], p[1], p[2] + 0.02], detail: 0, rough: 0.25 })
      if (i % 2 === 0) bulbs.add([p[0], p[1] - 0.05, p[2] + 0.2], BULB_COLS[(i / 2) % 4], 0.13, i * 0.8, 2.2, 3.2)
    }
    yard.at([0, top + rise + 0.05, z1 + 0.12], 0, () => wreath(yard, 0.26))
    for (const s of [-1, 1])
      yard.at([s * (ax + 0.9), 0, z1 + 0.55], 0, () => {
        yard.box(0.14, 1.55, 0.14, '#2b2a2e', { pos: [0, -0.05, 0] })
        yard.box(0.3, 0.05, 0.3, '#2b2a2e', { pos: [0, 1.5, 0] })
        for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) yard.cbox(0.035, 0.36, 0.035, '#2b2a2e', { pos: [dx * 0.12, 1.73, dz * 0.12] })
        yard.cbox(0.22, 0.32, 0.22, '#ffc070', { pos: [0, 1.73, 0], glow: true, intensity: 3.0 })
        yard.cone(0.22, 0.18, 4, '#2b2a2e', { pos: [0, 1.91, 0], rot: PI / 4 })
        yard.ball(0.06, 0.06, 0.06, '#2b2a2e', { pos: [0, 2.12, 0], w: 5, h: 3 })
      })
    for (const s of [-1, 1]) cs.push({ kind: 'cyl', x: s * (ax + 0.9), y: 0.9, z: z1 + 0.55, r: 0.12, hh: 0.9 })
  }
  // the lit fir in the yard
  {
    const { x, z, h, r, skirt } = YARD_FIR
    yard.at([x, -0.05, z], 0.4, () => firTree(yard, h, r, skirt))
    decorateFir(yard, bulbs, [x, -0.05, z], h, r, skirt, { turns: 5, n: 78, baubles: 22, size: 0.16, seed: 0.4, intensity: 3.3 })
    cs.push({ kind: 'cyl', x, y: 1.5, z, r: 0.4, hh: 1.5 })
  }
  // the snowman, a sled left by the side gate, potted firs by the porch steps, holly at the porch's corners
  yard.at([SNOWMAN.x, -0.05, SNOWMAN.z], SNOWMAN.yaw, () => snowman(yard))
  cs.push({ kind: 'cyl', x: SNOWMAN.x, y: 1.0, z: SNOWMAN.z, r: 0.55, hh: 1.0 })
  yard.at([7.3, 0, 7.4], 2.4, () => sled(yard, 1.3, true))
  for (const s of [-1, 1]) {
    const px = s * 1.75, pz = HOUSE.z + HD + PORCH.d + 0.45
    yard.at([px, 0, pz], 0, () => {
      yard.cyl(0.3, 0.24, 0.45, 10, '#7a3a2c')
      firTree(yard, 1.45, 0.42, 0.45)
    })
    for (let k = 0; k < 8; k++) {
      const t = (k / 8) * PI * 4, y = 0.55 + (k / 8) * 0.8, rr = 0.42 * (1 - ((y - 0.45) / 1.0) * 0.86) + 0.02
      bulbs.add([px + cos(t) * rr, y, pz + sin(t) * rr], BULB_COLS[(k + (s > 0 ? 1 : 3)) % 4], 0.08, k * 1.9 + s, 2.6, 3.0)
    }
    putProp(yard, P.bush(950 + s, true), [s * 5.7, -0.05, HOUSE.z + HD + 0.9], s * 0.7, 1.1)
  }
  // a bird table by the west fence, with two robins
  yard.at([-7.4, 0, 8.2], 0.3, () => {
    yard.cyl(0.06, 0.07, 1.4, 6, '#5b4331')
    yard.box(0.7, 0.05, 0.55, '#8a6440', { pos: [0, 1.4, 0] })
    for (const s of [-1, 1]) yard.cbox(0.8, 0.04, 0.4, '#7a3a2c', { pos: [0, 1.82, s * 0.16], rot: [s * 0.55, 0, 0] })
    for (const s of [-1, 1]) yard.box(0.04, 0.42, 0.04, '#5b4331', { pos: [s * 0.3, 1.42, 0] })
    for (const [dx, yaw] of [[-0.15, 0.4], [0.18, -2.4]] as [number, number][])
      yard.at([dx, 1.45, 0.08], yaw, () => {
        yard.ball(0.14, 0.12, 0.11, '#6b4a35', { pos: [0, 0.07, 0], w: 6, h: 4 })
        yard.ball(0.09, 0.08, 0.1, '#d8462e', { pos: [0.05, 0.06, 0], w: 5, h: 4 })
        yard.ball(0.08, 0.08, 0.08, '#6b4a35', { pos: [0.07, 0.15, 0], w: 5, h: 4 })
        yard.cone(0.015, 0.04, 4, '#2b2a2e', { pos: [0.11, 0.15, 0], rot: [0, 0, -PI / 2] })
      })
  })
  cs.push({ kind: 'cyl', x: -7.4, y: 0.9, z: 8.2, r: 0.3, hh: 0.9 })
  // snow drifted against the fence and round the yard's corners
  for (const [x, z, sx, sz, yaw] of [[-8.2, 16.4, 2.6, 1.2, 0.3], [8.1, 16.6, 2.2, 1.0, -0.2], [-8.4, 5.0, 1.0, 3.0, 0], [8.4, 4.4, 1.0, 2.2, 0], [-4.5, 17.0, 3.0, 0.8, 0], [4.8, 16.9, 2.6, 0.8, 0], [-2.5, 9.6, 1.6, 0.7, 0.4]] as [number, number, number, number, number][])
    yard.blob(sx, 0.55, sz, '#f6f5f2', { pos: [x, 0.0, z], rot: yaw, detail: 1, rough: 0.06 })
}

/** The two open front windows' warm glass (drawn additive so the lit room shows through), POI-local. */
export function glassGeometry() {
  const pos: number[] = []
  for (const w of [WIN_L, WIN_R]) {
    const g = new THREE.PlaneGeometry(w.x1 - w.x0, w.y1 - w.y0).toNonIndexed()
    g.translate(HOUSE.x + (w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2, HOUSE.z + HD - T / 2 + 0.035)
    pos.push(...(g.attributes.position.array as Float32Array))
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.computeVertexNormals()
  out.computeBoundingSphere()
  return out
}

/** Is (x, z) (POI-local) on the house, its porch, or within the yard fence (with a margin)? */
export function inHouseYard(x: number, z: number, m = 0) {
  const onHouse = abs(x - HOUSE.x) < HW + 1.2 + m && z - HOUSE.z > -HD - 1.2 - m && z - HOUSE.z < HD + PORCH.d + 0.8 + m
  const inYard = x > YARD.x0 - m && x < YARD.x1 + m && z > YARD.z0 - m && z < YARD.z1 + 1 + m
  return onHouse || inYard
}
