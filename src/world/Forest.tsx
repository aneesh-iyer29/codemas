import { sectorOf, sectorOffset } from './sectors/frame'
import { BIOMES } from './sectors/biomes'
import { densityAt } from './sectors/biomes/util'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CylinderCollider, RigidBody } from '@react-three/rapier'
import { CLEARING_RADIUS, clockPos, PLAY_RADIUS, POIS, POI_RING, SPAWN } from '../lib/config'
import { RING_PATH, groundHeight, pathMask, rng } from './shape'
import { makeSnowyMaterial, roughen } from './materials'
import { PINE_UV, pineAtlas } from './textures'

const tmpN = new THREE.Vector3()
const tmpA = new THREE.Vector3()
const tmpB = new THREE.Vector3()

/** Per-triangle colour (from its face normal) and atlas UVs, so snow and needles never smear into each other. */
function finish(src: THREE.BufferGeometry, region: readonly [number, number], color: (faceUp: number, y: number, i: number) => THREE.Color) {
  const g = src.index ? src.toNonIndexed() : src
  const pos = g.attributes.position
  const uv = g.attributes.uv
  const col = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i += 3) {
    tmpA.fromBufferAttribute(pos, i + 1).sub(tmpN.fromBufferAttribute(pos, i))
    tmpB.fromBufferAttribute(pos, i + 2).sub(tmpN)
    const up = tmpA.cross(tmpB).normalize().y
    const c = color(up, pos.getY(i), i / 3)
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3)
  }
  for (let i = 0; i < uv.count; i++) uv.setX(i, region[0] + Math.min(1, Math.max(0, uv.getX(i))) * (region[1] - region[0]))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

/**
 * A snowy pine built branch by branch: a tapering bark trunk, whorls of drooping needle clumps that
 * shorten toward the top, a dark core so you can't see through it, and snow resting on upper faces.
 * About 10 units tall at scale 1.
 */
export function makePineGeometry(seed = 3, far = false) {
  const rand = rng(seed)
  const parts: THREE.BufferGeometry[] = []
  const H = 10
  const white = new THREE.Color('#ffffff')
  const deep = new THREE.Color('#163a33')
  const green = new THREE.Color('#2a5c48')
  const tip = new THREE.Color('#5b8f5e')
  const snow = new THREE.Color('#ffffff')

  const trunk = new THREE.CylinderGeometry(0.1, 0.42, H * 0.9, 7, 3).translate(0, H * 0.45, 0)
  parts.push(finish(trunk, PINE_UV.bark, () => white))
  // root flare
  const flare = new THREE.ConeGeometry(0.75, 0.9, 7, 1, true).translate(0, 0.25, 0)
  parts.push(finish(flare, PINE_UV.bark, () => white))

  const core = new THREE.ConeGeometry(2.5, H * 0.78, 10, 1, true).translate(0, 1.6 + (H * 0.78) / 2, 0)
  parts.push(finish(core, PINE_UV.needles, () => deep))

  const whorls = far ? 4 : 7
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1)
    const y = 1.7 + t * (H - 3.1)
    const len = 3.5 * (1 - t * 0.8) + 0.35
    const n = far ? Math.round(7 - t * 2) : Math.round(10 - t * 4)
    for (let b = 0; b < n; b++) {
      const a = (b / n) * Math.PI * 2 + w * 0.73 + rand() * 0.35
      const r0 = len * 0.42 + 0.2
      // a wide, blunt fan of needles: flattened and only slightly tapered, not a spike
      const br = new THREE.CylinderGeometry(r0 * 0.35, r0, len, far ? 4 : 6, far ? 1 : 2, false).translate(0, len / 2, 0).rotateZ(-Math.PI / 2)
      br.scale(1, 0.34, 1)
      // droop toward the tip, a little more on the lower, heavier branches
      const droop = (0.7 + 0.9 * (1 - t)) * (0.8 + rand() * 0.4)
      const p = br.attributes.position
      for (let k = 0; k < p.count; k++) {
        const s = p.getX(k) / len
        p.setY(k, p.getY(k) - droop * s * s + 0.25 * s)
      }
      br.rotateY(a).translate(0, y + rand() * 0.25, 0)
      const snowy = rand() < 0.85
      parts.push(
        finish(br, PINE_UV.needles, (up, yy, i) => {
          if (snowy && up > 0.45 && (i * 7 + b) % 5 !== 0) return snow
          const local = Math.min(1, Math.max(0, (yy - y + 0.6) / 1.2))
          return green.clone().lerp(tip, local * 0.6 + t * 0.3).lerp(deep, up < -0.3 ? 0.6 : 0)
        }),
      )
    }
  }
  const top = new THREE.ConeGeometry(0.42, 1.5, 6).translate(0, H - 0.3, 0)
  parts.push(finish(top, PINE_UV.needles, (up) => (up > 0.3 ? snow : green)))
  return mergeGeometries(parts)!
}

