/**
 * Groomed corduroy: a decal of the ground mesh over every groomed cell of the sector (runs, roads, the Glide home
 * lane, apron, ski-jump out-run, snow park, bunny hill, summit shelf). It uses the ground's own 4 m grid,
 * triangulation, heights, normals, colours and snow normal map, lifted a few centimetres, so its edges are
 * invisible; a shader adds the corduroy lines along the fall line and the groomer's pass seams, fading with distance.
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { snowNormal } from '../../textures'
import { groomedGeometry } from './groomedGeometry'

function makeMaterial() {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0,
    normalMap: snowNormal(),
    normalScale: new THREE.Vector2(0.55, 0.55),
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
  })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 cord;\nvarying vec2 vCord;\nvarying vec3 vWorldPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCord = cord;\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCord;\nvarying vec3 vWorldPos;\nfloat h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float s = vCord.x / 0.62;
          float aa = clamp(1.5 - fwidth(s) * 1.8, 0.0, 1.0);
          float stripe = 0.5 + 0.5 * cos(6.2831853 * s);
          float p = fract(vCord.x / 4.3);
          float seam = 1.0 - smoothstep(0.0, 0.06, p) * smoothstep(1.0, 0.94, p);
          float aa2 = clamp(1.3 - fwidth(vCord.x / 4.3) * 10.0, 0.0, 1.0);
          float k = smoothstep(0.05, 0.6, vCord.y);
          float dark = k * (0.1 * mix(0.45, stripe, aa) + 0.07 * seam * aa2);
          diffuseColor.rgb *= vec3(1.0 - dark * 1.15, 1.0 - dark * 0.9, 1.0 - dark * 0.5);
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 cell = floor(vWorldPos * 6.0);
        float sparkle = step(0.9965, h3(cell));
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float glint = pow(max(0.0, sin(dot(viewDir, vec3(h3(cell+1.0), h3(cell+2.0), h3(cell+3.0)) * 40.0))), 24.0);
        float fade = 1.0 - smoothstep(10.0, 45.0, length(cameraPosition - vWorldPos));
        totalEmissiveRadiance += vec3(0.9, 0.95, 1.0) * sparkle * glint * fade * 2.5;`,
      )
  }
  return m
}

export function Groomed() {
  const geometry = useMemo(groomedGeometry, [])
  const material = useMemo(makeMaterial, [])
  return <mesh name="groomed" geometry={geometry} material={material} receiveShadow />
}
