/**
 * The Frozen Coast prop library. Each prop is built once (lazily) from coloured primitive parts and drawn
 * with <PropInstances> (1 draw call for the solid part, 1 for its glow). Part-list builders (…Parts) are
 * exported too, so small items can be composed into clutter piles and vignettes.
 * Local frames: y = 0 is the ground, +Z is the prop's front (or, for leaning things, the leeward side).
 */
import * as THREE from 'three'
import { roughen } from '../../materials'
import { rng } from '../../shape'
import { buildProp, type Part, type Prop } from '../scatter'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ball, box, cone, cyl, dome, floeGeo, glow, hullGeo, lump, paint, paintFaces, place, prism, rod, torus, type V3 } from './geo'

export const COL = {
  granite: '#6e747c',
  graniteD: '#4f565e',
  graniteL: '#8b9198',
  wood: '#8f7f6c',
  woodD: '#665646',
  woodL: '#ab9c84',
  plank: '#9c8466',
  red: '#b83a32',
  redD: '#8a2a25',
  orange: '#f08a24',
  rope: '#b8a27a',
  dune: '#c8b47c',
  ice: '#cdeaf4',
  foam: '#f2f8fb',
  needle: '#2c5444',
  needle2: '#3a6450',
  needle3: '#28493c',
  bark: '#6a5848',
  iron: '#34383f',
  brass: '#c9a23a',
  white: '#efebe3',
  net: '#3f5548',
  canvas: '#d6cdb9',
  navy: '#22324a',
  teal: '#3f7480',
  ochre: '#d29a3a',
  drift: '#b9ad9b',
  snow: '#f4f7fb',
}

const memo = <T,>(f: () => T) => {
  let v: T | undefined
  return () => (v ??= f())
}

const UP = new THREE.Vector3(0, 1, 0)
/** A thin open cone from base to tip (grass blades, fish, splinters): 3 triangles. */
function blade(a: V3, b: V3, r: number, color: string): Part {
  const va = new THREE.Vector3(...a)
  const vb = new THREE.Vector3(...b)
  const d = vb.clone().sub(va)
  const len = d.length()
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()))
  const m = va.add(vb).multiplyScalar(0.5)
  return { geo: new THREE.ConeGeometry(r, len, 3, 1, true), color, pos: [m.x, m.y, m.z], rot: [e.x, e.y, e.z] }
}

const GR_BASE = new THREE.Color('#6a7480')
const GR_DARK = new THREE.Color('#444d59')
const GR_LIGHT = new THREE.Color('#8e98a4')
const GR_WARM = new THREE.Color('#7b7877')
const LICHEN_O = new THREE.Color('#c98c3e')
const LICHEN_G = new THREE.Color('#93a05c')
const _g = new THREE.Color()
/**
 * Weathered granite, one colour per facet: grey with lighter and warmer flecks, darker undersides, and
 * orange/olive lichen spots on the upward faces. `f` scales the pattern to the rock's size.
 */
function granite(seed: number, f = 1, lichen = 0.16) {
  return (x: number, y: number, z: number, ny: number) => {
    const n = Math.sin(x * 3.1 * f + seed) * Math.cos(z * 2.7 * f - seed * 0.7) + 0.7 * Math.sin(y * 4.3 * f + x * 1.7 * f + seed)
    _g.copy(GR_BASE).lerp(n > 0 ? GR_LIGHT : GR_DARK, Math.min(1, Math.abs(n) * 0.32))
    const w = Math.sin(x * 1.3 * f - z * 1.1 * f + seed * 3)
    if (w > 0.55) _g.lerp(GR_WARM, 0.3)
    if (ny < -0.3) _g.multiplyScalar(0.78)
    const l = Math.sin(x * 7.3 * f + z * 5.1 * f + seed) * Math.sin(y * 6.1 * f - x * 3.3 * f + seed * 2)
    if (ny > -0.1 && l > 1 - lichen * 2) _g.lerp(seed % 2 ? LICHEN_O : LICHEN_G, 0.75)
    return _g
  }
}
const graniteGeo = (g: THREE.BufferGeometry, seed: number, f = 1, lichen = 0.16) => paintFaces(g, granite(seed, f, lichen))

// ---------------------------------------------------------------------------------------------------------
// Trees, rocks, ice

/** A craggy foliage clump (roughened, flattened icosahedron) for bushes and fleece. */
const pad = (rx: number, ry: number, rz: number, color: string, pos: V3, rot: V3, seed: number): Part => ({ geo: lump(1, 0.3, 2.3, seed), color, pos, rot, scale: [rx, ry, rz] })

const SNOW = new THREE.Color(COL.snow)
const SNOW_SH = new THREE.Color('#dfe8f2')
const NEEDLES = [new THREE.Color('#2a4d3e'), new THREE.Color('#33584a'), new THREE.Color('#244236')]
const BARK = new THREE.Color(COL.bark)
/**
 * A wind-flagged spruce built from cone tiers that sweep leeward (+Z) up a curving trunk; snow painted on the
 * upper faces in patches (draw it with the bare material). `h` ≈ height, `lean` how far the crown is blown.
 */
function flagPine(h: number, lean: number, tiers: number, seed: number): Prop {
  const rand = rng(seed)
  const geos: THREE.BufferGeometry[] = []
  const trunkPts: V3[] = []
  for (let i = 0; i <= 4; i++) {
    const t = i / 4
    trunkPts.push([Math.sin(t * 2.1 + seed) * 0.08, t * h * 0.92, lean * t * t])
  }
  const trunk: THREE.BufferGeometry[] = []
  for (let i = 0; i < 4; i++) {
    const p = rod(trunkPts[i], trunkPts[i + 1], 0.24 * (1 - i * 0.2), COL.bark, 6, 0.24 * (1 - (i + 1) * 0.2))
    const g = p.geo.clone()
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...(p.pos as V3)), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot as V3))), new THREE.Vector3(1, 1, 1))
    g.applyMatrix4(m)
    trunk.push(g.toNonIndexed())
  }
  const tr = mergeGeometries(trunk)
  tr.deleteAttribute('uv')
  geos.push(paint(tr, () => BARK))
  for (let k = 0; k < tiers; k++) {
    const t = k / (tiers - 1)
    const y = h * (0.28 + t * 0.62)
    const r = (1 - t * 0.72) * h * 0.27
    const ch = h * (0.26 - t * 0.08)
    const g = roughen(new THREE.ConeGeometry(r, ch, 7, 2), 0.08, 2.4, seed + k * 7)
    // swept leeward: stretched and shifted toward +Z, the windward side cropped short
    g.scale(1, 1, 1.25)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) if (pos.getZ(i) < 0) pos.setZ(i, pos.getZ(i) * 0.45)
    g.rotateX(0.18 + t * 0.12)
    g.rotateY((rand() - 0.5) * 0.6)
    const tz = lean * ((y / h) ** 2) + r * 0.32
    g.translate((rand() - 0.5) * 0.25, y, tz)
    const col = NEEDLES[k % 3]
    geos.push(
      paintFaces(g, (x, yy, z, ny) => {
        const patch = Math.sin(x * 2.3 + seed) * Math.cos(z * 1.9 - yy * 0.7) - 0.1
        return ny > 0.6 && patch > 0 ? (ny > 0.8 ? SNOW : SNOW_SH) : col
      }),
    )
  }
  const solid = mergeGeometries(geos)
  solid.computeBoundingSphere()
  return { solid, glow: null }
}

