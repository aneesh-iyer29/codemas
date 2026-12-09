/**
 * The springs sector (7 o'clock): the Volcanic Springs Valley, everything in the wedge around the POI, in
 * world coordinates. The plan lives in springs/layout.ts; this file draws it: the merged water and travertine
 * of every pool, the flagstone path, the landmarks (geyser, terrace cascade, arched bridge and gateway,
 * shrine, bathhouse, gazebo, basalt causeway, volcano lake), each prop family as one instanced draw, the
 * vignettes, the critters, the steam and one set of static colliders. One animation loop for all of it.
 */
import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { railBlocked } from '../rail/route'
import { groundHeight } from '../shape'
import { uvToXZ, VOLC } from './biomes/springs'
import { glowMaterial, groundStrip, InstancedProps, type Item, PropInstances, propMaterialBare, type Shape, StaticColliders } from './scatter'
import { makeAnimSet, runAnims } from './springs/anim'
import { Air, airColumns, airGeometry, massifGlowGeometry } from './springs/air'
import { Critters } from './springs/critters'
import {
  bambooFenceProp,
  bambooProp,
  basaltBevelGeo,
  basaltCapGeo,
  basinProp,
  cairnProp,
  sinterProp,
  jizoProp,
  rockMaterial,
  spoutProp,
  umbrellaProp,
  woodpileProp,
  benchProp,
  boardwalkProp,
  duneGrassProp,
  fenceProp,
  fernProp,
  graniteGeo,
  lanternProp,
  lavaGeo,
  mapleProp,
  mergeAll,
  mossProp,
  mudPotProp,
  obsidianProp,
  snagProp,
  paveMaterial,
  railProp,
  reedsProp,
  signFace,
  signMaterial,
  signProp,
  SPRING_TIME,
  stepStoneProp,
  toriiProp,
  towelRackProp,
  ventProp,
  warmMaterial,
  washKitProp,
  waterMaterial,
} from './springs/kit'
import { bathhouseColliders, bathhouseProp, BRIDGE_HALF, bridgeColliders, bridgeProp, closedProp, eggsProp, footbathProp, gazeboProp, Geyser, Landmark, localBox, localToWorld, PICNIC_STEAMER, type Place, picnicProp, shrineProp } from './springs/landmarks'
import { layout } from './springs/layout'
import { poiPlumesWorld, poiSteamWorld } from './springs/poi'
import { basinWater, buildPools, faceUp, tint } from './springs/pools'
import { ribbon } from './springs/ribbon'
import { Steam, type SteamSource } from './springs/steam'

let _softDecal: THREE.Material | null = null
/** Ground stains with feathered (vertex-alpha) edges. */
const softDecalMaterial = () =>
  (_softDecal ??= new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))

export const HOUR = 7

const _e = new THREE.Euler()
const _q = new THREE.Quaternion()
/** Euler angles (three's default XYZ order, as Item uses) for: pitch about the prop's own X, roll about its own Z, then yaw. */
function orient(yaw: number, pitch = 0, roll = 0) {
  _e.set(pitch, yaw, roll, 'YXZ')
  _q.setFromEuler(_e)
  _e.setFromQuaternion(_q, 'XYZ')
  return { rx: _e.x, ry: _e.y, rz: _e.z }
}

const col = new THREE.Color()
const hex = (h: string) => col.set(h).clone()

