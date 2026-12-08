/**
 * One-off landmarks of Sugarplum Hollow, each merged into a single prop (solid + glow) in its own local frame
 * (y = 0 at the ground, +Z toward the tree unless noted): the giant cupcake, the candy-cane arch, the brownie
 * cliff of the chocolate falls, the rock-candy grotto, the gumball machine, gingerbread cottages, the house
 * under construction, wafer bridges and the little vignettes (tea party, melted marshmallow snowman, wafer
 * sled, gingerbread campfire, candy-cane fence). Colours are baked (no accents) unless the prop is instanced.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Prop } from '../scatter'
import { roughen } from '../../materials'
import { build, caneGeo, crystalGeo, grng, gumdropGeo, lathe, mintBall, paintFaces, planarTube, swirlDisc, SPRINKLE_COLORS, type CPart, type V3 } from './geo'
import { COL, FROSTING_PROFILE, M, M3, pleatedWrapper, swirlLathe } from './props'

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const cyl = (rt: number, rb: number, h: number, seg = 10, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)
const sph = (r: number, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h)

/** Stripes along a box's height (for wafer layers). */
const layered = (w: number, h: number, d: number, bands: number, a: string, b: string) =>
  paintFaces(new THREE.BoxGeometry(w, h, d, 1, bands, 1), (c, _n, out) => out.set(Math.floor(((c.y + h / 2) / h) * bands) % 2 ? b : a))

// ---- the giant cupcake -------------------------------------------------------------------------------------------
export function giantCupcake(): { prop: Prop; candles: V3[] } {
  const S = 11.5
  const parts: CPart[] = [
    // saturated candy-pink and white pleats, a chocolate cake band, pale frosting and a big glossy cherry, so the
    // silhouette holds against the pastel mountains behind it
    { geo: pleatedWrapper(7.4, 9.5, 9.2, 22, '#ff3f8e', '#fffaf5') },
    { geo: new THREE.TorusGeometry(9.5, 0.3, 6, 44), color: '#fffaf5', rot: [Math.PI / 2, 0, 0], pos: [0, 9.2, 0] },
    { geo: cyl(10.0, 9.6, 1.2, 40), color: '#4a2716', pos: [0, 9.75, 0] },
    { geo: swirlLathe(FROSTING_PROFILE.map(([r, y]) => [r * S, y * S] as [number, number]), 40, 7, 0.055, 6 / S), color: '#ffd3e6' },
    { geo: sph(2.0, 22, 16), color: '#f0122f', pos: [0, 23.2, 0] },
    { geo: sph(0.55, 8, 6), color: '#ff8a9e', pos: [-0.8, 24.2, 1.2] },
    { geo: planarTube([[0, 0], [0.3, 1.0], [0.9, 1.9], [1.6, 2.4]], 0.16, 6, (_s, _a, o) => o.set('#6a7d2c')), pos: [0, 24.9, 0] },
  ]
  // frosting drips over the cake rim
  const rand = grng(9)
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + rand() * 0.2
    parts.push({ geo: sph(0.55, 7, 6), color: '#ffd3e6', pos: [Math.cos(a) * 10.1, 9.4 - rand() * 0.5, Math.sin(a) * 10.1], scale: [1, 1.8 + rand() * 1.2, 0.8] })
  }
  // big sprinkles over the frosting
  const spr = new THREE.CapsuleGeometry(0.13, 0.9, 1, 5)
  for (let i = 0; i < 70; i++) {
    const t = 0.08 + rand() * 0.82
    const k = Math.min(FROSTING_PROFILE.length - 2, Math.floor(t * (FROSTING_PROFILE.length - 1)))
    const [r0, y0] = FROSTING_PROFILE[k], [r1, y1] = FROSTING_PROFILE[k + 1]
    const f = rand()
    const r = (r0 + (r1 - r0) * f) * S * 0.99, y = (y0 + (y1 - y0) * f) * S + 0.12
    const a = rand() * Math.PI * 2
    parts.push({ geo: spr, color: SPRINKLE_COLORS[i % SPRINKLE_COLORS.length], pos: [Math.cos(a) * r, y, Math.sin(a) * r], rot: [rand() * 3, rand() * 3, rand() * 3] })
  }
  // two rolled wafers stuck in the frosting
  const wafer = paintFaces(cyl(0.38, 0.38, 6, 10), (c, _n, out) => {
    const th = Math.atan2(c.z, c.x) / (Math.PI * 2)
    out.set(((th + c.y * 0.6) % 1 + 1) % 1 < 0.5 ? '#e2b36c' : '#6b3b22')
  })
  parts.push({ geo: wafer, pos: [3.6, 20.2, -2.0], rot: [0.3, 0, -0.42] })
  parts.push({ geo: wafer, pos: [-3.0, 19.6, -2.6], rot: [-0.2, 0, 0.5] })
  // birthday candles with glowing flames
  const candles: V3[] = [
    [-2.4, 19.2, 3.3],
    [2.9, 18.6, 3.1],
    [0.4, 19.6, -4.0],
  ]
  const candle = caneGeo({ h: 3.4, k: 0, r: 0.3, along: 10, radial: 8, red: '#7fd3ff', white: '#fffaf5', pitch: 1.4, hook: false })
  for (const [x, y, z] of candles) {
    parts.push({ geo: candle, pos: [x, y, z] })
    parts.push({ geo: sph(0.06, 4, 3), color: '#2a1a10', pos: [x, y + 3.5, z], scale: [1, 3, 1] })
    parts.push({ geo: sph(0.32, 8, 6), color: '#ffc867', glow: true, intensity: 3.2, pos: [x, y + 3.95, z], scale: [1, 1.7, 1] })
    parts.push({ geo: sph(0.16, 6, 5), color: '#fff2c0', glow: true, intensity: 4, pos: [x, y + 3.85, z], scale: [1, 1.5, 1] })
  }
  return { prop: build(parts), candles: candles.map(([x, y, z]) => [x, y + 3.95, z]) }
}