/** A wind-bent spruce, ~7 m, crown blown leeward (+Z). */
export const bentPineA = memo(() => flagPine(7, 2.4, 5, 3))
/** A low krummholz spruce, ~3.6 m, flattened by the wind. */
export const bentPineB = memo(() => flagPine(3.6, 1.6, 3, 9))

/** A juniper bush hunkered against the wind: dark craggy clumps under a cap of snow (~1.1 m). */
export const juniper = memo(() =>
  buildProp([
    pad(1.05, 0.62, 0.95, '#34452f', [0, 0.38, 0], [0, 0, 0], 31),
    pad(0.75, 0.5, 0.7, '#3e5236', [0.55, 0.42, 0.35], [0, 0.5, 0], 32),
    pad(0.6, 0.45, 0.62, '#2f3f2b', [-0.5, 0.32, 0.3], [0, 1.1, 0], 33),
    pad(0.55, 0.42, 0.55, '#3a4a33', [0.15, 0.78, 0.25], [0, 0.3, 0], 34),
  ]),
)
/** Heather and crowberry: a low mauve-brown cushion with a few dry stems (~0.6 m). */
export const heather = memo(() => {
  const rand = rng(91)
  const P: Part[] = [pad(0.95, 0.36, 0.85, '#6f5864', [0, 0.14, 0], [0, 0, 0], 41), pad(0.6, 0.3, 0.55, '#5d4b52', [0.55, 0.12, -0.25], [0, 0.7, 0], 42), pad(0.5, 0.26, 0.5, '#7b6a52', [-0.5, 0.1, 0.3], [0, 1.4, 0], 43)]
  for (let i = 0; i < 6; i++) {
    const a = rand() * Math.PI * 2, d = 0.3 + rand() * 0.45
    P.push(blade([Math.cos(a) * d, 0.2, Math.sin(a) * d], [Math.cos(a) * (d + 0.15), 0.62 + rand() * 0.25, Math.sin(a) * (d + 0.15)], 0.04, i % 2 ? '#8a6d5c' : '#a08a64'))
  }
  return buildProp(P)
})
/** A rowan in winter: a small bare tree hung with bunches of scarlet berries (~3.6 m). */
export const rowan = memo(() => {
  const P: Part[] = [
    rod([0, 0, 0], [0.1, 1.6, 0.15], 0.13, '#5c4d40', 6, 0.1),
    rod([0.1, 1.5, 0.15], [0.8, 2.7, 0.6], 0.07, '#5c4d40', 5, 0.04),
    rod([0.1, 1.6, 0.15], [-0.6, 2.9, 0.4], 0.07, '#5c4d40', 5, 0.04),
    rod([0.1, 1.6, 0.15], [0.2, 3.3, -0.3], 0.06, '#5c4d40', 5, 0.035),
    rod([0.05, 1.2, 0.1], [-0.7, 1.9, -0.5], 0.05, '#5c4d40', 4, 0.03),
    rod([0.5, 2.3, 0.4], [1.2, 2.8, 0.1], 0.035, '#5c4d40', 4, 0.02),
    rod([-0.3, 2.4, 0.3], [-1.0, 2.6, 0.9], 0.035, '#5c4d40', 4, 0.02),
  ]
  for (const [x, y, z, k] of [[0.8, 2.6, 0.6, 1], [-0.6, 2.8, 0.4, 1.1], [0.2, 3.2, -0.3, 0.9], [-0.7, 1.85, -0.5, 0.8], [1.2, 2.7, 0.1, 0.8], [-1.0, 2.5, 0.9, 0.9], [0.45, 2.0, 0.5, 0.7]] as const) {
    P.push(ball(0.2 * k, 0.15 * k, 0.2 * k, '#c42f2a', [x, y, z], [0, 0, 0], true))
    P.push(ball(0.12 * k, 0.1 * k, 0.12 * k, '#e0482d', [x + 0.1 * k, y - 0.1 * k, z + 0.06], [0, 0, 0], true))
  }
  P.push(dome(0.5, 0.18, 0.5, COL.snow, [0, 0, 0]))
  return buildProp(P)
})
/** A shaggy northern sheep (cream or brown fleece by instance colour), facing +Z. */
export const sheep = memo(() =>
  buildProp([
    pad(0.5, 0.42, 0.72, '#f0e9dc', [0, 0.82, 0], [0, 0, 0], 51),
    pad(0.32, 0.3, 0.3, '#ece4d4', [0, 0.95, -0.55], [0, 0, 0], 52),
    ball(0.15, 0.17, 0.26, '#2f2a28', [0, 0.92, 0.72], [0.35, 0, 0]),
    ball(0.12, 0.05, 0.06, '#2f2a28', [0.16, 1.02, 0.6], [0, 0, 0.5], true),
    ball(0.12, 0.05, 0.06, '#2f2a28', [-0.16, 1.02, 0.6], [0, 0, -0.5], true),
    ...[[0.22, 0.38], [-0.22, 0.38], [0.22, -0.4], [-0.22, -0.4]].map(([x, z]) => cyl(0.05, 0.045, 0.62, '#2f2a28', [x, 0.31, z], [0, 0, 0], 5)),
  ]),
)

/** A rounded granite boulder (unit size, ~0.5 m buried). */
export const boulder = memo((): Prop => {
  const g = lump(1, 0.2, 1.7, 5)
  g.scale(1.2, 0.74, 1)
  g.translate(0, 0.28, 0)
  const solid = graniteGeo(g, 6, 1.6, 0.05)
  solid.computeBoundingSphere()
  return { solid, glow: null }
})

/** An angular granite block. */
export const block = memo((): Prop => {
  const g = roughen(new THREE.BoxGeometry(1.5, 1, 1.2, 2, 2, 2), 0.1, 2.3, 9)
  g.translate(0, 0.36, 0)
  const solid = graniteGeo(g, 9, 1.4, 0)
  solid.computeBoundingSphere()
  return { solid, glow: null }
})

