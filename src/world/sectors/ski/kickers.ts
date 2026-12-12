/**
 * The snow park's jump line: three kickers down the fall line at lat 25, riders toward each one's local +z. Each is a
 * ramp curving up to a 1.6 m lip at z −3, a table to z 1.2 and a landing down to its base at z 8, 6 m wide, on a level
 * base 0.08 m under the snow at its centre. park.ts draws them, solid.ts gives them colliders (rideable, with solid
 * side walls) and features/ski/surface.ts rides them, so skiing into one is a jump, not a wall. Pure.
 */
import { P, yawDown } from './layout'

export const KICKER = { lip: 1.6, half: 3, start: -8, lipZ: -3, tableEnd: 1.2, end: 8 } as const

/** The kicker's top over its base at local z along it (riders toward +z); −1 off its length. */
export function kickerProfile(z: number) {
  const K = KICKER
  if (z < K.start || z > K.end) return -1
  if (z <= K.lipZ) {
    const t = (z - K.start) / (K.lipZ - K.start)
    return K.lip * t * t
  }
  if (z <= K.tableEnd) return K.lip
  return K.lip * (1 - (z - K.tableEnd) / (K.end - K.tableEnd))
}

/** Its rise per metre along +z there. */
export function kickerSlope(z: number) {
  const K = KICKER
  if (z < K.start || z > K.end) return 0
  if (z <= K.lipZ) return (2 * K.lip * (z - K.start)) / ((K.lipZ - K.start) * (K.lipZ - K.start))
  if (z <= K.tableEnd) return 0
  return -K.lip / (K.end - K.tableEnd)
}

/** A kicker's centre, base height and heading (frameAt's yaw: local +z = (sin, cos)). */
export type ParkKicker = { x: number; z: number; y: number; yaw: number; c: number; s: number }

let list: ParkKicker[] | null = null
/** The jump line, top to bottom: the first one's in-run stops 11 m short of the railway. */
export function parkKickers(): readonly ParkKicker[] {
  return (list ??= [260, 238, 216].map((r) => {
    const p = P(r, 25)
    const yaw = yawDown(p.x, p.z)
    return { x: p.x, z: p.z, y: p.y - 0.08, yaw, c: Math.cos(yaw), s: Math.sin(yaw) }
  }))
}

export type KickerSample = { h: number; gx: number; gz: number }
/** No kicker reaches past this from its centre (half its width and length). */
const REACH2 = KICKER.half * KICKER.half + KICKER.end * KICKER.end

/** The highest kicker top at world (x, z) and its slope there (world gradient gx, gz); false off them all. */
export function kickerAt(x: number, z: number, out: KickerSample): boolean {
  const ks = parkKickers()
  let found = false
  for (let i = 0; i < ks.length; i++) {
    const k = ks[i]
    const dx = x - k.x, dz = z - k.z
    if (dx * dx + dz * dz > REACH2) continue
    // frameAt's inverse: across (u) and along (w)
    const u = dx * k.c - dz * k.s, w = dx * k.s + dz * k.c
    if (u < -KICKER.half || u > KICKER.half || w < KICKER.start || w > KICKER.end) continue
    const h = k.y + kickerProfile(w)
    if (found && h <= out.h) continue
    const m = kickerSlope(w)
    out.h = h
    out.gx = m * k.s
    out.gz = m * k.c
    found = true
  }
  return found
}

export type KickerFace = { nx: number; nz: number }
/**
 * The kicker face crossed going from (x0, z0) to (x1, z1): its outward normal (nx, nz), horizontal and unit, from the
 * kicker's own frame (±u for a side, ±w for an end; at a corner, the face the segment crosses last). False when (x1, z1)
 * is on no kicker, or (x0, z0) is already on it. Pure and allocation-free: physics.ts meets a side too tall to ride up
 * onto (its step rule) as a wall with this normal.
 */
export function kickerFace(x0: number, z0: number, x1: number, z1: number, out: KickerFace): boolean {
  const K = KICKER
  const ks = parkKickers()
  for (let i = 0; i < ks.length; i++) {
    const k = ks[i]
    const dx1 = x1 - k.x, dz1 = z1 - k.z
    if (dx1 * dx1 + dz1 * dz1 > REACH2) continue
    const u1 = dx1 * k.c - dz1 * k.s, w1 = dx1 * k.s + dz1 * k.c
    if (u1 < -K.half || u1 > K.half || w1 < K.start || w1 > K.end) continue
    const dx0 = x0 - k.x, dz0 = z0 - k.z
    const u0 = dx0 * k.c - dz0 * k.s, w0 = dx0 * k.s + dz0 * k.c
    // where along the segment it crosses each face it starts outside of: the last is the one it came in by
    let t = -1, su = 0, sw = 0
    if (u0 > K.half) {
      t = (u0 - K.half) / (u0 - u1)
      su = 1
    } else if (u0 < -K.half) {
      t = (-K.half - u0) / (u1 - u0)
      su = -1
    }
    const tw = w0 > K.end ? (w0 - K.end) / (w0 - w1) : w0 < K.start ? (K.start - w0) / (w1 - w0) : -1
    if (tw > t) {
      t = tw
      su = 0
      sw = w0 > K.end ? 1 : -1
    }
    if (t < 0) continue
    // local u runs along the world's (c, −s), w along (s, c) (frameAt)
    out.nx = su * k.c + sw * k.s
    out.nz = -su * k.s + sw * k.c
    return true
  }
  return false
}
