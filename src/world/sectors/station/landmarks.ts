/**
 * One-off landmarks of Rail Valley, each merged into a single prop (1–2 draw calls) with its colliders:
 * the stone viaduct, the tunnel portal, the water tower, the coal stage, the turntable and roundhouse, the
 * mine (headframe, tipple, winding house) and the backdrop on the hills (high trestle, headframes, chimney).
 */
import * as THREE from 'three'
import { buildProp, type Part, type Prop, type Shape } from '../scatter'
import { groundHeight, rng } from '../../shape'
import { MAIN_TRACK, OX, OZ, PASS, PX, PZ, STALLS, TURNTABLE, VIADUCT, wX, wZ } from '../biomes/station'
import { alongX, alongZ, B, Co, Cy, Dome, g, gable, gableEnds, p, Rock, Sp, type V3 } from './parts'
import { PAL } from './props'
import { RAIL_TOP } from './track'

/** world (x, z) of a point given in a frame at (ox, oz) rotated by yaw */
export function toWorld(ox: number, oz: number, yaw: number, lx: number, lz: number): [number, number] {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return [ox + lx * c + lz * s, oz - lx * s + lz * c]
}
/** yaw that turns local +Z to the (u, v) direction (du, dv) */
export const yawUV = (du: number, dv: number) => Math.atan2(du * OX + dv * PX, du * OZ + dv * PZ)

export type Landmark = { prop: Prop; colliders: Shape[]; pos: V3; yaw: number }

const STONE = '#9a8f86'
const STONE_LIGHT = '#b8ada0'
const STONE_DARK = '#776e67'

// ---------------------------------------------------------------------------------------------------------
// The viaduct: 5 stone arches on the main line over the gully (built in world space along the real curve)

export function buildViaduct(): Landmark {
  const pts = MAIN_TRACK.pts
  const atU = (u: number) => {
    let best = pts[0]
    for (const q of pts) if (Math.abs(q.u - u) < Math.abs(best.u - u) && q.s > 250) best = q
    return best
  }
  const Y = VIADUCT.deck
  const W = 5.2
  const SPRING = Y - 4.6
  const R = 3.0
  const n = 5
  const ua = 419.5, ub = 457.5
  const piers = Array.from({ length: n + 1 }, (_, i) => atU(ua + ((ub - ua) * i) / n))
  const ox = piers[0].x, oz = piers[0].z
  const parts: Part[] = []
  const colliders: Shape[] = []
  const rel = (x: number, z: number): [number, number] => [x - ox, z - oz]

  // bay outline: an arch cut out of a block, extruded across the viaduct
  const bayShape = (L: number) => {
    const sh = new THREE.Shape()
    sh.moveTo(-L / 2, SPRING)
    sh.lineTo(-L / 2, Y - 0.35)
    sh.lineTo(L / 2, Y - 0.35)
    sh.lineTo(L / 2, SPRING)
    sh.lineTo(R, SPRING)
    sh.absarc(0, SPRING, R, 0, Math.PI, false)
    sh.lineTo(-L / 2, SPRING)
    const geo = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false, curveSegments: 14 })
    geo.translate(0, 0, -W / 2)
    return geo
  }
  const ring = (() => {
    const sh = new THREE.Shape()
    sh.moveTo(R + 0.5, SPRING)
    sh.absarc(0, SPRING, R + 0.5, 0, Math.PI, false)
    sh.lineTo(-R, SPRING)
    sh.absarc(0, SPRING, R, Math.PI, 0, true)
    sh.lineTo(R + 0.5, SPRING)
    const geo = new THREE.ExtrudeGeometry(sh, { depth: W + 0.16, bevelEnabled: false, curveSegments: 14 })
    geo.translate(0, 0, -(W + 0.16) / 2)
    return geo
  })()

  for (let i = 0; i < n; i++) {
    const a = piers[i], b = piers[i + 1]
    const L = Math.hypot(b.x - a.x, b.z - a.z)
    const yaw = Math.atan2(b.x - a.x, b.z - a.z) - Math.PI / 2
    const [cx, cz] = rel((a.x + b.x) / 2, (a.z + b.z) / 2)
    // the extrusion's X runs along the bay, so turn it to the chord
    parts.push(p(bayShape(L + 0.02), STONE, [cx, 0, cz], [0, yaw, 0]))
    parts.push(p(ring, STONE_LIGHT, [cx, 0, cz], [0, yaw, 0]))
    parts.push(p(B(0.6, 0.7, W + 0.24), '#c4b9ac', [cx, SPRING + R + 0.3, cz], [0, yaw, 0]))
    // deck slab, cornice, parapets with coping
    parts.push(p(B(L + 0.05, 0.4, W), STONE_DARK, [cx, Y - 0.2, cz], [0, yaw, 0]))
    for (const s of [-1, 1]) {
      const [px, pz] = toWorld(cx, cz, yaw, 0, s * (W / 2 - 0.2))
      const [kx, kz] = toWorld(cx, cz, yaw, 0, s * (W / 2 + 0.05))
      parts.push(p(B(L + 0.05, 1.1, 0.4), STONE, [px, Y + 0.55, pz], [0, yaw, 0]))
      parts.push(p(B(L + 0.08, 0.16, 0.6), '#c9c0b4', [px, Y + 1.18, pz], [0, yaw, 0]))
      parts.push(p(B(L + 0.06, 0.22, 0.25), '#b0a598', [kx, Y - 0.42, kz], [0, yaw, 0]))
      const [wx, wz] = [px + ox, pz + oz]
      colliders.push({ kind: 'box', x: wx, y: Y + 0.6, z: wz, hx: L / 2, hy: 0.6, hz: 0.25, ry: yaw })
    }
    colliders.push({ kind: 'box', x: cx + ox, y: Y - 0.3, z: cz + oz, hx: L / 2 + 0.05, hy: 0.3, hz: W / 2, ry: yaw })
    // the end bays: the embankments rise to within 1.6 m of the arch, too low for anyone to stand under, so the
    // masonry is solid from below the springing up to the deck (no head inside the stone)
    if (i === 0 || i === n - 1) {
      const lo = SPRING - 1.5, hi = Y - 0.6
      colliders.push({ kind: 'box', x: cx + ox, y: (lo + hi) / 2, z: cz + oz, hx: L / 2, hy: (hi - lo) / 2, hz: W / 2, ry: yaw })
    }
  }
  // piers (with cutwaters) and the two abutments
  piers.forEach((q, i) => {
    const end = i === 0 || i === n
    const dir = i < n ? piers[i + 1] : piers[i - 1]
    const yaw = Math.atan2(dir.x - q.x, dir.z - q.z) - Math.PI / 2
    const [cx, cz] = rel(q.x, q.z)
    let gmin = Infinity
    for (const dx of [-1.5, 0, 1.5]) for (const dz of [-2.6, 0, 2.6]) {
      const [x, z] = toWorld(q.x, q.z, yaw, dx, dz)
      gmin = Math.min(gmin, groundHeight(x, z))
    }
    const top = end ? Y - 0.3 : SPRING + 0.02
    const bot = gmin - 1.2
    const w = end ? 3.2 : 1.8
    const h = top - bot
    // both ends: local +X points into the gully, so the abutment block sits back from it
    const shift = end ? -1.2 : 0
    const [sx, sz] = toWorld(cx, cz, yaw, shift, 0)
    parts.push(p(B(w, h, W + 0.5), STONE, [sx, bot + h / 2, sz], [0, yaw, 0]))
    parts.push(p(B(w + 0.5, 1.6, W + 1.0), STONE_DARK, [sx, bot + 0.8 + 0.6, sz], [0, yaw, 0]))
    if (!end) {
      for (const s of [-1, 1]) {
        const [tx, tz] = toWorld(cx, cz, yaw, 0, s * (W / 2 + 0.25))
        parts.push(p(Cy(1.0, 1.25, h - 1.5, 4), STONE, [tx, bot + 1.5 + (h - 1.5) / 2 - 0.5, tz], [0, yaw + Math.PI / 4, 0], [0.9, 1, 0.9]))
        parts.push(p(Co(1.0, 1.4, 4), '#a39890', [tx, top - 0.7, tz], [0, yaw + Math.PI / 4, 0], [0.9, 1, 0.9]))
      }
    } else {
      // wing walls splaying back into the embankment
      for (const s of [-1, 1]) {
        const [tx, tz] = toWorld(cx, cz, yaw, shift * 2.2, s * (W / 2 + 1.4))
        parts.push(p(B(5.0, h * 0.7, 0.6), STONE, [tx, bot + h * 0.35 + 0.6, tz], [0, yaw + s * 0.5, 0]))
      }
    }
    // (the piers' cutwaters stand out to about W/2 + 1 either side)
    colliders.push({ kind: 'box', x: sx + ox, y: bot + h / 2, z: sz + oz, hx: w / 2 + 0.1, hy: h / 2, hz: W / 2 + (end ? 0.25 : 1.0), ry: yaw })
  })
  return { prop: buildProp(parts), colliders, pos: [ox, 0, oz], yaw: 0 }
}

