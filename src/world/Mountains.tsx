import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { fbm, noise, smoothstep } from './sectors/biomes/util'
import { built } from './sectors/frontier/timing'
import { FIELD_GLSL } from './sectors/frontier/fields'
import { FAR_PEAKS, NEAR_PEAKS, peakSurface, pisteAt, reach, type Peak } from './sectors/frontier/ranges'

/**
 * The two ranges of far peaks (near ≈ r 1150–1720, far ≈ r 1850–2150), each one merged mesh (2 draw calls).
 * Every direction has its own mountains — granite needles at 12, glacier domes at 1, the downs' field-covered
 * hills at 2, the Matterhorn-like ski peak at 3 (forest, rock and four groomed runs down its face toward the
 * tree), dark forested humps at 4, the village's hedged hills at 6, the volcano at 7, granite moor heights at 9,
 * candy gumdrops at 10 (low candy hills behind them), crystal ice peaks at 11 — and both ranges open around
 * 8 o'clock onto the frozen sea. Snow settles by slope above each peak's own snow line, in its own colour; the
 * downs and the village hills keep it to their crowns and wear the plain's field patchwork below, and the
 * gumdrops wear theirs as a dripping cap of pink frosting.
 */

const tmpC = new THREE.Color()
const tmpD = new THREE.Color()
const white = new THREE.Color('#f4f7fc')
const rust = new THREE.Color('#7a3e2a')
const glacierIce = new THREE.Color('#a8d4e6')
const pisteSnow = new THREE.Color('#fbfdff')
const pisteEdge = new THREE.Color('#b7cdea')
const heather = new THREE.Color('#7a6470')
const straw = new THREE.Color('#a99b6c')
const crowberry = new THREE.Color('#4e5a46')
const granite = new THREE.Color('#5d5b66')
const meadow = new THREE.Color('#9aa878')

/** How a vertex is painted and lit in the shader (aLook.x): plain faceted rock, the downs' or the village's
 *  fields, moor, or smooth-shaded rock (the softer hills: anything above 0 is smooth-shaded). */
const LOOK = { rock: 0, fields: 1, village: 2, moor: 3, soft: 4 } as const

/** The gumdrops are drawn squatter than their shape in ranges.ts: the relief over each one's foot is pressed down
 *  to about this fraction (unevenly, in soft lumps), so they sit in the land as candy hills rather than standing
 *  on it as bubbles. Only the drawing changes: the far forest and the sky keep clear of the data shape, so a drawn
 *  shape inside it changes nothing else and leaves at most a few metres of bare frosting round a foot (lowering
 *  the data instead would reshuffle every far tree, as they all share one random stream). */
const GUMDROP_RELIEF = 0.72

/** A gumdrop's drawn height for data height y at (x, z): never above y, and easing in from its foot so the flank
 *  doesn't kink where the pressing starts. */
function gumdropY(p: Peak, x: number, y: number, z: number) {
  const d = y - p.base
  if (d <= 0) return y
  const k = GUMDROP_RELIEF + 0.1 * fbm(x * 0.04 + p.seed * 3.7, z * 0.04 - p.seed, 2)
  return p.base + k * d + (1 - k) * 12 * (1 - Math.exp(-d / 12))
}

/** Azimuths round a peak: even, or (the alpine peak) ≈ 9 m apart across the face toward the tree. */
function azimuths(p: Peak, seg: number) {
  if (!p.pistes) return Array.from({ length: seg }, (_, j) => (j / seg) * Math.PI * 2)
  const inward = Math.atan2(-p.z, -p.x)
  const face = 1.3 // half-width of the dense face (rad)
  const fine = 9 / (p.w * 1.1)
  const out: number[] = []
  let a = inward - Math.PI
  while (a < inward + Math.PI - 1e-6) {
    out.push(a)
    let d = a - inward
    while (d > Math.PI) d -= Math.PI * 2
    while (d < -Math.PI) d += Math.PI * 2
    a += Math.abs(d) < face ? fine : Math.min(0.075, fine + (Math.abs(d) - face) * 0.2)
  }
  return out
}

