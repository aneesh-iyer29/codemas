/**
 * Steam that never runs out of sprites: one merged, shader-animated mesh of low mist domes hugging the pools,
 * the pond, the stream and the crater lake, plus tapered smoke/steam columns (the crater lake, the massif's
 * summit and flank fumaroles, the shoulder vents, a few vents in the fields) that lean downwind. Noise scrolls
 * up through them in the shader, so it costs one draw and no per-frame work. And the massif's glow: lava
 * rivulets down its front and a glowing summit rim, HDR so the bloom catches them from the clearing.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { groundHeight } from '../../shape'
import { BIG_VOLCANO, uvToXZ } from '../biomes/springs'
import { groundStrip } from '../scatter'
import { SPRING_TIME } from './kit'
import { faceUp, tint } from './pools'

/** Downwind (world x, z): the same drift as the steam puffs and the geyser's billow. */
const WX = 0.88, WZ = 0.47

const vert = /* glsl */ `
attribute vec4 aP;      // alpha, noise cells along the height, rise speed, seed
attribute vec3 color;
varying vec2 vUv;
varying vec4 vP;
varying vec3 vColor;
varying float vRim;
varying float vNear;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vP = aP;
  vColor = color;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vRim = abs(dot(n, normalize(-mvPosition.xyz)));
  vNear = smoothstep(2.0, 9.0, -mvPosition.z);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`

const frag = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec4 vP;
varying vec3 vColor;
varying float vRim;
varying float vNear;
#include <fog_pars_fragment>
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float y = vUv.y;
  // wisps rising through the column (u wraps round it: 6 cells, so the seam matches)
  vec2 q = vec2(vUv.x * 6.0 + vP.w, y * vP.y - uTime * vP.z);
  float n = vn(q) * 0.6 + vn(q * vec2(2.0, 2.3) + 3.7) * 0.4;
  float a = smoothstep(0.28, 0.78, n);
  a *= smoothstep(0.0, 0.14, y) * (1.0 - smoothstep(0.5, 1.0, y));
  a *= smoothstep(0.05, 0.55, vRim) * vNear * vP.x;
  gl_FragColor = vec4(vColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

let _mat: THREE.ShaderMaterial | null = null
function airMaterial() {
  if (_mat) return _mat
  _mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true,
    depthWrite: false,
    fog: true,
  })
  _mat.uniforms.uTime = SPRING_TIME
  return _mat
}

type Col = { x: number; y: number; z: number; h: number; r0: number; r1: number; lean: number; alpha: number; cells?: number; rise?: number; base?: THREE.ColorRepresentation; top?: THREE.ColorRepresentation; glow?: number }

/** A tapered, leaning open tube (uv.y 0 at the base, 1 at the top), coloured from base to top. */
function column(c: Col, seed: number) {
  const rings = 12, segs = 14
  const pos: number[] = [], uv: number[] = [], ap: number[] = [], cols: number[] = [], idx: number[] = []
  const cb = new THREE.Color(c.base ?? '#f4f2ee'), ct = new THREE.Color(c.top ?? '#f4f2ee'), cc = new THREE.Color()
  for (let j = 0; j <= rings; j++) {
    const f = j / rings
    const r = c.r0 + (c.r1 - c.r0) * Math.pow(f, 0.8)
    const lean = c.lean * f * f
    cc.copy(cb).lerp(ct, Math.min(1, f * 3.5))
    if (c.glow && f < 0.25) cc.multiplyScalar(1 + c.glow * (1 - f / 0.25))
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2
      const rr = r * (1 + 0.12 * Math.sin(a * 3 + j * 0.9 + seed))
      pos.push(c.x + WX * lean + Math.cos(a) * rr, c.y + c.h * f, c.z + WZ * lean + Math.sin(a) * rr)
      uv.push(i / segs, f)
      ap.push(c.alpha, c.cells ?? 5, c.rise ?? 0.12, seed * 3.1)
      cols.push(cc.r, cc.g, cc.b)
    }
  }
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < segs; i++) {
      const a = j * (segs + 1) + i, b = a + segs + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  return finish(pos, uv, ap, cols, idx)
}

