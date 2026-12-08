import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { rng } from './shape'

/**
 * Two rings of far-off peaks. Haze fades the farther ring almost into the sky, which gives the layered,
 * painted-backdrop depth of an open-world landscape.
 */
function makeRange(seed: number, radius: number, count: number, height: [number, number]) {
  const rand = rng(seed)
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rand() * 0.12
    const h = height[0] + rand() * (height[1] - height[0])
    const w = h * (1.1 + rand() * 0.9)
    const g = new THREE.ConeGeometry(w, h, 24, 10)
    const p = g.attributes.position
    const v = new THREE.Vector3()
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k)
      const ang = Math.atan2(v.z, v.x)
      const t = (v.y + h / 2) / h // 0 base .. 1 peak
      // ridges and gullies running down from the summit
      const ridge = Math.sin(ang * (5 + i % 4) + i) * 0.12 + Math.sin(ang * 13 + i * 2) * 0.05
      const s = 1 + ridge * (1 - t) + (rand() - 0.5) * 0.04
      v.x *= s
      v.z *= s
      v.y += Math.sin(ang * 3 + i) * h * 0.04 * (1 - t)
      p.setXYZ(k, v.x, v.y, v.z)
    }
    g.computeVertexNormals()
    g.translate(Math.cos(a) * radius, h / 2 - 6, Math.sin(a) * radius)
    g.deleteAttribute('uv')
    parts.push(g)
  }
  return mergeGeometries(parts)!
}

function snowyRock() {
  const m = new THREE.MeshStandardMaterial({ color: '#7d7f99', roughness: 1 })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec3 wn = inverseTransformDirection(normal, viewMatrix);
        // snow on everything that faces up, plus all of the high slopes
        float snow = smoothstep(0.35, 0.6, wn.y + smoothstep(60.0, 150.0, vWPos.y) * 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.94, 0.95, 1.0), snow);`,
      )
  }
  return m
}

export function Mountains() {
  const near = useMemo(() => makeRange(4, 1080, 44, [180, 320]), [])
  const far = useMemo(() => makeRange(8, 1700, 52, [360, 600]), [])
  const mat = useMemo(snowyRock, [])
  return (
    <group>
      <mesh geometry={near} material={mat} receiveShadow />
      <mesh geometry={far} material={mat} />
    </group>
  )
}
