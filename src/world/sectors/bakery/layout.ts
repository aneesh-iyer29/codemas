/**
 * Where everything in Sugarplum Hollow goes (world coordinates, deterministic). Zones by radius:
 *   entrance 104–170  the candy-cane arch, lamps, the peppermint garden, the cookie with a bite, the melted
 *                     marshmallow snowman, the cupcake patch and the frozen chocolate pond the river ends in
 *   inner    170–270  the wafer bridge where the river crosses the path, the lollipop grove with its tea party,
 *                     the gingerbread village (cottages, plaza and planter, villagers, the house under construction)
 *   POI      270–400  a ring of canes, cotton-candy trees and lollipops round the bakery, the gumball machine,
 *                     gumdrop stepping stones
 *   outer    400–552  the giant cupcake on its plateau, the rock-candy grotto, the cookie field, the gingerbread
 *                     campfire dance, the ice-cream-cone forest, the macaron & donut garden, a second bridge
 *   backdrop 552–860  the chocolate falls pouring into their plunge pool, giant canes, lollipops, gumdrops, cupcakes
 * Across the wedge: groves of cotton-candy trees (the big pastel crowns that read from the air), hummocks crowned
 * with cotton trees and big gumdrops, composed clusters (gumdrop gardens, cane groves, mint rocks, bake sales…),
 * drifts of small sweets along the river banks, at the hummocks' feet and round the landmarks, and border dressing
 * (pink sugar crystals toward the highlands, ice crystals toward the frost kingdom).
 *
 * Colliders: anything taller than ~1.2 m within reach gets one, inside the sector's budget. A prop that can't have
 * one (budget, too close to the path or the wedge's edge) is placed smaller instead, or not at all. After the placing,
 * the sweets drawn 0.8 m or more over the ground get theirs too, fitted inside them and outside the budget (so no prop
 * changes size). Tall things stay out of the two sightlines (clearing → giant cupcake, behind the bakery → the falls).
 */
import * as THREE from 'three'
import { groundHeight, rng } from '../../shape'
import { PLOTS, poiToWorld } from '../../../features/gingerbread/plots'
import { railClear } from '../../rail/clear'
import { railBlocked } from '../../rail/route'
import { blocked, polar, sectorAngle, SECTOR_INNER, SECTOR_OUTER, sectorOffset } from '../frame'
import { scatterDisc, scatterWedge, yawToward, yawToTree, type Item, type Shape } from '../scatter'
import {
  ARCH, bxz, CONES, COOKIES as COOKIES_SITE, CUPCAKE, CUPCAKES, DANCE, FALLS, GROTTO, GROVE, GUMBALL, HUMMOCKS, MACARONS, MINTFIELD, POI_SITE, POND, POOL, poolLevel, RIVER, riverAt, RQ, SIGHTLINES, VILLAGE,
} from '../biomes/bakery'
import { ARCH_HALF, COTTAGE_A, COTTAGE_B, deckTop, FALLS_FACE, GUMBALL_GLOBE } from './landmarks'
import { meshHeight } from './ribbon'

export const HOUR = 10
const DEG = Math.PI / 180
const P = (r: number, offDeg: number) => polar(HOUR, r, offDeg * DEG)
/**
 * Colliders the layout may place as shapes: the sector's 450, less the bridges' 8 sloped decks (`ramps`), the grotto's
 * 15 crystal posts (the sector adds those) and a small margin.
 */
const BUDGET = 424
/** The giant cupcake's scale (its prop is ~25 m tall at 1). */
export const CUPCAKE_SCALE = 1.2
/** The cookie with a bite's scale (BakerySector draws `bigCookie` at it). */
const BIG_COOKIE_S = 2.1
/** How much further out (m) than its site the gumball machine stands, clear of the railway's corridor. */
export const GUMBALL_OUT = 3
/**
 * Half the side of a square round a path lamp's foot that holds all of it (its crook reaches 0.78 m over the path,
 * 0.22 m either side), with the corridor pass's 0.15 m: railClear's footprint for it.
 */
export const LAMP_RHO = 1
/** Gingerbread Lane's name-plate posts (world x, z), which a lamp moved out of the corridor keeps 1.5 m from. */
const PLATES = PLOTS.map((p) => poiToWorld(p.plate[0], p.plate[1]))

// ---- palettes -------------------------------------------------------------------------------------------------------
export const PAL = {
  cane: ['#e8344e', '#e8344e', '#e8344e', '#e8344e', '#2fb36a', '#2fb36a', '#ff6fa8', '#7b5cff', '#2f9be0'],
  gum: ['#e8344e', '#3fbf6f', '#ffd23f', '#9b6bff', '#ff7fb0', '#3aa6e0', '#ff8a2a'],
  lolly: ['#ff4f86', '#ff8a2a', '#9b6bff', '#2fb36a', '#2f9be0', '#e8344e', '#ffbf1f'],
  mint: ['#e8344e', '#e8344e', '#e8344e', '#2fb36a', '#ff5c9a'],
  frosting: ['#ffb3cf', '#b8f0d8', '#ffe27a', '#d9b8ff', '#8b5a3c', '#fff3f7', '#8fd3ff'],
  scoop: ['#b8f0d8', '#d9b8ff', '#8b5a3c', '#ffe27a', '#ffb3cf', '#8fd3ff'],
  shrub: ['#9fe6c4', '#ffc2d8', '#c9b2ff', '#ffe08a', '#a6dcff', '#9fe6c4', '#ffb0cc'],
  mallow: ['#ffc2d8', '#c4f0dc', '#ffe8a8', '#d9c6ff'],
  kiss: ['#fffaf8', '#ffd0e0', '#d4f5e6', '#fff0c0', '#e6d8ff', '#fffaf8'],
  cap: ['#c98a5a', '#ffc2d8', '#fffaf8', '#e8344e', '#8b5a3c', '#b8f0d8'],
  pebble: ['#ff3d6e', '#ffb800', '#2fd18a', '#3aa6ff', '#a970ff', '#ff7a2a'],
  sprinkle: ['#ff5c8a', '#ffd23f', '#5cc8ff', '#7be07b', '#b98cff', '#ff9d3f', '#fffaf5'],
  macaron: ['#ffb3cf', '#b8f0d8', '#d9b8ff', '#ffe27a', '#8fd3ff'],
  donut: ['#ff8fbf', '#6b3b22', '#fff3f7', '#b8f0d8', '#ffe27a', '#d9b8ff'],
  choc: ['#4a2716', '#5e341f', '#3f2214', '#8b5a3c', '#f3e2c4'],
  crystalPink: ['#ffb3d9', '#ffc6f0', '#d6b4ff', '#ff9fd0', '#ffd6ec'],
  crystalIce: ['#cfeaff', '#e4f4ff', '#a8dcff', '#f4fbff', '#bfe4ff'],
  bird: ['#ff9fc0', '#8fd3ff', '#ffe27a', '#b8f0d8', '#d9b8ff', '#ffb38a'],
  fly: ['#ff6fa8', '#ffd23f', '#7fd3ff', '#9b6bff', '#2fd18a', '#ff8a2a'],
  cottage: ['#e8344e', '#3fbf6f', '#ff7fb0', '#9b6bff', '#2f9be0', '#ff8a2a'],
  roofB: ['#ffd6e6', '#c8f2de', '#fff1b8', '#e3d3ff'],
  // spun sugar: mostly classic pink and blue, some lilac and mint
  cotton: ['#ff8fc0', '#ffa8d0', '#8fcaff', '#a8d8ff', '#ff8fc0', '#c3a6ff', '#9fe6cc', '#ffb3d6'],
}
const pick = <T,>(a: T[], t: number) => a[Math.min(a.length - 1, Math.floor(t * a.length))]

const _e = new THREE.Euler()
const _q = new THREE.Quaternion()
/** Euler angles (XYZ, as Item uses) for: roll about the prop's own Z, then pitch about its own X, then yaw. */
export function orient(yaw: number, pitch = 0, roll = 0) {
  _e.set(pitch, yaw, roll, 'YXZ')
  _q.setFromEuler(_e)
  _e.setFromQuaternion(_q, 'XYZ')
  return { rx: _e.x, ry: _e.y, rz: _e.z }
}

export type Place = { x: number; y: number; z: number; ry: number }
/** A tilted box collider (the bridges' sloped decks); `chord` = the top's centre line [x0,y0,z0, x1,y1,z1, half-width]. */
export type Ramp = { x: number; y: number; z: number; hx: number; hy: number; hz: number; rx: number; ry: number; rz: number; chord: number[] }
export type Critters = {
  mice: { cx: number; cz: number; r: number; n: number; speed: number }[]
  flies: { x: number; z: number; y: number; r: number; n: number }[]
  perches: { x: number; y: number; z: number; ry: number; color: string }[]
  flocks: { x: number; z: number; y: number; r: number; n: number; speed: number }[]
  smoke: { x: number; y: number; z: number }[]
  /** Spray puffs at the foot of the falls; (dx, dz) = downstream. */
  mist: { x: number; y: number; z: number; dx: number; dz: number }[]
  pinwheels: { x: number; y: number; z: number; ry: number; color: string }[]
  fire: { x: number; y: number; z: number }
}