// ---------------------------------------------------------------------------------------------------------
// The tunnel portal: a stone face with voussoirs, a dark mouth and a lamp

export function buildPortal(u: number, v: number, bed: number): Landmark {
  const yaw = yawUV(-1, 0)
  const x = wX(u, v), z = wZ(u, v)
  const parts: Part[] = []
  const face = (() => {
    const sh = new THREE.Shape()
    sh.moveTo(-8, -1)
    sh.lineTo(-8, 11)
    sh.lineTo(8, 11)
    sh.lineTo(8, -1)
    sh.lineTo(2.7, -1)
    sh.lineTo(2.7, 3.4)
    sh.absarc(0, 3.4, 2.7, 0, Math.PI, false)
    sh.lineTo(-2.7, -1)
    sh.lineTo(-8, -1)
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 1.4, bevelEnabled: false, curveSegments: 16 })
    geo.translate(0, 0, -1.4)
    return geo
  })()
  parts.push(p(face, STONE))
  const ring = (() => {
    const sh = new THREE.Shape()
    sh.moveTo(3.4, 3.4)
    sh.absarc(0, 3.4, 3.4, 0, Math.PI, false)
    sh.lineTo(-2.7, 3.4)
    sh.absarc(0, 3.4, 2.7, Math.PI, 0, true)
    sh.lineTo(3.4, 3.4)
    return new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false, curveSegments: 16 })
  })()
  parts.push(p(ring, '#b5aa9e', [0, 0, -0.05]))
  for (const s of [-1, 1]) {
    parts.push(p(B(0.7, 4.4, 0.32), '#b5aa9e', [s * 3.05, 1.2, 0.1]))
    parts.push(p(B(1.2, 12.5, 0.5), '#a39890', [s * 7.6, 5.0, 0.1]))
    parts.push(p(B(1.2, 9.5, 7.0), STONE, [s * 9.0, 3.6, -2.6], [0, s * -0.55, 0]))
  }
  parts.push(p(B(0.9, 1.1, 0.4), '#c4b9ac', [0, 6.6, 0.1]))
  parts.push(p(B(17.2, 0.5, 1.9), '#b0a598', [0, 11.1, -0.5]))
  parts.push(p(B(16.4, 0.9, 1.0), STONE, [0, 11.8, -0.9]))
  parts.push(p(B(2.2, 0.9, 0.12), '#c9c0b4', [0, 8.6, 0.04]))
  parts.push(p(B(1.6, 0.16, 0.13), '#4a4440', [0, 8.6, 0.06]))
  // dressed stone courses over the face (running bond, four tones, standing a little proud of it), the joints
  // between the voussoirs of the arch ring, and a sooty lining inside the arch so no lit stone shows in the mouth
  {
    const tones = ['#a29789', '#958a80', '#aa9f92', '#8e847b']
    const rand = rng(5761)
    for (let row = 0; row < 18; row++) {
      const y = -0.1 + row * 0.62
      for (let x0 = -7.0 - (row % 2 ? 0.6 : 0); x0 < 7.0; x0 += 1.2) {
        const a = Math.max(-7.0, x0), b = Math.min(7.0, x0 + 1.2)
        if (b - a < 0.25) continue
        // skip any block that would show inside the opening (the ring and its jambs cover the rest)
        const nx = Math.max(a, Math.min(0, b)), ny = Math.max(y - 0.28, Math.min(3.4, y + 0.28))
        if (Math.hypot(nx, ny - 3.4) < 2.78 || (a < 2.78 && b > -2.78 && y - 0.28 < 3.4)) continue
        parts.push(p(B(b - a - 0.07, 0.55, 0.06), tones[Math.floor(rand() * tones.length)], [(a + b) / 2, y, 0.03]))
      }
    }
    for (let j = 1; j < 11; j++) {
      const a = (Math.PI * j) / 11
      parts.push(p(B(0.72, 0.05, 0.04), '#857a70', [Math.cos(a) * 3.05, 3.4 + Math.sin(a) * 3.05, 0.27], [0, 0, a]))
    }
    for (let j = 0; j < 12; j++) {
      const a = (Math.PI * (j + 0.5)) / 12
      parts.push(p(B(0.74, 0.08, 1.42), '#2a2630', [Math.cos(a) * 2.64, 3.4 + Math.sin(a) * 2.64, -0.7], [0, 0, a - Math.PI / 2]))
    }
    for (const s of [-1, 1]) parts.push(p(B(0.08, 4.4, 1.42), '#2a2630', [s * 2.64, 1.2, -0.7]))
  }
  // the mouth: a short sooty tube fading to black. The face stands a few metres proud of the hill, so the whole
  // tube sits in the open cutting in front of the slope (the 4 m ground grid can't be carved any finer)
  const DEPTH = 2.7
  const tubeTones = ['#3a3540', '#211e27', '#100e14']
  for (let k = 0; k < 3; k++) {
    const z = -(k + 0.5) * (DEPTH / 3)
    for (const s of [-1, 1]) parts.push(p(B(0.3, 4.6, DEPTH / 3 + 0.02), tubeTones[k], [s * 2.85, 1.2, z]))
    // the vault as slabs (their inner faces show from the mouth)
    for (let j = 0; j < 10; j++) {
      const a = (Math.PI * (j + 0.5)) / 10
      parts.push(p(B(0.95, 0.3, DEPTH / 3 + 0.02), tubeTones[k], [Math.cos(a) * 2.95, 3.4 + Math.sin(a) * 2.95, z], [0, 0, a - Math.PI / 2]))
    }
    parts.push(p(B(5.4, 0.05, DEPTH / 3), tubeTones[k], [0, 0.03, z]))
  }
  // (tall enough to close the crown of the vault: no daylight over its top at the far end)
  parts.push(p(B(5.8, 7.6, 0.2), '#060509', [0, 2.9, -DEPTH - 0.05]))
  // the hill closes over the tube behind the face (a snowy fill above the vault, out of sight from the track)
  parts.push(p(B(14, 5.4, 4.6), '#eef0f6', [0, 9.2, -3.75]))
  parts.push(p(Dome(1, 12, 4), '#f2f4f9', [0, 11.85, -3.75], [0, 0, 0], [7.2, 1.5, 2.6]))
  // a lamp on a bracket, a small signal lamp in the dark
  parts.push(p(B(0.1, 0.1, 0.7), '#2f3036', [4.4, 5.2, 0.4]), p(B(0.36, 0.5, 0.36), '#2f3036', [4.4, 4.95, 0.8]))
  parts.push(g(B(0.26, 0.34, 0.26), '#ffc979', [4.4, 4.95, 0.8], 3.0))
  parts.push(g(Sp(0.12, 8, 6), PAL.greenLamp, [-2.1, 4.5, -DEPTH + 0.3], 3.0))
  const geo = buildProp(parts)
  const col: Shape[] = []
  for (const s of [-1, 1]) {
    const [cx, cz] = toWorld(x, z, yaw, s * 5.4, -0.7)
    col.push({ kind: 'box', x: cx, y: bed + 5, z: cz, hx: 2.6, hy: 6, hz: 0.7, ry: yaw })
  }
  const [mx, mz] = toWorld(x, z, yaw, 0, -1.2)
  col.push({ kind: 'box', x: mx, y: bed + 3, z: mz, hx: 2.7, hy: 3.2, hz: 0.3, ry: yaw })
  return { prop: geo, colliders: col, pos: [x, bed, z], yaw }
}

