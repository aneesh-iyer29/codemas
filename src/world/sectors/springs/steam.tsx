/**
 * Steam: a fixed pool of soft camera-facing puffs (one instanced draw call, shader-animated). Big plumes stay
 * on their sources (geyser, volcano, far vents); the rest of the puffs are handed out to whichever small
 * sources (pools, vents, mud pots) are nearest the camera, so the steam is always thick where you are.
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { type AnimSet, useAnim } from './anim'
import { SPRING_TIME } from './kit'

/** Shared puffs go to sources within this many metres of the camera (a source's `w` stretches it). */
const NEAR = 260

/**
 * `n`: puffs for this source (plumes: default `per`; shared sources: default `perSource`); `w`: nearness weight.
 * `extra`: puffs a shared source keeps in reserve, in their own slots at the end of the pool; `mul`, set at runtime,
 * grows them in as the source's puffs × `mul` passes n, n + 1… (the geyser steams × 1.5 before a burst). Reserved slots
 * never move, so steaming harder reassigns no other puff.
 */
export type SteamSource = { x: number; y: number; z: number; size: number; rise: number; speed?: number; n?: number; w?: number; mul?: number; extra?: number }

const vert = /* glsl */ `
uniform float uTime;
attribute vec4 aSeed;   // phase, speed (cycles/s), size (m), rise (m)
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec3 src = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  float p = fract(uTime * aSeed.y + aSeed.x);
  float size = aSeed.z * (0.35 + 0.95 * sqrt(p));
  vec3 c = src;
  c.y += aSeed.w * p;
  c.x += sin(uTime * 0.31 + aSeed.x * 17.0) * 0.35 * p * aSeed.z + p * aSeed.w * 0.22;
  c.z += cos(uTime * 0.27 + aSeed.x * 11.0) * 0.35 * p * aSeed.z + p * aSeed.w * 0.12;
  vec4 mvPosition = modelViewMatrix * vec4(c, 1.0);
  // puffs stretch upward as they rise, so they read as wisps rather than discs
  mvPosition.xy += position.xy * size * vec2(1.0, 1.15 + 0.85 * p);
  gl_Position = projectionMatrix * mvPosition;
  vSeed = aSeed.x * 37.0;
  // fade in, thin out as they rise, and never fill the screen when the camera walks through one
  vAlpha = smoothstep(0.0, 0.16, p) * (1.0 - smoothstep(0.45, 1.0, p)) * (aSeed.z > 0.01 ? 1.0 : 0.0) * smoothstep(1.2, 5.0, -mvPosition.z);
  #include <fog_vertex>
}`

const frag = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
varying float vAlpha;
varying float vSeed;
#include <fog_pars_fragment>
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec2 q = vUv - 0.5;
  // a soft blob whose edge is torn by noise (each puff its own patch of noise, drifting upward)
  vec2 nq = q * 3.2 + vec2(vSeed, vSeed * 0.7 - uTime * 0.25);
  float n = vn(nq) * 0.62 + vn(nq * 2.3 + 5.1) * 0.38;
  float d = length(q * vec2(1.0, 0.92)) * 2.0 + (n - 0.5) * 0.7;
  float a = smoothstep(1.0, 0.2, d) * (0.7 + 0.3 * n);
  gl_FragColor = vec4(uColor, a * vAlpha * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

let _mat: THREE.ShaderMaterial | null = null
export function steamMaterial() {
  if (_mat) return _mat
  _mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uColor: { value: new THREE.Color('#f3f1ee') }, uOpacity: { value: 0.8 } }]),
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true,
    depthWrite: false,
    fog: true,
  })
  _mat.uniforms.uTime = SPRING_TIME
  return _mat
}

const _m = new THREE.Matrix4()

/**
 * `plumes`: big fixed plumes (each gets its `n` or `per` puffs). `sources`: small sources sharing `dynamic`
 * puffs (`n` or `perSource` each), handed to the nearest ones every half second; a source's `w` > 1 makes
 * it count as nearer. Total puffs = the plumes' puffs + dynamic.
 */
