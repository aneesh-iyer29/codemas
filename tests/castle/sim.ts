/**
 * A walker sim of the great hall's last pillar and the snow pile (build-castle.md 4c), in the vertical plane along the
 * line from P6's centre through the middle of the pile's face: s is metres along that line from P6's centre, h is
 * height above the hall floor.
 *
 * The walker moves as world/Player.tsx moves it: horizontal speed rebuilt from the input every frame, vy integrated
 * over the frame as the average of the old and new speed, grounded (the controller's verdict on the last move) → vy −1,
 * a jump sets vy to JUMP. Rapier's character controller is replaced by plain geometry: the capsule rides P6's top, then
 * its rim (floating OFFSET over it), until its axis is `delta` past the collider's edge, where the controller lets go
 * (measured in the browser); then it flies free until it meets the face's front plane or lands.
 */
import { FACE, FACE_TOP, PILE, pileTop, pillarCol, PILLARS } from '../../src/world/sectors/castle/hall.ts'

export const WALKER = { WALK: 9, JUMP: 9, G: 26, R: 0.38, H: 1.76, OFFSET: 0.05 }
const { R, H, G, OFFSET } = WALKER

const P6 = pillarCol(PILLARS.length - 1)
/** The capsule's bottom while standing on P6 (above the hall floor). */
export const TOP = P6.top + OFFSET

/** The face as the sim sees it (PILE's numbers by default; a sweep changes them). */
export type Face = { D: number; tilt: number; slotY: number; slotH: number; ZF: number; faceTop: number }
export const pileFace = (): Face => ({ D: PILE.D, tilt: PILE.tilt, slotY: PILE.slot.y, slotH: PILE.slot.h, ZF: PILE.ZF, faceTop: FACE_TOP })

/** The face's geometry along the line: the slot floor's front edge p0, the plane's normal n (toward P6) and its up-the-face direction u. */
function frame(f: Face) {
  const c = Math.cos(f.tilt), s = Math.sin(f.tilt)
  return { s0: f.D, h0: f.slotY * c + f.ZF * s, nx: -c, ny: s, ux: s, uy: c }
}

/** The capsule's bottom while it still rides P6, its axis `x` past the collider's edge (0 on the flat top). */
const ride = (x: number) => (x <= 0 ? TOP : P6.top - R + Math.sqrt(Math.max(0, (R + OFFSET) ** 2 - x * x)))

export type Arrival = {
  /** in: the capsule went past the face's front plane and came down on the slot's floor; low: it met the sill (under the
   * slot) first, and drops in front of the pile; high: it met the lintel (over the slot) first */
  verdict: 'in' | 'low' | 'high'
  /** the least clearance between the capsule and the sill's front edge on the way in, and the lintel's */
  sill: number
  lintel: number
  /** the capsule's bottom (above the hall floor) and vy where its axis crossed the front plane */
  b: number
  vy: number
  /** seconds from letting go of P6 to coming down in the slot (or meeting the face) */
  t: number
}

/**
 * A walk off P6's top straight at the face: start `phase` of a frame's step past P6's centre (where a player stands is
 * random, so the frame the walker lets go on is too), at `speed` (WALK; a touch stick held full is the same). Each frame
 * is swept in sub-steps against the sill (under the slot) and the lintel (over it), in the face's leaning frame: u up
 * the face from the slot's floor, w out of it from the front plane.
 */
export function walkOff(o: { fps: number; delta: number; phase: number; face?: Face; speed?: number }): Arrival {
  const f = o.face ?? pileFace()
  const v = o.speed ?? WALKER.WALK
  const dt = Math.min(1 / o.fps, 1 / 15)
  const { s0, h0 } = frame(f)
  const c = Math.cos(f.tilt), sn = Math.sin(f.tilt)
  const U = (s: number, h: number) => (s - s0) * sn + (h - h0) * c
  const W = (s: number, h: number) => -(s - s0) * c + (h - h0) * sn
  // the capsule's axis from the bottom sphere's centre up to the top's, sampled, against a quadrant (u beyond u0 on the
  // side `up`, w ≤ 0): the least distance, less R
  const clear = (cs: number, cb: number, u0: number, up: boolean) => {
    let best = Infinity
    for (let i = 0; i <= 8; i++) {
      const h = cb + R + ((H - 2 * R) * i) / 8
      const u = U(cs, h), w = W(cs, h)
      const du = up ? Math.max(0, u0 - u) : Math.max(0, u - u0)
      best = Math.min(best, du === 0 && w <= 0 ? -R : Math.hypot(du, Math.max(0, w)))
    }
    return best - R
  }
  const edge = P6.r
  let s = o.phase * v * dt, b = TOP, vy = -1, grounded = true, tFree = -1, t = 0
  let sill = Infinity, lintel = Infinity, crossB = NaN, crossV = NaN
  for (let k = 0; k < 2000; k++) {
    if (grounded && vy < 0) vy = -1
    const vy0 = vy
    vy -= G * dt
    const ns = s + v * dt
    const riding = ns - edge <= o.delta
    const nb = riding ? ride(ns - edge) : b + (vy0 + vy) * 0.5 * dt
    if (!riding && tFree < 0) tFree = t
    for (let j = 1; j <= 16; j++) {
      const q = j / 16
      const cs = s + (ns - s) * q, cb = b + (nb - b) * q, cv = vy0 + (vy - vy0) * q
      const wB = W(cs, cb + R)
      if (Number.isNaN(crossB) && wB < 0) {
        crossB = cb
        crossV = cv
      }
      const tt = t + dt * q - Math.max(0, tFree)
      const cl = clear(cs, cb, f.slotH, true)
      lintel = Math.min(lintel, cl)
      if (cl < 0) return { verdict: 'high', sill, lintel, b: crossB, vy: crossV, t: tt }
      if (wB >= 0) {
        const cs2 = clear(cs, cb, 0, false)
        sill = Math.min(sill, cs2)
        if (cs2 < 0) return { verdict: 'low', sill, lintel, b: crossB, vy: crossV, t: tt }
      } else if (U(cs, cb + R) - R <= 0) return { verdict: 'in', sill, lintel, b: crossB, vy: crossV, t: tt }
    }
    s = ns
    b = nb
    grounded = riding
    t += dt
  }
  throw new Error('the walker never reached the face')
}

