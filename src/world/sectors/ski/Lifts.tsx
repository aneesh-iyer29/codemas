/**
 * The sector's lifts, in world coordinates:
 *  - the Pine Peak Express chairlift: from the lodge's bottom bullwheel (the POI draws that terminal) up
 *    eight lattice towers to the summit terminal; double cable, chairs creeping round the loop;
 *  - the Ibex T-bar between the red and black runs, hangers moving;
 *  - a gondola climbing from behind the summit into the hills (cabins moving) and a second chairlift
 *    climbing to a far ridge (backdrop).
 */
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { groundHeight } from '../../shape'
import { buildProp, type Item, type Part, type Prop, propMaterial, PropInstances } from '../scatter'
import { type SkiShape } from './colliders'
import { LIFT, roadNear, ROADS, TBAR } from '../biomes/ski'
import { useTick } from './anim'
import { beam, box, C, cyl, rod, torusGeo, type V3 } from './parts'
import { cabinProp, chairProp, footingProp, tbarHangerProp, tbarTowerProp, towerHeadProp, towerShaftProp } from './structures'
import { frameAt, lowestDrawn, P } from './layout'
import { CHAIR_TOWERS, expressRope, type Loop, ropeLoop, sampleLoop, towerCableY } from './rope'
import { chairS, UNLOAD_DECK } from './liftTiming'
import { worldSec } from '../../../lib/worldTime'
import { bake } from './bake'

// ---------------------------------------------------------------------------------------------------------
// Loop paths (rope.ts)

/** Rods along a list of points (a cable), into parts. */
function cableParts(pts: V3[], r: number, color: string, out: Part[]) {
  for (let i = 0; i < pts.length - 1; i++) out.push(rod(pts[i], pts[i + 1], r, color, 4))
}

// ---------------------------------------------------------------------------------------------------------
// The chairlift

const lazy = <T,>(make: () => T) => {
  let v: T | null = null
  return () => (v ??= make())
}

/** How far a tower's footing reaches under the drawn snow at the least, anywhere under its plate. */
const FOOT_DEPTH = 0.3
/** The footing prop's height span and a 17 × 17 grid of local points over its plate (its corners and edges included). */
const footingSpan = lazy(() => {
  const g = footingProp().solid!
  g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  const grid: [number, number][] = []
  for (let a = 0; a <= 16; a++) for (let b = 0; b <= 16; b++) grid.push([max.x * (a / 8 - 1), max.z * (b / 8 - 1)])
  return { bottom: min.y, top: max.y, grid }
})

