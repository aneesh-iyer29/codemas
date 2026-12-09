/**
 * Prop families of the Granite Badlands, each merged from coloured parts with the assembler (asm.ts): the
 * flora (ponderosa pines, junipers, sage, golden grass), the rock (spires, hoodoos, boulders, columnar cliff
 * slabs, scree, cairns), the frontier kit (fences, crates, TNT, lanterns, carts, cut blocks...) and the
 * critters. Everything is built once, at module load.
 */
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Asm, C, type ColorFn, mixInto, rand, strata, vgrad } from './asm'
import { roughen } from '../../materials'

export const PAL = {
  granite: '#b49a8c',
  graniteDk: '#8e7a72',
  graniteLt: '#cdb7a9',
  graniteCut: '#ddcbbd',
  ochre: '#c9a066',
  ochreDk: '#a37a48',
  sage: '#9aa384',
  sageDk: '#7c8869',
  gold: '#d6b46c',
  goldDk: '#ad8a4b',
  bark: '#a0603a',
  barkDk: '#673821',
  barkLt: '#c27c4c',
  pine: '#2f4a38',
  pineLt: '#47704f',
  pineDk: '#22382b',
  juniper: '#4c6a5c',
  juniperLt: '#6c8b78',
  timber: '#7a5a3e',
  timberDk: '#563d29',
  timberLt: '#9c7a56',
  weathered: '#8f7d68',
  iron: '#4a4a50',
  ironDk: '#2c2c31',
  rust: '#8a4a2a',
  canvas: '#ece2cc',
  canvasDk: '#cdbd9c',
  red: '#b3362c',
  redDk: '#86251f',
  rope: '#c9a66b',
  dirt: '#7e5f40',
  dirtDk: '#5a4230',
  snow: '#f6f2ee',
  white: '#f3efe8',
  black: '#1c1a1d',
  lantern: '#ffb760',
  brass: '#d4b04a',
}

// ---------------------------------------------------------------------------------------------------------
// Flora

const barkGrad: ColorFn = (() => {
  const a = C(PAL.barkDk), b = C(PAL.bark), c = C(PAL.barkLt)
  return (p, n, out) => {
    mixInto(out, a, b, p.y / 3)
    if (p.y > 6) out.lerp(c, Math.min(1, (p.y - 6) / 8) * 0.5)
    // plated bark: the faces turned away from the sun read darker
    if (n.x + n.z > 0.8) out.lerp(a, 0.25)
  }
})()

/** Tall mature ponderosa pine (~17 m at scale 1): bare orange trunk, open tufted crown up top. */
export function ponderosa(seed: number) {
  const r = rand(seed)
  const a = new Asm()
  a.cyl(0.2, 0.52, 15.5, barkGrad, [0, 7.75, 0], 0, 7)
  a.cone(0.95, 1.5, PAL.barkDk, [0, 0.55, 0], 0, 7)
  // dead lower stubs
  for (let i = 0; i < 4; i++) {
    const ang = r() * Math.PI * 2, y = 4 + i * 1.4 + r()
    const len = 0.8 + r() * 0.8
    a.beam([0, y, 0], [Math.cos(ang) * len, y - 0.25, Math.sin(ang) * len], 0.06, '#7a6a5c', 4)
  }
  // crown: branches ending in snowy tufts
  const n = 8
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + r() * 0.6
    const y = 9.8 + (i / n) * 5 + r() * 0.8
    const len = 2.2 + r() * 1.6 - (i / n) * 0.9
    const tx = Math.cos(ang) * len, tz = Math.sin(ang) * len, ty = y + 0.7 + r() * 0.6
    a.beam([0, y, 0], [tx, ty, tz], 0.11, PAL.barkDk, 4)
    const s = 1.25 + r() * 0.55 - (i / n) * 0.3
    a.blob([s * 1.15, s * 0.62, s], i % 3 === 0 ? PAL.pineLt : PAL.pine, [tx, ty + 0.15, tz], r() * 3, 1)
    if (r() < 0.6) a.blob([s * 0.7, s * 0.45, s * 0.7], PAL.pineDk, [tx * 0.6, ty - 0.3, tz * 0.6], r() * 3, 0)
  }
  a.blob([1.5, 0.95, 1.4], PAL.pine, [0.2, 16.2, -0.1], 0.4, 1)
  a.blob([0.9, 0.8, 0.9], PAL.pineLt, [-0.1, 17.2, 0.15], 1.1, 1)
  return a.build()
}

/** A cheap ponderosa for the backdrop slopes (~16 m): trunk and a few low-poly tufts. */
export function ponderosaFar(seed: number) {
  const r = rand(seed)
  const a = new Asm()
  a.cyl(0.22, 0.5, 14, PAL.bark, [0, 7, 0], 0, 5)
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + r()
    const y = 10.5 + i * 0.9
    a.blob([1.9, 1.1, 1.7], i % 2 ? PAL.pine : PAL.pineLt, [Math.cos(ang) * 1.6, y, Math.sin(ang) * 1.6], r() * 3, 0)
  }
  a.blob([1.6, 1.2, 1.5], PAL.pine, [0, 15.6, 0], 0, 0)
  return a.build()
}

/** Young ponderosa (~7 m): an orange stem and open tiers of dark needles. */
export function ponderosaYoung(seed: number) {
  const r = rand(seed)
  const a = new Asm()
  a.cyl(0.1, 0.24, 6.8, barkGrad, [0, 3.4, 0], 0, 6)
  const tiers: [number, number, number][] = [[1.6, 1.9, 2.0], [2.9, 1.6, 1.8], [4.0, 1.3, 1.55], [5.0, 0.95, 1.3], [5.9, 0.6, 1.1]]
  tiers.forEach(([y, rad, h], i) => {
    const col = i % 2 ? PAL.pine : PAL.pineLt
    a.cone(rad, h, col, [(r() - 0.5) * 0.25, y, (r() - 0.5) * 0.25], [(r() - 0.5) * 0.12, r() * 3, (r() - 0.5) * 0.12], 7)
    if (i < 3) a.cone(rad * 0.84, h * 0.85, PAL.pineDk, [0, y - h * 0.3, 0], r() * 3, 6)
  })
  return a.build()
}