/**
 * The pile's colliders' top under a point on the line (yaw-only frame z = L − s; hall.ts pileTop, the face's numbers
 * from `f` for its top): the face's top, the pile's lumps, or the floor.
 */
export function surfaceAt(s: number, f: Face = pileFace()): { h: number; on: 'face-top' | 'pile' | 'floor' } {
  const c = Math.cos(f.tilt), sn = Math.sin(f.tilt)
  const z0 = f.D - f.slotY * sn + f.ZF * c - s
  // the face's top at its middle: leaning y = faceTop, leaning z over the slab's depth
  let face = 0
  const zl = (z0 + f.faceTop * sn) / c
  if (zl >= f.ZF - FACE.T + 0.03 && zl <= f.ZF) face = f.faceTop * c + zl * sn
  const h = Math.max(face, pileTop(0, z0))
  return { h, on: h <= 0 ? 'floor' : face >= h - 1e-9 ? 'face-top' : 'pile' }
}

export type Landing = {
  /** where the capsule's bottom came down on a surface: s along the line, the surface and its height */
  s: number
  h: number
  on: 'face-top' | 'pile' | 'floor' | 'face'
  /** the least clearance between the capsule and the face's top front edge on the way over (negative: it hit it) */
  clear: number
  vy: number
}

/**
 * A jump off P6's top straight at the face: from `from` metres along the line on P6's top (0 is its centre), `phase` of
 * a frame's step past it. The capsule meets the face's front plane above the slot ('face'), or comes down on a surface.
 */
export function jumpOff(o: { fps: number; phase: number; from?: number; face?: Face; speed?: number }): Landing {
  const f = o.face ?? pileFace()
  const v = o.speed ?? WALKER.WALK
  const dt = Math.min(1 / o.fps, 1 / 15)
  const { s0, h0, nx, ny, ux, uy } = frame(f)
  // the face's top front edge (leaning y = FACE_TOP, z = ZF), on the line
  const c = Math.cos(f.tilt), sn = Math.sin(f.tilt)
  const L = f.D - f.slotY * sn + f.ZF * c
  const es = L - (-f.faceTop * sn + f.ZF * c), eh = f.faceTop * c + f.ZF * sn
  // the jump frame: grounded, so vy = JUMP, then the walker integrates
  let s = (o.from ?? 0) + o.phase * v * dt, b = TOP, vy = WALKER.JUMP
  let clear = Infinity
  let front = true
  for (let k = 0; k < 2000; k++) {
    const vy0 = vy
    vy -= G * dt
    const ns = s + v * dt
    const nb = b + (vy0 + vy) * 0.5 * dt
    // sub-steps for the edge's clearance and the plane
    for (let j = 1; j <= 8; j++) {
      const q = j / 8
      const cs = s + (ns - s) * q, cb = b + (nb - b) * q
      // the capsule's segment from the bottom sphere's centre up H − 2R: its distance from the edge, less R
      const ys = Math.min(Math.max(eh, cb + R), cb + H - R)
      clear = Math.min(clear, Math.hypot(cs - es, ys - eh) - R)
      // the bottom sphere reaches the front plane: over the slot's roof and under the face's top edge, it meets the face
      const d = nx * (cs - s0) + ny * (cb + R - h0)
      if (front && d <= R) {
        front = false
        const tb = ux * (cs - s0) + uy * (cb + R - h0)
        if (tb + R > f.slotH && cb + R < eh) return { s: cs, h: cb, on: 'face', clear, vy: vy0 + (vy - vy0) * q }
      }
      const under = surfaceAt(cs, f)
      if (vy0 + (vy - vy0) * q < 0 && cb <= under.h + OFFSET) return { s: cs, h: under.h, on: under.on, clear, vy: vy0 + (vy - vy0) * q }
    }
    s = ns
    b = nb
  }
  throw new Error('the jump never came down')
}