// ---- the candy-cane arch over the spoke path (local X across the path, faces +Z = the tree) -----------------------------
export const ARCH_HALF = 4.4
export function caneArch(): Prop {
  const cane = caneGeo({ h: 8.0, k: 2.2, r: 0.4, along: 46, radial: 12, red: '#e8344e', pitch: 2.3 })
  const parts: CPart[] = [
    { geo: cane, pos: [-ARCH_HALF, 0, 0] },
    { geo: cane, pos: [ARCH_HALF, 0, 0], rot: [0, Math.PI, 0] },
    // the hanging sign: a gingerbread board with icing trim, hung on licorice cords
    { geo: box(5.4, 1.3, 0.2), color: COL.ginger, pos: [0, 6.25, 0] },
    { geo: box(5.6, 0.12, 0.26), color: COL.icing, pos: [0, 6.92, 0] },
    { geo: box(5.6, 0.12, 0.26), color: COL.icing, pos: [0, 5.58, 0] },
    { geo: box(0.12, 1.4, 0.26), color: COL.icing, pos: [-2.76, 6.25, 0] },
    { geo: box(0.12, 1.4, 0.26), color: COL.icing, pos: [2.76, 6.25, 0] },
    { geo: cyl(0.04, 0.04, 3.0, 5), color: '#2a161c', pos: [-1.7, 8.4, 0] },
    { geo: cyl(0.04, 0.04, 3.0, 5), color: '#2a161c', pos: [1.7, 8.4, 0] },
  ]
  // peppermints at the board's ends, gumdrops along its top
  const mint = swirlDisc(0.55, 0.16, 16, 2, ['#fffaf5', '#e8344e'], 8, 0.5)
  parts.push({ geo: mint, pos: [-3.25, 6.25, 0.02] }, { geo: mint, pos: [3.25, 6.25, 0.02] })
  const gum = gumdropGeo(10)
  const gc = ['#e8344e', '#3fbf6f', '#ffd23f', '#9b6bff', '#ff7fb0', '#3aa6e0']
  for (let i = 0; i < 9; i++) parts.push({ geo: gum, color: gc[i % gc.length], pos: [-2.4 + i * 0.6, 6.96, 0], scale: 0.32 })
  // gumdrop clusters and frosting mounds at the feet
  for (const s of [-1, 1]) {
    parts.push({ geo: lathe([[1.5, 0], [1.2, 0.35], [0.6, 0.6], [0, 0.66]], 14), color: '#fff3f7', pos: [s * ARCH_HALF, -0.1, 0] })
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + (s > 0 ? 0.6 : 0)
      parts.push({ geo: gum, color: gc[(i + (s > 0 ? 3 : 0)) % gc.length], pos: [s * ARCH_HALF + Math.cos(a) * 1.25, 0.2, Math.sin(a) * 1.25], scale: 0.55 })
    }
  }
  return build(parts)
}

// ---- the chocolate falls: a brownie cliff across the gorge (local +Z downstream, pool centre at the origin) ----------
/** Half-widths of the pour: at the lip and where it meets the pool. */
export const FALLS_W = { top: 5.4, bottom: 6.8 }
/** The cliff's face (local z) where the chocolate leaves the lip. */
export const FALLS_FACE = -5.2
/** `lip`: height of the lip above the pool; `depth`: how far back the notch reaches (to meet the valley floor). */
export function fallsCliff(lip: number, depth = 15): Prop {
  const rand = grng(21)
  const parts: CPart[] = []
  const block = roughen(new THREE.BoxGeometry(1, 1, 1, 3, 5, 2), 0.035, 3.2, 5)
  const browns = ['#4a2818', '#5e341f', '#6b3b22', '#3f2214']
  // a concave amphitheatre of brownie blocks, ~48 m across; low in the middle where the chocolate pours (the three
  // middle blocks are the lip, wide enough for the curtain), stepping up 22–30 m toward the gorge's walls
  const R = 22, step = 0.16
  for (let i = -6; i <= 6; i++) {
    const a = i * step
    const x = Math.sin(a) * R, z = -Math.cos(a) * R + R + FALLS_FACE
    const side = Math.abs(i)
    const notch = side <= 1
    const h = (notch ? lip : lip + 2.4 + side * 1.1 + rand() * 1.8) + 1.5
    const w = 6.9, d = notch ? depth : depth - 2 + rand() * 2.5
    parts.push({ geo: block, color: browns[(i + 12) % browns.length], pos: [x, h / 2 - 1.5, z - d / 2], rot: [0, -a, 0], scale: [w, h, d] })
    // a frosting cap with long drips down the face
    if (!notch) {
      parts.push({ geo: block, color: '#fff2f6', pos: [x, h - 1.5 + 0.4, z - d / 2], rot: [0, -a, 0], scale: [w + 0.5, 0.9, d + 0.4] })
      for (let k = 0; k < 4; k++) {
        const lx = -w / 2 + 0.8 + k * ((w - 1.6) / 3)
        const px = x + Math.cos(a) * lx, pz = z + 0.25 + Math.sin(a) * lx
        parts.push({ geo: sph(0.5, 6, 5), color: '#fff2f6', pos: [px, h - 1.5 - 0.4 - rand() * 0.8, pz], scale: [1, 2.6 + rand() * 2.4, 0.7] })
      }
    }
    // nutty chunks and darker seams studding the face
    for (let k = 0; k < 4; k++) {
      const lx = (rand() - 0.5) * (w - 1), ly = 1 + rand() * (h - 3)
      parts.push({ geo: box(0.7, 0.5, 0.5), color: rand() < 0.5 ? '#e8cfa4' : '#c99a6a', pos: [x + Math.cos(a) * lx, ly - 1.5, z + 0.12 + Math.sin(a) * lx], rot: [rand(), rand(), rand()] })
    }
    parts.push({ geo: box(w * 0.9, 0.16, 0.2), color: '#2e170e', pos: [x, h * (0.35 + rand() * 0.3) - 1.5, z + 0.05], rot: [0, -a, 0] })
  }
  // the lip the chocolate spills over: a rounded ledge as wide as the pour, with a frosted rim each side
  parts.push({ geo: block, color: '#3f2214', pos: [0, lip - 0.25, FALLS_FACE - 1.2], scale: [FALLS_W.top * 2 + 1.6, 1.0, 3] })
  for (const sx of [-1, 1]) parts.push({ geo: sph(1.1, 8, 6), color: '#fff2f6', pos: [sx * (FALLS_W.top + 0.9), lip + 0.3, FALLS_FACE - 0.6], scale: [1, 0.7, 1.4] })
  // whipped-cream foam in a ring where the pour lands, and drifting across the pool
  for (let i = 0; i < 22; i++) {
    const t = i / 21
    const x = (t * 2 - 1) * (FALLS_W.bottom + 0.8)
    parts.push({ geo: sph(1, 8, 6), color: i % 3 ? '#fff6ee' : '#f6e2d0', pos: [x, 0.25, FALLS_FACE + 1.2 + rand() * 1.2], scale: [0.9 + rand() * 0.8, 0.45 + rand() * 0.5, 0.8 + rand() * 0.6] })
  }
  for (let i = 0; i < 12; i++) {
    const a = rand() * Math.PI * 2, d = 3 + rand() * 4.5
    parts.push({ geo: sph(0.7, 7, 5), color: '#fff6ee', pos: [Math.cos(a) * d, 0.2, FALLS_FACE + 4.5 + Math.sin(a) * d * 0.6], scale: [1 + rand(), 0.35 + rand() * 0.25, 1 + rand()] })
  }
  // chocolate boulders round the pool's rim
  const rock = roughen(new THREE.IcosahedronGeometry(1, 1), 0.12, 2, 4)
  for (let i = 0; i < 12; i++) {
    const a = Math.PI * 0.12 + (i / 11) * Math.PI * 0.76
    const d = 10.5 + rand() * 2.5
    parts.push({ geo: rock, color: browns[i % 4], pos: [Math.cos(a) * d * (i % 2 ? 1 : -1), 0.3, Math.sin(a) * d * 0.5 - 1], scale: [1.3 + rand() * 1.5, 0.9 + rand(), 1.3 + rand()] })
  }
  return build(parts)
}
/**
 * The pouring curtain: two sheets (a broad back sheet and a lighter, narrower front sheet), u across, v down (0 at
 * the lip), bulging forward as they fall and spreading toward the pool. Local: from the lip down to the pool.
 */