function peakGeometry(p: Peak) {
  const alpine = p.kind === 'alpine' && p.pistes
  const fieldy = p.style === 'fields' || p.style === 'village'
  const soft = p.kind === 'rolling' || p.kind === 'gentle' || p.kind === 'moor' || p.kind === 'forest'
  const candy = p.kind === 'candy'
  const seg = p.far ? 30 : p.kind === 'ice' ? 18 : p.kind === 'volcano' ? 80 : soft ? 64 : p.kind === 'alpine' ? 72 : 44
  const rings = p.far ? 11 : alpine ? 62 : p.kind === 'volcano' ? 29 : soft ? 22 : p.kind === 'alpine' ? 26 : 16
  const phis = azimuths(p, seg)
  const nSeg = phis.length
  const pos: number[] = []
  const col: number[] = []
  const snow: number[] = []
  const look: number[] = []
  const tv: number[] = [] // normalised radius per vertex
  const idx: number[] = []
  // the downs and the village hills: fields up to the crown, snow only above it
  const crown = p.base + 0.72 * (p.h - p.base)
  const snowLine = fieldy ? crown : p.snowLine
  const lowSnow = fieldy ? 1.5 : 0.9
  const style = fieldy ? (p.style === 'village' ? LOOK.village : LOOK.fields) : p.style === 'moor' ? LOOK.moor : (soft || candy) && !p.far ? LOOK.soft : LOOK.rock
  const hook = p.kind === 'alpine' ? 0.07 * p.w : p.kind === 'needle' ? 0.05 * p.w : 0
  const hookA = p.seed * 2.3
  const yData: number[] = [] // each vertex's height in the data shape (a gumdrop's drawn one is lower)
  const push = (x: number, y: number, z: number, t: number) => {
    yData.push(y)
    pos.push(x, candy ? gumdropY(p, x, y, z) : y, z)
    // a gumdrop's frosting is painted on as a cap (below), not settled by slope
    snow.push(p.snow.r, p.snow.g, p.snow.b, candy ? 1e5 : snowLine)
    look.push(style, candy ? 2 : lowSnow, 0, 0)
    tv.push(t)
  }
  // summit
  const sx = p.x + Math.cos(hookA) * hook, sz = p.z + Math.sin(hookA) * hook
  push(sx, peakSurface(p, sx, sz, 0), sz, 0)
  const ts: number[] = []
  for (let i = 1; i <= rings; i++) ts.push(Math.pow(i / rings, p.kind === 'volcano' ? 1.25 : alpine ? 1.0 : 1.12))
  for (const t of ts) {
    for (const phi of phis) {
      const rho = t * reach(p, phi)
      const k = (1 - t) * (1 - t)
      const x = p.x + Math.cos(phi) * rho + Math.cos(hookA) * hook * k
      const z = p.z + Math.sin(phi) * rho + Math.sin(hookA) * hook * k
      push(x, peakSurface(p, x, z, t), z, t)
    }
  }
  // a skirt that tucks the base away under the far land
  for (const [t, y] of [
    [1.0, 0],
    [1.07, -70],
  ] as const) {
    for (const phi of phis) {
      const rho = t * reach(p, phi)
      push(p.x + Math.cos(phi) * rho, y, p.z + Math.sin(phi) * rho, t)
    }
  }
  const nRings = ts.length + 2
  for (let j = 0; j < nSeg; j++) idx.push(0, 1 + ((j + 1) % nSeg), 1 + j)
  for (let i = 0; i < nRings - 1; i++) {
    const a = 1 + i * nSeg, b = 1 + (i + 1) * nSeg
    for (let j = 0; j < nSeg; j++) {
      const j2 = (j + 1) % nSeg
      idx.push(a + j, a + j2, b + j, a + j2, b + j2, b + j)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const nrm = g.attributes.normal
  const n = pos.length / 3
  const relief = Math.max(1, p.h - p.base)
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]
    const up = nrm.getY(v)
    const nn = fbm(x * 0.013 + p.seed, z * 0.013, 2)
    if (candy) {
      // a gumdrop: one flavour, deep at its foot, clearing up its flanks
      tmpC.copy(p.rock).lerp(p.rock2, smoothstep(0.05, 0.6, (yData[v] - p.base) / relief))
      tmpC.multiplyScalar(0.86 + 0.14 * smoothstep(0.2, 0.75, up) + 0.06 * nn)
    } else {
      // strata in the rock, darker in the gullies and on the sheerest faces
      tmpC.copy(p.rock).lerp(p.rock2, 0.5 + 0.5 * Math.sin(y * 0.05 + nn * 3))
      tmpC.multiplyScalar(0.78 + 0.32 * smoothstep(0.2, 0.75, up) + 0.12 * nn)
    }
    if (p.kind === 'volcano') {
      // rusty gullies near the crater, the odd ochre fumarole stain
      const phi = Math.atan2(z - p.z, x - p.x)
      const gully = smoothstep(0.75, 1, Math.sin(phi * 9 + nn * 2)) * smoothstep(p.h * 0.45, p.h * 0.9, y)
      tmpC.lerp(rust, gully * 0.7)
    }
    if (p.kind === 'ice') tmpC.lerp(white, smoothstep(0.2, 0.9, up) * 0.35 + 0.15 * noise(x * 0.05, z * 0.05))
    if (p.kind === 'glacier') tmpC.lerp(glacierIce, smoothstep(p.h * 0.3, p.h * 0.7, y) * 0.6)
    if (p.style === 'moor') {
      // granite heights: banded strata and dark outcrops, streaks of snow down the gullies, and the moor's
      // heather, straw and crowberry only on the lowest slopes
      const band = 0.5 + 0.5 * Math.sin(y * 0.12 + nn * 4)
      tmpC.lerp(granite, smoothstep(0.55, 0.9, band) * 0.45 + smoothstep(0.25, 0.6, nn) * 0.35)
      const phi = Math.atan2(z - p.z, x - p.x)
      const streak = smoothstep(0.82, 0.97, Math.sin(phi * 13 + nn * 5)) * smoothstep(0.85, 0.55, up)
      tmpC.lerp(white, streak * 0.75)
      const low = smoothstep(p.base + 70, p.base + 35, y) * smoothstep(0.6, 0.8, up)
      const m = noise(x * 0.035 + p.seed, z * 0.035)
      tmpD.copy(m > 0.25 ? heather : m < -0.3 ? crowberry : straw)
      tmpC.lerp(tmpD, low * (0.55 + 0.25 * Math.abs(m)))
    }
    let fieldAmt = 0
    if (fieldy) {
      // fields on the lower slopes (painted per pixel by the shader), a meadowy crown above them
      fieldAmt = smoothstep(crown + 12, crown - 18, y) * smoothstep(0.62, 0.8, up)
      tmpC.lerp(meadow, smoothstep(0.7, 0.85, up) * 0.6)
    }
    if (p.forest) {
      // forest below the forest line (on the alpine peaks it clings to the steep faces too)
      const line = p.forestLine + 28 * nn
      const cling = p.kind === 'alpine' ? smoothstep(0.12, 0.38, up) : smoothstep(0.35, 0.6, up)
      const f = smoothstep(line + 12, line - 12, y) * cling * smoothstep(0.995, 0.9, tv[v])
      tmpC.lerp(p.forest, f * (0.8 + 0.2 * noise(x * 0.04, z * 0.04)))
    }
    if (p.pistes) {
      // the groomed runs down the face toward the tree, with a faint blue rim where the piste meets the forest
      const pz = pisteAt(x, z)
      if (pz.edge > 0) tmpC.lerp(pisteEdge, pz.edge * 0.55)
      if (pz.m > 0) tmpC.lerp(pisteSnow, pz.m)
      look[v * 4 + 3] = pz.m
    }
    if (p.stripe) {
      const phi = Math.atan2(z - p.z, x - p.x)
      const s = (phi / (Math.PI * 2)) * 3 + y / (p.h * 0.32)
      const band = smoothstep(0.08, 0.02, Math.abs(s - Math.floor(s) - 0.5) - 0.32)
      tmpC.lerp(p.stripe, band * 0.9)
    }
    if (candy) {
      // its frosting: a cap over the top of its relief, the rim dripping down the flanks
      const a = Math.atan2(z - p.z, x - p.x)
      const drip = 0.07 * Math.sin(a * 7 + p.seed * 2.3) + 0.04 * Math.sin(a * 12 - p.seed * 1.7)
      const cap = (p.snowLine - p.base) / relief
      tmpC.lerp(p.snow, smoothstep(cap - 0.025, cap + 0.025, (yData[v] - p.base) / relief + drip))
    }
    look[v * 4 + 2] = fieldAmt
    col.push(tmpC.r, tmpC.g, tmpC.b)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('snowc', new THREE.Float32BufferAttribute(snow, 4))
  g.setAttribute('aLook', new THREE.Float32BufferAttribute(look, 4))
  return g
}

function makeRange(peaks: Peak[]) {
  const g = mergeGeometries(peaks.map(peakGeometry))!
  g.computeBoundingSphere()
  return g
}

/** Rock that collects snow above its own snow line (per vertex), in its own snow colour; the downs' and the
 *  village's hills get the plain's field patchwork per pixel on their lower slopes. */
function snowyRock(flat: boolean) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: flat })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 snowc;\nattribute vec4 aLook;\nvarying vec4 vSnow;\nvarying vec4 vLook;\nvarying vec3 vWPos;\nvarying vec3 vSoftN;')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvSoftN = normalize(transformedNormal);')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSnow = snowc;\nvLook = aLook;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vSnow;
        varying vec4 vLook;
        varying vec3 vWPos;
        varying vec3 vSoftN;
        float mh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float mn(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(mh(i), mh(i + vec2(1.0, 0.0)), u.x), mix(mh(i + vec2(0.0, 1.0)), mh(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        ${FIELD_GLSL}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // the softer hills are smooth-shaded; crags and peaks keep their facets
        if (vLook.x > 0.5) normal = normalize(vSoftN) * faceDirection;
        vec3 wn = inverseTransformDirection(normal, viewMatrix);
        float patchy = mn(vWPos.xz * 0.018) * 0.6 + mn(vWPos.xz * 0.061 + 7.0) * 0.4;
        if (vLook.z > 0.002) {
          vec4 fc = fieldColorG(vWPos.xz, vLook.x, 0.3 + 0.25 * smoothstep(0.35, 0.8, patchy));
          diffuseColor.rgb = mix(diffuseColor.rgb, fc.rgb, vLook.z);
        }
        float line = vSnow.w + 24.0 * sin(vWPos.x * 0.019 + vWPos.z * 0.013) + 12.0 * sin(vWPos.z * 0.061 - vWPos.x * 0.043) + (patchy - 0.5) * 60.0;
        float high = smoothstep(line - 20.0, line + 45.0, vWPos.y);
        float th = mix(vLook.y, 0.42, high) + (patchy - 0.5) * 0.16;
        // no snow over the fields (it caps the hills above them) nor on the groomed runs (already white)
        float snowAmt = smoothstep(th, th + 0.12, wn.y) * (1.0 - vLook.z) * (1.0 - vLook.w);
        diffuseColor.rgb = mix(diffuseColor.rgb, vSnow.rgb, snowAmt);`,
      )
  }
  m.customProgramCacheKey = () => `frontier-mountains-${flat ? 1 : 0}`
  return m
}

export function Mountains() {
  const near = useMemo(() => built('near range', () => makeRange(NEAR_PEAKS)), [])
  const far = useMemo(() => built('far range', () => makeRange(FAR_PEAKS)), [])
  const nearMat = useMemo(() => built('near rock', () => snowyRock(true)), [])
  const farMat = useMemo(() => built('far rock', () => snowyRock(false)), [])
  return (
    <group name="mountains">
      <mesh name="near-range" geometry={near} material={nearMat} />
      <mesh name="far-range" geometry={far} material={farMat} />
    </group>
  )
}
