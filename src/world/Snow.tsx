import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { envNow, MAX_SNOW_SHELTERS, shelterState, snowShelters } from '../activity/env'

const BOX = new THREE.Vector3(90, 50, 90)
const MAX = 26000

const vert = /* glsl */ `
uniform float uTime;
uniform vec3 uCenter;
uniform vec3 uBox;
uniform float uPixel;
uniform int uShelters;
uniform vec4 uShelterA[${MAX_SNOW_SHELTERS}];
uniform vec4 uShelterB[${MAX_SNOW_SHELTERS}];
attribute vec4 seed;
varying float vAlpha;
void main() {
  vec3 p = seed.xyz * uBox;
  float speed = 1.6 + seed.w * 1.8;
  p.y -= uTime * speed;
  p.x += sin(uTime * 0.6 + seed.w * 40.0) * 1.2 + uTime * 0.7;
  p.z += cos(uTime * 0.45 + seed.w * 23.0) * 1.0;
  // wrap the flakes in a box that follows the camera
  p = mod(p - uCenter + uBox * 0.5, uBox) + uCenter - uBox * 0.5;
  // no snow inside a shelter (an interior): the flake collapses off screen
  for (int i = 0; i < ${MAX_SNOW_SHELTERS}; i++) {
    if (i >= uShelters) break;
    vec3 d = p - uShelterA[i].xyz;
    float c = uShelterA[i].w, s = uShelterB[i].w;
    vec3 l = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
    if (all(lessThan(abs(l), uShelterB[i].xyz))) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      return;
    }
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  // a flake nearer than the near plane still draws, in front of everything: the map and the landing orbit pull the
  // near plane out past the nearest flakes (CameraDirector), and nothing solid is that close there
  gl_Position.z = max(gl_Position.z, -0.9999 * gl_Position.w);
  float dist = -mv.z;
  float size = (0.06 + seed.w * 0.1);
  float px = min(size * uPixel / dist, 7.0 * uPixel / 1000.0);
  // a flake under 2.5 px is drawn at 2.5 px with its light spread thinner, so it stays a soft dot, never a hard square
  gl_PointSize = max(px, 2.5);
  float cover = min(1.0, (px * px) / 6.25);
  // fade out far away and within about 2 m of the camera
  vAlpha = (1.0 - smoothstep(20.0, 80.0, dist)) * smoothstep(0.5, 2.0, dist) * cover;
}`

const frag = /* glsl */ `
varying float vAlpha;
void main() {
  // a soft round flake: full in the middle, fading to nothing at the sprite's edge
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.0, 1.0, d)) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(1.0), a);
}`

/**
 * Falling snow around the camera. `intensity` 0..1 picks how many flakes are drawn (heavier each day); `scale`
 * thins that count (the low quality tier draws 0.35 of it), and so does the env's `snow` factor (activity/env.ts).
 * Flakes inside a registered snow shelter (`registerSnowShelter`) aren't drawn.
 */
export function Snow({ intensity, scale = 1 }: { intensity: number; scale?: number }) {
  const points = useRef<THREE.Points>(null)
  const shelters = useRef(-1)
  const { geometry, material } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const seeds = new Float32Array(MAX * 4)
    for (let i = 0; i < MAX; i++) seeds.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4)
    g.setAttribute('seed', new THREE.BufferAttribute(seeds, 4))
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3))
    const m = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: {
        uTime: { value: 0 },
        uCenter: { value: new THREE.Vector3() },
        uBox: { value: BOX },
        uPixel: { value: 900 },
        uShelters: { value: 0 },
        uShelterA: { value: Array.from({ length: MAX_SNOW_SHELTERS }, () => new THREE.Vector4()) },
        uShelterB: { value: Array.from({ length: MAX_SNOW_SHELTERS }, () => new THREE.Vector4()) },
      },
      transparent: true,
      depthWrite: false,
    })
    return { geometry: g, material: m }
  }, [])

  useFrame(({ camera, size, gl }, dt) => {
    const u = material.uniforms
    u.uTime.value += dt
    u.uCenter.value.copy(camera.position)
    u.uPixel.value = size.height * gl.getPixelRatio() * 1.1
    if (shelters.current !== shelterState.version) {
      shelters.current = shelterState.version
      let n = 0
      for (const s of snowShelters()) {
        if (n >= MAX_SNOW_SHELTERS) break
        u.uShelterA.value[n].set(s.x, s.y, s.z, Math.cos(s.yaw))
        u.uShelterB.value[n].set(s.hx, s.hy, s.hz, Math.sin(s.yaw))
        n++
      }
      u.uShelters.value = n
    }
    const count = Math.floor(MAX * (0.25 + 0.75 * intensity) * scale * envNow.snow)
    geometry.setDrawRange(0, count)
    if (points.current) points.current.visible = count > 0
  })

  return <points ref={points} name="snow" geometry={geometry} material={material} frustumCulled={false} />
}
