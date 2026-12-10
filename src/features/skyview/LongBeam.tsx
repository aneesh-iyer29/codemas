/**
 * The long beam (skyview.md §3.3): the lighthouse's turning beam carried 640 m out over the land, so the gallery and the
 * spyglass watch it sweep the valley. Two open cones from the lens (0.6 m across there, 22 m at the far end) on the
 * shared beam angle, so they turn with the lighthouse's own 30 m cones, which stay: near the lens the two overlap, and
 * read as brightest at the source.
 *
 * Warm, faint and dusty, never a solid cone: alpha 0.10 · (1 − s)^1.6 · |N·V|^1.5 · (0.75 + 0.25 · dust), s running 0 to
 * 1 along the cone and the dust a value noise drifting at 0.4 m/s. It fades within 6 m of the camera, so the eye is
 * never inside a bright apex, and the scene's fog dims it (additive light takes no fog colour). Depth test on, depth
 * write off, render order 10, like the lighthouse's 'air-beam'. One draw, about 480 triangles.
 *
 * Lazy, and mounted by the feature's World only while the player is on the gallery.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { warmPrograms } from '../../activity'
import { beamYaw } from './beam'
import { useTick } from './frame'
import { beamState } from './skyState'
import { LOOKOUT_GEO } from './stations'

const BEAM = { length: 640, r0: 0.6, r1: 22, x0: 1.65, color: '#ffe3a8', alpha: 0.1, radial: 12, rings: 10, fadeInS: 0.6 }

/** Both cones in one open mesh along ±X from just outside the lamp room's glazing (as the 30 m cones start), with s. */
function beamGeometry(): THREE.BufferGeometry {
  const L = BEAM.length
  const one = new THREE.CylinderGeometry(BEAM.r1, BEAM.r0, L, BEAM.radial, BEAM.rings, true)
  one.rotateZ(-Math.PI / 2)
  one.translate(BEAM.x0 + L / 2, 0, 0)
  const two = one.clone().rotateY(Math.PI)
  const g = mergeGeometries([one, two], false)
  one.dispose()
  two.dispose()
  const p = g.attributes.position
  const s = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) s[i] = Math.min(1, Math.max(0, (Math.abs(p.getX(i)) - BEAM.x0) / L))
  g.setAttribute('aS', new THREE.BufferAttribute(s, 1))
  g.computeBoundingSphere()
  return g
}

const vert = /* glsl */ `
attribute float aS;
varying float vS;
varying vec3 vN;
varying vec3 vW;
#include <fog_pars_vertex>
void main() {
  vS = aS;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = mat3(modelMatrix) * normal;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`

const frag = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
uniform float uTime;
uniform float uFade;
varying float vS;
varying vec3 vN;
varying vec3 vW;
#include <fog_pars_fragment>
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), f.x), f.y);
  float b = mix(mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), f.x), f.y);
  return mix(a, b, f.z);
}
void main() {
  vec3 toCam = cameraPosition - vW;
  float dist = length(toCam);
  float nv = abs(dot(normalize(vN), toCam / max(dist, 1e-4)));
  // dust about 11 m across, drifting at 0.4 m/s
  float dust = vnoise(vW * 0.09 + vec3(0.29, 0.1, 0.95) * (uTime * 0.4 * 0.09));
  // (vS can overshoot 1 at a partly covered MSAA sample, and pow of a negative is NaN)
  float a = uAlpha * pow(max(1.0 - vS, 0.0), 1.6) * pow(nv, 1.5) * (0.75 + 0.25 * dust) * smoothstep(2.0, 6.0, dist) * uFade;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    a *= 1.0 - fogFactor;
  #endif
  gl_FragColor = vec4(uColor * a, 1.0);
  #include <colorspace_fragment>
}`

function beamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { uColor: { value: new THREE.Color(BEAM.color) }, uAlpha: { value: BEAM.alpha }, uTime: { value: 0 }, uFade: { value: 0 } },
    ]),
    fog: true,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
}

export default function LongBeam() {
  const geo = useMemo(beamGeometry, [])
  const mat = useMemo(beamMaterial, [])
  const group = useRef<THREE.Group>(null)
  const shownAt = useRef(-1)
  useEffect(
    () => () => {
      geo.dispose()
      mat.dispose()
    },
    [geo, mat],
  )
  // built hidden, shown once its program is warm, then faded in
  useLayoutEffect(() => {
    const g = group.current
    if (!g) return
    beamState.mounted = true
    g.visible = false
    let live = true
    void warmPrograms(g).then(() => {
      if (!live) return
      g.visible = true
      shownAt.current = performance.now()
    })
    return () => {
      live = false
      beamState.mounted = false
    }
  }, [])

  useTick(({ clock }) => {
    const g = group.current
    if (!g || !g.visible) return
    const yaw = beamYaw()
    g.rotation.y = yaw
    beamState.yaw = yaw
    const u = mat.uniforms
    u.uTime.value = clock.elapsedTime
    u.uFade.value = Math.min(1, (performance.now() - shownAt.current) / (BEAM.fadeInS * 1000))
  })

  return (
    <group ref={group} position={LOOKOUT_GEO.lens}>
      <mesh name="skyview-long-beam" geometry={geo} material={mat} renderOrder={10} />
    </group>
  )
}
