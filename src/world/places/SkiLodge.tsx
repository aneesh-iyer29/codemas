/**
 * The Ski Lodge (POI of sector 3): the Pine Peak Lodge, a two-storey timber chalet on a wraparound sun deck
 * with a balcony, a giant glowing gable window and fairy lights along the eaves; a fire pit with log benches
 * in front of it; the bottom station of the Pine Peak Express chairlift (its bullwheel turns with the chairs
 * the sector sends round it), a loading platform, the liftie's shack, a rope maze and a siding with parked
 * chairs; the ticket booth, the ski rental shed, the snowcat garage with its groomer half out of the door,
 * racks, boards, benches, lamps, a snowman and firs round the edge of the pad.
 *
 * POI-local frame: origin at the pad centre, +Z toward the tree (the arrival side), local x = world z. The
 * sector's chairlift line runs at local x = 10 (world z = 10) uphill toward −Z from the bullwheel here.
 *
 * Everything static is merged with buildProp/bake into a handful of meshes (a few draw calls in all).
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { RigidBody } from '@react-three/rapier'
import { Detail, FONT_DISPLAY, type HidingSpot, NameSign } from './kit'
import { buildProp, type Item, type Part, type Prop, PropInstances, PropMesh, type Shape, StaticColliders } from '../sectors/scatter'
import { LIFT } from '../sectors/biomes/ski'
import { LIFT_TIMING } from '../sectors/ski/liftTiming'
import { worldSec } from '../../lib/worldTime'
import { bake } from '../sectors/ski/bake'
import { ball, beam, box, C, cone, cyl, domeGeo, rod, torusGeo, type V3 } from '../sectors/ski/parts'
import { benchProp, boardProp, firProp, lampProp, mapBoardProp, picnicProp, signpostProp, skiRackProp, tobogganBoxProp } from '../sectors/ski/props'
import { chairParts, groomerProp, loungerProp, snowmanProp } from '../sectors/ski/structures'
import { umbrellaProp, woodpileProp } from '../sectors/ski/places'
import { puffGeometry, SMOKE_PUFFS, softPuffMaterial, WIND, writeSmoke } from '../sectors/ski/puff'

// ---------------------------------------------------------------------------------------------------------
// Layout (POI-local)

/** Deck top height (the lodge's floor level). */
const DY = 0.55
/** The lodge's main block (walls), its eaves height and ridge. */
const LO = { x0: -23, x1: -7, z0: -12, z1: -1, plinth: 1.3, wall: 4.3, ridge: 11.2, over: 0.9 }
const LCX = (LO.x0 + LO.x1) / 2
const LCZ = (LO.z0 + LO.z1) / 2
/** The wraparound deck. */
const DECK = { x0: -25.5, x1: -4.5, z0: -13.5, z1: 5.2 }
/** The chairlift's bottom bullwheel: exactly where the sector's rope loop turns (world (334, 4.2, 10)). */
const WHEEL = { x: LIFT.z, y: LIFT.wheelY, z: 330 - LIFT.x0, r: LIFT.gauge }
/** The chair siding: a short rail with two spare chairs hanging from it. */
const SIDING = { x: 4, rail: 4.2, chairs: [-2.6, -4.8] }
const GRIP_Y = SIDING.rail - 0.08 - 0.13
const SEAT_TOP = GRIP_Y - 2.9
const RACK = { x: 3.5, z: 12.5 }
const FIRE = { x: -14, z: 11.5 }
const CHIMNEY: V3 = [LO.x1 - 3.5, 12.95, LCZ - 1.5]

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'chair', label: 'On the parked chairlift seat', x: SIDING.x, y: +SEAT_TOP.toFixed(2), z: SIDING.chairs[0] + 0.45 },
  { id: 'ski-rack', label: 'Behind the ski rack', x: RACK.x, y: 0, z: RACK.z - 0.9 },
  { id: 'deck', label: 'Between the deck chairs', x: -8.5, y: DY, z: 3.0 },
]

// ---------------------------------------------------------------------------------------------------------
// Helpers

const lazy = <T,>(make: () => T) => {
  let v: T | null = null
  return () => (v ??= make())
}
const WARM = '#ffc777'
const STONE = '#8a8c95'
const ROOF = '#5b3324'
const LIGHTS = ['#ffcf6a', '#ff6a5a', '#7fd0ff', '#9dff8a', '#ffb0e0']

/** A flat slab whose underside runs from (ax, ay) to (bx, by) in the x/y plane, `depth` deep around zc. */
function slab(ax: number, ay: number, bx: number, by: number, t: number, depth: number, zc: number, color: string, lift = 0): Part {
  const a = Math.atan2(by - ay, bx - ax), len = Math.hypot(bx - ax, by - ay)
  const nx = -Math.sin(a), ny = Math.cos(a)
  return box([len, t, depth], color, [(ax + bx) / 2 + nx * (t / 2 + lift), (ay + by) / 2 + ny * (t / 2 + lift), zc], [0, 0, a])
}
/** A window: glowing pane, cross bars, green shutters and a sill, on a wall facing +Z (rotate for others). */
function windowParts(x: number, y: number, z: number, w: number, h: number, ry = 0): Part[] {
  const c = Math.cos(ry), s = Math.sin(ry)
  const at = (lx: number, ly: number, lz: number): V3 => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c]
  return [
    box([w, h, 0.05], WARM, at(0, 0, 0.03), [0, ry, 0], { glow: true, intensity: 2.1 }),
    box([0.07, h, 0.06], C.woodDark, at(0, 0, 0.06), [0, ry, 0]),
    box([w, 0.07, 0.06], C.woodDark, at(0, 0, 0.06), [0, ry, 0]),
    box([w + 0.16, 0.1, 0.08], C.woodDark, at(0, h / 2 + 0.05, 0.05), [0, ry, 0]),
    box([w + 0.24, 0.14, 0.28], C.woodDark, at(0, -h / 2 - 0.07, 0.12), [0, ry, 0]),
    box([w * 0.42, h + 0.1, 0.06], C.shutter, at(-(w * 0.71 + 0.05), 0, 0.05), [0, ry, 0]),
    box([w * 0.42, h + 0.1, 0.06], C.shutter, at(w * 0.71 + 0.05, 0, 0.05), [0, ry, 0]),
  ]
}
/** A sagging string of little flags (or fairy lights when glow) from a to b. */
function flagString(a: V3, b: V3, sag: number, n: number, glow = false): Part[] {
  const out: Part[] = []
  let prev = a
  for (let i = 1; i <= n; i++) {
    const t = i / n
    const p: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]
    out.push(rod(prev, p, 0.012, C.steelDark, 3))
    const m: V3 = [(prev[0] + p[0]) / 2, (prev[1] + p[1]) / 2, (prev[2] + p[2]) / 2]
    const yaw = Math.atan2(b[0] - a[0], b[2] - a[2]) + Math.PI / 2
    if (glow) out.push(box([0.09, 0.09, 0.09], LIGHTS[i % LIGHTS.length], [m[0], m[1] - 0.06, m[2]], [0, 0, 0], { glow: true, intensity: 2.6 }))
    else out.push(cone(0.16, 0.34, LIGHTS[i % LIGHTS.length], [m[0], m[1] - 0.2, m[2]], [Math.PI, yaw, 0], 3))
    prev = p
  }
  return out
}
const at = (prop: Prop, x: number, y: number, z: number, ry = 0, s?: number, color?: string) => ({ prop, item: { x, y, z, ry, s, color } as Item })

