/**
 * Sugarplum Hollow's prop families, each built once and drawn with instancing. Sizes are at scale 1;
 * y = 0 is where the prop meets the ground. Parts coloured M (accent magenta) take each instance's colour.
 */
import * as THREE from 'three'
import { roughen } from '../../materials'
import { build, caneGeo, crystalGeo, grng, gumdropGeo, lathe, mintBall, paintFaces, paintVerts, planarTube, SPRINKLE_COLORS, swirlDisc, tf, type CPart, type V3 } from './geo'

/** Accent marker: takes the instance colour. M2 = the accent at 70%, M3 at 45%. */
export const M = '#ff00ff'
export const M2 = '#db00db'
export const M3 = '#b000b0'

const once = <T,>(f: () => T) => {
  let v: T | undefined
  return () => (v ??= f())
}

export const COL = {
  icing: '#fffaf5',
  white: '#fffdfb',
  red: '#e8344e',
  mint: '#b8f0d8',
  pink: '#ffb3cf',
  lemon: '#ffe27a',
  lilac: '#d9b8ff',
  blue: '#8fd3ff',
  ginger: '#b9773f',
  gingerDark: '#8f5427',
  choc: '#5a3220',
  milk: '#8b5a3c',
  cookie: '#cf9455',
  wafer: '#e2b36c',
  cream: '#fff3dc',
  licorice: '#221418',
}

/** Tiny sprinkles over a set of [position, normal] anchors. */
export function sprinkles(anchors: [V3, V3][], seed: number, len = 0.11, thick = 0.028): CPart[] {
  const rand = grng(seed)
  const geo = new THREE.BoxGeometry(thick, thick, len)
  return anchors.map(([p, n], i) => {
    const yaw = rand() * Math.PI * 2
    return {
      geo,
      color: SPRINKLE_COLORS[(i + Math.floor(rand() * 7)) % SPRINKLE_COLORS.length],
      pos: [p[0] + n[0] * thick * 0.5, p[1] + n[1] * thick * 0.5, p[2] + n[2] * thick * 0.5] as V3,
      rot: [0, yaw, 0] as V3,
    }
  })
}
/** Anchors on the upper part of a sphere (centre c, radius r). */
export function onSphere(c: V3, r: number, n: number, seed: number, minY = 0.2): [V3, V3][] {
  const rand = grng(seed)
  const out: [V3, V3][] = []
  for (let i = 0; i < n * 4 && out.length < n; i++) {
    const u = rand() * 2 - 1, a = rand() * Math.PI * 2
    const s = Math.sqrt(1 - u * u)
    const nn: V3 = [Math.cos(a) * s, u, Math.sin(a) * s]
    if (nn[1] < minY) continue
    out.push([[c[0] + nn[0] * r, c[1] + nn[1] * r, c[2] + nn[2] * r], nn])
  }
  return out
}

// ---- canes -------------------------------------------------------------------------------------------------------
/** A candy cane 1 m to the crook (hook radius 0.24), stripes in the accent colour. */
export const caneProp = once(() => build([{ geo: caneGeo({ h: 1, k: 0.24, r: 0.075, along: 16, radial: 6, red: M, pitch: 0.42 }) }]))
/** Tree-sized canes: slimmer relative to height, finer stripes, more segments. */
export const caneTreeProp = once(() =>
  build([
    { geo: caneGeo({ h: 1, k: 0.18, r: 0.052, along: 28, radial: 8, red: M, pitch: 0.2 }) },
    // a sugar-dusted foot so it sits in the frosting
    { geo: lathe([[0.11, 0], [0.09, 0.03], [0.06, 0.05], [0, 0.06]], 9), color: COL.icing },
  ]),
)
/** A plain striped stick (no hook): posts, pretzel-like stakes, fence posts. */
export const stickProp = once(() => build([{ geo: caneGeo({ h: 1, k: 0, r: 0.06, along: 10, radial: 6, red: M, pitch: 0.3, hook: false }) }]))

