/**
 * Prop families for the mill sector: every one is built once and drawn many times (PropInstances). Local frame:
 * y = 0 is where the prop meets the ground; linear things (hedges, walls, fences, gates) run along local +X.
 */
import * as THREE from 'three'
import { Asm, vgrad, type Col, type ColorFn } from './asm'
import type { Prop } from '../scatter'

export const PAL = {
  snow: '#f6f4ef',
  straw: '#d8b36a',
  stubble: '#c49a55',
  earth: '#7a5a44',
  hedge: '#3c5a3a',
  hedgeDark: '#2e4a30',
  stone: '#8c8a86',
  red: '#a33b2f',
  wood: '#8a6440',
  woodDark: '#5e4430',
  ice: '#a8cfdc',
  willow: '#b6b26a',
  bark: '#4d3d32',
  barkLight: '#6b5848',
  wool: '#ece4d2',
  black: '#24232a',
  iron: '#4a4c52',
}

const PI = Math.PI

/** Bark colour: darker at the base, a touch lighter and warmer up the limbs. */
const barkFn = (lo: Col, hi: Col, y1: number): ColorFn => {
  const a = new THREE.Color(lo), b = new THREE.Color(hi)
  return (p, _n, out) => {
    out.copy(a).lerp(b, Math.min(1, Math.max(0, p.y / y1)))
  }
}

// ---------------------------------------------------------------------------------------------------------
// Boundaries

/** A hedgerow segment ~3.4 m long on a low snowy bank: bushy dark-green lumps, snow settles on top. */
export function hedge(seed: number, far = false): Prop {
  const a = new Asm(seed)
  a.blob(3.9, 0.55, 1.9, '#e9e7e2', { pos: [0, 0.05, 0], detail: 1, rough: 0.05 })
  const n = far ? 2 : 3
  for (let i = 0; i < n; i++) {
    const x = -1.25 + (i * 2.5) / (n - 1) + a.r(-0.2, 0.2)
    const h = a.r(1.4, 1.85)
    a.blob(a.r(1.6, 2.1), h, a.r(1.15, 1.45), i % 2 ? PAL.hedge : PAL.hedgeDark, { pos: [x, 0.25 + h * 0.42, a.r(-0.12, 0.12)], detail: far ? 0 : 1, rough: 0.16, jitter: 0.12 })
  }
  if (!far) {
    // a few rose-hips and a sprig of holly berries
    for (let i = 0; i < 3; i++) a.ball(0.13, 0.13, 0.13, '#b3262a', { pos: [a.r(-1.4, 1.4), a.r(0.7, 1.3), (i % 2 ? 1 : -1) * 0.62], w: 5, h: 3 })
  }
  return a.prop()
}

/** A dry-stone wall segment 2.8 m long, ~1.05 m high, battered sides and a row of upright coping stones. */
export function wall(seed: number): Prop {
  const a = new Asm(seed)
  const greys = ['#8c8a86', '#7d7a74', '#9a968e', '#86817a', '#a09c94']
  const pick = () => greys[Math.floor(a.r(0, greys.length))]
  // two courses of irregular blocks, narrowing upward
  let x = -1.4
  while (x < 1.35) {
    const w = a.r(0.55, 0.85)
    a.box(Math.min(w, 1.4 - x), a.r(0.36, 0.44), 0.74, pick(), { pos: [x + w / 2, 0, a.r(-0.03, 0.03)], rot: [0, a.r(-0.05, 0.05), a.r(-0.03, 0.03)], jitter: 0.08 })
    x += w
  }
  x = -1.4 + a.r(0.1, 0.3)
  a.box(0.3, 0.38, 0.64, pick(), { pos: [-1.25, 0.4, 0] })
  while (x < 1.3) {
    const w = a.r(0.45, 0.75)
    a.box(Math.min(w, 1.4 - x), a.r(0.32, 0.38), 0.62, pick(), { pos: [x + w / 2, 0.4, a.r(-0.03, 0.03)], rot: [0, a.r(-0.06, 0.06), a.r(-0.04, 0.04)], jitter: 0.08 })
    x += w
  }
  // coping: a continuous jagged 'cock and hen' row of stones on edge, leaning alternately
  for (let i = 0; i < 16; i++) {
    const lean = (i % 2 ? 0.25 : -0.25) + a.r(-0.06, 0.06)
    a.box(a.r(0.12, 0.2), a.r(0.2, 0.32), a.r(0.42, 0.5), pick(), { pos: [-1.31 + i * 0.175, 0.72, a.r(-0.02, 0.02)], rot: [0, a.r(-0.08, 0.08), lean], jitter: 0.1 })
  }
  return a.prop()
}

/** A post-and-rail fence bay 2.5 m long: one snow-capped post at x = −1.25 and two rails. */
export function fence(seed: number): Prop {
  const a = new Asm(seed)
  a.cyl(0.09, 0.11, 1.35, 6, PAL.woodDark, { pos: [-1.25, -0.1, 0], jitter: 0.1 })
  a.ball(0.24, 0.12, 0.24, PAL.snow, { pos: [-1.25, 1.27, 0], w: 6, h: 3 })
  for (const y of [0.5, 0.98]) a.cbox(2.55, 0.11, 0.07, PAL.wood, { pos: [0, y + a.r(-0.03, 0.03), 0.09], rot: [0, 0, a.r(-0.025, 0.025)], jitter: 0.1 })
  return a.prop()
}

/** A five-bar field gate between two heavy posts (3.6 m wide), slightly ajar. */
export function gate(seed: number): Prop {
  const a = new Asm(seed)
  for (const x of [-1.85, 1.85]) {
    a.box(0.24, 1.55, 0.24, PAL.woodDark, { pos: [x, -0.15, 0] })
    a.ball(0.34, 0.16, 0.34, PAL.snow, { pos: [x, 1.42, 0], w: 6, h: 3 })
  }
  a.at([-1.72, 0, 0], -0.32, () => {
    for (let i = 0; i < 5; i++) a.cbox(3.3, 0.09, 0.06, '#b08a5c', { pos: [1.65, 0.28 + i * 0.22, 0] })
    a.cbox(0.1, 1.1, 0.07, '#b08a5c', { pos: [0.08, 0.72, 0] })
    a.cbox(0.1, 1.1, 0.07, '#b08a5c', { pos: [3.25, 0.72, 0] })
    a.beam([0.1, 0.3, 0.03], [3.2, 1.15, 0.03], 0.08, '#a07a50')
  })
  return a.prop()
}