/** Everything static of the lifts: tower shafts/heads/footings of every chair-type lift, cables, terminals. */
const liftData = lazy(() => {
  {
    const shafts: Item[] = [], heads: Item[] = [], footings: Item[] = []
    const cables: Part[] = []
    const colliders: SkiShape[] = []
    const addTower = (x: number, z: number, H: number, yaw: number, s = 1) => {
      const g = groundHeight(x, z), y = g - 0.25
      shafts.push({ x, y, z, sx: s, sy: H, sz: s, ry: yaw })
      heads.push({ x, y: y + H + 0.17 * s, z, s, ry: yaw })
      // the footing's top stands as far out of the snow at the shaft as on level ground, and on a steep face it's
      // stretched down until its foot is FOOT_DEPTH under the drawn snow everywhere under its plate (the backdrop
      // lifts' downhill corners drop up to 2.4 m below the shaft)
      const F = footingSpan(), top = g + F.top * s
      const sy = (top - lowestDrawn(x, z, yaw, F.grid.map(([a, b]): [number, number] => [a * s, b * s])) + FOOT_DEPTH) / (F.top - F.bottom)
      footings.push(sy > s ? { x, y: top - F.top * sy, z, s, sy, ry: yaw } : { x, y: y + 0.25, z, s, ry: yaw })
      if (Math.hypot(x, z) < 596) colliders.push({ kind: 'cyl', x, y: y + 2, z, r: 0.95 * s, hh: 2 })
      return towerCableY(x, z, H, s)
    }

    // Pine Peak Express (its rope loop is rope.ts's, shared with the ride's timing)
    for (const [x, H] of CHAIR_TOWERS) addTower(x, LIFT.z, H, Math.PI / 2)
    const express = expressRope()
    const topY = groundHeight(LIFT.x1, LIFT.z) + LIFT.wheelY
    cableParts(express.up, 0.035, '#2c2f36', cables)
    cableParts(express.down, 0.035, '#2c2f36', cables)

    // backdrop ridge lift (static chairs)
    const r0 = P(574, -64), r1 = P(726, -96)
    const ra: V3 = [r0.x, r0.y + 4, r0.z], rb: V3 = [r1.x, r1.y + 4, r1.z]
    const ryaw = Math.atan2(rb[0] - ra[0], rb[2] - ra[2]) + Math.PI / 2
    const rTowers: V3[] = []
    for (let i = 1; i <= 6; i++) {
      const t = i / 7
      const x = ra[0] + (rb[0] - ra[0]) * t, z = ra[2] + (rb[2] - ra[2]) * t
      rTowers.push([x, addTower(x, z, 11, ryaw), z])
    }
    const ridge = ropeLoop(ra, rb, rTowers, 1.8)
    cableParts(ridge.up, 0.04, '#2c2f36', cables)
    cableParts(ridge.down, 0.04, '#2c2f36', cables)

    // the stations you can walk up to: the summit terminal's A-frame, unloading deck (you stand on it after a skip
    // or with a window up at the top) and attendant's hut, and the ridge lift's bottom station (legs and hut)
    {
      const gy = groundHeight(LIFT.x1, LIFT.z) - 0.35
      colliders.push({ kind: 'box', x: LIFT.x1, y: gy + 2.6, z: LIFT.z, hx: 2.5, hy: 2.6, hz: 1.95 })
      const dk = UNLOAD_DECK.world()
      colliders.push({ kind: 'box', x: (dk.x0 + dk.x1) / 2, y: dk.top - 0.6, z: (dk.z0 + dk.z1) / 2, hx: (dk.x1 - dk.x0) / 2, hy: 0.6, hz: (dk.z1 - dk.z0) / 2 })
      colliders.push({ kind: 'box', x: LIFT.x1 - 3.5, y: gy + 1.3, z: LIFT.z - 3.2, hx: 0.95, hy: 1.3, hz: 0.95 })
      const ry = ryaw + Math.PI / 2
      const by = groundHeight(ra[0], ra[2]) - 0.3
      colliders.push({ kind: 'box', x: ra[0], y: by + 2.5, z: ra[2], hx: 1.75, hy: 2.5, hz: 0.35, ry })
      const [hx, hz] = frameAt(ra[0], ra[2], ry)(-4.5, 0)
      colliders.push({ kind: 'box', x: hx, y: by + 1.35, z: hz, hx: 1.65, hy: 1.35, hz: 1.65, ry })
    }

    // gondola: behind the summit up into the hills
    const g0 = { x: 568, z: -14 }, g1 = { x: 690, z: 58 }
    const ga: V3 = [g0.x, groundHeight(g0.x, g0.z) + 6.5, g0.z], gb: V3 = [g1.x, groundHeight(g1.x, g1.z) + 6.5, g1.z]
    const gyaw = Math.atan2(gb[0] - ga[0], gb[2] - ga[2]) + Math.PI / 2
    const gTowers: V3[] = []
    for (let i = 1; i <= 3; i++) {
      const t = i / 4
      const x = ga[0] + (gb[0] - ga[0]) * t, z = ga[2] + (gb[2] - ga[2]) * t
      const lineY = ga[1] + (gb[1] - ga[1]) * t
      const gy = groundHeight(x, z)
      gTowers.push([x, addTower(x, z, Math.max(14, lineY - gy + 6), gyaw, 1.45), z])
    }
    const gondola = ropeLoop(ga, gb, gTowers, 2.6)
    cableParts(gondola.up, 0.05, '#2c2f36', cables)
    cableParts(gondola.down, 0.05, '#2c2f36', cables)

    // static chairs on the ridge lift
    const ridgeChairs: Item[] = []
    const tmp = new Float32Array(4)
    for (let i = 0; i < 22; i++) {
      sampleLoop(ridge.loop, (i / 22) * ridge.loop.len, tmp)
      ridgeChairs.push({ x: tmp[0], y: tmp[1] + 0.05, z: tmp[2], ry: tmp[3] })
    }
    return { shafts, heads, footings, cables: buildProp(cables), colliders, express, gondola, ridgeChairs, ga, gb, gyaw, ra, rb, ryaw, topY }
  }
})