// ---- lollipops --------------------------------------------------------------------------------------------------
/** A lollipop flower: 1.1 m stick and a 0.3 m swirled pinwheel head (accent + white). */
export const lollyFlowerProp = once(() =>
  build([
    { geo: new THREE.CylinderGeometry(0.025, 0.03, 1.1, 5, 1, true), color: COL.white, pos: [0, 0.55, 0] },
    { geo: swirlDisc(0.3, 0.07, 10, 3, [COL.white, M], 5, 0.9), pos: [0, 1.22, 0] },
  ]),
)
/** A swirl lollipop: 3 m stick, 0.9 m head with a two-tone spiral and a ribbon bow. */
export const lollyProp = once(() =>
  build([
    { geo: new THREE.CylinderGeometry(0.07, 0.08, 3.1, 8, 1, true), color: COL.white, pos: [0, 1.55, 0] },
    { geo: swirlDisc(0.9, 0.2, 24, 5, [COL.white, M, COL.white, M3], 2, 1.25), pos: [0, 3.55, 0] },
    { geo: new THREE.SphereGeometry(0.16, 6, 4), color: '#e8344e', pos: [-0.17, 2.68, 0], scale: [1.2, 0.7, 0.5] },
    { geo: new THREE.SphereGeometry(0.16, 6, 4), color: '#e8344e', pos: [0.17, 2.68, 0], scale: [1.2, 0.7, 0.5] },
    { geo: new THREE.SphereGeometry(0.07, 5, 3), color: '#c4223a', pos: [0, 2.68, 0.02] },
  ]),
)
/** Spinning pinwheel heads (4 folded blades), drawn separately so they can turn. */
export const pinwheelProp = once(() => {
  const blades: CPart[] = []
  const tri = new THREE.BufferGeometry()
  tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.55, 0.05, 0.06, 0.35, 0.5, 0, 0, 0, 0, 0.35, 0.5, 0, 0.55, 0.05, 0.06], 3))
  tri.computeVertexNormals()
  const cols = [M, COL.white, M, COL.white]
  for (let k = 0; k < 4; k++) blades.push({ geo: tri, color: cols[k], rot: [0, 0, (k * Math.PI) / 2] })
  blades.push({ geo: new THREE.SphereGeometry(0.08, 6, 5), color: COL.lemon })
  return build(blades)
})

// ---- gumdrops, mints, pebbles, sprinkles -------------------------------------------------------------------------
/** (open underneath: it always sits sunk in the frosting) */
export const gumdropProp = once(() => build([{ geo: lathe([[0.5, 0], [0.52, 0.08], [0.5, 0.32], [0.44, 0.55], [0.33, 0.72], [0.18, 0.82], [0, 0.85]], 8), color: M }]))
export const gumdropBigProp = once(() => build([{ geo: gumdropGeo(18), color: M }]))
/** Peppermint boulder: a flattened mint ball 1 m in radius, accent wedges. */
export const mintProp = once(() => build([{ geo: mintBall(18, 10, M, COL.white, 8, 0.6), pos: [0, 0.42, 0] }]))
/** Peppermint disc standing on its edge (radius 1, 0.34 thick). */
export const mintDiscProp = once(() => build([{ geo: swirlDisc(1, 0.34, 16, 3, [COL.white, M], 8, 0.55), pos: [0, 0.86, 0] }]))
export const pebbleProp = once(() => build([{ geo: new THREE.IcosahedronGeometry(1, 0), color: M, scale: [1, 0.55, 0.8], pos: [0, 0.3, 0] }]))
export const sprinkleProp = once(() => build([{ geo: new THREE.BoxGeometry(0.034, 0.03, 0.15), color: M, pos: [0, 0.02, 0] }]))