function build() {
  const L = layout()

  // ---- water and travertine ---------------------------------------------------------------------------------
  const allPools = [...L.terraces, ...L.pools]
  const { water, rims } = buildPools(allPools, L.spills)
  // the hot stream: a deep teal channel with pale turquoise shallows at its banks
  const deep = new THREE.Color('#1d8796'), shallow = new THREE.Color('#62d0cd'), sc = new THREE.Color()
  const stream = ribbon(L.stream, {
    step: 2,
    lift: 0.5,
    across: [-1, -0.55, 0, 0.55, 1],
    width: (_f, i) => 3.6 + 0.35 * Math.sin(i * 0.7),
    color: (_f, a, i) => {
      sc.copy(deep).lerp(shallow, Math.min(1, Math.abs(a) * 1.15 + 0.08 * Math.sin(i * 1.3)))
      return [sc.r, sc.g, sc.b]
    },
  })
  const pond = basinWater(L.pond.x, L.pond.z, L.pond.y, 11, '#1a7f8f', '#68c9c4')
  const lake = basinWater(L.lake.x, L.lake.z, VOLC.lakeY, 12.5, '#147284', '#64c6c2')
  const spill = tint(faceUp(groundStrip(L.spill.slice(1), 1.9, { lift: 0.1, step: 2 })), (_x, _z, i) => hex(i % 6 < 3 ? '#5fd0cf' : '#3fb8c0'))
  const ventPool = basinWater(L.geyser.x, L.geyser.z, L.geyser.y + 0.32, 3.2, '#1b8fa0', '#9fe3df', 24)
  const waterGeo = mergeAll([water!, stream, pond, lake, spill, ventPool])

  // ---- the geyser's runoff mats: wet ochre stains near the vent turning rust further out, their edges feathered
  // and wavering (so they read as stains on the sinter, not tape) --------------------------------------------------
  const ochre = new THREE.Color('#dcbf8f'), rust = new THREE.Color('#c07a4a'), mc = new THREE.Color()
  const matsGeo = mergeAll(
    L.mats.map((line, k) =>
      ribbon(line, {
        step: 0.8,
        lift: 0.05,
        across: [-1, -0.45, 0, 0.45, 1],
        width: (f, i) => (1.0 + (k % 3) * 0.3) * (0.25 + 0.75 * Math.min(1, f * 4) * (1 - f * f)) * (0.8 + 0.35 * Math.sin(i * 1.7 + k)),
        color: (f, a, i) => {
          mc.copy(ochre).lerp(rust, Math.min(1, f * 1.25 + 0.1 * Math.sin(i * 2.3)))
          const edge = Math.abs(a) > 0.9 ? 0 : Math.abs(a) > 0.3 ? 0.55 + 0.25 * Math.sin(i * 2.9 + a * 4) : 0.9
          return [mc.r, mc.g, mc.b, edge * (1 - 0.6 * f * f)]
        },
      }),
    ),
  )

  // ---- the flagstone path from the clearing to the POI ------------------------------------------------------
  const pathPts: [number, number][] = []
  // (it stops short of the POI's own lane decal at u ~288, so the two never overlap)
  for (let u = 105; u <= 285; u += 5) pathPts.push(uvToXZ(u, 0))
  const pave = faceUp(groundStrip(pathPts, 4.2, { lift: 0.06, step: 2.5 }))
  {
    const uv = pave.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.2, uv.getY(i) * (180 / 3.5))
  }

  // ---- sign faces (one mesh for all) ------------------------------------------------------------------------
  const faces = mergeGeometries(
    L.signs.map((s) => signFace(s.cell, s.x + Math.sin(s.ry!) * 0.04, s.y + 1.3, s.z + Math.cos(s.ry!) * 0.04, s.ry!)),
    false,
  )!

  // ---- items that need orienting on slopes -----------------------------------------------------------------
  const boardwalks: Item[] = L.boardwalks.map((s) => ({ x: s.x, y: s.y, z: s.z, sz: s.len / 3, ...orient(s.ry, -s.pitch) }))
  const fences: Item[] = L.fences.map((s) => ({ x: s.x, y: s.y, z: s.z, sx: s.len / 3, ...orient(s.ry - Math.PI / 2, 0, s.pitch) }))
  const screens: Item[] = L.screens.map((s) => ({ x: s.x, y: s.y, z: s.z, sx: s.len / 3, ...orient(s.ry - Math.PI / 2, 0, s.pitch) }))
  const rails: Item[] = L.fence.map((f) => {
    const c = Math.cos(f.ry!), sn = Math.sin(f.ry!)
    const ga = groundHeight(f.x - 1.45 * c, f.z + 1.45 * sn), gb = groundHeight(f.x + 1.45 * c, f.z - 1.45 * sn)
    return { x: f.x, y: (ga + gb) / 2 - 0.06, z: f.z, ...orient(f.ry!, 0, Math.atan2(gb - ga, 2.9)) }
  })

  // ---- rocks split by size: big ones stay drawn from afar and cast shadows ----------------------------------
  const lavaBig = L.lava.filter((it) => (it.s ?? 1) > 1.3)
  const lavaSmall = L.lava.filter((it) => (it.s ?? 1) <= 1.3)

  // ---- the bridge sits on its banks -------------------------------------------------------------------------
  const bridge: Place = { ...L.bridge }
  {
    const a = localToWorld(bridge, 0, 0, -BRIDGE_HALF), b = localToWorld(bridge, 0, 0, BRIDGE_HALF)
    bridge.y = Math.max(groundHeight(a[0], a[2]), groundHeight(b[0], b[2])) - 0.3
  }

  // ---- steam: the picnic pot and the bathhouse's pool join the small sources ---------------------------------
  const pot = localToWorld(L.picnic, PICNIC_STEAMER[0], PICNIC_STEAMER[1], PICNIC_STEAMER[2])
  const bathPool = L.bathPool
  const sources: SteamSource[] = [
    ...L.sources,
    { x: pot[0], y: pot[1], z: pot[2], size: 1.1, rise: 3.2, speed: 0.22, w: 1.3 },
    { x: bathPool.x, y: bathPool.y + 0.2, z: bathPool.z, size: 3, rise: 4.5 },
    ...poiSteamWorld(),
  ]

  // ---- colliders ----------------------------------------------------------------------------------------------
  const shapes: Shape[] = []
  const cylAt = (x: number, y: number, z: number, r: number, h: number) => shapes.push({ kind: 'cyl', x, y: y + h / 2, z, r, hh: h / 2 })
  for (const t of L.torii) {
    const s = t.s ?? 1
    for (const side of [-1, 1]) {
      const p = localToWorld({ x: t.x, y: t.y, z: t.z, ry: t.ry! }, side * 3.3 * s, 0, 0)
      cylAt(p[0], t.y - 0.3, p[2], 0.34 * s, 6 * s + 0.3)
    }
  }
  for (const l of L.lanterns) cylAt(l.x, l.y - 0.2, l.z, 0.42, 2.1)
  for (const m of [...L.maples, ...L.maples2]) cylAt(m.x, m.y - 0.2, m.z, 0.34 * (m.s ?? 1), 3.2)
  // bamboo: one cylinder round each little grove of clumps (a grove is one obstacle, not a slalom)
  {
    const all = L.bamboo.flat()
    const used = new Uint8Array(all.length)
    for (let i = 0; i < all.length; i++) {
      if (used[i]) continue
      used[i] = 1
      const group = [all[i]]
      for (let j = i + 1; j < all.length; j++) if (!used[j] && Math.hypot(all[j].x - all[i].x, all[j].z - all[i].z) < 3.4) (used[j] = 1), group.push(all[j])
      let cx = 0, cz = 0, y = Infinity
      for (const b of group) (cx += b.x / group.length), (cz += b.z / group.length), (y = Math.min(y, b.y))
      let r = 0
      for (const b of group) r = Math.max(r, Math.hypot(b.x - cx, b.z - cz) + 0.8 * (b.s ?? 1))
      cylAt(cx, y - 0.2, cz, Math.min(r, 3.8), 5)
    }
  }
  for (const o of L.outcropShapes) cylAt(o.x, o.y0, o.z, o.r, o.y1 - o.y0)
  shapes.push(...L.outcropDrums)
  // the rest only where a player can reach: inside the play radius and out of the rail's keep-out
  const reachable = (x: number, z: number, r: number) => Math.hypot(x, z) < 594 && !railBlocked(x, z, r)
  // lava and granite boulders from scale 1 (whichever side of the drawn split at 1.3); under half a metre they are
  // steps. Balls kept to the drawn rock (it is rough and flattened: a ball inside the mesh would be small, and a drum
  // sticks out), never out of the ground round it, scored against the rock along level rays from all round it
  const ray = new THREE.Ray(), hit = new THREE.Vector3(), ta = new THREE.Vector3(), tb = new THREE.Vector3(), tc = new THREE.Vector3()
  const rockBalls = (geo: THREE.BufferGeometry, it: Item) => {
    const s = it.s ?? 1, sx = it.sx ?? s, sy = it.sy ?? s, sz = it.sz ?? s, W = Math.max(sx, sz)
    if (s < 1 || !reachable(it.x, it.z, W)) return
    const m = new THREE.Matrix4().compose(ta.set(it.x, it.y, it.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)), tb.set(sx, sy, sz))
    const pos = geo.attributes.position, idx = geo.index
    const n = idx ? idx.count : pos.count
    const tri = new Float32Array(n * 3) // the triangles' corners in world space
    let top = -Infinity
    for (let i = 0; i < n; i++) {
      ta.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(m)
      tri[i * 3] = ta.x
      tri[i * 3 + 1] = ta.y
      tri[i * 3 + 2] = ta.z
      top = Math.max(top, ta.y)
    }
    if (top - groundHeight(it.x, it.z) < 0.5) return
    // the distance along a ray to the rock (Infinity if it misses), level ones tested only against triangles that
    // span their height
    const cast = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) => {
      ray.origin.set(ox, oy, oz)
      ray.direction.set(dx, dy, dz)
      let D = Infinity
      for (let i = 0; i < n * 3; i += 9) {
        if (dy === 0 && ((tri[i + 1] < oy && tri[i + 4] < oy && tri[i + 7] < oy) || (tri[i + 1] > oy && tri[i + 4] > oy && tri[i + 7] > oy))) continue
        if (ray.intersectTriangle(ta.set(tri[i], tri[i + 1], tri[i + 2]), tb.set(tri[i + 3], tri[i + 4], tri[i + 5]), tc.set(tri[i + 6], tri[i + 7], tri[i + 8]), false, hit)) D = Math.min(D, hit.distanceTo(ray.origin))
      }
      return D
    }
    // level rays (origin, direction, distance to the rock): from 12 sides with five lateral offsets, 0.4, 1 and 1.6 m
    // over the ground where they start and at the rock's edge, and from 16 sides at 0.4 and 1 m over the ground under
    // points round its foot (a foot on a slope)
    const T0 = 1.6 * W + 1
    const R: number[] = []
    for (let k = 0; k < 12; k++) {
      const dx = Math.cos((k * Math.PI) / 6), dz = Math.sin((k * Math.PI) / 6)
      for (const f of [-0.6, -0.3, 0, 0.3, 0.6]) {
        const ox = it.x - dx * T0 - dz * f * W, oz = it.z - dz * T0 + dx * f * W
        for (const gy of [groundHeight(ox, oz), groundHeight(it.x - dx * 1.2 * W - dz * f * W, it.z - dz * 1.2 * W + dx * f * W)]) for (const h of [0.4, 1, 1.6]) R.push(ox, gy + h, oz, dx, dz, cast(ox, gy + h, oz, dx, 0, dz))
      }
    }
    for (let k = 0; k < 16; k++) {
      const dx = Math.cos((k * Math.PI) / 8), dz = Math.sin((k * Math.PI) / 8)
      for (const f of [0.6, 0.8, 1, 1.2, 1.4]) for (const h of [0.4, 1]) {
        const y = groundHeight(it.x - dx * f * W, it.z - dz * f * W) + h
        R.push(it.x - dx * T0, y, it.z - dz * T0, dx, dz, cast(it.x - dx * T0, y, it.z - dz * T0, dx, 0, dz))
      }
    }
    // the ground round it, which no ball may come out of
    const G: number[] = []
    for (const f of [1.3, 1.7]) for (let k = 0; k < 16; k++) {
      const gx = it.x + f * W * Math.cos((k * Math.PI) / 8), gz = it.z + f * W * Math.sin((k * Math.PI) / 8)
      G.push(gx, groundHeight(gx, gz) + 0.1, gz)
    }
    // what a ray scores with a ball first met at t: 1 if it meets ball and rock within 0.4 m of each other or misses
    // both, 0 if it meets the rock 0.4 m before any ball, and no ball may be met 0.2 m before the rock or without it
    const score = (D: number, t: number) => (t === Infinity ? (D === Infinity ? 1 : 0) : D === Infinity ? -1e4 : t - D > 0.4 ? 0 : t - D < -0.2 ? -1e4 : 1)
    const nR = R.length / 6, cur = new Float64Array(nR).fill(Infinity), tNew = new Float64Array(nR)
    // a ball on the axis and then, along a long axis (local x) of 2 m or more, one halfway to each end, each set by
    // trial: the most it adds to the rays' score, its top 0.1 m under the drawn top above it and too steep at its foot
    // to walk up on
    const c = Math.cos(it.ry ?? 0), sn = Math.sin(it.ry ?? 0)
    for (const e of [0, 0.5, -0.5]) {
      if (e && sx < 2) continue
      const bx = it.x + e * sx * c, bz = it.z - e * sx * sn
      const S = top + 1 - cast(bx, top + 1, bz, 0, -1, 0), gb = groundHeight(bx, bz)
      if (!(S - gb >= 0.5)) continue
      let best: { kind: 'ball'; x: number; y: number; z: number; r: number } | null = null, gain = 0
      for (let a = 0; a <= 24; a++) {
        const yc = S - 0.1 - (a / 24) * 4 * W
        for (let b = 1; b <= 24; b++) {
          const r = (S - 0.1 - yc) * (b / 24)
          if (gb - yc > 0.6 * r) continue
          let out = false
          for (let i = 0; i < G.length && !out; i += 3) out = (G[i] - bx) ** 2 + (G[i + 1] - yc) ** 2 + (G[i + 2] - bz) ** 2 < r * r
          if (out) break
          let g = 0
          for (let i = 0, j = 0; j < nR; i += 6, j++) {
            const ox = R[i] - bx, oy = R[i + 1] - yc, oz = R[i + 2] - bz, B = ox * R[i + 3] + oz * R[i + 4], q = ox * ox + oy * oy + oz * oz - r * r, disc = B * B - q
            let t = disc < 0 ? Infinity : -B - Math.sqrt(disc)
            if (t < 0) t = q < 0 ? 0 : Infinity
            tNew[j] = t
            if (t < cur[j]) g += score(R[i + 5], t) - score(R[i + 5], cur[j])
          }
          if (g > gain) (gain = g), (best = { kind: 'ball', x: bx, y: yc, z: bz, r })
        }
      }
      if (!best || !reachable(best.x, best.z, best.r)) continue
      shapes.push(best)
      for (let i = 0, j = 0; j < nR; i += 6, j++) {
        const ox = R[i] - best.x, oy = R[i + 1] - best.y, oz = R[i + 2] - best.z, B = ox * R[i + 3] + oz * R[i + 4], q = ox * ox + oy * oy + oz * oz - best.r * best.r, disc = B * B - q
        let t = disc < 0 ? Infinity : -B - Math.sqrt(disc)
        if (t < 0) t = q < 0 ? 0 : Infinity
        cur[j] = Math.min(cur[j], t)
      }
    }
  }
  for (const r of L.lava) rockBalls(lavaGeo(), r)
  for (const g of L.granite) rockBalls(graniteGeo(), g)
  // obsidian clusters whose tallest shard stands 0.8 m or more (1.17 s): a ball in the middle shard, the biggest
  // that keeps inside it (it leans, so no post fits); the jizo and the cairns from scale 1: the widest posts on their
  // axes that keep inside them, to 0.86 s (the hat) and to 0.45 s (the fourth stone of the stack)
  for (const o of L.obsidian) {
    const s = o.s ?? 1
    if (s >= 0.74 && reachable(o.x, o.z, 0.12 * s)) shapes.push({ kind: 'ball', x: o.x, y: o.y + 0.383 * s, z: o.z, r: 0.12 * s })
  }
  for (const j of L.jizo) {
    const s = j.s ?? 1
    if (reachable(j.x, j.z, 0.085 * s)) cylAt(j.x, j.y, j.z, 0.085 * s, 0.86 * s)
  }
  for (const c of L.cairns) {
    const s = c.s ?? 1
    if (s >= 1 && reachable(c.x, c.z, 0.1 * s)) cylAt(c.x, c.y, c.z, 0.1 * s, 0.45 * s)
  }
  shapes.push(...bridgeColliders(bridge))
  shapes.push(...bathhouseColliders(L.bath))
  shapes.push(localBox(L.shrine, 0, 0.6, -0.05, 1.3, 0.6, 1.0), localBox(L.shrine, 0, 1.75, -0.2, 0.55, 0.55, 0.45))
  shapes.push(localBox(L.gazebo, 0, 0.05, 0, 2.2, 0.15, 2.2))
  for (const x of [-1.8, 1.8]) for (const z of [-1.8, 1.8]) shapes.push(localBox(L.gazebo, x, 1.4, z, 0.12, 1.3, 0.12))
  for (const r of rails) shapes.push({ kind: 'box', x: r.x, y: r.y + 0.55, z: r.z, hx: 1.5, hy: 0.55, hz: 0.07, ry: r.ry })
  for (const b of L.benches) shapes.push(localBox({ x: b.x, y: b.y, z: b.z, ry: b.ry! }, 0, 0.3, 0, 0.95, 0.3, 0.24))
  // boardwalk decks: merge runs of segments at nearly the same height into one box
  {
    let run: typeof L.boardwalks = []
    const flush = () => {
      if (!run.length) return
      const a = run[0], b = run[run.length - 1]
      const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2
      const len = run.reduce((s, q) => s + q.len, 0)
      const top = Math.max(...run.map((q) => q.y)) + 0.42
      const bottom = Math.min(...run.map((q) => q.y)) - 0.3
      shapes.push({ kind: 'box', x, y: (top + bottom) / 2, z, hx: 0.85, hy: (top - bottom) / 2, hz: len / 2, ry: Math.atan2(b.x - a.x, b.z - a.z) || a.ry })
      run = []
    }
    for (const s of L.boardwalks) {
      const prev = run[run.length - 1]
      if (prev && (Math.abs(s.y - run[0].y) > 0.18 || Math.abs(s.ry - prev.ry) > 0.05 || Math.hypot(s.x - prev.x, s.z - prev.z) > s.len * 0.5 + prev.len * 0.5 + 0.3)) flush()
      run.push(s)
    }
    flush()
  }
  // village fences and the bathhouse screen: runs of up to three nearly straight segments per box
  for (const list of [L.fences, L.screens]) {
    for (let i = 0; i < list.length; ) {
      const a = list[i]
      let n = 1
      while (n < 3 && i + n < list.length && Math.abs(list[i + n].ry - a.ry) < 0.22 && Math.hypot(list[i + n].x - list[i + n - 1].x, list[i + n].z - list[i + n - 1].z) < 3.6) n++
      const b = list[i + n - 1]
      let y0 = Infinity, y1 = -Infinity, len = 0
      for (let k = i; k < i + n; k++) (y0 = Math.min(y0, list[k].y - 0.2)), (y1 = Math.max(y1, list[k].y + 1.05)), (len += list[k].len)
      const ry = n > 1 ? Math.atan2(b.x - a.x, b.z - a.z) : a.ry
      shapes.push({ kind: 'box', x: (a.x + b.x) / 2, y: (y0 + y1) / 2, z: (a.z + b.z) / 2, hx: 0.09, hy: (y1 - y0) / 2, hz: len / 2, ry })
      i += n
    }
  }
  for (const s of L.signs) cylAt(s.x, s.y, s.z, 0.12, 1.6)
  for (const r of L.racks) shapes.push(localBox({ x: r.x, y: r.y, z: r.z, ry: r.ry! }, 0, 0.78, 0, 0.92, 0.78, 0.12))
  cylAt(L.eggs.x, L.eggs.y, L.eggs.z, 0.95, 2.2)
  for (const u of L.umbrellas) cylAt(u.x, u.y, u.z, 0.3, 2.3)
  for (const x of [-3.5, 3.5]) for (const z of [-1.6, 1.4]) shapes.push(localBox(L.footbath, x, 1.25, z, 0.1, 1.25, 0.1))
  shapes.push(localBox(L.footbath, 0, 0.27, -1.15, 3.4, 0.27, 0.25))
  for (const w of L.woodpiles) shapes.push(localBox({ x: w.x, y: w.y, z: w.z, ry: w.ry! }, 0, 0.75, 0, 1.2, 0.75, 0.6))
  for (const v of L.hotVents) if ((v.s ?? 1) >= 1.25) cylAt(v.x, v.y, v.z, 0.55 * (v.s ?? 1), 0.75 * (v.s ?? 1))
  for (const list of L.snags) for (const t of list) if (Math.hypot(t.x, t.z) < 590) cylAt(t.x, t.y - 0.2, t.z, 0.28 * (t.s ?? 1), 3.6 * (t.s ?? 1))

  // ---- mist domes over the water and steam columns (one merged mesh), the massif's lava glow ------------------
  const source = L.terraces[L.terraces.length - 1]
  const airGeo = airGeometry({
    pools: allPools.filter((p) => Math.hypot(p.x - L.closed.x, p.z - L.closed.z) > 1.5),
    pond: L.pond,
    lake: L.lake,
    stream: L.stream,
    extra: [...poiPlumesWorld(), ...poiSteamWorld()].filter((q) => q.size >= 3.5).map((q) => ({ x: q.x, y: q.y, z: q.z, r: q.size * 0.42 })),
    columns: airColumns({ lake: L.lake, bigVents: L.bigVents, vents: L.vents, hotVents: L.hotVents, source: { x: source.x, y: source.y, z: source.z }, fissures: L.fissures }),
  })
  const glowGeo = massifGlowGeometry(L.fissures)

  // ---- steam budget: 40 puffs for the whole part (sector + POI): fixed plumes first, the rest shared --------
  const plumes = [...L.plumes, ...poiPlumesWorld()]
  const dynamic = 40 - plumes.reduce((n, p) => n + (p.n ?? 3), 0)

  return { L, waterGeo, matsGeo, airGeo, glowGeo, rims: rims!, pave, faces, boardwalks, fences, screens, rails, lavaBig, lavaSmall, bridge, sources, plumes, dynamic, shapes, bath: bathhouseProp() }
}