// ---------------------------------------------------------------------------------------------------------
// The lodge on its deck

const lodgeProp = lazy(() => {
  const p: Part[] = []
  const { x0, x1, z0, z1, plinth, wall, ridge, over } = LO
  const w = x1 - x0, d = z1 - z0
  // deck body (its top surface is the bare wooden floor, drawn without snow) and skirt
  p.push(box([DECK.x1 - DECK.x0, DY - 0.05, DECK.z1 - DECK.z0], C.woodDark, [(DECK.x0 + DECK.x1) / 2, (DY - 0.05) / 2, (DECK.z0 + DECK.z1) / 2]))
  // stone plinth with a course of blocks showing above the deck, log walls, corner posts
  p.push(box([w + 0.3, plinth, d + 0.3], STONE, [LCX, plinth / 2, LCZ]))
  for (let i = 0; i < 20; i++) {
    for (const row of [0, 1]) {
      let bx = x0 + 0.45 + i * 0.8 + row * 0.4
      if (bx > x1 - 0.3) bx -= 0.4
      if (Math.abs(bx - LCX) < 1.25) continue
      p.push(box([0.72, 0.3, 0.07], (i + row) % 3 ? '#9a9ca6' : '#767882', [bx, DY + 0.22 + row * 0.36, z1 + 0.17]))
    }
  }
  p.push(box([w, wall - plinth, d], C.wood, [LCX, (plinth + wall) / 2, LCZ]))
  for (let y = plinth + 0.3; y < wall; y += 0.38) {
    p.push(box([w + 0.12, 0.09, 0.06], C.woodDark, [LCX, y, z1 + 0.03]))
    p.push(box([w + 0.12, 0.09, 0.06], C.woodDark, [LCX, y, z0 - 0.03]))
    for (const x of [x0 - 0.03, x1 + 0.03]) p.push(box([0.06, 0.09, d + 0.12], C.woodDark, [x, y, LCZ]))
  }
  for (const x of [x0, x1]) for (const z of [z0, z1]) p.push(box([0.42, wall - plinth + 0.1, 0.42], C.woodDark, [x, (plinth + wall) / 2, z]))
  // front: door with a wreath, four windows; side and back windows
  p.push(box([1.5, 2.35, 0.1], C.shutter, [LCX, DY + 1.18, z1 + 0.21]))
  p.push(box([0.9, 0.4, 0.05], WARM, [LCX, DY + 2.0, z1 + 0.28], [0, 0, 0], { glow: true, intensity: 2.2 }))
  p.push(box([1.8, 0.14, 0.14], C.woodDark, [LCX, DY + 2.42, z1 + 0.24]))
  p.push({ geo: torusGeo(0.28, 14), color: '#2f6b3a', pos: [LCX, DY + 3.05, z1 + 0.14], scale: [0.42, 0.42, 0.42] })
  p.push(box([0.22, 0.16, 0.05], C.red, [LCX, DY + 2.82, z1 + 0.22]))
  for (const dx of [-6, -3.2, 3.2, 6]) p.push(...windowParts(LCX + dx, 2.55, z1 + 0.05, 1.4, 1.25))
  for (const dz of [-3.2, 1.6]) {
    p.push(...windowParts(x1 + 0.05, 2.55, LCZ + dz, 1.3, 1.2, Math.PI / 2))
    p.push(...windowParts(x0 - 0.05, 2.55, LCZ + dz, 1.3, 1.2, -Math.PI / 2))
  }
  for (const dx of [-4, 4]) p.push(...windowParts(LCX + dx, 2.55, z0 - 0.05, 1.3, 1.2, Math.PI))
  // the gable storey (ridge along z), board-and-batten front, big glowing gable window, balcony
  const H = ridge - wall
  const tri = new THREE.Shape()
  tri.moveTo(-w / 2, 0)
  tri.lineTo(w / 2, 0)
  tri.lineTo(0, H)
  tri.closePath()
  const gg = new THREE.ExtrudeGeometry(tri, { depth: d, bevelEnabled: false })
  p.push({ geo: gg, color: C.woodLight, pos: [LCX, wall, z0] })
  for (let x = -w / 2 + 0.55; x < w / 2; x += 0.55) {
    const h = H * (1 - Math.abs(x) / (w / 2)) - 0.1
    if (h > 0.2) p.push(box([0.07, h, 0.05], C.wood, [LCX + x, wall + h / 2, z1 + 0.03]))
  }
  // the back gable: battens and a pair of attic windows
  for (let x = -w / 2 + 0.55; x < w / 2; x += 0.55) {
    const h = H * (1 - Math.abs(x) / (w / 2)) - 0.1
    if (h > 0.2) p.push(box([0.07, h, 0.05], C.wood, [LCX + x, wall + h / 2, z0 - 0.03]))
  }
  for (const s of [-1, 1]) p.push(...windowParts(LCX + s * 1.6, wall + 2.0, z0 - 0.04, 1.1, 1.5, Math.PI))
  p.push(box([2.3, 3.7, 0.05], '#ffd089', [LCX, wall + 2.15, z1 + 0.07], [0, 0, 0], { glow: true, intensity: 2.3 }))
  for (const dx of [-0.39, 0.39]) p.push(box([0.07, 3.7, 0.07], C.woodDark, [LCX + dx, wall + 2.15, z1 + 0.1]))
  for (const dy of [0.9, 2.1, 3.3]) p.push(box([2.3, 0.07, 0.07], C.woodDark, [LCX, wall + dy, z1 + 0.1]))
  p.push(box([2.6, 0.14, 0.12], C.woodDark, [LCX, wall + 4.05, z1 + 0.08]))
  for (const s of [-1, 1]) p.push(...windowParts(LCX + s * 3.7, wall + 1.25, z1 + 0.04, 1.2, 1.6))
  // balcony on brackets, balusters, rails
  const bz = z1 + 0.95
  p.push(box([10.4, 0.24, 1.9], C.woodDark, [LCX, wall + 0.08, bz]))
  for (let x = -5; x <= 5.001; x += 0.26) p.push(box([0.13, 0.9, 0.04], C.woodLight, [LCX + x, wall + 0.65, z1 + 1.86]))
  for (const y of [wall + 0.24, wall + 1.1]) p.push(box([10.4, 0.1, 0.12], C.woodDark, [LCX, y, z1 + 1.86]))
  for (const s of [-1, 1]) {
    for (let zz = z1 + 0.2; zz < z1 + 1.8; zz += 0.26) p.push(box([0.04, 0.9, 0.13], C.woodLight, [LCX + s * 5.16, wall + 0.65, zz]))
    p.push(box([0.12, 0.1, 1.9], C.woodDark, [LCX + s * 5.16, wall + 1.1, bz]))
    // porch posts holding the balcony
    p.push(box([0.3, wall - DY, 0.3], C.woodDark, [LCX + s * 4.9, (wall + DY) / 2, z1 + 1.7]))
    p.push(beam([LCX + s * 4.9, wall - 1.1, z1 + 1.7], [LCX + s * 4.0, wall - 0.05, z1 + 1.7], 0.16, C.woodDark))
  }
  // the lodge's name board hangs on the balcony rail (its text is a drei Text)
  p.push(box([6.6, 0.8, 0.1], C.woodDark, [LCX, wall + 0.72, z1 + 1.95]))
  p.push(box([6.8, 0.1, 0.14], C.snow, [LCX, wall + 1.16, z1 + 1.95]))
  // roof: two slabs from the eaves to the ridge, a snow blanket, ridge cap, fascia boards
  const a = Math.atan2(H, w / 2)
  const ex = Math.cos(a) * over, ey = Math.sin(a) * over
  const depth = d + 2.2
  p.push(slab(x0 - ex, wall - ey, LCX, ridge, 0.35, depth, LCZ, ROOF))
  p.push(slab(LCX, ridge, x1 + ex, wall - ey, 0.35, depth, LCZ, ROOF))
  p.push(slab(x0 - ex + 0.1, wall - ey + 0.1, LCX, ridge, 0.3, depth - 0.2, LCZ, C.snow, 0.35))
  p.push(slab(LCX, ridge, x1 + ex - 0.1, wall - ey + 0.1, 0.3, depth - 0.2, LCZ, C.snow, 0.35))
  p.push(box([0.7, 0.4, depth], C.snow, [LCX, ridge + 0.62, LCZ]))
  const fz = LCZ + depth / 2
  p.push(slab(x0 - ex, wall - ey, LCX, ridge, 0.5, 0.16, fz + 0.06, C.woodDark, -0.1))
  p.push(slab(LCX, ridge, x1 + ex, wall - ey, 0.5, 0.16, fz + 0.06, C.woodDark, -0.1))
  // fairy lights along the front eaves
  p.push(...flagString([x0 - ex, wall - ey - 0.05, fz + 0.16], [LCX, ridge - 0.1, fz + 0.16], 0.25, 18, true))
  p.push(...flagString([LCX, ridge - 0.1, fz + 0.16], [x1 + ex, wall - ey - 0.05, fz + 0.16], 0.25, 18, true))
  // stone chimney
  p.push(box([1.25, 6.2, 1.25], '#6f717a', [CHIMNEY[0], CHIMNEY[1] - 3.35, CHIMNEY[2]]))
  p.push(box([1.5, 0.22, 1.5], C.rockDark, [CHIMNEY[0], CHIMNEY[1] - 0.15, CHIMNEY[2]]))
  // deck railing with lanterns on the corner posts; gaps for the front and side stairs
  const rail = (ax: number, az: number, bx: number, bz: number) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 1.8))
    const yaw = Math.atan2(bz - az, bx - ax)
    for (let i = 0; i <= n; i++) p.push(box([0.13, 1.0, 0.13], C.woodDark, [ax + ((bx - ax) * i) / n, DY + 0.5, az + ((bz - az) * i) / n]))
    for (const y of [DY + 0.98, DY + 0.5]) p.push(box([len, 0.09, 0.1], C.woodLight, [(ax + bx) / 2, y, (az + bz) / 2], [0, -yaw, 0]))
  }
  rail(DECK.x0, DECK.z1, -16.5, DECK.z1)
  rail(-13.5, DECK.z1, DECK.x1, DECK.z1)
  rail(DECK.x0, DECK.z0, DECK.x0, DECK.z1)
  rail(DECK.x1, DECK.z0, DECK.x1, 0.8)
  rail(DECK.x1, 3.6, DECK.x1, DECK.z1)
  rail(DECK.x0, DECK.z0, DECK.x1, DECK.z0)
  for (const [x, z] of [
    [DECK.x0, DECK.z1],
    [-16.5, DECK.z1],
    [-13.5, DECK.z1],
    [DECK.x1, DECK.z1],
  ] as [number, number][]) {
    p.push(box([0.26, 0.32, 0.26], C.black, [x, DY + 1.18, z]))
    p.push(box([0.18, 0.24, 0.18], '#ffcf8a', [x, DY + 1.18, z], [0, 0, 0], { glow: true, intensity: 2.6 }))
  }
  // steps up to the deck
  p.push(box([3, 0.28, 0.6], C.woodLight, [-15, 0.14, DECK.z1 + 0.3]))
  p.push(box([0.6, 0.28, 2.8], C.woodLight, [DECK.x1 + 0.3, 0.14, 2.2]))
  return buildProp(p)
})

