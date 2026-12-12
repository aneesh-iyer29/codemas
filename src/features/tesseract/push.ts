/**
 * Pushed books (tesseract.md §3, "Aiming and pushing books"): the book under a key, the animation as a pure function
 * of the seconds since the push (so a late or remote viewer agrees, P1), and the local pool. Pure: three's maths and
 * no DOM, so the module, the scene and the tests share it.
 *
 * A book is pushed from behind its shelf into its room: it slides out spine first, tips forward about its bottom
 * inner edge (the spine's) as it falls, lands on the floor (the lower tier) or the gallery's deck (the upper), topples
 * onto a cover, rocks once and lies there. After 40 s it rewinds along the same path.
 */
import * as THREE from 'three'
import { READING_ROOM } from '../../world/sectors/library/poi'
import { layout, UPRIGHT_W } from './books'
import { cellCentre, GAP, HALF, O, ROWS_LOWER, TIER_TOP, TILE, WALL_DEPTH } from './lattice'

/** A room's floor below its centre. */
const FY = -O.y

export const PUSH = {
  /** the slide out along the room's way (m) and its time (s, ease-out cubic) */
  slide: 0.55,
  slideT: 0.32,
  /** gravity, and the tip's time (90° about the spine's bottom edge, while falling) */
  g: 9.8,
  tipT: 0.3,
  /** once down on its spine it topples onto a cover, then rocks once: their times, and the rock's size (rad) */
  toppleT: 0.22,
  bounceT: 0.15,
  bounceA: 0.17,
  /** seconds out before the rewind, and the rewind's time */
  rest: 40,
  rewindT: 1.4,
  /** books out at once (the oldest rewinds early past this), instances for them and the ones rewinding */
  out: 24,
  slots: 32,
  /** at most 4 pushes a second */
  cooldown: 0.25,
  /** the upper tier's books stay on the deck: their far end within this inset of the outer face */
  deckFront: 1.15,
  /** a book's depth (cover width) from its height, and its limits */
  depthK: 0.65,
  depthMin: 0.13,
  depthMax: 0.28,
} as const

/** The floor and the gallery deck's tops, above a room's floor (a hair up, off the surface). */
export const LAND = { floor: 0.002, deck: TIER_TOP.beam + 0.002 }

export type WallId = 0 | 1 | 2 | 3
/** A book on the lattice: its room (absolute), wall (0 = +x, 1 = −x, 2 = +z, 3 = −z), row, tile and index in the tile. */
export type BookKey = { cell: [number, number, number]; wall: WallId; row: number; tile: number; book: number }
export const keyId = (k: BookKey) => `${k.cell[0]},${k.cell[1]},${k.cell[2]}:${k.wall}:${k.row}:${k.tile}:${k.book}`

/** The walls' frames in a room (as geometry.ts's WALLS): outward normal, along-wall direction (left to right from
 *  outside), length and half-depth of the room across it. */
export const WALL_FRAME: readonly { n: readonly [number, number, number]; t: readonly [number, number, number]; L: number; h: number }[] = [
  { n: [1, 0, 0], t: [0, 0, -1], L: 2 * HALF.z, h: HALF.x },
  { n: [-1, 0, 0], t: [0, 0, 1], L: 2 * HALF.z, h: HALF.x },
  { n: [0, 0, 1], t: [1, 0, 0], L: 2 * HALF.x, h: HALF.z },
  { n: [0, 0, -1], t: [-1, 0, 0], L: 2 * HALF.x, h: HALF.z },
]

/** A book's place on its wall and its size: u along the wall (x0…x1), its board's top, and w × h × d. */
export type BookSpec = {
  x0: number
  x1: number
  /** the board's top above the room's floor */
  y: number
  w: number
  h: number
  d: number
  /** SPINES index and page shade, as books.ts */
  c: number
  page: number
  /** on the upper tier (lands on the gallery's deck) */
  upper: boolean
  /** which way it topples once down (±1 along the wall), or 0 if its path is blocked either way (see pathClear) */
  side: 1 | -1 | 0
}

/** The book a key names, or null if it doesn't name one. */
export function bookSpec(key: BookKey, out?: BookSpec): BookSpec | null {
  const s = layout()[key.row]
  const b = s?.books[key.book]
  if (!b || key.wall < 0 || key.wall > 3 || !Number.isInteger(key.tile) || key.tile < 0) return null
  const x0 = key.tile * TILE + b.x0
  const x1 = key.tile * TILE + b.x1
  if (x1 > WALL_FRAME[key.wall].L) return null
  const o = out ?? ({} as BookSpec)
  o.x0 = x0
  o.x1 = x1
  o.y = s.y
  o.w = b.x1 - b.x0
  o.h = b.h
  o.d = Math.min(PUSH.depthMax, Math.max(PUSH.depthMin, PUSH.depthK * b.h))
  o.c = b.c
  o.page = b.page
  o.upper = key.row >= ROWS_LOWER.length
  o.side = restSide(key.wall, o)
  return o
}