// ---------------------------------------------------------------------------------------------------------
// Yard landmarks

/** A timber water tower on a brick base; its spout swings out over the track on local +X. */
export function waterTowerProp(): Prop {
  const parts: Part[] = []
  parts.push(p(B(5.2, 5.0, 5.2), PAL.brick, [0, 2.5, 0]))
  for (let i = 1; i < 7; i++) parts.push(p(B(5.22, 0.06, 5.22), PAL.brickDark, [0, i * 0.7, 0]))
  parts.push(p(B(5.6, 0.35, 5.6), '#d8cfc0', [0, 5.15, 0]))
  parts.push(p(B(1.1, 2.1, 0.12), '#2e5b45', [0, 1.05, 2.62]))
  parts.push(p(B(0.9, 0.9, 0.1), '#f2efe8', [-1.6, 3.1, 2.62]), g(B(0.7, 0.7, 0.05), PAL.warm, [-1.6, 3.1, 2.66], 1.9))
  // tank: vertical staves with iron hoops
  parts.push(p(Cy(3.1, 3.1, 4.2, 18), '#7a5a40', [0, 7.45, 0]))
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    parts.push(p(B(0.08, 4.2, 0.12), i % 2 ? '#6b4e38' : '#86644a', [Math.cos(a) * 3.12, 7.45, Math.sin(a) * 3.12], [0, -a, 0]))
  }
  for (const y of [5.8, 6.9, 8.0, 9.1]) parts.push(p(Cy(3.18, 3.18, 0.1, 18), '#2b2a2e', [0, y, 0]))
  parts.push(p(Co(3.5, 2.0, 18), '#5a4a48', [0, 10.55, 0]))
  parts.push(p(Sp(0.25, 8, 6), '#2b2a2e', [0, 11.65, 0]))
  // spout and counterweight
  parts.push(p(Cy(0.28, 0.28, 3.2, 10), '#2b2a2e', [3.9, 6.2, 0], alongX))
  parts.push(p(Cy(0.3, 0.2, 1.4, 10), '#2b2a2e', [5.4, 5.6, 0], [0, 0, 0.6]))
  parts.push(p(Cy(0.04, 0.04, 4, 4), '#3a3a40', [3.2, 8.0, 0], [0, 0, -0.9]))
  parts.push(p(B(0.4, 0.8, 0.4), '#2b2a2e', [2.4, 9.1, 0]))
  // ladder
  for (const s of [-0.25, 0.25]) parts.push(p(B(0.05, 10, 0.05), '#3a3a40', [-3.25, 5.4, s]))
  for (let i = 0; i < 22; i++) parts.push(p(B(0.05, 0.04, 0.5), '#3a3a40', [-3.25, 0.6 + i * 0.45, 0]))
  return buildProp(parts)
}