/** Surfaces drawn without snow: the deck floor (with board seams) and the loading platform. */
const bareProp = lazy(() => {
  const p: Part[] = []
  p.push(box([DECK.x1 - DECK.x0, 0.05, DECK.z1 - DECK.z0], C.woodLight, [(DECK.x0 + DECK.x1) / 2, DY - 0.025, (DECK.z0 + DECK.z1) / 2]))
  for (let x = DECK.x0 + 0.62; x < DECK.x1; x += 0.62) p.push(box([0.035, 0.01, DECK.z1 - DECK.z0 - 0.1], '#8a5c38', [x, DY + 0.003, (DECK.z0 + DECK.z1) / 2]))
  // loading platform under the uphill line: rubber mat, yellow load line
  p.push(box([3.0, 0.3, 5.7], C.woodLight, [12.1, 0.15, -3.65]))
  p.push(box([2.2, 0.02, 3.4], C.rubber, [12.1, 0.31, -3.4]))
  p.push(box([2.6, 0.025, 0.16], C.yellow, [12.1, 0.32, -4.9]))
  // the garage floor seen through its door
  p.push(box([5.8, 0.04, 3], C.concrete, [23.5, 0.02, -10.4]))
  return buildProp(p)
})

// ---------------------------------------------------------------------------------------------------------
// The chairlift's bottom station

