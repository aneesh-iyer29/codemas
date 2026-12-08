/**
 * Life in the far sky, all animated on the GPU from one shared time uniform (no per-frame CPU work):
 * V-formations of birds wheeling over the world and gulls over the sea (`air-flocks`), two eagles soaring
 * over the ranges (`air-eagles`), soft cloud banks swaying along the mountain flanks and fog lying on the sea
 * (`air-clouds`, fading out wherever they reach the ground), a folded aurora curtain over the 9–12 o'clock sky
 * (`air-aurora`) and the columns of smoke and steam rising from the landmarks' chimneys, vents and the volcano
 * (`air-smoke`). Where the flocks fly and the clouds lie is worked out in sky.ts.
 */
import * as THREE from 'three'
import { rng } from '../../shape'
import { TIME } from './clock'
import { DEG, TAU } from './ranges'
import type { Smoke } from './build-landmarks'
import { clouds as cloudSpots, flocks, SKY_MAP, skyHeightMap, type Flock } from './sky'
import { built } from './timing'
import { fogUniforms, SKY_NOISE_GLSL, smokeGeometry, smokeMaterial } from './skyfx'


// ---------------------------------------------------------------------------------------------------------
// Birds

function flockGeometry(list: Flock[]) {
  const pos: number[] = []
  const col: number[] = []
  const aF: number[] = []
  const aM: number[] = []
  const aP: number[] = []
  const c = new THREE.Color()
  const rand = rng(31)
  for (const f of list) {
    c.set(f.color)
    for (let b = 0; b < f.n; b++) {
      // V formation: the leader in front, the rest trailing back on alternate sides
      const k = Math.ceil(b / 2), side = b === 0 ? 0 : b % 2 ? 1 : -1
      const along = -k * f.span * 1.25 + (rand() - 0.5) * f.span * 0.3
      const across = side * k * f.span * 1.1
      const S = f.span / 2, L = f.span * 0.32
      const tris = [
        [0, 0, L, -0.16 * S, 0, -L * 0.9, 0.16 * S, 0, -L * 0.9],
        [0, 0, L * 0.45, -S, 0, -L * 0.55, 0, 0, -L * 0.5],
        [0, 0, L * 0.45, 0, 0, -L * 0.5, S, 0, -L * 0.55],
      ]
      const ph = rand() * TAU
      for (const t of tris)
        for (let v = 0; v < 3; v++) {
          pos.push(t[v * 3], t[v * 3 + 1], t[v * 3 + 2])
          col.push(c.r, c.g, c.b)
          aF.push(f.cx, f.cz, f.r, f.alt)
          aM.push(f.w, f.phase, along, across)
          aP.push(ph, f.flap)
        }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aFlock', new THREE.Float32BufferAttribute(aF, 4))
  g.setAttribute('aMove', new THREE.Float32BufferAttribute(aM, 4))
  g.setAttribute('aFlap', new THREE.Float32BufferAttribute(aP, 2))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000)
  return g
}

let birdMat: THREE.MeshBasicMaterial | null = null
function birdMaterial() {
  if (birdMat) return birdMat
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = TIME
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
attribute vec4 aFlock;
attribute vec4 aMove;
attribute vec2 aFlap;`,
      )
      .replace(
        '#include <begin_vertex>',
        `float ang = aMove.y + aMove.x * uTime;
float dir = sign(aMove.x);
vec3 C = vec3(aFlock.x + cos(ang) * aFlock.z, aFlock.w + 7.0 * sin(uTime * 0.17 + aMove.y * 3.0), aFlock.y + sin(ang) * aFlock.z);
vec3 fwd = vec3(-sin(ang), 0.0, cos(ang)) * dir;
vec3 right = vec3(-fwd.z, 0.0, fwd.x);
vec3 bird = C + fwd * aMove.z + right * aMove.w;
float on = aFlap.y < 0.5 ? smoothstep(0.55, 0.9, sin(uTime * 0.31 + aFlap.x * 2.0)) * 0.6 : smoothstep(-0.2, 0.4, sin(uTime * 0.5 + aFlap.x * 2.3));
float flap = sin(uTime * (aFlap.y < 0.5 ? 3.0 : 8.5) + aFlap.x) * on + 0.16;
vec3 lp = position;
lp.y += flap * abs(lp.x) * 0.6;
// bank gently into the turn
float bank = -dir * 0.22;
lp.y += lp.x * bank;
vec3 transformed = bird + right * lp.x + vec3(0.0, lp.y, 0.0) + fwd * lp.z;`,
      )
  }
  m.customProgramCacheKey = () => 'frontier-birds'
  return (birdMat = m)
}

// ---------------------------------------------------------------------------------------------------------
// Clouds

function cloudGeometry() {
  const list = cloudSpots()
  const g = new THREE.InstancedBufferGeometry()
  const base = new THREE.PlaneGeometry(1, 1)
  g.index = base.index
  g.setAttribute('position', base.attributes.position)
  const a = new Float32Array(list.length * 4)
  const s = new Float32Array(list.length * 3)
  list.forEach((c, i) => {
    a.set([c.x, c.y + c.h * 0.5, c.z, i * 1.37 + 0.3], i * 4)
    s.set([c.w, c.h, c.sway], i * 3)
  })
  g.setAttribute('aCloud', new THREE.InstancedBufferAttribute(a, 4))
  g.setAttribute('aSize', new THREE.InstancedBufferAttribute(s, 3))
  g.instanceCount = list.length
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000)
  return g
}

function skyMapTexture() {
  const t = new THREE.DataTexture(skyHeightMap(), SKY_MAP.n, SKY_MAP.n, THREE.RedFormat, THREE.UnsignedByteType)
  t.minFilter = THREE.LinearFilter
  t.magFilter = THREE.LinearFilter
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  t.needsUpdate = true
  return t
}

let cloudMat: THREE.ShaderMaterial | null = null
function cloudMaterial() {
  if (cloudMat) return cloudMat
  cloudMat = new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uSkyMap: { value: built('sky map', skyMapTexture) }, ...fogUniforms() },
    transparent: true,
    depthWrite: false,
    fog: true,
    vertexShader: /* glsl */ `
uniform float uTime;
attribute vec4 aCloud;
attribute vec3 aSize;
varying vec2 vUv;
varying float vSeed;
varying float vDepth;
varying vec3 vWorld;
void main() {
  // each bank sways a little either way about the tree round its own place (the sea fog lies still)
  float a = aSize.z * sin(uTime * 0.021 + aCloud.w * 2.7);
  float c = cos(a), s = sin(a);
  vec3 C = vec3(aCloud.x * c - aCloud.z * s, aCloud.y, aCloud.x * s + aCloud.z * c);
  vec3 toCam = cameraPosition - C;
  vec3 d = normalize(vec3(toCam.x, 0.0, toCam.z) + 1e-5);
  vec3 right = vec3(d.z, 0.0, -d.x);
  vec3 p = C + right * (position.x * aSize.x) + vec3(0.0, position.y * aSize.y, 0.0);
  vUv = position.xy + 0.5;
  vSeed = aCloud.w;
  vWorld = p;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `
uniform float uTime;
uniform vec3 fogColor;
uniform float fogDensity;
uniform sampler2D uSkyMap;
varying vec2 vUv;
varying float vSeed;
varying float vDepth;
varying vec3 vWorld;
${SKY_NOISE_GLSL}
void main() {
  vec2 p = vUv;
  float d = 0.0;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec2 c = vec2(0.13 + fi * 0.185 + 0.04 * sin(vSeed * 7.0 + fi * 2.1), 0.36 + 0.12 * sin(vSeed * 3.0 + fi * 1.7));
    vec2 r = vec2(0.16 + 0.05 * sin(vSeed + fi), 0.27 + 0.1 * cos(vSeed * 2.0 + fi * 1.3));
    d = max(d, 1.0 - length((p - c) / r));
  }
  float n = fFbm(p * vec2(7.0, 3.5) + vec2(vSeed * 13.1 + uTime * 0.01, vSeed * 2.7));
  float a = smoothstep(0.0, 0.5, d + (n - 0.5) * 0.55) * smoothstep(0.0, 0.2, p.y);
  // thin out to nothing where the bank reaches down to the ground or into a mountainside
  float ground = texture2D(uSkyMap, vWorld.xz / ${(2 * SKY_MAP.extent).toFixed(1)} + 0.5).r * ${(255 * SKY_MAP.step).toFixed(1)};
  a *= smoothstep(ground - 4.0, ground + 45.0, vWorld.y);
  vec3 lit = vec3(1.0, 0.97, 0.99);
  vec3 shade = vec3(0.66, 0.67, 0.84);
  vec3 col = mix(shade, lit, smoothstep(0.1, 0.8, p.y + (n - 0.5) * 0.3));
  float f = 1.0 - exp(-fogDensity * fogDensity * 0.4 * vDepth * vDepth);
  col = mix(col, fogColor, f * 0.85);
  gl_FragColor = vec4(col, a * 0.6);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  })
  return cloudMat
}

// ---------------------------------------------------------------------------------------------------------
// Aurora

const AUR_START = 262 * DEG
const AUR_SPAN = 90 * DEG

function auroraGeometry() {
  const segs = 260, rows = 7
  const pos: number[] = []
  const idx: number[] = []
  for (let layer = 0; layer < 2; layer++) {
    const base = pos.length / 3
    const r0 = layer ? 3350 : 3000
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= segs; i++) pos.push(AUR_START + (i / segs) * AUR_SPAN + layer * 0.06, j / rows, r0 + layer * 0.5)
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < segs; i++) {
        const a = base + j * (segs + 1) + i, b = a + 1, c = a + segs + 1, d = c + 1
        idx.push(a, c, b, b, c, d)
      }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5000)
  return g
}

let auroraMat: THREE.ShaderMaterial | null = null
function auroraMaterial() {
  if (auroraMat) return auroraMat
  auroraMat = new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uStart: { value: AUR_START }, uSpan: { value: AUR_SPAN }, uStrength: { value: 0.5 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    vertexShader: /* glsl */ `
uniform float uTime;
uniform float uStart;
uniform float uSpan;
varying vec2 vUv;
varying float vLayer;
varying float vFold;
void main() {
  float u = position.x;
  float layer = fract(position.z) > 0.25 ? 1.0 : 0.0;
  float h = position.y;
  // deep folds in the curtain, drifting slowly; where it turns edge-on to the world it glows brighter
  float k1 = u * 13.0 + uTime * 0.03 + layer * 2.0, k2 = u * 29.0 - uTime * 0.05 + layer * 1.3, k3 = u * 61.0 + uTime * 0.02 + layer;
  float fold = 260.0 * sin(k1) + 110.0 * sin(k2) + 40.0 * sin(k3);
  float dfold = 260.0 * 13.0 * cos(k1) + 110.0 * 29.0 * cos(k2) + 40.0 * 61.0 * cos(k3);
  float r = floor(position.z) + fold * (0.55 + 0.45 * h);
  vFold = smoothstep(0.35, 1.6, abs(dfold) * (0.55 + 0.45 * h) / r);
  float y = mix(1050.0, 2900.0, h) + (190.0 * sin(u * 6.0 + uTime * 0.02 + layer) + 90.0 * sin(u * 17.0 - uTime * 0.03)) * (1.0 - 0.5 * h) - layer * 90.0;
  vec3 p = vec3(sin(u) * r, y, -cos(u) * r);
  vUv = vec2((u - uStart) / uSpan, h);
  vLayer = layer;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform float uTime;
uniform float uStrength;
varying vec2 vUv;
varying float vLayer;
varying float vFold;
float aH(float p) { return fract(sin(p * 127.1) * 43758.5453); }
float aN(float p) { float i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(aH(i), aH(i + 1.0), f); }
void main() {
  float x = vUv.x, y = vUv.y;
  // irregular rays that drift sideways, brightest along the wavy lower hem and fading upwards
  float rays = aN(x * 150.0 + uTime * 0.12 + vLayer * 17.0) * (0.45 + 0.55 * aN(x * 41.0 - uTime * 0.05 + vLayer * 5.0));
  rays = 0.25 + 0.75 * rays * rays * 1.6;
  float hem = exp(-y * 9.0);
  float body = smoothstep(0.0, 0.05, y) * (1.0 - smoothstep(0.12, 0.95, y)) * (0.6 + 0.8 * hem);
  float ends = smoothstep(0.0, 0.16, x) * (1.0 - smoothstep(0.84, 1.0, x));
  float wave = 0.25 + 0.75 * aN(x * 7.0 - uTime * 0.035 + vLayer * 3.0);
  vec3 green = vec3(0.3, 1.0, 0.62);
  vec3 teal = vec3(0.25, 0.8, 0.95);
  vec3 violet = vec3(0.72, 0.42, 1.0);
  vec3 col = mix(green, teal, smoothstep(0.1, 0.45, y));
  col = mix(col, violet, smoothstep(0.4, 0.9, y));
  float a = body * ends * wave * rays * uStrength * (vLayer > 0.5 ? 0.6 : 1.0) * (0.65 + 0.85 * vFold);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`,
  })
  return auroraMat
}

// ---------------------------------------------------------------------------------------------------------
// Smoke and steam

const _o = new THREE.Object3D()
function SmokeColumns({ list }: { list: Smoke[] }) {
  const geo = built('smoke', () => smokeGeometry(list))
  return (
    <instancedMesh
      name="air-smoke"
      args={[geo, smokeMaterial(), list.length]}
      frustumCulled={false}
      renderOrder={2}
      ref={(m) => {
        if (!m) return
        list.forEach((s, i) => {
          _o.position.set(s.x, s.y, s.z)
          _o.updateMatrix()
          m.setMatrixAt(i, _o.matrix)
        })
        m.instanceMatrix.needsUpdate = true
      }}
    />
  )
}

// ---------------------------------------------------------------------------------------------------------

export function SkyLife({ smokes }: { smokes: Smoke[] }) {
  const birds = built('birds', () => {
    const f = flocks()
    return { small: flockGeometry(f.small), eagles: flockGeometry(f.eagles) }
  })
  const clouds = built('clouds', cloudGeometry)
  const aurora = built('aurora', auroraGeometry)
  return (
    <group name="sky-life">
      <mesh name="air-flocks" geometry={birds.small} material={birdMaterial()} frustumCulled={false} />
      <mesh name="air-eagles" geometry={birds.eagles} material={birdMaterial()} frustumCulled={false} />
      <mesh name="air-clouds" geometry={clouds} material={cloudMaterial()} frustumCulled={false} renderOrder={1} />
      <mesh name="air-aurora" geometry={aurora} material={auroraMaterial()} frustumCulled={false} renderOrder={-1} />
      <SmokeColumns list={smokes} />
    </group>
  )
}