/** A raised coal stage: timber trestle platform with coal tubs, a jib crane and a chute over the track (+X). */
export function coalStageProp(): Prop {
  const parts: Part[] = []
  const L = 10, Wd = 5, H = 4.2
  for (const x of [-4.5, -1.5, 1.5, 4.5]) for (const z of [-2.1, 2.1]) parts.push(p(B(0.4, H, 0.4), PAL.woodDark, [x, H / 2, z]))
  for (const x of [-4.5, 0, 4.5]) parts.push(p(B(0.15, H * 1.2, 0.15), '#4a3a2e', [x, H / 2, 0], [0.75, 0, 0]))
  parts.push(p(B(L + 0.4, 0.4, Wd + 0.4), '#4e3c2f', [0, H + 0.2, 0]))
  parts.push(p(B(L, 1.0, 0.2), '#4e3c2f', [0, H + 0.9, -Wd / 2]))
  for (let i = 0; i < 4; i++) {
    const x = -3.6 + i * 2.4
    parts.push(p(B(1.2, 0.9, 1.0), '#3a3a40', [x, H + 0.85, 0.9]))
    parts.push(p(Rock(0.6, 80 + i, 0.2, 2), PAL.coal, [x, H + 1.35, 0.9], [0, i, 0], [1, 0.5, 0.85]))
  }
  parts.push(p(Rock(1, 88, 0.15, 2, 2), PAL.coal, [-1, H + 0.9, -1.1], [0, 0, 0], [3.2, 0.9, 1.2]))
  // two chutes out over the track (+Z)
  for (const cx of [-2.4, 2.4]) {
    parts.push(p(B(1.2, 0.12, 2.4), '#3a3a40', [cx, H - 0.1, Wd / 2 + 0.6], [0.35, 0, 0]))
    for (const s of [-1, 1]) parts.push(p(B(0.06, 0.4, 2.4), '#3a3a40', [cx + s * 0.6, H + 0.05, Wd / 2 + 0.6], [0.35, 0, 0]))
  }
  // jib crane swinging its hook over the track
  parts.push(p(Cy(0.16, 0.2, 4, 8), '#2b2a2e', [4.6, H + 2.4, 1.9]))
  parts.push(p(B(0.2, 0.2, 4.2), '#2b2a2e', [4.6, H + 4.2, 3.7], [0.12, 0, 0]))
  parts.push(p(Cy(0.03, 0.03, 2.2, 4), '#3a3a40', [4.6, H + 2.9, 5.5]))
  parts.push(p(B(0.9, 0.7, 0.8), '#3a3a40', [4.6, H + 1.6, 5.5]))
  // ramp for barrows
  parts.push(p(B(1.6, 0.15, 7.5), '#5a4636', [-4.0, H / 2, -5.9], [-0.55, 0, 0]))
  // coal heaps at the foot
  parts.push(p(Rock(1, 91, 0.16, 2, 2), PAL.coal, [-2.5, 0, -4.5], [0, 0, 0], [3.0, 1.3, 2.0]))
  parts.push(p(Rock(1, 92, 0.16, 2, 2), PAL.coal, [3, 0, -4.2], [0, 1, 0], [2.2, 1.0, 1.8]))
  return buildProp(parts)
}

export function sandTowerProp(): Prop {
  return buildProp([
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => p(B(0.25, 5.5, 0.25), '#3a3a40', [sx * 1.1, 2.75, sz * 1.1]))),
    p(Cy(1.5, 0.6, 2.4, 10), '#8a8f98', [0, 6.6, 0]),
    p(Cy(1.5, 1.5, 1.4, 10), '#8a8f98', [0, 8.5, 0]),
    p(Co(1.65, 0.9, 10), '#5a5e66', [0, 9.65, 0]),
    p(Cy(0.12, 0.12, 2.6, 6), '#2b2a2e', [1.2, 5.2, 0], [0, 0, 1.0]),
    p(Cy(0.08, 0.08, 1.4, 6), '#2b2a2e', [2.25, 4.0, 0]),
    p(B(1.2, 2.2, 1.2), '#7a6a5a', [-1.6, 1.1, 1.4]),
  ])
}