// ---- baked goods -------------------------------------------------------------------------------------------------
export function pleatedWrapper(rBot: number, rTop: number, h: number, pleats: number, a: string, b: string) {
  const pos: number[] = []
  const cols: number[] = []
  const ca = new THREE.Color(a), cb = new THREE.Color(b)
  const n = pleats * 2
  const at = (i: number, top: boolean): V3 => {
    const th = (i / n) * Math.PI * 2
    const r = (top ? rTop : rBot) * (i % 2 ? 0.93 : 1)
    return [Math.cos(th) * r, top ? h : 0, Math.sin(th) * r]
  }
  for (let i = 0; i < n; i++) {
    const p0 = at(i, false), p1 = at(i + 1, false), p2 = at(i, true), p3 = at(i + 1, true)
    pos.push(...p0, ...p2, ...p1, ...p1, ...p2, ...p3)
    const c = Math.floor(i / 2) % 2 ? ca : cb
    for (let k = 0; k < 6; k++) cols.push(c.r, c.g, c.b)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  g.computeVertexNormals()
  return g
}
export const FROSTING_PROFILE: [number, number][] = [
  [0.86, 0.83], [0.92, 0.94], [0.86, 1.07], [0.7, 1.12], [0.75, 1.22], [0.63, 1.34], [0.48, 1.38], [0.53, 1.48], [0.37, 1.6], [0.22, 1.66], [0.21, 1.74], [0.07, 1.86], [0, 1.89],
]
export function swirlLathe(profile: [number, number][], seg: number, ridges = 6, amp = 0.07, twist = 5) {
  const g = lathe(profile, seg)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const r = Math.hypot(x, z)
    if (r < 1e-4) continue
    const th = Math.atan2(z, x)
    const k = 1 + amp * Math.cos(ridges * th + twist * y)
    p.setXYZ(i, (x / r) * r * k, y, (z / r) * r * k)
  }
  g.computeVertexNormals()
  return g
}
/** A cupcake 1.9 m tall: pleated pink/cream wrapper, cake rim, swirled accent frosting, cherry, sprinkles. */
export const cupcakeProp = once(() => {
  const frosting = swirlLathe(FROSTING_PROFILE, 14, 5, 0.06, 6)
  const anchors: [V3, V3][] = []
  const rand = grng(77)
  for (let i = 0; i < 8; i++) {
    const a = rand() * Math.PI * 2, t = 0.15 + rand() * 0.7
    const k = Math.min(FROSTING_PROFILE.length - 2, Math.floor(t * (FROSTING_PROFILE.length - 1)))
    const [r, y] = FROSTING_PROFILE[k]
    anchors.push([[Math.cos(a) * r * 0.98, y + 0.02, Math.sin(a) * r * 0.98], [Math.cos(a) * 0.5, 0.86, Math.sin(a) * 0.5]])
  }
  return build([
    { geo: pleatedWrapper(0.62, 0.8, 0.78, 10, '#ffc2d6', COL.cream) },
    { geo: new THREE.CylinderGeometry(0.85, 0.8, 0.12, 14, 1, true), color: '#d39a58', pos: [0, 0.84, 0] },
    { geo: frosting, color: M },
    { geo: new THREE.SphereGeometry(0.16, 7, 5), color: '#d81f3c', pos: [0, 2.0, 0] },
    { geo: new THREE.CylinderGeometry(0.012, 0.016, 0.22, 4), color: '#5a7a2a', pos: [0.04, 2.2, 0], rot: [0, 0, -0.35] },
    ...sprinkles(anchors, 5),
  ])
})
/** An ice-cream-cone tree, 5 m: waffle cone, three scoops (accent, strawberry, vanilla), drips, a cherry. */
export const coneTreeProp = once(() => {
  const cone = new THREE.ConeGeometry(0.78, 2.5, 12, 4, true)
  cone.rotateX(Math.PI)
  cone.translate(0, 1.05, 0)
  const waffle = paintFaces(cone, (c, _n, out) => {
    const th = Math.atan2(c.z, c.x) / (Math.PI * 2) * 12
    const a = Math.floor(th + c.y * 2.4), b = Math.floor(th - c.y * 2.4)
    out.set((a + b) % 2 === 0 ? '#d9a35a' : '#b97c37')
  })
  const scoop = (r: number) => new THREE.SphereGeometry(r, 11, 7)
  const drip = new THREE.SphereGeometry(0.11, 4, 3)
  const drips = (y: number, r: number, color: string, n: number, seed: number): CPart[] => {
    const rand = grng(seed)
    return Array.from({ length: n }, () => {
      const a = rand() * Math.PI * 2
      return { geo: drip, color, pos: [Math.cos(a) * r * 0.86, y - 0.12 - rand() * 0.12, Math.sin(a) * r * 0.86] as V3, scale: [1, 1.8 + rand(), 1] as V3 }
    })
  }
  return build([
    { geo: waffle },
    { geo: new THREE.TorusGeometry(0.78, 0.09, 4, 14), color: '#c98c45', rot: [Math.PI / 2, 0, 0], pos: [0, 2.3, 0] },
    { geo: scoop(0.86), color: M, pos: [0, 2.82, 0], scale: [1, 0.92, 1] },
    ...drips(2.55, 0.86, M, 6, 3),
    { geo: scoop(0.72), color: '#ffb6cc', pos: [0.06, 3.68, 0.04], scale: [1, 0.92, 1] },
    ...drips(3.45, 0.72, '#ffb6cc', 5, 4),
    { geo: scoop(0.56), color: '#fff3dc', pos: [-0.04, 4.36, 0], scale: [1, 0.92, 1] },
    { geo: new THREE.SphereGeometry(0.15, 7, 5), color: '#d81f3c', pos: [0, 4.95, 0] },
    { geo: new THREE.BoxGeometry(0.1, 0.7, 0.32), color: COL.wafer, pos: [0.32, 4.5, 0.1], rot: [0.1, 0.4, -0.5] },
  ])
})

