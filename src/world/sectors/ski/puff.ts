/**
 * Materials and motion for the snow-cannon mist and the chimney smoke (the sector's huts and the lodge).
 *
 * The puff material is lit and translucent. Each instance carries its own alpha (an `aAlpha` instanced
 * attribute, which every mesh using the material must have), and the alpha also falls away broadly toward
 * each sphere's silhouette, so a row of overlapping puffs that fade in, swell and fade out reads as one soft
 * plume instead of a string of beads.
 */
import * as THREE from 'three'

export function softPuffMaterial(color: string, opacity: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, transparent: true, opacity, depthWrite: false, roughness: 1 })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aAlpha;\nvarying float vPuffAlpha;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvPuffAlpha = aAlpha;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPuffAlpha;')
      .replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\n\tfloat facing = abs( dot( normal, normalize( vViewPosition ) ) );\n\tgl_FragColor.a *= vPuffAlpha * smoothstep( 0.12, 0.95, facing );',
      )
  }
  m.customProgramCacheKey = () => 'ski-soft-puff-a'
  return m
}

/** A puff geometry with a per-instance alpha attribute for `count` instances (all start invisible). */
export function puffGeometry(count: number) {
  const g = new THREE.IcosahedronGeometry(1, 2)
  const a = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count)), 1)
  a.setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('aAlpha', a)
  return g
}

/** Opaque round flakes for a Points cloud (size in metres, shrinking with distance). */
export function flakeMaterial(color: string, size: number): THREE.PointsMaterial {
  const m = new THREE.PointsMaterial({ color, size, sizeAttenuation: true })
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'void main() {',
      'void main() {\n\tvec2 flakeUv = gl_PointCoord - 0.5;\n\tif ( dot( flakeUv, flakeUv ) > 0.25 ) discard;',
    )
  }
  m.customProgramCacheKey = () => 'ski-round-flake'
  return m
}

/** The one wind that bends every chimney plume in the sector (world x, z; toward 2 o'clock, a little uphill). */
export const WIND = { x: 0.35, z: -0.937 }
/** Puffs per chimney. */
export const SMOKE_PUFFS = 7

const fract = (v: number) => v - Math.floor(v)
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * Writes the SMOKE_PUFFS puffs of one chimney into instances i0… of `m` (matrices) and `alpha`: each puff
 * rises about 8 m over ~9.5 s, swells, leans over downwind (wx, wz in the mesh's own frame) and fades in
 * and out. `seed` varies the chimneys; `hide` collapses them (far away).
 */
export function writeSmoke(m: THREE.InstancedMesh, alpha: Float32Array, i0: number, x: number, y: number, z: number, wx: number, wz: number, t: number, seed: number, hide: boolean, o: THREE.Object3D) {
  for (let k = 0; k < SMOKE_PUFFS; k++) {
    const h1 = fract(Math.sin((seed + k) * 12.9898) * 43758.5453)
    const h2 = fract(Math.sin((seed + k) * 78.233) * 24634.6345)
    const f = fract(t * 0.105 + (k + 0.4 * h1) / SMOKE_PUFFS)
    const rise = 7.8 * Math.pow(f, 0.8)
    const drift = 0.7 * f + 4.4 * f * f
    const wob = Math.sin(t * 0.55 + k * 1.9 + seed) * 0.45 * f
    o.position.set(x + wx * drift - wz * wob, y + 0.2 + rise, z + wz * drift + wx * wob)
    const r = hide ? 0 : (0.72 + 1.95 * f) * (0.8 + 0.4 * h2)
    o.rotation.set(0, h1 * 6.28, 0)
    o.scale.set(r, r * 0.86, r)
    o.updateMatrix()
    m.setMatrixAt(i0 + k, o.matrix)
    alpha[i0 + k] = hide ? 0 : smooth(0, 0.1, f) * (1 - smooth(0.42, 1, f))
  }
}
