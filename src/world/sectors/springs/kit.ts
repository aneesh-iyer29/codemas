/**
 * The springs' own building kit: materials (water, warm stone, signs), small geometry helpers and every prop
 * the sector and the POI instance (lanterns, torii, maples, bamboo, basalt, vents, monkeys, cranes ...).
 * Props are built once (module-level caches) from coloured primitives with buildProp.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { makeSnowyMaterial, roughen } from '../../materials'
import { rng } from '../../shape'
import { buildProp, type Part, type Prop } from '../scatter'

type V3 = [number, number, number]

// ---------------------------------------------------------------------------------------------------------
// Shared clock for shader-animated materials (advanced once per frame by the sector / POI animator)

export const SPRING_TIME = { value: 0 }

// ---------------------------------------------------------------------------------------------------------
// Materials

let _water: THREE.MeshStandardMaterial | null = null
/**
 * Hot-spring water: vertex-coloured turquoise that glows a little in the shade, ripples on flat surfaces and
 * shows streaks running down anything steep (spills and falls). World-space geometry only (no instancing).
 */
export function waterMaterial() {
  if (_water) return _water
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.08 })
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = SPRING_TIME
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float lvl = smoothstep(0.55, 0.9, vWNrm.y);
        float rip = sin(vWPos.x * 1.7 + uTime * 1.3 + sin(vWPos.z * 1.1 + uTime * 0.6) * 1.6) * sin(vWPos.z * 1.9 - uTime * 1.05);
        totalEmissiveRadiance += diffuseColor.rgb * (0.34 + 0.12 * rip) * lvl;
        float fall = 1.0 - lvl;
        float lane = 0.5 + 0.5 * sin(vWPos.x * 6.3 + vWPos.z * 4.7 + sin(vWPos.x * 1.9 - vWPos.z * 1.3) * 3.0);
        float streak = lane * smoothstep(0.35, 1.0, sin((vWPos.y + uTime * 2.6) * 2.1 + lane * 5.0 + vWPos.x * 0.7));
        totalEmissiveRadiance += vec3(0.8, 0.95, 1.0) * streak * fall * 0.55 + diffuseColor.rgb * 0.3 * fall;`,
      )
  }
  _water = m
  return m
}

let _warm: THREE.MeshStandardMaterial | null = null
/** Vertex-coloured, no snow, slightly glossy: travertine rims, wet stone, mud, sulfur crusts. */
export function warmMaterial() {
  return (_warm ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 }))
}

let _rock: THREE.Material | null = null
/** Vertex/instance-coloured rock that only holds snow on its flattest tops (black lava stays black). */
export function rockMaterial() {
  if (_rock) return _rock
  const m = makeSnowyMaterial('#ffffff', { threshold: 0.93 })
  m.vertexColors = true
  return (_rock = m)
}

let _decal: THREE.MeshStandardMaterial | null = null
/** Ground decals (moss collars, sulfur crusts, mats, paving edges): no snow, pulled toward the camera. */
export function decalMaterial() {
  return (_decal ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
}

// ---------------------------------------------------------------------------------------------------------
// Canvas textures (no image files)

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

/** Sign faces: a 2 × 4 atlas of painted boards, see SIGN. */
export const SIGN = { HOT_WATER: 0, DANGER: 1, SPRINGS_LEFT: 2, SPRINGS_RIGHT: 3, CLOSED: 4, GEYSER: 5, BATHHOUSE: 6, VILLAGE: 7 } as const
const SIGN_TEXT = [
  ['HOT WATER', 'please do not touch'],
  ['DANGER · HOT', 'stay on the boardwalk'],
  ['← HOT SPRINGS', 'steam ahead'],
  ['HOT SPRINGS →', 'baths · geyser'],
  ['CLOSED', 'for cleaning'],
  ['THE GEYSER', 'erupts every 20 s'],
  ['BATHHOUSE', 'towels · tea'],
  ['← VILLAGE', 'Hollyberry'],
]
let _signTex: THREE.Texture | null = null
export function signTexture() {
  if (_signTex) return _signTex
  const [c, g] = canvas(1024, 512)
  const rand = rng(77)
  for (let i = 0; i < 8; i++) {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 128
    // cedar board with grain
    g.fillStyle = i === 1 || i === 4 ? '#7d2a22' : '#6a4228'
    g.fillRect(x, y, 512, 128)
    for (let k = 0; k < 28; k++) {
      g.strokeStyle = `rgba(30,16,8,${0.12 + rand() * 0.18})`
      g.lineWidth = 1 + rand() * 2
      const yy = y + rand() * 128
      g.beginPath()
      g.moveTo(x, yy)
      g.bezierCurveTo(x + 170, yy + (rand() - 0.5) * 10, x + 340, yy + (rand() - 0.5) * 10, x + 512, yy + (rand() - 0.5) * 6)
      g.stroke()
    }
    g.strokeStyle = 'rgba(20,10,4,0.6)'
    g.lineWidth = 6
    g.strokeRect(x + 4, y + 4, 504, 120)
    g.fillStyle = '#f6ead2'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = 'bold 58px "Trebuchet MS", "Arial Rounded MT Bold", sans-serif'
    g.fillText(SIGN_TEXT[i][0], x + 256, y + 52)
    g.font = 'italic 26px Georgia, serif'
    g.fillStyle = '#e8d6b0'
    g.fillText(SIGN_TEXT[i][1], x + 256, y + 100)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  _signTex = t
  return t
}
let _signMat: THREE.Material | null = null
export const signMaterial = () => (_signMat ??= new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.8 }))

/**
 * One sign face (1.1 × 0.28 m quad facing +Z at height y) for atlas cell `cell`, as a world-space geometry
 * placed at (x, y, z) turned by yaw. Merge many into one mesh.
 */
export function signFace(cell: number, x: number, y: number, z: number, yaw: number, w = 1.1, h = 0.275) {
  const g = new THREE.PlaneGeometry(w, h)
  const u0 = (cell % 2) * 0.5, v1 = 1 - Math.floor(cell / 2) * 0.25
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * 0.5, v1 - 0.25 + uv.getY(i) * 0.25)
  g.rotateY(yaw)
  g.translate(x, y, z)
  return g
}

let _paveTex: THREE.Texture | null = null
/** Warm flagstones with dark joints and a little moss, tiling every 4 m. */
export function paveTexture() {
  if (_paveTex) return _paveTex
  const [c, g] = canvas(512, 512)
  const rand = rng(41)
  g.fillStyle = '#6b6158'
  g.fillRect(0, 0, 512, 512)
  // irregular flagstones on a jittered grid
  const N = 5
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N + 1; i++) {
      const off = j % 2 ? 51 : 0
      const x = i * 102 + off + (rand() - 0.5) * 14 - 51, y = j * 102 + (rand() - 0.5) * 12
      const w = 92 + rand() * 10, h = 90 + rand() * 10
      const tone = 0.86 + rand() * 0.22
      const r = Math.round(196 * tone), gg = Math.round(184 * tone), b = Math.round(164 * tone)
      g.fillStyle = `rgb(${r},${gg},${b})`
      g.beginPath()
      const k = 6 + Math.floor(rand() * 3)
      for (let q = 0; q < k; q++) {
        const a = (q / k) * Math.PI * 2 + rand() * 0.3
        const px = x + w / 2 + Math.cos(a) * w * (0.44 + rand() * 0.06)
        const py = y + h / 2 + Math.sin(a) * h * (0.44 + rand() * 0.06)
        if (q === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      g.closePath()
      g.fill()
      // wrap around so it tiles
      if (x < 0 || x + w > 512) {
        g.save()
        g.translate(x < 0 ? 512 : -512, 0)
        g.fill()
        g.restore()
      }
    }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  _paveTex = t
  return t
}
let _paveMat: THREE.Material | null = null
export const paveMaterial = () =>
  (_paveMat ??= new THREE.MeshStandardMaterial({ map: paveTexture(), roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))

// ---------------------------------------------------------------------------------------------------------
// Geometry helpers

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
export const cyl = (rt: number, rb: number, h: number, seg = 8, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)
export const sph = (r: number, ws = 8, hs = 6) => new THREE.SphereGeometry(r, ws, hs)
export const cone = (r: number, h: number, seg = 8) => new THREE.ConeGeometry(r, h, seg)
export const ico = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d)
/** A lumpy rock of radius ~1 (welded, smooth-shaded). */
export const rockGeo = (seed: number, detail = 1, amount = 0.22, freq = 1.6) => roughen(new THREE.IcosahedronGeometry(1, detail), amount, freq, seed)

/** Hexagonal prism, circumradius 1, from y = 0 to y = 1 (flats facing ±X). */
export function hexPrism() {
  const g = new THREE.CylinderGeometry(1, 1, 1, 6, 1)
  g.translate(0, 0.5, 0)
  return g
}

/**
 * A gable end: a thin triangular prism in its local XY plane, base from x = −halfSpan to +halfSpan at y = 0,
 * apex at y = rise, `thick` m deep along Z (centred). With `shoulder` > 0 the sides first rise straight up that
 * far (a pentagon), for gables that close a roof springing from above the wall top. Turn it with rot
 * [0, π/2, 0] to close a roof whose ridge runs along X; build it from that roof's own eave and ridge numbers.
 */
export function gableGeo(halfSpan: number, rise: number, thick = 0.08, shoulder = 0) {
  const pts: [number, number][] = shoulder > 0
    ? [[-halfSpan, 0], [halfSpan, 0], [halfSpan, shoulder], [0, rise], [-halfSpan, shoulder]]
    : [[-halfSpan, 0], [halfSpan, 0], [0, rise]]
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick, bevelEnabled: false, curveSegments: 1 })
  g.translate(0, 0, -thick / 2)
  return g
}

/** A cylinder between two points (for branches, rails, legs). */
export function rod(a: V3, b: V3, r0: number, r1 = r0, seg = 6) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b)
  const len = va.distanceTo(vb)
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, true)
  g.translate(0, len / 2, 0)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize())
  g.applyQuaternion(q)
  g.translate(a[0], a[1], a[2])
  return g
}

/** Merge raw geometries that all carry the same attributes (position + normal + color). */
export function mergeAll(list: THREE.BufferGeometry[]) {
  const clean = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color' && k !== 'uv') n.deleteAttribute(k)
    return n
  })
  const g = mergeGeometries(clean, false)!
  g.computeBoundingSphere()
  return g
}

/** Paint a whole geometry one colour (adds a color attribute). */
export function paint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const c = new THREE.Color(color)
  const n = g.attributes.position.count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

// ---------------------------------------------------------------------------------------------------------
// Palette (sRGB hex; buildProp converts)

export const C = {
  basalt: '#2b2d33',
  basaltL: '#3a3d45',
  cream: '#e8d9b5',
  ochre: '#d9a35c',
  rust: '#b8643a',
  turq: '#3fc1c9',
  deep: '#1e8a99',
  sulfur: '#e3c84a',
  moss: '#5d8a4a',
  fern: '#4f7a3a',
  red: '#b8322a',
  cedar: '#8a5a3a',
  cedarD: '#5e3a24',
  snow: '#f4f4f2',
  stone: '#8f8b84',
  stoneD: '#6c6964',
  black: '#24211f',
  paper: '#ffcf8a',
} as const

const cache = new Map<string, Prop>()
const once = (key: string, make: () => Prop) => {
  let p = cache.get(key)
  if (!p) cache.set(key, (p = make()))
  return p
}

// ---------------------------------------------------------------------------------------------------------
// Structures

/** A stone lantern (tōrō), ~1.95 m, with a warm glowing fire box. */
export const lanternProp = () =>
  once('lantern', () =>
    buildProp([
      { geo: cyl(0.4, 0.48, 0.22, 6), color: C.stoneD, pos: [0, 0.11, 0] },
      { geo: cyl(0.13, 0.17, 0.85, 8), color: C.stone, pos: [0, 0.64, 0] },
      { geo: cyl(0.36, 0.3, 0.14, 6), color: C.stone, pos: [0, 1.12, 0] },
      { geo: box(0.42, 0.36, 0.42), color: C.stoneD, pos: [0, 1.37, 0] },
      { geo: box(0.28, 0.24, 0.44), glow: true, color: '#ffb35c', intensity: 2.8, pos: [0, 1.37, 0] },
      { geo: box(0.44, 0.24, 0.28), glow: true, color: '#ffb35c', intensity: 2.8, pos: [0, 1.37, 0] },
      { geo: cone(0.58, 0.34, 6), color: C.stone, pos: [0, 1.72, 0] },
      { geo: sph(0.08, 6, 4), color: C.stone, pos: [0, 1.93, 0] },
    ]),
  )

/** A red torii gate over a 6.6 m opening: posts at x = ±3.3, tie beam bottom at 4.6 m, top 6.4 m. */
export const toriiProp = () =>
  once('torii', () => {
    const red = C.red, black = C.black
    const W = 6.6
    const parts: Part[] = []
    for (const s of [-1, 1]) {
      parts.push({ geo: cyl(0.27, 0.32, 6.0, 12), color: red, pos: [s * W * 0.5, 3.0, 0], rot: [0, 0, s * 0.025] })
      parts.push({ geo: cyl(0.38, 0.4, 0.55, 12), color: black, pos: [s * W * 0.5, 0.27, 0] })
      parts.push({ geo: box(1.25, 0.36, 0.56), color: black, pos: [s * (W * 0.5 + 1.75), 6.32, 0], rot: [0, 0, s * 0.16] })
    }
    parts.push(
      { geo: box(W + 1.3, 0.32, 0.3), color: red, pos: [0, 4.76, 0] },
      { geo: box(0.3, 0.8, 0.26), color: red, pos: [0, 5.32, 0] },
      { geo: box(0.62, 0.72, 0.1), color: black, pos: [0, 5.32, 0.16] },
      { geo: box(0.46, 0.56, 0.02), color: '#d8b04a', pos: [0, 5.32, 0.22] },
      { geo: box(W + 1.9, 0.3, 0.42), color: red, pos: [0, 5.86, 0] },
      { geo: box(W + 1.4, 0.38, 0.56), color: black, pos: [0, 6.18, 0] },
    )
    return buildProp(parts)
  })

/** Small wooden bucket (oke) + stool + folded towel: the onsen washing kit. */
export const washKitProp = () =>
  once('washkit', () =>
    buildProp([
      { geo: cyl(0.21, 0.18, 0.26, 10), color: C.cedar, pos: [0, 0.13, 0] },
      { geo: cyl(0.215, 0.215, 0.035, 10, true), color: C.black, pos: [0, 0.07, 0] },
      { geo: cyl(0.22, 0.22, 0.035, 10, true), color: C.black, pos: [0, 0.21, 0] },
      { geo: cyl(0.17, 0.17, 0.02, 10), color: '#7fd3d2', pos: [0, 0.22, 0] },
      { geo: box(0.42, 0.05, 0.28), color: '#9a6a44', pos: [0.5, 0.3, 0.05] },
      { geo: box(0.05, 0.28, 0.26), color: '#7e5436', pos: [0.32, 0.14, 0.05] },
      { geo: box(0.05, 0.28, 0.26), color: '#7e5436', pos: [0.68, 0.14, 0.05] },
      { geo: box(0.3, 0.07, 0.2), color: '#f2efe8', pos: [0.5, 0.36, 0.05] },
      { geo: box(0.3, 0.025, 0.2), color: '#3b5ea8', pos: [0.5, 0.405, 0.05] },
    ]),
  )

/** A towel rack: two posts, two rails, three hanging towels. */
export const towelRackProp = () =>
  once('towelrack', () =>
    buildProp([
      { geo: cyl(0.05, 0.06, 1.55, 6), color: C.cedarD, pos: [-0.85, 0.775, 0] },
      { geo: cyl(0.05, 0.06, 1.55, 6), color: C.cedarD, pos: [0.85, 0.775, 0] },
      { geo: box(0.1, 0.06, 0.5), color: C.cedarD, pos: [-0.85, 0.03, 0] },
      { geo: box(0.1, 0.06, 0.5), color: C.cedarD, pos: [0.85, 0.03, 0] },
      { geo: cyl(0.035, 0.035, 1.85, 6), color: C.cedar, pos: [0, 1.48, 0], rot: [0, 0, Math.PI / 2] },
      { geo: cyl(0.03, 0.03, 1.85, 6), color: C.cedar, pos: [0, 0.9, 0], rot: [0, 0, Math.PI / 2] },
      { geo: box(0.42, 0.62, 0.05), color: '#f3efe6', pos: [-0.5, 1.18, 0] },
      { geo: box(0.4, 0.58, 0.05), color: '#e7a7a3', pos: [0.02, 1.2, 0] },
      { geo: box(0.42, 0.6, 0.05), color: '#9fd3cf', pos: [0.52, 1.19, 0] },
      { geo: box(0.42, 0.06, 0.055), color: '#3b5ea8', pos: [-0.5, 1.0, 0] },
    ]),
  )

/** A cedar bench with a folded towel and a pair of sandals in front of it. */
export const benchProp = () =>
  once('bench', () =>
    buildProp([
      { geo: box(1.9, 0.08, 0.46), color: C.cedar, pos: [0, 0.46, 0] },
      { geo: box(0.08, 0.44, 0.42), color: C.cedarD, pos: [-0.8, 0.22, 0] },
      { geo: box(0.08, 0.44, 0.42), color: C.cedarD, pos: [0.8, 0.22, 0] },
      { geo: box(1.9, 0.32, 0.06), color: C.cedar, pos: [0, 0.78, -0.22], rot: [-0.12, 0, 0] },
      { geo: box(0.07, 0.4, 0.07), color: C.cedarD, pos: [-0.8, 0.66, -0.21] },
      { geo: box(0.07, 0.4, 0.07), color: C.cedarD, pos: [0.8, 0.66, -0.21] },
      { geo: box(0.34, 0.08, 0.24), color: '#f4f1ea', pos: [-0.45, 0.54, 0.02] },
      { geo: box(0.34, 0.03, 0.24), color: '#c0392b', pos: [-0.45, 0.595, 0.02] },
      { geo: box(0.12, 0.03, 0.28), color: '#a87a4e', pos: [0.18, 0.015, 0.52], rot: [0, 0.15, 0] },
      { geo: box(0.12, 0.03, 0.28), color: '#a87a4e', pos: [0.34, 0.015, 0.5], rot: [0, -0.1, 0] },
      { geo: box(0.1, 0.03, 0.03), color: C.red, pos: [0.18, 0.045, 0.48], rot: [0, 0.15, 0] },
      { geo: box(0.1, 0.03, 0.03), color: C.red, pos: [0.34, 0.045, 0.46], rot: [0, -0.1, 0] },
    ]),
  )

/** A 3 m boardwalk segment (along Z, 1.7 m wide) on posts; deck top at 0.42 m, posts reach 1 m down. */
export const boardwalkProp = () =>
  once('boardwalk', () => {
    const parts: Part[] = []
    const rand = rng(5)
    for (let i = 0; i < 10; i++) {
      const tone = rand() < 0.5 ? '#94643f' : '#7f5434'
      parts.push({ geo: box(1.7, 0.07, 0.27), color: tone, pos: [(rand() - 0.5) * 0.06, 0.39, -1.35 + i * 0.3] })
    }
    for (const x of [-0.6, 0.6]) {
      parts.push({ geo: box(0.1, 0.16, 3.0), color: C.cedarD, pos: [x, 0.28, 0] })
      for (const z of [-1.3, 1.3]) parts.push({ geo: box(0.12, 1.5, 0.12), color: C.cedarD, pos: [x, -0.4, z] })
    }
    return buildProp(parts)
  })

/** A low railing segment for the boardwalk edge / viewing fence: 2 posts + 2 rails, 3 m along X. */
export const railProp = () =>
  once('rail', () =>
    buildProp([
      { geo: box(0.11, 1.05, 0.11), color: C.cedarD, pos: [-1.45, 0.52, 0] },
      { geo: box(0.11, 1.05, 0.11), color: C.cedarD, pos: [1.45, 0.52, 0] },
      { geo: box(3.0, 0.08, 0.07), color: C.cedar, pos: [0, 0.98, 0] },
      { geo: box(3.0, 0.06, 0.05), color: C.cedar, pos: [0, 0.55, 0] },
      { geo: sph(0.07, 6, 4), color: '#c9a23a', pos: [-1.45, 1.07, 0] },
      { geo: sph(0.07, 6, 4), color: '#c9a23a', pos: [1.45, 1.07, 0] },
    ]),
  )

/** A village post-and-rail fence segment, 3 m along X (dark weathered wood). */
export const fenceProp = () =>
  once('fence', () =>
    buildProp([
      { geo: box(0.13, 1.15, 0.13), color: '#5e4330', pos: [-1.5, 0.52, 0] },
      { geo: box(0.13, 1.15, 0.13), color: '#5e4330', pos: [1.5, 0.52, 0] },
      { geo: box(3.12, 0.11, 0.06), color: '#6e5038', pos: [0, 0.45, 0.06] },
      { geo: box(3.12, 0.11, 0.06), color: '#6e5038', pos: [0, 0.88, 0.06], rot: [0, 0, 0.02] },
    ]),
  )

/** A sign: post + board (the painted face is a separate merged mesh, see signFace at y 1.3, z 0.04). */
export const signProp = () =>
  once('sign', () =>
    buildProp([
      { geo: box(0.12, 1.55, 0.12), color: C.cedarD, pos: [0, 0.78, -0.06] },
      { geo: box(1.2, 0.36, 0.06), color: '#4a2e1c', pos: [0, 1.3, 0] },
      { geo: box(1.28, 0.06, 0.12), color: C.cedarD, pos: [0, 1.5, 0] },
    ]),
  )

/** A bamboo fence panel, 3 m along X, 1.9 m tall: close-set poles on two rails. */
export const bambooFenceProp = () =>
  once('bamboofence', () => {
    const parts: Part[] = []
    const rand = rng(9)
    for (let i = 0; i < 16; i++) {
      const h = 1.75 + rand() * 0.2
      parts.push({ geo: cyl(0.075, 0.08, h, 6, true), color: rand() < 0.5 ? '#b9b46c' : '#a7a85c', pos: [-1.42 + i * 0.19, h / 2, 0] })
    }
    parts.push(
      { geo: box(3.05, 0.09, 0.09), color: '#5e3a24', pos: [0, 0.5, 0.1] },
      { geo: box(3.05, 0.09, 0.09), color: '#5e3a24', pos: [0, 1.45, 0.1] },
      { geo: box(0.14, 2.0, 0.14), color: '#5e3a24', pos: [-1.5, 1.0, 0] },
    )
    return buildProp(parts)
  })

// ---------------------------------------------------------------------------------------------------------
// Plants

/** A red maple (momiji): a gnarled trunk, bare twigs and a few clumps of leaves still hanging on. ~6.5 m. */
export function mapleProp(variant: number) {
  return once(`maple${variant}`, () => {
    const rand = rng(31 + variant * 7)
    // reds with orange and amber mixed in (variant 1 leans orange)
    const leaf = variant === 0 ? ['#c4321f', '#d8452a', '#e0702c', '#b02a1c'] : ['#d9622b', '#e88a2e', '#e3a33a', '#c4482a']
    const bark = '#5a4a40'
    const parts: Part[] = [{ geo: rod([0, -0.3, 0], [0.2, 2.3, 0.08], 0.3, 0.2, 7), color: bark }]
    // three forks off the trunk, each splitting in two or three: the crown is a spread of small irregular clumps,
    // wider than tall, with the branches showing between them
    let c = 0
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + rand() * 0.7
      const fork: V3 = [0.2 + Math.cos(a) * (1.1 + rand() * 0.5), 3.2 + rand() * 0.5, 0.08 + Math.sin(a) * (1.1 + rand() * 0.5)]
      parts.push({ geo: rod([0.2, 2.2, 0.08], fork, 0.17, 0.1, 5), color: bark })
      const n = 2 + (i === 1 ? 1 : 0) + (rand() < 0.3 ? 1 : 0)
      for (let k = 0; k < n; k++) {
        const b = a + (k - (n - 1) / 2) * 0.85 + (rand() - 0.5) * 0.3
        const len = 1.1 + rand() * 0.9
        const tip: V3 = [fork[0] + Math.cos(b) * len, fork[1] + 0.6 + rand() * 0.9, fork[2] + Math.sin(b) * len]
        parts.push({ geo: rod(fork, tip, 0.09, 0.04, 4), color: bark })
        const r = 0.7 + rand() * 0.35
        parts.push({ geo: ico(r, 1), color: leaf[c++ % 4], pos: [tip[0], tip[1] + 0.15, tip[2]], rot: [0, rand() * 3, 0], scale: [1.3, 0.62, 1.1] })
        // a smaller tuft hanging off the clump's edge
        if (rand() < 0.6) parts.push({ geo: ico(r * 0.55, 0), color: leaf[(c + 1) % 4], pos: [tip[0] + Math.cos(b) * r, tip[1] - 0.2, tip[2] + Math.sin(b) * r], scale: [1.2, 0.7, 1.1] })
      }
    }
    // red leaf litter on the ground round the foot (the item sits 0.15 m into the ground)
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9 + rand() * 0.5, d = 0.7 + rand() * 1.9
      parts.push({ geo: cyl(0.42 + rand() * 0.3, 0.5 + rand() * 0.3, 0.04, 7), color: leaf[k % 4], pos: [Math.cos(a) * d, 0.17, Math.sin(a) * d], scale: [1, 1, 0.75] })
    }
    return buildProp(parts)
  })
}

/** A bamboo clump: 9–12 culms with nodes and leaf sprays, 6–9 m tall. */
export function bambooProp(variant: number) {
  return once(`bamboo${variant}`, () => {
    const rand = rng(61 + variant * 13)
    const parts: Part[] = []
    const n = 9 + Math.floor(rand() * 4)
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2, d = rand() * 0.9
      const x = Math.cos(a) * d, z = Math.sin(a) * d
      const h = 5.5 + rand() * 3.5
      const lean = 0.05 + rand() * 0.08
      const tx = x + Math.cos(a) * h * lean, tz = z + Math.sin(a) * h * lean
      const culm = rand() < 0.5 ? '#a9bd5e' : '#93ad52'
      parts.push({ geo: rod([x, -0.2, z], [tx, h, tz], 0.075, 0.05, 6), color: culm })
      // nodes every ~1.1 m
      for (let y = 0.9; y < h - 0.6; y += 1.05 + rand() * 0.2) {
        const f = y / h
        parts.push({ geo: cyl(0.085, 0.085, 0.05, 6, true), color: '#6f8a3c', pos: [x + (tx - x) * f, y, z + (tz - z) * f], rot: [Math.sin(a) * lean, 0, -Math.cos(a) * lean] })
      }
      // leaf sprays on the upper part
      for (let k = 0; k < 4; k++) {
        const f = 0.55 + k * 0.12 + rand() * 0.05
        const la = a + (rand() - 0.5) * 2.4
        const px = x + (tx - x) * f, py = h * f, pz = z + (tz - z) * f
        parts.push({
          geo: new THREE.OctahedronGeometry(1, 0),
          color: rand() < 0.5 ? '#5f8f3a' : '#77a043',
          pos: [px + Math.cos(la) * 0.55, py - 0.1, pz + Math.sin(la) * 0.55],
          rot: [0, -la, -0.35],
          scale: [0.75, 0.12, 0.28],
        })
      }
    }
    return buildProp(parts)
  })
}

/** A fern: seven arching fronds. ~0.9 m across. */
export const fernProp = () =>
  once('fern', () => {
    const parts: Part[] = []
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + (i % 2) * 0.3
      const tilt = 0.5 + (i % 3) * 0.15
      parts.push({
        geo: new THREE.OctahedronGeometry(1, 0),
        color: i % 2 ? C.fern : '#6a9a45',
        pos: [Math.cos(a) * 0.38, 0.22 + (i % 3) * 0.04, Math.sin(a) * 0.38],
        rot: [0, -a, tilt],
        scale: [0.5, 0.03, 0.11],
      })
    }
    parts.push({ geo: sph(0.12, 6, 4), color: '#3f6a34', pos: [0, 0.06, 0] })
    return buildProp(parts)
  })

/** A soft moss mound (two lobes), ~1.6 m across. */
export const mossProp = () =>
  once('moss', () =>
    buildProp([
      { geo: ico(1, 1), color: '#5d8a4a', pos: [0, 0, 0], scale: [0.85, 0.42, 0.75] },
      { geo: ico(1, 1), color: '#6f9a4f', pos: [0.55, -0.05, 0.25], scale: [0.5, 0.3, 0.45] },
      { geo: ico(1, 0), color: '#4a7a3c', pos: [-0.4, -0.05, -0.3], scale: [0.45, 0.25, 0.4] },
    ]),
  )

/** Dune grass: a tuft of straw blades. */
export const duneGrassProp = () =>
  once('dunegrass', () => {
    const rand = rng(17)
    const parts: Part[] = []
    for (let i = 0; i < 9; i++) {
      const a = rand() * Math.PI * 2, t = 0.15 + rand() * 0.35
      const h = 0.6 + rand() * 0.5
      parts.push({ geo: cone(0.04, h, 3), color: rand() < 0.5 ? '#c8b47c' : '#b39c62', pos: [Math.cos(a) * 0.12, h / 2 - 0.02, Math.sin(a) * 0.12], rot: [Math.sin(a) * t, 0, -Math.cos(a) * t] })
    }
    return buildProp(parts)
  })

/** Reeds and cattails for the pond's edge. */
export const reedsProp = () =>
  once('reeds', () => {
    const rand = rng(23)
    const parts: Part[] = []
    for (let i = 0; i < 9; i++) {
      const a = rand() * Math.PI * 2, d = rand() * 0.4, t = (rand() - 0.5) * 0.25
      const h = 1.1 + rand() * 0.8
      parts.push({ geo: cone(0.035, h, 3), color: rand() < 0.5 ? '#6f8a3c' : '#8a8a4a', pos: [Math.cos(a) * d, h / 2, Math.sin(a) * d], rot: [t, 0, t * 0.7] })
      if (i % 3 === 0) parts.push({ geo: cyl(0.05, 0.05, 0.28, 5), color: '#6a4a2a', pos: [Math.cos(a) * d + t * h * 0.35, h * 0.82, Math.sin(a) * d - t * h * 0.5] })
    }
    return buildProp(parts)
  })

// ---------------------------------------------------------------------------------------------------------
// Rocks, vents and thermal features

let _basalt: THREE.BufferGeometry | null = null
/**
 * A basalt column: a flat-topped hexagonal prism (circumradius 1, height 1), flat-shaded. Dark
 * sides, a paler worn top face, so a field of them reads as hexagons; tint per instance with light greys.
 */
export function basaltGeo() {
  if (_basalt) return _basalt
  const g = new THREE.CylinderGeometry(1, 1, 1, 6, 1).toNonIndexed()
  g.translate(0, 0.5, 0)
  const p = g.attributes.position
  g.computeVertexNormals()
  const n = g.attributes.normal
  const side = new THREE.Color('#3b3e46'), top = new THREE.Color('#6d717b'), foot = new THREE.Color('#25272c')
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const c = n.getY(i) > 0.5 ? top : p.getY(i) < 0.5 ? foot : side
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.deleteAttribute('uv')
  _basalt = g
  return g
}

let _bevel: THREE.BufferGeometry | null = null
/** A basalt column (hexagonal prism, unit height) with a chamfered, paler top: for the causeway and outcrops. */
export function basaltBevelGeo() {
  if (_bevel) return _bevel
  const pts = [[0, 0], [1, 0], [1, 0.955], [0.84, 1], [0, 1]].map(([r, y]) => new THREE.Vector2(r, y))
  const g = new THREE.LatheGeometry(pts, 6, Math.PI / 6).toNonIndexed()
  g.computeVertexNormals()
  const p = g.attributes.position, n = g.attributes.normal
  const side = new THREE.Color('#3b3e46'), top = new THREE.Color('#8b909a'), bevel = new THREE.Color('#767b85'), foot = new THREE.Color('#25272c')
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const ny = n.getY(i)
    const c = ny > 0.9 ? top : ny > 0.3 ? bevel : p.getY(i) < 0.5 ? foot : side
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.deleteAttribute('uv')
  _bevel = g
  return g
}

let _cap: THREE.BufferGeometry | null = null
/** A thin snow cap for a basalt column's top (place it at the column's top; same footprint, bevelled). */
export function basaltCapGeo() {
  if (_cap) return _cap
  const g = new THREE.CylinderGeometry(0.9, 0.99, 0.1, 6, 1)
  g.translate(0, 0.045, 0)
  g.deleteAttribute('uv')
  _cap = paint(g, '#f4f5f8')
  return _cap
}

let _lava: THREE.BufferGeometry | null = null
/** A black lava boulder (rough, flattened), radius ~1. */
export function lavaGeo() {
  if (_lava) return _lava
  const g = rockGeo(13, 2, 0.26, 1.9)
  g.scale(1, 0.62, 1)
  g.computeVertexNormals()
  _lava = paint(g, '#ffffff')
  return _lava
}

let _granite: THREE.BufferGeometry | null = null
/** A rounded grey granite boulder, radius ~1. */
export function graniteGeo() {
  if (_granite) return _granite
  const g = rockGeo(29, 2, 0.16, 1.2)
  g.scale(1.1, 0.72, 1)
  g.computeVertexNormals()
  _granite = paint(g, '#ffffff')
  return _granite
}

/** A noisy lathe (outer to inner points, so it faces up and out), lumps by angle and radius. */
function lumpyLathe(pts: [number, number][], amp: number, seed: number, segs = 18) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z)
    const k = 1 + amp * (Math.sin(a * 5 + seed) * 0.6 + Math.sin(a * 11 - r * 3 + seed * 2) * 0.4)
    p.setXYZ(i, x * k, p.getY(i) * (1 + amp * 1.5 * Math.sin(a * 7 + seed * 3)), z * k)
  }
  g.computeVertexNormals()
  return g
}

/** A mud pot: a wide, low, lumpy lip of wet mud round a dark mud pool at the same level, grey clay splashed round it. */
export const mudPotProp = () =>
  once('mudpot', () => {
    const parts: Part[] = [
      { geo: lumpyLathe([[1.85, -0.06], [1.5, 0.1], [1.25, 0.17], [1.08, 0.12], [0.98, 0.04]], 0.07, 1.3), color: '#6b5440' },
      { geo: cyl(1.02, 1.02, 0.05, 18), color: '#33261d', pos: [0, 0.07, 0] },
      { geo: cyl(0.5, 0.55, 0.03, 12), color: '#4a372a', pos: [0.25, 0.1, -0.15] },
    ]
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9 + 0.3, d = 1.75 + (k % 3) * 0.3
      parts.push({ geo: ico(0.16 + (k % 3) * 0.07, 0), color: k % 2 ? '#9a9288' : '#857c72', pos: [Math.cos(a) * d, 0.02, Math.sin(a) * d], scale: [1, 0.3, 1] })
    }
    return buildProp(parts)
  })

/**
 * A sulfur vent: a low, wide, lumpy yellow crust with a pale crystal rim round a dark throat, in an orange-brown
 * stain on the ground; `hot` adds an orange glow deep inside.
 */
export function ventProp(hot: boolean) {
  return once(`vent${hot ? 1 : 0}`, () => {
    const parts: Part[] = [
      { geo: lumpyLathe([[1.15, -0.05], [0.85, 0.22], [0.55, 0.45], [0.36, 0.55], [0.26, 0.5], [0.2, 0.36]], 0.09, hot ? 2.1 : 0.7), color: '#d6b43c' },
      { geo: new THREE.TorusGeometry(0.31, 0.07, 5, 12), color: '#f6eba8', pos: [0, 0.54, 0], rot: [Math.PI / 2, 0, 0] },
      { geo: cyl(0.21, 0.21, 0.04, 10), color: '#17120f', pos: [0, 0.42, 0] },
    ]
    // crystal crusts and the stain ring on the ground
    for (let k = 0; k < 5; k++) {
      const a = k * 1.26 + 0.4
      parts.push({ geo: ico(0.12 + (k % 2) * 0.05, 0), color: k % 2 ? '#f4e7a0' : '#e3c84a', pos: [Math.cos(a) * 0.62, 0.36 - (k % 2) * 0.12, Math.sin(a) * 0.62], scale: [1, 0.7, 1] })
    }
    for (let k = 0; k < 9; k++) {
      const a = k * 0.698 + 0.2, d = 1.2 + (k % 3) * 0.22
      parts.push({ geo: cyl(0.36 + (k % 2) * 0.12, 0.42 + (k % 2) * 0.12, 0.03, 7), color: k % 3 === 0 ? '#c9a23a' : k % 3 === 1 ? '#b0662e' : '#9a5a30', pos: [Math.cos(a) * d, 0.06, Math.sin(a) * d], scale: [1, 1, 0.7] })
    }
    if (hot) parts.push({ geo: sph(0.15, 8, 5), glow: true, color: '#ff7a2a', intensity: 3.2, pos: [0, 0.44, 0] })
    return buildProp(parts)
  })
}

/** A charred dead tree: a split black trunk with a few broken limbs, ash-grey where the bark has burnt away. ~4 m. */
export function snagProp(variant: number) {
  return once(`snag${variant}`, () => {
    const rand = rng(83 + variant * 11)
    const char = '#2a2421', ash = '#5d5753'
    const top: V3 = [(rand() - 0.5) * 0.5, 3.2 + rand() * 1.4, (rand() - 0.5) * 0.5]
    const parts: Part[] = [
      { geo: rod([0, -0.4, 0], top, 0.26, 0.09, 6), color: char },
      { geo: cone(0.42, 0.7, 6), color: char, pos: [0, -0.05, 0] },
      { geo: rod(top, [top[0] + 0.12, top[1] + 0.5, top[2] - 0.08], 0.08, 0.02, 4), color: ash },
    ]
    for (let k = 0; k < 3 + variant; k++) {
      const a = k * 2.1 + rand(), y = 1.3 + k * 0.7 + rand() * 0.4
      const f = y / top[1]
      const from: V3 = [top[0] * f, y, top[2] * f]
      const len = 0.7 + rand() * 1.1
      const to: V3 = [from[0] + Math.cos(a) * len, y + 0.3 + rand() * 0.6, from[2] + Math.sin(a) * len]
      parts.push({ geo: rod(from, to, 0.08, 0.03, 4), color: k % 2 ? char : ash })
    }
    return buildProp(parts)
  })
}

/** A cluster of black obsidian shards with glassy violet-grey faces, ~0.9 m tall. */
export const obsidianProp = () =>
  once('obsidian', () => {
    const parts: Part[] = []
    const rand = rng(97)
    for (let k = 0; k < 5; k++) {
      const a = k * 1.3 + rand() * 0.5, d = k ? 0.35 + rand() * 0.3 : 0
      const h = k ? 0.35 + rand() * 0.35 : 0.85
      parts.push({ geo: new THREE.OctahedronGeometry(1, 0), color: k % 2 ? '#1c1922' : '#3a3448', pos: [Math.cos(a) * d, h * 0.45, Math.sin(a) * d], rot: [Math.cos(a) * 0.35, a, Math.sin(a) * 0.35], scale: [0.16 + rand() * 0.08, h, 0.13 + rand() * 0.06] })
    }
    return buildProp(parts)
  })

/** A stepping stone (flat, rounded). */
export const stepStoneProp = () => once('stepstone', () => buildProp([{ geo: cyl(0.5, 0.56, 0.16, 9), color: '#8d8880', pos: [0, 0.04, 0], scale: [1, 1, 0.82] }]))

// ---------------------------------------------------------------------------------------------------------
// Critters

/** A snow monkey sitting (in a pool its chest sits at the water line ~0.36 m). ~0.8 m tall, faces +Z. */
export const monkeyProp = () =>
  once('monkey', () => {
    const fur = '#8c7b6b', furL = '#a89784', face = '#d9786a'
    return buildProp([
      { geo: sph(0.27, 10, 8), color: fur, pos: [0, 0.3, 0], scale: [1, 1.12, 0.9] },
      { geo: sph(0.18, 10, 8), color: furL, pos: [0, 0.66, 0.03] },
      { geo: sph(0.12, 8, 6), color: face, pos: [0, 0.64, 0.12], scale: [0.95, 1.05, 0.55] },
      { geo: sph(0.022, 5, 4), color: '#1a1412', pos: [-0.045, 0.68, 0.19] },
      { geo: sph(0.022, 5, 4), color: '#1a1412', pos: [0.045, 0.68, 0.19] },
      { geo: sph(0.05, 6, 4), color: face, pos: [-0.17, 0.67, 0.02] },
      { geo: sph(0.05, 6, 4), color: face, pos: [0.17, 0.67, 0.02] },
      { geo: sph(0.14, 8, 5), color: '#f6f7fb', pos: [0, 0.8, -0.01], scale: [1, 0.42, 1] },
      { geo: rod([-0.2, 0.42, 0.05], [-0.12, 0.18, 0.2], 0.06, 0.05, 6), color: fur },
      { geo: rod([0.2, 0.42, 0.05], [0.12, 0.18, 0.2], 0.06, 0.05, 6), color: fur },
      { geo: sph(0.06, 6, 4), color: face, pos: [-0.11, 0.17, 0.21] },
      { geo: sph(0.06, 6, 4), color: face, pos: [0.11, 0.17, 0.21] },
    ])
  })

/** A snow monkey on all fours (walking along a rim), faces +Z. */
export const monkeyWalkProp = () =>
  once('monkeywalk', () => {
    const fur = '#8c7b6b', furL = '#a89784', face = '#d9786a'
    return buildProp([
      { geo: sph(0.25, 10, 8), color: fur, pos: [0, 0.42, 0], scale: [0.85, 0.8, 1.35] },
      { geo: sph(0.16, 10, 8), color: furL, pos: [0, 0.56, 0.36] },
      { geo: sph(0.11, 8, 6), color: face, pos: [0, 0.54, 0.45], scale: [0.95, 1, 0.55] },
      { geo: sph(0.13, 8, 5), color: '#f6f7fb', pos: [0, 0.68, 0.34], scale: [1, 0.4, 1] },
      { geo: sph(0.18, 8, 5), color: '#f6f7fb', pos: [0, 0.6, -0.05], scale: [0.9, 0.3, 1.1] },
      { geo: rod([-0.14, 0.4, 0.22], [-0.16, 0, 0.3], 0.06, 0.05, 5), color: fur },
      { geo: rod([0.14, 0.4, 0.22], [0.16, 0, 0.26], 0.06, 0.05, 5), color: fur },
      { geo: rod([-0.14, 0.38, -0.2], [-0.16, 0, -0.26], 0.07, 0.05, 5), color: fur },
      { geo: rod([0.14, 0.38, -0.2], [0.16, 0, -0.3], 0.07, 0.05, 5), color: fur },
      { geo: rod([0, 0.45, -0.32], [0, 0.55, -0.45], 0.04, 0.03, 4), color: fur },
    ])
  })

/** A red-crowned crane's body and legs (the neck is a separate, animated prop pivoting at NECK_BASE). */
export const CRANE_NECK_BASE: V3 = [0, 1.32, 0.34]
export const craneBodyProp = () =>
  once('cranebody', () =>
    buildProp([
      { geo: sph(0.32, 10, 8), color: '#f4f3ef', pos: [0, 1.22, 0], scale: [0.95, 0.85, 1.5] },
      { geo: cone(0.28, 0.6, 6), color: '#1d1c1e', pos: [0, 1.25, -0.55], rot: [-Math.PI / 2 - 0.3, 0, 0], scale: [1.2, 1, 0.5] },
      { geo: box(0.5, 0.06, 0.5), color: '#f4f3ef', pos: [0, 1.38, -0.1] },
      { geo: rod([-0.08, 1.0, 0], [-0.09, 0, 0.05], 0.025, 0.02, 4), color: '#2d2a2a' },
      { geo: rod([0.08, 1.0, 0], [0.1, 0, -0.04], 0.025, 0.02, 4), color: '#2d2a2a' },
    ]),
  )
/** The crane's neck and head, built around its pivot (origin = neck base), reaching up and forward. */
export const craneNeckProp = () =>
  once('craneneck', () =>
    buildProp([
      { geo: rod([0, 0, 0], [0, 0.55, 0.18], 0.06, 0.045, 6), color: '#232224' },
      { geo: rod([0, 0.55, 0.18], [0, 0.72, 0.3], 0.045, 0.04, 6), color: '#f4f3ef' },
      { geo: sph(0.075, 8, 6), color: '#f4f3ef', pos: [0, 0.76, 0.33] },
      { geo: sph(0.045, 6, 4), color: '#d42a2a', pos: [0, 0.81, 0.32] },
      { geo: cone(0.025, 0.2, 5), color: '#7a7a5a', pos: [0, 0.74, 0.47], rot: [Math.PI / 2 - 0.2, 0, 0] },
    ]),
  )

/** A red fox, sitting up and watching, faces +Z. */
export const foxProp = () =>
  once('fox', () => {
    const fur = '#cf5f25', white = '#f3ede4', black = '#2a201c'
    return buildProp([
      { geo: sph(0.22, 10, 8), color: fur, pos: [0, 0.32, -0.05], scale: [0.9, 1.15, 1.1] },
      { geo: sph(0.12, 8, 6), color: white, pos: [0, 0.4, 0.13], scale: [0.8, 1.2, 0.6] },
      { geo: sph(0.14, 10, 8), color: fur, pos: [0, 0.6, 0.08] },
      { geo: cone(0.07, 0.2, 6), color: white, pos: [0, 0.57, 0.24], rot: [Math.PI / 2, 0, 0] },
      { geo: sph(0.025, 5, 4), color: black, pos: [0, 0.57, 0.34] },
      { geo: cone(0.06, 0.16, 4), color: fur, pos: [-0.08, 0.76, 0.06], rot: [0, 0, 0.2] },
      { geo: cone(0.06, 0.16, 4), color: fur, pos: [0.08, 0.76, 0.06], rot: [0, 0, -0.2] },
      { geo: rod([-0.08, 0.25, 0.1], [-0.08, 0, 0.14], 0.03, 0.025, 4), color: black },
      { geo: rod([0.08, 0.25, 0.1], [0.08, 0, 0.14], 0.03, 0.025, 4), color: black },
      { geo: sph(0.1, 6, 4), color: fur, pos: [0.15, 0.08, -0.12], scale: [0.8, 0.6, 1] },
      { geo: sph(0.1, 6, 4), color: fur, pos: [-0.15, 0.08, -0.12], scale: [0.8, 0.6, 1] },
      { geo: sph(0.12, 8, 6), color: fur, pos: [0.22, 0.1, -0.32], scale: [0.8, 0.7, 2.2], rot: [0, -0.6, 0] },
      { geo: sph(0.08, 6, 4), color: white, pos: [0.42, 0.1, -0.55] },
    ])
  })

/** A bird in flight (a kite/crow silhouette), wings spread along X, faces +Z. */
export const birdProp = () =>
  once('bird', () =>
    buildProp([
      { geo: sph(0.18, 8, 6), color: '#2c2a33', pos: [0, 0, 0], scale: [0.8, 0.7, 2.2] },
      { geo: box(1.5, 0.04, 0.5), color: '#33303a', pos: [0.8, 0.05, 0], rot: [0, 0.15, 0.12] },
      { geo: box(1.5, 0.04, 0.5), color: '#33303a', pos: [-0.8, 0.05, 0], rot: [0, -0.15, -0.12] },
      { geo: box(0.4, 0.03, 0.3), color: '#2c2a33', pos: [0, 0, -0.5] },
    ]),
  )

/** A yellow rubber duck. */
export const duckProp = () =>
  once('duck', () =>
    buildProp([
      { geo: sph(0.14, 8, 6), color: '#f5d23a', pos: [0, 0.06, 0], scale: [1, 0.75, 1.25] },
      { geo: sph(0.09, 8, 6), color: '#f5d23a', pos: [0, 0.19, 0.1] },
      { geo: cone(0.04, 0.08, 6), color: '#f08a24', pos: [0, 0.18, 0.2], rot: [Math.PI / 2, 0, 0] },
    ]),
  )

/** A mud bubble (hemisphere), animated by scale. */
export const bubbleProp = () => once('bubble', () => buildProp([{ geo: new THREE.SphereGeometry(0.18, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), color: '#6b5240' }]))

// ---------------------------------------------------------------------------------------------------------
// More onsen-village props

/** A jizō: a little stone statue with a red bib and a red knitted cap (snow gathers on the cap). ~0.9 m. */
export const jizoProp = () =>
  once('jizo', () =>
    buildProp([
      { geo: box(0.46, 0.18, 0.4), color: C.stoneD, pos: [0, 0.09, 0] },
      { geo: cyl(0.15, 0.2, 0.46, 9), color: '#9a968e', pos: [0, 0.41, 0] },
      { geo: sph(0.14, 10, 8), color: '#a8a49c', pos: [0, 0.75, 0] },
      { geo: cone(0.16, 0.2, 9), color: '#b8322a', pos: [0, 0.92, 0] },
      { geo: sph(0.035, 6, 4), color: '#f4f1ea', pos: [0, 1.03, 0] },
      { geo: cone(0.2, 0.22, 9), color: '#c0392b', pos: [0, 0.55, 0.03], scale: [1, 1, 0.75] },
      { geo: sph(0.05, 6, 4), color: '#a8a49c', pos: [-0.06, 0.48, 0.15] },
      { geo: sph(0.05, 6, 4), color: '#a8a49c', pos: [0.06, 0.48, 0.15] },
    ]),
  )

/** A cairn of stacked flat stones (an offering on the trail). ~0.8 m. */
export const cairnProp = () =>
  once('cairn', () => {
    const rand = rng(91)
    const parts: Part[] = []
    let y = 0
    for (let i = 0; i < 6; i++) {
      const r = 0.36 - i * 0.045 + rand() * 0.04
      const h = 0.1 + rand() * 0.06
      parts.push({ geo: ico(1, 1), color: i % 2 ? '#8f8b84' : '#6c6964', pos: [(rand() - 0.5) * 0.06, y + h / 2, (rand() - 0.5) * 0.06], scale: [r, h * 0.62, r * 0.9], rot: [0, rand() * 3, 0] })
      y += h * 0.92
    }
    return buildProp(parts)
  })

/** A red paper parasol (wagasa) open on its stand, ~2.4 m. */
export const umbrellaProp = () =>
  once('umbrella', () => {
    const parts: Part[] = [
      { geo: cyl(0.03, 0.035, 2.3, 6), color: '#5e3a24', pos: [0, 1.15, 0] },
      { geo: cone(1.35, 0.5, 16), color: '#c0392b', pos: [0, 2.32, 0] },
      { geo: cyl(1.36, 1.36, 0.04, 16, true), color: '#f2e2c4', pos: [0, 2.08, 0] },
      { geo: cyl(0.22, 0.25, 0.08, 10), color: '#f2e2c4', pos: [0, 2.38, 0] },
      { geo: cyl(0.3, 0.36, 0.18, 8), color: C.stoneD, pos: [0, 0.09, 0] },
    ]
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2
      parts.push({ geo: rod([0, 1.7, 0], [Math.cos(a) * 0.9, 2.12, Math.sin(a) * 0.9], 0.012, 0.012, 3), color: '#5e3a24' })
    }
    return buildProp(parts)
  })

/** A stack of split firewood under a little cedar lean-to (for the bathhouse boiler). ~2.2 m wide. */
export const woodpileProp = () =>
  once('woodpile', () => {
    const rand = rng(57)
    const parts: Part[] = []
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 7 - (row % 2); i++)
        parts.push({ geo: cyl(0.12, 0.12, 0.7, 6), color: rand() < 0.5 ? '#9a7048' : '#b0845a', pos: [-0.85 + i * 0.27 + (row % 2) * 0.13, 0.13 + row * 0.23, 0], rot: [Math.PI / 2, 0, 0] })
    for (const x of [-1.1, 1.1]) parts.push({ geo: box(0.1, 1.5, 0.1), color: C.cedarD, pos: [x, 0.75, -0.4] }, { geo: box(0.1, 1.15, 0.1), color: C.cedarD, pos: [x, 0.58, 0.45] })
    parts.push({ geo: box(2.5, 0.08, 1.2), color: '#4a3a30', pos: [0, 1.38, 0.02], rot: [-0.3, 0, 0] })
    parts.push({ geo: cyl(0.12, 0.12, 0.62, 6), color: '#b0845a', pos: [0.9, 0.12, 0.65], rot: [0, 0.6, Math.PI / 2] })
    return buildProp(parts)
  })

/** A bamboo spout (kakehi) on two crossed posts, pouring into the pool in front (+Z). The falling water is a glow strip. */
export const spoutProp = () =>
  once('spout', () =>
    buildProp([
      { geo: rod([-0.25, 0, -0.5], [0.05, 1.25, -0.2], 0.05, 0.05, 5), color: C.cedarD },
      { geo: rod([0.25, 0, -0.5], [-0.05, 1.25, -0.2], 0.05, 0.05, 5), color: C.cedarD },
      { geo: rod([0, 1.18, -1.6], [0, 1.12, 0.55], 0.075, 0.075, 7), color: '#a9b45e' },
      { geo: cyl(0.085, 0.085, 0.05, 7, true), color: '#6f8a3c', pos: [0, 1.15, -0.6], rot: [Math.PI / 2, 0, 0] },
      { geo: box(0.06, 0.9, 0.05), glow: true, color: '#bff4f2', intensity: 1.15, pos: [0, 0.66, 0.6] },
    ]),
  )

/** A stone water basin (tsukubai) with a bamboo ladle laid across it. */
export const basinProp = () =>
  once('tsukubai', () =>
    buildProp([
      { geo: rockGeo(5, 1, 0.12, 2), color: '#7e7a73', pos: [0, 0.22, 0], scale: [0.48, 0.3, 0.44] },
      { geo: cyl(0.22, 0.2, 0.04, 10), color: '#5fc3c6', pos: [0, 0.47, 0] },
      { geo: rod([-0.4, 0.52, -0.05], [0.25, 0.5, 0.06], 0.015, 0.015, 4), color: '#a9b45e' },
      { geo: cyl(0.05, 0.05, 0.08, 7), color: '#a9b45e', pos: [0.28, 0.52, 0.06] },
      { geo: ico(0.16, 0), color: '#8f8b84', pos: [0.5, 0.06, 0.25], scale: [1, 0.5, 1] },
      { geo: ico(0.13, 0), color: '#6c6964', pos: [-0.45, 0.05, 0.3], scale: [1, 0.5, 1] },
    ]),
  )

/** Travertine knobs: a cluster of cream and ochre rimstone lumps that crust the terraces' edges. */
export const sinterProp = () =>
  once('sinter', () =>
    buildProp([
      { geo: ico(1, 1), color: '#efe3c4', pos: [0, 0.05, 0], scale: [0.55, 0.32, 0.45] },
      { geo: ico(1, 1), color: '#e3c896', pos: [0.55, 0.02, 0.2], scale: [0.38, 0.24, 0.34] },
      { geo: ico(1, 0), color: '#d9a35c', pos: [-0.45, 0.0, 0.25], scale: [0.32, 0.2, 0.3] },
      { geo: ico(1, 0), color: '#efe3c4', pos: [0.1, 0.0, -0.5], scale: [0.3, 0.18, 0.28] },
    ]),
  )

// ---------------------------------------------------------------------------------------------------------
// The geyser rider's parasol (springs.md §5): its origin is the grip, where the right hand holds it, and it stands
// up +Y. The springs feature draws it in a rider's hand (features/springs).

/** The red paper parasol, open: a 2.7 m canopy on a 1.1 m shaft, with a cream rim, a finial and 8 stretchers. */
export const parasolOpenProp = () =>
  once('parasol-open', () => {
    const parts: Part[] = [
      { geo: cyl(0.022, 0.026, 1.3, 6), color: C.cedarD, pos: [0, 0.53, 0] },
      { geo: cyl(0.036, 0.036, 0.16, 6), color: '#f2e2c4', pos: [0, -0.04, 0] },
      { geo: cone(1.35, 0.5, 16), color: '#c0392b', pos: [0, 1.25, 0] },
      { geo: cyl(1.36, 1.36, 0.05, 16, true), color: '#f2e2c4', pos: [0, 1.01, 0] },
      { geo: sph(0.06, 6, 4), color: '#f2e2c4', pos: [0, 1.52, 0] },
      { geo: cyl(0.06, 0.06, 0.05, 6), color: C.cedarD, pos: [0, 0.62, 0] },
    ]
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2
      parts.push({ geo: rod([0, 0.62, 0], [Math.cos(a) * 0.9, 1.02, Math.sin(a) * 0.9], 0.011, 0.011, 3), color: C.cedarD })
    }
    return buildProp(parts)
  })

/** The same parasol furled, as a wagasa closes: its paper gathered down the shaft from the crown, a cream tie round it. */
export const parasolClosedProp = () =>
  once('parasol-closed', () =>
    buildProp([
      { geo: cyl(0.022, 0.026, 0.42, 6), color: C.cedarD, pos: [0, 0.09, 0] },
      { geo: cyl(0.036, 0.036, 0.16, 6), color: '#f2e2c4', pos: [0, -0.04, 0] },
      { geo: cone(0.14, 1.25, 8), color: '#c0392b', pos: [0, 0.875, 0], rot: [Math.PI, 0, 0] },
      { geo: cyl(0.052, 0.05, 0.06, 8), color: '#f2e2c4', pos: [0, 0.62, 0] },
      { geo: cyl(0.145, 0.13, 0.06, 8), color: '#f2e2c4', pos: [0, 1.52, 0] },
      { geo: cyl(0.012, 0.012, 0.2, 4), color: C.cedarD, pos: [0, 1.64, 0] },
    ]),
  )

/**
 * A folded bath towel, white with a blue stripe, as a soaker wears it on the head in place of a hat (springs.md §6.1).
 * Its origin is the middle of its underside; the springs feature sets it on the head of every remote soaker.
 */
export const towelProp = () =>
  once('towel', () =>
    buildProp([
      { geo: box(0.36, 0.06, 0.27), color: '#f4f1ea', pos: [0, 0.03, 0] },
      { geo: box(0.3, 0.05, 0.22), color: '#ece6da', pos: [0, 0.08, -0.01], rot: [0, 0.12, 0] },
      { geo: box(0.365, 0.022, 0.05), color: '#5b8fc7', pos: [0, 0.045, 0.075] },
    ]),
  )