const stationProp = lazy(() => {
  const p: Part[] = []
  const { x, z } = WHEEL
  const red = '#c8402f'
  // footing and the main column under the bullwheel hub
  p.push(box([2.4, 0.4, 2.4], C.concrete, [x, 0.2, z]))
  p.push(box([0.95, WHEEL.y - 0.6, 0.95], red, [x, 0.4 + (WHEEL.y - 0.6) / 2, z]))
  p.push(box([1.0, 0.25, 1.0], C.white, [x, 2.2, z]))
  // four legs out wide of the chair path, braced, carrying the cowling
  const cw = { x0: x - 2.8, x1: x + 2.8, z0: z - 3.4, z1: z + 2.7, y0: WHEEL.y + 0.55, y1: WHEEL.y + 2.05 }
  for (const lx of [-1, 1])
    for (const lz of [cw.z0 + 0.6, cw.z1 - 0.5]) {
      const fx = x + lx * 3.7
      p.push(box([0.7, 0.3, 0.7], C.concrete, [fx, 0.15, lz]))
      p.push(beam([fx, 0.2, lz], [x + lx * 2.75, cw.y0, lz], 0.3, C.steelDark))
    }
  for (const lx of [-1, 1]) p.push(beam([x + lx * 3.5, 1.2, cw.z0 + 0.6], [x + lx * 3.2, 3.4, cw.z1 - 0.5], 0.12, C.steel))
  // cowling over the wheel, its stripe and the name board, roof with snow
  p.push(box([cw.x1 - cw.x0, cw.y1 - cw.y0, cw.z1 - cw.z0], red, [x, (cw.y0 + cw.y1) / 2, (cw.z0 + cw.z1) / 2]))
  p.push(box([cw.x1 - cw.x0 + 0.04, 0.22, cw.z1 - cw.z0 + 0.04], C.white, [x, cw.y0 + 0.3, (cw.z0 + cw.z1) / 2]))
  p.push(box([cw.x1 - cw.x0 - 0.2, 0.08, cw.z1 - cw.z0 - 0.2], C.steelDark, [x, cw.y0 - 0.04, (cw.z0 + cw.z1) / 2]))
  p.push(box([4.9, 0.7, 0.06], C.white, [x, cw.y0 + 0.92, cw.z1 + 0.03]))
  p.push(box([cw.x1 - cw.x0 + 0.4, 0.2, cw.z1 - cw.z0 + 0.4], C.steelDark, [x, cw.y1 + 0.1, (cw.z0 + cw.z1) / 2]))
  p.push(box([cw.x1 - cw.x0 + 0.5, 0.32, cw.z1 - cw.z0 + 0.5], C.snow, [x, cw.y1 + 0.36, (cw.z0 + cw.z1) / 2]))
  // drive house on top, with lit windows and a vent
  p.push(box([4.2, 1.5, 3.0], C.steelLight, [x, cw.y1 + 1.0, cw.z0 + 1.6]))
  for (const dx of [-1.1, 1.1]) p.push(box([0.9, 0.5, 0.05], WARM, [x + dx, cw.y1 + 1.15, cw.z0 + 3.12], [0, 0, 0], { glow: true, intensity: 2 }))
  p.push(box([4.5, 0.25, 3.3], C.snow, [x, cw.y1 + 1.86, cw.z0 + 1.6]))
  p.push(cyl(0.22, 1.0, C.steelDark, [x - 1.4, cw.y1 + 2.3, cw.z0 + 0.8], [0, 0, 0], 8))
  // the liftie's shack beside the loading platform
  const hx = 15.4, hz = -3.8
  p.push(box([2.4, 2.6, 2.8], C.white, [hx, 1.3, hz]))
  p.push(box([2.44, 0.5, 2.84], red, [hx, 0.25, hz]))
  for (const [px, pz, sx, sz] of [
    [hx - 1.22, hz, 0.05, 2.0],
    [hx, hz + 1.42, 1.7, 0.05],
    [hx + 1.22, hz - 0.5, 0.05, 1.0],
  ] as [number, number, number, number][])
    p.push(box([sx, 0.95, sz], WARM, [px, 1.7, pz], [0, 0, 0], { glow: true, intensity: 1.9 }))
  p.push(box([0.06, 1.9, 0.9], C.shutter, [hx + 1.23, 0.95 + 0.25, hz + 0.75]))
  p.push(box([2.8, 0.18, 3.2], C.steelDark, [hx, 2.68, hz]))
  p.push(box([2.9, 0.28, 3.3], C.snow, [hx, 2.86, hz]))
  p.push(cyl(0.06, 0.8, C.steelDark, [hx - 0.7, 3.2, hz - 0.9], [0, 0, 0], 6))
  // rope maze in front of the platform: striped posts and red ropes in a zig-zag
  const rows = [10.6, 12.2, 13.8, 15.4]
  for (let i = 0; i < rows.length; i++) {
    const rx = rows[i]
    for (const pz of [0.2, 2.6, 5.0, 7.4]) {
      p.push(cyl(0.05, 1.0, i % 2 ? C.blue : C.white, [rx, 0.5, pz], [0, 0, 0], 6))
      p.push(cyl(0.12, 0.08, C.black, [rx, 0.04, pz], [0, 0, 0], 8))
      p.push(ball(0.07, C.yellow, [rx, 1.04, pz]))
    }
    const z0 = i === 0 || i === 3 ? 0.2 : i === 1 ? 1.6 : 0.2
    const z1 = i === 2 ? 6.0 : 7.4
    p.push(box([0.035, 0.035, z1 - z0], C.red, [rx, 0.9, (z0 + z1) / 2]))
  }
  // the chair siding: a gantry with a rail and two spare chairs (the lower one is a hiding place)
  for (const gz of [-7.2, -1.2]) {
    for (const gx of [SIDING.x - 1, SIDING.x + 1]) {
      p.push(cyl(0.12, SIDING.rail + 0.1, C.steelDark, [gx, (SIDING.rail + 0.1) / 2, gz], [0, 0, 0], 8))
      p.push(box([0.5, 0.2, 0.5], C.concrete, [gx, 0.1, gz]))
    }
    p.push(box([2.3, 0.2, 0.2], C.steelDark, [SIDING.x, SIDING.rail + 0.12, gz]))
  }
  p.push(box([0.14, 0.16, 6.6], C.steelLight, [SIDING.x, SIDING.rail, -4.2]))
  for (const gz of SIDING.chairs) for (const part of chairParts()) p.push({ ...part, pos: [(part.pos?.[0] ?? 0) + SIDING.x, (part.pos?.[1] ?? 0) + GRIP_Y, (part.pos?.[2] ?? 0) + gz] })
  return buildProp(p)
})