type Placed = { x: number; z: number; s: number; rot: number }


/** How much of the shared pine forest / boulders the biome under (x, z) wants there (0..1). */
function biomeDensity(kind: 'pines' | 'rocks', x: number, z: number) {
  const hour = sectorOf(x, z)
  return densityAt(BIOMES[hour][kind], x, z, Math.hypot(x, z), sectorOffset(hour, x, z))
}

function placeTrees(): Placed[] {
  const rand = rng(1225)
  const out: Placed[] = []
  const pois = POIS.map((p) => ({ xz: clockPos(p.hour, p.id === 'rushmore' ? POI_RING + 18 : POI_RING), clear: p.id === 'rushmore' ? 70 : 64 }))
  const blocked = (x: number, z: number, r: number) => {
    const d = Math.hypot(x, z)
    if (d < CLEARING_RADIUS) return true
    for (const { xz, clear } of pois) if (Math.hypot(x - xz[0], z - xz[1]) < clear) return true
    if (Math.hypot(x - SPAWN.x, z - (SPAWN.z - 10)) < 70) return true
    // keep the spokes and the ring path clear
    const a = Math.atan2(x, -z)
    const step = Math.PI / 6
    if (d < POI_RING && Math.abs(Math.sin(a - Math.round(a / step) * step) * d) < 6) return true
    if (Math.abs(d - RING_PATH) < 6) return true
    // keep the view from spawn to the tree open
    if (z > 0 && z < SPAWN.z && Math.abs(x) < 10 + z * 0.12) return true
    for (const t of out) if (Math.hypot(t.x - x, t.z - z) < r) return true
    return false
  }
  // dense forest ring around the play area, thinning into the hills
  for (let i = 0; i < 40000 && out.length < 2800; i++) {
    const a = rand() * Math.PI * 2
    const d = CLEARING_RADIUS + 20 + Math.pow(rand(), 0.7) * (PLAY_RADIUS + 260 - CLEARING_RADIUS)
    const x = Math.cos(a) * d
    const z = Math.sin(a) * d
    const s = 0.9 + rand() * 1.1 + (d > PLAY_RADIUS ? 0.5 : 0)
    if (rand() > biomeDensity('pines', x, z)) continue
    if (!blocked(x, z, 3.2 * s)) out.push({ x, z, s, rot: rand() * Math.PI * 2 })
  }
  // scattered groves inside the ring
  // small groves of 3-8 trees between the spokes, leaving open snowfields
  const outer = out.length
  for (let g = 0; g < 1200 && out.length < outer + 380; g++) {
    const a = rand() * Math.PI * 2
    const d = CLEARING_RADIUS + 14 + rand() * (POI_RING - CLEARING_RADIUS - 10)
    const cx = Math.cos(a) * d
    const cz = Math.sin(a) * d
    const n = 3 + Math.floor(rand() * 6)
    for (let k = 0; k < n * 3 && n > 0; k++) {
      const x = cx + (rand() - 0.5) * 18
      const z = cz + (rand() - 0.5) * 18
      const s = 0.7 + rand() * 0.8
      if (rand() > biomeDensity('pines', x, z)) continue
      if (!blocked(x, z, 4.5 * s)) out.push({ x, z, s, rot: rand() * Math.PI * 2 })
    }
  }
  return out
}

