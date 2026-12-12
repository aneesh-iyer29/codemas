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
  // the geyser's vent steams × 1.5 through the build-up before a burst (Geyser sets its `mul`): its 2 puffs become 3,
  // the third from a reserved slot of its own, so no other source's puffs are handed out again
  const gi = sources.findIndex((s) => s.x === L.geyser.x && s.z === L.geyser.z)
  const geyserSteam = gi >= 0 ? (sources[gi] = { ...sources[gi], extra: 1 }) : undefined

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
  // lava and granite boulders that stand 0.8 m or more over the ground round them (either side of the drawn split at
  // 1.3; lower ones are steps): boxes in the rock's own frame (turned and scaled with it), in tiers topped 0.95 m over
  // the highest ground at its foot and just past the lowest box's sides (past the player's climb, about 0.9 m: its
  // 0.7 m step, the controller's 0.05 m gap and the rim of its round foot riding up an edge, so the lowest can't be
  // climbed onto) and then every 0.6 m up to 0.1 of its height under its top. Each is the largest, of those centred on
  // nine points 0.15 of its width apart round its middle (the rocks are lopsided, and a box centred on one stops short
  // of its long side), that keeps its sides within `slack` outside the rock's surface points showing between its foot
  // and 0.35 m under its top (the rock is lumpy: kept strictly inside, a box would stand a metre in from most of its
  // faces): 0.35 m round the lava, 0.6 m round the granite, whose rounder, smoother sides would otherwise stand more than
  // 0.4 m out past a box's sides over a quarter of their faces. The lowest tier of a rock 1.5 m or more across adds the
  // largest box turned 45 degrees, for its round corners. Only points on its surface are read (its corners, edge middles
  // and face middles, gathered once per shape), so this costs little at mount.
  const surfacePoints = new Map<THREE.BufferGeometry, Float32Array>()
  const pointsOf = (geo: THREE.BufferGeometry) => {
    let pts = surfacePoints.get(geo)
    if (pts) return pts
    const pos = geo.attributes.position, idx = geo.index
    const n = idx ? idx.count : pos.count
    pts = new Float32Array((n / 3) * 7 * 3)
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    for (let t = 0, o = 0; t < n; t += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, idx ? idx.getX(t + k) : t + k)
      const [a, b, c] = v
      for (const [p, q, r] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]]) {
        pts[o++] = a.x * p + b.x * q + c.x * r
        pts[o++] = a.y * p + b.y * q + c.y * r
        pts[o++] = a.z * p + b.z * q + c.z * r
      }
    }
    // corners and edge middles repeat in every triangle that shares them: keep each point once (the boxes only read the
    // largest staircase over the points, which repeats don't change)
    const seen = new Set<string>(), uniq: number[] = []
    for (let i = 0; i < pts.length; i += 3) {
      const key = `${pts[i]},${pts[i + 1]},${pts[i + 2]}`
      if (seen.has(key)) continue
      seen.add(key)
      uniq.push(pts[i], pts[i + 1], pts[i + 2])
    }
    pts = new Float32Array(uniq)
    surfacePoints.set(geo, pts)
    return pts
  }
  const rockBoxes = (geo: THREE.BufferGeometry, it: Item, slack: number) => {
    const s = it.s ?? 1, sx = it.sx ?? s, sy = it.sy ?? s, sz = it.sz ?? s, W = Math.max(sx, sz)
    if (!reachable(it.x, it.z, W)) return
    const ry = it.ry ?? 0, c = Math.cos(ry), sn = Math.sin(ry)
    // the ground under it, interpolated over a 3 by 3 grid of samples a width apart
    const G: number[] = []
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) G.push(groundHeight(it.x + i * W, it.z + j * W))
    const ground = (x: number, z: number) => {
      const u = Math.min(1, Math.max(-1, (x - it.x) / W)) + 1, v = Math.min(1, Math.max(-1, (z - it.z) / W)) + 1
      const i = Math.min(1, Math.floor(u)), j = Math.min(1, Math.floor(v)), fu = u - i, fv = v - j
      const a = G[i * 3 + j], b = G[(i + 1) * 3 + j], c0 = G[i * 3 + j + 1], d = G[(i + 1) * 3 + j + 1]
      return (a * (1 - fu) + b * fu) * (1 - fv) + (c0 * (1 - fu) + d * fu) * fv
    }
    // its surface points in its frame (scaled, not turned), and in that frame turned 45 degrees: x, world y, z, and how
    // far they show over the ground
    const pts = pointsOf(geo)
    const V = new Float32Array((pts.length / 3) * 4), V45 = new Float32Array(V.length)
    let top = -Infinity, prot = -Infinity
    for (let i = 0, o = 0; i < pts.length; i += 3, o += 4) {
      const lx = pts[i] * sx, y = it.y + pts[i + 1] * sy, lz = pts[i + 2] * sz
      const over = y - ground(it.x + lx * c + lz * sn, it.z - lx * sn + lz * c)
      V[o] = lx
      V[o + 2] = lz
      V45[o] = (lx - lz) * Math.SQRT1_2
      V45[o + 2] = (lx + lz) * Math.SQRT1_2
      V[o + 1] = V45[o + 1] = y
      V[o + 3] = V45[o + 3] = over
      top = Math.max(top, y)
      prot = Math.max(prot, over)
    }
    if (prot < 0.8) return
    // the rectangles centred on (cx, cz) whose sides stand at most `slack` past the points showing between y0 and y1:
    // for each half width along x, the half depth along z it leaves (a staircase), shrunk 4% and 3 cm
    const rects = (y0: number, y1: number, VV: Float32Array, cx: number, cz: number) => {
      const P: [number, number][] = []
      for (let o = 0; o < VV.length; o += 4)
        if (VV[o + 3] > 0.02 && VV[o + 1] >= y0 && VV[o + 1] <= y1) P.push([Math.abs(VV[o] - cx) + slack, Math.abs(VV[o + 2] - cz) + slack])
      P.sort((a, b) => a[0] - b[0])
      const out: [number, number][] = []
      let hz = Infinity
      for (const [ax, az] of P) {
        if (hz < Infinity) out.push([ax * 0.96 - 0.03, hz * 0.96 - 0.03])
        hz = Math.min(hz, az)
      }
      return out.filter(([a, b]) => a > 0.15 && b > 0.15)
    }
    // the largest of those over nine centres 0.15 of its width apart round its middle: half width, half depth, centre
    const best = (y0: number, y1: number, VV = V) => {
      let b: [number, number, number, number] | null = null
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const cx = 0.15 * W * i, cz = 0.15 * W * j
          for (const [hx, hz] of rects(y0, y1, VV, cx, cz)) if (!b || hx * hz > b[0] * b[1]) b = [hx, hz, cx, cz]
        }
      return b
    }
    // a box from one of those, in the rock's frame or in that frame turned 45 degrees
    const box = ([hx, hz, cx, cz]: [number, number, number, number], y0: number, y1: number, turn = 0): Shape => {
      const lx = turn ? (cx + cz) * Math.SQRT1_2 : cx, lz = turn ? (cz - cx) * Math.SQRT1_2 : cz
      return { kind: 'box', x: it.x + lx * c + lz * sn, y: (y0 + y1) / 2, z: it.z - lx * sn + lz * c, hx, hy: (y1 - y0) / 2, hz, ry: ry + turn }
    }
    let gHi = -Infinity, gLo = Infinity
    for (let k = 0; k < 8; k++) {
      const g = ground(it.x + Math.cos((k * Math.PI) / 4) * 0.8 * W, it.z + Math.sin((k * Math.PI) / 4) * 0.8 * W)
      gHi = Math.max(gHi, g)
      gLo = Math.min(gLo, g)
    }
    const cap = top - 0.1 * sy
    let y0 = gLo - 0.5, base = gHi + 0.95
    for (let k = 0; ; k++) {
      let t = Math.min(base + 0.6 * k, cap)
      if (k && t - y0 < 0.4) break
      let R = best(k ? y0 : -Infinity, t - 0.35)
      if (!R) break
      if (k === 0 && base < cap) {
        // a lowest box reaching past the ring the ground was read on stands 0.95 m over the ground just past its sides
        let ge = -Infinity
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as [number, number][]) {
          const lx = R[2] + a * (R[0] + 0.45), lz = R[3] + b * (R[1] + 0.45)
          ge = Math.max(ge, groundHeight(it.x + lx * c + lz * sn, it.z - lx * sn + lz * c))
        }
        const R2 = ge + 0.95 > base + 0.02 ? best(-Infinity, Math.min(ge + 0.95, cap) - 0.35) : null
        if (R2) (R = R2), (base = ge + 0.95), (t = Math.min(base, cap))
      }
      shapes.push(box(R, y0, t))
      if (k === 0 && W >= 1.5) {
        const R45 = best(-Infinity, t - 0.35, V45)
        if (R45) shapes.push(box(R45, y0, t, Math.PI / 4))
      }
      if (t >= cap) break
      y0 = t - 0.1
    }
  }
  for (const r of L.lava) rockBoxes(lavaGeo(), r, 0.35)
  for (const g of L.granite) rockBoxes(graniteGeo(), g, 0.6)
  // obsidian clusters whose tallest shard stands 0.8 m or more (1.17 s): a post up the middle of the cluster, 0.2 s
  // across the middle shard's foot, to 0.95 m (past the player's climb, so it can't be stepped over) but 0.1 s under
  // the shard's tip; the jizo (0.85 to 1.14 s, the hat 1.07 s up): a post inside the body and head to 0.95 s. The cairns (0.62 s, under 0.8 m
  // at every scale) are steps and get none.
  for (const o of L.obsidian) {
    const s = o.s ?? 1
    if (1.17 * s >= 0.8 && reachable(o.x, o.z, 0.2 * s)) cylAt(o.x, o.y, o.z, 0.2 * s, Math.min(1.07 * s, Math.max(0.95, 0.85 * s)))
  }
  for (const j of L.jizo) {
    const s = j.s ?? 1
    if (reachable(j.x, j.z, 0.14 * s)) cylAt(j.x, j.y, j.z, 0.14 * s, 0.95 * s)
  }
  // the travertine terraces: a drum in each pool, 0.9 of its narrower radius, topped 0.35 m under the water (its
  // level is the pool's y), so you wade across and its side stands behind the lip and skirt the pool spills over
  for (const p of L.terraces) {
    const r = 0.9 * Math.min(p.rx, p.rz)
    if (reachable(p.x, p.z, r)) cylAt(p.x, p.y - 1.6, p.z, r, 1.25)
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

  return { L, waterGeo, matsGeo, airGeo, glowGeo, rims: rims!, pave, faces, boardwalks, fences, screens, rails, lavaBig, lavaSmall, bridge, sources, geyserSteam, plumes, dynamic, shapes, bath: bathhouseProp() }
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

// built once a page, the first time the sector renders: the world's loading Suspense renders it again from scratch on
// every pass it throws away (sectors/index.tsx throws away the first on purpose), and the boulder box fit made each of
// those passes cost more
let built: ReturnType<typeof build> | undefined
const get = () => (built ??= build())

export function SpringsSector() {
  const B = useMemo(get, [])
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
      <Geyser at={L.geyser} anims={anims} steam={B.geyserSteam} />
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