/** How far the book slides out: the upper tier only as far as keeps its far end on the deck, and past half its depth
 *  so it tips. */
const slideOf = (s: BookSpec) => (s.upper ? Math.min(PUSH.slide, Math.max(s.d / 2 + 0.02, PUSH.deckFront - WALL_DEPTH - s.h)) : PUSH.slide)

/**
 * What a falling book must clear in every room, as geometry.ts builds them (the room's frame: x0, x1, then heights
 * above its floor, then z0, z1): the desk, the card catalogue, the globe, the tree, the two armchairs (their turned
 * footprints' bounds) and the hearth (piers, lintel, mantel, candles and hearthstone). A book whose path would cross
 * one isn't pushable, as the real room leaves the books above its green armchair alone (tesseract.md §5).
 */
export const BLOCKS: readonly (readonly [number, number, number, number, number, number])[] = (() => {
  const R = READING_ROOM
  const at = (x: number, z: number, hx: number, hz: number, top: number) => [x - O.x - hx, x - O.x + hx, 0, top, z - O.z - hz, z - O.z + hz] as const
  const c = Math.abs(Math.cos(R.CHAIR.yaw)), s = Math.abs(Math.sin(R.CHAIR.yaw))
  const chair = [c * 0.68 + s * 0.55, s * 0.68 + c * 0.55]
  return [
    at(R.DESK.x, R.DESK.z, 1.45, 0.45, 1.15),
    at(R.CATALOGUE.x, R.CATALOGUE.z, 0.5, 0.25, 1.3),
    at(R.GLOBE.x, R.GLOBE.z, 0.55, 0.55, 2.05),
    at(R.TREE.x, R.TREE.z, 1.25, 1.25, R.TREE.h + 0.2),
    at(R.CHAIR.x, R.CHAIR.z, chair[0], chair[1], 1.5),
    at(R.GREEN_CHAIR.x, R.GREEN_CHAIR.z, chair[0], chair[1], 1.5),
    // from the back wall's outer face to the hearthstone's front edge, 2.2 m in
    [R.FIRE.x - O.x - 1.95, R.FIRE.x - O.x + 1.95, 0, 2.4, -HALF.z, -HALF.z + 2.2],
  ]
})()

/**
 * Whether a book's whole path stays clear when it topples to `side`: the box from its slot's back to its far end
 * lying down, from its landing up to its top, along the wall from its slot to where its cover comes down, must keep
 * off the corner posts and every block.
 */
function pathClear(wall: WallId, s: BookSpec, side: 1 | -1): boolean {
  const f = WALL_FRAME[wall]
  const u0 = side < 0 ? s.x0 - s.d : s.x0, u1 = side > 0 ? s.x1 + s.d : s.x1
  if (u0 < WALL_DEPTH || u1 > f.L - WALL_DEPTH) return false
  const y0 = s.upper ? LAND.deck : LAND.floor, y1 = s.y + s.h
  // along the wall from its middle, and along the normal from the room's centre; one runs along x, the other along z
  const a0 = u0 - f.L / 2, a1 = u1 - f.L / 2
  const b0 = f.h - (WALL_DEPTH + slideOf(s) + s.h), b1 = f.h - (WALL_DEPTH - s.d)
  const alongX = f.t[0] !== 0
  const kx = alongX ? f.t[0] : f.n[0], kz = alongX ? f.n[2] : f.t[2]
  const px0 = alongX ? a0 : b0, px1 = alongX ? a1 : b1, pz0 = alongX ? b0 : a0, pz1 = alongX ? b1 : a1
  const x0 = kx > 0 ? px0 : -px1, x1 = kx > 0 ? px1 : -px0
  const z0 = kz > 0 ? pz0 : -pz1, z1 = kz > 0 ? pz1 : -pz0
  for (const b of BLOCKS) if (x0 < b[1] && x1 > b[0] && y0 < b[3] && y1 > b[2] && z0 < b[5] && z1 > b[4]) return false
  return true
}

/** Which way a book topples once down: its own way (by its page shade, so every viewer sees the same) if that path is
 *  clear, else the other; 0 if neither is. */
function restSide(wall: WallId, s: BookSpec): 1 | -1 | 0 {
  const first = s.page < 0.5 ? -1 : 1
  if (pathClear(wall, s, first)) return first
  return pathClear(wall, s, first > 0 ? -1 : 1) ? (first > 0 ? -1 : 1) : 0
}

/**
 * Whether the book can be pushed at all: clear of the corner posts, of the hearth (its piers, mantel and chimney
 * breast fill the back wall's shelves at x −6.95…−3.05), in home of the door gap's frame, and with a clear path down
 * (BLOCKS). The same rules decide what the aim may target.
 */