/** The turntable's stone ring and pit (static). */
export function turntablePitProp(): Prop {
  const r = TURNTABLE.r
  const parts: Part[] = [p(Cy(r + 0.05, r + 0.05, 0.12, 32), '#4a4440', [0, 0.04, 0])]
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    parts.push(p(B(1.45, 0.4, 0.55), i % 2 ? '#a39890' : '#958a82', [Math.cos(a) * (r + 0.25), 0.14, Math.sin(a) * (r + 0.25)], [0, -a + Math.PI / 2, 0]))
  }
  parts.push(p(Cy(0.5, 0.6, 0.35, 10), '#6d655c', [0, 0.17, 0]))
  // circular running rail
  parts.push(p(new THREE.TorusGeometry(r - 0.5, 0.06, 4, 40).rotateX(Math.PI / 2), '#8a8f98', [0, 0.14, 0]))
  return buildProp(parts)
}

/** The turntable's rotating girder bridge with a little shunting engine parked on it (local +Z along it). */
export function turntableBridgeProp(): Prop {
  const r = TURNTABLE.r
  const parts: Part[] = []
  for (const s of [-1, 1]) {
    parts.push(p(B(0.3, 0.7, r * 2 - 0.2), '#2b2a2e', [s * 1.25, 0.35, 0]))
    parts.push(p(B(0.08, 0.15, r * 2 - 0.2), '#c9ced8', [s * 0.72, 0.42, 0]))
  }
  for (let i = -5; i <= 5; i++) parts.push(p(B(2.4, 0.12, 0.22), PAL.sleeper, [0, 0.3, i * 1.05]))
  parts.push(p(B(0.5, 0.9, 0.5), '#2b2a2e', [1.5, 0.45, r - 0.6]), p(B(0.12, 0.12, 1.4), '#c8a050', [1.5, 1.0, r - 0.2], [0.4, 0, 0]))
  // the shunter
  const yb = 0.42
  for (const z of [-1.0, 0.2, 1.4]) for (const s of [-1, 1]) parts.push(p(Cy(0.45, 0.45, 0.12, 12), '#2b2a2e', [s * 0.72, yb + 0.45, z], alongX))
  parts.push(p(B(2.0, 0.4, 4.6), '#2b2a2e', [0, yb + 0.95, 0.2]))
  parts.push(p(Cy(0.65, 0.65, 2.8, 14), PAL.maroon, [0, yb + 1.75, 0.9], alongZ))
  parts.push(p(Cy(0.68, 0.68, 0.5, 14), '#2b2a2e', [0, yb + 1.75, 2.45], alongZ))
  parts.push(p(Cy(0.18, 0.22, 0.8, 8), '#2b2a2e', [0, yb + 2.7, 2.3]))
  parts.push(p(Cy(0.26, 0.26, 0.35, 8), '#c9a23a', [0, yb + 2.5, 1.2]))
  parts.push(p(B(2.2, 2.0, 1.8), PAL.maroon, [0, yb + 2.0, -1.2]))
  parts.push(p(B(2.4, 0.14, 2.1), '#2b2a2e', [0, yb + 3.05, -1.2]))
  for (const s of [-1, 1]) parts.push(g(B(0.04, 0.55, 0.6), PAL.warm, [s * 1.11, yb + 2.4, -1.2], 1.8))
  parts.push(g(Cy(0.13, 0.13, 0.05, 8), '#fff2c0', [0, yb + 1.9, 2.72], 3.2, alongZ))
  return buildProp(parts)
}

/** The roundhouse: brick engine shed with four open stalls fanned around the turntable (world frame, origin at it). */
/** roundhouse dimensions (radii from the turntable centre, roof heights at the front and back walls) */
export const ROUND = { r0: 9, r1: 20.5, half: 11.5 * (Math.PI / 180), yFront: 7.6, yBack: 6.3 }
/** height of the roundhouse roof's top surface at radius r */
export const roundRoofY = (r: number) => ROUND.yFront + 0.17 - (r - ROUND.r0) * ((ROUND.yFront - ROUND.yBack) / (ROUND.r1 - ROUND.r0))