/** A granite tor: weathered slabs stacked ~4 m high (scale it up for landmarks). */
export const tor = memo((): Prop => {
  const slab = (w: number, h: number, d: number, pos: V3, ry: number, seed: number) => {
    const g = roughen(new THREE.BoxGeometry(w, h, d, 4, 2, 4), 0.38, 1.1, seed)
    g.rotateY(ry)
    g.translate(...pos)
    const base = granite(seed, 0.9, 0)
    return paint(g.toNonIndexed(), (x, y, z, ny) => base(x * 0.5, y * 0.5, z * 0.5, ny))
  }
  const solid = mergeGeometries([
    slab(3.4, 1.5, 2.8, [0, 0.55, 0], 0, 1),
    slab(2.8, 1.25, 2.3, [0.2, 1.85, 0.1], 0.35, 2),
    slab(2.0, 1.05, 1.7, [-0.1, 2.95, -0.1], -0.25, 3),
    slab(1.3, 0.8, 1.2, [0.15, 3.75, 0.05], 0.5, 4),
    slab(1.7, 1.9, 1.5, [2.1, 0.75, 0.6], 0.2, 5),
    slab(1.2, 1.0, 1.1, [-1.9, 0.35, -0.8], -0.4, 6),
  ])
  solid.computeBoundingSphere()
  return { solid, glow: null }
})

const STRATA_WET = new THREE.Color('#353b42')
/**
 * A unit sea-cliff block of granite columns, hung from its top-back edge: y −1..0, z 0..1 (+Z = seaward),
 * x ±0.55. Three rows of hexagonal columns step down toward the sea, so snow lies on their tops. Place the
 * origin on the cliff top just behind the edge and scale it down to the ice and out past the cliff foot.
 */
export const cliffRock = memo((): Prop => {
  const rand = rng(707)
  const geos: THREE.BufferGeometry[] = []
  const cols = [new THREE.Color('#5d646d'), new THREE.Color('#6b727b'), new THREE.Color('#545b64'), new THREE.Color('#737a82')]
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 4; i++) {
      const x = -0.42 + i * 0.28 + (row % 2 ? 0.14 : 0) + (rand() - 0.5) * 0.04
      if (x > 0.5) continue
      const z = 0.17 + row * 0.33
      // the rows step down only a little (at most 3.5% of the block's height), so the cliff top reads as one edge
      const top = -(row * 0.01 + rand() * (0.006 + row * 0.0045))
      const h = top + 1.04
      const g = new THREE.CylinderGeometry(0.165, 0.18, h, 6, 1)
      g.rotateY(rand() * 0.5)
      g.rotateX((rand() - 0.5) * 0.04)
      g.translate(x, top - h / 2, z)
      const c = cols[(row + i * 3 + (rand() * 4) | 0) % 4]
      geos.push(
        paint(g.toNonIndexed(), (_x, y, _z, ny) => {
          _g.copy(c)
          if (ny > 0.5) _g.lerp(GR_LIGHT, 0.4)
          else if (y < -0.9) _g.lerp(STRATA_WET, 0.55)
          else if (Math.sin(y * 23 + x * 9) > 0.85) _g.multiplyScalar(0.82)
          return _g
        }),
      )
    }
  const solid = mergeGeometries(geos)
  solid.computeBoundingSphere()
  return { solid, glow: null }
})

/** A unit sea stack: a bundle of granite columns (radius ~1 at the foot, height 1), the tallest in the middle. */
export const seaStack = memo((): Prop => {
  const rand = rng(911)
  const geos: THREE.BufferGeometry[] = []
  const cols = [new THREE.Color('#5d646d'), new THREE.Color('#6b727b'), new THREE.Color('#545b64'), new THREE.Color('#737a82')]
  const ring: [number, number, number][] = [[0, 0, 1]]
  for (let k = 0; k < 6; k++) ring.push([Math.cos(k * 1.047 + 0.3) * 0.55, Math.sin(k * 1.047 + 0.3) * 0.55, 0.62 + rand() * 0.3])
  for (let k = 0; k < 5; k++) ring.push([Math.cos(k * 1.26 + 0.9) * 0.95, Math.sin(k * 1.26 + 0.9) * 0.95, 0.12 + rand() * 0.25])
  ring.forEach(([x, z, h], i) => {
    const g = new THREE.CylinderGeometry(0.3, 0.33, h, 6, 1)
    g.rotateY(rand())
    g.translate(x, h / 2, z)
    const c = cols[i % 4]
    geos.push(
      paint(g.toNonIndexed(), (_x, y, _z, ny) => {
        _g.copy(c)
        if (ny > 0.5) _g.lerp(GR_LIGHT, 0.4)
        else if (y < 0.06) _g.lerp(STRATA_WET, 0.55)
        else if (Math.sin(y * 31 + x * 7) > 0.85) _g.multiplyScalar(0.82)
        return _g
      }),
    )
  })
  const solid = mergeGeometries(geos)
  solid.computeBoundingSphere()
  return { solid, glow: null }
})

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const _c = new THREE.Color()
const BERG_TOP = new THREE.Color('#e6f6fc')
const BERG_MID = new THREE.Color('#9fd6ec')
const BERG_DEEP = new THREE.Color('#4f9cc0')
const bergPaint = (lo: number, hi: number) => (_x: number, y: number, _z: number, ny: number) =>
  _c
    .copy(BERG_DEEP)
    .lerp(BERG_MID, smooth(lo, lo + 0.5, y))
    .lerp(BERG_TOP, smooth(hi - 0.4, hi + 0.2, y))
    .multiplyScalar(ny < -0.25 ? 0.75 : 1)

/** A pinnacle iceberg (unit, origin at the waterline): a jagged main peak and two lesser ones. */
export const bergA = memo((): Prop => {
  const peak = (sx: number, sy: number, sz: number, x: number, z: number, seed: number) => {
    const g = roughen(new THREE.IcosahedronGeometry(1, 1), 0.3, 1.7, seed)
    const p = g.attributes.position
    // sharpen toward the top: pull the upper vertices in
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      if (y > 0) {
        const k = 1 - y * 0.55
        p.setX(i, p.getX(i) * k)
        p.setZ(i, p.getZ(i) * k)
      }
    }
    g.scale(sx, sy, sz)
    g.translate(x, sy * 0.35, z)
    return g.toNonIndexed()
  }
  const g = mergeGeometries([peak(1, 1.9, 0.85, 0, 0, 21), peak(0.7, 1.2, 0.6, 0.75, 0.25, 22), peak(0.6, 0.9, 0.55, -0.7, -0.2, 23)])
  g.computeVertexNormals()
  return { solid: paint(g, bergPaint(-0.2, 1.5)), glow: null }
})