/** The bullwheel (turns with the rope; drawn on its own so it can spin). */
const wheelProp = lazy(() => {
  const p: Part[] = [{ geo: torusGeo(0.06, 32), color: C.steelLight, rot: [Math.PI / 2, 0, 0], scale: [WHEEL.r, WHEEL.r, WHEEL.r * 1.6] }]
  p.push({ geo: torusGeo(0.05, 32), color: C.rubber, pos: [0, 0.08, 0], rot: [Math.PI / 2, 0, 0], scale: [WHEEL.r - 0.05, WHEEL.r - 0.05, WHEEL.r] })
  for (let i = 0; i < 4; i++) p.push(box([WHEEL.r * 2 - 0.1, 0.1, 0.14], C.steel, [0, 0, 0], [0, (i * Math.PI) / 4, 0]))
  p.push(cyl(0.42, 0.5, C.steelDark, [0, 0, 0], [0, 0, 0], 12))
  p.push(cyl(0.2, 0.62, C.yellow, [0, 0, 0], [0, 0, 0], 8))
  return buildProp(p)
})

// ---------------------------------------------------------------------------------------------------------
// Ticket booth, rental shed, snowcat garage, lamps

/** A gabled timber shed (ridge along x) with a counter window in its +Z face; colours by role. */
function shedParts(cx: number, cz: number, w: number, d: number, wall: number, color: string, counter: number): Part[] {
  const p: Part[] = []
  p.push(box([w + 0.2, 0.4, d + 0.2], C.rockDark, [cx, 0.2, cz]))
  p.push(box([w, wall, d], color, [cx, 0.4 + wall / 2, cz]))
  for (let y = 0.8; y < wall + 0.3; y += 0.4) {
    p.push(box([w + 0.1, 0.07, 0.05], C.woodDark, [cx, y, cz + d / 2 + 0.02]))
    p.push(box([w + 0.1, 0.07, 0.05], C.woodDark, [cx, y, cz - d / 2 - 0.02]))
  }
  const pitch = 0.55, half = d / 2 + 0.5, rise = Math.tan(pitch) * (d / 2)
  const tri = new THREE.Shape()
  tri.moveTo(-d / 2, 0)
  tri.lineTo(d / 2, 0)
  tri.lineTo(0, rise)
  tri.closePath()
  const gg = new THREE.ExtrudeGeometry(tri, { depth: w, bevelEnabled: false })
  gg.translate(0, 0, -w / 2)
  const top = 0.4 + wall
  p.push({ geo: gg, color, pos: [cx, top, cz], rot: [0, Math.PI / 2, 0] })
  const sl = half / Math.cos(pitch)
  for (const s of [-1, 1]) {
    p.push(box([w + 0.9, 0.22, sl + 0.1], ROOF, [cx, top + rise / 2 - 0.02, cz + (s * half) / 2], [s * pitch, 0, 0]))
    p.push(box([w + 0.95, 0.22, sl], C.snow, [cx, top + rise / 2 + 0.18, cz + (s * half) / 2 - s * 0.04], [s * pitch, 0, 0]))
  }
  // counter window with a shelf and an awning
  p.push(box([counter, 1.15, 0.05], WARM, [cx, 1.75, cz + d / 2 + 0.03], [0, 0, 0], { glow: true, intensity: 2 }))
  p.push(box([counter + 0.3, 0.1, 0.5], C.woodLight, [cx, 1.12, cz + d / 2 + 0.25]))
  p.push(box([counter + 0.6, 0.08, 0.9], C.red, [cx, 2.55, cz + d / 2 + 0.42], [0.35, 0, 0]))
  for (let i = 0; i < Math.round(counter / 0.5); i++) p.push(box([0.25, 0.09, 0.92], C.white, [cx - counter / 2 + 0.25 + i * 0.5, 2.56, cz + d / 2 + 0.42], [0.35, 0, 0]))
  return p
}