/** A wooden stile: two steps over a low wall gap, with a hand post. */
export function stile(seed: number): Prop {
  const a = new Asm(seed)
  for (const z of [-0.55, 0.55]) a.box(0.9, 0.12, 0.3, PAL.wood, { pos: [0, 0.38, z] })
  a.box(0.9, 0.12, 0.3, PAL.wood, { pos: [0, 0.78, 0] })
  for (const x of [-0.42, 0.42]) a.box(0.1, 0.9, 1.4, PAL.woodDark, { pos: [x, 0, 0] })
  a.box(0.12, 1.5, 0.12, PAL.woodDark, { pos: [0.5, 0, 0] })
  return a.prop()
}

/** Wattle hurdle panel (2 m) for sheep pens. */
export function hurdle(seed: number): Prop {
  const a = new Asm(seed)
  for (const x of [-0.95, 0.95]) a.cyl(0.05, 0.06, 1.1, 5, PAL.woodDark, { pos: [x, -0.1, 0] })
  for (let i = 0; i < 6; i++) a.cbox(1.95, 0.1, 0.07, i % 2 ? '#8c6e48' : '#7a5d3c', { pos: [0, 0.22 + i * 0.13, (i % 2 ? 1 : -1) * 0.02] })
  return a.prop()
}

// ---------------------------------------------------------------------------------------------------------
// Trees

/** A broad bare oak (~11 m): gnarled trunk, heavy limbs, twiggy ends; some keep a few rusty leaves. */
export function oak(seed: number, leaves: boolean): Prop {
  const a = new Asm(seed)
  const bark = barkFn(PAL.bark, PAL.barkLight, 9)
  a.limb([0, -0.4, 0], [0.2, 3.4, 0.1], 0.85, 0.6, 8, bark)
  a.ball(1.9, 0.7, 1.9, PAL.bark, { pos: [0, 0.05, 0], w: 8, h: 4 }) // root flare
  const top: [number, number, number] = [0.2, 3.4, 0.1]
  const limbs = 5
  for (let i = 0; i < limbs; i++) {
    const ang = (i / limbs) * PI * 2 + a.r(-0.3, 0.3)
    const out = a.r(3.2, 4.6), up = a.r(2.2, 3.6)
    const mid: [number, number, number] = [top[0] + Math.cos(ang) * out * 0.55, top[1] + up * 0.6, top[2] + Math.sin(ang) * out * 0.55]
    const end: [number, number, number] = [top[0] + Math.cos(ang) * out, top[1] + up + a.r(0.5, 1.6), top[2] + Math.sin(ang) * out]
    a.limb(top, mid, 0.42, 0.3, 6, bark)
    a.limb(mid, end, 0.3, 0.13, 5, bark)
    for (let k = 0; k < 3; k++) {
      const b2 = ang + a.r(-0.9, 0.9)
      const s: [number, number, number] = k === 0 ? mid : end
      const e2: [number, number, number] = [s[0] + Math.cos(b2) * a.r(1.4, 2.6), s[1] + a.r(0.8, 2.0), s[2] + Math.sin(b2) * a.r(1.4, 2.6)]
      a.limb(s, e2, k === 0 ? 0.18 : 0.12, 0.05, 4, bark)
      // the twig forks into finer twigs; clinging leaves gather in small clusters along it, not on its tip
      for (const db of [-0.5, 0.45]) a.limb(e2, [e2[0] + Math.cos(b2 + db) * 0.75, e2[1] + a.r(0.4, 0.8), e2[2] + Math.sin(b2 + db) * 0.75], 0.045, 0.012, 3, bark)
      if (leaves && a.rand() < 0.65)
        for (const f of [0.5, 0.82]) {
          const q: [number, number, number] = [s[0] + (e2[0] - s[0]) * f, s[1] + (e2[1] - s[1]) * f - 0.12, s[2] + (e2[2] - s[2]) * f]
          a.blob(a.r(0.42, 0.62), a.r(0.28, 0.4), a.r(0.42, 0.62), a.rand() < 0.5 ? '#7a4422' : '#8c552a', { pos: q, detail: 0, rough: 0.2, jitter: 0.1 })
        }
    }
  }
  if (!leaves) {
    // ivy up the trunk and a ball of mistletoe in the crown
    a.blob(1.2, 2.2, 1.2, '#36543a', { pos: [0.15, 1.6, 0.35], detail: 0, rough: 0.12 })
    a.ball(0.9, 0.8, 0.9, '#6d8a4a', { pos: [top[0] + 1.6, top[1] + 2.6, top[2] - 0.8], w: 6, h: 4 })
  }
  return a.prop()
}

