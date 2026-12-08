/**
 * The far land's ground: the terrain ring (1 draw), the frozen sea at 8 o'clock painted by a shader (1 draw),
 * flat jagged floes lying on it (1 draw) and icebergs (1 draw).
 *
 * Next to the seam the sea carries on the lighthouse coast's own ice — the same blue, the same darker refrozen
 * patches, the same ≈ 26 m floes with lead-dark cracks and the same wind-blown snow (its noise and crack hashes
 * reproduced bit for bit). Right at the seam it is even worked out at the real ground's mesh vertices and blended
 * across its 4 m triangles the way the ground's vertex colours are, so the two meet without a line; it sharpens
 * over the next ~120 m and turns over 880–1150 m into the open sea's big snowy plates and long dark leads. The
 * floes start out the size of the coast's own and grow toward the horizon.
 */
import * as THREE from 'three'
import { rng } from '../../shape'
import { GROUND_EDGE } from '../../Ground'
import { makeSnowyMaterial, roughen } from '../../materials'
import { InstancedProps, propMaterial, type Item } from '../scatter'
import { atClock, DEG, SEA_THETA, TAU } from './ranges'
import { Merger, T } from './geo'
import { built } from './timing'
import { farTreeGeometries, farTreeMaterial, placeFarTrees } from './forest'
import { buildFarRing, FAR_OUT, ISLANDS, seaCoastDeg, seaMask, SEAM, SEA_Y } from './terrain'

let ringMat: THREE.MeshStandardMaterial | null = null
function ringMaterial() {
  return (ringMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }))
}

// ---------------------------------------------------------------------------------------------------------
// The sea

const SEA_HALF = 56 * DEG

function buildSea() {
  const segs = 150
  const rows: number[] = []
  for (let r = SEAM - 6; r < FAR_OUT; r += Math.max(8, r * 0.035)) rows.push(r)
  rows.push(FAR_OUT)
  const pos: number[] = []
  const idx: number[] = []
  for (let k = 0; k < rows.length; k++) {
    const r = rows[k]
    for (let i = 0; i <= segs; i++) {
      const [x, z] = atClock(SEA_THETA - SEA_HALF + (i / segs) * 2 * SEA_HALF, r)
      pos.push(x, SEA_Y, z)
    }
  }
  const w = segs + 1
  for (let k = 0; k < rows.length - 1; k++)
    for (let i = 0; i < segs; i++) {
      const a = k * w + i, b = a + 1, d = a + w, e2 = d + 1
      idx.push(a, b, d, b, e2, d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setIndex(idx)
  // winding: make the faces point up
  const p0 = new THREE.Vector3(pos[0], pos[1], pos[2])
  const p1 = new THREE.Vector3(pos[3], pos[4], pos[5])
  const p2 = new THREE.Vector3(pos[w * 3], pos[w * 3 + 1], pos[w * 3 + 2])
  if (p1.sub(p0).cross(p2.sub(p0)).y < 0) {
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1]
      idx[i + 1] = idx[i + 2]
      idx[i + 2] = t
    }
    g.setIndex(idx)
  }
  g.computeBoundingSphere()
  return g
}