const outbuildingsProp = lazy(() => {
  const p: Part[] = []
  // ticket booth at the maze entrance: sign board above its counter (text drawn separately)
  p.push(...shedParts(16.8, 9.4, 2.8, 2.2, 2.4, C.wood, 1.6))
  p.push(box([2.6, 0.55, 0.08], C.woodDark, [16.8, 3.9, 9.45]))
  for (const s of [-1, 1]) p.push(box([0.08, 0.6, 0.08], C.woodDark, [16.8 + s * 1.1, 3.45, 9.4]))
  p.push(box([0.7, 1.0, 0.05], '#f1e6cf', [18.23, 1.75, 9.4], [0, Math.PI / 2, 0]))
  for (let i = 0; i < 4; i++) p.push(box([0.5, 0.06, 0.02], C.blue, [18.27, 2.05 - i * 0.18, 9.4], [0, Math.PI / 2, 0]))
  // the ski rental shed: wide counter, sign board, boards on the wall, skis on the gable
  p.push(...shedParts(23, 4.6, 8, 5.2, 3.0, C.wood, 4.2))
  p.push(box([4.4, 0.65, 0.08], C.woodDark, [23, 5.45, 4.65]))
  for (const s of [-1, 1]) p.push(box([0.1, 0.7, 0.1], C.woodDark, [23 + s * 1.9, 4.95, 4.6]))
  for (const s of [-1, 1]) p.push(...windowParts(23 + s * 3.2, 1.9, 7.2, 0.9, 0.9))
  const bcols = [C.pink, C.orange, C.teal, C.yellow, C.purple]
  for (let i = 0; i < 5; i++) p.push(box([0.3, 1.45, 0.05], bcols[i], [27.08, 1.3, 2.9 + i * 0.75], [0.12, Math.PI / 2, 0]))
  for (const s of [-1, 1]) p.push(box([0.09, 1.9, 0.04], s > 0 ? C.red : C.blue, [23 + s * 0.12, 4.75, 7.45], [0, 0, s * 0.42]))
  // the snowcat garage: corrugated walls, low roof, open door with a lit interior, hazard edging
  const g = { cx: 23.5, cz: -15, w: 10, d: 12, h: 6 }
  p.push(box([g.w + 0.3, 0.35, g.d + 0.3], C.concrete, [g.cx, 0.17, g.cz]))
  p.push(box([g.w, g.h, g.d], C.steelLight, [g.cx, g.h / 2, g.cz]))
  for (let i = 0; i <= 20; i++) {
    const t = -g.d / 2 + (i * g.d) / 20
    for (const s of [-1, 1]) p.push(box([0.06, g.h - 0.2, 0.12], C.steel, [g.cx + s * (g.w / 2 + 0.03), g.h / 2, g.cz + t]))
  }
  for (let i = 0; i <= 16; i++) {
    const x = g.cx - g.w / 2 + (i * g.w) / 16
    if (Math.abs(x - g.cx) > 3.1) p.push(box([0.12, g.h - 0.2, 0.06], C.steel, [x, g.h / 2, g.cz + g.d / 2 + 0.03]))
    p.push(box([0.12, g.h - 0.2, 0.06], C.steel, [x, g.h / 2, g.cz - g.d / 2 - 0.03]))
  }
  p.push(box([6.0, 4.5, 0.08], '#1d1e24', [g.cx, 2.25, g.cz + g.d / 2 + 0.02]))
  p.push(box([5.4, 0.12, 0.05], '#fff1c9', [g.cx, 4.2, g.cz + g.d / 2 - 0.2], [0, 0, 0], { glow: true, intensity: 2.4 }))
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++) p.push(box([0.2, 0.5, 0.1], i % 2 ? C.black : C.yellow, [g.cx + s * 3.08, 0.25 + i * 0.5, g.cz + g.d / 2 + 0.06]))
  p.push(cyl(0.32, 6.3, C.steelDark, [g.cx, 4.75, g.cz + g.d / 2 + 0.25], [0, 0, Math.PI / 2], 10))
  p.push(slab(g.cx - g.w / 2 - 0.5, g.h - 0.1, g.cx, g.h + 1.4, 0.25, g.d + 0.8, g.cz, C.steelDark))
  p.push(slab(g.cx, g.h + 1.4, g.cx + g.w / 2 + 0.5, g.h - 0.1, 0.25, g.d + 0.8, g.cz, C.steelDark))
  p.push(slab(g.cx - g.w / 2 - 0.4, g.h, g.cx, g.h + 1.5, 0.28, g.d + 0.6, g.cz, C.snow, 0.25))
  p.push(slab(g.cx, g.h + 1.5, g.cx + g.w / 2 + 0.4, g.h, 0.28, g.d + 0.6, g.cz, C.snow, 0.25))
  const gt = new THREE.Shape()
  gt.moveTo(-g.w / 2, 0)
  gt.lineTo(g.w / 2, 0)
  gt.lineTo(0, 1.45)
  gt.closePath()
  p.push({ geo: new THREE.ExtrudeGeometry(gt, { depth: g.d, bevelEnabled: false }), color: C.steelLight, pos: [g.cx, g.h, g.cz - g.d / 2] })
  p.push(box([0.9, 0.9, 0.05], '#ffd28f', [g.cx - g.w / 2 - 0.03, 2.6, g.cz + 2], [0, Math.PI / 2, 0], { glow: true, intensity: 1.8 }))
  // fuel tank on saddles
  p.push(cyl(0.9, 3.6, C.red, [30.6, 1.15, -10], [Math.PI / 2, 0, 0], 14))
  for (const dz of [-1.2, 1.2]) p.push(box([1.5, 0.5, 0.3], C.steelDark, [30.6, 0.25, -10 + dz]))
  p.push(box([0.5, 0.06, 0.5], C.white, [30.6, 2.06, -10]))
  const parts = [{ prop: buildProp(p), item: { x: 0, y: 0, z: 0 } as Item }]
  // the snowcat, blade down, nosing out of the garage door
  parts.push(at(groomerProp(), 23.5, 0, -5.6, 0))
  // lamps round the plaza and along the way in
  const lamps: [number, number][] = [
    [-3.6, 25],
    [3.6, 31],
    [-3.6, 37],
    [3.6, 42],
    [-26.5, 8.5],
    [-6.2, 15.5],
    [6.8, 11],
    [18.2, 14.2],
    [28.5, 9.5],
    [6.2, -0.8],
    [17.4, 0.4],
    [-27.5, -9],
    [17.8, -7.6],
  ]
  for (const [lx, lz] of lamps) parts.push(at(lampProp(), lx, -0.05, lz, lx))
  return bake(parts, 0, 0, 0)
})

// ---------------------------------------------------------------------------------------------------------
// Clutter: fire pit, deck furniture, racks, benches, boards, snowman, woodpile, bunting, snow banks