export function pushable(key: BookKey, spec: BookSpec): boolean {
  const f = WALL_FRAME[key.wall]
  if (spec.side === 0 || spec.x0 < WALL_DEPTH || spec.x1 > f.L - WALL_DEPTH) return false
  if (key.wall === 3) {
    // the back wall runs along −x: u = L/2 − x in the room's frame
    const xa = f.L / 2 - spec.x1, xb = f.L / 2 - spec.x0
    if (xb > HEARTH.x0 && xa < HEARTH.x1) return false
    const home = key.cell[0] === 0 && key.cell[1] === 0 && key.cell[2] === 0
    if (home && xb > -(GAP.half + UPRIGHT_W) && xa < GAP.half + UPRIGHT_W && spec.y < GAP.y1 + 0.06) return false
  }
  return true
}
/** The hearth's span along the back wall, in the room's frame (READING_ROOM.FIRE.x −5, its hearthstone 3.9 wide). */
export const HEARTH = { x0: -6.95, x1: -3.05 }

// ---- the animation ------------------------------------------------------------------------------------------------
/** The forward path's times for a book: when the slide ends, the fall and tip end, the topple ends and the rock
 *  ends; and the slide's length, the drop to its landing and the side it topples to (±1 along the wall). */
export type PushTimes = { slide: number; slideEnd: number; fallEnd: number; toppleEnd: number; end: number; drop: number; side: 1 | -1 }
export function pushTimes(spec: BookSpec, out?: PushTimes): PushTimes {
  const o = out ?? ({} as PushTimes)
  o.slide = slideOf(spec)
  o.drop = Math.max(0, spec.y - (spec.upper ? LAND.deck : LAND.floor))
  o.slideEnd = PUSH.slideT
  o.fallEnd = o.slideEnd + Math.max(PUSH.tipT, Math.sqrt((2 * o.drop) / PUSH.g))
  o.toppleEnd = o.fallEnd + PUSH.toppleT
  o.end = o.toppleEnd + PUSH.bounceT
  o.side = spec.side < 0 ? -1 : 1
  return o
}

const easeOutCubic = (x: number) => 1 - (1 - x) ** 3
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

/** Where along the forward path a book is (seconds of path) `t` seconds after its push, its rewind starting at
 *  `rewindAt` seconds after the push. −1 once it's back in its slot. */
export function pathTime(times: PushTimes, t: number, rewindAt: number): number {
  if (t < rewindAt) return Math.min(t, times.end)
  const r = (t - rewindAt) / PUSH.rewindT
  if (r >= 1) return -1
  // the rewind starts from wherever the book was (an early rewind can catch it mid-fall)
  return Math.min(rewindAt, times.end) * (1 - easeInOut(r))
}

const _p = new THREE.Vector3()
const _n = new THREE.Vector3()
const _t = new THREE.Vector3()
const _x = new THREE.Vector3()
const _y = new THREE.Vector3()
const _z = new THREE.Vector3()
const _a = new THREE.Vector3()
const _m = new THREE.Matrix4()
const UP = new THREE.Vector3(0, 1, 0)

/**
 * The book's centre and orientation (pocket-local) at `s` seconds along its forward path. The orientation maps a unit
 * box's x to along the wall (the covers face ±x), y to the book's height and z to its outward side (the fore-edge at
 * +z, the spine at −z), until it topples.
 */