export function fallsCurtain(lip: number) {
  const sheet = (wTop: number, wBot: number, ahead: number, top: string, bot: string, seed: number) => {
    const g = new THREE.PlaneGeometry(1, lip + 0.8, 14, 20)
    const p = g.attributes.position
    const uv = g.attributes.uv as THREE.BufferAttribute
    const col = new Float32Array(p.count * 3)
    const ct = new THREE.Color(top), cb = new THREE.Color(bot), c = new THREE.Color()
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i)
      const v = 0.5 - y / (lip + 0.8) // 0 at the top
      const w = wTop + (wBot - wTop) * v * v
      uv.setXY(i, uv.getX(i) * w * 0.55 + seed, v * (lip + 0.8) * 0.18)
      p.setXYZ(i, x * 2 * w, lip / 2 - 0.4 + y, FALLS_FACE + ahead + Math.sin(v * Math.PI) * 1.1 + v * 1.4 + Math.sin(x * 9 + seed) * 0.12)
      c.copy(ct).lerp(cb, v)
      col.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.computeVertexNormals()
    return g.toNonIndexed()
  }
  // milk chocolate, a shade or two lighter than the brownie cliff behind it, so the pour reads as poured
  const back = sheet(FALLS_W.top, FALLS_W.bottom, 0.2, '#93582f', '#5c321b', 0)
  const front = sheet(FALLS_W.top * 0.72, FALLS_W.bottom * 0.78, 0.55, '#c98b55', '#8d5531', 3.7)
  const g = mergeGeometries([back, front], false)!
  g.computeBoundingSphere()
  return g
}
/**
 * The stream sliding over the cliff's top to the lip, `depth` m back from the face (v runs on into the curtain's, so
 * the streaks flow on down). It lies on the cliff prop, not on the terrain.
 */
export function fallsTop(lip: number, depth = 15) {
  const top = new THREE.PlaneGeometry(FALLS_W.top * 2, depth, 6, 8)
  top.rotateX(-Math.PI / 2)
  {
    const p = top.attributes.position, uv = top.attributes.uv as THREE.BufferAttribute
    const col = new Float32Array(p.count * 3), c = new THREE.Color(), c0 = new THREE.Color('#5e341f'), c1 = new THREE.Color('#7a4528')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i) // z: -depth/2 (upstream) … depth/2 (the lip)
      const toLip = depth / 2 - z
      p.setXYZ(i, x * (1 - 0.18 * (toLip / depth)), lip + 0.06 - Math.max(0, 1.2 - toLip) * 0.05, FALLS_FACE - toLip)
      uv.setXY(i, (x / (FALLS_W.top * 2) + 0.5) * FALLS_W.top * 0.55, -toLip * 0.18)
      c.copy(c0).lerp(c1, 1 - toLip / depth)
      col.set([c.r, c.g, c.b], i * 3)
    }
    top.setAttribute('color', new THREE.BufferAttribute(col, 3))
    top.computeVertexNormals()
  }
  const g = top.toNonIndexed()
  g.computeBoundingSphere()
  return g
}
/**
 * The plunge pool: a disc in world space at height `y`, except that it drapes over the bank where the ground rises
 * above it (`groundAt`), so its rim never cuts through the terrain. uv fans out from the curtain (u across the
 * pour, v away from it), so the pour shader's streaks flow out across the pool without a seam.
 */
export function fallsPool(cx: number, cz: number, radius: number, y: number, curtainX: number, curtainZ: number, groundAt: (x: number, z: number) => number) {
  const seg = 40, rings = 6
  const fx = cx - curtainX, fz = cz - curtainZ, fl = Math.hypot(fx, fz) || 1
  const ax = -fz / fl, az = fx / fl
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = []
  const a = new THREE.Color('#5a321c'), b = new THREE.Color('#351b0f'), rim = new THREE.Color('#40220f'), c = new THREE.Color()
  const push = (x: number, z: number, edge: number) => {
    const dx = x - curtainX, dz = z - curtainZ
    const d = Math.hypot(dx, dz)
    // level water, lifted where the bank rises above it; the rim settles onto the ground (no floating, no cut edge)
    const gy = groundAt(x, z) + 0.04
    pos.push(x, edge >= 1 ? gy : edge > 0 ? Math.max(y, gy) * (1 - edge) + gy * edge : Math.max(y, gy), z)
    uv.push(((dx * ax + dz * az) / (d + 2)) * 2.2, d * 0.32)
    c.copy(a).lerp(b, Math.min(1, d / (radius * 1.7))).lerp(rim, edge * 0.7)
    col.push(c.r, c.g, c.b)
  }
  push(cx, cz, 0)
  for (let k = 1; k <= rings; k++)
    for (let i = 0; i < seg; i++) {
      const t = (i / seg) * Math.PI * 2, rr = (k / rings) * radius * (1 + 0.035 * Math.sin(t * 5 + k))
      push(cx + Math.cos(t) * rr, cz + Math.sin(t) * rr, k === rings ? 1 : k === rings - 1 ? 0.35 : 0)
    }
  for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i)
  for (let k = 1; k < rings; k++) {
    const a0 = 1 + (k - 1) * seg, a1 = 1 + k * seg
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg
      idx.push(a0 + i, a0 + j, a1 + i, a0 + j, a1 + j, a1 + i)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

// ---- the rock-candy grotto (local origin at the centre of the mound's flat top, the open side toward +Z) ---------------
export const GROTTO_COLORS = ['#ffb3d9', '#d6b4ff', '#a8f0d6', '#9fd8ff', '#ffd1a8', '#ffc6f0']
export function grottoProp(): { prop: Prop; posts: [number, number, number][] } {
  const rand = grng(33)
  const parts: CPart[] = []
  const posts: [number, number, number][] = []
  const tall = crystalGeo(1, 0.5)
  const add = (x: number, z: number, h: number, r: number, tilt: number, color: string, glow = false) => {
    const a = Math.atan2(z, x)
    parts.push({ geo: tall, color, glow, intensity: 1.5, pos: [x, -0.4, z], rot: [Math.sin(a) * tilt, rand() * 0.6, -Math.cos(a) * tilt], scale: [r, h, r] })
  }
  for (let i = 0; i < 15; i++) {
    const a = Math.PI / 2 + 0.55 + (i / 14) * (Math.PI * 2 - 1.1)
    const d = 8.2 + rand() * 1.6
    const h = 6 + rand() * 9 + (i % 3 === 1 ? 3 : 0)
    const r = 0.8 + rand() * 0.9
    const x = Math.cos(a) * d, z = Math.sin(a) * d
    add(x, z, h, r, 0.12 + rand() * 0.22, GROTTO_COLORS[i % GROTTO_COLORS.length])
    posts.push([x, z, r * 0.9])
    // a couple of smaller crystals at its foot
    for (let k = 0; k < 2; k++) {
      const b = a + (rand() - 0.5) * 0.5, e = d + (rand() - 0.3) * 2.5
      add(Math.cos(b) * e, Math.sin(b) * e, 1.5 + rand() * 3, 0.35 + rand() * 0.35, 0.3 + rand() * 0.4, GROTTO_COLORS[(i + k + 2) % GROTTO_COLORS.length])
    }
  }
  // the glowing heart: a sugar-syrup pool ringed with small lit crystals
  parts.push({ geo: cyl(3.2, 3.4, 0.12, 24), color: '#ff9fd0', pos: [0, 0.06, -1] })
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, d = 3.4 + rand() * 0.6
    add(Math.cos(a) * d, -1 + Math.sin(a) * d, 0.8 + rand() * 1.6, 0.18 + rand() * 0.16, 0.25, GROTTO_COLORS[i % GROTTO_COLORS.length], true)
  }
  add(0.3, -1.2, 2.6, 0.45, 0.05, '#ffd6f2', true)
  return { prop: build(parts), posts }
}

