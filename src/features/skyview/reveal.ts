/**
 * The stargazing timeline (skyview.md §3.7) and the shared shooting-star schedule (§3.6): pure maths, no scene.
 *
 * The first stargaze in a session plays the full reveal: night falls over 3 s, the field and then the portrait's
 * stars fade in, the Milky Way rises, and the lines draw group by group from 7 s to 11 s, with the caption (only if
 * the owner named the constellation) at 11.3 s. Later visits play a 3 s quick reveal. Skipping jumps everything to its
 * end over 0.4 s. The schedule of shooting stars comes from the shared clock, so everyone stargazing sees the same ones.
 */
import { mulberry32 } from './starfield'

export type Window = [number, number]

export interface Timeline {
  /** Seconds night takes to fall (the env's blend and the dome's alpha). */
  night: number
  field: Window
  stars: Window
  milky: Window
  /** Per line group, when its segments draw (in polyline order within the window). */
  groups: Record<string, Window>
  /** Groups the timeline doesn't name draw in this window (a future group still draws and never throws). */
  groupDefault: Window
  /** When the caption starts to rise, or null for none. */
  caption: number | null
  /** The scripted shooting star that ends at the crown, or null for none. */
  meteor: Window | null
  /** When everything has reached its end state. */
  end: number
  /** The skip hint shows from here until the end or a skip. */
  hint: number | null
  /** The wink's first chance (when it's on), and that chance's odds; later ones come every 40 s at 25%. */
  wink: number
  winkOdds: number
}

/** The first reveal in a session. `glasses` sits between the eyes and the nose (the owner's file has a glasses group). */
export const REVEAL: Timeline = {
  night: 3,
  field: [1, 4.5],
  stars: [2, 6],
  milky: [4, 6],
  groups: {
    jaw: [7.0, 7.9],
    crown: [7.6, 8.3],
    hairline: [8.0, 8.7],
    brows: [8.6, 9.3],
    eyes: [9.1, 9.9],
    glasses: [9.4, 10.2],
    nose: [9.6, 10.3],
    mouth: [10.1, 11.0],
  },
  groupDefault: [10.1, 11.0],
  caption: 11.3,
  meteor: [6.5, 7.3],
  end: 11.0,
  hint: 2,
  wink: 12.5,
  winkOdds: 1,
}

/** Later visits in the session: all groups draw at once, no caption. */
export const QUICK: Timeline = {
  night: 1.5,
  field: [0.5, 2],
  stars: [0.5, 2],
  milky: [0.5, 2],
  groups: {},
  groupDefault: [1.5, 3],
  caption: null,
  meteor: null,
  end: 3,
  hint: null,
  wink: 3.5,
  winkOdds: 0.25,
}

/** The wink (skyview.md §3.6): a chance every 40 s after the first, at 25%; it closes and opens over 280 ms. */
export const WINK = { every: 40, chance: 0.25, dur: 0.28 }
/** How closed the eye is (0..1) e seconds into a wink: up and down again, eased in and out. */
export const winkCurve = (e: number) => (e <= 0 || e >= WINK.dur ? 0 : 0.5 - 0.5 * Math.cos((2 * Math.PI * e) / WINK.dur))
/** The latest wink chance due at timeline time t (0 is the timeline's first), or −1 before the first. */
export const winkSlot = (tl: Timeline, t: number) => (t < tl.wink ? -1 : Math.floor((t - tl.wink) / WINK.every))

/** The caption's own timing once it starts: rise, hold, fade (seconds). */
export const CAPTION = { rise: 0.8, hold: 6, fade: 0.6 }
/** Seconds a skip takes to reach the end state. */
export const SKIP_S = 0.4
/** Seconds night takes to lift on the way out. */
export const NIGHT_OUT = 1.5

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** 0..1 through a window (linear). */
export const through = (w: Window, t: number) => Math.min(1, Math.max(0, (t - w[0]) / (w[1] - w[0])))

/** A group's window in a timeline. */
export const groupWindow = (tl: Timeline, name: string): Window => tl.groups[name] ?? tl.groupDefault

/**
 * The timeline's clock after a skip: time runs as usual until `skipAt`, then jumps to the end over SKIP_S (eased), and
 * runs on from there. `skipAt` null: no skip.
 */
export function effectiveTime(t: number, tl: Timeline, skipAt: number | null): number {
  if (skipAt === null || t <= skipAt || skipAt >= tl.end) return t
  return t + (tl.end - skipAt) * smoothstep(0, SKIP_S, t - skipAt)
}

/** The caption's opacity and rise (0..1 each) at timeline time t (after the skip mapping), or null when hidden. */
export function captionState(tl: Timeline, t: number, reducedMotion: boolean): { opacity: number; rise: number } | null {
  if (tl.caption === null || t < tl.caption) return null
  const e = t - tl.caption
  const total = CAPTION.rise + CAPTION.hold + CAPTION.fade
  if (e > total) return null
  const opacity = e < CAPTION.rise ? smoothstep(0, CAPTION.rise, e) : e > CAPTION.rise + CAPTION.hold ? 1 - smoothstep(0, CAPTION.fade, e - CAPTION.rise - CAPTION.hold) : 1
  return { opacity, rise: reducedMotion ? 1 : smoothstep(0, CAPTION.rise, e) }
}

// ---- shooting stars (P1): one schedule for everyone -----------------------------------------------------------------

export const METEOR_SLOT_S = 12