function finish(pos: number[], uv: number[], ap: number[], cols: number[], idx: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aP', new THREE.Float32BufferAttribute(ap, 4))
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

type Pool = { x: number; z: number; y: number; rx: number; rz: number }
type P3 = { x: number; y: number; z: number }

/** The merged mist and columns. */
export function airGeometry(o: { pools: Pool[]; pond: { x: number; z: number; y: number; r: number }; lake: { x: number; z: number; y: number }; stream: [number, number][]; columns: Col[]; extra?: { x: number; y: number; z: number; r: number }[] }) {
  const list: THREE.BufferGeometry[] = []
  let seed = 1
  // low open skirts of mist standing on the water: seen from the side they haze the far bank, seen from above
  // they are edge-on and all but vanish (so the pools stay clear from the air)
  const skirt = (x: number, y: number, z: number, r: number, h: number, alpha: number) =>
    list.push(column({ x, y, z, h, r0: r, r1: r * 0.72, lean: h * 0.3, alpha, cells: 2.5, rise: 0.07 }, seed++))
  o.pools.forEach((p, i) => {
    const r = Math.max(p.rx, p.rz)
    if (r > 1.6 && i % 2 === 0) skirt(p.x, p.y - 0.1, p.z, r * 0.9, 0.9 + r * 0.2, 0.24)
  })
  skirt(o.pond.x, o.pond.y - 0.1, o.pond.z, o.pond.r * 0.85, 2.2, 0.26)
  skirt(o.lake.x, o.lake.y - 0.1, o.lake.z, 9, 3.6, 0.3)
  for (let i = 1; i < o.stream.length - 1; i += 3) {
    const [x, z] = o.stream[i]
    skirt(x, groundHeight(x, z) + 0.3, z, 2, 1.3, 0.22)
  }
  for (const q of o.extra ?? []) skirt(q.x, q.y - 0.1, q.z, q.r, 1.2 + q.r * 0.25, 0.24)
  for (const c of o.columns) list.push(column(c, seed++))
  const g = mergeGeometries(list, false)!
  g.computeBoundingSphere()
  return g
}

/** The columns: the crater lake, the massif's summit and two flank fumaroles, the shoulder vents, a few small vents. */
export function airColumns(o: { lake: P3; bigVents: P3[]; vents: P3[]; hotVents: P3[]; source: P3; fissures: [number, number][][] }): Col[] {
  const out: Col[] = []
  for (const f of o.fissures) {
    const [x, z] = f[Math.floor(f.length / 2)]
    out.push({ x, y: groundHeight(x, z) - 0.2, z, h: 8, r0: 1.4, r1: 3.4, lean: 2.5, alpha: 0.45, cells: 4, rise: 0.15 })
  }
  out.push({ ...o.lake, y: o.lake.y + 0.2, h: 34, r0: 4.5, r1: 12, lean: 10, alpha: 0.55, cells: 5, rise: 0.1 })
  // the massif: an ash-grey smoke column lit orange from below, and two fumaroles high on its flanks
  const [mx, mz] = uvToXZ(BIG_VOLCANO[0], BIG_VOLCANO[1])
  const my = groundHeight(mx, mz)
  out.push({ x: mx, y: my - 2, z: mz, h: 150, r0: 9, r1: 30, lean: 55, alpha: 0.9, cells: 7, rise: 0.05, base: '#ffb37a', top: '#8e8984', glow: 1.6 })
  out.push({ x: mx, y: my + 14, z: mz, h: 95, r0: 5, r1: 18, lean: 30, alpha: 0.55, cells: 6, rise: 0.07, base: '#a39d97', top: '#bdb8b2' })
  for (const [du, dv] of [[-34, 26], [-22, -44]] as const) {
    const [x, z] = uvToXZ(BIG_VOLCANO[0] + du, BIG_VOLCANO[1] + dv)
    out.push({ x, y: groundHeight(x, z) - 1, z, h: 80, r0: 3.5, r1: 13, lean: 26, alpha: 0.7, cells: 6, rise: 0.07 })
  }
  for (const b of o.bigVents.slice(1)) out.push({ x: b.x, y: b.y, z: b.z, h: 68, r0: 3, r1: 11, lean: 22, alpha: 0.65, cells: 6, rise: 0.08 })
  // small columns over a few vents, so the fields steam even from afar
  for (let i = 0; i < o.hotVents.length; i += 3) {
    const v = o.hotVents[i]
    out.push({ x: v.x, y: v.y + 0.6, z: v.z, h: 14, r0: 0.8, r1: 3.6, lean: 3, alpha: 0.5, cells: 4, rise: 0.16 })
  }
  for (let i = 1; i < o.vents.length; i += 3) {
    const v = o.vents[i]
    out.push({ x: v.x, y: v.y + 0.5, z: v.z, h: 9, r0: 0.5, r1: 2.6, lean: 2, alpha: 0.42, cells: 4, rise: 0.18 })
  }
  out.push({ ...o.source, y: o.source.y + 0.3, h: 12, r0: 2.6, r1: 6, lean: 3, alpha: 0.42, cells: 4, rise: 0.12 })
  return out
}

/** The glow: a ring just inside the massif's summit crest, lava rivulets down its front (toward the tree), the apron's fissures. */
export function massifGlowGeometry(fissures: [number, number][][] = []) {
  const [mx, mz] = uvToXZ(BIG_VOLCANO[0], BIG_VOLCANO[1])
  const parts: THREE.BufferGeometry[] = []
  const hot = new THREE.Color('#ff5a14').multiplyScalar(3.2), warm = new THREE.Color('#ff8a2a').multiplyScalar(2.4)
  // the apron's fissures: a thin glowing seam
  for (const f of fissures) parts.push(tint(faceUp(groundStrip(f, 0.32, { lift: 0.06, step: 0.9 })), () => warm))
  const ring: [number, number][] = []
  for (let k = 0; k <= 40; k++) {
    const a = (k / 40) * Math.PI * 2
    const r = 13.5 + Math.sin(a * 5) * 0.8
    ring.push([mx + Math.cos(a) * r, mz + Math.sin(a) * r])
  }
  parts.push(tint(faceUp(groundStrip(ring, 2.6, { lift: 0.35, step: 2 })), () => hot))
  // rivulets: from the crest down the flank that faces the tree, wandering and thinning
  const L = Math.hypot(BIG_VOLCANO[0], BIG_VOLCANO[1])
  const du = -BIG_VOLCANO[0] / L, dv = -BIG_VOLCANO[1] / L
  for (const [ang, len, w] of [[-0.42, 62, 3.4], [0.05, 84, 4.2], [0.5, 54, 3]] as const) {
    const ca = Math.cos(ang), sa = Math.sin(ang)
    const eu = du * ca - dv * sa, ev = du * sa + dv * ca
    const pts: [number, number][] = []
    for (let d = 14; d <= 14 + len; d += 4) {
      const wig = Math.sin(d * 0.11 + ang * 5) * 3.2
      pts.push(uvToXZ(BIG_VOLCANO[0] + eu * d - ev * wig, BIG_VOLCANO[1] + ev * d + eu * wig))
    }
    const g = faceUp(groundStrip(pts, w, { lift: 0.3, step: 3 }))
    const n = g.attributes.position.count
    parts.push(tint(g, (_x, _z, i) => warm.clone().lerp(hot, 1 - i / n).multiplyScalar(1 - 0.55 * (i / n))))
  }
  const g = mergeGeometries(parts, false)!
  g.computeBoundingSphere()
  return g
}

export function Air({ geometry }: { geometry: THREE.BufferGeometry }) {
  return <mesh name="air-mist" geometry={geometry} material={airMaterial()} renderOrder={1} frustumCulled={false} />
}