const lin = (hex: string) => {
  const c = new THREE.Color(hex)
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`
}
/** The real ground's mesh (Ground.tsx: a square ±GROUND_EDGE on the origin, 440 segments a side, 4 m cells). */
const GROUND_HALF = GROUND_EDGE
const GROUND_CELL = (2 * GROUND_EDGE) / 440
const SEA_GLSL = /* glsl */ `
varying vec3 vSeaPos;
// The lighthouse coast's sea ice (biomes/lighthouse.ts seaIceColor), reproduced bit for bit: the same
// integer-hash value noise for the refrozen patches and the wind-blown snow, the same ~26 m crack cells.
float ih(int x, int z, int seed) {
  uint h = uint(x) * 374761393u ^ uint(z) * 668265263u ^ uint(seed) * 1442695041u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return float(h ^ (h >> 16u)) / 4294967296.0;
}
float lnoise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  vec2 u = f * f * (3.0 - 2.0 * f);
  int x = int(i.x), z = int(i.y);
  float a = ih(x, z, 0) * 2.0 - 1.0, b = ih(x + 1, z, 0) * 2.0 - 1.0;
  float c = ih(x, z + 1, 0) * 2.0 - 1.0, d = ih(x + 1, z + 1, 0) * 2.0 - 1.0;
  return a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y;
}
float lfbm(vec2 p) { return (lnoise(p) * 2.0 + lnoise(p * 2.0 + vec2(17.1, -9.3))) / 3.0; }
/** Distance (in cells) from the nearest crack line between the floes. */
float lhEdge(vec2 p) {
  vec2 g = p / 26.0;
  vec2 i = floor(g);
  float f1 = 9.0, f2 = 9.0;
  for (int a = -1; a <= 1; a++)
    for (int b = -1; b <= 1; b++) {
      vec2 c = i + vec2(float(a), float(b));
      int cx = int(c.x), cz = int(c.y);
      vec2 d = c + vec2(ih(cx, cz, 1), ih(cx, cz, 2)) - g;
      float dd = dot(d, d);
      if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) { f2 = dd; }
    }
  return sqrt(f2) - sqrt(f1);
}
vec3 lhIce(vec2 p, float crack) {
  vec3 c = ${lin('#8ec3d8')};
  c = mix(c, ${lin('#4b88a6')}, smoothstep(0.12, 0.4, lfbm(vec2(p.x * 0.011 + 7.7, p.y * 0.011 - 3.3))) * 0.6);
  c = mix(c, ${lin('#2a4f63')}, crack * 0.62);
  float dust = smoothstep(0.1, 0.5, lfbm(vec2(p.x * 0.021 - 2.1, p.y * 0.021 + 5.3)));
  return mix(c, ${lin('#f2f8fb')}, dust * 0.42);
}
vec3 lhIceAt(vec2 p) { return lhIce(p, 1.0 - smoothstep(0.02, 0.13, lhEdge(p))); }
/** ...as the real ground shows it: worked out at its mesh's vertices and blended across its triangles. */
vec3 groundIce(vec2 p) {
  vec2 g = (p + ${GROUND_HALF.toFixed(1)}) / ${GROUND_CELL.toFixed(1)};
  vec2 i = floor(g), f = g - i;
  vec2 o = i * ${GROUND_CELL.toFixed(1)} - ${GROUND_HALF.toFixed(1)};
  vec3 B = lhIceAt(o + vec2(0.0, ${GROUND_CELL.toFixed(1)}));
  vec3 D = lhIceAt(o + vec2(${GROUND_CELL.toFixed(1)}, 0.0));
  if (f.x + f.y <= 1.0) return lhIceAt(o) * (1.0 - f.x - f.y) + D * f.x + B * f.y;
  return lhIceAt(o + vec2(${GROUND_CELL.toFixed(1)})) * (f.x + f.y - 1.0) + D * (1.0 - f.y) + B * (1.0 - f.x);
}
float sh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sh(i), sh(i + vec2(1.0, 0.0)), u.x), mix(sh(i + vec2(0.0, 1.0)), sh(i + vec2(1.0, 1.0)), u.x), u.y) * 2.0 - 1.0;
}
float sfbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * sn(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
vec2 scell(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(sh(i + g), sh(i + g + 7.7)) * 0.85 + 0.075;
      float d = length(g + o - f);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
  return vec2(d1, d2);
}
`

let seaMat: THREE.MeshStandardMaterial | null = null
function seaMaterial() {
  if (seaMat) return seaMat
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSeaPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSeaPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${SEA_GLSL}\nfloat seaSnow = 0.5;\nfloat seaFar = 1.0;`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec2 p = vSeaPos.xz;
          float rr = length(p);
          float big = sfbm(p * 0.0019);
          float mid = sn(p * 0.012 + 3.0);
          vec3 snowy = vec3(0.84, 0.91, 0.96);
          vec3 iceC = vec3(0.47, 0.69, 0.79);
          vec3 deepC = vec3(0.05, 0.16, 0.24);
          vec3 water = vec3(0.022, 0.07, 0.115);
          float snowiness = smoothstep(-0.3, 0.35, big + 0.35 * mid);
          vec3 col = mix(iceC, snowy, snowiness);
          col = mix(col, deepC, smoothstep(0.3, 0.62, -big) * 0.55);
          // floes: cracks between plates, each plate its own tone
          vec2 q = p * 0.0105;
          vec2 c = scell(q);
          float edge = c.y - c.x;
          float aa = length(fwidth(q)) * 1.2;
          float crack = (1.0 - smoothstep(0.015, 0.03 + aa, edge)) * (1.0 - smoothstep(0.12, 0.3, aa));
          float tone = sh(floor(q + 0.5) + 3.1);
          col = mix(col, mix(col, snowy, 0.6), step(0.62, tone) * 0.5);
          col = mix(col, mix(deepC, iceC, 0.45), crack * 0.7);
          // leads: long meandering lanes of dark open water
          float L = sfbm(p * 0.00135 + vec2(3.7, 1.1));
          float lw = 0.016 + fwidth(L) * 1.3;
          float lead = 1.0 - smoothstep(lw * 0.45, lw, abs(L));
          float L2 = sfbm(p * 0.0031 + vec2(-8.1, 4.4));
          float lw2 = 0.012 + fwidth(L2) * 1.3;
          lead = max(lead, (1.0 - smoothstep(lw2 * 0.45, lw2, abs(L2))) * smoothstep(0.1, 0.3, big));
          col = mix(col, water, lead * 0.93);
          seaSnow = snowiness * (1.0 - lead);
          // the coast's own ice first: at the seam exactly as the real ground draws it (so the two meet without
          // a line), sharpening over the next ~120 m, then turning into the open sea's over 880–1150 m
          float far = smoothstep(${SEAM.toFixed(1)}, 1150.0, rr);
          seaFar = far;
          if (far < 0.999) {
            float e = lhEdge(p);
            vec3 coast = lhIce(p, 1.0 - smoothstep(0.02, 0.13 + fwidth(e), e));
            float sharp = smoothstep(${(SEAM + 4).toFixed(1)}, ${(SEAM + 120).toFixed(1)}, rr);
            if (sharp < 0.999) coast = mix(groundIce(p), coast, sharp);
            col = mix(coast, col, far);
            seaSnow = mix(0.45, seaSnow, far);
          }
          diffuseColor.rgb = col;
        }`,
      )
      // as matte as the real ground (roughness 0.9) at the seam, glossier open leads further out
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.9, mix(0.22, 0.88, seaSnow), seaFar);')
  }
  seaMat = m
  return m
}

// ---------------------------------------------------------------------------------------------------------
// Icebergs and floes

function bergGeometry() {
  const g = roughen(new THREE.IcosahedronGeometry(1, 2), 0.22, 1.5, 7)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    // a flattened, shelved underside and sheer sides
    p.setY(i, y < -0.15 ? -0.15 + (y + 0.15) * 0.3 : y)
  }
  g.computeVertexNormals()
  return g
}

function onSea(r: number, theta: number, margin: number) {
  if (seaMask(r, theta) < 0.98) return false
  if (seaMask(r, theta + (margin / r)) < 0.9 || seaMask(r, theta - margin / r) < 0.9) return false
  for (const isl of ISLANDS) {
    const [x, z] = atClock(theta, r)
    if (Math.hypot(x - isl.x, z - isl.z) < isl.r * 1.3 + margin) return false
  }
  return true
}

function placeIce() {
  const rand = rng(240)
  const bergs: Item[] = []
  for (let i = 0; i < 600 && bergs.length < 18; i++) {
    const r = 1000 + Math.pow(rand(), 0.8) * 2800
    const half = seaCoastDeg(r) * DEG
    const theta = SEA_THETA + (rand() * 2 - 1) * half
    const tall = rand() < 0.4
    const s = (tall ? 20 : 28) + rand() * (tall ? 22 : 40)
    if (!onSea(r, theta, s * 1.6)) continue
    const [x, z] = atClock(theta, r)
    if (bergs.some((b) => Math.hypot(b.x - x, b.z - z) < 220)) continue
    bergs.push({ x, y: SEA_Y - 2, z, sx: s * (tall ? 0.8 : 1.5), sy: s * (tall ? 1.5 : 0.55) + 8, sz: s * (tall ? 0.75 : 1.1), ry: rand() * TAU })
  }
  // flat floes: jagged five- to nine-sided slabs a few tens of centimetres proud of the ice, small and many
  // near the coast (like the lighthouse coast's own), larger and fewer toward the horizon
  const floes: { x: number; z: number; s: number; ry: number; n: number; seed: number }[] = []
  for (let i = 0; i < 4000 && floes.length < 190; i++) {
    const r = 886 + Math.pow(rand(), 1.9) * 1700
    const half = seaCoastDeg(r) * DEG
    const theta = SEA_THETA + (rand() * 2 - 1) * half
    const s = THREE.MathUtils.lerp(1.8, 6, rand()) * (1 + Math.max(0, r - 1000) / 420)
    if (!onSea(r, theta, s * 1.3 + 3)) continue
    const [x, z] = atClock(theta, r)
    if (floes.some((b) => Math.hypot(b.x - x, b.z - z) < b.s + s + 3)) continue
    if (bergs.some((b) => Math.hypot(b.x - x, b.z - z) < (b.sx ?? 1) * 1.4 + s)) continue
    floes.push({ x, z, s, ry: rand() * TAU, n: 5 + Math.floor(rand() * 5), seed: i })
  }
  return { bergs, floes }
}

/** The floes as one merged mesh: an extruded jagged outline each, 0.45 m thick with its top 0.25 m over the
 *  ice, two whites like the lighthouse coast's floes. */
function floeMesh(list: ReturnType<typeof placeIce>['floes']) {
  const M = new Merger()
  const shapes = new Map<number, THREE.BufferGeometry>()
  const COL = ['#d8edf5', '#cfe7f1', '#e4f2f8']
  for (const f of list) {
    const key = f.n * 10 + (f.seed % 3)
    let g = shapes.get(key)
    if (!g) {
      const rand = rng(key * 17 + 5)
      const sh = new THREE.Shape()
      for (let i = 0; i < f.n; i++) {
        const a = (i / f.n) * TAU + (rand() - 0.5) * (2.6 / f.n)
        const rr = 0.6 + rand() * 0.45
        if (i === 0) sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
        else sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
      }
      sh.closePath()
      g = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -1, 0)
      g.deleteAttribute('uv')
      g.computeVertexNormals()
      shapes.set(key, g)
    }
    M.add(g, T([f.x, SEA_Y + 0.25, f.z], [0, f.ry, 0], [f.s, 0.45, f.s * 0.9]), COL[f.seed % 3])
  }
  return M.geometry()
}

export function FarLand() {
  const ring = built('far ring', buildFarRing)
  const sea = built('sea', buildSea)
  const { bergs, floes } = built('ice', placeIce)
  const ice = built('ice geo', () => ({
    berg: bergGeometry(),
    floes: floeMesh(floes),
    bergMat: makeSnowyMaterial('#8fcbe6', { threshold: 0.42, roughness: 0.6 }),
  }))
  const trees = built('far trees', placeFarTrees)
  const treeGeo = built('far tree geo', farTreeGeometries)
  return (
    <group name="farland">
      <mesh name="far-terrain" geometry={ring} material={ringMaterial()} />
      <mesh name="sea-ice" geometry={sea} material={seaMaterial()} />
      <InstancedProps name="icebergs" geometry={ice.berg} material={ice.bergMat} items={bergs} receiveShadow={false} />
      <mesh name="floes" geometry={ice.floes} material={propMaterial()} />
      <InstancedProps name="far-pines" geometry={treeGeo.pine} material={farTreeMaterial()} items={trees.pines} receiveShadow={false} />
      <InstancedProps name="far-trees" geometry={treeGeo.round} material={farTreeMaterial()} items={trees.rounds} receiveShadow={false} />
    </group>
  )
}
