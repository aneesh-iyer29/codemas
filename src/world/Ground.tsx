import { useMemo } from 'react'
import * as THREE from 'three'
import { CuboidCollider, RigidBody, TrimeshCollider } from '@react-three/rapier'
import { groundHeight, pathMask, smoothstep } from './shape'
import { PLAY_RADIUS } from '../lib/config'
import { snowNormal } from './textures'

const SIZE = 860
const SEG = 300

function buildGround() {
  const g = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG)
  g.rotateX(-Math.PI / 2)
  const pos = g.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  const fresh = new THREE.Color('#f6f6fc')
  const trodden = new THREE.Color('#c9c6dc')
  const shade = new THREE.Color('#e4e6f4')
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const y = groundHeight(x, z)
    pos.setY(i, y)
    const r = Math.hypot(x, z)
    c.copy(fresh).lerp(shade, 0.35 + 0.35 * Math.sin(x * 0.05) * Math.cos(z * 0.045))
    c.lerp(trodden, pathMask(x, z) * 0.85)
    c.lerp(new THREE.Color('#eceaf6'), smoothstep(PLAY_RADIUS, PLAY_RADIUS + 80, r) * 0.6)
    colors.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

/** Snow that glints: a few sparse view-dependent sparkles added on top of a standard material. */
function makeSnowMaterial() {
  const normalMap = snowNormal()
  normalMap.repeat.set(70, 70)
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, normalMap, normalScale: new THREE.Vector2(0.55, 0.55) })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;\nfloat h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }')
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

export function Ground() {
  const geometry = useMemo(buildGround, [])
  const material = useMemo(makeSnowMaterial, [])
  const [vertices, indices] = useMemo(() => {
    const v = geometry.attributes.position.array as Float32Array
    const idx = geometry.index!.array as Uint32Array
    return [new Float32Array(v), new Uint32Array(idx)]
  }, [geometry])

  // Invisible wall a little past where the hills start, so nobody wanders off the map.
  const walls = useMemo(() => {
    const n = 48
    const r = PLAY_RADIUS + 34
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2
      return { pos: [Math.cos(a) * r, 20, Math.sin(a) * r] as [number, number, number], rot: [0, -a, 0] as [number, number, number] }
    })
  }, [])

  return (
    <>
      <mesh geometry={geometry} material={material} receiveShadow />
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={[vertices, indices]} />
        {walls.map((w, i) => (
          <CuboidCollider key={i} args={[1, 40, 2 * Math.PI * (PLAY_RADIUS + 34) / 48 / 2 + 0.5]} position={w.pos} rotation={w.rot} />
        ))}
      </RigidBody>
    </>
  )
}