/** A gnarled little apple tree (~4.5 m) with a few red apples clinging on. */
export function apple(seed: number): Prop {
  const a = new Asm(seed)
  const bark = barkFn('#5a4636', '#7a6450', 4)
  const lean = a.r(-0.25, 0.25)
  const top: [number, number, number] = [lean, 1.5, a.r(-0.2, 0.2)]
  a.limb([0, -0.2, 0], top, 0.26, 0.2, 7, bark)
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * PI * 2 + a.r(-0.4, 0.4)
    const mid: [number, number, number] = [top[0] + Math.cos(ang) * 1.1, top[1] + a.r(0.7, 1.1), top[2] + Math.sin(ang) * 1.1]
    const end: [number, number, number] = [mid[0] + Math.cos(ang + a.r(-0.5, 0.5)) * a.r(1.0, 1.6), mid[1] + a.r(0.6, 1.3), mid[2] + Math.sin(ang + a.r(-0.5, 0.5)) * a.r(1.0, 1.6)]
    a.limb(top, mid, 0.14, 0.1, 5, bark)
    a.limb(mid, end, 0.09, 0.04, 4, bark)
    for (let k = 0; k < 2; k++) {
      const tw: [number, number, number] = [mid[0] + a.r(-0.9, 0.9), mid[1] + a.r(0.5, 1.2), mid[2] + a.r(-0.9, 0.9)]
      a.limb(mid, tw, 0.06, 0.025, 3, bark)
    }
    if (a.rand() < 0.75) a.ball(0.19, 0.19, 0.19, a.rand() < 0.7 ? '#c0282c' : '#d9a03a', { pos: [end[0] * 0.8 + mid[0] * 0.2, end[1] - 0.35, end[2] * 0.8 + mid[2] * 0.2], w: 6, h: 4 })
    if (a.rand() < 0.5) a.ball(0.17, 0.17, 0.17, '#b5232a', { pos: [mid[0], mid[1] - 0.2, mid[2]], w: 6, h: 4 })
  }
  return a.prop()
}

/** A weeping willow in winter: a stout trunk, limbs arching up to a light frosted crown, and a hundred thin whips
 *  (8-12 cm) in three tiers arching out and hanging nearly to the ground, olive to ochre. About 2.8k triangles. */
export function willow(seed: number): Prop {
  const a = new Asm(seed)
  const bark = barkFn('#4f4434', '#6e6247', 4)
  a.limb([0, -0.3, 0], [0.15, 2.6, 0], 0.62, 0.46, 7, bark)
  a.ball(1.4, 0.5, 1.4, '#4f4434', { pos: [0, 0.05, 0], w: 7, h: 3 })
  const c: [number, number, number] = [0.15, 2.6, 0]
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * PI * 2 + a.r(-0.25, 0.25)
    const mid: [number, number, number] = [c[0] + Math.cos(ang) * 1.0, c[1] + 1.6, c[2] + Math.sin(ang) * 1.0]
    const tip: [number, number, number] = [c[0] + Math.cos(ang) * 1.8, c[1] + 3.0, c[2] + Math.sin(ang) * 1.8]
    a.limb(c, mid, 0.26, 0.16, 5, bark)
    a.limb(mid, tip, 0.16, 0.07, 4, bark)
  }
  const top = c[1] + 3.3
  // a light dome of twigs over the crown (the frost settles on it)
  a.blob(3.0, 1.0, 3.0, vgrad('#8a8650', '#a49a5c', top - 0.4, top + 0.6), { pos: [c[0], top + 0.05, c[2]], detail: 1, rough: 0.2 })
  // the whips: a hundred thin strands in three tiers, arching out from the crown and hanging nearly to the ground,
  // olive at the crown fading to ochre at the tips
  const whip = vgrad('#b6a868', '#9c9a5c', 0.4, top + 0.4)
  const tiers: [number, number, number][] = [[1.0, 26, 3.3], [1.65, 34, 4.3], [2.3, 40, 5.0]] // radius, strands, drop
  for (const [R, n, drop] of tiers)
    for (let k = 0; k < n; k++) {
      const t = (k / n) * PI * 2 + a.r(-0.1, 0.1)
      const ct = Math.cos(t), st = Math.sin(t)
      const y0 = top + a.r(-0.3, 0.2) - (R - 1) * 0.35
      const rr = R + a.r(-0.12, 0.12)
      const p0: [number, number, number] = [c[0] + ct * rr * 0.55, y0 + 0.25, c[2] + st * rr * 0.55]
      const p1: [number, number, number] = [c[0] + ct * (rr + 0.3), y0 - 0.1, c[2] + st * (rr + 0.3)]
      const p2: [number, number, number] = [c[0] + ct * (rr + 0.55 + a.r(0, 0.25)), Math.max(0.45, y0 - drop * a.r(0.82, 1.05)), c[2] + st * (rr + 0.55)]
      const w = a.r(0.04, 0.06)
      a.limb(p0, p1, w * 1.2, w, 3, whip)
      a.limb(p1, p2, w, w * 0.45, 3, whip)
    }
  return a.prop()
}

/** A slim silver birch (~9 m): white trunk with dark bands, upswept branches that fork and fork again into fine
 *  twigs, and the birch's long hanging sprays. */
export function birch(seed: number): Prop {
  const a = new Asm(seed)
  const trunk: ColorFn = (p, _n, out) => {
    const band = Math.sin(p.y * 7.3 + Math.sin(p.y * 2.1) * 2) > 0.82 ? 1 : 0
    out.set(band ? '#3a3534' : p.y < 0.6 ? '#7a7068' : '#ecebe6')
  }
  const lean = a.r(-0.25, 0.25)
  const H = 8
  const twig = '#4a3c38', spray = '#5e4b4b'
  a.limb([0, -0.2, 0], [lean, H, 0], 0.21, 0.05, 6, trunk)
  for (let i = 0; i < 12; i++) {
    const y = 2.4 + i * 0.46
    const ang = i * 2.4 + a.r(-0.3, 0.3)
    const L = a.r(1.4, 2.2) * (1 - i * 0.04)
    const base: [number, number, number] = [lean * (y / H), y, 0]
    const mid: [number, number, number] = [base[0] + Math.cos(ang) * L * 0.55, y + L * 0.5, Math.sin(ang) * L * 0.55]
    a.limb(base, mid, 0.055, 0.034, 4, i % 3 ? twig : trunk)
    for (const da of [-0.45, 0.4]) {
      const a2 = ang + da + a.r(-0.1, 0.1)
      const tip: [number, number, number] = [mid[0] + Math.cos(a2) * L * 0.5, mid[1] + L * a.r(0.4, 0.55), mid[2] + Math.sin(a2) * L * 0.5]
      a.limb(mid, tip, 0.032, 0.014, 3, twig)
      for (const db of [-0.4, 0.35]) {
        const a3 = a2 + db
        a.limb(tip, [tip[0] + Math.cos(a3) * 0.45, tip[1] + a.r(0.35, 0.6), tip[2] + Math.sin(a3) * 0.45], 0.014, 0.006, 3, twig)
      }
      // the hanging spray from the fork
      a.limb(tip, [tip[0] + Math.cos(a2) * 0.3, tip[1] - a.r(1.0, 1.7), tip[2] + Math.sin(a2) * 0.3], 0.024, 0.008, 3, spray)
    }
  }
  // the leader forks at the top
  for (const da of [0, 2.1, 4.2]) a.limb([lean, H - 0.3, 0], [lean + Math.cos(da) * 0.5, H + 0.9, Math.sin(da) * 0.5], 0.03, 0.01, 3, twig)
  return a.prop()
}