export function Steam({
  anims,
  plumes,
  sources,
  dynamic,
  per = 3,
  perSource = 2,
  name = 'air-steam',
}: {
  anims: AnimSet
  plumes: SteamSource[]
  sources: SteamSource[]
  dynamic: number
  per?: number
  perSource?: number
  name?: string
}) {
  const fixedN = plumes.reduce((n, p) => n + (p.n ?? per), 0)
  const total = fixedN + dynamic
  // the reserve: each source's extra puffs, last in the pool, fixed for the life of the mesh
  const extras = useMemo(() => {
    const out: { s: SteamSource; i: number; j: number; k: number; z: number }[] = []
    let k = total
    sources.forEach((src, i) => {
      for (let j = 0; j < (src.extra ?? 0) && k > fixedN; j++) out.push({ s: src, i, j, k: --k, z: 0 })
    })
    return out
  }, [sources, total, fixedN])
  const shared = total - extras.length
  const mesh = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1)
    const seed = new Float32Array(total * 4)
    const im = new THREE.InstancedMesh(g, steamMaterial(), total)
    im.frustumCulled = false
    im.name = name
    let k = 0
    plumes.forEach((p, i) => {
      const n = p.n ?? per
      for (let j = 0; j < n; j++, k++) {
        _m.makeTranslation(p.x, p.y, p.z)
        im.setMatrixAt(k, _m)
        seed.set([(j / n + i * 0.137) % 1, p.speed ?? 0.085, p.size, p.rise], k * 4)
      }
    })
    for (; k < total; k++) {
      _m.makeTranslation(0, -999, 0)
      im.setMatrixAt(k, _m)
      seed.set([(k * 0.618) % 1, 0.2, 0, 1], k * 4)
    }
    // reserved puffs sit on their source from the start, hidden (size 0) until it steams harder, half a cycle out of
    // step with its base puffs
    for (const e of extras) {
      const src = e.s
      const n = src.n ?? perSource
      const a = ((e.j + 0.5) / n) * Math.PI * 2 + e.i
      _m.makeTranslation(src.x + Math.cos(a) * src.size * 0.14, src.y, src.z + Math.sin(a) * src.size * 0.14)
      im.setMatrixAt(e.k, _m)
      seed.set([((e.j + 0.5) / n + e.i * 0.371) % 1, src.speed ?? 0.16, 0, src.rise], e.k * 4)
      e.z = 0
    }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
    im.instanceMatrix.needsUpdate = true
    return im
  }, [plumes, per, total, name, extras, perSource])

  const state = useMemo(() => ({ next: 0, order: new Int32Array(sources.length), dist: new Float32Array(sources.length) }), [sources])
  /** Each frame: a reserved puff's size follows its source's `mul` (0 while it rests or is out of reach). */
  const growExtras = useMemo(
    () => (cam: THREE.Vector3) => {
      const seed = mesh.geometry.attributes.aSeed as THREE.InstancedBufferAttribute
      let dirty = false
      for (const e of extras) {
        const src = e.s
        const n = src.n ?? perSource
        const near = (src.x - cam.x) ** 2 + (src.z - cam.z) ** 2 + ((src.y - cam.y) * 0.5) ** 2 <= (NEAR * (src.w ?? 1)) ** 2
        const w = near ? Math.min(1, Math.max(0, n * ((src.mul ?? 1) - 1) - e.j)) : 0
        const z = src.size * w
        if (Math.abs(z - e.z) < 0.01 * src.size && !(z === 0 && e.z !== 0)) continue
        e.z = z
        seed.setZ(e.k, z)
        dirty = true
      }
      if (dirty) seed.needsUpdate = true
    },
    [mesh, extras, perSource],
  )
  useAnim(
    anims,
    useMemo(
      () => (t: number, _dt: number, cam: THREE.Vector3) => {
        if (extras.length) growExtras(cam)
        if (!dynamic || !sources.length || t < state.next) return
        state.next = t + 0.5
        const { order, dist } = state
        for (let i = 0; i < sources.length; i++) {
          const s = sources[i]
          dist[i] = ((s.x - cam.x) ** 2 + (s.z - cam.z) ** 2 + ((s.y - cam.y) * 0.5) ** 2) / (s.w ?? 1) ** 2
          order[i] = i
        }
        order.sort((a, b) => dist[a] - dist[b])
        const seed = mesh.geometry.attributes.aSeed as THREE.InstancedBufferAttribute
        let k = fixedN
        for (let n = 0; n < sources.length && k < shared; n++) {
          const s = sources[order[n]]
          if (dist[order[n]] > NEAR * NEAR) break
          const per = s.n ?? perSource
          for (let j = 0; j < per && k < shared; j++, k++) {
            const a = (j / per) * Math.PI * 2 + order[n]
            _m.makeTranslation(s.x + Math.cos(a) * s.size * 0.14, s.y, s.z + Math.sin(a) * s.size * 0.14)
            mesh.setMatrixAt(k, _m)
            seed.setXYZW(k, (j / per + order[n] * 0.371) % 1, s.speed ?? 0.16, s.size, s.rise)
          }
        }
        for (; k < shared; k++) seed.setZ(k, 0)
        mesh.instanceMatrix.needsUpdate = true
        seed.needsUpdate = true
      },
      [dynamic, sources, state, mesh, fixedN, shared, perSource, extras, growExtras],
    ),
  )
  return <primitive object={mesh} />
}
