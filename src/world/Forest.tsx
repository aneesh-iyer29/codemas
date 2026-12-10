import { sectorOf, sectorOffset } from './sectors/frame'
import { BIOMES } from './sectors/biomes'
import { densityAt } from './sectors/biomes/util'
import { type ColliderDef, FixedColliders } from './sectors/scatter'
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CLEARING_RADIUS, clockPos, PLAY_RADIUS, POIS, POI_RING, SPAWN } from '../lib/config'
import { RING_PATH, groundHeight, pathMask, rng } from './shape'
import { makeSnowyMaterial, roughen } from './materials'
import { PINE_UV, pineAtlas } from './textures'
import { SHADOW_FOCUS, SHADOW_REACH } from './sunFocus'
import { loadQuality } from '../lib/quality'
import { railBlocked, trackCoords } from './rail/route'
import { envNow } from '../activity/env'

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

  const trunk = far ? new THREE.CylinderGeometry(0.1, 0.42, H * 0.9, 5, 1, true) : new THREE.CylinderGeometry(0.1, 0.42, H * 0.9, 7, 3)
  parts.push(finish(trunk.translate(0, H * 0.45, 0), PINE_UV.bark, () => white))
  // root flare
  if (!far) parts.push(finish(new THREE.ConeGeometry(0.75, 0.9, 7, 1, true).translate(0, 0.25, 0), PINE_UV.bark, () => white))

  const core = new THREE.ConeGeometry(2.5, H * 0.78, far ? 8 : 10, 1, true).translate(0, 1.6 + (H * 0.78) / 2, 0)
  parts.push(finish(core, PINE_UV.needles, () => deep))

  // the lighter model keeps nearly as many branches (so the dark core stays covered), each a flat four-sided blade
  const whorls = far ? 6 : 7
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1)
    const y = 1.7 + t * (H - 3.1)
    const len = 3.5 * (1 - t * 0.8) + 0.35
    const n = far ? Math.round(9 - t * 4) : Math.round(10 - t * 4)
    for (let b = 0; b < n; b++) {
      const a = (b / n) * Math.PI * 2 + w * 0.73 + rand() * 0.35
      const r0 = len * 0.42 + 0.2
      // a wide, blunt fan of needles: flattened and only slightly tapered, not a spike
      const br = new THREE.CylinderGeometry(r0 * 0.35, r0, len, far ? 4 : 6, far ? 1 : 2, far).translate(0, len / 2, 0).rotateZ(-Math.PI / 2)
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
  const top = new THREE.ConeGeometry(0.42, 1.5, far ? 5 : 6, 1, far).translate(0, H - 0.3, 0)
  parts.push(finish(top, PINE_UV.needles, (up) => (up > 0.3 ? snow : green)))
  return mergeGeometries(parts)!
}

/**
 * A pine for the far hills and the view from the air, about 130 triangles: four whorls, each a snow-laden cone with a
 * star-shaped rim (branch ends and the gaps between them) over a band of green tips, around a dark core, so that
 * from a few hundred metres it reads like the full tree, from the side and from above.
 */
export function makeFarPineGeometry(seed = 7) {
  const rand = rng(seed)
  const white = new THREE.Color('#ffffff')
  const deep = new THREE.Color('#163a33')
  const green = new THREE.Color('#2a5c48')
  const tip = new THREE.Color('#5b8f5e')
  const parts = [
    finish(new THREE.CylinderGeometry(0.14, 0.42, 3.2, 5, 1, true).translate(0, 1.6, 0), PINE_UV.bark, () => white),
    finish(new THREE.ConeGeometry(1.9, 7.6, 6, 1, true).translate(0, 1.7 + 3.8, 0), PINE_UV.needles, () => deep),
  ]
  const SEG = 10
  // [radius, height of the snowy top, base of it]
  const whorls = [[3.9, 2.7, 2.0], [3.1, 2.5, 4.0], [2.3, 2.3, 5.9], [1.4, 2.3, 7.7]] as const
  whorls.forEach(([r, h, y], w) => {
    const turn = rand() * Math.PI * 2
    const star = (g: THREE.BufferGeometry) => {
      const p = g.attributes.position
      for (let k = 0; k < p.count; k++) {
        const a = Math.atan2(p.getZ(k), p.getX(k))
        const f = Math.round(a / ((Math.PI * 2) / SEG)) % 2 ? 0.72 : 1 + (rand() - 0.5) * 0.12
        p.setXYZ(k, p.getX(k) * f, p.getY(k), p.getZ(k) * f)
      }
      return g.rotateY(turn)
    }
    const top = star(new THREE.ConeGeometry(r, h, SEG, 1, true)).translate(0, y + h / 2, 0)
    parts.push(finish(top, PINE_UV.needles, (_up, _y, i) => ((i * 3 + w) % 7 < 2 ? tip : white)))
    const hang = star(new THREE.CylinderGeometry(r * 0.94, r * 0.98, 0.75, SEG, 1, true)).translate(0, y - 0.33, 0)
    parts.push(finish(hang, PINE_UV.needles, (_up, _y, i) => (i % 3 === 0 ? tip : green)))
  })
  return mergeGeometries(parts)!
}