function cookieShape(bites: number) {
  const pts: THREE.Vector2[] = []
  const N = 44
  const bitesAt = Array.from({ length: bites }, (_, i) => 0.6 + (i - (bites - 1) / 2) * 0.36)
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2
    let x = Math.cos(a), y = Math.sin(a)
    for (const ba of bitesAt) {
      const cx = Math.cos(ba) * 1.06, cy = Math.sin(ba) * 1.06, rb = 0.3
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy)
      if (d < rb) {
        x = cx + (dx / d) * rb
        y = cy + (dy / d) * rb
      }
    }
    pts.push(new THREE.Vector2(x, y))
  }
  return new THREE.Shape(pts)
}
function cookieGeo(bites: number) {
  const g = new THREE.ExtrudeGeometry(cookieShape(bites), { depth: 0.16, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1, curveSegments: 4 })
  g.translate(0, 0, -0.08)
  return paintFaces(g, (_c, n, out) => out.set(Math.abs(n.z) > 0.6 ? COL.cookie : '#a8692f'))
}
/** A giant chocolate-chip cookie (radius 1 m) standing on its edge; `bites` scallops taken out of it. */
function cookieProp(bites: number, seed: number) {
  const rand = grng(seed)
  const chip = new THREE.OctahedronGeometry(0.08, 0)
  const chips: CPart[] = []
  for (const side of [1, -1])
    for (let i = 0; i < 11; i++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 0.78
      chips.push({ geo: chip, color: rand() < 0.5 ? '#3d2114' : '#5a3220', pos: [Math.cos(a) * d, Math.sin(a) * d, side * 0.12], scale: [1, 1, 0.55] })
    }
  return build([{ geo: cookieGeo(bites) }, ...chips].map((p) => ({ ...p, pos: [(p.pos?.[0] ?? 0), (p.pos?.[1] ?? 0) + 0.9, p.pos?.[2] ?? 0] as V3 })))
}
export const cookieWholeProp = once(() => cookieProp(0, 11))
export const cookieBittenProp = once(() => cookieProp(3, 12))
/** A frosted sugar cookie (accent icing face with sprinkles), lying flat-ish, radius 1. */
export const sugarCookieProp = once(() => {
  const base = new THREE.CylinderGeometry(1, 1, 0.18, 22)
  const icing = new THREE.CylinderGeometry(0.88, 0.9, 0.06, 22)
  const anchors: [V3, V3][] = []
  const rand = grng(31)
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 0.78
    anchors.push([[Math.cos(a) * d, 0.24, Math.sin(a) * d], [0, 1, 0]])
  }
  return build([
    { geo: base, color: '#e3b071', pos: [0, 0.09, 0] },
    { geo: icing, color: M, pos: [0, 0.2, 0] },
    ...sprinkles(anchors, 8, 0.13, 0.035),
  ])
})

function gingerShape() {
  const s = new THREE.Shape()
  const P = (x: number, y: number) => new THREE.Vector2(x, y)
  const side: THREE.Vector2[] = [
    P(0.13, 1.2), P(0.3, 1.15), P(0.5, 1.13),
    ...Array.from({ length: 7 }, (_, i) => {
      const a = Math.PI / 2 - (i / 6) * Math.PI
      return P(0.58 + Math.cos(a) * 0.14, 1.0 + Math.sin(a) * 0.14)
    }),
    P(0.42, 0.87), P(0.3, 0.84), P(0.31, 0.56), P(0.42, 0.22),
    ...Array.from({ length: 7 }, (_, i) => {
      const a = (i / 6) * -Math.PI
      return P(0.31 + Math.cos(a) * 0.15, 0.14 + Math.sin(a) * 0.15)
    }),
    P(0.1, 0.36), P(0, 0.42),
  ]
  const pts = [...side, ...side.slice(0, -1).reverse().map((p) => P(-p.x, p.y))]
  s.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i].x, pts[i].y)
  // head: arc from the left of the neck over the top back to the right
  s.absarc(0, 1.44, 0.27, Math.PI + 1.08, -1.08, true)
  return s
}
/** A gingerbread man 1.75 m tall: icing bands at the wrists and ankles, an icing smile, buttons in the accent colour. */
export const gingerProp = once(() => {
  const body = new THREE.ExtrudeGeometry(gingerShape(), { depth: 0.16, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 1, curveSegments: 3 })
  body.translate(0, 0, -0.08)
  const painted = paintFaces(body, (_c, n, out) => out.set(Math.abs(n.z) > 0.6 ? COL.ginger : COL.gingerDark))
  const band = new THREE.BoxGeometry(0.05, 0.2, 0.03)
  const parts: CPart[] = [{ geo: painted }]
  for (const s of [1, -1]) {
    parts.push({ geo: band, color: COL.icing, pos: [s * 0.6, 1.0, 0.135] })
    parts.push({ geo: band, color: COL.icing, pos: [s * 0.31, 0.3, 0.135], rot: [0, 0, Math.PI / 2], scale: [1, 1.2, 1] })
    parts.push({ geo: new THREE.SphereGeometry(0.035, 4, 3), color: '#2a1810', pos: [s * 0.09, 1.5, 0.13] })
  }
  parts.push({ geo: new THREE.TorusGeometry(0.11, 0.02, 3, 7, Math.PI), color: COL.icing, pos: [0, 1.4, 0.14], rot: [0, 0, Math.PI] })
  const button = new THREE.SphereGeometry(0.055, 5, 3)
  for (let k = 0; k < 3; k++) parts.push({ geo: button, color: M, pos: [0, 0.7 + k * 0.15, 0.13], scale: [1, 1, 0.6] })
  return build(parts)
})