/** A tabular iceberg: sheer sides and a flat snowy top (unit, top at y ≈ 0.75). */
export const bergB = memo((): Prop => {
  const g = roughen(new THREE.BoxGeometry(2, 1, 1.5, 4, 3, 3), 0.09, 2.4, 31)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    if (y > 0.35) p.setY(i, 0.5 + (y - 0.5) * 0.2)
  }
  g.translate(0, 0.25, 0)
  g.computeVertexNormals()
  return { solid: paint(g, bergPaint(-0.25, 0.7)), glow: null }
})

/** A sea-ice slab (1 × 0.2 × 0.72), for pressure ridges and beaches of stacked ice. */
export const iceSlab = memo(() => buildProp([{ geo: roughen(new THREE.BoxGeometry(1, 0.2, 0.72, 2, 1, 2), 0.035, 4, 13), color: '#c6e6f2' }]))

/** Flat floes (unit radius, top 0.14 above the ice), two outlines. */
export const floeA = memo(() => buildProp([{ geo: floeGeo(5, 15, 0.3, 0.07), color: '#d8edf5' }]))
export const floeB = memo(() => buildProp([{ geo: floeGeo(17, 12, 0.35, 0.12), color: '#cfe7f1' }]))

/** A clump of dune grass poking out of a little snow mound. */
export const duneGrass = memo(() => {
  const rand = rng(77)
  const cols = [COL.dune, '#b59e62', '#d9c890', '#a8925a']
  const P: Part[] = [dome(0.45, 0.16, 0.45, COL.snow, [0, -0.03, 0])]
  for (let i = 0; i < 8; i++) {
    const a = rand() * Math.PI * 2, d = 0.05 + rand() * 0.24
    const h = 0.65 + rand() * 0.75
    const lean = 0.18 + rand() * 0.4
    const bx = Math.cos(a) * d, bz = Math.sin(a) * d
    P.push(blade([bx, 0, bz], [bx + Math.cos(a) * Math.sin(lean) * h, Math.cos(lean) * h, bz + Math.sin(a) * Math.sin(lean) * h], 0.045, cols[i % 4]))
  }
  return buildProp(P)
})

/** A bleached driftwood log with a root knob and a branch. */
export const driftwood = memo(() =>
  buildProp([
    rod([-1.6, 0.13, 0], [1.6, 0.16, 0.12], 0.17, COL.drift, 6, 0.11),
    ball(0.26, 0.22, 0.26, '#a99d89', [-1.65, 0.16, 0], [0, 0, 0], true),
    rod([0.5, 0.16, 0.06], [1.2, 0.5, 0.65], 0.06, '#a99d89', 4, 0.03),
    rod([-0.9, 0.15, 0.0], [-1.5, 0.3, -0.6], 0.05, '#a99d89', 4, 0.025),
  ]),
)

/** A stacked-stone cairn, ~1.7 m. */
export const cairn = memo(() =>
  buildProp([
    { geo: new THREE.DodecahedronGeometry(1, 0), color: COL.granite, pos: [0, 0.2, 0], scale: [0.62, 0.34, 0.52] },
    { geo: new THREE.DodecahedronGeometry(1, 0), color: COL.graniteL, pos: [0.04, 0.62, 0.02], rot: [0, 0.6, 0], scale: [0.5, 0.3, 0.42] },
    { geo: new THREE.DodecahedronGeometry(1, 0), color: COL.granite, pos: [-0.03, 0.98, 0], rot: [0, 1.4, 0], scale: [0.38, 0.26, 0.33] },
    { geo: new THREE.DodecahedronGeometry(1, 0), color: COL.graniteD, pos: [0.02, 1.28, 0.02], rot: [0, 0.3, 0], scale: [0.28, 0.21, 0.26] },
    { geo: new THREE.DodecahedronGeometry(1, 0), color: COL.graniteL, pos: [0, 1.53, 0], rot: [0, 2, 0], scale: [0.17, 0.19, 0.17] },
  ]),
)

// ---------------------------------------------------------------------------------------------------------
// Harbour clutter (part lists, so they can be composed)

export function barrelParts(): Part[] {
  const prof = [0.29, 0.33, 0.355, 0.36, 0.355, 0.33, 0.29].map((r, i) => new THREE.Vector2(r, i * 0.15))
  return [
    { geo: new THREE.LatheGeometry(prof, 9), color: '#87603f' },
    cyl(0.3, 0.3, 0.03, '#5e4430', [0, 0.9, 0], [0, 0, 0], 9),
    torus(0.345, 0.025, COL.iron, [0, 0.2, 0], [Math.PI / 2, 0, 0], Math.PI * 2, 10),
    torus(0.345, 0.025, COL.iron, [0, 0.72, 0], [Math.PI / 2, 0, 0], Math.PI * 2, 10),
  ]
}
export function crateParts(w = 0.8, h = 0.6, d = 0.6, color = '#a3845e'): Part[] {
  return [
    box(w, h, d, color, [0, h / 2, 0]),
    box(w + 0.03, 0.08, d + 0.03, COL.woodD, [0, h * 0.25, 0]),
    box(w + 0.03, 0.08, d + 0.03, COL.woodD, [0, h * 0.75, 0]),
  ]
}
/** A lobster creel: a slatted base with a netted hoop over it (0.9 × 0.6 × 0.55). */
export function potParts(): Part[] {
  const net = new THREE.CylinderGeometry(0.3, 0.3, 0.88, 7, 1, true, 0, Math.PI)
  return [
    box(0.92, 0.06, 0.62, COL.woodD, [0, 0.03, 0]),
    { geo: net, color: COL.net, pos: [0, 0.06, 0], rot: [0, 0, Math.PI / 2] },
    torus(0.3, 0.022, COL.wood, [-0.42, 0.06, 0], [0, Math.PI / 2, 0], Math.PI, 7),
    torus(0.3, 0.022, COL.wood, [0, 0.06, 0], [0, Math.PI / 2, 0], Math.PI, 7),
    torus(0.3, 0.022, COL.wood, [0.42, 0.06, 0], [0, Math.PI / 2, 0], Math.PI, 7),
  ]
}
export function buoyParts(color = COL.orange): Part[] {
  return [
    ball(0.34, 0.34, 0.34, color, [0, 0.32, 0]),
    cyl(0.35, 0.35, 0.1, COL.white, [0, 0.32, 0], [0, 0, 0], 10),
    torus(0.08, 0.025, COL.iron, [0, 0.69, 0], [0, 0, 0], Math.PI * 2, 6),
  ]
}
export function coilParts(): Part[] {
  return [0.05, 0.13, 0.21].map((y, i) => torus(0.32 - i * 0.03, 0.055, COL.rope, [0, y, 0], [Math.PI / 2, 0, i * 0.7], Math.PI * 2, 10))
}
export function anchorParts(s = 1, color = COL.iron): Part[] {
  const k = (v: V3): V3 => [v[0] * s, v[1] * s, v[2] * s]
  return [
    rod(k([0, 0.25, 0]), k([0, 2.0, 0]), 0.09 * s, color, 6),
    rod(k([-0.75, 1.75, 0]), k([0.75, 1.75, 0]), 0.06 * s, color, 5),
    torus(0.16 * s, 0.035 * s, color, k([0, 2.15, 0]), [0, 0, 0], Math.PI * 2, 8),
    torus(0.75 * s, 0.08 * s, color, k([0, 1.0, 0]), [0, 0, Math.PI], Math.PI, 10),
    cone(0.2 * s, 0.4 * s, color, k([0.75, 1.05, 0]), [0, 0, -0.4], 4),
    cone(0.2 * s, 0.4 * s, color, k([-0.75, 1.05, 0]), [0, 0, 0.4], 4),
  ]
}