export function roundhouseProp(): { prop: Prop; colliders: Shape[] } {
  const parts: Part[] = []
  const colliders: Shape[] = []
  const { r0, r1, half, yFront, yBack } = ROUND
  const slope = Math.atan2(yFront - yBack, r1 - r0)
  const dirW = (a: number): [number, number] => [Math.cos(a) * OX + Math.sin(a) * PX, Math.cos(a) * OZ + Math.sin(a) * PZ]
  const cx = wX(TURNTABLE.u, TURNTABLE.v), cz = wZ(TURNTABLE.u, TURNTABLE.v)
  // side walls with a sloping top that follows the roof
  const sideShape = new THREE.Shape()
  sideShape.moveTo(r0, 0)
  sideShape.lineTo(r1 + 0.25, 0)
  sideShape.lineTo(r1 + 0.25, yBack - 0.05)
  sideShape.lineTo(r0, yFront - 0.05)
  sideShape.closePath()
  const sideGeo = new THREE.ExtrudeGeometry(sideShape, { depth: 0.5, bevelEnabled: false })
  sideGeo.translate(0, 0, -0.25)
  const edges = [STALLS[0] - half, ...STALLS.map((a) => a + half)]
  for (const a of edges) {
    const [dx, dz] = dirW(a)
    parts.push(p(sideGeo, PAL.brick, [0, 0, 0], [0, Math.atan2(-dz, dx), 0]))
    parts.push(p(B(0.7, 0.3, 0.7), '#d8cfc0', [dx * (r0 + 0.1), yFront + 0.05, dz * (r0 + 0.1)], [0, Math.atan2(dx, dz), 0]))
    const m = (r0 + r1) / 2
    colliders.push({ kind: 'box', x: cx + dx * m, y: 3.4, z: cz + dz * m, hx: 0.3, hy: 3.4, hz: (r1 - r0) / 2, ry: Math.atan2(dx, dz) })
  }
  STALLS.forEach((a, i) => {
    const [dx, dz] = dirW(a)
    const yaw = Math.atan2(dx, dz)
    const wOut = 2 * r1 * Math.sin(half), wIn = 2 * r0 * Math.sin(half)
    // back wall with arched windows
    parts.push(p(B(wOut + 0.4, yBack, 0.5), PAL.brick, [dx * r1, yBack / 2, dz * r1], [0, yaw, 0]))
    for (let k = 1; k < 8; k++) parts.push(p(B(wOut + 0.42, 0.06, 0.52), PAL.brickDark, [dx * r1, k * 0.75, dz * r1], [0, yaw, 0]))
    colliders.push({ kind: 'box', x: cx + dx * r1, y: yBack / 2, z: cz + dz * r1, hx: wOut / 2 + 0.2, hy: yBack / 2, hz: 0.3, ry: yaw })
    for (const s of [-1, 1]) {
      const [wx, wz] = [dx * (r1 + 0.27) - dz * s * 1.6, dz * (r1 + 0.27) + dx * s * 1.6]
      parts.push(p(B(1.1, 1.8, 0.06), '#f2efe8', [wx, 3.4, wz], [0, yaw, 0]))
      parts.push(g(B(0.9, 1.6, 0.05), PAL.warm, [wx + dx * 0.03, 3.4, wz + dz * 0.03], i === 1 ? 2.2 : 1.4, [0, yaw, 0]))
    }
    // front: a deep brick lintel over the open stall door, up to the roof
    parts.push(p(B(wIn + 0.6, 2.9, 0.6), PAL.brickDark, [dx * r0, 6.25, dz * r0], [0, yaw, 0]))
    parts.push(p(B(wIn + 0.7, 0.18, 0.7), '#d8cfc0', [dx * r0, 4.85, dz * r0], [0, yaw, 0]))
    parts.push(p(B(1.2, 0.5, 0.1), '#f2efe8', [dx * (r0 - 0.32), 6.4, dz * (r0 - 0.32)], [0, yaw, 0]))
    // roof slab sloping down to the back wall, a smoke jack per stall
    const m = (r0 + r1) / 2
    const wMid = (wOut + wIn) / 2 + 0.8
    parts.push(p(B(wMid, 0.3, r1 - r0 + 1.6).rotateX(slope), PAL.slate, [dx * m, (yFront + yBack) / 2 + 0.02, dz * m], [0, yaw, 0]))
    parts.push(p(B(0.9, 1.8, 0.9), '#3a3a40', [dx * (m - 1), 7.9, dz * (m - 1)], [0, yaw, 0]))
    parts.push(p(Co(0.75, 0.6, 4), '#2b2a2e', [dx * (m - 1), 9.0, dz * (m - 1)], [0, yaw + Math.PI / 4, 0]))
    // a dark floor inside the stall
    parts.push(p(B(wMid - 0.6, 0.04, r1 - r0 - 0.6), '#3b3734', [dx * m, 0.02, dz * m], [0, yaw, 0]))
  })
  return { prop: buildProp(parts), colliders }
}

/** A tender engine resting in a stall, smokebox toward +Z (the turntable). */
export function stalledEngineProp(): Prop {
  const yb = RAIL_TOP
  const parts: Part[] = []
  for (const z of [-0.2, 1.4, 3.0]) for (const s of [-1, 1]) parts.push(p(Cy(0.62, 0.62, 0.12, 14), '#2b2a2e', [s * 0.72, yb + 0.62, z], alongX))
  for (const z of [-3.6, -2.4]) for (const s of [-1, 1]) parts.push(p(Cy(0.42, 0.42, 0.12, 12), '#2b2a2e', [s * 0.72, yb + 0.42, z], alongX))
  parts.push(p(B(2.2, 0.45, 9.0), '#2b2a2e', [0, yb + 1.1, 0.2]))
  parts.push(p(Cy(0.85, 0.85, 4.4, 16), PAL.green, [0, yb + 2.2, 2.2], alongZ))
  parts.push(p(Cy(0.9, 0.9, 0.8, 16), '#2b2a2e', [0, yb + 2.2, 4.5], alongZ))
  parts.push(p(Cy(0.24, 0.3, 1.0, 10), '#2b2a2e', [0, yb + 3.5, 4.3]))
  parts.push(p(Cy(0.32, 0.32, 0.5, 10), '#c9a23a', [0, yb + 3.2, 2.6]))
  parts.push(p(B(2.6, 2.5, 2.2), PAL.green, [0, yb + 2.5, -0.9]))
  parts.push(p(B(2.8, 0.15, 2.5), '#2b2a2e', [0, yb + 3.8, -0.9]))
  parts.push(p(B(2.5, 1.6, 3.2), '#2b2a2e', [0, yb + 1.8, -3.2]))
  parts.push(g(Cy(0.16, 0.16, 0.05, 10), '#fff2c0', [0, yb + 3.4, 4.92], 3.0, alongZ))
  return buildProp(parts)
}

// ---------------------------------------------------------------------------------------------------------
// The mine

