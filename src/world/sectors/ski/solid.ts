/**
 * Colliders that come with a prop type wherever it is placed: every instance of these keys in the sector's
 * bags gets its shapes, so a ski rack or a snow fort stops you whether it sits in a district bake or not.
 */
import * as THREE from 'three'
import { groundHeight } from '../../shape'
import { railBlocked } from '../../rail/route'
import type { Item, Shape } from '../scatter'
import type { Bag } from './bag'
import { fenceWall, type SkiShape, slab, type TiltBox } from './colliders'
import { KICKER, kickerProfile } from './kickers'
import { frameAt } from './layout'
import type { V3 } from './parts'

const _e = new THREE.Euler()
const _q = new THREE.Quaternion()
const _ql = new THREE.Quaternion()
const _v = new THREE.Vector3()

/** An upright box of the prop: centre (lx, ly, lz) in the item's own frame, half sizes hx, hy, hz (all scaled by s). */
function box(it: Item, s: number, ry: number, lx: number, ly: number, lz: number, hx: number, hy: number, hz: number): Shape {
  const [x, z] = frameAt(it.x, it.z, ry)(lx * s, lz * s)
  return { kind: 'box', x, y: it.y + ly * s, z, hx: hx * s, hy: hy * s, hz: hz * s, ry }
}

/** A post standing on the item: radius r, h tall. */
const post = (it: Item, s: number, r: number, h: number): Shape => ({ kind: 'cyl', x: it.x, y: it.y + (h / 2) * s, z: it.z, r: r * s, hh: (h / 2) * s })

/** A box of the prop (centre c and half sizes h in its own frame, turned there by e) placed with the item's tilt. */
export function tilted(it: Item, s: number, c: V3, h: V3, e: V3 = [0, 0, 0]): TiltBox {
  _q.setFromEuler(_e.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0))
  _v.set(c[0] * s, c[1] * s, c[2] * s).applyQuaternion(_q)
  _q.multiply(_ql.setFromEuler(_e.set(e[0], e[1], e[2])))
  return { kind: 'tbox', x: it.x + _v.x, y: it.y + _v.y, z: it.z + _v.z, hx: h[0] * s, hy: h[1] * s, hz: h[2] * s, q: [_q.x, _q.y, _q.z, _q.w] }
}

/**
 * A park kicker (kickers.ts) from its item (base y, heading ry): the ramp in two chords, the table and the landing,
 * `hw` either side of `u` across it. In the rideable body (u 0, hw 3) you can walk up and off it like the riders do,
 * and skis ride its surface instead (surface.ts). As thin solid walls down its sides (u ±2.9) they stop a skier coming
 * at it from the side, who would otherwise be lifted up to 1.6 m onto it at once; their tops are the ramp's chords (at
 * most 0.12 m over its curve), so the hip's ball (0.5 m over the skis) never touches them from on top.
 */
function parkKicker(it: Item, u: number, hw: number): SkiShape[] {
  const K = KICKER, ry = it.ry ?? 0
  const f = frameAt(it.x, it.z, ry)
  const at = (z: number, h: number): V3 => {
    const [x, zz] = f(u, z)
    return [x, it.y + h, zz]
  }
  const mid = (K.start + K.lipZ) / 2
  const [tx, tz] = f(u, (K.lipZ + K.tableEnd) / 2)
  return [
    slab(at(K.start - 0.2, 0), at(mid, kickerProfile(mid)), hw, 0.7),
    slab(at(mid, kickerProfile(mid)), at(K.lipZ, K.lip), hw, 1.9),
    { kind: 'box', x: tx, y: it.y + (K.lip - 0.1) / 2, z: tz, hx: hw, hy: (K.lip + 0.1) / 2, hz: (K.tableEnd - K.lipZ) / 2, ry },
    slab(at(K.tableEnd, K.lip), at(K.end + 0.2, -0.05), hw, 1.9),
  ]
}
const KICKER_WALL = { u: KICKER.half - 0.1, hw: 0.1 }

/** The hand-built kicker's snow (park.ts handKickerProp): its top at z (-1.6 to 1.6) along it. */
const kickTop = (z: number) => 0.15 + 1.05 * ((z + 1.6) / 3.2) ** 2