const col = new THREE.Color()
function PineGroup({ trees, seed, far = false }: { trees: Placed[]; seed: number; far?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => makePineGeometry(seed, far), [seed, far])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    trees.forEach((t, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.rot)
      m.compose(new THREE.Vector3(t.x, groundHeight(t.x, t.z) - 0.2, t.z), q, new THREE.Vector3(t.s, t.s * (0.9 + (i % 5) * 0.06), t.s))
      ref.current!.setMatrixAt(i, m)
      const tint = BIOMES[sectorOf(t.x, t.z)].pineTint
      ref.current!.setColorAt(i, col.set(tint ?? '#ffffff'))
    })
    ref.current!.instanceMatrix.needsUpdate = true
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true
    ref.current!.computeBoundingSphere()
  }, [trees])
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, trees.length]} castShadow receiveShadow name="pines">
      <meshStandardMaterial vertexColors map={pineAtlas()} roughness={0.92} />
    </instancedMesh>
  )
}

/** Snow-capped boulders scattered over the open ground, a few big ones and many small. */
function Rocks() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => {
    const g = roughen(new THREE.IcosahedronGeometry(1, 2), 0.22, 1.7, 4)
    g.scale(1, 0.62, 1)
    g.computeVertexNormals()
    return g
  }, [])
  const material = useMemo(() => makeSnowyMaterial('#7f8296', { threshold: 0.5 }), [])
  const rocks = useMemo(() => {
    const rand = rng(808)
    const out: { x: number; z: number; s: number; rot: number }[] = []
    for (let i = 0; i < 9000 && out.length < 700; i++) {
      const a = rand() * Math.PI * 2
      const d = CLEARING_RADIUS + 6 + rand() * (PLAY_RADIUS - CLEARING_RADIUS)
      const x = Math.cos(a) * d
      const z = Math.sin(a) * d
      if (pathMask(x, z) > 0.05) continue
      if (rand() > biomeDensity('rocks', x, z)) continue
      if (POIS.some((p) => { const [px, pz] = clockPos(p.hour); return Math.hypot(x - px, z - pz) < 64 })) continue
      if (Math.hypot(x - SPAWN.x, z - (SPAWN.z - 12)) < 64) continue
      if (z > 0 && z < SPAWN.z && Math.abs(x) < 12 + z * 0.12) continue
      const big = rand() < 0.12
      out.push({ x, z, s: big ? 1.8 + rand() * 1.6 : 0.35 + rand() * 0.8, rot: rand() * Math.PI * 2 })
    }
    return out
  }, [])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    rocks.forEach((r, i) => {
      q.setFromEuler(new THREE.Euler(0.15 * Math.sin(i), r.rot, 0.12 * Math.cos(i * 3)))
      m.compose(new THREE.Vector3(r.x, groundHeight(r.x, r.z) - r.s * 0.18, r.z), q, new THREE.Vector3(r.s * (1 + (i % 3) * 0.15), r.s, r.s))
      ref.current!.setMatrixAt(i, m)
    })
    ref.current!.instanceMatrix.needsUpdate = true
    ref.current!.computeBoundingSphere()
  }, [rocks])
  return (
    <>
      <instancedMesh ref={ref} args={[geometry, material, rocks.length]} castShadow receiveShadow name="rocks" />
      <RigidBody type="fixed" colliders={false}>
        {rocks.filter((r) => r.s > 1.2).map((r, i) => (
          <CylinderCollider key={i} args={[r.s * 0.5, r.s * 0.9]} position={[r.x, groundHeight(r.x, r.z) + r.s * 0.3, r.z]} />
        ))}
      </RigidBody>
    </>
  )
}

export function Forest() {
  const trees = useMemo(placeTrees, [])
  // full detail where people can walk; a lighter model for the forest out on the hills
  const groups = useMemo(() => {
    const near = trees.filter((t) => Math.hypot(t.x, t.z) < PLAY_RADIUS + 10)
    const far = trees.filter((t) => Math.hypot(t.x, t.z) >= PLAY_RADIUS + 10)
    return [near.filter((_, i) => i % 2 === 0), near.filter((_, i) => i % 2 === 1), far]
  }, [trees])
  const colliders = trees.filter((t) => Math.hypot(t.x, t.z) < PLAY_RADIUS + 20)

  return (
    <group name="forest">
      <PineGroup trees={groups[0]} seed={3} />
      <PineGroup trees={groups[1]} seed={11} />
      <PineGroup trees={groups[2]} seed={5} far />
      <Rocks />
      <RigidBody type="fixed" colliders={false}>
        {colliders.map((t, i) => (
          <CylinderCollider key={i} args={[3, 0.6 * t.s]} position={[t.x, groundHeight(t.x, t.z) + 3, t.z]} />
        ))}
      </RigidBody>
    </group>
  )
}