/** A rounded bush (hazel/holly/bramble), for filling hedge gaps and field corners. */
export function bush(seed: number, holly: boolean): Prop {
  const a = new Asm(seed)
  a.blob(2.0, 1.3, 1.8, holly ? '#2f4b33' : '#5b4a3c', { pos: [0, 0.55, 0], detail: 1, rough: 0.18, jitter: 0.1 })
  a.blob(1.3, 1.0, 1.2, holly ? '#3a5a3a' : '#6a5544', { pos: [0.5, 0.75, 0.3], detail: 0, rough: 0.15 })
  if (holly) for (let i = 0; i < 5; i++) a.ball(0.12, 0.12, 0.12, '#c4262b', { pos: [a.r(-0.8, 0.8), a.r(0.6, 1.1), a.r(-0.8, 0.8)], w: 5, h: 3 })
  return a.prop()
}

// ---------------------------------------------------------------------------------------------------------
// Hay

const baleStraw: ColorFn = (p, n, out) => {
  // spiral ends darker, rolled body striped
  if (Math.abs(n.z) > 0.7 || Math.abs(n.x) > 0.95) out.set('#b8924f')
  else out.set(Math.sin((p.x + p.z) * 18) > 0.6 ? '#c7a058' : PAL.straw)
}
function addBale(a: Asm, x: number, y: number, z: number, yaw: number, snow = true) {
  a.at([x, y, z], yaw, () => {
    a.add(new THREE.CylinderGeometry(0.75, 0.75, 1.25, 14, 1), baleStraw, { pos: [0, 0.72, 0], rot: [PI / 2, 0, 0] })
    if (snow) a.ball(1.2, 0.4, 1.0, PAL.snow, { pos: [0, 1.36, 0], w: 8, h: 4 })
  })
}
/** A round straw bale on its side (1.5 m across), snow on its top. */
export function bale(seed: number): Prop {
  const a = new Asm(seed)
  addBale(a, 0, 0, 0, 0)
  return a.prop()
}
/** Two round bales, one lying on the other. */
export function baleDouble(seed: number): Prop {
  const a = new Asm(seed)
  addBale(a, 0, 0, 0, 0, false)
  addBale(a, 0.05, 1.3, 0.1, 0.12)
  return a.prop()
}
/** A pyramid of six round bales (3, 2, 1), as stacked in a farmyard. */
export function baleStack(seed: number): Prop {
  const a = new Asm(seed)
  for (let i = 0; i < 3; i++) addBale(a, (i - 1) * 1.55, 0, 0, 0, false)
  for (let i = 0; i < 2; i++) addBale(a, (i - 0.5) * 1.55, 1.3, 0, 0, false)
  addBale(a, 0, 2.6, 0, 0)
  return a.prop()
}