// shared, built once
const PROPS = () => ({
  torii: toriiProp(),
  lantern: lanternProp(),
  maple0: mapleProp(0),
  maple1: mapleProp(1),
  bamboo: [bambooProp(0), bambooProp(1), bambooProp(2)],
  fern: fernProp(),
  moss: mossProp(),
  dune: duneGrassProp(),
  reeds: reedsProp(),
  stone: stepStoneProp(),
  sign: signProp(),
  kit: washKitProp(),
  rack: towelRackProp(),
  bench: benchProp(),
  boardwalk: boardwalkProp(),
  rail: railProp(),
  fence: fenceProp(),
  screen: bambooFenceProp(),
  snag0: snagProp(0),
  snag1: snagProp(1),
  obsidian: obsidianProp(),
  mud: mudPotProp(),
  vent: ventProp(false),
  hotVent: ventProp(true),
  bridge: bridgeProp(),
  jizo: jizoProp(),
  cairn: cairnProp(),
  umbrella: umbrellaProp(),
  woodpile: woodpileProp(),
  spout: spoutProp(),
  basin: basinProp(),
  footbath: footbathProp(),
  sinter: sinterProp(),
  shrine: shrineProp(),
  gazebo: gazeboProp(),
  eggs: eggsProp(),
  picnic: picnicProp(),
  closed: closedProp(),
})