/** A pile of five marshmallows (three white, two in the accent colour), ~1.2 m across. */
export const marshmallowProp = once(() => {
  const mm = lathe([[0, 0], [0.33, 0], [0.4, 0.09], [0.4, 0.5], [0.33, 0.6], [0, 0.6]], 8)
  return build([
    { geo: mm, color: COL.white, pos: [-0.32, 0, 0.1] },
    { geo: mm, color: M, pos: [0.38, 0, -0.06], rot: [0, 0.4, 0] },
    { geo: mm, color: COL.white, pos: [0.05, 0.38, -0.45], rot: [Math.PI / 2, 0, 0.3] },
    { geo: mm, color: M2, pos: [0.02, 0.58, 0.05], rot: [0.15, 0, 0.12], scale: 0.85 },
    { geo: mm, color: COL.white, pos: [0.15, 0, 0.55], scale: 0.8 },
  ])
})
/** A frosted shrub: puffy accent-coloured bush with sprinkles, ~1.4 m across. */
export const shrubProp = once(() => {
  const ball = new THREE.IcosahedronGeometry(1, 1)
  const balls: [V3, number][] = [[[0, 0.48, 0], 0.64], [[0.5, 0.34, 0.16], 0.47], [[-0.42, 0.33, 0.12], 0.5]]
  const anchors = balls.flatMap(([c, r], i) => onSphere(c, r, 2, 40 + i, 0.3))
  return build([...balls.map(([c, r]): CPart => ({ geo: ball, color: M, pos: c, scale: r })), ...sprinkles(anchors, 9)])
})
/** Three candy corns standing in the frosting. */
export const candyCornProp = once(() => {
  const corn = paintFaces(new THREE.ConeGeometry(0.16, 0.44, 6, 3), (c, _n, out) => out.set(c.y > 0.07 ? COL.white : c.y > -0.08 ? '#ff8a2a' : '#ffd23f'))
  return build([
    { geo: corn, pos: [0, 0.2, 0], rot: [0.1, 0, 0.08] },
    { geo: corn, pos: [0.28, 0.16, 0.1], rot: [-0.2, 0.5, -0.25], scale: 0.85 },
    { geo: corn, pos: [-0.2, 0.17, 0.22], rot: [0.25, 1.1, 0.18], scale: 0.9 },
  ])
})
/** A stack of four macarons (accent, lemon, accent-dark, mint). */
export const macaronProp = once(() => {
  const shell = lathe([[0, 0], [0.4, 0], [0.45, 0.06], [0.42, 0.13], [0.24, 0.18], [0, 0.19]], 8)
  const fill = new THREE.CylinderGeometry(0.38, 0.38, 0.07, 8, 1, true)
  const colors = [M, '#ffe27a', M3, '#b8f0d8']
  const parts: CPart[] = []
  let y = 0
  colors.forEach((c, i) => {
    const ox = Math.sin(i * 2.1) * 0.04, oz = Math.cos(i * 1.7) * 0.04, ry = i * 0.7
    parts.push({ geo: shell, color: c, pos: [ox, y + 0.19, oz], rot: [Math.PI, ry, 0] })
    parts.push({ geo: fill, color: COL.cream, pos: [ox, y + 0.225, oz] })
    parts.push({ geo: shell, color: c, pos: [ox, y + 0.26, oz], rot: [0, ry, 0] })
    y += 0.45
  })
  return build(parts)
})
/** A giant donut (radius 1), lying flat: dough with accent icing on top and sprinkles. */
export const donutProp = once(() => {
  const t = new THREE.TorusGeometry(0.68, 0.34, 8, 18)
  t.rotateX(-Math.PI / 2)
  const painted = paintFaces(t, (c, _n, out) => {
    const th = Math.atan2(c.z, c.x)
    out.set(c.y > -0.04 + 0.06 * Math.sin(th * 9) ? M : '#dba25e')
  })
  const anchors: [V3, V3][] = []
  const rand = grng(13)
  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2, ring = 0.68 + (rand() - 0.5) * 0.36
    anchors.push([[Math.cos(a) * ring, 0.33, Math.sin(a) * ring], [0, 1, 0]])
  }
  return build([{ geo: painted, pos: [0, 0.34, 0] }, ...sprinkles(anchors, 3).map((p) => ({ ...p, pos: [p.pos![0], p.pos![1] + 0.34, p.pos![2]] as V3 }))])
})
/** The same donut standing on its edge, leaning a little (bottom at y = 0, sunk 0.06). */
export const donutStandProp = once(() => {
  const d = donutProp().solid!.clone()
  d.translate(0, -0.34, 0)
  d.rotateZ(Math.PI / 2 - 0.12)
  d.translate(0.12, 0.96, 0)
  return { solid: d, glow: null }
})
/** A meringue kiss: swirled dollop 0.52 m tall, accent coloured. */
export const kissProp = once(() =>
  build([{ geo: swirlLathe([[0.31, 0], [0.34, 0.07], [0.26, 0.18], [0.23, 0.27], [0.13, 0.38], [0.06, 0.46], [0, 0.53]], 8, 4, 0.14, 9), color: M }]),
)
/** A meringue mushroom: white stem, accent cap with a few dots. */
export const mushroomProp = once(() => {
  const cap = lathe([[0.05, 0], [0.3, 0.02], [0.32, 0.08], [0.27, 0.16], [0.16, 0.23], [0, 0.25]], 8)
  const dot = new THREE.OctahedronGeometry(0.036, 0)
  const parts: CPart[] = [
    { geo: new THREE.CylinderGeometry(0.07, 0.1, 0.36, 6, 1, true), color: COL.white, pos: [0, 0.18, 0] },
    { geo: cap, color: M, pos: [0, 0.33, 0] },
  ]
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.3
    parts.push({ geo: dot, color: COL.white, pos: [Math.cos(a) * 0.19, 0.5, Math.sin(a) * 0.19], scale: [1, 0.5, 1] })
  }
  return build(parts)
})
/** A chunk of chocolate (accent-coloured so it can be dark, milk or white), ~1 m. */
export const chunkProp = once(() => {
  const g = roughen(new THREE.BoxGeometry(1, 0.62, 0.82, 2, 2, 2), 0.07, 2.4, 3)
  return build([{ geo: g, color: M, pos: [0, 0.22, 0] }])
})
/** A truffle boulder: round, dusted (accent), ~1 m. */
export const truffleProp = once(() => {
  const g = roughen(new THREE.IcosahedronGeometry(0.62, 2), 0.06, 3.1, 7)
  return build([{ geo: g, color: M, pos: [0, 0.48, 0], scale: [1, 0.86, 1] }])
})