/** A 32-bit integer hash of a slot number (so neighbouring slots draw unrelated meteors). */
export function hashSlot(k: number): number {
  let h = (k | 0) ^ 0x9e3779b9
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

export type Meteor = {
  /** Seconds since the world epoch when it starts. */
  start: number
  /** Start azimuth (0 north, π/2 east) and elevation, radians. */
  az: number
  el: number
  /** Direction of travel on the sky, radians (0 = straight down), angular length (radians) and duration (s). */
  heading: number
  len: number
  dur: number
}

/**
 * The meteor in 12 s slot k, or null (35% of slots have one, about 1.75 a minute). `k = floor(worldSec / 12)`.
 * Start 0–10 s into the slot, from east ±70° at 35–75° up, 8–14° long, 0.6–0.9 s.
 */
export function slotMeteor(k: number): Meteor | null {
  const r = mulberry32(hashSlot(k))
  if (r() >= 0.35) return null
  const DEG = Math.PI / 180
  return {
    start: k * METEOR_SLOT_S + r() * 10,
    az: (90 + (r() * 2 - 1) * 70) * DEG,
    el: (35 + r() * 40) * DEG,
    heading: (r() * 2 - 1) * 70 * DEG,
    len: (8 + r() * 6) * DEG,
    dur: 0.6 + r() * 0.3,
  }
}

/** A unit vector on the sky (THREE.Vector3 fits). */
export type Dir = { x: number; y: number; z: number }

/** The sky direction of an azimuth (0 north, −Z; π/2 east, +X) and an elevation. */
export function skyDir(az: number, el: number, out: Dir): Dir {
  const c = Math.cos(el)
  out.x = Math.sin(az) * c
  out.y = Math.sin(el)
  out.z = -Math.cos(az) * c
  return out
}

/** A shooting star's flight: along the great circle from `from` to `to`, from `start` for `dur` seconds of its clock. */
export type MeteorPath = { from: Dir; to: Dir; start: number; dur: number }
export const makeMeteorPath = (): MeteorPath => ({ from: { x: 0, y: 1, z: 0 }, to: { x: 0, y: 1, z: 0 }, start: -1e9, dur: 1 })

/** A slot's meteor as a flight: from its start, `len` along its heading (0 = straight down, toward the horizon). */
export function meteorPath(m: Meteor, out: MeteorPath): MeteorPath {
  const { az, el, heading, len } = m
  skyDir(az, el, out.from)
  // the sky's tangents at the start: up (U) and toward increasing azimuth (E)
  const se = Math.sin(el)
  const ux = -Math.sin(az) * se
  const uy = Math.cos(el)
  const uz = Math.cos(az) * se
  const ch = Math.cos(heading)
  const sh = Math.sin(heading)
  const tx = -ux * ch + Math.cos(az) * sh
  const ty = -uy * ch
  const tz = -uz * ch + Math.sin(az) * sh
  const c = Math.cos(len)
  const s = Math.sin(len)
  out.to.x = out.from.x * c + tx * s
  out.to.y = out.from.y * c + ty * s
  out.to.z = out.from.z * c + tz * s
  out.start = m.start
  out.dur = m.dur
  return out
}

/**
 * A flight that ends at `end`, arriving from `angle` away on the side of `toward` (any direction off `end`): the
 * reveal's scripted shooting star comes in from the upper left and stops at the crown.
 */
export function pathInto(end: Dir, toward: Dir, angle: number, start: number, dur: number, out: MeteorPath): MeteorPath {
  const k = toward.x * end.x + toward.y * end.y + toward.z * end.z
  let tx = toward.x - k * end.x
  let ty = toward.y - k * end.y
  let tz = toward.z - k * end.z
  const n = Math.hypot(tx, ty, tz) || 1
  tx /= n
  ty /= n
  tz /= n
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  out.from.x = end.x * c + tx * s
  out.from.y = end.y * c + ty * s
  out.from.z = end.z * c + tz * s
  out.to.x = end.x
  out.to.y = end.y
  out.to.z = end.z
  out.start = start
  out.dur = dur
  return out
}

/** How far behind the head the tail trails, as a share of the flight; and how much longer the trail takes to fade. */
const TAIL = 0.45
const TRAIL_FADE = 0.25

/**
 * Where a shooting star's head and tail are at time t (written into `head` and `tail`) and how bright it is, or 0
 * before and after its flight (then neither is written). It flares in over the first 12% of the flight and fades as
 * the head stops, while the tail catches up.
 */
export function meteorAt(p: MeteorPath, t: number, head: Dir, tail: Dir): number {
  const u = (t - p.start) / p.dur
  if (!(u > 0 && u < 1 + TRAIL_FADE)) return 0
  slerpDir(p.from, p.to, Math.min(u, 1), head)
  slerpDir(p.from, p.to, Math.min(1, Math.max(0, u - TAIL)), tail)
  return smoothstep(0, 0.12, u) * (1 - smoothstep(0.85, 1 + TRAIL_FADE, u))
}

function slerpDir(a: Dir, b: Dir, s: number, out: Dir) {
  const d = Math.min(1, Math.max(-1, a.x * b.x + a.y * b.y + a.z * b.z))
  const w = Math.acos(d)
  if (w < 1e-6) {
    out.x = a.x
    out.y = a.y
    out.z = a.z
    return
  }
  const k = Math.sin(w)
  const ka = Math.sin((1 - s) * w) / k
  const kb = Math.sin(s * w) / k
  out.x = a.x * ka + b.x * kb
  out.y = a.y * ka + b.y * kb
  out.z = a.z * ka + b.z * kb
}

/** Whether the full reveal was seen this session (sessionStorage), and marking it. */
const SEEN_KEY = 'codemas-skyview-seen'
export function revealSeen(): boolean {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1'
  } catch {
    return false
  }
}
export function markRevealSeen() {
  try {
    sessionStorage.setItem(SEEN_KEY, '1')
  } catch {
    /* private mode: every visit plays the full reveal */
  }
}