const RULES: Record<string, (it: Item, s: number, ry: number) => SkiShape[]> = {
  skirack: (it, s, ry) => [{ kind: 'box', x: it.x, y: it.y + 0.55 * s, z: it.z, hx: 1.62 * s, hy: 0.58 * s, hz: 0.2, ry }],
  mapboard: (it, _s, ry) => [{ kind: 'box', x: it.x, y: it.y + 1.3, z: it.z, hx: 1.1, hy: 1.3, hz: 0.25, ry }],
  snowmobile: (it, _s, ry) => [{ kind: 'box', x: it.x, y: it.y + 0.6, z: it.z, hx: 0.55, hy: 0.6, hz: 1.45, ry }],
  cannon: (it) => [{ kind: 'cyl', x: it.x, y: it.y + 1.72, z: it.z, r: 0.45, hh: 1.7 }],
  // the fort's curved wall (radius 3.2 about a point 3.2 m behind it) as two chords
  fort: (it, _s, ry) => {
    const f = frameAt(it.x, it.z, ry)
    const pt = (a: number) => f(Math.sin(a) * 3.2, Math.cos(a) * 3.2 - 3.2)
    const [a, m, c] = [pt(-0.86), pt(0.06), pt(0.98)]
    return [fenceWall(a[0], a[1], m[0], m[1], groundHeight, 1.3, 0.28), fenceWall(m[0], m[1], c[0], c[1], groundHeight, 1.3, 0.28)]
  },
  // the seat down to the snow (a step up), and the back leaning over it
  bench: (it, s, ry) => [box(it, s, ry, 0, 0.245, 0, 0.86, 0.245, 0.2), tilted(it, s, [0, 0.72, -0.2], [0.86, 0.17, 0.035], [-0.12, 0, 0])],
  // the table up to its 0.79 m top, inside the tabletop (half-depth 0.425); the 0.48 m benches pass through
  picnic: (it, s, ry) => [box(it, s, ry, 0, 0.395, 0, 0.95, 0.395, 0.38)],
  // posts just inside their six-sided meshes
  lamp: (it, s) => [post(it, s, 0.05, 3.5)],
  signpost: (it, s) => [post(it, s, 0.075, 2.6)],
  // the hydrant's body; its thin orange marker pole is left like the other markers
  hydrant: (it, s) => [post(it, s, 0.1, 1.16)],
  // the board itself, not the open gap under it between the legs
  distboard: (it, s, ry) => [box(it, s, ry, 0, 0.86, 0, 0.62, 0.31, 0.05)],
  // a snowboard stood in the snow
  board: (it, s) => [tilted(it, s, [0, 0.6, 0], [0.12, 0.62, 0.04])],
  // the rescue sled stood on end, leaning back
  akja: (it, s) => [tilted(it, s, [0, 0.9, 0], [0.33, 0.054, 0.9], [1.2, 0, 0])],
  // the log stack, and the roof over it at head height
  woodpile: (it, s, ry) => [box(it, s, ry, -0.03, 0.5, 0, 1.14, 0.5, 0.42), tilted(it, s, [0, 1.675, 0], [1.52, 0.09, 0.64], [0.25, 0, 0])],
  // a park kicker's side walls (its ramp, table and landing are rideable: rideColliders)
  kicker: (it) => [...parkKicker(it, -KICKER_WALL.u, KICKER_WALL.hw), ...parkKicker(it, KICKER_WALL.u, KICKER_WALL.hw)],
}

/** Prop types whose shapes leave the rail's keep-out clear (the older rules above predate it). */
const OFF_RAIL = new Set(['bench', 'picnic', 'lamp', 'signpost', 'hydrant', 'distboard', 'board', 'akja', 'woodpile', 'kicker'])
const reach = (sh: SkiShape) => (sh.kind === 'ball' || sh.kind === 'cyl' ? sh.r : sh.kind === 'box' ? Math.hypot(sh.hx, sh.hz) : Math.max(sh.hx, sh.hy, sh.hz))

export function itemColliders(bags: Bag[]): SkiShape[] {
  const out: SkiShape[] = []
  for (const bag of bags)
    for (const [key, items] of bag) {
      const rule = RULES[key]
      if (rule)
        for (const it of items)
          for (const sh of rule(it, it.s ?? 1, it.ry ?? 0)) if (!OFF_RAIL.has(key) || !railBlocked(sh.x, sh.z, reach(sh))) out.push(sh)
    }
  return out
}

/**
 * The hand kicker: the ramp as three slabs just under its curved top (the last stops short of the lip so it cannot
 * jut past it), a block under them and a taller one filling the lip.
 */
function kicker(it: Item, s: number): SkiShape[] {
  const out: SkiShape[] = []
  const zs = [-1.6, -0.4, 0.6, 1.45]
  for (let i = 0; i < 3; i++) {
    const z0 = zs[i], z1 = zs[i + 1], y0 = kickTop(z0) - 0.08, y1 = kickTop(z1) - 0.08
    const th = Math.atan2(y1 - y0, z1 - z0)
    const hw = 1.2 * (0.8 + 0.2 * ((z0 + 1.6) / 3.2))
    out.push(tilted(it, s, [0, (y0 + y1) / 2 - 0.15 * Math.cos(th), (z0 + z1) / 2 + 0.15 * Math.sin(th)], [hw, 0.15, Math.hypot(z1 - z0, y1 - y0) / 2], [-th, 0, 0]))
  }
  out.push(tilted(it, s, [0, 0.37, 1.25], [1.1, 0.37, 0.25]), tilted(it, s, [0, 0.515, 1.5], [1.1, 0.515, 0.08]))
  return out
}

/**
 * The park's rideable things, for the sector's body of 'rideable' colliders: the rails' bars, the hand kicker and the
 * jump line's kickers (their shapes, like the props', leave the rail's keep-out clear).
 */
export function rideColliders(bags: Bag[]): SkiShape[] {
  const out: SkiShape[] = []
  for (const bag of bags) {
    for (const it of bag.get('rail') ?? []) out.push(box(it, it.s ?? 1, it.ry ?? 0, 0, 0.95, 0, 0.06, 0.06, 3))
    for (const it of bag.get('handkicker') ?? []) for (const sh of kicker(it, it.s ?? 1)) if (!railBlocked(sh.x, sh.z, reach(sh))) out.push(sh)
    for (const it of bag.get('kicker') ?? []) for (const sh of parkKicker(it, 0, KICKER.half)) if (!railBlocked(sh.x, sh.z, reach(sh))) out.push(sh)
  }
  return out
}