/** `i` is the order it was drawn in: its size variation, turn and model variant follow it, so dropping others moves nothing. */
type Placed = { x: number; z: number; s: number; rot: number; i: number }


/** How much of the shared pine forest / boulders the biome under (x, z) wants there (0..1). */
function biomeDensity(kind: 'pines' | 'rocks', x: number, z: number) {
  const hour = sectorOf(x, z)
  return densityAt(BIOMES[hour][kind], x, z, Math.hypot(x, z), sectorOffset(hour, x, z))
}

function placeTrees(): Placed[] {
  const rand = rng(1225)
  const out: Placed[] = []
  // placed trees by 9 m cell (no spacing radius is larger), so the spacing check only looks next door
  const CELL = 9
  const grid = new Map<number, Placed[]>()
  const cellOf = (cx: number, cz: number) => (cx + 1000) * 4096 + cz + 1000
  const place = (p: Omit<Placed, 'i'>) => {
    const t = { ...p, i: out.length }
    out.push(t)
    const k = cellOf(Math.floor(t.x / CELL), Math.floor(t.z / CELL))
    const list = grid.get(k)
    if (list) list.push(t)
    else grid.set(k, [t])
  }
  const crowded = (x: number, z: number, r: number) => {
    const cx = Math.floor(x / CELL)
    const cz = Math.floor(z / CELL)
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cz - 1; j <= cz + 1; j++) {
        const list = grid.get(cellOf(i, j))
        if (list) for (const t of list) if (Math.hypot(t.x - x, t.z - z) < r) return true
      }
    return false
  }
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
    return crowded(x, z, r)
  }
  // dense forest ring around the play area, thinning into the hills
  for (let i = 0; i < 40000 && out.length < 2800; i++) {
    const a = rand() * Math.PI * 2
    const d = CLEARING_RADIUS + 20 + Math.pow(rand(), 0.7) * (PLAY_RADIUS + 260 - CLEARING_RADIUS)
    const x = Math.cos(a) * d
    const z = Math.sin(a) * d
    const s = 0.9 + rand() * 1.1 + (d > PLAY_RADIUS ? 0.5 : 0)
    if (rand() > biomeDensity('pines', x, z)) continue
    if (!blocked(x, z, 3.2 * s)) place({ x, z, s, rot: rand() * Math.PI * 2 })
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
      if (!blocked(x, z, 4.5 * s)) place({ x, z, s, rot: rand() * Math.PI * 2 })
    }
  }
  return out.filter(keepPine)
}

/**
 * The rail corridor and a biome's pineVeto rule pines out after every draw is made, so the stream, the spacing and every
 * other pine's place, size, turn and model stay exactly as they were (addendum 3). The pad is FEATURES' 1.5 + (s − 1),
 * widened for big pines so the lowest whorl (3.85·s from the trunk) stays 0.3 m clear of a 2.7 m coach.
 */
function keepPine(t: Placed) {
  if (railBlocked(t.x, t.z, Math.max(1.5 + Math.max(0, t.s - 1), 3.85 * t.s - 2.85))) return false
  const veto = BIOMES[sectorOf(t.x, t.z)].pineVeto
  return !veto?.(t.x, t.z, Math.hypot(t.x, t.z))
}

export type Level = {
  /** Model variants, alternated by instance index. */
  geometries: THREE.BufferGeometry[]
  /** Used up to this distance from the camera (m); the last level takes everything beyond. */
  until: number
  shadow: boolean
}

/** Metres either side of a level's distance before an instance switches, so trees on the line don't flicker. */
const HYSTERESIS = 8
/** dev: ?lod=N draws every instance at that level, for comparing the models from the same spot */
const FORCE_LOD = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('lod') ?? NaN) : NaN
const _pv = new THREE.Matrix4()
const _frustum = new THREE.Frustum()