export const potStack = memo(() => {
  const P: Part[] = []
  const at = (x: number, y: number, z: number, ry: number) => P.push(...place(potParts(), x, y, z, ry))
  at(-0.48, 0, 0, 0)
  at(0.48, 0, 0.02, 0.05)
  at(0, 0, 0.7, Math.PI / 2 + 0.1)
  at(-0.45, 0.42, 0.02, 0.08)
  at(0.47, 0.42, 0, -0.06)
  at(0.02, 0.84, 0.05, 0.2)
  P.push(...place(buoyParts(), 1.15, 0, 0.5, 0, 0.8), ...place(coilParts(), -1.1, 0, 0.6, 0))
  return buildProp(P)
})
export const barrel = memo(() => buildProp(barrelParts()))
export const crate = memo(() => buildProp(crateParts()))
export const buoy = memo(() => buildProp(buoyParts()))
export const ropeCoil = memo(() => buildProp(coilParts()))

/** A pile of harbour gear: barrels, crates, a coil, an anchor and a buoy. */
export const clutterA = memo(() =>
  buildProp([
    ...place(barrelParts(), 0, 0, 0, 0),
    ...place(barrelParts(), 0.72, 0, 0.12, 0.6),
    ...place(barrelParts(), 0.36, 0.95, 0.06, 0.2, 0.95),
    ...place(crateParts(), -0.95, 0, 0.1, 0.3),
    ...place(crateParts(0.6, 0.45, 0.5, '#b39169'), -0.95, 0.6, 0.15, -0.2),
    ...place(coilParts(), 0.4, 0, 0.95, 0),
    ...place(buoyParts('#d8462e'), -0.3, 0, 1.0, 0, 0.8),
  ]),
)
/** Crates and fish boxes stacked by a pair of oars and a net heap. */
export const clutterB = memo(() =>
  buildProp([
    ...place(crateParts(), 0, 0, 0, 0),
    ...place(crateParts(), 0.85, 0, 0.05, 0.1),
    ...place(crateParts(0.8, 0.6, 0.6, '#9b7a55'), 0.4, 0.6, 0.02, -0.15),
    ...place(crateParts(0.7, 0.3, 0.5, '#5f7f8c'), -0.8, 0, 0.3, 0.4),
    ...place(crateParts(0.7, 0.3, 0.5, '#5f7f8c'), -0.8, 0.3, 0.32, 0.5),
    dome(0.75, 0.32, 0.6, COL.net, [0.4, 0, 1.0]),
    ...[0.1, 0.4, 0.7].map((x) => ball(0.09, 0.09, 0.09, COL.orange, [x, 0.3, 1.25], [0, 0, 0], true)),
    rod([1.3, 0, -0.35], [1.15, 2.3, -0.2], 0.035, COL.woodL, 4),
    rod([1.42, 0, -0.25], [1.3, 2.25, -0.12], 0.035, COL.woodL, 4),
    box(0.16, 0.5, 0.03, COL.woodL, [1.17, 2.05, -0.2], [0, 0, 0.05]),
  ]),
)

// ---------------------------------------------------------------------------------------------------------
// Boats

export function boatParts(L: number, W: number, D: number, hull: string, trim: string, oars = true): Part[] {
  const P: Part[] = [{ geo: hullGeo(L, W, D), color: hull }]
  P.push(box(W * 0.84, 0.05, 0.28, COL.woodL, [0, D * 0.72, -L * 0.18]))
  P.push(box(W * 0.6, 0.05, 0.28, COL.woodL, [0, D * 0.72, L * 0.16]))
  P.push(rod([-W * 0.47, D + 0.02, -L * 0.48], [-W * 0.4, D + 0.03, L * 0.25], 0.045, trim, 4))
  P.push(rod([W * 0.47, D + 0.02, -L * 0.48], [W * 0.4, D + 0.03, L * 0.25], 0.045, trim, 4))
  if (oars) {
    P.push(rod([-0.25, D * 0.8, -L * 0.42], [0.18, D * 0.85, L * 0.3], 0.03, COL.woodL, 4))
    P.push(box(0.14, 0.02, 0.55, COL.woodL, [0.24, D * 0.86, L * 0.36], [0, 0.2, 0]))
  }
  return P
}
/** A rowboat, bow toward +Z (3.6 m), two colourways. */
export const rowboatRed = memo(() => buildProp(boatParts(3.6, 1.35, 0.55, '#b7443a', COL.white)))
export const rowboatTeal = memo(() => buildProp(boatParts(3.4, 1.3, 0.52, COL.teal, '#e6dcc8')))
/** A dory turned keel-up on two trestles to sit out the winter. */
export const doryUp = memo(() =>
  buildProp([
    ...place([{ geo: hullGeo(4.2, 1.5, 0.62), color: '#e7e1d4' }], 0, 1.18, 0, 0, 1, 0, Math.PI),
    box(1.9, 0.08, 0.12, COL.woodD, [0, 0.52, -1.2]),
    box(1.9, 0.08, 0.12, COL.woodD, [0, 0.52, 1.1]),
    ...[-0.8, 0.8].flatMap((x) => [rod([x, 0, -1.35], [x * 0.9, 0.5, -1.2], 0.05, COL.woodD, 4), rod([x, 0, -1.05], [x * 0.9, 0.5, -1.2], 0.05, COL.woodD, 4), rod([x, 0, 0.95], [x * 0.9, 0.5, 1.1], 0.05, COL.woodD, 4), rod([x, 0, 1.25], [x * 0.9, 0.5, 1.1], 0.05, COL.woodD, 4)]),
    box(0.05, 0.3, 4.0, COL.red, [0, 1.2, 0]),
  ]),
)

// ---------------------------------------------------------------------------------------------------------
// Racks, posts, fences, walls

