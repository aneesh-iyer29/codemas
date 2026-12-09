/**
 * Materials of the mill sector's own (shared with its POI, the house at the bottom of the hill): ground decals that
 * sit on the terrain, glossy ice for the river, pond and millrace, soft chimney smoke, twinkling Christmas lights and
 * warm window glass.
 */
import * as THREE from 'three'

let _decal: THREE.MeshStandardMaterial | null = null
/** Vertex-coloured strips laid on the ground (furrows, ruts, trodden tracks), pulled toward the camera so they never fight it. */
export const decalMaterial = () => (_decal ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))

let _fur: THREE.MeshStandardMaterial | null = null
/** The furrows: the decal material, fading out 120-175 m from the camera, where the field colours carry the
 *  patchwork (and the ridges would only shimmer). Faded-out fragments are discarded (alphaTest) rather than blended
 *  in at zero: seen from far off (the map's 1350 m), a sub-pixel strip's lighting can come out NaN, NaN times zero is
 *  still NaN, and the bloom spread that one pixel over the whole screen as a light-grey flash. */
export const furrowMaterial = () => {
  if (_fur) return _fur
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, transparent: true, depthWrite: false, alphaTest: 0.01 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vFurDist;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vFurDist = -mvPosition.z;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFurDist;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.a *= 1.0 - smoothstep(120.0, 175.0, vFurDist);')
  }
  m.customProgramCacheKey = () => 'mill-furrow'
  return (_fur = m)
}

let _ice: THREE.MeshStandardMaterial | null = null
/** Vertex-coloured glossy ice. */
export const iceMaterial = () => (_ice ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }))

let _tw: THREE.MeshBasicMaterial | null = null
/** The shared clock of the twinkling lights (seconds); the POI's frame loop advances it. */
export const twinkleTime = { value: 0 }
/** Christmas-light bulbs: unlit HDR vertex colours (they bloom), each bulb breathing between 60 % and full brightness
 *  on its own phase and speed (`aTw` = [phase, speed]). */
export const twinkleMaterial = () => {
  if (_tw) return _tw
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTwTime = twinkleTime
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aTw;\nuniform float uTwTime;\nvarying float vTw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTw = 0.6 + 0.4 * (0.5 + 0.5 * sin(uTwTime * aTw.y + aTw.x));')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTw;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTw;')
  }
  m.customProgramCacheKey = () => 'mill-twinkle'
  return (_tw = m)
}

let _glass: THREE.MeshBasicMaterial | null = null
/** Warm window glass: a faint additive sheen over an open window, so the lit room still shows through. */
export const glassMaterial = () => (_glass ??= new THREE.MeshBasicMaterial({ color: '#ffb35c', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }))

let _smoke: THREE.MeshLambertMaterial | null = null
/** Chimney smoke: each puff fades in and out by its own `aFade`, and its rim melts away so it reads as a wisp, not a ball. */
export const smokeMaterial = () => {
  if (_smoke) return _smoke
  const m = new THREE.MeshLambertMaterial({ color: '#ebe7e3', transparent: true, opacity: 0.5, depthWrite: false })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFade;\nvarying float vFade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;')
      .replace('#include <opaque_fragment>', 'diffuseColor.a *= vFade * smoothstep(0.1, 0.85, abs(dot(normalize(normal), normalize(vViewPosition))));\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => 'mill-smoke'
  return (_smoke = m)
}

/** Puff geometry with a per-instance fade for `count` puffs. */
export function puffGeometry(count: number) {
  const g = new THREE.IcosahedronGeometry(1, 2)
  g.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(count), 1))
  return g
}

const _o = new THREE.Object3D()
/** Lay out `per` puffs over each chimney at time t (call from the owner's one frame loop), drifting downwind (`wind`: the
 *  drift over a puff's life, in the caller's frame). Hidden (scale 0) when `hide`. */
export function updateSmoke(mesh: THREE.InstancedMesh, sources: readonly (readonly [number, number, number])[], per: number, t: number, hide: (s: number) => boolean, wind: readonly [number, number] = [5, 2]) {
  const fade = mesh.geometry.getAttribute('aFade') as THREE.InstancedBufferAttribute
  const grow = Math.sqrt(9 / per) // fewer puffs per chimney come out a little bigger, so the column stays whole
  for (let s = 0; s < sources.length; s++) {
    const [x, y, z] = sources[s]
    const off = hide(s)
    for (let k = 0; k < per; k++) {
      const age = (t * 0.12 + k / per + s * 0.37) % 1
      _o.position.set(x + age * age * wind[0] + Math.sin(t * 0.5 + k) * 0.25, y + 0.3 + age * 6.5, z + age * age * wind[1])
      _o.scale.set(0.35 + age * 1.1, 0.3 + age * 0.85, 0.35 + age * 1.1).multiplyScalar(off ? 0 : grow)
      _o.rotation.set(0, k * 1.3, 0)
      _o.updateMatrix()
      mesh.setMatrixAt(s * per + k, _o.matrix)
      fade.setX(s * per + k, Math.min(1, age * 8) * (1 - age) ** 1.6)
    }
  }
  mesh.instanceMatrix.needsUpdate = true
  fade.needsUpdate = true
}
