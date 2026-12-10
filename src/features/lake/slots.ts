/**
 * The 120 slots under the tree (fishing.md §4 "The pile under the tree"). Pure and deterministic: the slot number is the
 * storage key, so changing this file re-lays the pile but never loses a gift. The renderer passes the world's ground
 * height and the segment-0 strut's angle; tests/lake and scripts/fish-sim.mjs check the result.
 */
import { rng, PILE_CAP } from './lakePile'

export const SHAPES = ['cube', 'tall', 'flat', 'hatbox', 'long'] as const

type Ring = { id: string; layer: 0 | 1 | 2; r: number; n: number; use: number; size: readonly [number, number]; on?: readonly string[] }
/** In fill order: the lowest free slot fills first, so A, then B, D, the crown F, C and E. */
export const RINGS: readonly Ring[] = [
  { id: 'A', layer: 0, r: 3.75, n: 19, use: 19, size: [0.55, 0.85] },
  { id: 'B', layer: 0, r: 4.6, n: 23, use: 23, size: [0.5, 0.8] },
  { id: 'D', layer: 1, r: 4.15, n: 20, use: 20, size: [0.45, 0.65], on: ['A', 'B'] },
  { id: 'F', layer: 2, r: 4.0, n: 14, use: 14, size: [0.4, 0.55], on: ['D'] },
  { id: 'C', layer: 0, r: 5.45, n: 28, use: 28, size: [0.5, 0.8] },
  { id: 'E', layer: 1, r: 5.0, n: 25, use: 16, size: [0.45, 0.6], on: ['B', 'C'] },
]
/** No slot centre within this of the strut's line in plan view. */
export const LANE = 1.3
/** Every footprint stays between these radii (the trunk, and well inside the recovered gifts). */
export const R_IN = 3.3
export const R_OUT = 5.95
/** Layer 0 sits this far above the ground (the skirt). */
export const SKIRT = 0.065

export type Slot = {
  i: number
  ring: string
  layer: 0 | 1 | 2
  /** Plan position (world, tree at the origin) and its polar form: θ clockwise from 12 o'clock, x = sin θ·r, z = −cos θ·r. */
  x: number
  z: number
  r: number
  theta: number
  /** SHAPES index; size along the box's long axis, across it, and its height (m). */
  shape: number
  w: number
  d: number
  h: number
  /** Rotation about +y (three.js convention). */
  yaw: number
  /** The up vector's horizontal part for a resting tilt (0, 0 for none). */
  tiltX: number
  tiltZ: number
  /** Ground under it + SKIRT: where it sits on layer 0, or on the skirt when a support is missing. */
  y0: number
  /** Where it sits when every support is there. */
  y: number
  /** The slots it rests on (upper layers). */
  supports: number[]
}

const TAU = Math.PI * 2
const DEG = Math.PI / 180

/** Van der Corput in base 2: 0, 1/2, 1/4, 3/4, 1/8 … */
export function vdc(k: number): number {
  let v = 0
  let d = 0.5
  while (k) {
    if (k & 1) v += d
    k >>= 1
    d /= 2
  }
  return v
}

/** The four plan corners of a slot's footprint (x, z pairs). */
export function corners(s: Pick<Slot, 'x' | 'z' | 'w' | 'd' | 'yaw'>): number[] {
  const c = Math.cos(s.yaw)
  const n = Math.sin(s.yaw)
  // local +x (the long axis) is (cos yaw, −sin yaw) in x, z; local +z is (sin yaw, cos yaw)
  const ax = (c * s.w) / 2
  const az = (-n * s.w) / 2
  const bx = (n * s.d) / 2
  const bz = (c * s.d) / 2
  return [s.x + ax + bx, s.z + az + bz, s.x - ax + bx, s.z - az + bz, s.x - ax - bx, s.z - az - bz, s.x + ax - bx, s.z + az - bz]
}

/** How deep two footprints overlap in plan (m; ≤ 0 when apart), by separating axes. */
export function overlap(a: Pick<Slot, 'x' | 'z' | 'w' | 'd' | 'yaw'>, b: Pick<Slot, 'x' | 'z' | 'w' | 'd' | 'yaw'>): number {
  const ca = corners(a)
  const cb = corners(b)
  let depth = Infinity
  for (const yaw of [a.yaw, b.yaw]) {
    for (const [ux, uz] of [
      [Math.cos(yaw), -Math.sin(yaw)],
      [Math.sin(yaw), Math.cos(yaw)],
    ]) {
      let a0 = Infinity
      let a1 = -Infinity
      let b0 = Infinity
      let b1 = -Infinity
      for (let k = 0; k < 8; k += 2) {
        const pa = ca[k] * ux + ca[k + 1] * uz
        const pb = cb[k] * ux + cb[k + 1] * uz
        a0 = Math.min(a0, pa)
        a1 = Math.max(a1, pa)
        b0 = Math.min(b0, pb)
        b1 = Math.max(b1, pb)
      }
      depth = Math.min(depth, Math.min(a1, b1) - Math.max(a0, b0))
      if (depth <= 0) return depth
    }
  }
  return depth
}