/** Nets drying on a pole between two A-frames (4 m), with a float line. */
export const netRack = memo(() => {
  const P: Part[] = []
  for (const x of [-2, 2]) {
    P.push(rod([x, 0, -0.55], [x, 2.25, 0], 0.06, COL.woodD, 5), rod([x, 0, 0.55], [x, 2.25, 0], 0.06, COL.woodD, 5))
  }
  P.push(rod([-2.3, 2.2, 0], [2.3, 2.2, 0], 0.05, COL.wood, 5))
  P.push(box(3.8, 1.5, 0.04, COL.net, [0, 1.45, 0.02], [0.06, 0, 0]))
  P.push(box(2.2, 0.9, 0.04, '#4e6a5a', [0.6, 1.75, -0.06], [-0.1, 0, 0]))
  for (let i = 0; i < 8; i++) P.push(ball(0.07, 0.07, 0.07, COL.orange, [-1.75 + i * 0.5, 2.12, 0.05], [0, 0, 0], true))
  P.push(ball(0.16, 0.16, 0.16, '#5fae9c', [1.3, 0.85, 0.06]), ball(0.14, 0.14, 0.14, '#74b8c9', [-1.0, 0.95, 0.05]))
  return buildProp(P)
})

/** A stockfish rack: three posts, two rails, rows of hanging fish. */
export const fishRack = memo(() => {
  const P: Part[] = []
  for (const x of [-2.4, 0, 2.4]) P.push(rod([x, 0, 0], [x, 2.6, 0], 0.07, '#7d7368', 5))
  for (const [y, z] of [[2.45, 0.1], [1.75, -0.1]] as const) P.push(rod([-2.6, y, z], [2.6, y, z], 0.045, '#8a8076', 4))
  P.push(rod([-2.4, 0, 0], [-1.9, 1.9, 0.6], 0.05, '#7d7368', 4), rod([2.4, 0, 0], [1.9, 1.9, -0.6], 0.05, '#7d7368', 4))
  for (const [y, z] of [[2.45, 0.1], [1.75, -0.1]] as const)
    for (let i = 0; i < 11; i++) {
      const x = -2.2 + i * 0.44
      P.push(blade([x, y - 0.68, z], [x, y - 0.02, z], 0.075, i % 3 ? '#d8c8a2' : '#c9b48c'))
      P.push(blade([x + 0.05, y - 0.62, z + 0.04], [x + 0.03, y - 0.02, z + 0.02], 0.065, '#cdbb94'))
    }
  return buildProp(P)
})

/** A life ring on a post with a little board. */
export const lifeRingPost = memo(() => {
  const P: Part[] = [box(0.12, 1.75, 0.12, COL.woodD, [0, 0.87, 0]), box(0.9, 0.9, 0.06, '#e8e2d6', [0, 1.25, 0.08]), box(1.0, 0.08, 0.14, COL.woodD, [0, 1.74, 0.08])]
  for (let k = 0; k < 4; k++) P.push(torus(0.34, 0.07, k % 2 ? COL.white : '#c8323a', [0, 1.25, 0.18], [0, 0, (k * Math.PI) / 2], Math.PI / 2, 4))
  return buildProp(P)
})

/** A trail signpost with two arrow boards. */
export const signpost = memo(() =>
  buildProp([
    cyl(0.07, 0.08, 2.3, COL.woodD, [0, 1.15, 0], [0, 0, 0], 6),
    box(0.95, 0.24, 0.05, COL.plank, [0.38, 1.95, 0.05], [0, 0, 0.05]),
    cone(0.12, 0.2, COL.plank, [0.94, 1.96, 0.05], [0, 0, -Math.PI / 2], 3),
    box(0.85, 0.22, 0.05, '#8b2f29', [-0.32, 1.6, 0.05], [0, 0.35, -0.04]),
    box(0.2, 0.06, 0.2, COL.woodD, [0, 2.32, 0]),
  ]),
)

/** A weathered bench (seat faces +Z). */
export function benchParts(): Part[] {
  return [
    box(1.7, 0.08, 0.45, COL.plank, [0, 0.46, 0]),
    box(1.7, 0.3, 0.06, COL.plank, [0, 0.78, -0.22], [-0.15, 0, 0]),
    ...[-0.7, 0.7].flatMap((x) => [box(0.08, 0.46, 0.08, COL.woodD, [x, 0.23, 0.15]), box(0.08, 0.8, 0.08, COL.woodD, [x, 0.4, -0.2])]),
  ]
}
export const bench = memo(() => buildProp(benchParts()))

/** An iron mooring bollard. */
export const bollard = memo(() => buildProp([cyl(0.2, 0.24, 0.55, COL.iron, [0, 0.27, 0], [0, 0, 0], 8), cyl(0.3, 0.26, 0.12, COL.iron, [0, 0.6, 0], [0, 0, 0], 8)]))

/** A weathered fence post (1.15 m). */
export const fencePost = memo(() => buildProp([cyl(0.07, 0.085, 1.2, COL.wood, [0, 0.55, 0], [0, 0, 0], 6), cyl(0.09, 0.09, 0.05, COL.woodD, [0, 1.16, 0], [0, 0, 0], 6)]))
/** Two rope rails 1 m long along +X (scale x to the span; origin on the ground at the span's middle). */
export const fenceRope = memo(() => buildProp([rod([-0.5, 0.62, 0], [0.5, 0.62, 0], 0.028, COL.rope, 4), rod([-0.5, 1.0, 0], [0.5, 1.0, 0], 0.028, COL.rope, 4)]))

/** A 2.4 m drystone wall segment with capstones. */
export const wallSeg = memo((): Prop => {
  const g = roughen(new THREE.BoxGeometry(2.45, 0.95, 0.75, 5, 3, 1), 0.06, 4.2, 23)
  g.translate(0, 0.45, 0)
  const parts = [g.toNonIndexed()]
  for (let i = 0; i < 5; i++) {
    const r = lump(1, 0.17, 1.9, 40 + i)
    r.scale(0.3, 0.13, 0.4)
    r.rotateY(i * 0.7)
    r.translate(-1.0 + i * 0.5, 0.97, 0)
    parts.push(r.toNonIndexed())
  }
  const base = granite(23, 3, 0.06)
  const solid = paintFaces(mergeGeometries(parts), (x, y, z, ny) => {
    const c = base(x, y, z, ny)
    // the courses of stones: darker joints every ~0.3 m
    if (Math.abs(Math.sin(y * 10.5)) < 0.2 || Math.abs(Math.sin(x * 4.4 + Math.floor(y * 3.3) * 1.7)) < 0.12) c.multiplyScalar(0.72)
    return c
  })
  solid.computeBoundingSphere()
  return { solid, glow: null }
})

