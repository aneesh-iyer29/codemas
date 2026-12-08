/**
 * GPU bits the far sky's shaders share (SkyLife.tsx draws them): the value-noise GLSL and the fog uniforms of
 * the cloud and smoke shaders, and the smoke columns' instanced geometry and material, which the landmarks'
 * train steam (FarLandmarks.tsx) uses too. Kept out of SkyLife.tsx so that file only exports components.
 */
import * as THREE from 'three'
import { TIME } from './clock'
import type { Smoke } from './build-landmarks'

/** 2D value noise and 4-octave fbm (fNoise in [0, 1]). */
export const SKY_NOISE_GLSL = /* glsl */ `
float fHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float fNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), u.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fFbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * fNoise(p); p *= 2.03; a *= 0.5; } return v; }
`

/** Fog uniforms for a ShaderMaterial with fog: true (three fills them from the scene's fog each frame). */
export function fogUniforms() {
  return { fogColor: { value: new THREE.Color() }, fogDensity: { value: 0.00085 }, fogNear: { value: 1 }, fogFar: { value: 2000 } }
}

/** A column of smoke per instance: the instance matrix places its foot, aSmoke = (width, height, speed, seed). */
export function smokeGeometry(list: Smoke[]) {
  const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  const a = new Float32Array(list.length * 4)
  const t = new Float32Array(list.length * 2)
  list.forEach((s, i) => {
    a.set([s.w, s.h, s.speed, s.seed], i * 4)
    t.set([s.dark, s.warm ?? 0], i * 2)
  })
  g.setAttribute('aSmoke', new THREE.InstancedBufferAttribute(a, 4))
  g.setAttribute('aTone', new THREE.InstancedBufferAttribute(t, 2))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000)
  return g
}

let smokeMat: THREE.ShaderMaterial | null = null
export function smokeMaterial() {
  if (smokeMat) return smokeMat
  smokeMat = new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, ...fogUniforms() },
    transparent: true,
    depthWrite: false,
    fog: true,
    vertexShader: /* glsl */ `
uniform float uTime;
attribute vec4 aSmoke;
attribute vec2 aTone;
varying vec2 vUv;
varying vec2 vTone;
varying vec2 vMove;
varying float vAspect;
varying float vDepth;
void main() {
  vec3 C = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 toCam = cameraPosition - C;
  vec3 d = normalize(vec3(toCam.x, 0.0, toCam.z) + 1e-5);
  vec3 right = vec3(d.z, 0.0, -d.x);
  float y = position.y;
  float widen = 0.3 + 0.7 * y;
  vec3 wind = vec3(0.82, 0.0, 0.4) * aSmoke.y * 0.3 * y * y;
  vec3 p = C + right * position.x * aSmoke.x * widen + vec3(0.0, y * aSmoke.y, 0.0) + wind;
  vUv = vec2(position.x + 0.5, y);
  vTone = aTone;
  vMove = vec2(uTime * aSmoke.z * 0.3, aSmoke.w);
  vAspect = aSmoke.y / aSmoke.x;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `
uniform vec3 fogColor;
uniform float fogDensity;
varying vec2 vUv;
varying vec2 vTone;
varying vec2 vMove;
varying float vAspect;
varying float vDepth;
${SKY_NOISE_GLSL}
void main() {
  vec2 uv = vUv;
  // a billowing column: noise measured in column widths, scrolling upward, inside a widening body
  float widen = 0.3 + 0.7 * uv.y;
  float t = vMove.x;
  vec2 p = vec2((uv.x - 0.5) * widen, uv.y * vAspect);
  p.x += 0.12 * sin(p.y * 0.7 - t * 0.6 + vMove.y * 3.0) * uv.y;
  float n = fFbm(vec2(p.x * 2.4, p.y * 1.25 - t) + vMove.y * 7.31);
  float n2 = fFbm(vec2(p.x * 4.8, p.y * 2.5 - t * 1.6) + vMove.y * 3.1 + 5.0);
  float edge = abs(p.x / widen) * 2.0;
  float body = 1.0 - smoothstep(0.3 + 0.4 * n, 1.0, edge);
  float a = body * smoothstep(0.36, 0.7, n * 0.8 + n2 * 0.45);
  a *= smoothstep(0.0, 0.035, uv.y) * (1.0 - smoothstep(0.45 + 0.3 * n, 1.0, uv.y));
  float lit = smoothstep(0.4, 0.8, n2);
  vec3 c = mix(vec3(0.95, 0.95, 0.99), vec3(0.36, 0.34, 0.4), vTone.x);
  c *= 0.84 + 0.2 * lit;
  c = mix(c, vec3(1.0, 0.48, 0.24), vTone.y * (1.0 - smoothstep(0.0, 0.22, uv.y)) * 0.9);
  float f = 1.0 - exp(-fogDensity * fogDensity * 0.6 * vDepth * vDepth);
  c = mix(c, fogColor, f * 0.9);
  gl_FragColor = vec4(c, min(1.0, a) * 0.8);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  })
  return smokeMat
}
