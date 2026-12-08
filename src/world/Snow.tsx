import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const BOX = new THREE.Vector3(90, 50, 90)
const MAX = 26000

const vert = /* glsl */ `
uniform float uTime;
uniform vec3 uCenter;
uniform vec3 uBox;
uniform float uPixel;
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
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = (0.06 + seed.w * 0.1);
  gl_PointSize = min(size * uPixel / -mv.z, 7.0 * uPixel / 1000.0);
  vAlpha = (1.0 - smoothstep(20.0, 80.0, -mv.z)) * smoothstep(1.0, 4.0, -mv.z);
}`

const frag = /* glsl */ `
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float a = (1.0 - smoothstep(0.1, 0.5, d)) * vAlpha * 0.9;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(1.0), a);
}`

/**
 * Falling snow around the camera. `intensity` 0..1 picks how many flakes are drawn (heavier each day); `scale`
 * thins that count (the low quality tier draws 0.35 of it).
 */
export function Snow({ intensity, scale = 1 }: { intensity: number; scale?: number }) {
  const { geometry, material } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const seeds = new Float32Array(MAX * 4)
    for (let i = 0; i < MAX; i++) seeds.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4)
    g.setAttribute('seed', new THREE.BufferAttribute(seeds, 4))
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3))
    const m = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uBox: { value: BOX }, uPixel: { value: 900 } },
      transparent: true,
      depthWrite: false,
    })
    return { geometry: g, material: m }
  }, [])

  useFrame(({ camera, size, gl }, dt) => {
    material.uniforms.uTime.value += dt
    material.uniforms.uCenter.value.copy(camera.position)
    material.uniforms.uPixel.value = size.height * gl.getPixelRatio() * 1.1
    geometry.setDrawRange(0, Math.floor(MAX * (0.25 + 0.75 * intensity) * scale))
  })

  return <points geometry={geometry} material={material} frustumCulled={false} />
}