/** A traditional beehive-shaped haystack with a thatched cap and a pole. */
export function haystack(seed: number): Prop {
  const a = new Asm(seed)
  const pts = [
    [0.0, 0], [2.0, 0], [2.35, 0.9], [2.4, 1.8], [2.2, 2.7], [1.7, 3.5], [1.0, 4.1], [0.35, 4.45], [0, 4.5],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const lathe = new THREE.LatheGeometry(pts, 12)
  const straw: ColorFn = (p, _n, out) => {
    out.set(Math.sin(p.y * 6 + Math.atan2(p.z, p.x) * 3) > 0.5 ? '#c79f58' : PAL.straw)
  }
  a.add(lathe, straw, { scale: [a.r(0.9, 1.05), a.r(0.9, 1.1), a.r(0.9, 1.05)] })
  a.cyl(0.06, 0.07, 1.4, 5, PAL.woodDark, { pos: [0, 4.2, 0] })
  a.blob(3.4, 1.3, 3.4, PAL.snow, { pos: [0, 4.0, 0], detail: 1, rough: 0.06 })
  return a.prop()
}

/** A hay rack on legs (a feeder for the sheep), heaped with hay. */
export function feeder(seed: number): Prop {
  const a = new Asm(seed)
  for (const x of [-1.1, 1.1]) for (const z of [-0.55, 0.55]) a.cyl(0.06, 0.07, 1.0, 5, PAL.woodDark, { pos: [x, 0, z] })
  for (let i = 0; i < 9; i++) {
    const x = -1.0 + i * 0.25
    a.beam([x, 0.55, -0.1], [x, 1.25, -0.55], 0.05, PAL.wood)
    a.beam([x, 0.55, 0.1], [x, 1.25, 0.55], 0.05, PAL.wood)
  }
  a.cbox(2.4, 0.1, 0.12, PAL.woodDark, { pos: [0, 1.25, 0.55] })
  a.cbox(2.4, 0.1, 0.12, PAL.woodDark, { pos: [0, 1.25, -0.55] })
  a.blob(2.2, 0.9, 1.0, PAL.straw, { pos: [0, 1.15, 0], detail: 1, rough: 0.12 })
  return a.prop()
}

/** A hay cart: high sides, two big wheels, shafts down, loaded with hay. `broken`: one wheel off and tipped. */
export function cart(seed: number, broken: boolean, shafts = true): Prop {
  const a = new Asm(seed)
  const tip = broken ? 0.16 : 0
  a.push([0, 0, 0], [tip, 0, 0])
  a.box(1.9, 0.12, 3.4, PAL.wood, { pos: [0, 0.95, 0] })
  for (const x of [-0.95, 0.95]) {
    a.box(0.08, 0.6, 3.4, PAL.red, { pos: [x, 1.05, 0], jitter: 0.05 })
    for (let i = 0; i < 5; i++) a.box(0.1, 0.62, 0.1, PAL.woodDark, { pos: [x * 1.02, 1.05, -1.6 + i * 0.8] })
  }
  a.box(1.9, 0.6, 0.08, PAL.red, { pos: [0, 1.05, -1.7] })
  a.blob(2.0, 1.3, 3.2, PAL.straw, { pos: [0, 1.7, 0.1], detail: 1, rough: 0.14 })
  // shafts resting on the ground (the sled run's cart lies across the run without them: sled.md §3.4)
  if (shafts) for (const x of [-0.55, 0.55]) a.beam([x, 0.95, 1.6], [x * 0.9, 0.12, 3.6], 0.1, PAL.woodDark)
  a.pop()
  const wheel = (x: number, z: number, rot: [number, number, number]) => {
    a.add(new THREE.TorusGeometry(0.62, 0.07, 5, 14), PAL.woodDark, { pos: [x, 0.66, z], rot })
    for (let k = 0; k < 4; k++) a.at([x, 0.66, z], rot, () => a.cbox(0.05, 1.2, 0.05, PAL.wood, { rot: [0, 0, (k * PI) / 4] }))
  }
  wheel(1.1, -0.3, [0, PI / 2, 0])
  if (broken) wheel(-1.6, 0.4, [PI / 2, 0, 0.2]) // lying in the snow
  else wheel(-1.1, -0.3, [0, PI / 2, 0])
  if (broken) a.box(0.3, 0.6, 0.3, '#7a7a76', { pos: [-0.8, 0, -0.3] }) // propped on a stone
  return a.prop()
}

// ---------------------------------------------------------------------------------------------------------
// Water's edge

/** A clump of cattails and dry reeds. */
export function reeds(seed: number): Prop {
  const a = new Asm(seed)
  for (let i = 0; i < 9; i++) {
    const h = a.r(1.0, 1.9)
    const x = a.r(-0.5, 0.5), z = a.r(-0.5, 0.5)
    a.add(new THREE.ConeGeometry(0.05, 1, 3), i % 3 ? '#b89a5e' : '#9a8050', { pos: [x, h / 2 - 0.1, z], rot: [a.r(-0.2, 0.2), 0, a.r(-0.2, 0.2)], scale: [1, h, 1] })
    if (i % 3 === 0) a.cyl(0.07, 0.07, 0.32, 5, '#5a3e2b', { pos: [x, h * 0.72, z] })
  }
  return a.prop()
}

/** A tuft of dry grass poking through the snow. */
export function tuft(seed: number): Prop {
  const a = new Asm(seed)
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * PI * 2
    const h = a.r(0.35, 0.7)
    a.add(new THREE.ConeGeometry(0.05, 1, 3), i % 2 ? '#c4a46a' : '#a88a54', { pos: [Math.cos(ang) * 0.12, h / 2 - 0.05, Math.sin(ang) * 0.12], rot: [Math.sin(ang) * 0.4, 0, -Math.cos(ang) * 0.4], scale: [1, h, 1] })
  }
  return a.prop()
}

/** A few field stones half in the snow. */
export function stones(seed: number): Prop {
  const a = new Asm(seed)
  for (let i = 0; i < 3; i++) a.blob(a.r(0.4, 0.9), a.r(0.25, 0.45), a.r(0.4, 0.8), i % 2 ? '#8a8781' : '#9b968d', { pos: [a.r(-0.6, 0.6), 0.05, a.r(-0.6, 0.6)], detail: 0, rough: 0.08, jitter: 0.08 })
  return a.prop()
}

/** A flat stepping stone. */
export function steppingStone(seed: number): Prop {
  const a = new Asm(seed)
  a.blob(1.0, 0.36, 0.85, '#8e8b84', { pos: [0, 0.05, 0], detail: 1, rough: 0.05 })
  return a.prop()
}

// ---------------------------------------------------------------------------------------------------------
// Farm things

export function trough(seed: number): Prop {
  const a = new Asm(seed)
  a.box(2.2, 0.62, 0.8, '#7a6a58', { pos: [0, 0, 0] })
  a.box(2.0, 0.08, 0.6, '#bfe0ea', { pos: [0, 0.56, 0] }) // ice
  for (const x of [-0.9, 0.9]) a.box(0.16, 0.2, 0.9, PAL.woodDark, { pos: [x, 0, 0] })
  return a.prop()
}

/** Three milk churns on a little wooden stand by the lane. */
export function churns(seed: number): Prop {
  const a = new Asm(seed)
  a.box(2.0, 0.9, 1.0, PAL.wood, { pos: [0, 0, 0] })
  for (const x of [-0.9, 0.9]) for (const z of [-0.4, 0.4]) a.box(0.14, 0.9, 0.14, PAL.woodDark, { pos: [x, 0, z] })
  for (let i = 0; i < 3; i++) {
    const x = -0.6 + i * 0.6
    a.cyl(0.24, 0.26, 0.6, 10, '#b9bec4', { pos: [x, 0.9, 0], jitter: 0.06 })
    a.cyl(0.12, 0.22, 0.16, 10, '#a9aeb4', { pos: [x, 1.5, 0] })
    a.cyl(0.14, 0.14, 0.08, 10, '#8a8f96', { pos: [x, 1.66, 0] })
  }
  return a.prop()
}

