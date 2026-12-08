/**
 * Materials the Lantern Woods share with the Cozy Library POI (one program each, built at first use).
 */
import * as THREE from 'three'

let _canopy: THREE.MeshStandardMaterial | null = null

/**
 * Leafy crowns: vertex-coloured, with snow only on the flattest tops and only in world-space patches, so the
 * green still reads from above.
 */
export function canopyMaterial() {
  if (_canopy) return _canopy
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vLwW;\n' + s.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      vec4 lwW = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        lwW = instanceMatrix * lwW;
      #endif
      vLwW = (modelMatrix * lwW).xyz;`,
    )
    s.fragmentShader = 'varying vec3 vLwW;\n' + s.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      vec3 lwN = inverseTransformDirection(normal, viewMatrix);
      float lwP = sin(vLwW.x * 0.8 + sin(vLwW.z * 0.6) * 1.7) * sin(vLwW.z * 0.75 + sin(vLwW.y * 0.8 + vLwW.x * 0.3) * 1.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.87, 0.92, 0.98), smoothstep(0.78, 0.94, lwN.y) * smoothstep(0.05, 0.45, lwP));`,
    )
  }
  m.customProgramCacheKey = () => 'lw-canopy-snow'
  return (_canopy = m)
}