// ---- the giant gumball machine (front toward +Z) -------------------------------------------------------------------
export const GUMBALL_GLOBE = { y: 9.4, r: 4.3 }
export function gumballMachine(): { base: Prop; balls: Prop } {
  const red = '#d8243c', chrome = '#d9dce6'
  const parts: CPart[] = [
    { geo: lathe([[3.5, 0], [3.5, 0.45], [3.1, 0.75], [2.7, 2.4], [2.35, 4.2], [2.95, 4.6], [3.1, 5.05], [2.6, 5.25], [0, 5.25]], 30), color: red },
    { geo: box(2.3, 1.7, 0.7), color: chrome, pos: [0, 3.0, 2.45] },
    { geo: cyl(0.55, 0.55, 0.35, 16), color: chrome, pos: [0, 3.1, 2.95], rot: [Math.PI / 2, 0, 0] },
    { geo: box(1.3, 0.16, 0.16), color: '#9aa0b0', pos: [0, 3.1, 3.15] },
    { geo: box(1.5, 0.9, 1.0), color: chrome, pos: [0, 1.25, 2.9] },
    { geo: box(1.2, 0.12, 0.7), color: '#9aa0b0', pos: [0, 0.82, 3.25] },
    // the lid and its knob
    { geo: lathe([[2.6, 0], [2.7, 0.3], [2.2, 0.9], [1.2, 1.35], [0, 1.45]], 26), color: red, pos: [0, GUMBALL_GLOBE.y + GUMBALL_GLOBE.r - 0.5, 0] },
    { geo: sph(0.55, 12, 9), color: red, pos: [0, GUMBALL_GLOBE.y + GUMBALL_GLOBE.r + 1.2, 0] },
    { geo: new THREE.TorusGeometry(3.3, 0.22, 6, 30), color: chrome, rot: [Math.PI / 2, 0, 0], pos: [0, 5.3, 0] },
  ]
  // gumballs packed in the globe and spilled at the chute
  const rand = grng(57)
  const ball = sph(0.62, 9, 7)
  const cols = ['#e8344e', '#ffd23f', '#3fbf6f', '#3aa6e0', '#ff7fb0', '#9b6bff', '#ff8a2a', '#fffaf5']
  const balls: CPart[] = []
  const placed: V3[] = []
  const R = GUMBALL_GLOBE.r - 0.75
  for (let i = 0; i < 2600 && placed.length < 150; i++) {
    const x = (rand() * 2 - 1) * R, y = (rand() * 2 - 1) * R, z = (rand() * 2 - 1) * R
    if (x * x + y * y + z * z > R * R || y > R * 0.45) continue
    if (placed.some((p) => (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2 < 1.1 * 1.1)) continue
    placed.push([x, y, z])
  }
  placed.forEach(([x, y, z], i) => balls.push({ geo: ball, color: cols[i % cols.length], pos: [x, y + GUMBALL_GLOBE.y, z] }))
  for (let i = 0; i < 7; i++) {
    const a = 1.1 + rand() * 1.0, d = 3.6 + rand() * 2.4
    balls.push({ geo: ball, color: cols[(i * 3) % cols.length], pos: [Math.cos(a) * d * (i % 2 ? 1 : -1) * 0.6, 0.5, Math.sin(a) * d], scale: 0.8 })
  }
  return { base: build(parts), balls: build(balls) }
}

// ---- gingerbread cottages (door toward +Z; accent parts take the instance colour) ---------------------------------------
export const COTTAGE_A = { w: 6, d: 5, wall: 3.2, chimney: [1.6, 6.5, -0.9] as V3 }
export function cottageA(): Prop {
  const { w, d, wall } = COTTAGE_A
  const pitch = 0.62, half = d / 2 + 0.45
  const slope = half / Math.cos(pitch), rise = half * Math.tan(pitch)
  const ice = COL.icing
  const parts: CPart[] = [
    { geo: box(w, wall, d), color: COL.ginger, pos: [0, wall / 2, 0] },
    // roof slabs (gingerbread; the frosting shader ices their tops) with thick icing edges
    ...[1, -1].map((s): CPart => ({ geo: box(w + 0.9, 0.32, slope + 0.2), color: COL.gingerDark, pos: [0, wall + rise / 2 + 0.1, (s * half) / 2], rot: [s * pitch, 0, 0] })),
    { geo: cyl(0.22, 0.22, w + 1.0, 8), color: ice, pos: [0, wall + rise + 0.22, 0], rot: [0, 0, Math.PI / 2] },
  ]
  // gables
  const tri = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, (d / 2) * Math.tan(pitch))])
  const gable = new THREE.ShapeGeometry(tri)
  parts.push({ geo: gable, color: COL.ginger, pos: [w / 2, wall, 0], rot: [0, Math.PI / 2, 0] }, { geo: gable, color: COL.ginger, pos: [-w / 2, wall, 0], rot: [0, -Math.PI / 2, 0] })
  // icing drips along both eaves
  const drip = sph(0.16, 6, 5)
  for (const s of [1, -1])
    for (let i = 0; i < 14; i++) parts.push({ geo: drip, color: ice, pos: [-w / 2 - 0.3 + i * ((w + 0.6) / 13), wall - 0.05, s * (half + 0.05)], scale: [1, i % 2 ? 1.6 : 2.6, 0.8] })
  // corner icing and wall bands
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) parts.push({ geo: box(0.22, wall, 0.22), color: ice, pos: [(x * w) / 2, wall / 2, (z * d) / 2] })
  parts.push({ geo: box(w + 0.1, 0.16, 0.12), color: ice, pos: [0, 0.35, d / 2 + 0.02] }, { geo: box(w + 0.1, 0.16, 0.12), color: ice, pos: [0, 0.35, -d / 2 - 0.02] })
  // ridge gumdrops (accent)
  for (let i = 0; i < 7; i++) parts.push({ geo: gumdropGeo(8), color: i % 2 ? M : M3, pos: [-w / 2 + 0.5 + i * ((w - 1) / 6), wall + rise + 0.36, 0], scale: 0.42 })
  // door: a chocolate-bar door in an icing arch, a peppermint above
  parts.push({ geo: box(1.3, 2.1, 0.16), color: '#4e2a1a', pos: [0, 1.05, d / 2 + 0.03] })
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) parts.push({ geo: box(0.5, 0.55, 0.08), color: '#6b3b22', pos: [-0.29 + c * 0.58, 0.45 + r * 0.66, d / 2 + 0.13] })
  parts.push({ geo: new THREE.TorusGeometry(0.72, 0.09, 5, 14, Math.PI), color: ice, pos: [0, 2.0, d / 2 + 0.08] })
  parts.push({ geo: swirlDisc(0.38, 0.1, 12, 2, ['#fffaf5', '#e8344e'], 6, 0.4), pos: [0, 2.85, d / 2 + 0.06] })
  // windows (glow) with icing frames and accent shutters
  const win = (x: number, y: number, z: number, yaw: number) => {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const at = (lx: number, ly: number, lz: number): V3 => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c]
    parts.push({ geo: box(0.95, 0.95, 0.06), color: '#ffcf8a', glow: true, intensity: 2.0, pos: at(0, 0, 0.02), rot: [0, yaw, 0] })
    parts.push({ geo: box(1.15, 0.12, 0.12), color: ice, pos: at(0, 0.52, 0.06), rot: [0, yaw, 0] })
    parts.push({ geo: box(1.2, 0.14, 0.2), color: ice, pos: at(0, -0.52, 0.08), rot: [0, yaw, 0] })
    parts.push({ geo: box(0.08, 0.95, 0.1), color: ice, pos: at(0, 0, 0.07), rot: [0, yaw, 0] })
    parts.push({ geo: box(0.95, 0.08, 0.1), color: ice, pos: at(0, 0, 0.07), rot: [0, yaw, 0] })
    parts.push({ geo: box(0.36, 1.05, 0.08), color: M, pos: at(-0.72, 0, 0.06), rot: [0, yaw, 0] })
    parts.push({ geo: box(0.36, 1.05, 0.08), color: M, pos: at(0.72, 0, 0.06), rot: [0, yaw, 0] })
  }
  win(-1.85, 1.75, d / 2 + 0.01, 0)
  win(1.85, 1.75, d / 2 + 0.01, 0)
  win(w / 2 + 0.01, 1.75, 0, Math.PI / 2)
  win(-w / 2 - 0.01, 1.75, 0, -Math.PI / 2)
  win(0, 1.75, -d / 2 - 0.01, Math.PI)
  // chimney
  parts.push({ geo: box(0.8, 2.4, 0.8), color: COL.gingerDark, pos: [COTTAGE_A.chimney[0], wall + rise - 0.3, COTTAGE_A.chimney[2]] })
  parts.push({ geo: box(1.0, 0.25, 1.0), color: ice, pos: [COTTAGE_A.chimney[0], wall + rise + 0.95, COTTAGE_A.chimney[2]] })
  // candy-cane corner posts and peppermints on the gable
  const post = caneGeo({ h: 3.0, k: 0.3, r: 0.12, along: 14, radial: 6, red: '#e8344e', pitch: 0.6 })
  parts.push({ geo: post, pos: [-w / 2 - 0.3, 0, d / 2 + 0.3] }, { geo: post, pos: [w / 2 + 0.3, 0, d / 2 + 0.3], rot: [0, Math.PI, 0] })
  const gm = swirlDisc(0.45, 0.12, 12, 2, ['#fffaf5', '#3fbf6f'], 6, 0.4)
  parts.push({ geo: gm, pos: [w / 2 + 0.07, wall + 0.85, 0], rot: [0, Math.PI / 2, 0] }, { geo: gm, pos: [-w / 2 - 0.07, wall + 0.85, 0], rot: [0, Math.PI / 2, 0] })
  // a cookie doorstep and gumdrops along the front
  parts.push({ geo: cyl(0.95, 1.0, 0.18, 14), color: COL.cookie, pos: [0, 0.05, d / 2 + 0.8] })
  for (let i = 0; i < 8; i++) {
    const x = i < 4 ? -w / 2 + 0.4 + i * 0.55 : 0.95 + (i - 4) * 0.55
    parts.push({ geo: gumdropGeo(8), color: i % 2 ? M : '#fffaf5', pos: [x, 0, d / 2 + 0.3], scale: 0.3 })
  }
  return build(parts)
}
export const COTTAGE_B = { r: 2.7, wall: 4.2 }
export function cottageB(): Prop {
  const { r, wall } = COTTAGE_B
  const ice = COL.icing
  const parts: CPart[] = [
    { geo: cyl(r, r + 0.12, wall, 18), color: COL.ginger, pos: [0, wall / 2, 0] },
    { geo: swirlLathe([[r + 0.6, wall - 0.15], [r + 0.4, wall + 0.35], [r - 0.2, wall + 1.3], [1.7, wall + 2.3], [0.95, wall + 3.2], [0.4, wall + 3.9], [0, wall + 4.2]], 18, 8, 0.07, 1.2), color: M },
    { geo: new THREE.TorusGeometry(r + 0.4, 0.2, 6, 24), color: ice, rot: [Math.PI / 2, 0, 0], pos: [0, wall - 0.05, 0] },
    { geo: sph(0.32, 10, 8), color: '#d81f3c', pos: [0, wall + 4.45, 0] },
    { geo: new THREE.TorusGeometry(r + 0.05, 0.1, 5, 24), color: ice, rot: [Math.PI / 2, 0, 0], pos: [0, 0.35, 0] },
    // arched chocolate door
    { geo: box(1.2, 2.0, 0.2), color: '#4e2a1a', pos: [0, 1.0, r - 0.02] },
    { geo: new THREE.TorusGeometry(0.66, 0.09, 5, 12, Math.PI), color: ice, pos: [0, 2.0, r + 0.06] },
    { geo: cyl(0.6, 0.6, 0.2, 12, false), color: '#4e2a1a', pos: [0, 2.0, r - 0.02], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.9] },
  ]
  const drip = sph(0.15, 6, 5)
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2
    parts.push({ geo: drip, color: ice, pos: [Math.cos(a) * (r + 0.5), wall - 0.3, Math.sin(a) * (r + 0.5)], scale: [1, i % 2 ? 1.6 : 2.5, 1] })
  }
  for (const a of [Math.PI / 2 + 1.2, Math.PI / 2 - 1.2, -Math.PI / 2]) {
    const x = Math.cos(a) * (r + 0.02), z = Math.sin(a) * (r + 0.02)
    parts.push({ geo: cyl(0.45, 0.45, 0.06, 14), color: '#ffcf8a', glow: true, intensity: 2.0, pos: [x, 2.3, z], rot: [Math.PI / 2, 0, -a + Math.PI / 2], scale: 1 })
    parts.push({ geo: new THREE.TorusGeometry(0.5, 0.08, 5, 14), color: ice, pos: [x * 1.01, 2.3, z * 1.01], rot: [0, -a + Math.PI / 2, 0] })
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.13
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.35) continue
    parts.push({ geo: gumdropGeo(8), color: i % 2 ? M : '#fffaf5', pos: [Math.cos(a) * (r + 0.35), 0, Math.sin(a) * (r + 0.35)], scale: 0.34 })
  }
  return build(parts)
}