export function wheelbarrow(seed: number): Prop {
  const a = new Asm(seed)
  a.push([0, 0, 0], 0)
  a.add(new THREE.CylinderGeometry(0.62, 0.42, 0.42, 4, 1, true), PAL.wood, { pos: [0, 0.6, 0], rot: [0, PI / 4, 0], scale: [1.1, 1, 0.8] })
  a.box(0.8, 0.06, 0.58, PAL.woodDark, { pos: [0, 0.38, 0] })
  a.add(new THREE.TorusGeometry(0.22, 0.05, 4, 10), '#3e3a36', { pos: [0.78, 0.24, 0], rot: [0, 0, 0] })
  for (const z of [-0.24, 0.24]) {
    a.beam([0.75, 0.3, z * 0.5], [-1.0, 0.65, z * 1.3], 0.06, PAL.woodDark)
    a.beam([-0.3, 0.4, z], [-0.35, 0.0, z], 0.06, PAL.woodDark)
  }
  a.blob(0.6, 0.3, 0.5, PAL.snow, { pos: [0, 0.78, 0], detail: 0 })
  a.pop()
  return a.prop()
}

/** An old horse-drawn plough, half sunk in a furrow. */
export function plough(seed: number): Prop {
  const a = new Asm(seed)
  a.beam([-1.4, 0.15, 0], [1.2, 0.55, 0], 0.13, PAL.woodDark)
  for (const z of [-0.3, 0.3]) a.beam([0.6, 0.3, z * 0.3], [1.6, 1.0, z], 0.07, PAL.wood)
  a.cbox(0.6, 0.35, 0.08, PAL.iron, { pos: [-0.2, 0.05, 0.08], rot: [0, 0.3, 0.2] })
  a.add(new THREE.TorusGeometry(0.28, 0.04, 4, 10), PAL.iron, { pos: [-1.3, 0.28, 0] })
  return a.prop()
}

/** A finger-post signpost with three arms. */
export function signpost(seed: number): Prop {
  const a = new Asm(seed)
  a.cyl(0.08, 0.1, 2.6, 6, PAL.woodDark, { pos: [0, -0.1, 0] })
  a.ball(0.22, 0.12, 0.22, PAL.snow, { pos: [0, 2.5, 0], w: 6, h: 3 })
  const arms = [0.2, 2.1, 3.9]
  arms.forEach((yaw, i) =>
    a.at([0, 2.15 - i * 0.32, 0], yaw, () => {
      a.cbox(1.0, 0.22, 0.05, '#efe6d2', { pos: [0.55, 0, 0] })
      a.add(new THREE.ConeGeometry(0.14, 0.22, 3), '#efe6d2', { pos: [1.15, 0, 0], rot: [0, 0, -PI / 2], scale: [1, 1, 0.35] })
    }),
  )
  return a.prop()
}

/** A straw bee skep on a little stand, capped with snow. */
export function beehive(seed: number): Prop {
  const a = new Asm(seed)
  for (const x of [-0.3, 0.3]) for (const z of [-0.3, 0.3]) a.box(0.08, 0.5, 0.08, PAL.woodDark, { pos: [x, 0, z] })
  a.box(0.85, 0.07, 0.85, PAL.wood, { pos: [0, 0.5, 0] })
  const pts = [[0, 0], [0.38, 0], [0.4, 0.18], [0.37, 0.36], [0.3, 0.52], [0.18, 0.63], [0, 0.68]].map(([x, y]) => new THREE.Vector2(x, y))
  a.add(new THREE.LatheGeometry(pts, 10), (p, _n, out) => out.set(Math.sin(p.y * 46) > 0 ? '#d4a858' : '#b88a40'), { pos: [0, 0.57, 0] })
  a.cbox(0.1, 0.07, 0.05, '#2b2420', { pos: [0, 0.62, 0.37] })
  return a.prop()
}

/** A pile of pumpkins and squash left from autumn, snow on their tops. */
export function pumpkins(seed: number): Prop {
  const a = new Asm(seed)
  const cols = ['#d9772b', '#e08a33', '#c8662a', '#8a9466', '#e8d9b0']
  const at: [number, number, number, number][] = [[0, 0.3, 0, 0.75], [0.7, 0.26, 0.3, 0.6], [-0.6, 0.26, 0.4, 0.62], [0.2, 0.25, -0.65, 0.55], [-0.4, 0.22, -0.5, 0.5], [0.15, 0.78, 0.1, 0.55], [0.95, 0.18, -0.5, 0.42]]
  at.forEach(([x, y, z, s], i) => {
    const c = cols[i % cols.length]
    a.ball(s * 1.3, s * 0.9, s * 1.3, (p, _n, out) => {
      const ang = Math.atan2(p.z - z, p.x - x)
      out.set(c).multiplyScalar(Math.cos(ang * 8) > 0.55 ? 0.82 : 1)
    }, { pos: [x, y, z], w: 12, h: 6 })
    a.cyl(0.04, 0.05, 0.16, 4, '#5a4a2a', { pos: [x, y + s * 0.42, z] })
  })
  return a.prop()
}

/** A log pile: split logs stacked in a neat cord with a little roof of boards. */
export function woodpile(seed: number): Prop {
  const a = new Asm(seed)
  const end: ColorFn = (_p, n, out) => out.set(Math.abs(n.x) > 0.7 ? '#c9a77a' : '#6a5240')
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 8 - (row % 2); i++) a.add(new THREE.CylinderGeometry(0.15, 0.15, 1.0, 6), end, { pos: [0, 0.16 + row * 0.28, -1.0 + i * 0.29 + (row % 2) * 0.14], rot: [0, 0, PI / 2], scale: [a.r(0.85, 1.1), 1, a.r(0.85, 1.1)] })
  a.box(1.2, 0.06, 2.6, PAL.woodDark, { pos: [0, 1.3, 0], rot: [0.0, 0, 0.12] })
  for (const z of [-1.2, 1.2]) a.box(0.1, 1.3, 0.1, PAL.woodDark, { pos: [0.5, 0, z] })
  return a.prop()
}