/**
 * Chairs (or cabins) creeping round a rope loop: one instanced mesh, matrices updated near the camera. They run on
 * the shared world clock (build-ski change 15), so every player sees each chair in the same place: `arc` gives item
 * i's distance along the loop at world time T (the chairlift's slows through its stations), else a steady `speed`.
 */
function MovingOnLoop({ loop, count, speed, arc, prop, name, near, tint, shadow = true }: { loop: Loop; count: number; speed: number; arc?: (i: number, T: number) => number; prop: () => ReturnType<typeof buildProp>; name: string; near: V3; tint?: string[]; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const p = prop()
  const tmp = useMemo(() => new Float32Array(4), [])
  const o = useMemo(() => new THREE.Object3D(), [])
  const colored = useRef(false)
  useTick((_t, _dt, cam) => {
    const m = ref.current
    if (!m) return
    if (!colored.current && tint) {
      const c = new THREE.Color()
      for (let i = 0; i < count; i++) m.setColorAt(i, c.set(tint[i % tint.length]))
      if (m.instanceColor) m.instanceColor.needsUpdate = true
      colored.current = true
    }
    const far = (cam.x - near[0]) ** 2 + (cam.z - near[2]) ** 2 > 420 * 420
    if (far && m.userData.done) return
    const T = worldSec()
    for (let i = 0; i < count; i++) {
      sampleLoop(loop, arc ? arc(i, T) : T * speed + (i / count) * loop.len, tmp)
      o.position.set(tmp[0], tmp[1] + 0.05, tmp[2])
      o.rotation.set(0, tmp[3], 0)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    if (!m.userData.done) {
      m.computeBoundingSphere()
      m.userData.done = true
    }
  })
  return (
    <group name={name}>
      <instancedMesh ref={ref} args={[p.solid!, propMaterial(), count]} castShadow={shadow} frustumCulled={false} />
    </group>
  )
}

// ---------------------------------------------------------------------------------------------------------
// Terminals

/** The summit terminal of the chairlift: bullwheel on an A-frame, cowling and an unloading ramp (local: line along +X). */
const summitTerminal = () => {
  const parts: Part[] = []
  // the wheel where the rope turns (rope.ts: wheelY over the ground at the wheel; the terminal stands 0.35 m sunk)
  const wy = LIFT.wheelY + 0.35
  parts.push({ geo: torusGeo(0.07, 28), color: C.steelLight, pos: [0, wy, 0], rot: [Math.PI / 2, 0, 0], scale: [LIFT.gauge, LIFT.gauge, LIFT.gauge] })
  for (const r of [0, Math.PI / 3, (2 * Math.PI) / 3]) parts.push(box([LIFT.gauge * 2, 0.08, 0.12], C.steel, [0, wy, 0], [0, r, 0]))
  parts.push(cyl(0.3, 0.6, C.steelDark, [0, wy + 0.3, 0], [0, 0, 0], 10))
  for (const s of [-1, 1]) {
    parts.push(beam([s * 2.4, 0, -1.8], [0.4 * s, wy + 1.2, 0], 0.3, C.chair))
    parts.push(beam([s * 2.4, 0, 1.8], [0.4 * s, wy + 1.2, 0], 0.3, C.chair))
  }
  parts.push(box([6.2, 1.1, 5.0], C.chair, [-0.6, wy + 1.6, 0]))
  parts.push(box([6.4, 0.18, 5.2], C.steelDark, [-0.6, wy + 2.2, 0]))
  parts.push(box([6.3, 0.35, 5.1], C.snow, [-0.6, wy + 2.4, 0]))
  parts.push(box([5.6, 0.4, 0.06], C.white, [-0.6, wy + 1.6, 2.53]))
  // the unloading deck under the uphill line (its top is the ride's step-off surface: liftTiming.ts UNLOAD_DECK)
  parts.push(box([7, 1.2, 3.2], C.woodLight, [-4.5, UNLOAD_DECK.top - 0.6, LIFT.gauge]))
  parts.push(box([7, 0.1, 0.1], C.yellow, [-4.5, UNLOAD_DECK.top + 0.05, LIFT.gauge - 1.55]))
  parts.push(box([1.8, 2.4, 1.8], C.wood, [-3.5, 1.2, -3.2]))
  parts.push(box([2.1, 0.2, 2.1], '#4b3326', [-3.5, 2.5, -3.2]))
  parts.push(box([2.2, 0.25, 2.2], C.snow, [-3.5, 2.7, -3.2]))
  parts.push(box([0.9, 0.7, 0.04], '#ffc777', [-3.5, 1.5, -2.28], [0, 0, 0], { glow: true, intensity: 2 }))
  return buildProp(parts)
}

/** A simple bottom/top station for the backdrop lifts: a housed bullwheel on legs (line along local +X). */
const smallTerminal = (gauge: number, house: string) => {
  const parts: Part[] = [{ geo: torusGeo(0.07, 24), color: C.steelLight, pos: [0, 4, 0], rot: [Math.PI / 2, 0, 0], scale: [gauge, gauge, gauge] }]
  for (const s of [-1, 1]) parts.push(beam([s * 1.6, 0, 0], [0, 4.8, 0], 0.32, C.steelDark))
  parts.push(box([4.6, 1.2, gauge * 2 + 1.4], house, [0, 5.4, 0]))
  parts.push(box([4.8, 0.3, gauge * 2 + 1.6], C.snow, [0, 6.1, 0]))
  parts.push(box([3.2, 2.6, 3.2], C.wood, [-4.5, 1.3, 0]))
  parts.push(box([3.6, 0.3, 3.6], C.snow, [-4.5, 2.75, 0]))
  parts.push(box([1.2, 0.8, 0.05], '#ffc777', [-4.5, 1.6, 1.62], [0, 0, 0], { glow: true, intensity: 2.2 }))
  return buildProp(parts)
}

/** The gondola's stations: a long shed over the line with a glowing glazed front (line along local +X). */
const gondolaStation = (top: boolean) => {
  const parts: Part[] = []
  const L = top ? 16 : 13, W = 9, Hh = top ? 7 : 6
  parts.push(box([L, 1.2, W], C.concrete, [0, 0.4, 0]))
  parts.push(box([L, Hh - 1.2, W - 0.4], top ? C.wood : C.steelLight, [0, Hh / 2 + 0.4, 0]))
  parts.push(box([L + 0.6, 0.4, W + 0.8], C.steelDark, [0, Hh + 0.6, 0]))
  parts.push(box([L + 0.7, 0.4, W + 0.9], C.snow, [0, Hh + 0.9, 0]))
  for (const s of [-1, 1]) parts.push(box([L * 0.8, 1.6, 0.05], '#ffd28f', [0, Hh * 0.55, s * (W / 2 - 0.17)], [0, 0, 0], { glow: true, intensity: 1.8 }))
  parts.push(box([0.05, 2.2, W * 0.7], '#ffd28f', [top ? -L / 2 - 0.02 : L / 2 + 0.02, Hh * 0.5, 0], [0, 0, 0], { glow: true, intensity: 1.6 }))
  if (top) {
    parts.push(box([6, 4, 7], C.wood, [-L / 2 - 3, 2.4, 0]))
    parts.push(box([6.6, 0.3, 7.6], C.snow, [-L / 2 - 3, 4.6, 0]))
    parts.push(box([0.05, 1.4, 5], '#ffd28f', [-L / 2 - 6.03, 2.6, 0], [0, 0, 0], { glow: true, intensity: 2 }))
  }
  return buildProp(parts)
}

// ---------------------------------------------------------------------------------------------------------

/** Colliders of every lift (tower bases, the T-bar drive house), for the sector's StaticColliders. */
export const liftColliders = (): SkiShape[] => [...liftData().colliders, ...tbarData().colliders]
/** Every chair-type lift tower's footing (tests: each reaches into the drawn snow all round it). */
export const liftFootings = (): readonly Item[] => liftData().footings

/**
 * Everything static of the lifts that isn't a tower shaft, baked into one mesh (+ one glow mesh): tower
 * heads and footings, cables, the summit terminal, the backdrop lifts' stations and parked chairs, and the
 * T-bar's cable and drive house. Drawn as one instance placed at the bottom bullwheel.
 */
const liftStatic = lazy(() => {
  const d = liftData()
  const t = tbarData()
  const O = { x: LIFT.x0, y: groundHeight(LIFT.x0, LIFT.z), z: LIFT.z }
  const small = smallTerminal(1.8, C.chair)
  const gTop = gondolaStation(true), gBottom = gondolaStation(false)
  const at = (x: number, z: number, sink: number) => groundHeight(x, z) - sink
  const entries: { prop: Prop; item: Item }[] = [
    ...d.heads.map((item) => ({ prop: towerHeadProp(), item })),
    ...d.footings.map((item) => ({ prop: footingProp(), item })),
    ...d.ridgeChairs.map((item) => ({ prop: chairProp(), item })),
    { prop: d.cables, item: { x: 0, y: 0, z: 0 } },
    { prop: t.cables, item: { x: 0, y: 0, z: 0 } },
    { prop: summitTerminal(), item: { x: LIFT.x1, y: groundHeight(LIFT.x1, LIFT.z) - 0.35, z: LIFT.z } },
    { prop: small, item: { x: d.ra[0], y: at(d.ra[0], d.ra[2], 0.3), z: d.ra[2], ry: d.ryaw + Math.PI / 2 } },
    { prop: small, item: { x: d.rb[0], y: at(d.rb[0], d.rb[2], 0.3), z: d.rb[2], ry: d.ryaw - Math.PI / 2 } },
    { prop: gBottom, item: { x: d.ga[0], y: at(d.ga[0], d.ga[2], 0.3), z: d.ga[2], ry: d.gyaw - Math.PI / 2 } },
    { prop: gTop, item: { x: d.gb[0], y: at(d.gb[0], d.gb[2], 0.3), z: d.gb[2], ry: d.gyaw - Math.PI / 2 } },
  ]
  const prop = bake(entries, O.x, O.y, O.z)
  return { solid: { solid: prop.solid, glow: null } as Prop, glow: prop.glow, items: [O] }
})

/** The lit windows of every lift station (in the frame of `item`), for the sector's one baked glow mesh. */
export function liftGlow(): { prop: Prop; item: Item } | null {
  const st = liftStatic()
  return st.glow ? { prop: { solid: null, glow: st.glow }, item: st.items[0] } : null
}

/** All lifts. */
export function Lifts() {
  const d = liftData()
  const st = liftStatic()
  const t = tbarData()
  return (
    <group name="lifts">
      <PropInstances name="lift-towers" prop={towerShaftProp()} items={d.shafts} castShadow />
      <PropInstances name="tbar-towers" prop={tbarTowerProp()} items={t.towers} castShadow />
      <PropInstances name="lift-stations" prop={st.solid} items={st.items} castShadow />
      <MovingOnLoop name="air-chairs" loop={d.express.loop} count={32} speed={0.9} arc={chairS} prop={chairProp} near={[440, 0, LIFT.z]} />
      <MovingOnLoop name="air-cabins" loop={d.gondola.loop} count={10} speed={1.3} prop={cabinProp} near={[630, 0, 20]} tint={[C.red, C.white, C.blue, C.yellow]} shadow={false} />
      <MovingOnLoop name="air-tbar-hangers" loop={t.rope.loop} count={14} speed={0.8} prop={tbarHangerProp} near={[505, 0, 68]} shadow={false} />
    </group>
  )
}

// ---------------------------------------------------------------------------------------------------------
// The T-bar

/** How far the T-bar's towers keep off a road's flat (m). */
const TOWER_CLEAR = 6

const tbarData = lazy(() => {
  {
    const colliders: SkiShape[] = []
    const p0 = P(TBAR.r0, TBAR.lat0), p1 = P(TBAR.r1, TBAR.lat1)
    const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z)
    const towers: Item[] = []
    const cablePts: V3[] = []
    // the line crosses Ridge Road below its top: the towers stand evenly up to the last point still TOWER_CLEAR m off
    // every road's flat, and the cable spans the road
    let last = 1
    for (let t = 0; t <= 1; t += 0.005) {
      const q = roadNear(p0.x + (p1.x - p0.x) * t, p0.z + (p1.z - p0.z) * t)
      if (q.i >= 0 && q.d - ROADS[q.i].half < TOWER_CLEAR) {
        last = t - 0.005
        break
      }
    }
    const n = 4
    for (let i = 1; i <= n; i++) {
      const t = (last * i) / n
      const x = p0.x + (p1.x - p0.x) * t, z = p0.z + (p1.z - p0.z) * t
      const y = groundHeight(x, z) - 0.2
      towers.push({ x, y, z, ry: yaw + Math.PI / 2 })
      cablePts.push([x, y + 6.75, z])
      colliders.push({ kind: 'cyl', x, y: y + 2, z, r: 0.5, hh: 2 })
    }
    const a: V3 = [p0.x, groundHeight(p0.x, p0.z) + 4.2, p0.z], b: V3 = [p1.x, groundHeight(p1.x, p1.z) + 5.2, p1.z]
    const rope = ropeLoop(a, b, cablePts, 1.4)
    const parts: Part[] = []
    cableParts(rope.up, 0.025, '#2c2f36', parts)
    cableParts(rope.down, 0.025, '#2c2f36', parts)
    // bottom drive house and top return wheel
    const house = (p: { x: number; y: number; z: number }, top: boolean) => {
      const g = groundHeight(p.x, p.z)
      const c = Math.cos(yaw), s = Math.sin(yaw)
      const at = (lx: number, ly: number, lz: number, y0 = g): V3 => [p.x + lz * s + lx * c, y0 + ly, p.z + lz * c - lx * s]
      /** a leg's foot, on the snow where it stands (the top house stands on Ridge Road's bank), 0.15 m into it */
      const foot = (lx: number, lz: number): V3 => {
        const f = at(lx, 0, lz)
        f[1] = groundHeight(f[0], f[2]) - 0.15
        return f
      }
      const apex = at(0, top ? 5.6 : 4.6, 0)
      parts.push({ geo: torusGeo(0.08, 20), color: C.steelLight, pos: at(0, top ? 5.2 : 4.2, 0), rot: [Math.PI / 2, 0, 0], scale: [1.4, 1.4, 1.4] })
      parts.push(beam(foot(0, top ? 1.2 : -1.2), apex, 0.3, C.steel))
      parts.push(beam(foot(-1.2, 0), apex, 0.22, C.steel))
      parts.push(beam(foot(1.2, 0), apex, 0.22, C.steel))
      if (!top) {
        // the drive house sits on its lowest corner's snow (its uphill side sinks in)
        const cx = at(3.2, 0, -2)
        let b = Infinity
        for (const [lx, lz] of [[1.9, -3.2], [4.5, -3.2], [1.9, -0.8], [4.5, -0.8]]) {
          const q = at(lx, 0, lz)
          b = Math.min(b, groundHeight(q[0], q[2]))
        }
        parts.push(box([2.6, 2.4, 2.4], C.wood, at(3.2, 1.2, -2, b), [0, yaw, 0]))
        parts.push(box([3.0, 0.3, 2.8], C.snow, at(3.2, 2.55, -2, b), [0, yaw, 0]))
        parts.push(box([0.9, 0.7, 0.04], '#ffc777', at(3.2, 1.5, -0.78, b), [0, yaw, 0], { glow: true, intensity: 2 }))
        colliders.push({ kind: 'box', x: cx[0], y: b + 1.2, z: cx[2], hx: 1.3, hy: 1.2, hz: 1.2, ry: yaw })
      }
    }
    house(p0, false)
    house(p1, true)
    return { towers, rope, cables: buildProp(parts), colliders }
  }
})