/** A dead, silver-grey snag with a broken top and a few bare limbs (~11 m). */
export function snag(seed: number) {
  const r = rand(seed)
  const a = new Asm()
  const g = vgrad('#7d7068', '#b9afa4', 0, 10)
  a.cyl(0.14, 0.42, 10.4, g, [0, 5.2, 0], 0, 6)
  a.cone(0.16, 0.9, '#a39a90', [0.05, 10.8, 0], [0.2, 0, 0.15], 5)
  for (let i = 0; i < 5; i++) {
    const ang = r() * Math.PI * 2, y = 4.5 + i * 1.1 + r()
    const len = 1.2 + r() * 1.4
    a.beam([0, y, 0], [Math.cos(ang) * len, y + 0.6 + r() * 0.8, Math.sin(ang) * len], 0.06, '#a49a90', 4)
  }
  return a.build()
}

/** Rounded blue-green juniper bush (~2 m tall, 3 m wide). */
export function juniper(seed: number) {
  const r = rand(seed)
  const a = new Asm()
  a.blob([1.2, 1.0, 1.15], PAL.juniper, [0, 0.95, 0], r() * 3, 1)
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + r()
    const s = 0.65 + r() * 0.3
    a.blob([s, s * 0.85, s], i % 2 ? PAL.juniperLt : '#587a6e', [Math.cos(ang) * 0.95, 0.55 + r() * 0.5, Math.sin(ang) * 0.95], r() * 3, 1)
  }
  a.cyl(0.08, 0.14, 0.6, PAL.barkDk, [0, 0.3, 0], 0, 5)
  return a.build()
}

/**
 * A big sagebrush (~0.9 m tall, 1.4 m across): a short forked woody stem holding a few flattened, low-poly puffs
 * of silver-green leaves, darker underneath. Wider than tall. Drawn without snow so it reads as a shrub.
 */
/** A 20-face icosahedron with sphere normals: low-poly, but it shades soft like foliage rather than like a crystal. */
let _softIco: THREE.BufferGeometry | null = null
function softIco() {
  if (_softIco) return _softIco
  const g = new THREE.IcosahedronGeometry(1, 0)
  const p = g.attributes.position, n = g.attributes.normal
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, y, z) || 1
    n.setXYZ(i, x / l, y / l, z / l)
  }
  return (_softIco = g)
}

export function sage(seed: number) {
  const r = rand(seed)
  const a = new Asm()
  const bark = '#6e5a44'
  const n = 4 + Math.floor(r() * 2)
  const leaf: ColorFn = (() => {
    const dk = C('#76805f'), lt = [C('#9aa384'), C('#aab091'), C('#b9bea3')]
    return (q, nn, out) => {
      mixInto(out, dk, lt[Math.abs(Math.floor(q.x * 7 + q.z * 5)) % 3], (q.y - 0.18) / 0.45)
      if (nn.y < -0.2) out.lerp(dk, 0.4)
    }
  })()
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + r() * 0.7
    const d = i === 0 ? 0 : 0.3 + r() * 0.14
    const tx = Math.cos(ang) * d, tz = Math.sin(ang) * d, ty = 0.42 + r() * 0.16 - d * 0.25
    // the stem forks out to each puff
    a.beam([0, 0, 0], [tx * 0.8, ty - 0.12, tz * 0.8], 0.03, bark, 4)
    const sx = 0.3 + r() * 0.12
    a.add(softIco(), leaf, { pos: [tx, ty, tz], rot: [0, r() * 3, 0], scale: [sx * 1.3, sx * 0.62, sx * 1.1] })
  }
  a.cyl(0.05, 0.07, 0.2, bark, [0, 0.08, 0], 0, 5)
  return a.build()
}

/** Golden prairie grass poking through the snow (~0.7 m). */
export function grass(seed: number) {
  const r = rand(seed)
  const a = new Asm()
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + r() * 0.5
    const tilt = 0.25 + r() * 0.35
    const h = 0.45 + r() * 0.35
    a.cone(0.045, h, i % 3 ? PAL.gold : PAL.goldDk, [Math.cos(ang) * 0.08, h / 2, Math.sin(ang) * 0.08], [tilt * Math.sin(ang), 0, -tilt * Math.cos(ang)], 4)
  }
  return a.build()
}

/** A tumbleweed caught against something (~1 m ball of twigs). */
/**
 * Soapweed yucca (~1 m): a rosette of stiff olive sword leaves fanning out from the ground, paler at the tips, and
 * last summer's dry flower stalk standing out of it with a few split seed pods.
 */
export function yucca(seed: number) {
  const r = rand(seed)
  const a = new Asm()
  const leaf = C('#6f7d4f'), tip = C('#aeb07d')
  const col: ColorFn = (q, _n, out) => mixInto(out, leaf, tip, (q.y - 0.15) / 0.5)
  const n = 12
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + r() * 0.3
    const tilt = 0.25 + (i % 3) * 0.28 + r() * 0.15
    const len = 0.55 + r() * 0.25
    // a flat blade: a thin box leaning out from the heart of the rosette
    a.at([0, 0.08, 0], [0, -ang, 0], () => a.box(0.05, len, 0.012, col, [Math.sin(tilt) * len * 0.5, Math.cos(tilt) * len * 0.5, 0], [0, 0, -tilt]))
  }
  // the dry stalk with its pods
  const lean = (r() - 0.5) * 0.2
  a.cyl(0.018, 0.026, 1.35, '#b49a6a', [0, 0.72, 0], [lean, 0, lean * 0.5], 4)
  for (let i = 0; i < 4; i++) {
    const y = 0.98 + i * 0.11, ang = i * 2.4
    a.cone(0.035, 0.12, i % 2 ? '#c9b07e' : '#a88b5a', [Math.cos(ang) * 0.06 + lean * y * 0.5, y, Math.sin(ang) * 0.06 + lean * y], [Math.PI, 0, 0], 4)
  }
  return a.build()
}