/** The nearest and farthest a footprint reaches from the trunk's axis. */
export function radialSpan(s: Pick<Slot, 'x' | 'z' | 'w' | 'd' | 'yaw'>): [number, number] {
  const c = corners(s)
  let lo = Infinity
  let hi = 0
  for (let k = 0; k < 8; k += 2) {
    const r = Math.hypot(c[k], c[k + 1])
    lo = Math.min(lo, r)
    hi = Math.max(hi, r)
  }
  // an edge can pass closer to the axis than its corners do
  for (let k = 0; k < 8; k += 2) {
    const x0 = c[k]
    const z0 = c[k + 1]
    const x1 = c[(k + 2) % 8]
    const z1 = c[(k + 3) % 8]
    const dx = x1 - x0
    const dz = z1 - z0
    const t = Math.max(0, Math.min(1, -(x0 * dx + z0 * dz) / (dx * dx + dz * dz)))
    lo = Math.min(lo, Math.hypot(x0 + dx * t, z0 + dz * t))
  }
  return [lo, hi]
}

/** Plan distance from a point to the strut's line (a ray from the trunk at angle `strut`). */
export function laneDistance(x: number, z: number, strut: number): number {
  const ux = Math.sin(strut)
  const uz = -Math.cos(strut)
  const along = x * ux + z * uz
  if (along <= 0) return Math.hypot(x, z)
  return Math.abs(x * uz - z * ux)
}

/**
 * The slots, in slot order. `ground(x, z)` is the world's ground height; `strut` is the segment-0 support's angle
 * (clockwise from 12 o'clock), `rampPoint(0.5 / RAMP.segments).angle`.
 */
export function buildSlots(ground: (x: number, z: number) => number, strut: number): Slot[] {
  const out: Slot[] = []
  const byRing = new Map<string, Slot[]>()
  for (const ring of RINGS) {
    // the lane's half-angle at this ring, a little wider than the centre rule so jitter can't cross it
    const half = Math.asin(Math.min(1, (LANE + 0.06) / (ring.r - 0.1)))
    const step = (TAU - 2 * half) / ring.n
    const start = strut + half
    const rel = (((Math.PI - start) % TAU) + TAU) % TAU
    const j0 = Math.max(0, Math.min(ring.n - 1, Math.round(rel / step - 0.5)))
    const used = new Uint8Array(ring.n)
    const list: Slot[] = []
    for (let k = 0; k < ring.use; k++) {
      let j = (j0 + Math.floor(vdc(k) * ring.n)) % ring.n
      for (let o = 0; o < ring.n; o++) {
        const a = (j + o) % ring.n
        const b = (j - o + ring.n) % ring.n
        if (!used[a]) {
          j = a
          break
        }
        if (!used[b]) {
          j = b
          break
        }
      }
      used[j] = 1
      const i = out.length
      const R = rng(9100 + i)
      const shape = Math.min(4, Math.floor(R() * 5))
      const F = ring.size[0] + (ring.size[1] - ring.size[0]) * R()
      const dims: [number, number, number][] = [
        [F, F * 0.92, F * 0.86],
        [F * 0.72, F * 0.72, F * 1.18],
        [F, F * 0.8, F * 0.42],
        [F * 0.9, F * 0.9, F * 0.62],
        [F * 1.1, F * 0.5, F * 0.45],
      ]
      const [w, d, h] = dims[shape]
      const yawOff = (R() * 2 - 1) * 25 * DEG
      const jr = (R() * 2 - 1) * 0.08
      const jt = R() * 2 - 1
      const r = ring.r + jr
      const extT = w * Math.abs(Math.cos(yawOff)) + d * Math.abs(Math.sin(yawOff))
      const free = step * ring.r - extT
      const theta = start + (j + 0.5) * step + (jt * Math.max(0, free / 2 - 0.05) * 0.5) / r
      const s: Slot = {
        i,
        ring: ring.id,
        layer: ring.layer,
        x: Math.sin(theta) * r,
        z: -Math.cos(theta) * r,
        r,
        theta: ((theta % TAU) + TAU) % TAU,
        shape,
        w,
        d,
        h,
        yaw: -theta + yawOff,
        tiltX: 0,
        tiltZ: 0,
        y0: 0,
        y: 0,
        supports: [],
      }
      s.y0 = ground(s.x, s.z) + SKIRT
      out.push(s)
      list.push(s)
    }
    byRing.set(ring.id, list)
    // supports: the two nearest slots in the rings it rests on
    if (ring.on) {
      const below = ring.on.flatMap((id) => byRing.get(id) ?? [])
      for (const s of list) {
        const near = below
          .map((b) => ({ b, d: Math.hypot(b.x - s.x, b.z - s.z) }))
          .sort((p, q) => p.d - q.d || p.b.i - q.b.i)
          .slice(0, 2)
        s.supports = near.map((n) => n.b.i)
      }
    }
  }
  fit(out)
  // heights with every support there, and the resting tilt toward the lower support
  for (const s of out) {
    if (!s.layer) {
      s.y = s.y0
      continue
    }
    const tops = s.supports.map((k) => out[k].y + out[k].h)
    s.y = Math.max(...tops)
    const [a, b] = s.supports.map((k) => out[k])
    const lower = tops[0] <= tops[1] ? a : b
    const drop = Math.abs(tops[0] - tops[1])
    let dx = lower.x - s.x
    let dz = lower.z - s.z
    const len = Math.hypot(dx, dz) || 1
    let tilt = Math.min(8 * DEG, Math.atan2(drop, Math.hypot(a.x - b.x, a.z - b.z) || 1))
    dx /= len
    dz /= len
    if (s.layer === 2) {
      // the crown leans a little toward the trunk
      dx = dx * 0.5 - (s.x / s.r) * 0.5
      dz = dz * 0.5 - (s.z / s.r) * 0.5
      const l2 = Math.hypot(dx, dz) || 1
      dx /= l2
      dz /= l2
      tilt = Math.max(tilt, 4 * DEG)
    }
    s.tiltX = Math.sin(tilt) * dx
    s.tiltZ = Math.sin(tilt) * dz
  }
  if (out.length !== PILE_CAP) throw new Error(`buildSlots: ${out.length} slots`)
  return out
}