export function bookPose(key: BookKey, spec: BookSpec, times: PushTimes, s: number, pos: THREE.Vector3, quat: THREE.Quaternion): void {
  const f = WALL_FRAME[key.wall]
  cellCentre(key.cell[0], key.cell[1], key.cell[2], _p)
  _n.set(f.n[0], f.n[1], f.n[2])
  _t.set(f.t[0], f.t[1], f.t[2])
  // the slide: the spine starts flush with the room face, and moves on into the room
  const slide = times.slide * easeOutCubic(clamp01(s / times.slideEnd))
  // the fall and tip: the spine's bottom edge falls at g to its landing; the book turns 90° about it, top first
  const tf = Math.max(0, s - times.slideEnd)
  const fallT = Math.sqrt((2 * times.drop) / PUSH.g)
  const fall = tf >= fallT ? times.drop : 0.5 * PUSH.g * tf * tf
  const theta = (Math.PI / 2) * clamp01(tf / PUSH.tipT) ** 2
  // the pivot: the spine's bottom edge, at the book's middle along the wall
  _p.addScaledVector(_n, f.h - WALL_DEPTH - slide).addScaledVector(_t, (spec.x0 + spec.x1) / 2 - f.L / 2)
  _p.y += FY + spec.y - fall
  const c = Math.cos(theta), sn = Math.sin(theta)
  // the book's axes after the tip: along the wall, its height (up turning inward), its outward side (turning up)
  _x.copy(_t)
  _y.copy(UP).multiplyScalar(c).addScaledVector(_n, -sn)
  _z.copy(_n).multiplyScalar(c).addScaledVector(UP, sn)
  // down on its spine: it topples onto a cover about the bottom edge on its side, then rocks once on that edge
  const tt = s - times.fallEnd
  if (tt > 0) {
    const tb = s - times.toppleEnd
    const phi = tb > 0 ? Math.PI / 2 - PUSH.bounceA * Math.sin(Math.PI * clamp01(tb / PUSH.bounceT)) : (Math.PI / 2) * clamp01(tt / PUSH.toppleT) ** 2
    const side = times.side, cp = Math.cos(phi), sp = Math.sin(phi)
    // the edge it turns about, then the centre from it; the axes turned by side·phi about the height axis
    _p.addScaledVector(_x, (side * spec.w) / 2)
    pos.copy(_p).addScaledVector(_y, spec.h / 2)
    pos.addScaledVector(_x, side * ((spec.d / 2) * sp - (spec.w / 2) * cp)).addScaledVector(_z, (spec.w / 2) * sp + (spec.d / 2) * cp)
    _a.copy(_x)
    _x.multiplyScalar(cp).addScaledVector(_z, -side * sp)
    _z.multiplyScalar(cp).addScaledVector(_a, side * sp)
    quat.setFromRotationMatrix(_m.makeBasis(_x, _y, _z))
    return
  }
  // the centre: half the height up the book's height axis, half the depth along its outward axis from the spine
  pos.copy(_p).addScaledVector(_y, spec.h / 2).addScaledVector(_z, spec.d / 2)
  quat.setFromRotationMatrix(_m.makeBasis(_x, _y, _z))
}

// ---- the pool ---------------------------------------------------------------------------------------------------
export type PushEntry = {
  id: string
  key: BookKey
  spec: BookSpec
  times: PushTimes
  /** seconds (the caller's clock) at the push */
  t0: number
  /** seconds after the push its rewind starts: PUSH.rest, or sooner when the pool is full */
  rewindAt: number
}

/** The local pool: PUSH.slots entries, null where free. Slot i is instance i in the scene. */
export const pool: (PushEntry | null)[] = new Array(PUSH.slots).fill(null)
let lastPush = -Infinity

export type PushResult = 'pushed' | 'out' | 'cooldown' | 'none'

/** Pushes the book at `key` at time `now` (seconds). Ignored for a book that's out, inside the cooldown, or no book. */
export function pushBook(key: BookKey, now: number): PushResult {
  const spec = bookSpec(key)
  if (!spec || !pushable(key, spec)) return 'none'
  stepPushes(now)
  const id = keyId(key)
  if (pool.some((e) => e?.id === id)) return 'out'
  if (now - lastPush < PUSH.cooldown) return 'cooldown'
  // past the cap, the oldest book still out starts home now
  const outNow = pool.filter((e): e is PushEntry => !!e && now - e.t0 < e.rewindAt)
  if (outNow.length >= PUSH.out) {
    const oldest = outNow.reduce((a, b) => (b.t0 < a.t0 ? b : a))
    oldest.rewindAt = now - oldest.t0
  }
  let slot = pool.indexOf(null)
  if (slot < 0) {
    // every instance busy (only past 4 pushes a second): the rewind nearest its end gives way
    slot = 0
    for (let i = 1; i < pool.length; i++) if (rewindLeft(pool[i]!, now) < rewindLeft(pool[slot]!, now)) slot = i
  }
  pool[slot] = { id, key: { ...key, cell: [key.cell[0], key.cell[1], key.cell[2]] }, spec, times: pushTimes(spec), t0: now, rewindAt: PUSH.rest }
  lastPush = now
  return 'pushed'
}
const rewindLeft = (e: PushEntry, now: number) => e.rewindAt + PUSH.rewindT - (now - e.t0)

/** True while the book is out of its slot (pushed, lying there, or on its way back). */
export const isOut = (key: BookKey) => {
  const id = keyId(key)
  return pool.some((e) => e?.id === id)
}

/** Frees the slots of books that are home again. */
export function stepPushes(now: number): void {
  for (let i = 0; i < pool.length; i++) {
    const e = pool[i]
    if (e && now - e.t0 >= e.rewindAt + PUSH.rewindT) pool[i] = null
  }
}

/** Empties the pool (leaving the pocket). */
export function clearPushes(): void {
  pool.fill(null)
  lastPush = -Infinity
}

/** Seconds until the next push is allowed (0 when it is). */
export const pushCooldown = (now: number) => Math.max(0, PUSH.cooldown - (now - lastPush))