const clutterProp = lazy(() => {
  const p: Part[] = []
  // fire pit: a ring of stones, embers, a teepee of logs; four log benches round it
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    p.push(ball([0.36, 0.26, 0.3], i % 2 ? '#7e808a' : '#6a6c75', [FIRE.x + Math.cos(a) * 1.2, 0.12, FIRE.z + Math.sin(a) * 1.2], [0, a, 0]))
  }
  p.push(cyl(0.95, 0.1, '#ff7a2a', [FIRE.x, 0.1, FIRE.z], [0, 0, 0], 12, 1, { glow: true, intensity: 2.6 }))
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4
    p.push(rod([FIRE.x + Math.cos(a) * 0.75, 0.12, FIRE.z + Math.sin(a) * 0.75], [FIRE.x, 0.95, FIRE.z], 0.08, '#4a3020', 6))
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.78
    const bx = FIRE.x + Math.cos(a) * 3.3, bz = FIRE.z + Math.sin(a) * 3.3
    const yaw = -a + Math.PI / 2
    p.push(cyl(0.26, 2.2, '#8a5a36', [bx, 0.42, bz], [0, yaw, Math.PI / 2], 8))
    for (const s of [-0.75, 0.75]) p.push(cyl(0.2, 0.32, '#6e4628', [bx + Math.cos(yaw) * s, 0.16, bz - Math.sin(yaw) * s], [0, 0, 0], 7))
  }
  // bunting from the balcony to the lift cowling, and from the cowling to the rental shed
  p.push(...flagString([LO.x1 + 0.2, LO.wall + 1.2, LO.z1 + 1.8], [WHEEL.x - 2.8, WHEEL.y + 1.9, WHEEL.z + 2.7], 1.0, 22))
  p.push(...flagString([WHEEL.x + 2.8, WHEEL.y + 1.9, WHEEL.z + 2.7], [19.2, 3.6, 7.0], 0.8, 14))
  // snow banks round the edge of the plaza
  for (const [x, z, sx, sy, sz] of [
    [-30, 3, 3.2, 1.0, 2.0],
    [-29, 17, 2.6, 0.8, 1.6],
    [12.5, 21, 3.0, 0.9, 1.7],
    [-11.5, 24, 2.7, 0.8, 1.5],
    [30, 0, 2.4, 0.9, 2.2],
    [-1.5, -10, 2.2, 0.8, 1.8],
    [31.5, 17, 2.8, 1.0, 1.8],
  ] as [number, number, number, number, number][])
    p.push({ geo: domeGeo(12), color: '#eef3fb', pos: [x, -0.05, z], scale: [sx, sy, sz], rot: [0, x, 0] })
  // ornaments and a star on the little fir by the fire pit (firProp at scale XF, sunk 0.3): each bauble
  // hangs on a tier's cone a quarter of the way up it, half sunk into the boughs; the star sits on the tip
  const XF = 0.55
  let n = 0
  for (let i = 0; i < 6; i++) {
    const t = i / 6
    const R = 2.8 * (1 - t * 0.74), h = 3.0 * (1 - t * 0.32), y0 = 1.5 + t * 12.6
    const per = i < 2 ? 3 : 2
    for (let k = 0; k < per; k++, n++) {
      const a = n * 2.4 + i * 0.5
      const rr = XF * R * 0.72 * 0.93
      p.push(ball(0.15, LIGHTS[n % LIGHTS.length], [-19 + Math.cos(a) * rr, (y0 + h * 0.28) * XF - 0.3, 16 + Math.sin(a) * rr], [0, 0, 0], 1, { glow: true, intensity: 2.4 }))
    }
  }
  const tipY = 17.9 * XF - 0.3
  for (const ry of [0, Math.PI / 2]) p.push(box([0.46, 0.46, 0.07], '#ffe27a', [-19, tipY + 0.24, 16], [0, ry, Math.PI / 4], { glow: true, intensity: 3 }))
  p.push(ball(0.12, '#fff2b0', [-19, tipY + 0.24, 16], [0, 0, 0], 1, { glow: true, intensity: 3.4 }))
  const parts = [{ prop: buildProp(p), item: { x: 0, y: 0, z: 0 } as Item }]
  parts.push(at(firProp(), -19, -0.3, 16, 0.4, 0.55))
  // deck furniture: loungers, tables with umbrellas, a woodpile on the side deck
  for (const lx of [-12.2, -9.8, -7.2]) parts.push(at(loungerProp(), lx, DY - 0.02, 3.0, 0))
  for (const [tx, tz, ry] of [
    [-22.3, 1.9, 0.2],
    [-19.2, 3.5, -0.15],
  ] as [number, number, number][]) {
    parts.push(at(picnicProp(), tx, DY - 0.02, tz, ry))
    parts.push(at(umbrellaProp(), tx, DY - 0.02, tz, ry))
  }
  parts.push(at(woodpileProp(), -24.55, DY - 0.02, -6, -Math.PI / 2, 0.85))
  // racks (the one at RACK hides a gift behind it), boards stuck in the snow, benches, picnic tables
  parts.push(at(skiRackProp(), RACK.x, -0.03, RACK.z, 0))
  parts.push(at(skiRackProp(), 9.2, -0.03, 9.4, 0))
  parts.push(at(skiRackProp(), 20.8, -0.03, 8.9, 0))
  parts.push(at(skiRackProp(), 25.2, -0.03, 8.9, 0))
  parts.push(at(skiRackProp(), -20.5, -0.03, 6.6, 0))
  const boards: [number, number, string][] = [
    [6.0, 13.2, C.pink],
    [6.6, 13.0, C.teal],
    [-9.2, 6.3, C.orange],
    [-8.6, 6.5, C.purple],
    [28.0, 7.6, C.yellow],
  ]
  for (const [bx, bz, col] of boards) parts.push(at(boardProp(), bx, -0.22, bz, bx, 1, col))
  for (const [bx, bz, ry] of [
    [-11.2, 6.5, 0],
    [8.4, 16.2, -Math.PI / 2],
    [-7.4, 21.2, 0.3],
    [14.8, 17.2, Math.PI],
    [-26.8, 12.5, Math.PI / 2],
  ] as [number, number, number][])
    parts.push(at(benchProp(), bx, -0.03, bz, ry))
  parts.push(at(picnicProp(), -23.2, -0.03, 13.2, 0.3))
  parts.push(at(picnicProp(), -6.6, -0.03, 11.8, -0.25))
  // snowman greeting arrivals, a toboggan box by the station, the trail map and a signpost
  parts.push(at(snowmanProp(), -5.4, -0.12, 18.2, 0.35, 1.1))
  parts.push(at(tobogganBoxProp(), 6.4, -0.03, 2.4, -Math.PI / 2))
  parts.push(at(mapBoardProp(), 7.2, -0.03, 7.6, -0.25))
  parts.push(at(signpostProp(), 4.6, -0.03, 24.5, 0.2))
  return bake(parts, 0, 0, 0)
})

/** Firs round the edge of the pad (the sector's own firs stop 66 m out). */
const FIRS: [number, number, number][] = [
  [-32, -24, 1.15],
  [-36.5, -15, 0.95],
  [-28.5, -31.5, 0.9],
  [-38.5, -5, 1.05],
  [-35, 13.5, 0.95],
  [-31, 22.5, 1.1],
  [-25.5, 30, 0.85],
  [-14.5, -30.5, 1.1],
  [-6, -34, 0.95],
  [-21, -36, 1.0],
  [33, -24, 1.0],
  [36.5, -13.5, 0.9],
  [30.5, -32, 1.1],
  [34.5, 14, 1.05],
  [30, 24, 0.9],
  [38, 3.5, 0.85],
  [22, 30.5, 1.0],
]