/** A lantern post (2.6 m) with a warm glowing lamp hung out along +X. */
export function lanternParts(): Part[] {
  return [
    cyl(0.07, 0.09, 2.6, COL.woodD, [0, 1.3, 0], [0, 0, 0], 6),
    box(0.7, 0.07, 0.07, COL.woodD, [0.3, 2.5, 0]),
    box(0.26, 0.05, 0.26, COL.iron, [0.58, 2.36, 0]),
    glow(box(0.2, 0.26, 0.2, '#ffcf8a', [0.58, 2.2, 0]), 2.6),
    cone(0.2, 0.18, COL.iron, [0.58, 2.42, 0], [0, Math.PI / 4, 0], 4),
    box(0.24, 0.04, 0.24, COL.iron, [0.58, 2.06, 0]),
  ]
}
export const lanternPost = memo(() => buildProp(lanternParts()))

// ---------------------------------------------------------------------------------------------------------
// Hamlet buildings

function rorbu(wall: string, trim: string, roof: string): Prop {
  const P: Part[] = []
  // back at z = 0 on land, front over the beach on stilts; floor at y = 0
  P.push(box(4.6, 0.25, 6.2, COL.woodD, [0, -0.12, 3.1]))
  P.push(box(4.4, 3.0, 6.0, wall, [0, 1.5, 3.1]))
  P.push({ geo: prism(4.4, 1.55, 6.0), color: wall, pos: [0, 3.0, 3.1] })
  for (const s of [-1, 1]) P.push(box(2.75, 0.18, 6.7, roof, [s * 1.18, 3.82, 3.1], [0, 0, -s * 0.61]))
  P.push(box(0.2, 0.2, 6.8, roof, [0, 4.6, 3.1]))
  // white corner boards and barge boards
  for (const x of [-2.22, 2.22]) for (const z of [0.12, 6.08]) P.push(box(0.14, 3.0, 0.14, trim, [x, 1.5, z]))
  for (const s of [-1, 1]) P.push(box(2.7, 0.14, 0.08, trim, [s * 1.12, 3.78, 6.15], [0, 0, -s * 0.61]))
  // boat doors on the sea gable, a loft window above, a side window
  P.push(box(2.2, 2.3, 0.08, '#3b2f27', [0, 1.15, 6.12]))
  P.push(box(0.06, 2.3, 0.1, trim, [0, 1.15, 6.15]))
  P.push(glow(box(0.7, 0.6, 0.06, '#ffc27a', [0, 3.6, 6.12]), 2.0))
  P.push(box(0.86, 0.08, 0.1, trim, [0, 3.27, 6.14]))
  P.push(glow(box(0.06, 0.75, 0.9, '#ffc27a', [2.23, 1.7, 2.2]), 1.8))
  P.push(box(0.1, 0.9, 1.05, trim, [2.2, 1.7, 2.2]))
  // stilts and a little deck in front
  for (const z of [0.6, 3.1, 5.8, 7.1]) for (const x of [-2.0, 2.0]) P.push(rod([x, -0.2, z], [x, -11, z], 0.15, '#5a4a3b', 6))
  P.push(box(4.6, 0.14, 1.3, COL.plank, [0, -0.05, 6.85]))
  P.push(rod([-2.25, 0, 7.45], [-2.25, 1.0, 7.45], 0.05, COL.woodD, 4), rod([2.25, 0, 7.45], [2.25, 1.0, 7.45], 0.05, COL.woodD, 4))
  P.push(rod([-2.25, 0.95, 7.45], [2.25, 0.95, 7.45], 0.04, COL.woodD, 4))
  P.push(glow(box(0.16, 0.22, 0.16, '#ffd58f', [1.4, 2.5, 6.3]), 2.6))
  P.push(box(0.04, 0.3, 0.04, COL.iron, [1.4, 2.75, 6.25]))
  return buildProp(P)
}
export const boathouseRed = memo(() => rorbu('#a8332c', '#efe8dc', '#3a3230'))
export const boathouseOchre = memo(() => rorbu(COL.ochre, '#f2ece0', '#3d3530'))

/** A 4 m pier segment along +Z, deck 0.5 m above the ice (origin at deck level). */
export const pierSeg = memo(() => {
  const P: Part[] = []
  for (let i = 0; i < 6; i++) P.push(box(0.36, 0.09, 4.0, i % 2 ? COL.plank : '#8e7759', [-1.0 + i * 0.4, 0, 0]))
  for (const x of [-1.1, 1.1]) {
    P.push(box(0.14, 0.2, 4.0, COL.woodD, [x, -0.15, 0]))
    for (const z of [-1.9, 1.9]) P.push(rod([x, 0.05, z], [x, -3, z], 0.13, '#5a4a3b', 6))
  }
  return buildProp(P)
})

// ---------------------------------------------------------------------------------------------------------
// Critters

export const seal = memo(() =>
  buildProp([
    ball(0.42, 0.34, 1.0, '#77706a', [0, 0.3, 0]),
    ball(0.34, 0.2, 0.82, '#5d5651', [0, 0.45, -0.05]),
    ball(0.26, 0.25, 0.3, '#6e6862', [0, 0.5, 0.92]),
    ball(0.13, 0.11, 0.14, '#4b4541', [0, 0.46, 1.17]),
    ball(0.035, 0.035, 0.035, '#111111', [0.1, 0.56, 1.13], [0, 0, 0], true),
    ball(0.035, 0.035, 0.035, '#111111', [-0.1, 0.56, 1.13], [0, 0, 0], true),
    ball(0.26, 0.05, 0.14, '#5d5651', [0.38, 0.12, 0.45], [0, 0.5, -0.3], true),
    ball(0.26, 0.05, 0.14, '#5d5651', [-0.38, 0.12, 0.45], [0, -0.5, 0.3], true),
    ball(0.12, 0.05, 0.25, '#5d5651', [0.12, 0.22, -1.08], [0, 0.4, 0], true),
    ball(0.12, 0.05, 0.25, '#5d5651', [-0.12, 0.22, -1.08], [0, -0.4, 0], true),
  ]),
)