/**
 * A clump of prickly pear (~0.7 m): flat oval pads growing out of one another, gone purple-green in the cold, a few
 * red fruits on their rims. Snow settles on the pads' upper edges.
 */
export function pricklyPear(seed: number) {
  const r = rand(seed)
  const a = new Asm()
  const pad = (x: number, y: number, z: number, yaw: number, roll: number, k: number, hue: number) => {
    const c = hue ? '#6e8150' : '#7a6f5c'
    a.add(softIco(), c, { pos: [x, y, z], rot: [0, yaw, roll], scale: [0.2 * k, 0.24 * k, 0.05 * k] })
    return [x + Math.sin(roll) * -0.22 * k * Math.cos(yaw), y + Math.cos(roll) * 0.22 * k, z + Math.sin(roll) * 0.22 * k * Math.sin(yaw)] as const
  }
  const n = 3 + Math.floor(r() * 2)
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + r()
    const x = Math.cos(ang) * 0.22, z = Math.sin(ang) * 0.22
    const yaw = ang + Math.PI / 2 + (r() - 0.5) * 0.6
    const roll = (r() - 0.5) * 0.7
    const [tx, ty, tz] = pad(x, 0.2, z, yaw, roll, 1, i % 2)
    // a second, smaller pad on top of most of them
    if (r() < 0.75) {
      const [fx, fy, fz] = pad(tx, ty + 0.12, tz, yaw + (r() - 0.5) * 0.8, roll + (r() - 0.5) * 0.9, 0.75, (i + 1) % 2)
      if (r() < 0.6) a.add(softIco(), '#a8324a', { pos: [fx, fy + 0.04, fz], scale: [0.035, 0.05, 0.035] })
    }
  }
  return a.build()
}

/** A bleached bison skull lying in the grass (~0.7 m across the horns). */
export function skull() {
  const a = new Asm()
  const bone = '#ebe3d3', boneDk = '#cfc4ae', horn = '#3b3531'
  a.blob([0.22, 0.17, 0.26], bone, [0, 0.14, 0], [0.15, 0, 0], 1, { bare: true })
  a.box(0.2, 0.12, 0.26, boneDk, [0, 0.09, 0.24], [0.25, 0, 0], { bare: true })
  for (const s of [-1, 1]) {
    a.blob(0.045, '#3d342c', [s * 0.09, 0.2, 0.17], 0, 0, { bare: true })
    a.beam([s * 0.16, 0.2, -0.05], [s * 0.31, 0.27, -0.02], 0.045, horn, 5, { bare: true })
    a.cone(0.042, 0.16, horn, [s * 0.34, 0.34, -0.02], [0, 0, -s * 0.35], 5, { bare: true })
  }
  return a.build()
}

export function tumbleweed() {
  const a = new Asm()
  a.blob(0.5, '#b39a6c', [0, 0.45, 0], 0, 1)
  const r = rand(77)
  for (let i = 0; i < 10; i++) {
    const t = r() * Math.PI * 2, p = Math.acos(2 * r() - 1)
    const d: [number, number, number] = [Math.sin(p) * Math.cos(t), Math.cos(p), Math.sin(p) * Math.sin(t)]
    a.beam([d[0] * 0.2, 0.45 + d[1] * 0.2, d[2] * 0.2], [d[0] * 0.62, 0.45 + d[1] * 0.62, d[2] * 0.62], 0.025, '#8f7650', 3)
  }
  return a.build()
}

export function stump() {
  const a = new Asm()
  a.cyl(0.42, 0.55, 0.6, PAL.bark, [0, 0.3, 0], 0, 8)
  a.cyl(0.36, 0.36, 0.04, '#d9b98e', [0, 0.61, 0], 0, 8, { bare: true })
  a.cone(0.75, 0.4, PAL.barkDk, [0, 0.12, 0], 0, 8)
  return a.build()
}

/** A pile of cut logs (~2.4 m long). */
export function logPile() {
  const a = new Asm()
  const rows: [number, number][] = [[-0.42, 0.2], [0, 0.2], [0.42, 0.2], [-0.21, 0.56], [0.21, 0.56], [0, 0.92]]
  rows.forEach(([x, y], i) => {
    a.cyl(0.2, 0.2, 2.4 - (i % 2) * 0.2, PAL.bark, [x, y, 0], [Math.PI / 2, 0, 0], 7)
    a.cyl(0.17, 0.17, 2.41 - (i % 2) * 0.2, '#e0c49a', [x, y, 0], [Math.PI / 2, 0, 0], 7, { bare: true })
  })
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Rock

function roughCyl(rt: number, rb: number, h: number, rings: number, seed: number, amount = 0.07) {
  const g = roughen(new THREE.CylinderGeometry(rt, rb, h, 9, rings), amount, 3.1, seed)
  g.computeVertexNormals()
  return g
}

/**
 * A spire's column (see spire), unit size: the fluted, eroded, leaning 20-sided cylinder of 16 rings the prop is built
 * round, welded and indexed, and what the prop's ledges and tip go on with (its random stream and its shape).
 * The layout fits the spire's colliders inside it.
 */
export function spireColumn(seed: number, kind: 'point' | 'broken' | 'chunky' = 'point') {
  const r = rand(seed)
  const seg = 20, rings = 16
  const base = new THREE.CylinderGeometry(1, 1, 1, seg, rings)
  base.deleteAttribute('normal')
  base.deleteAttribute('uv')
  const g = mergeVertices(base)
  const p = g.attributes.position
  const topR = kind === 'point' ? 0.1 : kind === 'broken' ? 0.46 : 0.6
  const bow = kind === 'point' ? 1.35 : 0.9
  const leanX = (r() - 0.5) * (kind === 'chunky' ? 0.25 : 0.55), leanZ = (r() - 0.5) * (kind === 'chunky' ? 0.25 : 0.55)
  const flutes = 5 + Math.floor(r() * 3), ph = r() * 6, frac = r() * 6
  const H = kind === 'broken' ? 0.95 : 1
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i)
    const t = p.getY(i) + 0.5 // 0 at the foot, 1 at the top
    const rad = Math.hypot(x, z) // 1 on the walls, less on the caps
    const ang = Math.atan2(z, x)
    let R = 1 + (topR - 1) * Math.pow(t, bow)
    // erosion bands: bulges and waists up the column
    R *= 1 + 0.1 * Math.sin(t * 12 + ph) + 0.05 * Math.sin(t * 27 + ph * 2)
    // vertical joints: deep grooves between rounded columns
    const fl = Math.pow(Math.abs(Math.sin(ang * flutes * 0.5 + 1.2 * Math.sin(t * 4 + ph))), 0.55)
    R *= 1 - 0.19 * (1 - fl) - 0.05 * Math.sin(ang * 3 + ph)
    // the foot flares into the scree
    R *= 1 + 0.22 * Math.max(0, 1 - t * 7)
    // knobbly, jointed surface (faceted below, so every face catches the light differently)
    R *= 1 + 0.06 * Math.sin(ang * 7 + t * 23 + ph) * Math.sin(t * 17 - ang * 3 + frac)
    let y = t * H
    // the snapped top slants
    if (kind === 'broken' && t > 0.999) y -= 0.05 * (1 + Math.cos(ang - frac)) * rad
    if (kind === 'chunky' && t > 0.999) y -= 0.03 * Math.abs(Math.sin(ang * 2 + frac)) * rad
    const lean = Math.pow(t, 1.6)
    p.setXYZ(i, leanX * lean + Math.cos(ang) * R * rad, y, leanZ * lean + Math.sin(ang) * R * rad)
  }
  // no smoothed normals: Asm.add facets it
  g.deleteAttribute('normal')
  return { g, r, topR, bow, H, leanX, leanZ }
}