function useColliders(): Shape[] {
  return useMemo(() => {
    const s: Shape[] = []
    const boxS = (x: number, y: number, z: number, hx: number, hy: number, hz: number, ry = 0) => s.push({ kind: 'box', x, y, z, hx, hy, hz, ry })
    // lodge walls and the deck you can step up onto (0.55 m)
    boxS(LCX, 2.6, LCZ, (LO.x1 - LO.x0) / 2 + 0.1, 2.6, (LO.z1 - LO.z0) / 2 + 0.1)
    boxS((DECK.x0 + DECK.x1) / 2, DY / 2, (DECK.z0 + DECK.z1) / 2, (DECK.x1 - DECK.x0) / 2, DY / 2, (DECK.z1 - DECK.z0) / 2)
    // railings (gaps at the stairs)
    const rail = (ax: number, az: number, bx: number, bz: number) => boxS((ax + bx) / 2, DY + 0.55, (az + bz) / 2, Math.max(0.08, Math.abs(bx - ax) / 2), 0.55, Math.max(0.08, Math.abs(bz - az) / 2))
    rail(DECK.x0, DECK.z1, -16.5, DECK.z1)
    rail(-13.5, DECK.z1, DECK.x1, DECK.z1)
    rail(DECK.x0, DECK.z0, DECK.x0, DECK.z1)
    rail(DECK.x1, DECK.z0, DECK.x1, 0.8)
    rail(DECK.x1, 3.6, DECK.x1, DECK.z1)
    rail(DECK.x0, DECK.z0, DECK.x1, DECK.z0)
    // lift station: column, legs, platform, shack, siding posts
    s.push({ kind: 'cyl', x: WHEEL.x, y: 2, z: WHEEL.z, r: 0.6, hh: 2 })
    for (const lx of [-1, 1]) for (const lz of [WHEEL.z - 2.8, WHEEL.z + 2.2]) s.push({ kind: 'cyl', x: WHEEL.x + lx * 3.55, y: 1.2, z: lz, r: 0.3, hh: 1.2 })
    boxS(12.1, 0.15, -3.65, 1.5, 0.15, 2.85)
    boxS(15.4, 1.45, -3.8, 1.22, 1.45, 1.42)
    for (const gz of [-7.2, -1.2]) for (const gx of [SIDING.x - 1, SIDING.x + 1]) s.push({ kind: 'cyl', x: gx, y: 2.1, z: gz, r: 0.16, hh: 2.1 })
    // booth, rental shed, garage, snowcat, fuel tank
    boxS(16.8, 1.6, 9.4, 1.5, 1.6, 1.2)
    boxS(23, 1.9, 4.6, 4.1, 1.9, 2.7)
    boxS(23.5, 3.2, -15, 5.1, 3.2, 6.1)
    boxS(23.5, 1.5, -5.4, 2.5, 1.5, 3.9)
    boxS(30.6, 1.1, -10, 0.95, 1.1, 1.9)
    // fire pit ring, snowman, woodpile, the little fir, the pad-edge firs
    s.push({ kind: 'cyl', x: FIRE.x, y: 0.25, z: FIRE.z, r: 1.4, hh: 0.25 })
    s.push({ kind: 'cyl', x: -5.4, y: 1.2, z: 18.2, r: 0.75, hh: 1.2 })
    s.push({ kind: 'cyl', x: -19, y: 1.4, z: 16, r: 0.5, hh: 1.4 })
    for (const [x, z, k] of FIRS) s.push({ kind: 'cyl', x, y: 1.4, z, r: 0.42 * k + 0.12, hh: 1.6 })
    return s
  }, [])
}

// ---------------------------------------------------------------------------------------------------------
// Live bits: the turning bullwheel, the flickering fire, chimney smoke

function Live() {
  const wheel = useRef<THREE.Group>(null)
  const flame = useRef<THREE.Group>(null)
  const light = useRef<THREE.PointLight>(null)
  const smoke = useRef<THREE.InstancedMesh>(null)
  const o = useMemo(() => new THREE.Object3D(), [])
  const flameProp = useMemo(() => buildProp([cone(0.55, 1.3, '#ff9a3a', [0, 0.65, 0], [0, 0, 0], 7, { glow: true, intensity: 3 }), cone(0.32, 1.0, '#ffe08a', [0.1, 0.6, 0.05], [0, 0.5, 0], 6, { glow: true, intensity: 3.5 })]), [])
  const puffGeo = useMemo(() => puffGeometry(SMOKE_PUFFS), [])
  const puffMat = useMemo(() => softPuffMaterial('#c2c5cf', 0.66), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    // the bullwheel turns with the rope on the shared world clock (ski.md §4.9), like the chairs going round it
    if (wheel.current) wheel.current.rotation.y = (worldSec() * (LIFT_TIMING.rope / WHEEL.r)) % (Math.PI * 2)
    const f = 1 + 0.16 * Math.sin(t * 9.1) + 0.1 * Math.sin(t * 13.7 + 1.3)
    if (flame.current) flame.current.scale.set(1, f, 1)
    if (light.current) light.current.intensity = 22 * (0.85 + 0.15 * f)
    const m = smoke.current
    if (m) {
      // the sector's one wind, turned into the lodge's frame (local x = world z, local z = −world x)
      const alpha = puffGeo.attributes.aAlpha as THREE.InstancedBufferAttribute
      writeSmoke(m, alpha.array as Float32Array, 0, CHIMNEY[0], CHIMNEY[1], CHIMNEY[2], WIND.z, -WIND.x, t, 0.5, false, o)
      m.instanceMatrix.needsUpdate = true
      alpha.needsUpdate = true
    }
  })
  return (
    <group name="live">
      <group ref={wheel} position={[WHEEL.x, WHEEL.y, WHEEL.z]} name="bullwheel">
        <PropMesh prop={wheelProp()} castShadow={false} />
      </group>
      <group ref={flame} position={[FIRE.x, 0.12, FIRE.z]} name="fire">
        <PropMesh prop={flameProp} castShadow={false} />
      </group>
      <pointLight ref={light} position={[FIRE.x, 1.4, FIRE.z]} color="#ffb36b" intensity={22} distance={15} decay={2} />
      <instancedMesh name="air-smoke" ref={smoke} args={[puffGeo, puffMat, SMOKE_PUFFS]} frustumCulled={false} />
    </group>
  )
}

// ---------------------------------------------------------------------------------------------------------

export function SkiLodge() {
  const colliders = useColliders()
  const firs = useMemo<Item[]>(() => FIRS.map(([x, z, k]) => ({ x, y: -0.35, z, s: k, ry: x * 1.3 })), [])
  const textProps = { font: FONT_DISPLAY, anchorX: 'center' as const, anchorY: 'middle' as const, outlineColor: '#2a1a10' }
  return (
    <group name="ski-lodge">
      <PropMesh name="lodge" prop={lodgeProp()} />
      <PropMesh name="lodge-floors" prop={bareProp()} snow={false} castShadow={false} />
      <PropMesh name="lift-station" prop={stationProp()} />
      <PropMesh name="outbuildings" prop={outbuildingsProp()} />
      <PropInstances name="pad-firs" prop={firProp()} items={firs} castShadow />
      <Detail>
        <PropMesh name="lodge-clutter" prop={clutterProp()} />
      </Detail>
      <Live />
      <Text {...textProps} fontSize={0.48} color="#fff3d6" outlineWidth={0.03} position={[LCX, LO.wall + 0.72, LO.z1 + 2.02]}>
        PINE PEAK LODGE
      </Text>
      <Text {...textProps} fontSize={0.4} color="#c8402f" outlineWidth={0.012} outlineColor="#ffffff" position={[WHEEL.x, WHEEL.y + 1.47, WHEEL.z + 2.8]}>
        PINE PEAK EXPRESS
      </Text>
      <Text {...textProps} fontSize={0.3} color="#fff3d6" outlineWidth={0.02} position={[16.8, 3.9, 9.51]}>
        LIFT TICKETS
      </Text>
      <Text {...textProps} fontSize={0.42} color="#fff3d6" outlineWidth={0.025} position={[23, 5.45, 4.71]}>
        SKI RENTAL
      </Text>
      <RigidBody type="fixed" colliders={false}>
        <NameSign text="Ski Lodge" position={[0, 0, 15.8]} width={4.2} />
      </RigidBody>
      <StaticColliders shapes={colliders} />
    </group>
  )
}