/** A snowy fallen log. */
export function log(seed: number): Prop {
  const a = new Asm(seed)
  const end: ColorFn = (_p, n, out) => out.set(Math.abs(n.y) > 0.7 ? '#b89670' : '#5e4a3a')
  a.add(new THREE.CylinderGeometry(0.32, 0.38, 4.2, 7), end, { pos: [0, 0.3, 0], rot: [0, 0, PI / 2] })
  a.limb([0.8, 0.4, 0], [1.2, 1.2, 0.5], 0.09, 0.04, 4, '#5e4a3a')
  return a.prop()
}

/** A lamp post with a lantern (glow), for the lane approaches. */
export function lamp(seed: number): Prop {
  const a = new Asm(seed)
  a.cyl(0.08, 0.11, 3.0, 6, PAL.woodDark, { pos: [0, -0.1, 0] })
  a.cbox(0.7, 0.08, 0.08, PAL.woodDark, { pos: [0.28, 2.8, 0] })
  // the lantern: an iron frame round a glowing glass box
  a.cbox(0.05, 0.14, 0.05, '#2b2a2e', { pos: [0.55, 2.72, 0] })
  a.cbox(0.3, 0.05, 0.3, '#2b2a2e', { pos: [0.55, 2.33, 0] })
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) a.cbox(0.035, 0.32, 0.035, '#2b2a2e', { pos: [0.55 + dx * 0.125, 2.5, dz * 0.125] })
  a.cbox(0.22, 0.28, 0.22, '#ffc070', { pos: [0.55, 2.5, 0], glow: true, intensity: 2.6 })
  a.cone(0.24, 0.16, 4, '#2b2a2e', { pos: [0.55, 2.65, 0], rot: PI / 4 })
  return a.prop()
}

// ---------------------------------------------------------------------------------------------------------
// Critters (bodies: animated by the sector's single useFrame)

export function sheep(seed: number): Prop {
  const a = new Asm(seed)
  a.blob(1.25, 0.85, 0.8, PAL.wool, { pos: [0, 0.82, 0], detail: 1, rough: 0.09 })
  a.blob(0.5, 0.45, 0.55, PAL.wool, { pos: [0.55, 1.08, 0], detail: 0, rough: 0.06 })
  a.ball(0.42, 0.34, 0.3, '#3b302a', { pos: [0.78, 0.98, 0], w: 6, h: 4 })
  for (const z of [-0.14, 0.14]) a.ball(0.12, 0.05, 0.2, '#3b302a', { pos: [0.7, 1.12, z * 1.6], w: 4, h: 3 })
  for (const x of [-0.38, 0.38]) for (const z of [-0.2, 0.2]) a.cyl(0.05, 0.05, 0.55, 4, '#3b302a', { pos: [x, 0, z] })
  return a.prop()
}

export function crow(seed: number): Prop {
  const a = new Asm(seed)
  a.ball(0.42, 0.2, 0.2, PAL.black, { w: 6, h: 4 })
  a.ball(0.17, 0.16, 0.16, PAL.black, { pos: [0.24, 0.06, 0], w: 6, h: 4 })
  a.add(new THREE.ConeGeometry(0.04, 0.14, 4), '#4a4440', { pos: [0.37, 0.05, 0], rot: [0, 0, -PI / 2] })
  for (const s of [-1, 1]) a.cbox(0.28, 0.02, 0.55, '#2a2930', { pos: [0, 0.03, s * 0.3], rot: [s * 0.25, 0, 0] })
  a.cbox(0.22, 0.02, 0.12, '#2a2930', { pos: [-0.28, 0.0, 0] })
  return a.prop()
}

/** A perched crow (wings folded). */
export function crowPerched(seed: number): Prop {
  const a = new Asm(seed)
  a.ball(0.36, 0.22, 0.2, PAL.black, { pos: [0, 0.2, 0], rot: [0, 0, 0.35], w: 6, h: 4 })
  a.ball(0.16, 0.15, 0.15, PAL.black, { pos: [0.17, 0.33, 0], w: 6, h: 4 })
  a.add(new THREE.ConeGeometry(0.035, 0.13, 4), '#4a4440', { pos: [0.29, 0.32, 0], rot: [0, 0, -PI / 2] })
  a.cbox(0.2, 0.03, 0.1, '#2a2930', { pos: [-0.2, 0.12, 0], rot: [0, 0, 0.4] })
  for (const z of [-0.05, 0.05]) a.cyl(0.012, 0.012, 0.1, 3, '#4a4440', { pos: [0.02, 0, z] })
  return a.prop()
}

/** A bay horse in a red winter blanket (the head is a separate prop so it can bob). */
export function horseBody(seed: number): Prop {
  const a = new Asm(seed)
  const coat = '#6b4a33'
  a.ball(2.0, 0.95, 0.85, coat, { pos: [0, 1.45, 0], w: 10, h: 7 })
  a.ball(1.6, 0.7, 0.92, PAL.red, { pos: [0, 1.62, 0], w: 10, h: 5 }) // blanket
  a.cbox(1.5, 0.08, 0.95, '#e8d9a8', { pos: [0, 1.5, 0] })
  for (const x of [-0.7, 0.7]) for (const z of [-0.24, 0.24]) {
    a.limb([x, 1.2, z], [x * 1.04, 0.35, z], 0.11, 0.08, 5, coat)
    a.limb([x * 1.04, 0.35, z], [x * 1.04, 0.0, z], 0.08, 0.1, 5, '#2e2420')
  }
  a.limb([0.75, 1.6, 0], [1.15, 2.25, 0], 0.32, 0.22, 6, coat) // neck
  a.beam([0.7, 1.95, 0], [1.1, 2.45, 0], [0.1, 0.08], '#2e2420') // mane
  a.limb([-0.98, 1.6, 0], [-1.22, 0.9, 0], 0.09, 0.05, 4, '#2e2420') // tail
  return a.prop()
}
/** The horse's head, pivoting at its poll (origin). */
export function horseHead(seed: number): Prop {
  const a = new Asm(seed)
  a.beam([0, 0, 0], [0.55, -0.45, 0], [0.26, 0.24], '#6b4a33')
  a.ball(0.3, 0.26, 0.25, '#4e3626', { pos: [0.6, -0.5, 0], w: 6, h: 4 })
  for (const z of [-0.08, 0.08]) a.cone(0.05, 0.16, 4, '#6b4a33', { pos: [-0.02, 0.05, z] })
  a.cbox(0.16, 0.04, 0.27, '#ece4d2', { pos: [0.4, -0.25, 0], rot: [0, 0, -0.7] })
  return a.prop()
}