/** A gull with wings spread (≈1.7 m span, scaled up a little so it reads). */
export const gullFly = memo(() =>
  buildProp([
    ball(0.13, 0.12, 0.36, COL.white, [0, 0, 0]),
    ball(0.1, 0.1, 0.11, COL.white, [0, 0.05, 0.34]),
    cone(0.03, 0.14, '#e8b33a', [0, 0.04, 0.48], [Math.PI / 2, 0, 0], 4),
    box(0.75, 0.025, 0.24, '#aab3bb', [0.42, 0.03, 0.02], [0, 0, 0.16]),
    box(0.75, 0.025, 0.24, '#aab3bb', [-0.42, 0.03, 0.02], [0, 0, -0.16]),
    box(0.22, 0.026, 0.2, '#22252a', [0.86, 0.1, 0.0], [0, 0, 0.3]),
    box(0.22, 0.026, 0.2, '#22252a', [-0.86, 0.1, 0.0], [0, 0, -0.3]),
    box(0.16, 0.02, 0.18, COL.white, [0, 0.01, -0.38]),
  ]),
)
/** A gull standing (on a post, a bollard, a roof ridge). */
export const gullSit = memo(() =>
  buildProp([
    ball(0.14, 0.15, 0.27, COL.white, [0, 0.3, 0], [-0.25, 0, 0]),
    ball(0.13, 0.08, 0.25, '#a3acb5', [0, 0.36, -0.05], [-0.25, 0, 0]),
    ball(0.09, 0.09, 0.1, COL.white, [0, 0.5, 0.2]),
    cone(0.025, 0.12, '#e8b33a', [0, 0.49, 0.32], [Math.PI / 2, 0, 0], 4),
    rod([0.05, 0, 0], [0.05, 0.2, 0.02], 0.015, '#d9a07a', 3),
    rod([-0.05, 0, 0], [-0.05, 0.2, 0.02], 0.015, '#d9a07a', 3),
    box(0.06, 0.03, 0.18, '#22252a', [0, 0.32, -0.3], [0.3, 0, 0]),
  ]),
)
/** A puffin standing upright (scaled ~1.6× so it reads on the ledges). */
export const puffin = memo(() =>
  buildProp([
    ball(0.1, 0.15, 0.1, '#1d1f24', [0, 0.18, 0]),
    ball(0.075, 0.12, 0.05, COL.white, [0, 0.17, 0.06]),
    ball(0.075, 0.07, 0.075, '#1d1f24', [0, 0.34, 0.01]),
    ball(0.055, 0.04, 0.03, '#e9e6e0', [0, 0.34, 0.055]),
    cone(0.038, 0.08, '#f06a24', [0, 0.33, 0.1], [Math.PI / 2, 0, 0], 4),
    box(0.04, 0.02, 0.07, '#f07a30', [0.04, 0.01, 0.03]),
    box(0.04, 0.02, 0.07, '#f07a30', [-0.04, 0.01, 0.03]),
  ]),
)

/** A polar bear on all fours, facing +Z (~2.6 m long). */
export const polarBear = memo(() =>
  buildProp([
    ball(0.72, 0.66, 1.3, '#f1ebdd', [0, 1.12, 0]),
    ball(0.6, 0.6, 0.66, '#eee7d6', [0, 1.32, 0.55]),
    ball(0.34, 0.32, 0.48, '#f1ebdd', [0, 1.28, 1.42]),
    ball(0.19, 0.17, 0.23, '#ece4d2', [0, 1.2, 1.82]),
    ball(0.07, 0.06, 0.05, '#1a1a1a', [0, 1.25, 2.04], [0, 0, 0], true),
    ball(0.08, 0.08, 0.05, '#e6dfcd', [0.2, 1.55, 1.36], [0, 0, 0], true),
    ball(0.08, 0.08, 0.05, '#e6dfcd', [-0.2, 1.55, 1.36], [0, 0, 0], true),
    ...[[0.4, 0.75], [-0.4, 0.75], [0.42, -0.8], [-0.42, -0.8]].flatMap(([x, z]) => [
      cyl(0.19, 0.17, 1.0, '#ede6d4', [x, 0.5, z], [0, 0, 0], 7),
      ball(0.22, 0.1, 0.27, '#e6dfcd', [x, 0.06, z + 0.06], [0, 0, 0], true),
    ]),
    ball(0.12, 0.1, 0.1, '#ede6d4', [0, 1.2, -1.28], [0, 0, 0], true),
  ]),
)

// ---------------------------------------------------------------------------------------------------------
// Little upturned-boat sheds of the croft, and the far islands

/** An old hull turned keel-up into a shed, with a red door and a stovepipe (7 m). */
export const boatShed = memo(() =>
  buildProp([
    ...place([{ geo: hullGeo(7, 3.2, 2.3, 0.75), color: '#2f2b2a' }], 0, 2.45, 0, 0, 1, 0, Math.PI),
    box(1.0, 1.75, 0.08, '#a8332c', [0, 0.88, -3.42]),
    box(1.2, 0.1, 0.12, COL.white, [0, 1.8, -3.44]),
    glow(box(0.4, 0.35, 0.05, '#ffc27a', [0.95, 1.3, -3.4]), 1.8),
    cyl(0.12, 0.12, 1.4, COL.iron, [0.6, 2.7, 1.2], [0, 0, 0], 6),
    cyl(0.18, 0.15, 0.12, COL.iron, [0.6, 3.42, 1.2], [0, 0, 0], 6),
    box(3.6, 0.25, 7.2, '#3d3633', [0, 0.12, 0]),
  ]),
)

/** A small rocky islet with a few pines (unit ≈ 20 m wide). */
function isletParts(): Part[] {
  const g = lump(2, 0.16, 1.4, 61)
  g.scale(10, 3.2, 7.5)
  const ip = g.attributes.position
  for (let i = 0; i < ip.count; i++) if (ip.getY(i) < -0.6) ip.setY(i, -0.6)
  g.computeVertexNormals()
  const P: Part[] = [{ geo: g, color: COL.granite, pos: [0, 0.2, 0] }]
  for (const [x, z, s] of [[-2, 1, 1], [1.5, -0.5, 1.3], [3.5, 1.5, 0.8], [-4, -1.5, 0.9]] as const) {
    P.push(cone(1.1 * s, 3.4 * s, COL.needle, [x, 3.0 + 1.7 * s, z], [0, 0, 0], 6), cone(0.8 * s, 2.4 * s, COL.needle2, [x, 3.0 + 3.0 * s, z], [0, 0.5, 0], 6))
  }
  return P
}
export const islet = memo(() => buildProp(isletParts()))

/** A little iron lead-light: white tower, red band and cap, warm lamp (lamp centre at y = 6). */
function beaconParts(): Part[] {
  return [
    cyl(0.7, 0.9, 5.5, COL.white, [0, 2.75, 0], [0, 0, 0], 10),
    cyl(0.75, 0.75, 0.9, COL.red, [0, 3.6, 0], [0, 0, 0], 10),
    cyl(0.95, 0.95, 0.15, COL.iron, [0, 5.55, 0], [0, 0, 0], 10),
    glow(cyl(0.45, 0.45, 0.7, '#ffd890', [0, 6.0, 0], [0, 0, 0], 8), 3.2),
    cone(0.65, 0.7, COL.red, [0, 6.7, 0], [0, 0, 0], 10),
  ]
}
/** Where the lead-light's lamp sits on the light islet (local). */
export const LIGHT_LAMP: V3 = [-4.6, 9.0, 1.2]
/** The far islet with the lead-light on its crown (the pines moved aside). */
export const isletLight = memo(() => buildProp([...isletParts().filter((_, i) => i !== 7 && i !== 8), ...place(beaconParts(), LIGHT_LAMP[0], LIGHT_LAMP[1] - 6.0, LIGHT_LAMP[2], 0, 1)]))
