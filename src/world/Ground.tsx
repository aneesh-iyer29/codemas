import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { RigidBody, TrimeshCollider, type RapierCollider } from '@react-three/rapier'
import { biomeAt, groundHeight, pathMask, smoothstep } from './shape'
import { CLEARING_RADIUS, PLAY_RADIUS } from '../lib/config'
import { BIOMES } from './sectors/biomes'
import { snow } from './sectors/biomes/util'
import { snowNormal } from './textures'
import { PLAY, SHOT } from '../lib/devflags'
import { railTint } from './rail/route'
import { tagCollider } from '../activity/colliders'
import { type ColliderDef, FixedColliders } from './sectors/scatter'

/** The rail bed's stone (the station track kit's ballast), tinted into the snow under the ring line. */
const BALLAST = new THREE.Color('#6d655c')

const SIZE = 2 * (PLAY_RADIUS + 320)
const SEG = 440
/** The ground is round: past this radius the frontier's far terrain (Details.tsx) takes over. */
export const GROUND_EDGE = PLAY_RADIUS + 320

const cA = new THREE.Color()
const cB = new THREE.Color()
/** Ground colour at (x, z): the sector's biome colour, blended across borders, plain snow in the clearing. */
export function biomeColor(x: number, z: number, out: THREE.Color) {
  const r = Math.hypot(x, z)
  const s = biomeAt(x, z)
  BIOMES[s.a].color(x, z, r, s.off, cA)
  if (s.w > 0) {
    BIOMES[s.b].color(x, z, r, s.offB, cB)
    cA.lerp(cB, s.w)
  }
  snow(x, z, out)
  return out.lerp(cA, smoothstep(CLEARING_RADIUS - 6, CLEARING_RADIUS + 24, r))
}

function buildGround() {
  const g = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG)
  g.rotateX(-Math.PI / 2)
  const pos = g.attributes.position as THREE.BufferAttribute
  const xyz = pos.array as Float32Array
  const colors = new Float32Array(pos.count * 3)
  const trodden = new THREE.Color('#c9c6dc')
  const c = new THREE.Color()
  for (let j = 0; j < xyz.length; j += 3) {
    const x = xyz[j]
    const z = xyz[j + 2]
    const r = Math.hypot(x, z)
    if (r > GROUND_EDGE) {
      // tuck the square's corners away underneath the far terrain
      const k = GROUND_EDGE / r
      xyz[j + 1] = groundHeight(x * k, z * k) - (r - GROUND_EDGE) * 1.5
    } else xyz[j + 1] = groundHeight(x, z)
    biomeColor(x, z, c)
    c.lerp(trodden, pathMask(x, z) * 0.7)
    const rt = railTint(x, z)
    if (rt > 0) c.lerp(BALLAST, rt * 0.55)
    colors[j] = c.r
    colors[j + 1] = c.g
    colors[j + 2] = c.b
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

// The terrain and its collider's arrays, built once a page: the world's loading Suspense renders the ground again on
// every pass (17 to 21 times a load, as measured, while the sectors' chunks came one after another; 6 or 7 since they
// load at once), and building it on each pass took about a fifth of the load's CPU time
let terrainBuilt: { geometry: THREE.BufferGeometry; vertices: Float32Array; indices: Uint32Array } | undefined
function terrain() {
  if (!terrainBuilt) {
    const geometry = buildGround()
    const vertices = new Float32Array(geometry.attributes.position.array as Float32Array)
    const indices = new Uint32Array(geometry.index!.array as Uint32Array)
    terrainBuilt = { geometry, vertices, indices }
  }
  return terrainBuilt
}

/**
 * The drawn terrain and the ring walls. Its trimesh collider is GroundCollider, which World renders last. The ground
 * itself keeps its early place there, so its material is made at the same point in the load as ever and three.js
 * (which sorts opaque things by when their material was made) draws it in the same order as ever against the surfaces
 * laid on it: in far views, whichever of two is drawn second wins their depth ties.
 */
export function Ground() {
  const { geometry } = terrain()
  const material = useMemo(makeSnowMaterial, [])

  // Invisible wall a little past where the hills start, so nobody wanders off the map.
  const walls = useMemo(() => {
    const n = 120
    const r = PLAY_RADIUS + 34
    return Array.from({ length: n }, (_, i): ColliderDef => {
      const a = (i / n) * Math.PI * 2
      return { shape: 'cuboid', args: [1, 40, (2 * Math.PI * (PLAY_RADIUS + 34)) / 120 / 2 + 0.5], position: [Math.cos(a) * r, 20, Math.sin(a) * r], rotation: [0, -a, 0] }
    })
  }, [])

  return (
    <>
      {/* named for the rail surveys (conflicts.ts skips 'ground') */}
      <mesh name="ground" geometry={geometry} material={material} receiveShadow />
      <FixedColliders colliders={walls} />
    </>
  )
}

/**
 * The terrain's trimesh collider, tagged 'ground' (activity/colliders.ts). World renders it last in the overworld: its
 * box covers the whole world, and Rapier's first step took 174 ms with the world's other colliders made after it and
 * 14 ms with them made before.
 */
export function GroundCollider() {
  const { vertices, indices } = terrain()
  const trimesh = useRef<RapierCollider>(null)
  useEffect(() => {
    const h = trimesh.current?.handle
    if (h === undefined) return
    tagCollider(h, 'ground')
    return () => tagCollider(h, '')
  }, [vertices, indices])
  if (SHOT && !PLAY) return null
  return (
    <RigidBody type="fixed" colliders={false}>
      <TrimeshCollider ref={trimesh} args={[vertices, indices]} />
    </RigidBody>
  )
}