export function duck(seed: number): Prop {
  const a = new Asm(seed)
  a.ball(0.5, 0.26, 0.3, '#8a7a66', { pos: [0, 0.1, 0], w: 7, h: 5 })
  a.ball(0.2, 0.2, 0.18, '#2f6a45', { pos: [0.22, 0.3, 0], w: 6, h: 4 })
  a.cbox(0.06, 0.06, 0.22, '#f2f0ea', { pos: [0.16, 0.2, 0] })
  a.add(new THREE.ConeGeometry(0.05, 0.14, 4), '#e2b23c', { pos: [0.36, 0.29, 0], rot: [0, 0, -PI / 2], scale: [1, 1, 0.6] })
  a.cbox(0.16, 0.05, 0.14, '#2c2a30', { pos: [-0.26, 0.17, 0], rot: [0, 0, 0.5] })
  return a.prop()
}

export function chicken(seed: number, russet: boolean): Prop {
  const a = new Asm(seed)
  const c = russet ? '#a5582e' : '#f1ece0'
  a.ball(0.36, 0.3, 0.26, c, { pos: [0, 0.3, 0], w: 7, h: 5 })
  a.ball(0.16, 0.17, 0.15, c, { pos: [0.18, 0.47, 0], w: 6, h: 4 })
  a.cbox(0.05, 0.08, 0.04, '#d02a2a', { pos: [0.19, 0.58, 0] })
  a.add(new THREE.ConeGeometry(0.03, 0.08, 4), '#e2b23c', { pos: [0.28, 0.46, 0], rot: [0, 0, -PI / 2] })
  a.add(new THREE.ConeGeometry(0.1, 0.2, 4), russet ? '#3a2a22' : '#e8e0d0', { pos: [-0.2, 0.42, 0], rot: [0, 0, 0.9], scale: [1, 1, 0.4] })
  for (const z of [-0.06, 0.06]) a.cyl(0.015, 0.015, 0.18, 3, '#e2b23c', { pos: [0, 0, z] })
  return a.prop()
}

/** A stack of bulging flour sacks, tied at the neck. */
export function sacks(seed: number): Prop {
  const a = new Asm(seed)
  const at: [number, number, number, number][] = [[-0.45, 0, 0, 0.2], [0.45, 0, 0.05, -0.15], [0, 0, 0.62, 0.5], [0.05, 0.62, 0.2, 1.4]]
  for (const [x, y, z, yaw] of at) {
    a.at([x, y, z], yaw, () => {
      a.blob(0.78, 0.66, 0.56, '#e9e1cf', { pos: [0, 0.31, 0], detail: 1, rough: 0.07, jitter: 0.04 })
      a.cyl(0.08, 0.13, 0.16, 6, '#d9cfb8', { pos: [0, 0.6, 0] })
      a.add(new THREE.TorusGeometry(0.1, 0.025, 4, 8), '#8a6a3a', { pos: [0, 0.68, 0], rot: [PI / 2, 0, 0] })
    })
  }
  return a.prop()
}

/** A soft snow drift (unit size; scaled per instance), for the frozen river and pond. */
export function drift(seed: number): Prop {
  const a = new Asm(seed)
  a.blob(1, 0.36, 1, '#f4f6f8', { pos: [0, 0.06, 0], detail: 1, rough: 0.06 })
  a.blob(0.55, 0.24, 0.6, '#f7f8fa', { pos: [0.32, 0.1, 0.12], detail: 0, rough: 0.05 })
  return a.prop()
}

/** A unit strip (1 long in X, 1 wide in Z, facing up) with tapered ends, for furrows: vertex colour white so the instance colour shows. */
/**
 * A furrow: a low ridge 1 long (X) by 1 wide (Z), crest `crest` m high (instances scale X and Z, not Y), tapering
 * to a narrow, low tip at both ends. The crest is frost-pale, the flanks a shade darker; their normals are pre-steepened
 * so they still lean the right way after an instance squashes the ridge to a few tenths of a metre wide.
 */
export function ridgeGeometry(crest = 0.07) {
  const xs = [-0.5, -0.43, 0.43, 0.5], tw = [0.4, 1, 1, 0.4], th = [0.35, 1, 1, 0.35]
  const zs = [-0.5, 0, 0.5], shade = [0.82, 1.45, 0.82]
  const pos: number[] = [], nrm: number[] = [], col: number[] = [], idx: number[] = []
  xs.forEach((x, i) => {
    zs.forEach((z, j) => {
      pos.push(x, j === 1 ? crest * th[i] : 0, z * tw[i])
      const nz = j === 0 ? -0.6 : j === 2 ? 0.6 : 0, nx = i === 0 ? -0.25 : i === 3 ? 0.25 : 0
      const l = Math.hypot(nx, 1, nz)
      nrm.push(nx / l, 1 / l, nz / l)
      col.push(shade[j], shade[j], shade[j])
    })
  })
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 2; j++) {
      const a = i * 3 + j, b = a + 3
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}

export function stripGeometry() {
  const xs = [-0.5, -0.46, 0.46, 0.5], ws = [0.6, 1, 1, 0.6]
  const pos: number[] = [], idx: number[] = []
  xs.forEach((x, i) => pos.push(x, 0, -ws[i] / 2, x, 0, ws[i] / 2))
  for (let i = 0; i < 3; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pos.length).fill(1), 3))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}