/**
 * Many copies of a few models, drawn only where they matter. Whenever the camera moves, every instance is tested
 * against the view (with a margin for the frame of lag), given a level of detail by its distance, and packed into
 * one InstancedMesh per level and variant. Instances within SHADOW_REACH of the sun's shadow focus are kept at the
 * first level even out of view, so the shadows they throw into the view stay put.
 * With `envLod`, the env's forestLod (activity/env.ts) overrides the first level's distance (`near`), the second's
 * (`mid`, when there are three or more) and the shadow-focus radius (`shadowReach`).
 */
export function CulledInstances({ name, matrices, spheres, colors, index, material, levels, envLod = false }: {
  name: string
  /** 16 floats per instance */
  matrices: Float32Array
  /** world bounding sphere per instance: x, y, z, radius */
  spheres: Float32Array
  /** linear r, g, b per instance */
  colors?: Float32Array
  /** per instance, the number its model variant follows (default: its own index) */
  index?: Uint32Array
  material: THREE.Material
  levels: Level[]
  envLod?: boolean
}) {
  const n = spheres.length / 4
  const { meshes, base } = useMemo(() => {
    const meshes: THREE.InstancedMesh[] = []
    const base: number[] = []
    for (const l of levels) {
      base.push(meshes.length)
      for (const g of l.geometries) {
        const m = new THREE.InstancedMesh(g, material, n)
        m.name = name
        m.frustumCulled = false
        m.castShadow = l.shadow
        m.receiveShadow = l.shadow
        m.count = 0
        m.visible = false
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        if (colors) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)
        meshes.push(m)
      }
    }
    return { meshes, base }
  }, [levels, material, n, name, colors])
  useEffect(() => () => meshes.forEach((m) => m.dispose()), [meshes])
  // dev surveys (rail/conflicts.ts) read every instance, not just the ones packed for the current camera: the first
  // mesh carries the full list and the near models, the others are marked to skip
  useEffect(() => {
    meshes.forEach((m, i) => {
      m.userData.survey = i === 0 ? { matrices, count: n, index, geometries: levels[0].geometries } : null
      m.userData.surveySkip = i > 0
    })
  }, [meshes, matrices, n, index, levels])
  const state = useMemo(
    () => ({ lod: new Uint8Array(n).fill(255), counts: new Int32Array(meshes.length), key: new Float64Array(34), dirty: true, env: null as typeof envNow.forestLod, until: new Float64Array(levels.length), reach: SHADOW_REACH }),
    [n, meshes, levels],
  )
  useEffect(() => {
    state.dirty = true
  }, [matrices, state])

  useFrame(({ camera }) => {
    camera.updateMatrixWorld()
    const we = camera.matrixWorld.elements
    const pe = camera.projectionMatrix.elements
    const key = state.key
    let same = !state.dirty
    for (let k = 0; k < 16; k++) {
      if (key[k] !== we[k] || key[16 + k] !== pe[k]) same = false
      key[k] = we[k]
      key[16 + k] = pe[k]
    }
    if (key[32] !== SHADOW_FOCUS.x || key[33] !== SHADOW_FOCUS.z) same = false
    key[32] = SHADOW_FOCUS.x
    key[33] = SHADOW_FOCUS.z
    const env = envLod ? envNow.forestLod : null
    if (state.env !== env || state.dirty) {
      state.env = env
      same = false
      for (let k = 0; k < levels.length; k++) state.until[k] = levels[k].until
      if (env?.near !== undefined) state.until[0] = env.near
      if (env?.mid !== undefined && levels.length > 2) state.until[1] = env.mid
      state.reach = env?.shadowReach ?? SHADOW_REACH
    }
    if (same) return
    state.dirty = false

    _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const P = _frustum.setFromProjectionMatrix(_pv).planes
    const cx = we[12], cy = we[13], cz = we[14]
    const fx = SHADOW_FOCUS.x, fz = SHADOW_FOCUS.z
    const reach2 = state.reach * state.reach
    const { lod, counts, until } = state
    counts.fill(0)
    const last = levels.length - 1
    for (let i = 0; i < n; i++) {
      const j = i * 4
      const x = spheres[j], y = spheres[j + 1], z = spheres[j + 2], r = spheres[j + 3]
      const dx = x - cx, dy = y - cy, dz = z - cz
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
      const sx = x - fx, sz = z - fz
      let li = 0
      if (sx * sx + sz * sz > reach2) {
        const margin = -(r + 3 + d * 0.12)
        let seen = true
        for (let k = 0; k < 6; k++) {
          const p = P[k]
          if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < margin) {
            seen = false
            break
          }
        }
        if (!seen) {
          lod[i] = 255
          continue
        }
        const prev = lod[i]
        while (li < last && d > until[li] + (prev <= li ? HYSTERESIS : -HYSTERESIS)) li++
      }
      if (FORCE_LOD >= 0) li = Math.min(FORCE_LOD, last)
      lod[i] = li
      const mi = base[li] + ((index ? index[i] : i) % levels[li].geometries.length)
      const mesh = meshes[mi]
      const c = counts[mi]++
      const dst = mesh.instanceMatrix.array as Float32Array
      const o = c * 16, s = i * 16
      for (let k = 0; k < 16; k++) dst[o + k] = matrices[s + k]
      if (colors) {
        const cd = mesh.instanceColor!.array as Float32Array
        cd[c * 3] = colors[i * 3]
        cd[c * 3 + 1] = colors[i * 3 + 1]
        cd[c * 3 + 2] = colors[i * 3 + 2]
      }
    }
    for (let k = 0; k < meshes.length; k++) {
      const m = meshes[k], c = counts[k]
      m.count = c
      m.visible = c > 0
      m.instanceMatrix.clearUpdateRanges()
      m.instanceMatrix.addUpdateRange(0, c * 16)
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) {
        m.instanceColor.clearUpdateRanges()
        m.instanceColor.addUpdateRange(0, c * 3)
        m.instanceColor.needsUpdate = true
      }
    }
  })

  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  )
}