/**
 * A weathered granite needle, unit size (base radius ~1, height 1): one tall column that tapers and leans as it
 * rises, fluted by vertical joints and pinched by erosion bands, with a couple of snowy ledges. `kind`: 'point'
 * ends in a jagged tip, 'broken' is snapped off on a slant at 0.95 of its height (a perch for the eagle's nest),
 * 'chunky' is a thick blocky tower. Scale it per instance (about w × h × w).
 */
export function spire(seed: number, kind: 'point' | 'broken' | 'chunky' = 'point') {
  const { g, r, topR, bow, H, leanX, leanZ } = spireColumn(seed, kind)
  const a = new Asm()
  const lo = C('#5d514b'), mid = C('#9c877b'), hi = C('#bea795'), band = C('#7c6a61')
  const col: ColorFn = (q, n, out) => {
    mixInto(out, lo, mid, q.y * 2.6)
    const s = Math.sin(q.y * 31 + seed) + 0.5 * Math.sin(q.y * 67 + q.x * 3 + seed)
    if (s > 0.95) out.lerp(band, 0.5)
    else if (s < -0.95) out.lerp(hi, 0.45)
    // the sun-facing (north-west) flank reads warmer and lighter
    if (n.x * 0.62 + n.z * 0.77 < -0.3) out.lerp(hi, 0.2)
    if (n.y < -0.3) out.lerp(lo, 0.35)
  }
  a.add(g, col)
  // snowy ledges: a couple of small shelves sticking out of the column
  const ledges = kind === 'chunky' ? 2 : 1 + Math.floor(r() * 2)
  for (let i = 0; i < ledges; i++) {
    const t = 0.32 + r() * 0.4
    const R = (1 + (topR - 1) * Math.pow(t, bow)) * 0.95
    const ang = r() * Math.PI * 2, lean = Math.pow(t, 1.6)
    a.cyl(R * 0.55, R * 0.62, 0.014, '#9a8a80', [leanX * lean + Math.cos(ang) * R * 0.55, t * H, leanZ * lean + Math.sin(ang) * R * 0.55], [0, r() * 3, 0], 7)
  }
  if (kind === 'point') {
    // a jagged little tip on top
    a.cone(0.12, 0.06, '#9d8c82', [leanX, 0.995, leanZ], [0.15, r() * 3, -0.1], 5)
  }
  return a.build()
}

/**
 * A segment of butte cliff, unit size (1 wide along x, 1 tall, ~0.45 deep, its face toward +z): fluted, lumpy
 * sandstone-and-granite wall in soft horizontal strata, with an uneven crest that rounds over (and holds snow),
 * wobbly side edges so neighbouring segments knit together, and bulging rock at the foot. Scale it to the cliff
 * (non-uniformly, about 9 × h × 5 m).
 */
export function cliffFace(seed: number) {
  const r = rand(seed)
  const box = new THREE.BoxGeometry(1.04, 1, 0.44, 14, 18, 3)
  box.deleteAttribute('normal')
  box.deleteAttribute('uv')
  const g = mergeVertices(box)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const fx = Math.abs(x) > 0.519 ? Math.sign(x) : 0
    const fy = y > 0.499 ? 1 : y < -0.499 ? -1 : 0
    const fz = Math.abs(z) > 0.219 ? Math.sign(z) : 0
    if (fy < 0) continue
    const u = fz ? x : z
    const rib = Math.pow(Math.abs(Math.sin(u * 21 + 1.4 * Math.sin(y * 7 + seed) + seed)), 0.5) - 0.6
    const lump = Math.sin(x * 9 + seed) * Math.cos(y * 6.5 - seed) + 0.5 * Math.sin(x * 17 + y * 11 + seed * 2)
    const band = Math.sin(y * 34 + 1.5 * Math.sin(u * 6 + seed))
    const d = 0.06 * rib + 0.05 * lump + 0.018 * band
    const len = Math.hypot(fx, fy, fz) || 1
    x += (fx / len) * d
    y += (fy / len) * d * 0.6
    z += (fz / len) * d
    if (fy > 0) y += 0.05 * Math.sin(x * 11 + seed * 3) + 0.03 * Math.sin(x * 23 + seed)
    const t = Math.min(1, Math.max(0, (y + 0.5 - 0.8) / 0.2))
    z -= Math.sign(z) * t * t * 0.09
    p.setXYZ(i, x, y, z)
  }
  g.computeVertexNormals()
  const cream = C('#cbbcae'), buff = C('#ad9b8e'), rust = C('#9e7d72'), grey = C('#8c8079'), dark = C('#5f524d')
  const col: ColorFn = (q, n, out) => {
    const v = Math.sin(q.y * 25 + seed * 0.3) + 0.5 * Math.sin(q.y * 61 + q.x * 4 + seed)
    out.copy(buff)
    if (v > 0.9) out.lerp(cream, Math.min(1, (v - 0.9) * 1.6))
    else if (v < -0.9) out.lerp(rust, Math.min(1, (-v - 0.9) * 1.4))
    else if (v > 0.2 && v < 0.45) out.lerp(grey, 0.35)
    if (n.z < 0.6 && n.y < 0.5 && Math.abs(n.x) < 0.8) out.lerp(dark, 0.22)
    if (n.y < -0.25) out.lerp(dark, 0.35)
    out.multiplyScalar(0.94 + 0.08 * Math.sin(q.x * 37 + q.y * 23))
  }
  const a = new Asm()
  a.add(g, col, { pos: [0, 0.5, -0.06] })
  for (let i = 0; i < 2; i++) {
    a.add(roughen(new THREE.IcosahedronGeometry(1, 2), 0.12, 2.6, seed + i * 7), col, { pos: [-0.25 + i * 0.5 + (r() - 0.5) * 0.15, 0.12 + r() * 0.08, 0.17], scale: [0.16 + r() * 0.06, 0.3 + r() * 0.15, 0.1] })
  }
  return a.build()
}