/** A timber headframe over the shaft; the sheave wheel (separate, it turns) sits at HEADFRAME_WHEEL. */
export function headframeProp(scale = 1): Prop {
  const H = 17 * scale
  const parts: Part[] = []
  const leg = (x0: number, z0: number, x1: number, z1: number, y1: number, w = 0.45) => {
    const len = Math.hypot(x1 - x0, y1, z1 - z0)
    const dx = (x1 - x0) / len, dy = y1 / len, dz = (z1 - z0) / len
    parts.push(p(B(w, len, w), '#6b5040', [(x0 + x1) / 2, y1 / 2, (z0 + z1) / 2], [Math.atan2(dz, dy), 0, -Math.asin(dx)]))
  }
  const b = 3.2 * scale, t = 1.1 * scale
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) leg(sx * b, sz * b, sx * t, sz * t, H)
  for (let k = 1; k < 5; k++) {
    const y = (k / 5) * H
    const w = b + (t - b) * (k / 5)
    for (const s of [-1, 1]) {
      parts.push(p(B(w * 2, 0.22, 0.22), '#5a4434', [0, y, s * w]))
      parts.push(p(B(0.22, 0.22, w * 2), '#5a4434', [s * w, y, 0]))
    }
  }
  // back struts leaning toward the winding house (−Z)
  for (const sx of [-1, 1]) leg(sx * 1.6 * scale, -11 * scale, sx * t, -t, H * 0.9, 0.4)
  parts.push(p(B(3.2 * scale, 0.3, 3.2 * scale), '#4e3c2f', [0, H, 0]))
  parts.push(p(B(0.2, 1.1, 3.2 * scale), '#4e3c2f', [1.5 * scale, H + 0.7, 0]), p(B(0.2, 1.1, 3.2 * scale), '#4e3c2f', [-1.5 * scale, H + 0.7, 0]))
  // shaft collar and cage
  parts.push(p(B(4.6 * scale, 0.5, 4.6 * scale), '#5a5450', [0, 0.25, 0]))
  parts.push(p(B(1.6 * scale, 2.4 * scale, 1.6 * scale), '#3a3a40', [0, 1.4 * scale, 0]))
  parts.push(p(Cy(0.03, 0.03, H - 2, 4), '#2b2a2e', [0, H / 2 + 1, 0]))
  parts.push(g(Sp(0.18, 8, 6), '#ffc979', [1.7 * scale, H + 0.4, 1.7 * scale], 3.0))
  return buildProp(parts)
}
export const headframeWheelY = (scale = 1) => 17 * scale + 1.9 * scale

/** A spoked sheave wheel in the XY plane (it turns about local X... drawn facing ±X). */
export function wheelProp(r: number): Prop {
  const parts: Part[] = [p(new THREE.TorusGeometry(r, 0.12, 6, 24).rotateY(Math.PI / 2), '#2b2a2e')]
  for (let i = 0; i < 8; i++) parts.push(p(B(0.08, r * 2, 0.08), '#3a3a40', [0, 0, 0], [(i / 8) * Math.PI, 0, 0]))
  parts.push(p(Cy(0.25, 0.25, 0.5, 8), '#2b2a2e', [0, 0, 0], alongX))
  return buildProp(parts)
}

/** The winding house: brick engine house with a tall chimney (top at WINDING_STACK) and lit windows. */
export function windingHouseProp(): Prop {
  const W = 7, D = 9, H = 5
  const parts: Part[] = [p(B(W, H, D), PAL.brick, [0, H / 2, 0]), p(B(W + 0.1, 0.4, D + 0.1), '#d8cfc0', [0, 0.2, 0])]
  for (let i = 1; i < 7; i++) parts.push(p(B(W + 0.02, 0.06, D + 0.02), PAL.brickDark, [0, i * 0.7, 0]))
  parts.push(...gableEnds(D, W, H, 0.6, PAL.brick).map((q) => ({ ...q, rot: [0, 0, 0] as V3, pos: [0, H, q.pos![0]] as V3 })))
  {
    const pitch = 0.6, half = W / 2 + 0.4, slope = half / Math.cos(pitch), rise = half * Math.tan(pitch)
    for (const sd of [-1, 1]) parts.push(p(B(slope, 0.22, D + 0.8), PAL.slate, [(sd * half) / 2, H + rise / 2, 0], [0, 0, -sd * pitch]))
  }
  for (const z of [-2.6, 0, 2.6]) for (const s of [-1, 1]) {
    parts.push(p(B(0.08, 2.0, 1.2), '#f2efe8', [s * (W / 2 + 0.02), 2.6, z]))
    parts.push(g(B(0.05, 1.8, 1.0), PAL.warm, [s * (W / 2 + 0.05), 2.6, z], 2.0))
  }
  parts.push(p(B(1.6, 2.6, 0.12), '#2e3a4a', [0, 1.3, D / 2 + 0.03]))
  // chimney
  parts.push(p(B(1.8, 15, 1.8), PAL.brickDark, [W / 2 + 1.4, 7.5, -D / 2 + 1.4]))
  parts.push(p(B(2.2, 0.6, 2.2), '#d8cfc0', [W / 2 + 1.4, 15.2, -D / 2 + 1.4]))
  for (const y of [4, 8, 12]) parts.push(p(B(1.86, 0.25, 1.86), PAL.brick, [W / 2 + 1.4, y, -D / 2 + 1.4]))
  return buildProp(parts)
}
export const WINDING_STACK: V3 = [7 / 2 + 1.4, 15.6, -9 / 2 + 1.4]

/** The tipple: a timber ore bin on stilts with a chute over the branch track (track along local Z). */
export function tippleProp(): Prop {
  const parts: Part[] = []
  for (const sx of [-1, 1]) for (const z of [-3, 0, 3]) parts.push(p(B(0.4, 6, 0.4), PAL.woodDark, [sx * 2.6, 3, z]))
  for (const sx of [-1, 1]) parts.push(p(B(0.15, 7, 0.15), '#4a3a2e', [sx * 2.6, 3, 0], [0.9, 0, 0]))
  parts.push(p(B(6, 0.4, 7.4), '#4e3c2f', [0, 6.2, 0]))
  parts.push(p(B(5.4, 3.0, 6.6), '#6b5040', [0, 7.9, 0]))
  for (let i = 0; i < 6; i++) parts.push(p(B(5.5, 0.08, 6.7), '#56402f', [0, 6.6 + i * 0.5, 0]))
  parts.push(p(B(6, 0.25, 7.6), '#4a3a32', [0, 9.5, 0], [0.08, 0, 0]))
  parts.push(p(Rock(1, 97, 0.15, 2, 1), '#4e4a48', [0, 9.3, 0], [0, 0, 0], [2.2, 0.6, 2.8]))
  // chutes down over the track centre
  for (const z of [-1.8, 1.8]) parts.push(p(B(1.0, 0.1, 2.0), '#3a3a40', [0, 5.6, z], [0.6, 0, 0]))
  // the incline ramp the ore carts come up (toward −X)
  parts.push(p(B(12, 0.25, 1.6), '#5a4636', [-7.5, 3.6, 0], [0, 0, 0.55]))
  for (const x of [-11, -8, -5]) {
    const h = 3.6 + (x + 7.5) * Math.tan(0.55) - 0.12
    parts.push(p(B(0.3, h, 0.3), PAL.woodDark, [x, h / 2, 0]))
  }
  return buildProp(parts)
}