// ---- cotton-candy trees --------------------------------------------------------------------------------------------
/**
 * A cotton-candy tree 7.6 m tall: a pink-striped paper stick in a frosting dollop, crowned with a big fluffy cloud of
 * spun sugar in the accent colour, paler toward the top (accent shading runs 0.78 → 1.12). Reads from the air.
 */
export const cottonTreeProp = once(() => {
  const puff = (seed: number) => {
    const g = new THREE.IcosahedronGeometry(1, 1)
    const p = g.attributes.position
    const rand = grng(seed)
    // lumpy, so neighbouring puffs don't look like spheres
    for (let i = 0; i < p.count; i++) {
      const k = 1 + (rand() - 0.5) * 0.12
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k)
    }
    g.computeVertexNormals()
    return g
  }
  const shade = (g: THREE.BufferGeometry, y0: number, y1: number, cy: number, r: number) =>
    paintVerts(g, (q, out) => out.setRGB(1, 0, 0.78 + 0.34 * Math.min(1, Math.max(0, (cy + q.y * r - y0) / (y1 - y0)))))
  const crown: [V3, number][] = [
    [[0, 5.35, 0], 1.95],
    [[1.45, 4.85, 0.35], 1.3],
    [[-1.35, 4.9, -0.45], 1.38],
    [[0.3, 4.75, -1.4], 1.22],
    [[-0.35, 4.8, 1.35], 1.25],
    [[0.25, 6.55, 0.1], 1.25],
  ]
  const parts: CPart[] = [
    { geo: caneGeo({ h: 4.1, k: 0, r: 0.17, along: 8, radial: 8, red: '#ff8fb8', white: '#fffaf5', pitch: 1.2, hook: false }) },
    { geo: lathe([[0.6, 0], [0.48, 0.12], [0.26, 0.24], [0, 0.3]], 9), color: COL.icing },
  ]
  crown.forEach(([c, r], i) => parts.push({ geo: shade(puff(80 + i), 3.4, 7.8, c[1], r), pos: c, scale: r }))
  return build(parts)
})