/** Full pines (with shadows) this close to the camera (60 on the low quality tier), ... */
const PINE_NEAR = loadQuality() === 'low' ? 60 : 140
/** ... the lighter pine out to here (still casting shadows, which reach a long way in the low sun), the far one beyond. */
const PINE_MID = 340
/** Full boulders this close, a coarser one beyond. */
const ROCK_NEAR = 120

const _col = new THREE.Color()
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _tc = { s: 0, d: 0 }
const UP = new THREE.Vector3(0, 1, 0)

/** Matrices, world bounding spheres and biome tints of the placed trees. */
function pineInstances(trees: Placed[], bound: THREE.Sphere) {
  const n = trees.length
  const matrices = new Float32Array(n * 16)
  const spheres = new Float32Array(n * 4)
  const colors = new Float32Array(n * 3)
  const index = new Uint32Array(n)
  trees.forEach((t, i) => {
    index[i] = t.i
    const sy = t.s * (0.9 + (t.i % 5) * 0.06)
    const y = groundHeight(t.x, t.z) - 0.2
    _m.compose(_p.set(t.x, y, t.z), _q.setFromAxisAngle(UP, t.rot), _s.set(t.s, sy, t.s)).toArray(matrices, i * 16)
    spheres.set([t.x, y + bound.center.y * sy, t.z, bound.radius * Math.max(t.s, sy)], i * 4)
    _col.set(BIOMES[sectorOf(t.x, t.z)].pineTint ?? '#ffffff')
    colors.set([_col.r, _col.g, _col.b], i * 3)
  })
  return { matrices, spheres, colors, index }
}

/** Snow-capped boulders scattered over the open ground, a few big ones and many small. */
/** @internal The shared boulders, exported for tests. */
export function placeRocks(): Placed[] {
  const rand = rng(808)
  const out: Placed[] = []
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
    out.push({ x, z, s: big ? 1.8 + rand() * 1.6 : 0.35 + rand() * 0.8, rot: rand() * Math.PI * 2, i: out.length })
  }
  // the rail corridor and the biome's veto, after every draw (as for the pines)
  return out.filter((r) => !railBlocked(r.x, r.z, 1.5 + Math.max(0, r.s - 1)) && !BIOMES[sectorOf(r.x, r.z)].pineVeto?.(r.x, r.z, Math.hypot(r.x, r.z)))
}

