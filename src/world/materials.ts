import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Stone (or any surface) that collects snow on its upward-facing parts, judged in world space. */
export function makeSnowyMaterial(color: string, opts: { roughness?: number; threshold?: number } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: opts.roughness ?? 0.92, flatShading: false })
  const t = opts.threshold ?? 0.55
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      vec3 snowN = inverseTransformDirection(normal, viewMatrix);
      float snowAmt = smoothstep(${t.toFixed(2)}, ${(t + 0.18).toFixed(2)}, snowN.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 1.0), snowAmt);`,
    )
  }
  return m
}

/** Pushes vertices of a geometry around with smooth noise, for rocks and cliffs. */
export function roughen(src: THREE.BufferGeometry, amount: number, freq: number, seed = 0) {
  // weld shared vertices first so the result shades smoothly instead of in flat facets
  const bare = src.clone()
  bare.deleteAttribute('normal')
  bare.deleteAttribute('uv')
  const g = mergeVertices(bare)
  const p = g.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const n =
      Math.sin(v.x * freq + seed) * Math.cos(v.y * freq * 1.3 + seed * 2) * Math.sin(v.z * freq * 0.9 + seed * 3) +
      0.5 * Math.sin(v.x * freq * 2.7 + v.z * freq * 2.1 + seed)
    v.addScaledVector(v.clone().normalize(), n * amount)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}