// ---- crystals -----------------------------------------------------------------------------------------------------
/** A cluster of six sugar crystals (accent), ~1.6 m tall. */
export const crystalProp = once(() => {
  const rand = grng(17)
  const parts: CPart[] = [{ geo: crystalGeo(1.3, 0.32), color: M, scale: [0.28, 1, 0.28], pos: [0, -0.1, 0] }]
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rand() * 0.5
    const h = 0.55 + rand() * 0.45, r = 0.13 + rand() * 0.08
    parts.push({ geo: crystalGeo(h, 0.3), color: i % 2 ? M : M2, pos: [Math.cos(a) * 0.22, -0.08, Math.sin(a) * 0.22], rot: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], scale: [r, 1, r] })
  }
  return build(parts)
})

// ---- path furniture -------------------------------------------------------------------------------------------------
/** A licorice lamp post 3.4 m tall with a glowing gumdrop lantern hanging from its crook. */
export const lampProp = once(() => {
  const pole = paintFaces(new THREE.CylinderGeometry(0.075, 0.095, 3.2, 8, 10, true), (c, _n, out) => {
    const th = Math.atan2(c.z, c.x) / (Math.PI * 2)
    out.set(((th + c.y * 1.6) % 1 + 1) % 1 < 0.5 ? '#221418' : '#4a1626')
  })
  const crook: [number, number][] = []
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 0.95
    crook.push([0.3 - Math.cos(a) * 0.3, 3.2 + Math.sin(a) * 0.3])
  }
  const crookGeo = planarTube(crook, 0.06, 6, (_s, _a, out) => out.set('#2a161c'))
  return build([
    { geo: pole, pos: [0, 1.6, 0] },
    { geo: crookGeo },
    { geo: gumdropGeo(10), color: '#e8344e', scale: [0.42, 0.36, 0.42] },
    { geo: new THREE.CylinderGeometry(0.012, 0.012, 0.25, 4), color: '#2a161c', pos: [0.6, 3.07, 0] },
    { geo: gumdropGeo(10), color: COL.icing, pos: [0.6, 2.93, 0], scale: [0.36, 0.14, 0.36] },
    { geo: gumdropGeo(10), color: '#ffb070', glow: true, intensity: 2.6, pos: [0.6, 2.95, 0], rot: [Math.PI, 0, 0], scale: [0.3, 0.42, 0.3] },
  ])
})
/** A wafer fence panel 3 m long: rolled-wafer posts and layered wafer rails, gumdrop caps (accent). */
export const waferFenceProp = once(() => {
  const post = paintFaces(new THREE.CylinderGeometry(0.09, 0.09, 1.15, 8, 4), (c, _n, out) => {
    const th = Math.atan2(c.z, c.x) / (Math.PI * 2)
    out.set(((th + c.y * 3) % 1 + 1) % 1 < 0.5 ? COL.wafer : '#f6d9a4')
  })
  const rail = paintFaces(new THREE.BoxGeometry(2.95, 0.18, 0.09, 1, 4, 1), (c, _n, out) => out.set(Math.floor((c.y + 0.09) / 0.045) % 2 ? COL.cream : COL.wafer))
  return build([
    { geo: post, pos: [-1.45, 0.52, 0] },
    { geo: post, pos: [1.45, 0.52, 0] },
    { geo: rail, pos: [0, 0.42, 0] },
    { geo: rail, pos: [0, 0.86, 0] },
    { geo: gumdropGeo(8), color: M, pos: [-1.45, 1.08, 0], scale: 0.24 },
    { geo: gumdropGeo(8), color: M, pos: [1.45, 1.08, 0], scale: 0.24 },
  ])
})

/** A chocolate-bar paving tile (1 × 0.62 m): a slab (accent at 70%) with a raised square (accent). */
export const tileProp = once(() =>
  build([
    { geo: new THREE.BoxGeometry(0.96, 0.16, 0.58), color: M2, pos: [0, 0.06, 0] },
    { geo: new THREE.BoxGeometry(0.78, 0.06, 0.42), color: M, pos: [0, 0.16, 0] },
  ]),
)

// ---- backdrop giants (few instances, big) ---------------------------------------------------------------------------
export const giantCaneProp = once(() => build([{ geo: caneGeo({ h: 1, k: 0.16, r: 0.045, along: 24, radial: 8, red: M, pitch: 0.16 }) }]))
export const giantLollyProp = once(() =>
  build([
    { geo: new THREE.CylinderGeometry(0.06, 0.07, 3, 6, 1, true), color: COL.white, pos: [0, 1.5, 0] },
    { geo: swirlDisc(1, 0.18, 26, 5, [COL.white, M, COL.white, M3], 2, 1.2), pos: [0, 3.8, 0] },
  ]),
)