export function makeLayout() {
  const items: Record<string, Item[]> = {}
  const add = (name: string, it: Item): void => {
    ;(items[name] ??= []).push(it)
  }
  const shapes: Shape[] = []
  const KEEP: [number, number, number][] = []
  const keep = (x: number, z: number, r: number) => KEEP.push([x, z, r])
  const offOf = (x: number, z: number) => sectorOffset(HOUR, x, z)

  /** Distance from the spoke path's centre line along its stretch (Infinity elsewhere). */
  const spokeLat = (x: number, z: number) => {
    const r = Math.hypot(x, z)
    return r < 92 || r > 338 ? Infinity : Math.abs(Math.sin(offOf(x, z)) * r)
  }
  /** Metres past the 14.5° line (negative inside the wedge). */
  const spill = (x: number, z: number) => (Math.abs(offOf(x, z)) - 14.5 * DEG) * Math.hypot(x, z)
  const nearRiver = (x: number, z: number, pad: number) => riverAt(x, z) && RQ.d < RQ.w + pad
  const keepOut = (x: number, z: number, pad: number) => {
    for (const [kx, kz, kr] of KEEP) if ((x - kx) ** 2 + (z - kz) ** 2 < (kr + pad) ** 2) return true
    return false
  }
  /** Open ground for a prop of clearance `pad`: off the path, the pads, the river, the pond and the kept areas. */
  const free = (x: number, z: number, pad = 0) => {
    if (blocked(x, z, pad)) return false
    if (spokeLat(x, z) < 2.9 + pad) return false
    if (spill(x, z) + pad > 0.8) return false
    if (nearRiver(x, z, 2.5 + pad)) return false
    if (Math.hypot(x - POND.x, z - POND.z) < POND.R + 1.5 + pad) return false
    return !keepOut(x, z, pad)
  }
  /** Ground height under a prop of footprint radius `rad`: the lowest of five samples, so no edge floats. */
  const settle = (x: number, z: number, rad: number) => {
    let y = groundHeight(x, z)
    if (rad > 0.3)
      for (let k = 0; k < 4; k++) {
        const a = k * (Math.PI / 2) + 0.4
        y = Math.min(y, groundHeight(x + Math.cos(a) * rad, z + Math.sin(a) * rad))
      }
    return y
  }
  const cyl = (x: number, y: number, z: number, r: number, h: number) => shapes.push({ kind: 'cyl', x, y: y + h / 2, z, r, hh: h / 2 })
  const boxC = (x: number, y: number, z: number, hx: number, hy: number, hz: number, ry = 0) => shapes.push({ kind: 'box', x, y: y + hy, z, hx, hy, hz, ry })
  /** The surface a prop stands on: the ice on the frozen river (the drawn ground plus the ribbon's lift), else the ground. */
  const surface = (x: number, z: number) => (riverAt(x, z) && RQ.d < RQ.w ? Math.max(groundHeight(x, z), meshHeight(x, z) + 0.06) : groundHeight(x, z))
  /**
   * The ground a prop's height is measured from (does it stand 0.8 m or more over it?): the ice on the frozen river, else
   * the drawn ground the player walks on (meshHeight, its 4 m grid cuts below the height field on a rise) or the height
   * field where that is lower.
   */
  const floor = (x: number, z: number) => (riverAt(x, z) && RQ.d < RQ.w ? surface(x, z) : Math.min(groundHeight(x, z), meshHeight(x, z)))
  /**
   * The lowest top a small prop's collider may have: 0.9 m over the highest surface where a player meets a collider
   * reaching `rad` from (x, z) (the controller steps a little over 0.8 m, more up a slope).
   */
  const minTop = (x: number, z: number, rad: number) => {
    let y = surface(x, z)
    for (let k = 0; k < 8; k++) y = Math.max(y, surface(x + Math.cos((k * Math.PI) / 4) * (rad + 0.4), z + Math.sin((k * Math.PI) / 4) * (rad + 0.4)))
    return y + 0.9
  }
  /** Props the placers gave a collider (inside the budget); the rest of their families get theirs at the end (T Bakery 1). */
  const solid = new Set<Item>()
  /** Shapes made along the way that go in after the budget-bound placing (so no prop changes size). */
  const late: Shape[] = []
  /**
   * Upright boxes inside a disc standing on its edge (cookies, mint discs): centre (cx, cy, cz), facing n (a unit vector;
   * the disc may lean), radius R, half-thickness T. Bands up the disc from just under the lowest ground beside it (gLo) to
   * at least `top` where the disc allows; split at ±0.4·R (`bands`) so the middle one takes most of the disc's width. Each
   * is as wide as the disc at its narrower end, shifted along the lean to follow the disc and thinner the more it leans
   * (so its ends stay inside the faces), and kept out of any `bites` (in-plane centres across and up from the disc's
   * centre, radius rb): a bite to one side shortens the band on that side only.
   */
  const discBoxes = (cx: number, cy: number, cz: number, n: THREE.Vector3, R: number, T: number, gLo: number, top: number, bands: boolean, bites: readonly (readonly [number, number])[] = [], rb = 0): Shape[] => {
    const yaw = Math.atan2(n.x, n.z), sp = -n.y, cp = Math.max(0.2, Math.hypot(n.x, n.z)), ux = Math.sin(yaw), uz = Math.cos(yaw)
    // across the disc (horizontal, the boxes' own x), as the bites' first coordinate runs
    const ax = Math.cos(yaw), az = -Math.sin(yaw)
    const chord = (b: number) => Math.sqrt(Math.max(0, R * R - b * b))
    // in-plane heights (up the disc from its centre) of the bottom (just under the ground) and the top
    const b0 = Math.max(-0.92 * R, (gLo - 0.1 - cy) / cp), b1 = Math.min(0.92 * R, Math.max(0.65 * R, (top - cy) / cp))
    const cuts = [b0, ...(bands ? [-0.4 * R, 0.4 * R].filter((b) => b > b0 + 0.15 * R && b < b1 - 0.15 * R) : []), b1]
    const out: Shape[] = []
    for (let i = 0; i + 1 < cuts.length; i++) {
      let lo = cuts[i], hi = cuts[i + 1]
      // a bite across the middle cuts the band short; one to the side shortens it on that side
      for (const [bu, bb] of bites) if (Math.abs(bu) < rb) bb > (lo + hi) / 2 ? (hi = Math.min(hi, bb - rb)) : (lo = Math.max(lo, bb + rb))
      if (hi - lo < 0.1 * R) continue
      let uLo = -Math.min(chord(lo), chord(hi)), uHi = -uLo
      for (const [bu, bb] of bites) {
        const dy = bb < lo ? lo - bb : bb > hi ? bb - hi : 0
        if (dy >= rb || Math.abs(bu) < rb) continue
        const w = Math.sqrt(rb * rb - dy * dy)
        if (bu > 0) uHi = Math.min(uHi, bu - w)
        else uLo = Math.max(uLo, bu + w)
      }
      const hx = (uHi - uLo) / 2, mid = (uHi + uLo) / 2
      if (hx < 0.1 * R) continue
      const yl = cy + lo * cp, yh = cy + hi * cp, off = ((lo + hi) / 2) * sp, hy = (yh - yl) / 2
      out.push({ kind: 'box', x: cx + ux * off + ax * mid, y: (yl + yh) / 2, z: cz + uz * off + az * mid, hx, hy, hz: Math.max(0.3 * T, (T - hy * Math.abs(sp)) / cp), ry: yaw })
    }
    // never none (a placer counts on one): the middle of the disc, clear of any bite
    if (!out.length) out.push({ kind: 'box', x: cx, y: cy, z: cz, hx: 0.45 * R, hy: 0.3 * R * cp, hz: Math.max(0.3 * T, (T - 0.3 * R * Math.abs(sp)) / cp), ry: yaw })
    return out
  }
  const _ce = new THREE.Euler(), _cv = new THREE.Vector3(), _cn = new THREE.Vector3(), _cb = new THREE.Vector3()
  /**
   * T Bakery 2: a cookie's boxes, from its item: the disc's centre is 0.9·s up the prop, its radius 1.0·s (inside the 1.05
   * rim) and its faces 0.13·s either side; three bands once it is big enough. A bitten cookie's three bites (cookieShape:
   * circles of 0.3 at 1.06, 0.24 to 0.96 rad round from its +x) turn with it. Also its drawn top and the floor under it.
   */
  const cookieBoxes = (it: Item, s: number, bitten: boolean) => {
    _ce.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
    const c = _cv.set(0, 0.9 * s, 0).applyEuler(_ce)
    const cx = it.x + c.x, cy = it.y + c.y, cz = it.z + c.z, g = surface(cx, cz)
    _cn.set(0, 0, 1).applyEuler(_ce)
    // across the disc (horizontal) and up it, as discBoxes measures them
    const yaw = Math.atan2(_cn.x, _cn.z), sp = -_cn.y, cp = Math.hypot(_cn.x, _cn.z)
    const hx = Math.cos(yaw), hz = -Math.sin(yaw), wx = sp * Math.sin(yaw), wz = sp * Math.cos(yaw)
    // the lowest ground beside it: its foot runs downhill on a slope
    let gLo = g
    for (const k of [-0.8, 0.8]) gLo = Math.min(gLo, surface(cx + hx * k * s, cz + hz * k * s))
    const bites = bitten
      ? [0.24, 0.6, 0.96].map((a): [number, number] => {
          const d = _cb.set(Math.cos(a) * 1.06 * s, Math.sin(a) * 1.06 * s, 0).applyEuler(_ce)
          return [d.x * hx + d.z * hz, d.x * wx + d.y * cp + d.z * wz]
        })
      : []
    return { boxes: discBoxes(cx, cy, cz, _cn, s, 0.12 * s, gLo, minTop(cx, cz, 0.6 * s), s > 0.9, bites, 0.32 * s), drawn: cy + 1.05 * s * cp, g: floor(cx, cz) }
  }
  /**
   * Would a prop `h` tall stand in a sightline? Near the viewer only tall things block (the line to the target's foot
   * climbs as it goes: ~3.5 m above the ground at the start, ~12 m at the end).
   */
  const blocksView = (x: number, z: number, rad: number, h: number) => {
    if (h < 3.5) return false
    for (const [ax, az, bx, bz, w] of SIGHTLINES) {
      const dx = bx - ax, dz = bz - az
      const t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)
      if (t < 0 || t > 0.94) continue
      if (Math.hypot(ax + dx * t - x, az + dz * t - z) < w + rad && h > 3.5 + 8.5 * t) return true
    }
    return false
  }
  /**
   * May a prop's collider (radius `rad`) go here: in budget, clear of the path (its edge 0.3 m beyond the caramel),
   * inside the wedge and the walls, and not blocking a sightline.
   */
  const solidOk = (x: number, z: number, rad: number, h: number) =>
    shapes.length < BUDGET && spokeLat(x, z) > 2.6 + rad && spill(x, z) + rad < 0.5 && Math.hypot(x, z) + rad < 592 && !blocksView(x, z, rad, h)

  // ---- prop placers: a collider for anything over ~1.2 m, else the prop shrinks to `small` (or isn't placed) ---------------
  const placed = (x: number, z: number, s: number, ry: number, color: string | undefined, sink: number, rad: number): Item => ({ x, y: settle(x, z, rad * s) - sink * s, z, s, ry, color })
  /** Scale to use: `s` if it needs no collider (s ≤ need) or one fits, else `small`. */
  const fit = (x: number, z: number, s: number, need: number, rad: number, h: number, small: number) => (s <= need || solidOk(x, z, rad * s, h * s) ? s : Math.min(s, small))
  const cupcakeAt = (x: number, z: number, s0: number, ry: number, color: string) => {
    const s = fit(x, z, s0, 0.53, 0.82, 2.31, 0.5)
    const it = placed(x, z, s, ry, color, 0.04, 0.7)
    add('cupcakes', it)
    if (s > 0.53) {
      solid.add(it)
      cyl(x, it.y, z, 0.8 * s, 1.9 * s)
    }
  }
  const macaronAt = (x: number, z: number, s0: number, ry: number, color: string) => {
    const s = fit(x, z, s0, 0.67, 0.48, 1.8, 0.65)
    const it = placed(x, z, s, ry, color, 0.02, 0.45)
    add('macarons', it)
    if (s > 0.67) {
      solid.add(it)
      cyl(x, it.y, z, 0.48 * s, 1.8 * s)
    }
  }
  const mintAt = (x: number, z: number, s0: number, ry: number, color: string) => {
    const s = fit(x, z, s0, 1.05, 0.92, 1.0, 1.05)
    const it = placed(x, z, s, ry, color, 0.09, 0.9)
    add('mints', it)
    if (s > 1.05) {
      solid.add(it)
      cyl(x, it.y, z, 0.92 * s, 0.85 * s)
    }
  }
  const mintDiscAt = (x: number, z: number, s0: number, ry: number, color: string) => {
    const s = fit(x, z, s0, 0.69, 0.95, 1.86, 0.66)
    const it = placed(x, z, s, ry, color, 0.13, 0.35)
    add('mintDiscs', it)
    if (s > 0.69) {
      solid.add(it)
      boxC(x, it.y, z, 0.95 * s, 0.85 * s, 0.2 * s, ry)
    }
  }
  const crystalAt = (x: number, z: number, s0: number, ry: number, color: string) => {
    const s = fit(x, z, s0, 0.69, 0.42, 1.84, 0.66)
    const it = placed(x, z, s, ry, color, 0.1, 0.25)
    add('crystals', it)
    if (s > 0.69) {
      solid.add(it)
      cyl(x, it.y, z, 0.42 * s, 1.5 * s)
    }
  }
  const mallowAt = (x: number, z: number, s0: number, ry: number, color: string) => {
    const s = fit(x, z, s0, 1.1, 0.66, 1.13, 1.08)
    const it = placed(x, z, s, ry, color, 0.05, 0.5)
    add('marshmallows', it)
    if (s > 1.1) {
      solid.add(it)
      cyl(x, it.y, z, 0.66 * s, 1.0 * s)
    }
  }
  const truffleAt = (x: number, z: number, s0: number, ry: number, color: string, kind: 'truffles' | 'chunks') => {
    const s = kind === 'truffles' ? fit(x, z, s0, 1.38, 0.5, 1.0, 1.36) : s0
    const it = placed(x, z, s, ry, color, 0.15, 0.45)
    add(kind, it)
    if (kind === 'truffles' && s > 1.38) {
      solid.add(it)
      cyl(x, it.y, z, 0.5 * s, 0.85 * s)
    }
  }
  const donutAt = (x: number, z: number, s0: number, ry: number, color: string) => {
    const s = fit(x, z, s0, 1.65, 0.95, 0.7, 1.6)
    const it = placed(x, z, s, ry, color, 0.04, 0.9)
    add('donuts', it)
    if (s > 1.65) {
      solid.add(it)
      cyl(x, it.y, z, 0.95 * s, 0.62 * s)
    }
  }
  /** A leaning cookie (1.95 m at scale 1, sunk 0.3·s). */
  const cookieAt = (x: number, z: number, s0: number, ry: number, pitch: number, roll: number, bitten: boolean) => {
    const s = fit(x, z, s0, 0.72, 0.95, 1.95, 0.7)
    // T Bakery 2: the disc turns about its centre, 0.9·s up the prop, so the roll spins it in place (it used to swing the
    // disc round its foot: into the ground and off its box)
    const o = orient(ry, pitch, roll)
    const v = _cv.set(0, 0.9 * s, 0).applyEuler(_ce.set(o.rx, o.ry, o.rz))
    const it: Item = { x: x - v.x, y: settle(x, z, 0.6) - 0.3 * s + 0.9 * s - v.y, z: z - v.z, s, ...o }
    add(bitten ? 'cookieBitten' : 'cookies', it)
    // one box inside the disc here, as before (the budget counts it); a big cookie's second box goes in at the end
    if (s > 0.72) {
      solid.add(it)
      shapes.push(cookieBoxes(it, s, bitten).boxes[0])
    }
  }
  /** A gingerbread figure (1.75 m at scale 1), sunk `sink` m; small ones (≤ 1.2 m showing) need no collider. */
  const gingerAt = (x: number, z: number, s0: number, sink: number, yaw: number, pitch: number, roll: number, color: string, y0?: number) => {
    const need = (1.2 + sink) / 1.75
    const s = fit(x, z, s0, need, 0.55, 1.75, need - 0.02)
    const y = (y0 ?? settle(x, z, 0.4)) - sink
    const it: Item = { x, y, z, s, ...orient(yaw, pitch, roll), color }
    add('gingers', it)
    if (s > need) {
      solid.add(it)
      boxC(x, y, z, 0.55 * s, 0.85 * s, 0.18 * s, yaw)
    }
  }
  /** Big things that always need a collider: skipped (false) where one can't go. */
  const caneTreeAt = (x: number, z: number, s: number, ry: number, color: string) => {
    if (!solidOk(x, z, 0.06 * s + 0.08, 1.23 * s)) return false
    const y = groundHeight(x, z)
    add('caneTrees', { x, y: y - 0.12, z, s, ry, color })
    cyl(x, y, z, 0.06 * s + 0.08, 1.15 * s)
    return true
  }
  const lollyAt = (x: number, z: number, s: number, ry: number, color: string) => {
    if (!solidOk(x, z, 0.1 * s + 0.06, 4.45 * s)) return false
    const y = groundHeight(x, z)
    add('lollies', { x, y: y - 0.12, z, s, ry, color })
    cyl(x, y, z, 0.1 * s + 0.06, 3.2 * s)
    return true
  }
  const coneAt = (x: number, z: number, s: number, ry: number, color: string) => {
    if (!solidOk(x, z, 0.55 * s, 5.1 * s)) return false
    const it = placed(x, z, s, ry, color, 0.08, 0.6)
    add('coneTrees', it)
    cyl(x, it.y, z, 0.55 * s, 3.6 * s)
    return true
  }
  const cottonAt = (x: number, z: number, s: number, ry: number, color: string) => {
    if (!solidOk(x, z, 0.3 * s, 7.86 * s)) return false
    const y = settle(x, z, 0.5) - 0.1
    add('cottonTrees', { x, y, z, s, ry, color })
    cyl(x, y, z, 0.17 * s + 0.13, 4.2 * s)
    return true
  }
  /** A big gumdrop (collided) or, where none can go, an ordinary one. */
  const gumBigAt = (x: number, z: number, s: number, ry: number, color: string) => {
    if (!solidOk(x, z, 0.48 * s, 0.85 * s)) {
      add('gumdrops', placed(x, z, Math.min(1.0, s * 0.6), ry, color, 0.04, 0.4))
      return
    }
    const it = placed(x, z, s, ry, color, 0.06, 0.45)
    add('gumdropsBig', it)
    cyl(x, it.y - 0.04, z, 0.48 * s, 0.75 * s)
  }

  // ---- the landmarks ---------------------------------------------------------------------------------------------------
  const arch: Place = { x: ARCH.x, y: groundHeight(ARCH.x, ARCH.z) - 0.1, z: ARCH.z, ry: yawToTree(ARCH.x, ARCH.z) }
  for (const s of [-1, 1]) {
    const x = arch.x + Math.cos(arch.ry) * s * ARCH_HALF, z = arch.z - Math.sin(arch.ry) * s * ARCH_HALF
    cyl(x, groundHeight(x, z) - 0.2, z, 0.48, 8.6)
    keep(x, z, 3)
  }

  const cup = { x: CUPCAKE.x, z: CUPCAKE.z }
  const cupcake: Place & { s: number } = { x: cup.x, y: settle(cup.x, cup.z, 9) - 0.2, z: cup.z, ry: yawToTree(cup.x, cup.z) + 0.4, s: CUPCAKE_SCALE }
  // one cylinder for the wrapper and cake band (the frosting above is out of reach); T Bakery 3: inside the wrapper. Its 22
  // pleats reach 8.88 m from the middle at the foot (8.26 m in the folds) and flare out 0.22 m a metre, so up to 1.8 m,
  // where a player meets it, three short cylinders sit between the folds and the tips instead (in `late`, after the placing)
  const cupK = CUPCAKE_SCALE / 1.2
  cyl(cup.x, cupcake.y + 1.8 * cupK, cup.z, 9.0 * cupK, 11 * CUPCAKE_SCALE - 1.8 * cupK)
  for (const [lo, r] of [[0, 8.63], [0.6, 8.76], [1.2, 8.89]]) late.push({ kind: 'cyl', x: cup.x, y: cupcake.y + (lo + 0.3) * cupK, z: cup.z, r: r * cupK, hh: 0.3 * cupK })
  keep(cup.x, cup.z, 16)

  const grotto: Place = { x: GROTTO.x, y: groundHeight(GROTTO.x, GROTTO.z), z: GROTTO.z, ry: yawToTree(GROTTO.x, GROTTO.z) }
  keep(GROTTO.x, GROTTO.z, 12)

  // the machine stands GUMBALL_OUT further out than its site, so nothing of it is within 6 m of the railway's
  // centreline (build-gingerbread item 12: at the site its globe and the gumballs spilled at its chute reached d 4.1, now
  // d 7.0), and the rail's bed leaves the ground under it as it was (within 0.1 m). The site's own keep disc and the
  // hummocks' avoid disc stay where they were, so no random draw in the layout changes; the 7 m disc still holds the
  // moved stand.
  const [gbx, gbz] = bxz(GUMBALL.r + GUMBALL_OUT, GUMBALL.off)
  const gumball: Place = { x: gbx, y: settle(gbx, gbz, 3.5) - 0.15, z: gbz, ry: 0 }
  {
    const tp = P(262, 0)
    gumball.ry = yawToward(gbx, gbz, tp.x, tp.z)
  }
  // T Bakery 4: the stand (its lathe: 3.1 m round over the 0.45 m plinth, narrowing to 2.7 at 2.4 m and 2.35 at 4.2 m):
  // 2.95 up to 1.75 m (at most 0.09 m proud of the taper), 0.9 m over the ground on the stand's high side so that its top
  // is no step, then 2.57 to the top, 6 m clear of the rail; and the coin box and tray on the front, which stand out past
  // it (both after the placing)
  cyl(gumball.x, gumball.y, gumball.z, 2.95, 1.75)
  late.push({ kind: 'cyl', x: gumball.x, y: gumball.y + 3.5, z: gumball.z, r: 2.57, hh: 1.75 })
  late.push({ kind: 'box', x: gumball.x + Math.sin(gumball.ry) * 2.95, y: gumball.y + 1.23, z: gumball.z + Math.cos(gumball.ry) * 2.95, hx: 0.75, hy: 0.47, hz: 0.55, ry: gumball.ry })
  shapes.push({ kind: 'ball', x: gumball.x, y: gumball.y + GUMBALL_GLOBE.y, z: gumball.z, r: GUMBALL_GLOBE.r })
  keep(GUMBALL.x, GUMBALL.z, 7)

  // the falls: the plunge pool (a level bowl in the terrain) where the gorge opens; the cliff's lip up on the valley floor
  // (the stream above ends at r ≈ 647.5: the lip sits just above the valley floor there, and the cliff's notch reaches
  // back to meet it)
  const lipP = P(FALLS.r + 7, FALLS.off)
  const falls = { x: POOL.x, y: poolLevel(), z: POOL.z, ry: yawToTree(POOL.x, POOL.z), lip: 0, depth: FALLS.r + 8.5 - (POOL.r - FALLS_FACE), R: POOL.R }
  falls.lip = Math.max(8, groundHeight(lipP.x, lipP.z) - falls.y + 0.12)
  const mist: Critters['mist'] = []
  {
    const c = Math.cos(falls.ry), s = Math.sin(falls.ry)
    for (let i = 0; i < 8; i++) {
      const lx = -5.6 + i * 1.6, lz = FALLS_FACE + 1.7 + (i % 2) * 0.8
      mist.push({ x: falls.x + lx * c + lz * s, y: falls.y + 0.5, z: falls.z - lx * s + lz * c, dx: s, dz: c })
    }
  }

  // ---- the river: the bridge on the path, stepping stones, a second bridge -----------------------------------------------
  let cross = { x: 0, z: 0, i: 0 }
  for (let i = 0; i < RIVER.length - 1; i++) {
    const a = offOf(RIVER[i].x, RIVER[i].z), b = offOf(RIVER[i + 1].x, RIVER[i + 1].z)
    if (RIVER[i].r < 260 && a <= 0 && b > 0) {
      const t = -a / (b - a)
      const x = RIVER[i].x + (RIVER[i + 1].x - RIVER[i].x) * t, z = RIVER[i].z + (RIVER[i + 1].z - RIVER[i].z) * t
      const p = P(Math.hypot(x, z), 0)
      cross = { x: p.x, z: p.z, i }
      break
    }
  }
  const BR = { len: 18, width: 4.6, rise: 1.0 }
  const ramps: Ramp[] = []
  const bridgeAt = (cx: number, cz: number, ry: number, len: number, rise: number, width: number) => {
    const c = Math.cos(ry), s = Math.sin(ry)
    const ends = [-1, 1].map((e) => groundHeight(cx + s * e * (len / 2 - 0.3), cz + c * e * (len / 2 - 0.3)))
    const y = Math.min(...ends) - 0.08
    // the walking surface: four slabs along the chords of the deck's arch, tilted to follow it (no steps to trip on)
    const K = 4, T = 0.5, hw = width / 2 - 0.15
    for (let k = 0; k < K; k++) {
      const z0 = -len / 2 + (k * len) / K, z1 = z0 + len / K
      const y0 = y + deckTop(len, rise, z0), y1 = y + deckTop(len, rise, z1)
      const th = Math.atan2(y1 - y0, z1 - z0)
      const mz = (z0 + z1) / 2 + (Math.sin(th) * T) / 2, my = (y0 + y1) / 2 - (Math.cos(th) * T) / 2
      ramps.push({
        x: cx + s * mz, y: my, z: cz + c * mz, hx: hw, hy: T / 2, hz: Math.hypot(z1 - z0, y1 - y0) / 2 + 0.03, ...orient(ry, -th),
        chord: [cx + s * z0, y0, cz + c * z0, cx + s * z1, y1, cz + c * z1, hw],
      })
    }
    for (const side of [-1, 1]) {
      const x = cx + c * side * (width / 2 - 0.05), z = cz - s * side * (width / 2 - 0.05)
      shapes.push({ kind: 'box', x, y: y + rise + 0.6, z, hx: 0.08, hy: 0.75, hz: len / 2 - 0.4, ry })
    }
    return { x: cx, y, z: cz, ry }
  }
  const bridge = bridgeAt(cross.x, cross.z, yawToTree(cross.x, cross.z), BR.len, BR.rise, BR.width)
  keep(cross.x, cross.z, 11)

  const riverPt = (r: number) => {
    let best = 0
    for (let i = 0; i < RIVER.length; i++) if (Math.abs(RIVER[i].r - r) < Math.abs(RIVER[best].r - r)) best = i
    const a = RIVER[Math.max(0, best - 1)], b = RIVER[Math.min(RIVER.length - 1, best + 1)]
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1
    return { ...RIVER[best], tx: dx / l, tz: dz / l }
  }
  // gumdrop stepping stones across the river near the bakery
  const stones: Item[] = []
  {
    const q = riverPt(268)
    for (let k = -2; k <= 2; k++) {
      const x = q.x - q.tz * k * 2.4 + q.tx * (k % 2) * 0.5, z = q.z + q.tx * k * 2.4 + q.tz * (k % 2) * 0.5
      const y = groundHeight(x, z)
      stones.push({ x, y: y - 0.12, z, sx: 1.6, sy: 0.62, sz: 1.6, ry: k * 0.9, color: pick(PAL.gum, ((k + 2) * 0.37) % 1) })
      cyl(x, y - 0.3, z, 0.78, 0.68)
    }
    keep(q.x, q.z, 8)
  }
  // a second wafer bridge across the river out by the cookie field
  const q2 = riverPt(456)
  const bridge2 = bridgeAt(q2.x, q2.z, Math.atan2(-q2.tz, q2.tx), 2 * q2.w + 7, 0.9, 3.4)
  keep(q2.x, q2.z, 10)

  // ---- the village -------------------------------------------------------------------------------------------------------
  const vc = { x: VILLAGE.x, z: VILLAGE.z }
  const toPath = yawToward(vc.x, vc.z, P(246, 0).x, P(246, 0).z) // from the plaza toward the spoke path
  const cottages: { A: Item[]; B: Item[] } = { A: [], B: [] }
  const smoke: Critters['smoke'] = []
  const VSLOTS: [number, 'A' | 'B' | 'C', number][] = [
    // angle around the plaza (relative to the direction of the path), kind, distance
    [1.05, 'A', 16],
    [1.95, 'B', 15],
    [2.75, 'A', 16.5],
    [3.55, 'C', 16],
    [4.35, 'B', 15],
    [5.2, 'A', 16],
  ]
  let construction: Place = { x: 0, y: 0, z: 0, ry: 0 }
  /** Each cottage's door step (world) and facing, for the garden paths and flower beds. */
  const doors: { x: number; z: number; ry: number; kind: 'A' | 'B'; cx: number; cz: number }[] = []
  VSLOTS.forEach(([a, kind, d], i) => {
    const ang = toPath + a
    const x = vc.x + Math.sin(ang) * d, z = vc.z + Math.cos(ang) * d
    const ry = yawToward(x, z, vc.x, vc.z)
    const y = settle(x, z, 3.2) - 0.12
    const c = Math.cos(ry), s = Math.sin(ry)
    if (kind === 'C') {
      construction = { x, y, z, ry }
      boxC(x, y, z, 3.3, 0.35, 2.8, ry)
      // the back wall and the half-built side wall
      boxC(x - s * 2.4, y, z - c * 2.4, 3.0, 1.8, 0.15, ry)
      return
    }
    const color = PAL.cottage[i % PAL.cottage.length]
    if (kind === 'A') {
      cottages.A.push({ x, y, z, ry, color })
      boxC(x, y, z, COTTAGE_A.w / 2, 2.4, COTTAGE_A.d / 2, ry)
      const [cx, cy, cz] = COTTAGE_A.chimney
      smoke.push({ x: x + cx * c + cz * s, y: y + cy + 0.3, z: z - cx * s + cz * c })
      const fd = COTTAGE_A.d / 2 + 1.3
      doors.push({ x: x + s * fd, z: z + c * fd, ry, kind, cx: x, cz: z })
    } else {
      cottages.B.push({ x, y, z, ry, color: PAL.roofB[i % PAL.roofB.length] })
      cyl(x, y, z, COTTAGE_B.r + 0.1, COTTAGE_B.wall + 1.5)
      const fd = COTTAGE_B.r + 0.9
      doors.push({ x: x + s * fd, z: z + c * fd, ry, kind, cx: x, cz: z })
    }
  })
  keep(vc.x, vc.z, 23)
  // the plaza and the lane to the path: chocolate-bar paving (each bar's long side across the lane), and a cookie-tile
  // path from each door to the plaza
  const tiles: Item[] = []
  const PLAZA = 9.6
  const laneEnd = Math.hypot(P(246, 0).x - vc.x, P(246, 0).z - vc.z) - 3.4
  {
    const rand = rng(404)
    const ux = Math.sin(toPath), uz = Math.cos(toPath)
    const vx = Math.cos(toPath), vz = -Math.sin(toPath)
    const tile = (x: number, z: number, ry: number) => tiles.push({ x, y: groundHeight(x, z) - 0.1, z, ry, color: pick(PAL.choc.slice(0, 3), rand()) })
    for (let i = -11; i <= 11; i++)
      for (let j = -16; j <= 16; j++) {
        const lx = i * 1.0, lz = j * 0.62
        if (lx * lx + lz * lz > PLAZA * PLAZA) continue
        tile(vc.x + vx * lx + ux * lz, vc.z + vz * lx + uz * lz, toPath)
      }
    for (let d = PLAZA; d < laneEnd; d += 0.62)
      for (let k = -1; k <= 1; k++) tile(vc.x + ux * d + vx * k * 1.02, vc.z + uz * d + vz * k * 1.02, toPath)
    for (const dr of doors) {
      const len = Math.hypot(dr.x - vc.x, dr.z - vc.z) - PLAZA + 0.3
      const tx = (vc.x - dr.x) / (len + PLAZA - 0.3), tz = (vc.z - dr.z) / (len + PLAZA - 0.3)
      for (let d = 0.3; d < len; d += 0.64) tile(dr.x + tx * d, dr.z + tz * d, dr.ry)
    }
  }
  // the candy-cane fence round the village, a gumdrop gate where the lane leaves
  const caneFence: Item[] = []
  const FENCE_R = 25.5
  {
    for (let a = 0; a < Math.PI * 2; a += 3.05 / FENCE_R) {
      const rel = Math.atan2(Math.sin(a), Math.cos(a))
      if (Math.abs(rel) < 0.2) continue // the gate
      const ang = toPath + a
      const x = vc.x + Math.sin(ang) * FENCE_R, z = vc.z + Math.cos(ang) * FENCE_R
      if (blocked(x, z) || nearRiver(x, z, 3)) continue
      caneFence.push({ x, y: groundHeight(x, z) - 0.05, z, ry: ang, color: Math.floor(a * 3) % 2 ? '#e8344e' : '#2fb36a' })
    }
    // colliders: one box per run of up to five neighbouring panels (a chord, thick enough to cover the arc; longer
    // runs would sag so far inside the arc that the box would have to be metres thick)
    let run: Item[] = []
    const flush = () => {
      if (!run.length) return
      const a = run[0], b = run[run.length - 1]
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2
      const len = Math.hypot(b.x - a.x, b.z - a.z) + 3
      const ry = run.length > 1 ? Math.atan2(-(b.z - a.z), b.x - a.x) : (a.ry ?? 0)
      const ox = mx - vc.x, oz = mz - vc.z, ol = Math.hypot(ox, oz) || 1
      const sag = FENCE_R - ol
      boxC(mx + (ox / ol) * sag * 0.5, groundHeight(mx, mz), mz + (oz / ol) * sag * 0.5, len / 2, 0.5, 0.12 + sag * 0.5, ry)
      run = []
    }
    let prev: Item | null = null
    for (const f of caneFence) {
      if (prev && (Math.hypot(f.x - prev.x, f.z - prev.z) > 3.4 || run.length >= 5)) flush()
      run.push(f)
      prev = f
    }
    flush()
  }
  const gate: Place = (() => {
    const x = vc.x + Math.sin(toPath) * FENCE_R, z = vc.z + Math.cos(toPath) * FENCE_R
    const ry = toPath
    const c = Math.cos(ry), s = Math.sin(ry)
    for (const e of [-1, 1]) cyl(x + c * e * 1.9, groundHeight(x, z), z - s * e * 1.9, 0.4, 2.2)
    return { x, y: groundHeight(x, z) - 0.05, z, ry }
  })()
  // the village green: a gumdrop planter at the plaza's heart, two crook lamps, villagers, flower beds by every door,
  // and small sweets between the cottages and the fence
  const lamps: Item[] = []
  {
    const rand = rng(2468)
    const ux = Math.sin(toPath), uz = Math.cos(toPath)
    // the planter: a big gumdrop in a ring of lollipop flowers and little gumdrops
    const py = groundHeight(vc.x, vc.z)
    add('gumdropsBig', { x: vc.x, y: py - 0.08, z: vc.z, s: 1.7, ry: 0.4, color: '#3fbf6f' })
    cyl(vc.x, py - 0.1, vc.z, 0.82, 1.3)
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2
      const x = vc.x + Math.cos(a) * 1.55, z = vc.z + Math.sin(a) * 1.55
      add('lollyFlowers', { x, y: groundHeight(x, z) - 0.05, z, s: 0.7 + (k % 3) * 0.1, ry: a, color: PAL.lolly[k % PAL.lolly.length] })
      const x2 = vc.x + Math.cos(a + 0.35) * 2.25, z2 = vc.z + Math.sin(a + 0.35) * 2.25
      add('gumdrops', { x: x2, y: groundHeight(x2, z2) - 0.04, z: z2, s: 0.42, ry: a * 2, color: PAL.gum[k % PAL.gum.length] })
    }
    // crook lamps either side of the lane where it meets the plaza, reaching over the paving
    for (const e of [-1, 1]) {
      const a = toPath + e * 0.42
      const x = vc.x + Math.sin(a) * (PLAZA + 0.6), z = vc.z + Math.cos(a) * (PLAZA + 0.6)
      lamps.push({ x, y: groundHeight(x, z) - 0.1, z, ry: Math.atan2(-(vc.z - z), vc.x - x) })
      cyl(x, groundHeight(x, z) - 0.1, z, 0.14, 3.3)
    }
    // villagers: two chatting by the planter, one strolling up the lane, one admiring the house under construction
    const folk: [number, number, number][] = [
      [vc.x + ux * 3.4 + uz * 2.6, vc.z + uz * 3.4 - ux * 2.6, 0],
      [vc.x + ux * 3.1 + uz * 4.3, vc.z + uz * 3.1 - ux * 4.3, 0],
      [vc.x + ux * (PLAZA + 3.5) - uz * 0.4, vc.z + uz * (PLAZA + 3.5) + ux * 0.4, 1],
      [construction.x + (vc.x - construction.x) * 0.38, construction.z + (vc.z - construction.z) * 0.38, 2],
    ]
    folk.forEach(([x, z, role], i) => {
      const yaw = role === 0 ? yawToward(x, z, folk[1 - i][0], folk[1 - i][1]) : role === 1 ? toPath + Math.PI : yawToward(x, z, construction.x, construction.z)
      gingerAt(x, z, 0.92 + (i % 2) * 0.08, 0.03, yaw, 0, (i % 2 ? 1 : -1) * 0.06, pick(PAL.gum, (i * 0.29 + 0.1) % 1), groundHeight(x, z))
    })
    // flower beds either side of every door
    for (const dr of doors) {
      const c = Math.cos(dr.ry), s = Math.sin(dr.ry)
      const back = dr.kind === 'A' ? 0.6 : 0.5
      for (const side of [-1, 1])
        for (let k = 0; k < 3; k++) {
          const lx = side * (1.3 + k * 0.62), lz = -back + (k % 2) * 0.35
          const x = dr.x + lx * c + lz * s, z = dr.z - lx * s + lz * c
          add('lollyFlowers', { x, y: groundHeight(x, z) - 0.05, z, s: 0.62 + rand() * 0.3, ry: rand() * 6.28, color: pick(PAL.lolly, rand()) })
        }
      const lx = (rand() < 0.5 ? -1 : 1) * 3.9
      const x = dr.x + lx * c - 0.8 * s, z = dr.z - lx * s - 0.8 * c
      add('shrubs', placed(x, z, 0.75 + rand() * 0.25, rand() * 6.28, pick(PAL.shrub, rand()), 0.12, 0.55))
    }
    // small sweets in the gaps between the cottages and the fence
    const clearOfHouses = (x: number, z: number) => {
      for (const dr of doors) if (Math.hypot(x - dr.cx, z - dr.cz) < 4.8) return false
      if (Math.hypot(x - construction.x, z - construction.z) < 6) return false
      const d = Math.hypot(x - vc.x, z - vc.z)
      const along = (x - vc.x) * ux + (z - vc.z) * uz, across = Math.abs((x - vc.x) * uz - (z - vc.z) * ux)
      if (along > 0 && across < 3) return false // the lane
      return d > 18.5 && d < FENCE_R - 1.2 && !nearRiver(x, z, 3)
    }
    for (let i = 0, n = 0; i < 160 && n < 46; i++) {
      const a = rand() * Math.PI * 2, d = 18.5 + rand() * 6
      const x = vc.x + Math.cos(a) * d, z = vc.z + Math.sin(a) * d
      if (!clearOfHouses(x, z)) continue
      const t = rand()
      if (t < 0.3) add('kisses', { x, y: groundHeight(x, z) - 0.04, z, s: 0.6 + rand() * 0.8, ry: rand() * 6.28, color: pick(PAL.kiss, rand()) })
      else if (t < 0.5) add('mushrooms', { x, y: groundHeight(x, z) - 0.03, z, s: 0.8 + rand() * 0.9, ry: rand() * 6.28, color: pick(PAL.cap, rand()) })
      else if (t < 0.7) add('gumdrops', placed(x, z, 0.4 + rand() * 0.5, rand() * 6.28, pick(PAL.gum, rand()), 0.04, 0.4))
      else if (t < 0.85) add('lollyFlowers', { x, y: groundHeight(x, z) - 0.05, z, s: 0.65 + rand() * 0.35, ry: rand() * 6.28, color: pick(PAL.lolly, rand()) })
      else add('shrubs', placed(x, z, 0.7 + rand() * 0.35, rand() * 6.28, pick(PAL.shrub, rand()), 0.12, 0.55))
      n++
    }
  }

  // ---- vignettes ---------------------------------------------------------------------------------------------------------
  const vig = (r: number, off: number, pad: number, face?: [number, number]) => {
    const p = P(r, off)
    keep(p.x, p.z, pad)
    return { x: p.x, y: settle(p.x, p.z, Math.min(pad, 2)) - 0.05, z: p.z, ry: face ? yawToward(p.x, p.z, face[0], face[1]) : yawToTree(p.x, p.z) }
  }
  const grove = { x: GROVE.x, z: GROVE.z }
  const tea = vig(GROVE.r + 1, GROVE.off - 0.5, 4)
  boxC(tea.x, tea.y, tea.z, 1.2, 0.45, 1.2, tea.ry)
  const snowman = vig(150, 4.8, 3)
  cyl(snowman.x, snowman.y, snowman.z, 1.0, 1.8)
  const fire = vig(DANCE.r, DANCE.off, 7)
  cyl(fire.x, fire.y, fire.z, 1.2, 0.5)
  const chocBar = vig(546, 3.5, 3)
  boxC(chocBar.x, chocBar.y, chocBar.z, 1.4, 2.4, 0.4, chocBar.ry)
  // the wafer sled rests on the slope of a hummock near the path
  let sled: Place & { rx: number } = { x: 0, y: 0, z: 0, ry: 0, rx: 0 }
  {
    const h = HUMMOCKS.filter((b) => b.r > 140 && b.r < 300).sort((a, b) => Math.abs(a.off) - Math.abs(b.off))[0] ?? HUMMOCKS[0]
    const toward = yawToward(h.x, h.z, 0, 0)
    const d = h.R * 0.55
    const x = h.x + Math.sin(toward) * d, z = h.z + Math.cos(toward) * d
    const y0 = groundHeight(x + Math.sin(toward) * 0.8, z + Math.cos(toward) * 0.8), y1 = groundHeight(x - Math.sin(toward) * 0.8, z - Math.cos(toward) * 0.8)
    sled = { x, y: Math.min(y0, y1) - 0.02, z, ry: toward, rx: Math.atan2(y1 - y0, 1.6) * 0.9 }
    keep(x, z, 2.5)
  }

  // ---- the caramel path: lamps, gumdrop borders, pinwheels and sprinkles (all stop where the bakery's grounds begin) --------
  const PATH_END = 284
  for (let r = 112, i = 0; r <= 300; r += 21, i++) {
    if (Math.abs(r - ARCH.r) < 6 || Math.hypot(P(r, 0).x - cross.x, P(r, 0).z - cross.z) < 11) continue
    const side = i % 2 ? 1 : -1
    // a lamp the railway's corridor would take (the one at r 280 stands on the line) moves in toward the clearing to the
    // first place its crook clears the corridor, across the path if a lane plate's post would stand within 1.5 m of it
    // (build-gingerbread item 12); with no such place in 12 m it isn't put up
    const foot = (rr: number, sd: number) => P(rr, Math.asin((sd * 3.9) / rr) / DEG)
    let rl = r, sd = side
    for (; rl > r - 12; rl -= 0.5) {
      const ok = (q: { x: number; z: number }) => railClear(q.x, q.z, LAMP_RHO) && (rl === r || !PLATES.some(([px, pz]) => Math.hypot(px - q.x, pz - q.z) < 1.5))
      if (ok(foot(rl, side))) break
      if (rl !== r && ok(foot(rl, -side))) {
        sd = -side
        break
      }
    }
    if (rl <= r - 12) continue
    const p = foot(rl, sd)
    const c = P(rl, 0)
    // the crook (local +X) reaches over the path
    const ry = Math.atan2(-(c.z - p.z), c.x - p.x)
    lamps.push({ x: p.x, y: groundHeight(p.x, p.z) - 0.1, z: p.z, ry })
    cyl(p.x, p.y - 0.1, p.z, 0.14, 3.3)
  }
  for (let r = 106; r <= PATH_END; r += 3.8) {
    if (Math.abs(r - ARCH.r) < 4) continue
    for (const side of [-1, 1]) {
      const p = P(r, Math.asin((side * (3.05 + ((r * 7) % 3) * 0.12)) / r) / DEG)
      if (nearRiver(p.x, p.z, 4) || Math.hypot(p.x - cross.x, p.z - cross.z) < 10) continue
      add('gumdrops', { x: p.x, y: groundHeight(p.x, p.z) - 0.04, z: p.z, s: 0.34 + ((r * 13) % 5) * 0.025, ry: r, color: PAL.gum[Math.floor(r / 3.8 + (side > 0 ? 3 : 0)) % PAL.gum.length] })
    }
  }
  {
    const rand = rng(77)
    for (let i = 0; i < 1250; i++) {
      const r = 104 + rand() * (PATH_END - 104)
      const side = rand() < 0.5 ? -1 : 1
      const lat = side * (2.9 + Math.pow(rand(), 1.6) * 5)
      const p = P(r, Math.asin(lat / r) / DEG)
      if (nearRiver(p.x, p.z, 1)) continue
      add('sprinkles', { x: p.x, y: groundHeight(p.x, p.z) + 0.01, z: p.z, s: 0.8 + rand() * 0.6, ry: rand() * 6.28, color: pick(PAL.sprinkle, rand()) })
    }
  }
  const pinwheels: Critters['pinwheels'] = []
  {
    const spots: [number, number][] = [[114, -2.6], [114, 2.6], [136, -2.4], [175, 2.3], [190, -2.3], [232, 2.2], [250, -2.2], [262, 2.2]]
    spots.forEach(([r, o], i) => {
      const p = P(r, Math.asin((Math.sign(o) * 3.3) / r) / DEG)
      if (nearRiver(p.x, p.z, 3)) return
      const y = groundHeight(p.x, p.z)
      add('pinSticks', { x: p.x, y: y - 0.05, z: p.z, s: 1.35, ry: 0, color: '#ff9fc0' })
      cyl(p.x, y - 0.05, p.z, 0.08, 1.4)
      pinwheels.push({ x: p.x, y: y + 1.45, z: p.z, ry: yawToTree(p.x, p.z), color: pick(PAL.lolly, (i * 0.31) % 1) })
    })
  }

  // ---- small-sweet helpers (no colliders) ------------------------------------------------------------------------------
  const smallCane = (x: number, z: number, rand: () => number) => add('canes', placed(x, z, 0.75 + rand() * 0.75, rand() * 6.28, pick(PAL.cane, rand()), 0.05, 0.1))
  const gum = (x: number, z: number, rand: () => number) => add('gumdrops', placed(x, z, 0.4 + rand() * 0.6, rand() * 6.28, pick(PAL.gum, rand()), 0.04, 0.4))
  const shrub = (x: number, z: number, rand: () => number) => add('shrubs', placed(x, z, 0.75 + rand() * 0.35, rand() * 6.28, pick(PAL.shrub, rand()), 0.12, 0.55))
  const flower = (x: number, z: number, rand: () => number) => add('lollyFlowers', { x, y: groundHeight(x, z) - 0.05, z, s: 0.7 + rand() * 0.3, ry: rand() * 6.28, color: pick(PAL.lolly, rand()) })
  const kiss = (x: number, z: number, rand: () => number) => add('kisses', { x, y: groundHeight(x, z) - 0.04, z, s: 0.6 + rand() * 1.1, ry: rand() * 6.28, color: pick(PAL.kiss, rand()) })
  const shroom = (x: number, z: number, rand: () => number) => add('mushrooms', { x, y: groundHeight(x, z) - 0.03, z, s: 0.7 + rand() * 1.2, ry: rand() * 6.28, color: pick(PAL.cap, rand()) })
  const pebble = (x: number, z: number, rand: () => number) => add('pebbles', { x, y: groundHeight(x, z) - 0.04, z, s: 0.14 + rand() * 0.2, ry: rand() * 6.28, color: pick(PAL.pebble, rand()) })
  const corn = (x: number, z: number, rand: () => number) => add('candyCorn', { x, y: groundHeight(x, z) - 0.05, z, s: 0.8 + rand() * 0.8, ry: rand() * 6.28 })
  const sprinkle = (x: number, z: number, rand: () => number, s = 1.4) => add('sprinkles', { x, y: groundHeight(x, z) + 0.01, z, s: s * (0.7 + rand() * 0.6), ry: rand() * 6.28, color: pick(PAL.sprinkle, rand()) })
  /** Up to `n` placements within `rad` of a centre on free ground (clearance `pad`), at least `gap` apart; `f` may refuse. */
  const around = (cx: number, cz: number, rand: () => number, rad: number, n: number, f: (x: number, z: number, k: number) => boolean | void, pad = 0.3, gap = 0) => {
    const got: number[] = []
    for (let k = 0, tries = 0; k < n && tries < n * 8; tries++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * rad
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d
      if (!free(x, z, pad)) continue
      let ok = true
      for (let i = 0; i < got.length && ok; i += 2) if ((got[i] - x) ** 2 + (got[i + 1] - z) ** 2 < gap * gap) ok = false
      if (!ok || f(x, z, k) === false) continue
      got.push(x, z)
      k++
    }
  }

  // ---- zones -----------------------------------------------------------------------------------------------------------
  // lollipop grove: a ring of giant swirl lollipops round the tea party
  const perches: Critters['perches'] = []
  {
    const rand = rng(1801)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rand() * 0.4
      const d = 11 + rand() * 6
      const x = grove.x + Math.cos(a) * d, z = grove.z + Math.sin(a) * d
      const s = 1.75 + rand() * 0.75
      const ry = yawToward(x, z, grove.x, grove.z) + Math.PI / 2 + (rand() - 0.5) * 0.6
      const color = PAL.lolly[i % PAL.lolly.length]
      if (blocked(x, z) || nearRiver(x, z, 3) || !lollyAt(x, z, s, ry, color)) continue
      if (i % 3 !== 2) perches.push({ x, y: groundHeight(x, z) - 0.12 + (3.55 + 0.9) * s - 0.02, z, ry: ry + Math.PI / 2, color: pick(PAL.bird, rand()) })
    }
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2, d = 3 + rand() * 14
      const x = grove.x + Math.cos(a) * d, z = grove.z + Math.sin(a) * d
      if (Math.hypot(x - tea.x, z - tea.z) < 3.2 || blocked(x, z) || nearRiver(x, z, 3) || spill(x, z) > 0.8) continue
      add('lollyFlowers', { x, y: groundHeight(x, z) - 0.05, z, s: 0.75 + rand() * 0.25, ry: rand() * 6.28, color: pick(PAL.lolly, rand()) })
    }
    keep(grove.x, grove.z, 18)
  }
  // peppermint garden
  {
    const pts = scatterDisc(MINTFIELD.x, MINTFIELD.z, 18, 1402, 22, { spacing: 3.2, filter: (x, z) => free(x, z, 0.5) })
    pts.forEach((p, i) => {
      if (i < 9) mintAt(p.x, p.z, 0.8 + p.t * 1.1, p.u * 6.28, pick(PAL.mint, p.u))
      else if (i < 14) mintDiscAt(p.x, p.z, 0.7 + p.t * 0.8, p.u * 6.28, pick(PAL.mint, p.t))
      else add('canes', placed(p.x, p.z, 0.9 + p.t * 0.6, p.u * 6.28, pick(PAL.cane, p.t), 0.05, 0.1))
    })
    keep(MINTFIELD.x, MINTFIELD.z, 15)
  }
  // the cookie with a bite, leaning toward the path, crumbs round it
  const bigCookie = (() => {
    const p = P(158, -4.6)
    const ry = yawToTree(p.x, p.z) + 1.1
    keep(p.x, p.z, 4)
    const it: Item = { x: p.x, y: groundHeight(p.x, p.z) - 0.35, z: p.z, ...orient(ry, 0.3, 0.5) }
    // boxes inside the disc where it is drawn (BakerySector draws it at s 2.1, turned about its foot): the first in the
    // landmark box's place, the second after the placing
    const [first, ...rest] = cookieBoxes(it, BIG_COOKIE_S, true).boxes
    shapes.push(first)
    late.push(...rest)
    for (let k = 0; k < 14; k++) {
      const a = k * 2.4, d = 1.8 + (k % 4) * 0.7
      add('pebbles', { x: p.x + Math.cos(a) * d, y: groundHeight(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d) - 0.05, z: p.z + Math.sin(a) * d, s: 0.16 + (k % 3) * 0.06, ry: a, color: k % 3 ? '#c8894c' : '#5a3220' })
    }
    return it
  })()
  // the cupcake patch near the entrance
  {
    const pts = scatterDisc(CUPCAKES.x, CUPCAKES.z, 9, 1655, 10, { spacing: 3.0, filter: (x, z) => free(x, z, 0.3) })
    pts.forEach((p, i) => cupcakeAt(p.x, p.z, i === 0 ? 2.2 : 0.8 + p.t * 1.0, p.u * 6.28, pick(PAL.frosting, p.u)))
    keep(CUPCAKES.x, CUPCAKES.z, 10)
  }
  // the cookie field: giant cookies leaning in the frosting, gingerbread men stuck in the snow
  {
    const pts = scatterDisc(COOKIES_SITE.x, COOKIES_SITE.z, 20, 4401, 18, { spacing: 4.2, filter: (x, z) => free(x, z, 0.5) })
    pts.forEach((p, i) => {
      if (i < 9) cookieAt(p.x, p.z, 1.1 + p.t * 1.5, p.u * 6.28, (p.t - 0.5) * 0.7, p.t * 6.28, i % 3 === 0)
      else {
        const s = 1.0 + p.t * 0.5
        gingerAt(p.x, p.z, s, 0.22 * s, p.u * 6.28, (p.u - 0.5) * 0.3, (p.t - 0.5) * 0.3, pick(PAL.gum, p.u))
      }
    })
    keep(COOKIES_SITE.x, COOKIES_SITE.z, 16)
  }
  // the gingerbread folk dancing round their campfire
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2
    const x = fire.x + Math.cos(a) * 3.6, z = fire.z + Math.sin(a) * 3.6
    gingerAt(x, z, 1.0 + (i % 3) * 0.08, 0.1, yawToward(x, z, fire.x, fire.z), 0, (i % 2 ? 1 : -1) * 0.14, pick(PAL.gum, i / 7), groundHeight(x, z))
  }
  // the ice-cream-cone forest
  {
    const pts = scatterDisc(CONES.x, CONES.z, 26, 5051, 16, { spacing: 5.5, filter: (x, z) => free(x, z, 0.8) })
    pts.forEach((p) => coneAt(p.x, p.z, 0.95 + p.t * 0.6, p.u * 6.28, pick(PAL.scoop, p.u)))
    keep(CONES.x, CONES.z, 20)
  }
  // the macaron & donut garden
  {
    const pts = scatterDisc(MACARONS.x, MACARONS.z, 18, 5281, 15, { spacing: 3.6, filter: (x, z) => free(x, z, 0.6) })
    pts.forEach((p, i) => {
      if (i % 2 === 0) macaronAt(p.x, p.z, 1.0 + p.t * 1.1, p.u * 6.28, pick(PAL.macaron, p.u))
      else {
        const s = 1.1 + p.t * 1.1
        if (i % 3 === 0 && solidOk(p.x, p.z, 1.0 * s, 1.97 * s)) {
          add('donutStand', { x: p.x, y: settle(p.x, p.z, 0.5) - 0.04 * s, z: p.z, s, ry: p.u * 6.28, color: pick(PAL.donut, p.u) })
          boxC(p.x, p.y, p.z, 0.4 * s, 1.0 * s, 1.0 * s, p.u * 6.28)
        } else donutAt(p.x, p.z, s, p.u * 6.28, pick(PAL.donut, p.u))
      }
    })
    keep(MACARONS.x, MACARONS.z, 15)
  }

  // ---- cotton-candy groves: big pastel crowns, each grove with a skirt of meringue and mushrooms ------------------------
  {
    const SITES: [number, number][] = [[148, 11.8], [232, -12], [262, -12.5], [380, 13], [395, 4.5], [480, 6], [500, -13], [548, -1]]
    const rand = rng(6161)
    for (const [r, o] of SITES) {
      const c = P(r, o)
      if (!free(c.x, c.z, 3)) continue
      around(c.x, c.z, rand, 11, 6 + Math.floor(rand() * 3), (x, z) => cottonAt(x, z, 0.8 + rand() * 0.45, rand() * 6.28, pick(PAL.cotton, rand())), 1.2, 4.6)
      around(c.x, c.z, rand, 13, 12, (x, z) => (rand() < 0.45 ? kiss : rand() < 0.6 ? shroom : flower)(x, z, rand), 0)
      around(c.x, c.z, rand, 12, 3, (x, z) => gum(x, z, rand), 0.3)
      keep(c.x, c.z, 9)
    }
  }
  // gumdrop hummocks: a cotton tree or a big gumdrop crowning some, sprinkled tops, a drift of sweets at the foot
  HUMMOCKS.forEach((h, i) => {
    if (!free(h.x, h.z, 1)) return
    if (i % 4 === 0) cottonAt(h.x, h.z, 0.95 + (i % 5) * 0.07, i, PAL.cotton[i % PAL.cotton.length])
    else if (i % 4 === 2) gumBigAt(h.x, h.z, 1.5 + (i % 4) * 0.3, i, PAL.gum[i % PAL.gum.length])
    for (let k = 0; k < 14; k++) {
      const a = k * 2.399, d = Math.sqrt(k / 14) * h.R * 0.55
      const x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d
      add('sprinkles', { x, y: groundHeight(x, z) + 0.01, z, s: 1.4, ry: a * 3, color: PAL.sprinkle[k % PAL.sprinkle.length] })
    }
    // the drift: sweets heaped along one side of the foot
    const rand = rng(7000 + i)
    const side = rand() * Math.PI * 2
    for (let k = 0; k < 9; k++) {
      const a = side + (rand() - 0.5) * 2.2, d = h.R * (0.82 + rand() * 0.35)
      const x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d
      if (!free(x, z, 0)) continue
      const t = rand()
      if (t < 0.3) kiss(x, z, rand)
      else if (t < 0.5) shroom(x, z, rand)
      else if (t < 0.65) gum(x, z, rand)
      else if (t < 0.78) flower(x, z, rand)
      else if (t < 0.9) pebble(x, z, rand)
      else corn(x, z, rand)
    }
  })
  // a ring of canes, cotton trees, lollipops and shrubs round the bakery's grounds (inside its pad, outside its plaza)
  const poiRing = (x: number, z: number, mouth: number) => {
    const rr = Math.hypot(x, z)
    if (spill(x, z) > 0.3) return false
    if (Math.abs(Math.sin(offOf(x, z)) * rr) < mouth && rr < POI_SITE.r) return false // keep the path's mouth open
    return !nearRiver(x, z, 3.5) && !keepOut(x, z, 0)
  }
  {
    const rand = rng(3301)
    for (let i = 0; i < 70; i++) {
      const a = rand() * Math.PI * 2, d = 46 + rand() * 19
      const x = POI_SITE.x + Math.cos(a) * d, z = POI_SITE.z + Math.sin(a) * d
      if (!poiRing(x, z, 6)) continue
      const t = rand(), s1 = rand(), ry = rand() * 6.28, c = rand()
      if (t < 0.17) caneTreeAt(x, z, 2.6 + s1 * 3, ry, pick(PAL.cane, c))
      else if (t < 0.34) cottonAt(x, z, 0.7 + s1 * 0.4, ry, pick(PAL.cotton, c))
      else if (t < 0.48) lollyAt(x, z, 0.8 + s1 * 0.5, ry, pick(PAL.lolly, c))
      else if (t < 0.72) add('shrubs', placed(x, z, 0.8 + s1 * 0.3, ry, pick(PAL.shrub, c), 0.1, 0.6))
      else if (t < 0.88) add('gumdrops', placed(x, z, 0.5 + s1 * 0.5, ry, pick(PAL.gum, c), 0.04, 0.4))
      else add('lollyFlowers', { x, y: groundHeight(x, z) - 0.05, z, s: 0.75 + s1 * 0.25, ry, color: pick(PAL.lolly, c) })
    }
  }
  // and a lighter ring of small sweets through the same band, so the approach is never bare
  {
    const rand = rng(3302)
    for (let i = 0; i < 200; i++) {
      const a = rand() * Math.PI * 2, d = 45 + rand() * 24
      const x = POI_SITE.x + Math.cos(a) * d, z = POI_SITE.z + Math.sin(a) * d
      if (!poiRing(x, z, 5)) continue
      const t = rand()
      if (t < 0.3) shrub(x, z, rand)
      else if (t < 0.55) gum(x, z, rand)
      else if (t < 0.75) flower(x, z, rand)
      else if (t < 0.9) kiss(x, z, rand)
      else shroom(x, z, rand)
    }
  }
  // round the giant cupcake: smaller cupcakes and sprinkle drifts
  {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3
      const d = 17.5 + (i % 3) * 2.5
      const x = cup.x + Math.cos(a) * d, z = cup.z + Math.sin(a) * d
      if (nearRiver(x, z, 3) || spill(x, z) > 0) continue
      cupcakeAt(x, z, 1.2 + (i % 3) * 0.45, a, pick(PAL.frosting, i / 7))
    }
    const rand = rng(4707)
    for (let i = 0; i < 240; i++) {
      const a = rand() * Math.PI * 2, d = 12.5 + rand() * 9
      const x = cup.x + Math.cos(a) * d, z = cup.z + Math.sin(a) * d
      if (spill(x, z) > 0.5) continue
      sprinkle(x, z, rand, 2.2)
    }
  }
  // the grotto's outskirts: scattered sugar crystals, a few big ones
  {
    const rand = rng(4488)
    for (let i = 0; i < 24; i++) {
      const a = rand() * Math.PI * 2, d = 12 + rand() * 13
      const x = GROTTO.x + Math.cos(a) * d, z = GROTTO.z + Math.sin(a) * d
      if (!free(x, z, 0)) continue
      crystalAt(x, z, i % 3 === 0 ? 1.2 + rand() * 0.9 : 0.4 + rand() * 0.26, rand() * 6.28, pick(PAL.crystalPink.concat(['#a8f0d6', '#9fd8ff']), rand()))
    }
  }

  // ---- the pond: hard candies round its shore ------------------------------------------------------------------------------
  {
    const rand = rng(1266)
    for (let i = 0; i < 46; i++) {
      const a = rand() * Math.PI * 2, d = POND.R + 0.5 + rand() * 3.5
      const x = POND.x + Math.cos(a) * d, z = POND.z + Math.sin(a) * d
      if (blocked(x, z)) continue
      add('pebbles', { x, y: groundHeight(x, z) - 0.04, z, s: 0.18 + rand() * 0.22, ry: rand() * 6.28, color: pick(PAL.pebble, rand()) })
    }
    for (let i = 0; i < 6; i++) {
      const a = 0.6 + i * 1.05, d = POND.R + 2.2
      const x = POND.x + Math.cos(a) * d, z = POND.z + Math.sin(a) * d
      if (blocked(x, z)) continue
      truffleAt(x, z, 0.8 + (i % 3) * 0.3, a, pick(PAL.choc, i / 6), 'chunks')
    }
  }
  // ---- chocolate chunks and truffles along the river banks ------------------------------------------------------------------
  {
    const rand = rng(909)
    for (let i = 0; i < RIVER.length; i += 2) {
      const p = RIVER[i]
      if (p.r > 548 || p.r < 118) continue
      if (rand() > 0.55) continue
      const a = RIVER[Math.min(RIVER.length - 1, i + 1)]
      const dx = a.x - p.x, dz = a.z - p.z, l = Math.hypot(dx, dz) || 1
      const side = rand() < 0.5 ? -1 : 1
      const d = p.w + 2.2 + rand() * 4
      const x = p.x - (dz / l) * side * d, z = p.z + (dx / l) * side * d
      if (blocked(x, z) || keepOut(x, z, 0) || spokeLat(x, z) < 3.5 || spill(x, z) > 0.5) continue
      const kind = rand() < 0.6 ? 'chunks' : 'truffles'
      truffleAt(x, z, 0.6 + rand() * 1.0, rand() * 6.28, pick(PAL.choc, rand()), kind)
    }
  }
  // ---- out on the frozen river: hard candies, meringue lumps, marshmallows frozen in, gingerbread kids skating ---------------
  {
    const rand = rng(4243)
    // on the ice itself: the drawn ground plus the ice ribbon's lift (the true height field sags below it here)
    const ice = (x: number, z: number) => meshHeight(x, z) + 0.06
    for (let i = 1; i < RIVER.length - 1; i += 2) {
      const p = RIVER[i]
      if (p.r > 548 || p.r < 116) continue
      if (Math.hypot(p.x - cross.x, p.z - cross.z) < 13 || Math.hypot(p.x - q2.x, p.z - q2.z) < 11) continue
      if (rand() > 0.6) continue
      const nx = RIVER[i + 1].x - RIVER[i - 1].x, nz = RIVER[i + 1].z - RIVER[i - 1].z, nl = Math.hypot(nx, nz) || 1
      const lat = (rand() * 2 - 1) * Math.max(0.5, p.w - 1.6)
      const x = p.x - (nz / nl) * lat, z = p.z + (nx / nl) * lat
      if (keepOut(x, z, 0)) continue
      const t = rand()
      if (t < 0.36) {
        for (let k = 0; k < 3; k++) {
          const bx = x + (rand() - 0.5) * 1.8, bz = z + (rand() - 0.5) * 1.8
          add('pebbles', { x: bx, y: ice(bx, bz) - 0.03, z: bz, s: 0.16 + rand() * 0.2, ry: rand() * 6.28, color: pick(PAL.pebble, rand()) })
        }
      } else if (t < 0.58) add('kisses', { x, y: ice(x, z) - 0.02, z, s: 0.6 + rand() * 0.6, ry: rand() * 6.28, color: pick(PAL.kiss, rand()) })
      else if (t < 0.76) add('marshmallows', { x, y: ice(x, z) - 0.1, z, s: 0.55 + rand() * 0.3, ry: rand() * 6.28, color: pick(PAL.mallow, rand()) })
      else if (t < 0.88) {
        // a gingerbread kid gliding along the ice, leaning into it (small enough to need no collider)
        const yaw = Math.atan2(nx, nz) + (rand() < 0.5 ? 0 : Math.PI)
        add('gingers', { x, y: ice(x, z) - 0.03, z, s: 0.55 + rand() * 0.1, ...orient(yaw, 0.2, (rand() - 0.5) * 0.25), color: pick(PAL.gum, rand()) })
      } else {
        for (let k = 0; k < 2; k++) {
          const bx = x + (rand() - 0.5) * 1.2, bz = z + (rand() - 0.5) * 1.2
          add('candyCorn', { x: bx, y: ice(bx, bz) - 0.04, z: bz, s: 0.8 + rand() * 0.5, ry: rand() * 6.28 })
        }
      }
    }
  }
  // wafer fences along the river where the path crosses it
  const waferFences: Item[] = []
  {
    const lone = (a: Item) => boxC(a.x, a.y, a.z, 1.5, 0.6, 0.1, a.ry)
    const pending: (Item | null)[] = [null, null]
    for (let i = Math.max(0, cross.i - 11); i < Math.min(RIVER.length - 1, cross.i + 11); i += 2) {
      const p = RIVER[i], q = RIVER[i + 1]
      const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1
      for (const side of [-1, 1]) {
        const d = p.w + 2.6
        const x = p.x - (dz / l) * side * d, z = p.z + (dx / l) * side * d
        // stay clear of the bridge's feet (and of the path)
        if (Math.hypot(x - cross.x, z - cross.z) < BR.len / 2 + 2 || blocked(x, z) || spokeLat(x, z) < 4.5) continue
        const f: Item = { x, y: groundHeight(x, z) - 0.06, z, ry: Math.atan2(-dz, dx), color: PAL.gum[(i + (side > 0 ? 3 : 0)) % PAL.gum.length] }
        waferFences.push(f)
        // colliders: one box per pair of neighbouring panels on the same bank AND the same side of the path (the gap
        // between them stays shut); a pair that would straddle the path gets a box each
        const k = side > 0 ? 1 : 0
        const a = pending[k]
        const mx = a ? (a.x + f.x) / 2 : 0, mz = a ? (a.z + f.z) / 2 : 0
        if (a && Math.hypot(f.x - a.x, f.z - a.z) < 8 && Math.sign(offOf(a.x, a.z)) === Math.sign(offOf(f.x, f.z)) && !blocked(mx, mz) && spokeLat(mx, mz) > 4.5) {
          const l2 = Math.hypot(f.x - a.x, f.z - a.z)
          boxC(mx, Math.min(a.y, f.y), mz, l2 / 2 + 1.5, 0.6, 0.1, Math.atan2(-(f.z - a.z), f.x - a.x))
          pending[k] = null
        } else {
          if (a) lone(a)
          pending[k] = f
        }
      }
    }
    for (const a of pending) if (a) lone(a)
  }

  // ---- border dressing: sugar crystals toward the highlands, ice crystals toward the frost kingdom -------------------------
  {
    const pts = scatterWedge(HOUR, 7071, 90, { r0: 120, r1: 548, edge: 0.96, spacing: 7, filter: (x, z, _r, off) => Math.abs(off) > 11.2 * DEG && free(x, z, 0.5), density: (x, z) => 0.55 + 0.45 * Math.sin(x * 0.05 + z * 0.04) })
    for (const p of pts) {
      const iceSide = p.off > 0
      const s = p.t > 0.8 ? 1.15 + (p.t - 0.8) * 5 : 0.4 + p.t * 0.33
      crystalAt(p.x, p.z, s, p.u * 6.28, pick(iceSide ? PAL.crystalIce : PAL.crystalPink, p.u))
    }
  }

  // ---- the sector-wide layer of composed clusters ---------------------------------------------------------------------------
  type Recipe = { w: (r: number, off: number) => number; make: (cx: number, cz: number, rand: () => number) => void }
  const RECIPES: Recipe[] = [
    {
      // gumdrop garden
      w: (r) => (r < 300 ? 1.2 : 0.7),
      make: (cx, cz, rand) => {
        around(cx, cz, rand, 6, 5 + Math.floor(rand() * 4), (x, z, k) => (k === 0 && rand() < 0.6 ? gumBigAt(x, z, 1.4 + rand() * 1.4, rand() * 6.28, pick(PAL.gum, rand())) : gum(x, z, rand)))
        around(cx, cz, rand, 7, 3 + Math.floor(rand() * 4), (x, z) => flower(x, z, rand))
        around(cx, cz, rand, 6, 1 + Math.floor(rand() * 2), (x, z) => shrub(x, z, rand))
        around(cx, cz, rand, 7, 6, (x, z) => pebble(x, z, rand), 0)
      },
    },
    {
      // candy-cane grove
      w: (r) => (r > 160 ? 1.1 : 0.6),
      make: (cx, cz, rand) => {
        around(cx, cz, rand, 7, 1 + Math.floor(rand() * 2), (x, z) => caneTreeAt(x, z, 3.2 + rand() * 4.2, rand() * 6.28, pick(PAL.cane, rand())), 0.8)
        around(cx, cz, rand, 7, 3 + Math.floor(rand() * 4), (x, z) => smallCane(x, z, rand))
        around(cx, cz, rand, 6, 2, (x, z) => shrub(x, z, rand))
        around(cx, cz, rand, 7, 4, (x, z) => kiss(x, z, rand), 0)
      },
    },
    {
      // peppermint rocks
      w: (r) => (r < 260 ? 1.0 : 0.6),
      make: (cx, cz, rand) => {
        around(cx, cz, rand, 6, 2 + Math.floor(rand() * 2), (x, z, k) => mintAt(x, z, k === 0 ? 1.2 + rand() * 0.7 : 0.6 + rand() * 0.45, rand() * 6.28, pick(PAL.mint, rand())), 1)
        around(cx, cz, rand, 6, 1, (x, z) => mintDiscAt(x, z, 0.45 + rand() * 0.2, rand() * 6.28, pick(PAL.mint, rand())))
        around(cx, cz, rand, 6, 3, (x, z) => gum(x, z, rand))
        around(cx, cz, rand, 6, 2, (x, z) => corn(x, z, rand), 0)
      },
    },
    {
      // marshmallow patch and meringue meadow
      w: () => 1.0,
      make: (cx, cz, rand) => {
        around(cx, cz, rand, 6, 2 + Math.floor(rand() * 3), (x, z, k) => mallowAt(x, z, k === 0 ? 1.2 + rand() * 0.4 : 0.7 + rand() * 0.38, rand() * 6.28, pick(PAL.mallow, rand())), 0.6)
        around(cx, cz, rand, 7, 5, (x, z) => kiss(x, z, rand), 0)
        around(cx, cz, rand, 7, 4, (x, z) => shroom(x, z, rand), 0)
      },
    },
    {
      // sweet trees: ice-cream cones and lollipops
      w: (r) => (r > 220 ? 1.1 : 0.5),
      make: (cx, cz, rand) => {
        around(cx, cz, rand, 7, 1, (x, z) => coneAt(x, z, 0.75 + rand() * 0.5, rand() * 6.28, pick(PAL.scoop, rand())), 1)
        around(cx, cz, rand, 7, 1, (x, z) => lollyAt(x, z, 0.7 + rand() * 0.6, rand() * 6.28, pick(PAL.lolly, rand())), 0.6)
        around(cx, cz, rand, 6, 2, (x, z) => shrub(x, z, rand))
        around(cx, cz, rand, 6, 3, (x, z) => gum(x, z, rand))
      },
    },
    {
      // bake sale: a cupcake or two, a macaron stack, a donut, sprinkles
      w: (r) => (r > 200 ? 1.0 : 0.5),
      make: (cx, cz, rand) => {
        around(cx, cz, rand, 5, 1 + Math.floor(rand() * 2), (x, z, k) => cupcakeAt(x, z, k === 0 ? 0.75 + rand() * 0.7 : 0.4 + rand() * 0.1, rand() * 6.28, pick(PAL.frosting, rand())), 0.6)
        around(cx, cz, rand, 6, 1, (x, z) => macaronAt(x, z, 0.5 + rand() * 0.6, rand() * 6.28, pick(PAL.macaron, rand())))
        around(cx, cz, rand, 6, 1, (x, z) => donutAt(x, z, 0.7 + rand() * 0.5, rand() * 6.28, pick(PAL.donut, rand())))
        around(cx, cz, rand, 6, 40, (x, z) => sprinkle(x, z, rand, 1.5), 0)
      },
    },
    {
      // cookie corner
      w: (r) => (r > 330 ? 1.1 : 0.45),
      make: (cx, cz, rand) => {
        around(cx, cz, rand, 6, 1 + Math.floor(rand() * 2), (x, z, k) => cookieAt(x, z, k === 0 ? 0.9 + rand() * 0.8 : 0.5 + rand() * 0.18, rand() * 6.28, (rand() - 0.5) * 0.6, rand() * 6.28, rand() < 0.4), 1)
        around(cx, cz, rand, 6, 1, (x, z) => add('sugarCookies', { x, y: groundHeight(x, z) - 0.06, z, s: 0.7 + rand() * 0.5, ...orient(rand() * 6.28, (rand() - 0.5) * 0.25), color: pick(PAL.frosting, rand()) }))
        around(cx, cz, rand, 6, 1 + Math.floor(rand() * 2), (x, z) => gingerAt(x, z, 0.62 + rand() * 0.16, 0.3, rand() * 6.28, (rand() - 0.5) * 0.25, (rand() - 0.5) * 0.3, pick(PAL.gum, rand())), 0.6)
        around(cx, cz, rand, 6, 2, (x, z) => corn(x, z, rand), 0)
        around(cx, cz, rand, 6, 6, (x, z) => pebble(x, z, rand), 0)
      },
    },
  ]
  {
    const centres = scatterWedge(HOUR, 9119, 175, {
      r0: 108,
      r1: 550,
      edge: 0.93,
      spacing: 15,
      filter: (x, z) => free(x, z, 2),
      density: (x, z) => 0.7 + 0.3 * Math.sin(x * 0.031 + 1.1) * Math.cos(z * 0.027),
    })
    // the ones in the standard views' foregrounds first, so their tall props get colliders before the budget runs out
    const FOCUS = [P(132, -7), P(132, 7), P(205, -9), P(205, 10), P(470, 4), P(250, -11), P(250, 11), P(420, -3), P(160, 0)]
    const prio = (c: { x: number; z: number }) => Math.min(...FOCUS.map((f) => Math.hypot(f.x - c.x, f.z - c.z)))
    centres.sort((a, b) => prio(a) - prio(b))
    const rand = rng(9120)
    for (const c of centres) {
      const ws = RECIPES.map((rc) => rc.w(c.r, c.off))
      const tot = ws.reduce((a, b) => a + b, 0)
      let t = rand() * tot, k = 0
      while (k < ws.length - 1 && t > ws[k]) t -= ws[k++]
      RECIPES[k].make(c.x, c.z, rand)
    }
  }
  // drifts of small sweets: heaped along the river banks and round the landmarks' feet, thin elsewhere
  {
    const SKIRTS: [number, number, number, number][] = [
      [CUPCAKE.x, CUPCAKE.z, 30, 44], [GROTTO.x, GROTTO.z, 21, 32], [VILLAGE.x, VILLAGE.z, 27, 35], [GROVE.x, GROVE.z, 18, 26],
      [POND.x, POND.z, 13, 20], [COOKIES_SITE.x, COOKIES_SITE.z, 19, 27], [CONES.x, CONES.z, 22, 30], [MACARONS.x, MACARONS.z, 16, 23],
      [DANCE.x, DANCE.z, 8, 15], [MINTFIELD.x, MINTFIELD.z, 16, 23], [CUPCAKES.x, CUPCAKES.z, 9, 15], [GUMBALL.x, GUMBALL.z, 7, 13],
    ]
    const mask = (x: number, z: number) => {
      let m = 0.1
      if (riverAt(x, z)) {
        const e = RQ.d - RQ.w
        if (e > 2.5 && e < 14) m = Math.max(m, 1 - Math.abs(e - 6.5) / 8)
      }
      for (const [lx, lz, r0, r1] of SKIRTS) {
        const d = Math.hypot(x - lx, z - lz)
        if (d > r0 && d < r1) return 0.95
      }
      return m
    }
    const rand = rng(9201)
    const fill = scatterWedge(HOUR, 9200, 520, { r0: 106, r1: 551, edge: 0.97, spacing: 2.6, filter: (x, z) => free(x, z, 0), density: mask })
    for (const p of fill) {
      const f = p.t
      if (f < 0.28) kiss(p.x, p.z, rand)
      else if (f < 0.48) shroom(p.x, p.z, rand)
      else if (f < 0.64) pebble(p.x, p.z, rand)
      else if (f < 0.76) flower(p.x, p.z, rand)
      else if (f < 0.86) corn(p.x, p.z, rand)
      else if (f < 0.93) gum(p.x, p.z, rand)
      else smallCane(p.x, p.z, rand)
    }
  }
  // no bare patches: any 15 m cell of open ground (on the coverage map's grid) holding fewer than four things gets a
  // little cluster
  {
    const a = sectorAngle(HOUR)
    const ux = Math.sin(a), uz = -Math.cos(a), vx = Math.cos(a), vz = Math.sin(a)
    const CW = 15, COLS = 20, HALF = (COLS * CW) / 2, ROWS = Math.ceil((SECTOR_OUTER - SECTOR_INNER) / CW)
    const count = new Uint16Array(ROWS * COLS)
    const mark = (it: { x: number; z: number }) => {
      const row = Math.floor((it.x * ux + it.z * uz - SECTOR_INNER) / CW), col = Math.floor((it.x * vx + it.z * vz + HALF) / CW)
      if (row >= 0 && row < ROWS && col >= 0 && col < COLS) count[row * COLS + col]++
    }
    for (const list of Object.values(items)) list.forEach(mark)
    for (const list of [stones, cottages.A, cottages.B, tiles, caneFence, lamps, waferFences]) list.forEach(mark)
    const rand = rng(9301)
    for (let row = 0; row < ROWS; row++)
      for (let col = 0; col < COLS; col++) {
        const u = SECTOR_INNER + (row + 0.5) * CW, v = -HALF + (col + 0.5) * CW
        if (count[row * COLS + col] >= 4 || Math.abs(Math.atan2(v, u)) >= 15 * DEG || Math.hypot(u, v) > SECTOR_OUTER) continue
        for (let k = 0, n = 0; k < 60 && n < 8; k++) {
          const uu = u + (rand() - 0.5) * CW * 0.9, vv = v + (rand() - 0.5) * CW * 0.9
          const x = uu * ux + vv * vx, z = uu * uz + vv * vz
          if (!free(x, z, 0.2)) continue
          if (n === 0) shrub(x, z, rand)
          else if (n < 3) gum(x, z, rand)
          else if (n < 5) kiss(x, z, rand)
          else if (n < 7) flower(x, z, rand)
          else shroom(x, z, rand)
          n++
        }
      }
  }

  // ---- backdrop giants on the hills (their footprints kept inside the wedge) --------------------------------------------------
  {
    const pts = scatterWedge(HOUR, 8601, 170, { r0: 602, r1: 850, edge: 1.0, spacing: 16, ignoreBlocked: true, filter: (x, z) => !(riverAt(x, z) && RQ.d < RQ.w + 26) })
    const inside = (x: number, z: number, foot: number) => (Math.abs(offOf(x, z)) - 15 * DEG) * Math.hypot(x, z) + foot < 0
    let nC = 0, nL = 0, nG = 0, nK = 0, nX = 0
    for (const p of pts) {
      const y = groundHeight(p.x, p.z)
      const t = p.t
      if (t < 0.36 && nC < 60) {
        const s = 14 + p.u * 18
        if (!inside(p.x, p.z, 0.25 * s)) continue
        add('giantCanes', { x: p.x, y: y - 1, z: p.z, s, ry: p.u * 6.28, color: pick(PAL.cane, p.u) })
        nC++
      } else if (t < 0.5 && nL < 18) {
        const s = 3.5 + p.u * 3
        if (!inside(p.x, p.z, 1.0 * s)) continue
        add('giantLollies', { x: p.x, y: y - 1, z: p.z, s, ry: yawToTree(p.x, p.z) + Math.PI / 2 + (p.u - 0.5), color: pick(PAL.lolly, p.u) })
        nL++
      } else if (t < 0.7 && nG < 26) {
        const s = 9 + p.u * 14
        if (!inside(p.x, p.z, 0.5 * s)) continue
        add('giantGumdrops', { x: p.x, y: y - 1.5, z: p.z, s, ry: p.u * 6.28, color: pick(PAL.gum, p.u) })
        nG++
      } else if (t < 0.8 && nK < 7) {
        const s = 9 + p.u * 7
        if (!inside(p.x, p.z, 0.93 * s)) continue
        add('giantCupcakes', { x: p.x, y: y - 2, z: p.z, s, ry: p.u * 6.28, color: pick(PAL.frosting, p.u) })
        nK++
      } else if (nX < 14) {
        const s = 5 + p.u * 6
        if (!inside(p.x, p.z, 0.78 * s)) continue
        add('giantCrystals', { x: p.x, y: y - 1, z: p.z, s, ry: p.u * 6.28, color: pick(p.off > 0 ? PAL.crystalIce : PAL.crystalPink, p.u) })
        nX++
      }
    }
    // ice-cream-cone and cotton-candy trees on the near hills (past the walls: no colliders needed)
    const near = scatterWedge(HOUR, 8602, 22, { r0: 604, r1: 660, edge: 0.95, spacing: 12, ignoreBlocked: true, filter: (x, z) => !(riverAt(x, z) && RQ.d < RQ.w + 18) && Math.hypot(x - POOL.x, z - POOL.z) > 30 })
    for (const p of near) {
      if (p.t < 0.55) add('coneTrees', { x: p.x, y: groundHeight(p.x, p.z) - 0.3, z: p.z, s: 1.6 + p.u * 1.4, ry: p.u * 6.28, color: pick(PAL.scoop, p.u) })
      else add('cottonTrees', { x: p.x, y: groundHeight(p.x, p.z) - 0.2, z: p.z, s: 1.2 + p.u * 0.6, ry: p.u * 6.28, color: pick(PAL.cotton, p.u) })
    }
  }

  // ---- critters ---------------------------------------------------------------------------------------------------------------
  const critters: Critters = {
    mice: [
      { cx: vc.x, cz: vc.z, r: 6.5, n: 5, speed: 0.9 },
      { cx: POND.x, cz: POND.z, r: 5.5, n: 4, speed: -0.7 },
      { cx: tea.x, cz: tea.z, r: 3.2, n: 2, speed: 1.3 },
      { cx: fire.x, cz: fire.z, r: 6.5, n: 3, speed: -1.1 },
    ],
    flies: [
      { x: grove.x, z: grove.z, y: groundHeight(grove.x, grove.z) + 2.2, r: 12, n: 9 },
      { x: CUPCAKES.x, z: CUPCAKES.z, y: groundHeight(CUPCAKES.x, CUPCAKES.z) + 1.8, r: 8, n: 6 },
      { x: CONES.x, z: CONES.z, y: groundHeight(CONES.x, CONES.z) + 3, r: 14, n: 6 },
      { x: MACARONS.x, z: MACARONS.z, y: groundHeight(MACARONS.x, MACARONS.z) + 2, r: 10, n: 5 },
      { x: vc.x, z: vc.z, y: groundHeight(vc.x, vc.z) + 1.6, r: 12, n: 5 },
    ],
    perches,
    flocks: [
      { x: cup.x, z: cup.z, y: cupcake.y + 42, r: 36, n: 9, speed: 0.22 },
      { x: vc.x, z: vc.z, y: groundHeight(vc.x, vc.z) + 30, r: 26, n: 6, speed: -0.28 },
    ],
    smoke,
    mist,
    pinwheels,
    fire: { x: fire.x, y: fire.y + 0.1, z: fire.z },
  }
  // the gingerbread-cookie robin and a songbird on the village fence
  for (const k of [3, 11]) {
    const f = caneFence[k]
    if (f) critters.perches.push({ x: f.x, y: f.y + 0.62, z: f.z, ry: (f.ry ?? 0) + Math.PI / 2, color: k === 3 ? '#c8813f' : '#ff9fc0' })
  }

  // ---- T Bakery 1: colliders for the sweets placed without one, after the budget-bound placing (so no prop changes size) -----
  {
    const e = new THREE.Euler(), n = new THREE.Vector3(), u = new THREE.Vector3()
    /** May a collider reaching `rad` from (x, z) go here: clear of the caramel, the rail and the world's edge. */
    const room = (x: number, z: number, rad: number) => spokeLat(x, z) > 2.3 + rad && !railBlocked(x, z, rad) && Math.hypot(x, z) + rad <= 592
    /**
     * Upright sweets, fitted to the drawn props (prop units, from the foot): `steps` [up to height, radius] is the widest
     * cylinder that stays inside the sweet up to each height, `fill` the height its collider reaches unless it must go
     * higher. It goes up to minTop where the sweet is tall enough (so it can't be stepped onto), narrowing to stay inside:
     * a small cupcake's is a slim post up its frosting, as one wide enough to block would stick out of it, and one stopping
     * short of minTop gets walked onto. Never short of the drawn top by more than it must be, and never a ball (the player
     * climbs a round top). With a `body`, a wide foot up to that height and a slim post above it (marshmallow piles: the
     * bottom layer, a low step, then the top one, which blocks: a body near step height would let a player step up and
     * over a short post). From `base` up where the sweet narrows to its foot (truffles). Macarons inside the narrow waists
     * where the four are stacked. Canes at the flat sides of their six-sided stick (Q2's 0.075 is its corners) up to the
     * crook. Only props drawn 0.8 m or more over the floor (the drawn ground) at their foot.
     */
    const ROUND: Record<string, { drawn: number; fill: number; steps: readonly (readonly [number, number])[]; body?: number; base?: number }> = {
      cupcakes: { drawn: 2.31, fill: 1.33, steps: [[1.33, 0.58], [1.37, 0.55], [1.53, 0.45], [1.57, 0.4], [1.61, 0.35], [1.65, 0.27], [1.77, 0.19], [1.81, 0.13], [1.85, 0.09], [2.11, 0.07]] },
      macarons: { drawn: 1.8, fill: 1.7, steps: [[1.75, 0.22]] },
      mints: { drawn: 1.02, fill: 0.84, steps: [[0.84, 0.69], [0.88, 0.62], [0.9, 0.57], [0.92, 0.53], [0.96, 0.4], [1.01, 0.38]] },
      crystals: { drawn: 1.84, fill: 1.24, steps: [[1.24, 0.22], [1.32, 0.19], [1.4, 0.16], [1.48, 0.13], [1.56, 0.1], [1.64, 0.07]] },
      marshmallows: { drawn: 1.13, fill: 1.0, body: 0.48, steps: [[0.48, 0.38], [1.04, 0.17]] },
      truffles: { drawn: 1.0, fill: 0.8, base: 0.17, steps: [[0.8, 0.4], [0.88, 0.29]] },
      donuts: { drawn: 0.7, fill: 0.62, steps: [[0.62, 0.9]] },
      canes: { drawn: 1.31, fill: 1.0, steps: [[1.03, 0.065], [1.07, 0.055]] },
    }
    const radiusAt = (steps: readonly (readonly [number, number])[], t: number) => steps.find(([h]) => t <= h + 1e-6)?.[1] ?? 0
    for (const [fam, f] of Object.entries(ROUND))
      for (const it of items[fam] ?? []) {
        const s = it.s ?? 1, g = floor(it.x, it.z)
        if (solid.has(it) || it.y + f.drawn * s - g < 0.8) continue
        const foot = radiusAt(f.steps, f.body ?? f.fill)
        if (!room(it.x, it.z, foot * s)) continue
        const t = Math.min(f.steps[f.steps.length - 1][0], Math.max(f.fill, (minTop(it.x, it.z, foot * s) - it.y) / s))
        const r = radiusAt(f.steps, t), b = (f.base ?? 0) * s
        if (f.body === undefined) cyl(it.x, it.y + b, it.z, r * s, t * s - b)
        else {
          cyl(it.x, it.y + b, it.z, foot * s, f.body * s - b)
          if (t > f.body + 0.02) cyl(it.x, it.y + f.body * s, it.z, r * s, (t - f.body) * s)
        }
      }
    // gingerbread figures (gingerShape: ±0.13 thick, legs parting below 0.42, body and arms 0.3 to 0.7 wide up to the
    // shoulders at 1.13, neck 0.13 wide at 1.2, head a circle of 0.27 round 1.44): a box up the figure's middle (it may
    // lean) from the hips to the shoulders, and where it must reach higher (so it can't be stepped over) one in the head,
    // above the neck (too short a gap for a player to pass). Each thinner the more the figure leans, so its ends stay
    // inside it.
    const gingerBoxes = (x: number, y: number, z: number, s: number, up: THREE.Vector3, yaw: number, t: number): Shape[] => {
      const uy = Math.max(0.5, up.y), across = Math.abs(up.x * Math.cos(yaw) - up.z * Math.sin(yaw)) / uy, through = Math.abs(up.x * Math.sin(yaw) + up.z * Math.cos(yaw)) / uy
      const part = (lo: number, hi: number, w: number): Shape => {
        const hy = ((hi - lo) * s * uy) / 2, k = ((hi + lo) / 2) * s
        return { kind: 'box', x: x + up.x * k, y: y + up.y * k, z: z + up.z * k, hx: Math.max(0.04 * s, w * s - hy * across), hy, hz: Math.max(0.04 * s, 0.12 * s - hy * through), ry: yaw }
      }
      const head = Math.max(t, 1.34), w = Math.min(0.2, Math.sqrt(Math.max(0, 0.27 * 0.27 - Math.max(0, head - 1.44) ** 2)))
      return t > 1.15 ? [part(0.45, 1.13, 0.29), part(1.26, head, w)] : [part(0.45, t, 0.29)]
    }
    for (const it of items.gingers ?? []) {
      if (solid.has(it)) continue
      const s = it.s ?? 1, g = floor(it.x, it.z)
      e.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
      u.set(0, 1, 0).applyEuler(e)
      n.set(0, 0, 1).applyEuler(e)
      const uy = Math.max(0.5, u.y)
      if (it.y + 1.75 * s * uy - g < 0.8 || !room(it.x, it.z, 0.3 * s)) continue
      shapes.push(...gingerBoxes(it.x, it.y, it.z, s, u, Math.atan2(n.x, n.z), Math.min(1.68, Math.max(1.13, (minTop(it.x, it.z, 0.3 * s) - it.y) / (s * uy)))))
    }
    // mint discs on their edge: a box inside the disc (the big ones keep theirs)
    for (const it of items.mintDiscs ?? []) {
      const s = it.s ?? 1, cy = it.y + 0.86 * s
      if (solid.has(it) || cy + s - floor(it.x, it.z) < 0.8 || !room(it.x, it.z, s)) continue
      shapes.push(...discBoxes(it.x, cy, it.z, n.set(Math.sin(it.ry ?? 0), 0, Math.cos(it.ry ?? 0)), 0.95 * s, 0.15 * s, surface(it.x, it.z), minTop(it.x, it.z, 0.6 * s), false))
    }
    // cookies: the big ones' other bands; the rest get theirs whole
    for (const [fam, bitten] of [['cookies', false], ['cookieBitten', true]] as const)
      for (const it of items[fam] ?? []) {
        const s = it.s ?? 1, { boxes, drawn, g } = cookieBoxes(it, s, bitten)
        if (solid.has(it)) shapes.push(...boxes.slice(1))
        else if (drawn - g >= 0.8 && room(it.x, it.z, s)) shapes.push(...boxes)
      }
    shapes.push(...late)
  }

  return {
    items,
    shapes,
    ramps,
    arch,
    cupcake,
    grotto,
    gumball,
    falls,
    bridge: { ...bridge, ...BR },
    bridge2: { ...bridge2, len: 2 * q2.w + 7, width: 3.4, rise: 0.9 },
    stones,
    cottages,
    construction,
    tiles,
    caneFence,
    gate,
    tea,
    snowman,
    fire,
    chocBar,
    sled,
    bigCookie,
    lamps,
    waferFences,
    critters,
  }
}

export type Layout = ReturnType<typeof makeLayout>
export { bxz }