export function SpringsSector() {
  const B = useMemo(build, [])
  const P = useMemo(PROPS, [])
  const anims = useMemo(makeAnimSet, [])
  const { L } = B

  useFrame(({ camera, clock }, dt) => {
    const t = clock.elapsedTime
    SPRING_TIME.value = t
    runAnims(anims, t, dt, camera.position)
  })

  const rot = (p: { ry?: number }): [number, number, number] => [0, p.ry ?? 0, 0]
  const pos = (p: { x: number; y: number; z: number }): [number, number, number] => [p.x, p.y, p.z]

  return (
    <group name="springs">
      {/* water, travertine and the path */}
      <mesh name="springs-water" geometry={B.waterGeo} material={waterMaterial()} receiveShadow />
      <mesh name="travertine" geometry={B.rims} material={warmMaterial()} receiveShadow />
      <mesh name="flagstone-path" geometry={B.pave} material={paveMaterial()} receiveShadow />
      <mesh name="sinter-mats" geometry={B.matsGeo} material={softDecalMaterial()} receiveShadow />

      {/* landmarks */}
      <Geyser at={L.geyser} anims={anims} />
      <Landmark name="arched-bridge" prop={P.bridge} position={pos(B.bridge)} rotation={rot(B.bridge)} snow={false} />
      <Landmark name="shrine" prop={P.shrine} position={pos(L.shrine)} rotation={rot(L.shrine)} />
      <Landmark name="bathhouse" prop={B.bath.body} position={pos(L.bath)} rotation={rot(L.bath)} snow={false} />
      <Landmark name="bathhouse-roof" prop={B.bath.roof} position={pos(L.bath)} rotation={rot(L.bath)} />
      <Landmark name="gazebo" prop={P.gazebo} position={pos(L.gazebo)} rotation={rot(L.gazebo)} />
      <Landmark name="foot-bath" prop={P.footbath} position={pos(L.footbath)} rotation={rot(L.footbath)} />
      <Landmark name="egg-basket" prop={P.eggs} position={pos(L.eggs)} rotation={rot(L.eggs)} snow={false} castShadow={false} />
      <Landmark name="steam-picnic" prop={P.picnic} position={pos(L.picnic)} rotation={rot(L.picnic)} snow={false} castShadow={false} />
      <Landmark name="closed-pool" prop={P.closed} position={pos(L.closed)} rotation={rot(L.closed)} snow={false} castShadow={false} />

      {/* big silhouettes: drawn from afar */}
      <PropInstances name="torii" prop={P.torii} items={L.torii} castShadow />
      <PropInstances name="stone-lanterns" prop={P.lantern} items={L.lanterns} castShadow />
      <PropInstances name="maples" prop={P.maple0} items={L.maples} snow={false} castShadow />
      <PropInstances name="maples-orange" prop={P.maple1} items={L.maples2} snow={false} castShadow />
      {P.bamboo.map((b, i) => (
        <PropInstances key={i} name={`bamboo-${i}`} prop={b} items={L.bamboo[i]} snow={false} castShadow />
      ))}
      <InstancedProps name="basalt-columns" geometry={basaltBevelGeo()} material={propMaterialBare()} items={L.basalt} castShadow />
      <InstancedProps name="basalt-snow" geometry={basaltCapGeo()} material={propMaterialBare()} items={L.caps} />
      <InstancedProps name="lava-boulders" geometry={lavaGeo()} material={rockMaterial()} items={B.lavaBig} castShadow />
      <InstancedProps name="granite" geometry={graniteGeo()} material={rockMaterial()} items={L.granite} castShadow />
      <PropInstances name="volcano-vents" prop={P.hotVent} items={L.hotVents} snow={false} />
      <PropInstances name="snags" prop={P.snag0} items={L.snags[0]} snow={false} />
      <PropInstances name="snags-1" prop={P.snag1} items={L.snags[1]} snow={false} />
      <PropInstances name="obsidian" prop={P.obsidian} items={L.obsidian} snow={false} cull={230} />
      <PropInstances name="far-vents" prop={P.hotVent} items={L.bigVents} snow={false} />
      <PropInstances name="geyser-rail" prop={P.rail} items={B.rails} snow={false} />
      <PropInstances name="boardwalk" prop={P.boardwalk} items={B.boardwalks} snow={false} />
      <PropInstances name="benches" prop={P.bench} items={L.benches} snow={false} />
      <PropInstances name="towel-racks" prop={P.rack} items={L.racks} snow={false} />

      {/* small props: culled by distance */}
      <InstancedProps name="lava-rocks" geometry={lavaGeo()} material={rockMaterial()} items={B.lavaSmall} cull={230} />
      <PropInstances name="jizo" prop={P.jizo} items={L.jizo} cull={230} />
      <PropInstances name="cairns" prop={P.cairn} items={L.cairns} cull={210} />
      <PropInstances name="parasols" prop={P.umbrella} items={L.umbrellas} snow={false} />
      <PropInstances name="woodpiles" prop={P.woodpile} items={L.woodpiles} snow={false} />
      <PropInstances name="bamboo-spouts" prop={P.spout} items={L.spouts} snow={false} />
      <PropInstances name="stone-basins" prop={P.basin} items={L.basins} snow={false} />
      <PropInstances name="travertine-knobs" prop={P.sinter} items={L.knobs} snow={false} cull={260} />
      <PropInstances name="ferns" prop={P.fern} items={L.ferns} snow={false} cull={190} />
      <PropInstances name="moss" prop={P.moss} items={L.moss} snow={false} cull={210} />
      <PropInstances name="dune-grass" prop={P.dune} items={L.dune} cull={190} />
      <PropInstances name="reeds" prop={P.reeds} items={L.reeds} snow={false} cull={190} />
      <PropInstances name="stepping-stones" prop={P.stone} items={L.stones} snow={false} cull={170} />
      <PropInstances name="wash-kits" prop={P.kit} items={L.kits} snow={false} cull={170} />
      <PropInstances name="signs" prop={P.sign} items={L.signs} cull={260} />
      <mesh name="sign-faces" geometry={B.faces} material={signMaterial()} />
      <PropInstances name="mud-pots" prop={P.mud} items={L.mudPots} snow={false} cull={260} />
      <PropInstances name="sulfur-vents" prop={P.vent} items={L.vents} snow={false} cull={260} />
      <PropInstances name="village-fence" prop={P.fence} items={B.fences} cull={260} />
      <PropInstances name="bath-screen" prop={P.screen} items={B.screens} snow={false} cull={260} />

      <Critters anims={anims} soak={L.soak} walkers={L.walkers} cranes={L.cranes} fox={L.fox} birdsAt={L.birdsAt} ducks={L.ducks} mud={L.mudPots} />
      <Steam anims={anims} plumes={B.plumes} sources={B.sources} dynamic={B.dynamic} per={3} perSource={2} />
      <Air geometry={B.airGeo} />
      <mesh name="massif~glow" geometry={B.glowGeo} material={glowMaterial()} />

      <StaticColliders shapes={B.shapes} />
    </group>
  )
}