export function mineOfficeProp(): Prop {
  return buildProp([
    p(B(5, 3, 4), '#7a6a5a', [0, 1.5, 0]),
    ...gableEnds(5, 4, 3, 0.5, '#7a6a5a'),
    ...gable(5, 4, 3, 0.5, '#4a3a32', 0.4),
    p(B(1.0, 2.0, 0.1), '#4a3020', [-1.2, 1.0, 2.02]),
    p(B(1.2, 0.9, 0.08), '#f2efe8', [1.1, 1.7, 2.02]),
    g(B(1.0, 0.75, 0.05), PAL.warm, [1.1, 1.7, 2.06], 2.2),
    p(B(2.6, 0.5, 0.08), '#2b2a2e', [0, 3.2, 2.1]),
    p(B(1.4, 0.1, 0.9), '#5a4636', [-1.2, 0.05, 2.6]),
    p(Cy(0.1, 0.1, 1.4, 6), '#2b2a2e', [-1.6, 4.0, -0.8]),
  ])
}

export function magazineProp(): Prop {
  return buildProp([
    p(B(2.6, 2.2, 2.6), STONE, [0, 1.1, 0]),
    p(Co(2.2, 1.2, 4).rotateY(Math.PI / 4), '#5a5e66', [0, 2.8, 0]),
    p(B(0.9, 1.6, 0.08), '#b8322a', [0, 0.8, 1.32]),
    p(B(0.5, 0.5, 0.06), '#f4f1ea', [0, 1.85, 1.33], [0, 0, Math.PI / 4]),
  ])
}

// ---------------------------------------------------------------------------------------------------------
// Backdrop on the hills

/** A tall timber trestle across the pass in the hills (world frame), with a short train on top. */
export function trestleProp(): Prop {
  const parts: Part[] = []
  const u = 694
  const v0 = PASS.v - 42, v1 = PASS.v + 30
  const n = 13
  let deck = -Infinity
  const xs: { x: number; z: number; y: number }[] = []
  for (let i = 0; i <= n; i++) {
    const v = v0 + ((v1 - v0) * i) / n
    const x = wX(u, v), z = wZ(u, v)
    const y = groundHeight(x, z)
    xs.push({ x, z, y })
    if (i === 0 || i === n) deck = Math.max(deck, y)
  }
  deck += 0.5
  const yaw = yawUV(0, 1) // local +Z runs along the trestle
  const rand = rng(77)
  for (const q of xs) {
    const h = deck - q.y + 1
    if (h < 1) continue
    for (const s of [-1, 1]) {
      const [lx, lz] = toWorld(q.x, q.z, yaw, s * (1.4 + h * 0.045), 0)
      parts.push(p(B(0.5, h, 0.5), '#6b5040', [lx, q.y - 1 + h / 2, lz], [0, yaw, s * 0.09]))
    }
    for (let y = q.y + 3; y < deck - 1; y += 5) {
      const w = 1.4 + (deck - y) * 0.09
      const [ax, az] = toWorld(q.x, q.z, yaw, 0, 0)
      parts.push(p(B(w * 2.1, 0.3, 0.3), '#5a4434', [ax, y, az], [0, yaw, 0]))
      parts.push(p(B(w * 2.4, 0.22, 0.22), '#5a4434', [ax, y + 2.5, az], [0, yaw, (rand() > 0.5 ? 1 : -1) * 0.7]))
    }
  }
  const len = Math.hypot(xs[n].x - xs[0].x, xs[n].z - xs[0].z)
  const cx = (xs[0].x + xs[n].x) / 2, cz = (xs[0].z + xs[n].z) / 2
  parts.push(p(B(3.6, 0.6, len + 2), '#4e3c2f', [cx, deck, cz], [0, yaw, 0]))
  for (const s of [-1, 1]) {
    const [rx, rz] = toWorld(cx, cz, yaw, s * 1.7, 0)
    parts.push(p(B(0.12, 0.9, len + 2), '#4e3c2f', [rx, deck + 0.7, rz], [0, yaw, 0]))
  }
  // a little goods train crossing
  const cols = [PAL.green, PAL.maroon, PAL.mustard, PAL.maroon, '#2b2a2e']
  cols.forEach((c, i) => {
    const [tx, tz] = toWorld(cx, cz, yaw, 0, -14 + i * 7.6)
    parts.push(p(B(2.7, 2.6, 7.0), c, [tx, deck + 2.0, tz], [0, yaw, 0]))
    parts.push(p(B(2.9, 0.2, 7.1), '#ece9e2', [tx, deck + 3.4, tz], [0, yaw, 0]))
  })
  return buildProp(parts)
}

export function chimneyProp(h = 30): Prop {
  return buildProp([
    p(B(5, 3, 5), PAL.brickDark, [0, 1.5, 0]),
    p(Cy(1.3, 1.9, h, 10), PAL.brick, [0, h / 2, 0]),
    p(Cy(1.55, 1.45, 1.0, 10), '#d8cfc0', [0, h + 0.3, 0]),
    ...[0.3, 0.55, 0.8].map((f) => p(Cy(1.9 - f * 0.6 + 0.05, 1.9 - f * 0.6 + 0.05, 0.4, 10), PAL.brickDark, [0, h * f, 0])),
    p(B(9, 4.5, 7), '#8a7a6a', [-6, 2.25, 0]),
    ...gable(9, 7, 4.5, 0.5, PAL.slate, 0.3).map((q) => ({ ...q, pos: [q.pos![0] - 6, q.pos![1], q.pos![2]] as V3 })),
  ])
}