// ---- the gingerbread house under construction (front toward +Z) -----------------------------------------------------------
export function construction(): Prop {
  const g = COL.ginger
  const parts: CPart[] = [
    { geo: layered(6.6, 0.3, 5.6, 2, '#e2b36c', '#fff3dc'), pos: [0, 0.15, 0] },
    // back wall (done) and half the left wall
    { geo: box(6, 3.2, 0.25), color: g, pos: [0, 1.9, -2.4] },
    { geo: box(1.0, 1.0, 0.27), color: '#6b3b22', pos: [1.4, 2.1, -2.4] },
    { geo: box(0.25, 3.2, 2.6), color: g, pos: [-2.9, 1.9, -1.1] },
    { geo: box(0.25, 1.4, 2.2), color: g, pos: [-2.9, 1.0, 1.3] },
    // icing being piped along the back wall's top
    { geo: cyl(0.12, 0.12, 4.0, 6), color: COL.icing, pos: [-0.9, 3.55, -2.4], rot: [0, 0, Math.PI / 2] },
    // a wall panel leaning against crates, a roof panel on the ground
    { geo: box(4.6, 3.0, 0.24), color: g, pos: [4.6, 1.45, 0.4], rot: [0, Math.PI / 2, -0.25] },
    { geo: box(1.2, 1.0, 1.2), color: COL.wafer, pos: [5.6, 0.5, 2.6] },
    { geo: box(1.0, 0.9, 1.0), color: '#e8cfa4', pos: [5.4, 1.45, 2.5], rot: [0, 0.4, 0] },
    { geo: box(3.4, 0.28, 4.0), color: COL.gingerDark, pos: [-1.0, 0.45, 4.6], rot: [0.12, 0.3, 0.05] },
  ]
  // pretzel scaffolding along the right side and front
  const stick = paintFaces(cyl(0.07, 0.07, 1, 6), (_c, _n, o) => o.set('#a5652c'))
  for (const [x, z] of [[3.2, -2.6], [3.2, 0], [3.2, 2.6], [1.0, 2.9], [-1.0, 2.9]]) parts.push({ geo: stick, pos: [x, 2.0, z], scale: [1, 4.0, 1] })
  for (const y of [1.4, 2.8]) {
    parts.push({ geo: stick, pos: [3.2, y, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 5.4, 1] })
    parts.push({ geo: stick, pos: [1.1, y, 2.9], rot: [0, 0, Math.PI / 2], scale: [1, 4.4, 1] })
    parts.push({ geo: box(0.9, 0.08, 5.4), color: COL.wafer, pos: [3.2, y + 0.08, 0] })
  }
  parts.push({ geo: stick, pos: [3.2, 2.0, -1.3], rot: [0.9, 0, 0], scale: [1, 3.4, 1] })
  // the giant piping bag and a blob of icing
  parts.push({ geo: new THREE.ConeGeometry(0.75, 2.6, 12, 1), color: '#fffaf5', pos: [-1.2, 0.85, 0.6], rot: [0, 0.6, Math.PI / 2 - 0.15] })
  parts.push({ geo: new THREE.ConeGeometry(0.16, 0.4, 8), color: '#c9ccd6', pos: [-2.55, 0.75, 1.5], rot: [0, 0.6, Math.PI / 2 - 0.15] })
  parts.push({ geo: sph(0.55, 10, 6), color: COL.icing, pos: [-2.9, 0.38, 1.85], scale: [1, 0.45, 1] })
  // a bowl of gumdrops and a candy-cane ladder
  parts.push({ geo: lathe([[0, 0], [0.5, 0], [0.75, 0.25], [0.85, 0.55], [0.8, 0.55], [0.7, 0.3], [0, 0.08]], 14), color: '#9fe3c8', pos: [1.6, 0.3, 1.2] })
  const gc = ['#e8344e', '#3fbf6f', '#ffd23f', '#9b6bff', '#ff7fb0']
  for (let i = 0; i < 7; i++) parts.push({ geo: gumdropGeo(8), color: gc[i % gc.length], pos: [1.6 + Math.cos(i * 0.9) * 0.4, 0.7, 1.2 + Math.sin(i * 0.9) * 0.4], scale: 0.3 })
  const rail = caneGeo({ h: 4.0, k: 0.25, r: 0.08, along: 14, radial: 6, red: '#e8344e', pitch: 0.5 })
  parts.push({ geo: rail, pos: [-3.6, 0, -0.6], rot: [0, 0, 0.22] }, { geo: rail, pos: [-3.6, 0, 0.4], rot: [0, 0, 0.22] })
  for (let i = 0; i < 6; i++) parts.push({ geo: cyl(0.05, 0.05, 1.0, 5), color: '#fffaf5', pos: [-3.6 + 0.08 + i * 0.13, 0.4 + i * 0.6, -0.1], rot: [Math.PI / 2, 0, 0] })
  return build(parts)
}