/** A fallen pine trunk with snapped branch stubs (~9 m long along x). */
export function fallenLog(seed: number) {
  const r = rand(seed)
  const a = new Asm()
  a.cyl(0.32, 0.42, 9, barkGrad, [0, 0.38, 0], [0, 0, Math.PI / 2], 7)
  a.cyl(0.33, 0.33, 0.04, '#d9b98e', [4.5, 0.38, 0], [0, 0, Math.PI / 2], 7, { bare: true })
  a.cone(0.75, 0.9, PAL.barkDk, [-4.7, 0.5, 0], [0, 0, Math.PI / 2], 6)
  for (let i = 0; i < 5; i++) {
    const x = -3 + i * 1.5 + r() * 0.4, ang = r() * Math.PI * 2
    a.beam([x, 0.4, 0], [x + 0.2, 0.4 + Math.sin(ang) * 0.7, Math.cos(ang) * 0.7], 0.05, '#7a6a5c', 4)
  }
  return a.build()
}

/** A hoodoo: a slender column wearing a wider cap rock, unit height. */
export function hoodoo(seed: number) {
  const a = new Asm()
  const col = strata('#bf9d7f', '#8f725f', '#d8c2ad', 40, seed)
  a.add(roughCyl(0.42, 0.75, 0.55, 8, seed, 0.06), col, { pos: [0, 0.275, 0] })
  a.add(roughCyl(0.3, 0.42, 0.3, 5, seed + 3, 0.05), col, { pos: [0.02, 0.7, 0] })
  a.rock([0.85, 0.16, 0.75], strata(PAL.granite, PAL.graniteDk, PAL.graniteLt, 30, seed), [0.06, 0.9, 0.02], 0.3, seed + 5, 1)
  return a.build()
}

const boulderCol: ColorFn = (() => {
  const lo = C(PAL.graniteDk), mid = C(PAL.granite), hi = C(PAL.graniteLt)
  return (p, n, out) => {
    mixInto(out, lo, mid, (p.y + 0.6) / 0.8)
    if (n.x * 0.62 + n.z * 0.77 < -0.4) out.lerp(hi, 0.35) // sun-facing (north-west) side a little lighter
  }
})()
/** A granite boulder, unit radius. */
export function boulder(seed: number) {
  const a = new Asm()
  a.rock([1, 0.72, 0.9], boulderCol, [0, 0.35, 0], 0, seed, 1)
  return a.build()
}

/** A low layered granite outcrop slab (unit ~3 × 0.6 × 2). */
export function slab(seed: number) {
  const a = new Asm()
  const g = roughen(new THREE.BoxGeometry(3, 0.55, 2, 5, 2, 4), 0.12, 1.6, seed)
  g.computeVertexNormals()
  a.add(g, strata(PAL.granite, PAL.graniteDk, PAL.graniteLt, 9, seed), { pos: [0, 0.2, 0] })
  const g2 = roughen(new THREE.BoxGeometry(2, 0.4, 1.4, 4, 1, 3), 0.1, 1.9, seed + 2)
  g2.computeVertexNormals()
  a.add(g2, strata(PAL.graniteLt, PAL.graniteDk, PAL.granite, 9, seed), { pos: [0.4, 0.62, -0.1], rot: [0, 0.4, 0.05] })
  return a.build()
}

/** A small angular scree stone, unit radius. */
export function scree() {
  const a = new Asm()
  a.add(new THREE.DodecahedronGeometry(1, 0), PAL.granite, { scale: [1, 0.55, 0.85], pos: [0, 0.25, 0] })
  return a.build()
}