function rockGeometry(detail: number) {
  const g = roughen(new THREE.IcosahedronGeometry(1, detail), 0.22, 1.7, 4)
  g.scale(1, 0.62, 1)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

function rockInstances(rocks: Placed[], bound: THREE.Sphere) {
  const matrices = new Float32Array(rocks.length * 16)
  const spheres = new Float32Array(rocks.length * 4)
  rocks.forEach((r, i) => {
    const y = groundHeight(r.x, r.z) - r.s * 0.18
    const sx = r.s * (1 + (r.i % 3) * 0.15)
    _q.setFromEuler(_e.set(0.15 * Math.sin(r.i), r.rot, 0.12 * Math.cos(r.i * 3)))
    _m.compose(_p.set(r.x, y, r.z), _q, _s.set(sx, r.s, r.s)).toArray(matrices, i * 16)
    spheres.set([r.x, y, r.z, bound.radius * sx], i * 4)
  })
  return { matrices, spheres }
}

export function Forest() {
  const trees = useMemo(placeTrees, [])
  const rocks = useMemo(placeRocks, [])
  const pines = useMemo(() => {
    const near = [makePineGeometry(3), makePineGeometry(11)]
    near[0].computeBoundingSphere()
    const levels: Level[] = [
      { geometries: near, until: PINE_NEAR, shadow: true },
      { geometries: [makePineGeometry(5, true)], until: PINE_MID, shadow: true },
      { geometries: [makeFarPineGeometry()], until: Infinity, shadow: false },
    ]
    return { levels, radius: near[0].boundingSphere!.radius, ...pineInstances(trees, near[0].boundingSphere!) }
  }, [trees])
  const boulders = useMemo(() => {
    const near = rockGeometry(2)
    const levels: Level[] = [
      { geometries: [near], until: ROCK_NEAR, shadow: true },
      { geometries: [rockGeometry(1)], until: Infinity, shadow: false },
    ]
    return { levels, radius: near.boundingSphere!.radius, ...rockInstances(rocks, near.boundingSphere!) }
  }, [rocks])
  const pineMaterial = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, map: pineAtlas(), roughness: 0.92 }), [])
  const rockMaterial = useMemo(() => makeSnowyMaterial('#7f8296', { threshold: 0.5 }), [])
  useEffect(
    () => () => {
      for (const l of [...pines.levels, ...boulders.levels]) l.geometries.forEach((g) => g.dispose())
      pineMaterial.dispose()
      rockMaterial.dispose()
    },
    [pines, boulders, pineMaterial, rockMaterial],
  )
  // the dev census maps every tree and rock, not just the ones drawn from where the camera happens to be
  const userData = useMemo(
    () => ({
      placements(each: (x: number, z: number, radius: number, name: string) => void) {
        for (const t of trees) each(t.x, t.z, pines.radius * t.s, 'pines')
        for (const r of rocks) each(r.x, r.z, boulders.radius * r.s, 'rocks')
      },
    }),
    [trees, rocks, pines, boulders],
  )
  // Rocks from s 0.9 (0.4 m tall and up) collide as the convex hull of the drawn rock (its near level), so the collider
  // neither stands proud of the rock nor leaves it hollow; you walk up any face of 52° or less and over the top.
  // A rock with any point in the rail's keep-out or within 6 m of its centreline (the band of rail/conflicts.ts) gets none.
  const rockHulls = useMemo(() => {
    const pos = boulders.levels[0].geometries[0].attributes.position
    return rocks.flatMap((r, i) => {
      if (r.s < 0.9) return []
      const y = groundHeight(r.x, r.z)
      _m.fromArray(boulders.matrices, i * 16)
      const points = new Float32Array(pos.count * 3)
      for (let k = 0; k < pos.count; k++) {
        _p.fromBufferAttribute(pos, k).applyMatrix4(_m)
        trackCoords(_p.x, _p.z, _tc)
        if (Math.abs(_tc.d) < 6 || railBlocked(_p.x, _p.z)) return []
        points.set([_p.x - r.x, _p.y - y, _p.z - r.z], k * 3)
      }
      return [{ points, position: [r.x, y, r.z] as [number, number, number] }]
    })
  }, [rocks, boulders])
  // one fixed body: a trunk for every pine a player can reach (the wall stands at r 594), then the rock hulls
  const colliders = useMemo(
    () => [
      ...trees.filter((t) => Math.hypot(t.x, t.z) < PLAY_RADIUS + 36).map((t): ColliderDef => ({ shape: 'cylinder', args: [3, 0.6 * t.s], position: [t.x, groundHeight(t.x, t.z) + 3, t.z] })),
      ...rockHulls.map((h): ColliderDef => ({ shape: 'convexHull', args: [h.points], position: h.position })),
    ],
    [trees, rockHulls],
  )

  return (
    <group name="forest" userData={userData}>
      <CulledInstances name="pines" material={pineMaterial} levels={pines.levels} matrices={pines.matrices} spheres={pines.spheres} colors={pines.colors} index={pines.index} envLod />
      <CulledInstances name="rocks" material={rockMaterial} levels={boulders.levels} matrices={boulders.matrices} spheres={boulders.spheres} envLod />
      <FixedColliders colliders={colliders} />
    </group>
  )
}