/** Shrinks gifts until each footprint stays inside R_IN..R_OUT and overlaps no other on its layer by more than 3 cm. */
function fit(slots: Slot[]) {
  const shrink = (s: Slot) => {
    s.w *= 0.95
    s.d *= 0.95
    s.h *= 0.95
  }
  for (let pass = 0; pass < 40; pass++) {
    let changed = false
    for (const s of slots) {
      const [lo, hi] = radialSpan(s)
      if (lo < R_IN + 0.01 || hi > R_OUT - 0.01) {
        shrink(s)
        changed = true
      }
    }
    for (let a = 0; a < slots.length; a++) {
      for (let b = a + 1; b < slots.length; b++) {
        const p = slots[a]
        const q = slots[b]
        if (p.layer !== q.layer || Math.hypot(p.x - q.x, p.z - q.z) > 1.4) continue
        if (overlap(p, q) > 0.03) {
          shrink(q)
          changed = true
        }
      }
    }
    if (!changed) return
  }
}

/**
 * Where each slot's gift sits now (`out[i]`, the base's height), given which slots show a gift: an upper gift rests on
 * the highest of its supports when they all show one, and on the skirt at its own x, z otherwise. Supports come before
 * the slots they carry, so one pass in slot order is enough.
 */
export function restHeights(slots: readonly Slot[], shown: (i: number) => boolean, out: Float32Array): void {
  for (const s of slots) {
    if (!s.layer) {
      out[s.i] = s.y0
      continue
    }
    let y = -Infinity
    for (const k of s.supports) {
      if (!shown(k)) {
        y = -Infinity
        break
      }
      y = Math.max(y, out[k] + slots[k].h)
    }
    out[s.i] = y === -Infinity ? s.y0 : y
  }
}

/** Whether a slot rests on its supports right now (else it sits on the skirt, untilted). */
export function resting(s: Slot, shown: (i: number) => boolean): boolean {
  return s.layer > 0 && s.supports.every(shown)
}

/**
 * The slots to keep empty around unsolved hides: every slot within `reach` (plan) of a hide inside r 8, and every slot
 * that rests on one of those, nearest the hides first, at most `max` (the server takes 16).
 */
export function avoidSlots(slots: readonly Slot[], hides: readonly { x: number; z: number }[], reach = 2, max = 16): number[] {
  const near = new Map<number, number>()
  for (const h of hides) {
    if (Math.hypot(h.x, h.z) >= 8) continue
    for (const s of slots) {
      const d = Math.hypot(s.x - h.x, s.z - h.z)
      if (d < reach && d < (near.get(s.i) ?? Infinity)) near.set(s.i, d)
    }
  }
  if (!near.size) return []
  // anything resting on an avoided slot goes too (it would float or sit inside its neighbours)
  for (const s of slots) {
    if (near.has(s.i)) continue
    let d = Infinity
    for (const k of s.supports) if (near.has(k)) d = Math.min(d, near.get(k)! + 0.01)
    if (d < Infinity) near.set(s.i, d)
  }
  return [...near.entries()]
    .sort((a, b) => a[1] - b[1] || a[0] - b[0])
    .slice(0, max)
    .map(([i]) => i)
}