/** A trail cairn (~1.4 m): stones stacked by hikers. */
export function cairn(seed: number) {
  const r = rand(seed)
  const a = new Asm()
  const stones: [number, number, number, number][] = [[0.46, 0.22, 0.4, 0.2], [0.38, 0.2, 0.33, 0.56], [0.31, 0.18, 0.28, 0.88], [0.24, 0.16, 0.21, 1.15], [0.15, 0.17, 0.14, 1.38]]
  const cols = [PAL.granite, PAL.graniteLt, PAL.graniteDk, PAL.granite, PAL.graniteLt]
  stones.forEach(([sx, sy, sz, y], i) => a.rock([sx, sy, sz], cols[i], [(r() - 0.5) * 0.06, y, (r() - 0.5) * 0.06], r() * 3, seed + i, 0))
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Frontier kit

/** One 3 m bay of split-rail fence along local x (post at x = −1.5). */
export function fence() {
  const a = new Asm()
  a.post(0.16, 1.3, 0.16, PAL.weathered, [-1.5, -0.1, 0])
  a.bar([-1.55, 0.5, 0.02], [1.55, 0.55, -0.02], 0.13, 0.1, PAL.timberLt)
  a.bar([-1.55, 0.98, -0.02], [1.55, 0.95, 0.02], 0.13, 0.1, PAL.weathered)
  return a.build()
}

export function crate() {
  const a = new Asm()
  a.box(0.9, 0.62, 0.62, PAL.timberLt, [0, 0.31, 0])
  for (const x of [-0.42, 0.42]) a.box(0.07, 0.64, 0.64, PAL.timberDk, [x, 0.31, 0])
  a.box(0.92, 0.07, 0.64, PAL.timberDk, [0, 0.31, 0])
  return a.build()
}

/** A red crate of dynamite with TNT spelled out on its front (+z) and back. */
export function tnt() {
  const a = new Asm()
  a.box(0.76, 0.5, 0.46, PAL.red, [0, 0.25, 0])
  a.box(0.78, 0.06, 0.48, PAL.redDk, [0, 0.47, 0])
  for (const side of [1, -1]) {
    a.push([0, 0.24, side * 0.235], side === 1 ? 0 : Math.PI)
    const w = PAL.white, t = 0.035, h = 0.2, y = 0
    const T = (x: number) => {
      a.box(0.15, t, 0.01, w, [x, y + h / 2 - t / 2, 0])
      a.box(t, h, 0.01, w, [x, y, 0])
    }
    T(-0.22)
    a.box(t, h, 0.01, w, [-0.06, y, 0])
    a.box(t, h, 0.01, w, [0.06, y, 0])
    a.box(t, 0.23, 0.01, w, [0, y, 0], [0, 0, 0.55])
    T(0.22)
    a.pop()
  }
  for (let i = 0; i < 3; i++) {
    a.cyl(0.05, 0.05, 0.3, '#c8402f', [-0.12 + i * 0.12, 0.6, 0.02], 0, 6)
    a.beam([-0.12 + i * 0.12, 0.75, 0.02], [-0.1 + i * 0.13, 0.86, 0.05], 0.008, PAL.black, 3)
  }
  return a.build()
}

export function barrel() {
  const a = new Asm()
  a.cyl(0.3, 0.27, 0.92, PAL.timber, [0, 0.46, 0], 0, 10)
  for (const y of [0.16, 0.76]) a.cyl(0.31, 0.31, 0.06, PAL.ironDk, [0, y, 0], 0, 10)
  return a.build()
}

/** A timber post with a hanging lantern (glows). */
export function lanternPost() {
  const a = new Asm()
  a.post(0.16, 2.7, 0.16, PAL.timberDk, [0, -0.15, 0])
  a.bar([0, 2.45, 0], [0.62, 2.45, 0], 0.08, 0.1, PAL.timberDk)
  a.beam([0.55, 2.4, 0], [0.55, 2.2, 0], 0.012, PAL.ironDk, 3)
  a.box(0.24, 0.05, 0.24, PAL.ironDk, [0.55, 2.18, 0])
  a.box(0.24, 0.05, 0.24, PAL.ironDk, [0.55, 1.86, 0])
  a.box(0.16, 0.27, 0.16, PAL.lantern, [0.55, 2.02, 0], 0, { glow: true, intensity: 3.2 })
  a.cone(0.16, 0.12, PAL.ironDk, [0.55, 2.27, 0], 0, 4)
  return a.build()
}

/** A trail signpost with arrow boards pointing different ways. */
export function signpost(seed: number) {
  const r = rand(seed)
  const a = new Asm()
  a.post(0.13, 2.5, 0.13, PAL.timberDk, [0, -0.15, 0])
  for (let i = 0; i < 3; i++) {
    const yaw = (r() - 0.5) * 2.6 + (i % 2 ? Math.PI : 0)
    a.at([0, 1.55 + i * 0.32, 0], yaw, () => {
      a.box(0.95, 0.22, 0.05, i % 2 ? PAL.timberLt : PAL.weathered, [0.5, 0, 0])
      a.box(0.16, 0.16, 0.05, i % 2 ? PAL.timberLt : PAL.weathered, [1.0, 0, 0], [0, 0, Math.PI / 4])
    })
  }
  a.cone(0.11, 0.12, PAL.timberDk, [0, 2.42, 0], 0, 4)
  return a.build()
}

/** A freshly cut granite block (~1.6 × 1 × 1.1) with a row of drill marks on one face. */
export function block() {
  const a = new Asm()
  a.box(1.6, 1.0, 1.1, PAL.graniteCut, [0, 0.5, 0])
  for (let i = 0; i < 7; i++) a.box(0.035, 0.9, 0.02, '#a8968a', [-0.66 + i * 0.22, 0.5, 0.555])
  return a.build()
}

/** Two or three cut blocks stacked a little askew, as they come off the quarry floor. */
export function blockStack(n: number, seed: number) {
  const r = rand(seed)
  const a = new Asm()
  for (let k = 0; k < n; k++) {
    const s = 1 - k * 0.09
    a.at([(r() - 0.5) * 0.3, k * 0.98, (r() - 0.5) * 0.25], (r() - 0.5) * 0.35, () => {
      a.box(1.6 * s, 1.0, 1.1 * s, k % 2 ? '#d4c2b4' : PAL.graniteCut, [0, 0.5, 0])
      for (let i = 0; i < 6; i++) a.box(0.035, 0.9, 0.02, '#a8968a', [(-0.62 + i * 0.25) * s, 0.5, 0.555 * s])
    })
  }
  return a.build()
}

/** An iron ore cart on its wheels, heaped with ore. */
export function oreCart() {
  const a = new Asm()
  a.cyl(0.78, 0.6, 0.7, PAL.iron, [0, 0.72, 0], Math.PI / 4, 4)
  a.cyl(0.82, 0.82, 0.07, PAL.rust, [0, 1.07, 0], Math.PI / 4, 4)
  for (const x of [-0.45, 0.45]) for (const z of [-0.42, 0.42]) a.cyl(0.2, 0.2, 0.09, PAL.ironDk, [x * 1.05, 0.22, z], [0, 0, Math.PI / 2], 8)
  a.box(1.0, 0.12, 0.9, PAL.ironDk, [0, 0.36, 0])
  for (let i = 0; i < 4; i++) a.rock([0.34, 0.22, 0.3], i % 2 ? '#5d4f46' : '#73625a', [(i % 2 ? 0.2 : -0.2), 1.12, i < 2 ? -0.2 : 0.2], i, 11 + i, 0)
  return a.build()
}

/** A rail flatcar loaded with a cut block. */
export function flatcar() {
  const a = new Asm()
  a.box(2.0, 0.16, 3.4, PAL.timber, [0, 0.62, 0])
  for (const z of [-1.1, 1.1]) {
    a.box(1.5, 0.22, 0.6, PAL.ironDk, [0, 0.42, z])
    for (const x of [-0.6, 0.6]) a.cyl(0.24, 0.24, 0.1, PAL.iron, [x, 0.25, z], [0, 0, Math.PI / 2], 8)
  }
  a.box(1.5, 1.0, 2.0, PAL.graniteCut, [0, 1.2, 0.2])
  a.box(0.9, 0.7, 0.8, PAL.graniteCut, [0.1, 1.05, -1.2])
  return a.build()
}

export function sleeper() {
  const a = new Asm()
  a.box(2.0, 0.12, 0.26, PAL.timberDk, [0, 0.04, 0])
  return a.build()
}

export function hitchingPost() {
  const a = new Asm()
  for (const x of [-1.2, 1.2]) a.post(0.16, 1.25, 0.16, PAL.weathered, [x, -0.1, 0])
  a.beam([-1.3, 1.05, 0], [1.3, 1.05, 0], 0.07, PAL.timberLt, 6)
  a.box(0.6, 0.35, 0.4, PAL.timber, [1.6, 0.17, 0.3])
  return a.build()
}

/** A wooden bucket with an iron bail. */
export function bucket() {
  const a = new Asm()
  a.cyl(0.18, 0.15, 0.32, PAL.timberLt, [0, 0.16, 0], 0, 8)
  a.cyl(0.185, 0.185, 0.03, PAL.ironDk, [0, 0.27, 0], 0, 8)
  a.torus(0.18, 0.012, Math.PI, PAL.ironDk, [0, 0.32, 0], 0, [3, 8])
  return a.build()
}

/** A rope coil lying on the ground. */
export function ropeCoil() {
  const a = new Asm()
  for (let i = 0; i < 3; i++) a.torus(0.26 - i * 0.025, 0.045, Math.PI * 2, PAL.rope, [0, 0.05 + i * 0.07, 0], [Math.PI / 2, 0, 0], [4, 14])
  return a.build()
}

/** A burrow mound of bare earth with its dark hole (prairie dog town). */
export function burrow() {
  const a = new Asm()
  a.cone(1.0, 0.38, PAL.dirt, [0, 0.12, 0], 0, 9, { bare: true })
  a.cyl(0.17, 0.17, 0.05, PAL.black, [0, 0.31, 0], 0, 8, { bare: true })
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Critters (bare material: no snow on their backs)

/** A golden eagle soaring, wings spread (~2.6 m span), facing +z. */
export function eagle() {
  const a = new Asm()
  const brown = '#4a3426', dark = '#2f2119'
  a.blob([0.2, 0.18, 0.62], brown, [0, 0, 0], 0, 1, { bare: true })
  a.blob(0.14, PAL.white, [0, 0.06, 0.58], 0, 1, { bare: true })
  a.cone(0.05, 0.16, '#e2b23a', [0, 0.04, 0.74], [Math.PI / 2, 0, 0], 5, { bare: true })
  a.box(0.34, 0.03, 0.32, PAL.white, [0, 0, -0.66], 0, { bare: true })
  for (const s of [-1, 1]) {
    a.box(1.05, 0.05, 0.46, brown, [s * 0.62, 0.05, 0.02], [0, 0, s * 0.1], { bare: true })
    a.box(0.5, 0.04, 0.34, dark, [s * 1.36, 0.14, -0.04], [0, s * 0.12, s * 0.18], { bare: true })
  }
  return a.build()
}

/** A bighorn ram's body (head is separate so it can bob), facing +z; neck top at (0, 1.18, 0.55). */
export function bighornBody() {
  const a = new Asm()
  const coat = '#9a7656', light = '#d9ccb8', leg = '#6e5440'
  a.blob([0.36, 0.34, 0.62], coat, [0, 0.86, 0], 0, 1, { bare: true })
  a.blob([0.27, 0.27, 0.16], light, [0, 0.9, -0.55], 0, 1, { bare: true })
  a.blob([0.3, 0.16, 0.5], light, [0, 0.66, 0.02], 0, 1, { bare: true })
  for (const x of [-0.18, 0.18]) for (const z of [-0.38, 0.4]) {
    a.cyl(0.055, 0.045, 0.62, leg, [x, 0.36, z], 0, 5, { bare: true })
    a.cyl(0.045, 0.04, 0.12, light, [x, 0.06, z], 0, 5, { bare: true })
  }
  a.beam([0, 0.95, 0.42], [0, 1.18, 0.58], 0.15, coat, 6, { bare: true })
  return a.build()
}
/** A bighorn ram's head with curled horns, pivoting at the neck (origin). */
export function bighornHead() {
  const a = new Asm()
  a.blob([0.15, 0.16, 0.27], '#9a7656', [0, 0.04, 0.12], 0, 1, { bare: true })
  a.blob([0.11, 0.1, 0.12], '#d9ccb8', [0, -0.02, 0.33], 0, 1, { bare: true })
  for (const s of [-1, 1]) a.torus(0.15, 0.055, Math.PI * 1.55, '#cbb48a', [s * 0.13, 0.13, 0.0], [0, s * 0.25 + Math.PI / 2, 0.4], [5, 10], { bare: true })
  return a.build()
}

/** A prairie dog standing up on its haunches (~0.45 m). */
export function prairieDog() {
  const a = new Asm()
  const fur = '#b8925e'
  a.blob([0.12, 0.2, 0.11], fur, [0, 0.2, 0], 0, 1, { bare: true })
  a.blob([0.085, 0.08, 0.09], fur, [0, 0.43, 0.02], 0, 1, { bare: true })
  a.blob([0.035, 0.03, 0.03], '#3a2a1e', [0, 0.42, 0.1], 0, 0, { bare: true })
  for (const s of [-1, 1]) a.blob([0.03, 0.06, 0.03], '#a8804e', [s * 0.07, 0.3, 0.07], 0, 0, { bare: true })
  return a.build()
}

/** A pack mule (body; the head is separate), facing +z; neck top at (0, 1.65, 0.75). */
export function muleBody() {
  const a = new Asm()
  const coat = '#7d6858', dk = '#5a4a3e'
  a.blob([0.42, 0.42, 0.86], coat, [0, 1.25, 0], 0, 1, { bare: true })
  for (const x of [-0.24, 0.24]) for (const z of [-0.55, 0.55]) a.cyl(0.08, 0.06, 1.0, dk, [x, 0.5, z], 0, 6, { bare: true })
  a.beam([0, 1.4, 0.6], [0, 1.68, 0.8], 0.17, coat, 6, { bare: true })
  a.beam([0, 1.3, -0.8], [0, 0.8, -0.95], 0.05, dk, 4, { bare: true })
  // pack saddle with two canvas bags
  a.box(0.7, 0.12, 0.8, PAL.timber, [0, 1.7, 0], 0, { bare: true })
  for (const s of [-1, 1]) a.box(0.26, 0.5, 0.62, PAL.canvasDk, [s * 0.5, 1.45, 0], 0, { bare: true })
  return a.build()
}
export function muleHead() {
  const a = new Asm()
  a.blob([0.15, 0.19, 0.36], '#7d6858', [0, 0.02, 0.2], 0, 1, { bare: true })
  a.blob([0.12, 0.12, 0.13], '#b8a898', [0, -0.06, 0.48], 0, 1, { bare: true })
  for (const s of [-1, 1]) a.cone(0.06, 0.36, '#5a4a3e', [s * 0.09, 0.3, 0.0], [-0.25, 0, s * 0.3], 5, { bare: true })
  return a.build()
}

/** A faceted, flattened puff of smoke (instanced: each one rises, drifts, swells and fades by scale). */
export function puff() {
  const a = new Asm()
  a.add(new THREE.IcosahedronGeometry(1, 0), '#e6e0d8', { scale: [1, 0.68, 0.9], bare: true })
  a.add(new THREE.IcosahedronGeometry(0.7, 0), '#efeae3', { pos: [0.45, 0.2, -0.2], rot: [0.4, 0.8, 0], scale: [1, 0.7, 0.9], bare: true })
  return a.build()
}

/** A raven perched (~0.55 m), facing +z (bare). */
export function raven() {
  const a = new Asm()
  const k = '#1d1b22', k2 = '#2c2a33'
  a.blob([0.13, 0.13, 0.24], k, [0, 0.22, 0], [0.3, 0, 0], 1, { bare: true })
  a.blob([0.09, 0.09, 0.1], k2, [0, 0.36, 0.18], 0, 1, { bare: true })
  a.cone(0.035, 0.13, '#3a3a40', [0, 0.35, 0.31], [Math.PI / 2, 0, 0], 4, { bare: true })
  a.box(0.12, 0.03, 0.22, k, [0, 0.17, -0.27], [0.35, 0, 0], { bare: true })
  for (const s of [-1, 1]) {
    a.box(0.05, 0.07, 0.26, k2, [s * 0.12, 0.24, -0.02], [0.25, 0, 0], { bare: true })
    a.cyl(0.012, 0.012, 0.12, '#4a4a50', [s * 0.05, 0.05, 0.02], 0, 3, { bare: true })
  }
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Backdrop rock (no colliders: these stand on the hills past the walls)

/**
 * A granite fin, unit size (1 wide along x, 1 tall, ~0.34 thick): a slab of jointed rock with a ragged crest of
 * two or three peaks, thinning toward its top. Scale it about 12–24 × 14–32 × 4–7 m.
 */
export function fin(seed: number) {
  const r = rand(seed)
  const box = new THREE.BoxGeometry(1, 1, 0.34, 12, 9, 2)
  box.deleteAttribute('normal')
  box.deleteAttribute('uv')
  const g = mergeVertices(box)
  const p = g.attributes.position
  const pk = [(r() - 0.5) * 0.5, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9]
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i)
    const t = p.getY(i) + 0.5
    // the crest: a main peak and two lesser ones
    let top = 0.35
    pk.forEach((c, k) => (top = Math.max(top, (k ? 0.72 : 1) * (1 - Math.abs(x - c) * (k ? 2.6 : 1.7)))))
    top += 0.05 * Math.sin(x * 23 + seed)
    // (its foot runs on below the origin, so it stays buried on a slope)
    const y = t * (Math.max(0.3, top) + 0.14) - 0.14
    // thinner and narrower toward the top, joints across the face
    z *= 1 - 0.55 * t
    x *= 1 - 0.12 * t
    z += 0.035 * Math.sin(x * 19 + t * 7 + seed) + 0.02 * Math.sin(t * 31 + seed)
    p.setXYZ(i, x, y, z)
  }
  g.computeVertexNormals()
  const a = new Asm()
  a.add(g, strata('#a8928a', '#7a6962', '#c4ada0', 26, seed))
  return a.build()
}

/** A granite dome (exfoliating, like the domes of the Needles country), unit radius, its base at y = 0. */
export function dome(seed: number) {
  const g = roughen(new THREE.IcosahedronGeometry(1, 3), 0.07, 2.4, seed)
  const p = g.attributes.position
  // the lower half becomes a short skirt that stays buried on a slope
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) * 0.4)
  g.computeVertexNormals()
  const a = new Asm()
  a.add(g, strata('#b09a8f', '#84726a', '#cbb7aa', 9, seed))
  return a.build()
}
