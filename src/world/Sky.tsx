import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Stars } from '@react-three/drei'
import * as THREE from 'three'
import { bindEnvTarget } from './EnvDriver'

/** Where the sun has just set: low over the north-west hills, behind the tree as seen from spawn. */
export const SUN_DIR = new THREE.Vector3(-0.62, 0.16, -0.77).normalize()

// Horizon colour, shared with the scene fog so distant hills melt into the sky.
export const HAZE = '#a9b0e0'
export const FOG_DENSITY = 0.00085

const vert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w; // always at the far plane
}`

// Blue-hour gradient, a warm glow where the sun went down, and streaky painted clouds lit from below.
const frag = /* glsl */ `
uniform float uTime;
uniform vec3 uSun;
uniform vec3 uHaze;
varying vec3 vDir;
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
}
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a*noise(p); p *= 2.07; a *= 0.5; } return v; }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float sunAmt = max(0.0, dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSun.x, 0.0, uSun.z))));
  vec3 zenith  = vec3(0.10, 0.16, 0.36);
  vec3 upper   = vec3(0.2, 0.32, 0.72);
  vec3 col = mix(uHaze, upper, smoothstep(0.0, 0.28, h));
  col = mix(col, zenith, smoothstep(0.25, 0.85, h));
  // warm afterglow hugging the horizon on the sun side
  float glow = pow(sunAmt, 3.0) * (1.0 - smoothstep(0.0, 0.35, h));
  col = mix(col, vec3(1.0, 0.66, 0.46), glow * 0.85);
  col += vec3(1.0, 0.55, 0.35) * pow(sunAmt, 24.0) * (1.0 - smoothstep(-0.02, 0.12, h)) * 0.6;

  // painted cloud streaks: stretched noise in a band above the horizon, cut with soft edges
  vec2 uv = vec2(atan(d.x, d.z) * 3.2, h * 22.0);
  float n = fbm(uv * vec2(1.0, 0.6) + vec2(uTime * 0.004, 0.0));
  float band = smoothstep(0.02, 0.1, h) * (1.0 - smoothstep(0.22, 0.42, h));
  float cloud = smoothstep(0.52, 0.62, n) * band;
  vec3 cloudLit = mix(vec3(0.42, 0.42, 0.66), vec3(1.0, 0.72, 0.62), pow(sunAmt, 2.0));
  vec3 cloudShade = mix(vec3(0.28, 0.3, 0.52), vec3(0.6, 0.42, 0.55), pow(sunAmt, 2.0));
  float underside = smoothstep(0.6, 0.75, n);
  col = mix(col, mix(cloudLit, cloudShade, underside), cloud * 0.85);

  // below the horizon (only seen from high up in map view)
  col = mix(col, uHaze * 0.9, (1.0 - smoothstep(-0.08, 0.0, h)));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`

export function Sky() {
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uSun: { value: SUN_DIR.clone() }, uHaze: { value: new THREE.Color(HAZE) } }),
    [],
  )
  const mat = useRef<THREE.ShaderMaterial>(null)
  const stars = useRef<THREE.Points>(null)
  // the env's `stars` switch (activity/env.ts) shows and hides them
  useEffect(() => {
    bindEnvTarget('stars', stars.current)
    return () => bindEnvTarget('stars', null)
  }, [])
  useFrame((_, dt) => {
    if (mat.current) mat.current.uniforms.uTime.value += dt
  })
  return (
    <group name="sky">
      <mesh scale={900} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[1, 48, 24]} />
        <shaderMaterial ref={mat} vertexShader={vert} fragmentShader={frag} uniforms={uniforms} side={THREE.BackSide} depthWrite={false} fog={false} />
      </mesh>
      {/* the first stars of the evening, high up on the dark side */}
      <Stars ref={stars} radius={2600} depth={80} count={1800} factor={7} saturation={0} fade speed={0.3} />
    </group>
  )
}

let glowTex: THREE.Texture | null = null
export function useGlowTexture() {
  return useMemo(() => {
    if (glowTex) return glowTex
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')!
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.25, 'rgba(255,255,255,0.45)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 128)
    glowTex = new THREE.CanvasTexture(c)
    glowTex.colorSpace = THREE.SRGBColorSpace
    return glowTex
  }, [])
}