// ---- wafer bridges (deck along local Z, arching up by `rise`) -----------------------------------------------------------------
/** Height of a wafer bridge's walking surface (local, above its base) at `z` along it: what the deck slabs show. */
export const deckTop = (len: number, rise: number, z: number) => rise * (1 - ((2 * z) / len) ** 2) + 0.22

export function waferBridge(len: number, width: number, rise: number, bedAt: (lx: number, lz: number) => number = () => -2): Prop {
  const parts: CPart[] = []
  const n = Math.round(len / 1.2)
  const slab = paintFaces(new THREE.BoxGeometry(width, 0.34, 1.26, Math.max(2, Math.round(width / 0.42)), 3, 3), (c, n, out) => {
    if (n.y > 0.5) out.set((Math.floor(c.x / 0.42 + 50) + Math.floor(c.z / 0.42 + 50)) % 2 ? '#e8bb72' : '#d9a55a')
    else out.set(Math.floor((c.y + 0.17) / 0.1134) % 2 ? '#fff3dc' : '#e2b36c')
  })
  const deckY = (z: number) => deckTop(len, rise, z) - 0.22
  for (let i = 0; i < n; i++) {
    const z = -len / 2 + (i + 0.5) * (len / n)
    const slope = Math.atan((-8 * rise * z) / (len * len))
    parts.push({ geo: slab, pos: [0, deckY(z) + 0.05, z], rot: [-slope, 0, 0] })
  }
  // candy-cane posts and licorice rails
  const post = caneGeo({ h: 1.25, k: 0.14, r: 0.07, along: 12, radial: 6, red: '#e8344e', pitch: 0.36 })
  const rail: [number, number][] = []
  for (let i = 0; i <= 12; i++) {
    const z = -len / 2 + (i / 12) * len
    rail.push([z, deckY(z) + 1.12])
  }
  const railGeo = planarTube(rail, 0.07, 6, (_s, _a, o) => o.set('#2a161c'), false)
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 6; i++) {
      const z = -len / 2 + 0.3 + (i / 6) * (len - 0.6)
      parts.push({ geo: post, pos: [s * (width / 2 - 0.1), deckY(z), z], rot: [0, s > 0 ? Math.PI : 0, 0] })
    }
    parts.push({ geo: railGeo, pos: [s * (width / 2 - 0.1), 0, 0], rot: [0, -Math.PI / 2, 0] })
    for (const e of [-1, 1]) parts.push({ geo: gumdropGeo(10), color: s * e > 0 ? '#3fbf6f' : '#e8344e', pos: [s * (width / 2 - 0.1), deckY(e * (len / 2 - 0.3)) + 1.3, e * (len / 2 - 0.3)], scale: 0.38 })
  }
  // chocolate pilings under the arch, each from the deck down into the river bed (bedAt: ground height, local)
  for (const z of [-len * 0.22, len * 0.22])
    for (const s of [-1, 1]) {
      const x = s * (width / 2 - 0.4)
      const top = deckY(z) - 0.1, bottom = Math.min(top - 0.4, bedAt(x, z) - 0.25)
      parts.push({ geo: cyl(0.28, 0.34, top - bottom, 8), color: '#4e2a1a', pos: [x, (top + bottom) / 2, z] })
    }
  return build(parts)
}
// ---- vignettes ---------------------------------------------------------------------------------------------------------------
/** A tea party for gingerbread folk: cookie table, cloth, teapot, cups, a cake stand, marshmallow stools. */
export function teaParty(): Prop {
  const parts: CPart[] = [
    { geo: cyl(0.12, 0.2, 0.75, 8), color: '#fffaf5', pos: [0, 0.37, 0] },
    { geo: cyl(1.2, 1.2, 0.12, 22), color: COL.cookie, pos: [0, 0.8, 0] },
    { geo: cyl(1.32, 1.36, 0.1, 22, true), color: '#ffc2d6', pos: [0, 0.74, 0] },
    { geo: cyl(1.26, 1.26, 0.02, 22), color: '#ffe0ec', pos: [0, 0.87, 0] },
    // teapot
    { geo: lathe([[0, 0], [0.22, 0], [0.32, 0.12], [0.34, 0.26], [0.26, 0.4], [0.12, 0.44], [0, 0.46]], 12), color: '#8fe0c0', pos: [0.15, 0.88, -0.2] },
    { geo: planarTube([[0, 0], [0.18, 0.06], [0.32, 0.2]], 0.04, 5, (_s, _a, o) => o.set('#8fe0c0')), pos: [0.45, 1.0, -0.2] },
    { geo: new THREE.TorusGeometry(0.12, 0.03, 5, 10), color: '#8fe0c0', pos: [-0.2, 1.1, -0.2] },
    { geo: sph(0.06, 6, 5), color: '#ffd23f', pos: [0.15, 1.36, -0.2] },
    // cake stand
    { geo: cyl(0.03, 0.03, 0.9, 6), color: '#d9dce6', pos: [-0.4, 1.3, 0.35] },
  ]
  for (const [y, r] of [[0.92, 0.42], [1.25, 0.32], [1.58, 0.22]]) {
    parts.push({ geo: cyl(r, r, 0.03, 14), color: '#fffaf5', pos: [-0.4, y, 0.35] })
    const n = Math.round(r * 16)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      parts.push({ geo: box(0.1, 0.08, 0.1), color: ['#ffb3cf', '#b8f0d8', '#ffe27a', '#d9b8ff'][i % 4], pos: [-0.4 + Math.cos(a) * r * 0.7, y + 0.06, 0.35 + Math.sin(a) * r * 0.7], rot: [0, a, 0] })
    }
  }
  // cups on saucers
  for (const [x, z] of [[0.75, 0.45], [-0.6, -0.7], [0.5, -0.8]]) {
    parts.push({ geo: cyl(0.16, 0.16, 0.02, 10), color: '#fffaf5', pos: [x, 0.88, z] })
    parts.push({ geo: lathe([[0, 0], [0.07, 0], [0.11, 0.08], [0.12, 0.13]], 10), color: '#ffc2d6', pos: [x, 0.89, z] })
  }
  // marshmallow stools
  const mm = lathe([[0, 0], [0.32, 0], [0.38, 0.05], [0.4, 0.16], [0.4, 0.4], [0.37, 0.5], [0.3, 0.55], [0, 0.55]], 10)
  for (const a of [0.4, 2.3, 4.2]) parts.push({ geo: mm, color: a > 2 && a < 3 ? '#ffd6e6' : '#fffaf8', pos: [Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9] })
  return build(parts)
}
/** A snowman of marshmallows, melting into a puddle. */
export function meltedSnowman(): Prop {
  const mm = lathe([[0, 0], [0.62, 0], [0.72, 0.08], [0.76, 0.26], [0.76, 0.72], [0.72, 0.9], [0.62, 0.98], [0, 0.98]], 14)
  const parts: CPart[] = [
    { geo: lathe([[0, 0.02], [1.7, 0.02], [1.9, 0.0], [1.6, 0.08], [0.8, 0.12], [0, 0.13]], 18), color: '#fffaf8', scale: [1.15, 1, 0.9] },
    { geo: mm, color: '#fffaf8', pos: [0, 0.05, 0], scale: [1.3, 0.72, 1.25] },
    { geo: mm, color: '#fffaf8', pos: [0.12, 0.72, 0.05], rot: [0.1, 0, -0.22], scale: [0.95, 0.68, 0.95] },
    { geo: mm, color: '#fff3f6', pos: [0.4, 1.32, 0.1], rot: [0.25, 0, -0.45], scale: [0.7, 0.62, 0.7] },
    { geo: new THREE.ConeGeometry(0.08, 0.32, 6), color: '#ff8a2a', pos: [0.62, 1.62, 0.62], rot: [Math.PI / 2 - 0.3, 0, -0.4] },
    { geo: sph(0.05, 6, 4), color: '#2a1810', pos: [0.48, 1.8, 0.5] },
    { geo: sph(0.05, 6, 4), color: '#2a1810', pos: [0.7, 1.72, 0.44] },
    { geo: new THREE.TorusGeometry(0.62, 0.12, 6, 16), color: '#e8344e', pos: [0.24, 1.25, 0.08], rot: [Math.PI / 2 + 0.2, 0.3, 0] },
    { geo: box(0.22, 0.7, 0.06), color: '#e8344e', pos: [0.9, 0.9, 0.5], rot: [0.2, 0.5, 0.3] },
    // licorice-stick arms drooping
    { geo: cyl(0.04, 0.04, 1.1, 5), color: '#2a161c', pos: [-0.75, 0.8, 0.1], rot: [0, 0, 1.0] },
    { geo: cyl(0.04, 0.04, 1.1, 5), color: '#2a161c', pos: [0.95, 0.65, -0.1], rot: [0, 0, -1.25] },
    // chocolate top hat slipping off
    { geo: cyl(0.42, 0.42, 0.06, 14), color: '#3f2214', pos: [0.62, 1.92, 0.12], rot: [0.2, 0, -0.55] },
    { geo: cyl(0.26, 0.28, 0.45, 12), color: '#3f2214', pos: [0.73, 2.1, 0.14], rot: [0.2, 0, -0.55] },
    { geo: mintBall(10, 6, '#e8344e', '#fffaf5', 6, 0.5), pos: [-1.3, 0.12, 0.7], scale: 0.28 },
  ]
  return build(parts)
}
/** A wafer sled with candy-cane runners and a striped scarf left on it (front toward +Z). */
export function waferSled(): Prop {
  const runner: [number, number][] = [[-1.0, 0.06], [0.7, 0.06], [0.95, 0.14], [1.08, 0.32], [1.0, 0.5], [0.86, 0.52]]
  const run = planarTube(runner, 0.06, 6, (s, a, o) => o.set(((s / 0.25 + a) % 1) < 0.45 ? '#e8344e' : '#fffaf5'))
  return build([
    { geo: run, pos: [-0.38, 0, 0], rot: [0, -Math.PI / 2, 0] },
    { geo: run, pos: [0.38, 0, 0], rot: [0, -Math.PI / 2, 0] },
    { geo: layered(0.95, 0.12, 1.75, 3, '#e2b36c', '#fff3dc'), pos: [0, 0.3, -0.05] },
    ...[-0.6, 0, 0.55].map((z): CPart => ({ geo: cyl(0.04, 0.04, 0.24, 5), color: '#fffaf5', pos: [0.38, 0.18, z] })),
    ...[-0.6, 0, 0.55].map((z): CPart => ({ geo: cyl(0.04, 0.04, 0.24, 5), color: '#fffaf5', pos: [-0.38, 0.18, z] })),
    { geo: box(0.32, 0.05, 1.3), color: '#3fbf6f', pos: [0.05, 0.39, -0.2], rot: [0, 0.3, 0] },
    { geo: box(0.32, 0.05, 0.6), color: '#e8344e', pos: [0.22, 0.4, 0.48], rot: [0, 1.0, 0] },
    { geo: planarTube([[0, 0], [0.4, 0.15], [0.8, 0.05], [1.1, -0.1]], 0.025, 4, (_s, _a, o) => o.set('#2a161c'), false), pos: [0, 0.5, 0.86], rot: [0, -Math.PI / 2, 0] },
  ])
}
/** Gingerbread folk's campfire: cinnamon sticks, truffle stones, glowing gumdrop embers (flame drawn separately). */
export function campfire(): Prop {
  const rand = grng(41)
  const stone = roughen(new THREE.IcosahedronGeometry(0.3, 1), 0.05, 4, 2)
  const stick = paintFaces(cyl(0.09, 0.09, 1.4, 7), (c, _n, o) => o.set(((Math.atan2(c.z, c.x) / (Math.PI * 2) + c.y * 1.4) % 1 + 1) % 1 < 0.5 ? '#9a5a2e' : '#7a4322'))
  const parts: CPart[] = []
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    parts.push({ geo: stone, color: '#4a2818', pos: [Math.cos(a) * 1.0, 0.12, Math.sin(a) * 1.0], scale: 0.9 + rand() * 0.4 })
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    parts.push({ geo: stick, pos: [Math.cos(a) * 0.3, 0.42, Math.sin(a) * 0.3], rot: [Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75] })
  }
  for (let i = 0; i < 8; i++) {
    const a = rand() * Math.PI * 2, d = rand() * 0.5
    parts.push({ geo: gumdropGeo(8), color: i % 2 ? '#ff7a2a' : '#ff3d2a', glow: true, intensity: 2.4, pos: [Math.cos(a) * d, 0.02, Math.sin(a) * d], scale: 0.24 })
  }
  return build(parts)
}
/** A campfire flame (glow): a soft teardrop, ~1.2 m. */
export function flameGeo() {
  return build([
    { geo: sph(0.42, 10, 8), color: '#ff9a3a', glow: true, intensity: 2.8, pos: [0, 0.55, 0], scale: [1, 1.7, 1] },
    { geo: sph(0.24, 8, 6), color: '#ffe08a', glow: true, intensity: 3.6, pos: [0, 0.5, 0], scale: [1, 1.6, 1] },
  ]).glow!
}
/** A candy-cane fence panel, 3 m: four little canes and a licorice rail. */
export function caneFence(): Prop {
  const cane = caneGeo({ h: 0.85, k: 0.15, r: 0.05, along: 11, radial: 5, red: M, pitch: 0.28 })
  const parts: CPart[] = [-1.2, -0.4, 0.4, 1.2].map((x, i): CPart => ({ geo: cane, pos: [x, 0, 0], rot: [0, i % 2 ? Math.PI : 0, 0] }))
  parts.push({ geo: cyl(0.035, 0.035, 3.0, 5), color: '#2a161c', pos: [0, 0.58, 0], rot: [0, 0, Math.PI / 2] })
  return build(parts)
}
/** The gumdrop gate: two gumdrop-topped wafer pillars and an arch of candy canes. */
export function gumdropGate(width = 3.6): Prop {
  const pillar = layered(0.6, 1.6, 0.6, 6, '#e2b36c', '#fff3dc')
  const half = width / 2
  const arch: [number, number][] = []
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI
    arch.push([-Math.cos(a) * half, 1.9 + Math.sin(a) * 1.3])
  }
  const archGeo = planarTube(arch, 0.11, 7, (s, a, o) => o.set(((s / 0.5 + a) % 1) < 0.45 ? '#e8344e' : '#fffaf5'), false)
  return build([
    { geo: pillar, pos: [-half, 0.8, 0] },
    { geo: pillar, pos: [half, 0.8, 0] },
    { geo: gumdropGeo(12), color: '#3fbf6f', pos: [-half, 1.6, 0], scale: 0.75 },
    { geo: gumdropGeo(12), color: '#e8344e', pos: [half, 1.6, 0], scale: 0.75 },
    { geo: archGeo },
    { geo: gumdropGeo(10), color: '#ffd23f', pos: [0, 3.2, 0], scale: 0.5 },
  ])
}
/** A giant chocolate bar, half unwrapped, standing like a monolith (~4.5 m). */
export function chocBar(): Prop {
  const parts: CPart[] = [{ geo: box(2.6, 4.6, 0.5), color: '#5a3220', pos: [0, 2.0, 0], rot: [0, 0, 0.08] }]
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 2; c++) parts.push({ geo: box(1.05, 0.92, 0.16), color: '#6b3b22', pos: [-0.6 + c * 1.2 + r * 0.08 * 0, 3.6 - r * 1.08, 0.3], rot: [0, 0, 0.08] })
  parts.push({ geo: box(2.75, 2.1, 0.62), color: '#e8344e', pos: [-0.15, 0.9, 0], rot: [0, 0, 0.08] })
  parts.push({ geo: box(2.78, 0.5, 0.64), color: '#ffd23f', pos: [-0.12, 1.3, 0], rot: [0, 0, 0.08] })
  parts.push({ geo: box(1.4, 0.06, 0.9), color: '#d9dce6', pos: [-0.05, 2.0, 0.2], rot: [0.4, 0, 0.12] })
  return build(parts)
}