// ---- critters ---------------------------------------------------------------------------------------------------------
/** A pink sugar mouse, nose toward +Z, ~0.5 m long. */
export const mouseProp = once(() =>
  build([
    { geo: new THREE.SphereGeometry(0.16, 9, 7), color: '#ffc4d6', pos: [0, 0.14, 0], scale: [0.85, 0.8, 1.3] },
    { geo: new THREE.SphereGeometry(0.1, 8, 6), color: '#ffc4d6', pos: [0, 0.2, 0.2], scale: [0.9, 0.85, 1.2] },
    { geo: new THREE.SphereGeometry(0.06, 7, 5), color: '#ff8fb0', pos: [-0.07, 0.3, 0.17], scale: [1, 1, 0.4] },
    { geo: new THREE.SphereGeometry(0.06, 7, 5), color: '#ff8fb0', pos: [0.07, 0.3, 0.17], scale: [1, 1, 0.4] },
    { geo: new THREE.SphereGeometry(0.022, 5, 4), color: '#e8344e', pos: [0, 0.2, 0.32] },
    { geo: new THREE.SphereGeometry(0.016, 4, 3), color: '#1a1012', pos: [-0.045, 0.24, 0.28] },
    { geo: new THREE.SphereGeometry(0.016, 4, 3), color: '#1a1012', pos: [0.045, 0.24, 0.28] },
    { geo: planarTube([[0, 0.1], [0, 0.0], [0.08, -0.12], [0.02, -0.26]].map(([a, b]) => [b, a + 0.06] as [number, number]), 0.012, 4, (_s, _a, o) => o.set('#ff9fbd')), rot: [0, -Math.PI / 2, 0], pos: [0, 0, -0.18] },
  ]),
)
/** A candy-paper butterfly (accent wings), wings spread along X; flapping = scaling X. */
export const butterflyProp = once(() => {
  const wing = new THREE.BufferGeometry()
  const v = [0, 0, 0, 0.22, 0.02, 0.16, 0.26, 0.03, -0.04, 0, 0, 0, 0.26, 0.03, -0.04, 0.16, 0.0, -0.18]
  const both: number[] = []
  for (const sx of [1, -1]) {
    const t = v.map((x, i) => (i % 3 === 0 ? x * sx : x))
    for (let k = 0; k < t.length; k += 9) {
      both.push(...t.slice(k, k + 9))
      both.push(...t.slice(k, k + 3), ...t.slice(k + 6, k + 9), ...t.slice(k + 3, k + 6))
    }
  }
  wing.setAttribute('position', new THREE.Float32BufferAttribute(both, 3))
  wing.computeVertexNormals()
  return build([
    { geo: wing, color: M },
    { geo: new THREE.CapsuleGeometry(0.018, 0.14, 1, 4), color: '#3a2430', rot: [Math.PI / 2, 0, 0] },
  ])
})
/** A round sugar songbird (accent body), facing +Z, ~0.35 m. */
export const songbirdProp = once(() =>
  build([
    { geo: new THREE.SphereGeometry(0.14, 9, 7), color: M, pos: [0, 0.14, 0], scale: [0.9, 0.9, 1.15] },
    { geo: new THREE.SphereGeometry(0.09, 8, 6), color: M, pos: [0, 0.27, 0.1] },
    { geo: new THREE.SphereGeometry(0.1, 7, 5), color: COL.white, pos: [0, 0.1, 0.06], scale: [0.8, 0.7, 0.9] },
    { geo: new THREE.ConeGeometry(0.03, 0.08, 4), color: '#ffb23f', pos: [0, 0.27, 0.21], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.BoxGeometry(0.1, 0.02, 0.16), color: M3, pos: [0, 0.2, -0.17], rot: [0.5, 0, 0] },
    { geo: new THREE.SphereGeometry(0.018, 4, 3), color: '#1a1012', pos: [-0.05, 0.3, 0.17] },
    { geo: new THREE.SphereGeometry(0.018, 4, 3), color: '#1a1012', pos: [0.05, 0.3, 0.17] },
  ]),
)
/** A sugar swallow for the flock overhead: a simple V, ~1 m span. */
export const swallowProp = once(() =>
  build([
    { geo: new THREE.BoxGeometry(0.55, 0.03, 0.16), color: '#7a4e8a', pos: [0.26, 0.06, 0], rot: [0, 0.25, 0.25] },
    { geo: new THREE.BoxGeometry(0.55, 0.03, 0.16), color: '#7a4e8a', pos: [-0.26, 0.06, 0], rot: [0, -0.25, -0.25] },
    { geo: new THREE.CapsuleGeometry(0.06, 0.22, 1, 5), color: '#ffd6e6', rot: [Math.PI / 2, 0, 0] },
  ]),
)
/** A soft puff of chimney smoke (unit radius). */
export const puffGeo = once(() => new THREE.IcosahedronGeometry(1, 1))

/** A chunky pretzel-stick (for scaffolding), 1 m long along Y. */
export const pretzelGeo = once(() => paintVerts(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), (_p, out) => out.set('#a5652c')))

export { tf }
