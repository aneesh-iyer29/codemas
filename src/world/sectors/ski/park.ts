/**
 * The lower snowfields' playgrounds: the snow park (half-pipe, kickers, rails, boxes, banner arch) on the
 * clockwise side of the path, the ski school (bunny hill with a magic carpet, mini slalom, cones, a snowman
 * in goggles, the school hut) on the other side, an igloo with a lantern by the path and a hand-built kicker
 * with its shovel still stuck in it.
 */
import * as THREE from 'three'
import { groundHeight } from '../../shape'
import { buildProp, type Part } from '../scatter'
import { fenceWall, type SkiShape, slab } from './colliders'
import { SCHOOL } from '../biomes/ski'
import { bays, type Layer, makeBag, postBays, put } from './bag'
import { both, box, C, cone, cyl, geoGroup, rod, torusGeo, type V3, yawPitch } from './parts'
import { shovelParts } from './props'
import { frameAt, onSlope, P, rand, yawDown } from './layout'

const lazy = <T,>(make: () => T) => {
  let v: T | null = null
  return () => (v ??= make())
}

export type SignText = { text: string; x: number; y: number; z: number; yaw: number; size: number; color: string; maxWidth?: number }

// ---------------------------------------------------------------------------------------------------------
// Props

const PIPE = { R: 3.0, deck: 1.6, out: 3.2, len: 36, floor: 5.4 }
/** One half-pipe wall: floor edge at local x = 0, the transition curving up to the lip at x = R, deck, back slope. */
export const pipeWallProp = lazy(() => {
  const { R, deck, out, len } = PIPE
  const sh = new THREE.Shape()
  sh.moveTo(0, -0.3)
  sh.lineTo(0, 0)
  for (let i = 1; i <= 12; i++) {
    const a = (i / 12) * (Math.PI / 2)
    sh.lineTo(R * Math.sin(a), R - R * Math.cos(a))
  }
  sh.lineTo(R + deck, R)
  sh.lineTo(R + deck + out, -0.3)
  sh.closePath()
  const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false, curveSegments: 1 })
  g.translate(0, 0, -len / 2)
  // the cut ends show the U in a shaded blue; the riding surface is a cool white so the walls read
  const parts: Part[] = [
    { geo: geoGroup(g, 0), color: '#9fb3d3' },
    { geo: geoGroup(g, 1), color: '#d9e5f7' },
  ]
  // blue steel coping with a painted band under the lip, so the pipe reads from afar
  parts.push(cyl(0.09, len, C.blue, [R + 0.02, R + 0.05, 0], [Math.PI / 2, 0, 0], 6))
  parts.push(box([0.05, 0.3, len], '#3f86ea', [R - 0.035, R - 0.2, 0]))
  // padded banner panels along the deck's outer edge (alternating colours) on short posts
  const n = Math.floor(len / 4)
  for (let i = 0; i < n; i++) {
    const z = -len / 2 + 2 + i * 4
    parts.push(box([0.07, 0.6, 3.7], i % 2 ? C.orange : C.blue, [R + deck - 0.12, R + 0.42, z]))
    parts.push(box([0.075, 0.12, 3.7], C.white, [R + deck - 0.12, R + 0.52, z]))
  }
  // deck flags at the ends and the middle
  for (const z of [-len / 2 + 0.6, 0, len / 2 - 0.6]) parts.push(cyl(0.035, 2.4, C.white, [R + deck * 0.5, R + 1.2, z], [0, 0, 0], 4), box([0.02, 0.55, 0.85], z ? C.orange : C.yellow, [R + deck * 0.5, R + 2.1, z + 0.43]))
  return buildProp(parts)
})

/** A park kicker: ramp to a lip, a table, a landing; riders travel toward local +Z. */
export const kickerProp = lazy(() => {
  const lip = 1.6, w = 6
  const sh = new THREE.Shape()
  sh.moveTo(-8, 0)
  for (let i = 1; i <= 8; i++) {
    const t = i / 8
    sh.lineTo(-8 + t * 5, lip * t * t)
  }
  sh.lineTo(1.2, lip)
  sh.lineTo(8, 0)
  sh.closePath()
  const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false, curveSegments: 1 })
  g.translate(0, 0, -w / 2)
  g.rotateY(-Math.PI / 2)
  // the profile as [z, height] points: dye lines run along it on both side walls, as park crews spray them
  const prof: [number, number][] = []
  for (let i = 0; i <= 8; i++) prof.push([-8 + (i / 8) * 5, lip * (i / 8) ** 2])
  prof.push([1.2, lip], [8, 0])
  const dye: Part[] = []
  for (let i = 0; i < prof.length - 1; i++) {
    const [z0, y0] = prof[i], [z1, y1] = prof[i + 1]
    const L = Math.hypot(z1 - z0, y1 - y0), pitch = Math.atan2(y1 - y0, z1 - z0)
    const col = z0 >= -3 && z0 < 1.2 ? C.orange : C.blue
    for (const s of [-1, 1]) dye.push(box([0.04, 0.16, L + 0.04], col, [s * (w / 2 + 0.01), (y0 + y1) / 2 - 0.1, (z0 + z1) / 2], [-pitch, 0, 0]))
  }
  return buildProp([
    { geo: geoGroup(g, 0), color: '#a9bcd9' },
    { geo: geoGroup(g, 1), color: '#e3ebf8' },
    ...dye,
    box([w + 0.04, 0.06, 0.14], C.blue, [0, lip + 0.02, -3.0]),
    box([w + 0.04, 0.06, 0.14], C.orange, [0, lip + 0.02, 1.2]),
    ...both((s) => [cyl(0.03, 1.4, C.white, [s * (w / 2 + 0.3), 0.7 + lip * 0.5, -3.0], [0, 0, 0], 4), box([0.02, 0.35, 0.5], C.orange, [s * (w / 2 + 0.3), 1.3 + lip * 0.5, -2.75])]),
  ])
})

/** A straight rail (6 m) on two legs, riders toward +Z. */
export const railProp = lazy(() => buildProp([cyl(0.07, 6, C.steelLight, [0, 0.95, 0], [Math.PI / 2, 0, 0], 8), ...both((s) => [cyl(0.06, 0.95, C.steelDark, [0, 0.47, s * 2.4], [0, 0, 0], 6), box([0.9, 0.1, 0.5], C.steelDark, [0, 0.05, s * 2.4])])]))
/** A fun box: a low painted box to slide on (6 m). */
export const funBoxProp = lazy(() => buildProp([box([0.8, 0.55, 6], C.purple, [0, 0.3, 0]), box([0.86, 0.05, 6.05], C.steelLight, [0, 0.6, 0]), box([0.82, 0.08, 6.02], C.teal, [0, 0.12, 0]), box([0.84, 0.3, 0.05], C.yellow, [0, 0.3, 3.0])]))
/** A kinked down-rail on a snow ramp (rides toward +Z). */
export const kinkRailProp = lazy(() =>
  buildProp([
    box([1.6, 1.3, 3.2], '#e3ebf8', [0, 0.55, -3.6], [0.12, 0, 0]),
    rod([0, 1.45, -2.4], [0, 1.45, -0.4], 0.07, C.yellow, 8),
    rod([0, 1.45, -0.4], [0, 0.55, 3.2], 0.07, C.yellow, 8),
    cyl(0.06, 1.45, C.steelDark, [0, 0.72, -1.2], [0, 0, 0], 6),
    cyl(0.06, 1.0, C.steelDark, [0, 0.5, 1.6], [0, 0, 0], 6),
    box([0.9, 0.1, 0.5], C.steelDark, [0, 0.05, 1.6]),
  ]),
)

/** The park's banner arch: two truss towers and a banner (text drawn separately), facing +Z. */
const BANNER = { half: 7, y: 5.4 }
export const bannerArchProp = lazy(() => {
  const parts: Part[] = []
  for (const s of [-1, 1]) {
    const x = s * BANNER.half
    for (const [cx, cz] of [
      [-0.35, -0.35],
      [0.35, -0.35],
      [0.35, 0.35],
      [-0.35, 0.35],
    ])
      parts.push(cyl(0.06, 6.6, C.steelLight, [x + cx, 3.3, cz], [0, 0, 0], 5))
    for (let y = 0.5; y < 6.4; y += 0.9) {
      parts.push(rod([x - 0.35, y, 0.35], [x + 0.35, y + 0.9, 0.35], 0.03, C.steelLight, 3))
      parts.push(rod([x - 0.35, y, -0.35], [x + 0.35, y + 0.9, -0.35], 0.03, C.steelLight, 3))
      parts.push(rod([x + 0.35, y, -0.35], [x + 0.35, y + 0.9, 0.35], 0.03, C.steelLight, 3))
      parts.push(rod([x - 0.35, y, -0.35], [x - 0.35, y + 0.9, 0.35], 0.03, C.steelLight, 3))
    }
    parts.push(box([1.2, 0.3, 1.2], C.black, [x, 0.12, 0]))
    parts.push(cone(0.5, 0.9, C.orange, [x, 7.05, 0], [0, Math.PI / 4, 0], 4))
  }
  parts.push(box([BANNER.half * 2 + 0.8, 0.5, 0.7], C.steelLight, [0, 6.35, 0]))
  parts.push(box([BANNER.half * 2 - 1.2, 1.7, 0.12], C.black, [0, BANNER.y, 0]))
  parts.push(box([BANNER.half * 2 - 1.0, 0.16, 0.16], C.orange, [0, BANNER.y + 0.9, 0]))
  parts.push(box([BANNER.half * 2 - 1.0, 0.16, 0.16], C.orange, [0, BANNER.y - 0.9, 0]))
  return buildProp(parts)
})

/** A school / park sign board on two posts with a little roof (text drawn separately), facing +Z. */
export const signBoardProp = lazy(() =>
  buildProp([
    ...both((s) => [cyl(0.1, 3.2, C.woodDark, [s * 1.7, 1.6, 0], [0, 0, 0], 6)]),
    box([3.8, 1.1, 0.12], C.wood, [0, 2.35, 0]),
    box([3.6, 0.9, 0.04], C.cream, [0, 2.35, 0.07]),
    box([4.3, 0.12, 0.8], '#4b3326', [0, 3.05, 0.05], [0.25, 0, 0]),
    box([4.3, 0.14, 0.8], C.snow, [0, 3.15, 0.0], [0.25, 0, 0]),
    box([0.6, 0.6, 0.05], C.green, [-1.45, 2.35, 0.1], [0, 0, Math.PI / 4]),
  ]),
)

/** A magic-carpet conveyor laid along a list of world points (built in the frame of its first point). */
function magicCarpet(pts: [number, number][]) {
  const [ox, oz] = pts[0]
  const oy = groundHeight(ox, oz)
  const parts: Part[] = []
  const L = (x: number, y: number, z: number): V3 => [x - ox, y - oy, z - oz]
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
    const ay = groundHeight(ax, az) + 0.14, by = groundHeight(bx, bz) + 0.14
    const yaw = Math.atan2(bx - ax, bz - az)
    const len = Math.hypot(bx - ax, by - ay, bz - az)
    const pitch = Math.atan2(by - ay, Math.hypot(bx - ax, bz - az))
    const mid = L((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)
    const sx = Math.cos(yaw), sz = -Math.sin(yaw)
    // yaw first, then pitch about the belt's own cross axis, so neighbouring segments meet end to end
    const rot = yawPitch(yaw, pitch)
    parts.push(box([0.9, 0.1, len + 0.08], C.rubber, mid, rot))
    for (const s of [-1, 1]) parts.push(box([0.14, 0.32, len + 0.08], C.steelLight, [mid[0] + sx * s * 0.58, mid[1] + 0.08, mid[2] + sz * s * 0.58], rot))
    // gallery hoops every other segment
    if (i % 2 === 0) {
      const hx = ax - ox, hz = az - oz, hy = ay - oy
      for (const s of [-1, 1]) parts.push(box([0.07, 2.1, 0.07], C.white, [hx + sx * s * 0.72, hy + 1.05, hz + sz * s * 0.72]))
      parts.push(box([1.56, 0.08, 0.1], C.blue, [hx, hy + 2.12, hz], [0, yaw, 0]))
    }
  }
  // drive units at both ends, square to the belt, with a striped lip where you step on and off
  const yaw0 = Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])
  for (const k of [0, pts.length - 1]) {
    const [x, z] = pts[k]
    const y = groundHeight(x, z)
    parts.push(box([1.5, 0.5, 1.1], C.yellow, L(x, y + 0.2, z), [0, yaw0, 0]))
    parts.push(box([1.52, 0.08, 0.3], C.black, L(x, y + 0.47, z), [0, yaw0, 0]))
  }
  return { prop: buildProp(parts), x: ox, y: oy, z: oz }
}

/** A snow kicker built by hand: a lumpy wedge with footprints and a shovel stuck in it (riders +Z). */
export const handKickerProp = lazy(() => {
  const g = new THREE.BoxGeometry(2.6, 1.0, 3.2, 3, 2, 3)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), y = p.getY(i)
    const t = (z + 1.6) / 3.2
    p.setY(i, y > 0 ? -0.5 + (0.15 + 1.05 * t * t) + 0.06 * Math.sin(i * 1.7) : -0.5)
    p.setX(i, p.getX(i) * (1 - 0.2 * (1 - t)))
  }
  g.translate(0, 0.5, 0)
  g.computeVertexNormals()
  return buildProp([
    { geo: g, color: '#e8eef8' },
    ...shovelParts([0.9, 0.85, -1.0], [0.35, 0.3, -0.25]),
    box([0.18, 0.04, 0.3], '#c6d0e6', [-0.6, 0.02, -2.4], [0, 0.2, 0]),
    box([0.18, 0.04, 0.3], '#c6d0e6', [-0.2, 0.02, -2.9], [0, -0.1, 0]),
    box([0.18, 0.04, 0.3], '#c6d0e6', [0.4, 0.02, -2.5], [0, 0.3, 0]),
  ])
})

/** A plastic kids' sled. */
export const sledProp = lazy(() => buildProp([box([0.55, 0.1, 1.0], C.red, [0, 0.08, 0]), box([0.55, 0.22, 0.08], C.red, [0, 0.16, 0.5], [-0.5, 0, 0]), rod([-0.2, 0.15, 0.55], [0.2, 0.15, 0.55], 0.015, C.yellow, 4)]))
/** A snow tube (inflatable ring). */
export const tubeProp = lazy(() => buildProp([{ geo: torusGeo(0.45, 14), color: C.white, pos: [0, 0.25, 0], rot: [Math.PI / 2, 0, 0], scale: [0.55, 0.55, 0.55] }, box([0.18, 0.06, 0.08], C.black, [0.55, 0.3, 0])]))
/** A fire barrel glowing on a cold evening. */
export const fireBarrelProp = lazy(() =>
  buildProp([
    cyl(0.36, 0.95, '#5a3a2a', [0, 0.47, 0], [0, 0, 0], 10),
    cyl(0.38, 0.06, C.steelDark, [0, 0.3, 0], [0, 0, 0], 10),
    cyl(0.38, 0.06, C.steelDark, [0, 0.75, 0], [0, 0, 0], 10),
    cone(0.3, 0.5, '#ff8a2a', [0, 1.1, 0], [0, 0, 0], 6, { glow: true, intensity: 3.2 }),
    cone(0.16, 0.42, '#ffd36b', [0.08, 1.15, 0.05], [0, 0, 0], 5, { glow: true, intensity: 3.6 }),
  ]),
)
/** A small cone-shaped stack of snow blocks (fort wall) — a few cut blocks lying about. */
export const blocksProp = lazy(() => buildProp([box([0.6, 0.4, 0.4], '#e9eff9', [0, 0.2, 0], [0, 0.2, 0]), box([0.6, 0.4, 0.4], '#e9eff9', [0.7, 0.2, 0.1], [0, -0.1, 0]), box([0.6, 0.4, 0.4], '#e3eaf6', [0.35, 0.6, 0.05], [0, 0.1, 0])]))

// ---------------------------------------------------------------------------------------------------------
// Layout

export const parkData = lazy((): Layer & { texts: SignText[]; carpet: ReturnType<typeof magicCarpet> } => {
  const b = makeBag()
  const colliders: SkiShape[] = []
  const texts: SignText[] = []

  // --- the snow park ---
  // half-pipe along the fall line at lat 46, from r 268 down to r 232 (riders toward the tree), 10 m short of the
  // railway (train.md §4.8)
  {
    const A = P(268, 46), B = P(232, 46)
    const cx = (A.x + B.x) / 2, cz = (A.z + B.z) / 2
    const yaw = Math.atan2(B.x - A.x, B.z - A.z)
    const rx = Math.cos(yaw), rz = -Math.sin(yaw)
    const y = Math.min(groundHeight(cx, cz), groundHeight(A.x, A.z), groundHeight(B.x, B.z)) - 0.05
    const half = PIPE.floor / 2
    const { R, deck, out, len } = PIPE
    for (const s of [1, -1]) {
      put(b, 'pipewall', { x: cx + rx * half * s, y, z: cz + rz * half * s, ry: s > 0 ? yaw : yaw + Math.PI })
      // colliders that follow the wall's profile (u outward from the floor edge, v up): the transition in
      // three chords, the deck, and the back slope you can climb to look down into the pipe
      const ex = cx + rx * half * s, ez = cz + rz * half * s
      const at = (u: number, v: number): V3 => [ex + rx * s * u, y + v, ez + rz * s * u]
      const arc = (u: number) => R - Math.sqrt(Math.max(0, R * R - u * u))
      const us = [0, 1.5, 2.4, 2.85]
      for (let i = 0; i < us.length - 1; i++) colliders.push(slab(at(us[i], arc(us[i])), at(us[i + 1], arc(us[i + 1])), len / 2, 1.6))
      colliders.push(slab(at(2.85, R), at(R + deck, R), len / 2, R + 0.3))
      colliders.push(slab(at(R + deck, R), at(R + deck + out, -0.3), len / 2, 1.2))
    }
  }
  // the jump line: three kickers at lat 25, the top one's in-run 11 m short of the railway
  for (const r of [260, 238, 216]) {
    const p = P(r, 25)
    const yaw = yawDown(p.x, p.z)
    const ky = p.y - 0.08
    put(b, 'kicker', { x: p.x, y: ky, z: p.z, ry: yaw })
    // the ramp in two chords, the table, the landing: you can walk up and off it like the riders do
    const f = frameAt(p.x, p.z, yaw)
    const at = (z: number, h: number): V3 => {
      const [x, zz] = f(0, z)
      return [x, ky + h, zz]
    }
    colliders.push(slab(at(-8.2, 0), at(-5.5, 0.4), 3, 0.7), slab(at(-5.5, 0.4), at(-3, 1.6), 3, 1.9), slab(at(1.2, 1.6), at(8.2, -0.05), 3, 1.9))
    const [tx, tz] = f(0, -0.9)
    colliders.push({ kind: 'box', x: tx, y: ky + 0.75, z: tz, hx: 3, hy: 0.85, hz: 2.1, ry: yaw })
  }
  // the jib line: rails, a fun box and a kink rail at lat 38–42
  const jib: [string, number, number][] = [
    ['rail', 226, 40],
    ['funbox', 216, 43],
    ['kinkrail', 202, 38],
    ['rail', 200, 30],
  ]
  for (const [key, r, lat] of jib) {
    const p = P(r, lat)
    put(b, key, { x: p.x, y: p.y - 0.05, z: p.z, ry: yawDown(p.x, p.z) })
  }
  // banner arch at the bottom of the park with its text, facing the tree
  {
    const p = P(190, 30)
    const yaw = yawDown(p.x, p.z)
    put(b, 'bannerarch', { x: p.x, y: p.y - 0.1, z: p.z, ry: yaw })
    const [tx, tz] = frameAt(p.x, p.z, yaw)(0, 0.1)
    texts.push({ text: 'SNOW PARK', x: tx, y: p.y - 0.1 + BANNER.y, z: tz, yaw, size: 1.15, color: '#ff7a1a' })
    for (const s of [-1, 1]) {
      const [x, z] = frameAt(p.x, p.z, yaw)(s * BANNER.half, 0)
      colliders.push({ kind: 'box', x, y: p.y + 3, z, hx: 0.5, hy: 3, hz: 0.5, ry: yaw })
    }
  }
  // snow fence along the park's outer edge, bunting along its inner edge
  {
    const fence: [number, number][] = []
    // it stops 10 m short of the railway
    for (let r = 196; r <= 268; r += 8) {
      const p = P(r, r * 0.238)
      fence.push([p.x, p.z])
    }
    for (let i = 0; i < fence.length - 1; i++) bays(b, 'snowfence', fence[i][0], fence[i][1], fence[i + 1][0], fence[i + 1][1], 4, groundHeight, 0.15)
    // the fence line is straight (it holds one angle off the centre line): a wall per three stretches
    for (let i = 0; i < fence.length - 1; i += 3) {
      const j = Math.min(i + 3, fence.length - 1)
      colliders.push(fenceWall(fence[i][0], fence[i][1], fence[j][0], fence[j][1], groundHeight, 1.6, 0.12))
    }
    const rope: [number, number][] = []
    for (let r = 198; r <= 274; r += 10) {
      const p = P(r, r * 0.087 + 1.5)
      rope.push([p.x, p.z])
    }
    postBays(b, 'bunting', rope, 5, groundHeight)
  }
  // the park's hang-out: boards stuck in the snow, benches, a fire barrel
  {
    const cols = [C.orange, C.teal, C.pink, C.yellow, C.purple, C.blue]
    const rr = rand(3301)
    for (let i = 0; i < 6; i++) {
      const p = P(197 + i * 1.1, 49 + rr.range(-0.6, 0.6))
      put(b, 'board', { x: p.x, y: p.y - 0.25, z: p.z, ry: yawDown(p.x, p.z) + Math.PI / 2 + rr.range(-0.3, 0.3), rx: rr.range(-0.12, 0.12), color: cols[i] })
    }
    const fb = P(204, 49.5) // between the boards and the bench, outside the park fence and inside the wedge
    put(b, 'firebarrel', { x: fb.x, y: fb.y - 0.05, z: fb.z })
    const q = P(206, 52)
    put(b, 'bench', { x: q.x, y: q.y - 0.05, z: q.z, ry: yawDown(q.x, q.z) - Math.PI / 2 })
  }

  // --- the ski school ---
  const school = (r: number, lat: number) => P(SCHOOL.r + r, SCHOOL.lat + lat)
  // the magic carpet up the bunny hill's tree-side flank
  const pts: [number, number][] = []
  for (let r = 220; r <= 245; r += 1.25) {
    const p = P(r, -27)
    pts.push([p.x, p.z])
  }
  const carpet = magicCarpet(pts)
  // the belt you can walk up (its top follows the snow), and the two drive units
  for (let i = 0; i + 4 < pts.length; i += 4) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 4]
    colliders.push(slab([ax, groundHeight(ax, az) + 0.2, az], [bx, groundHeight(bx, bz) + 0.2, bz], 0.72, 0.5))
  }
  for (const k of [0, pts.length - 1]) {
    const [x, z] = pts[k]
    colliders.push({ kind: 'box', x, y: groundHeight(x, z) + 0.25, z, hx: 0.75, hy: 0.45, hz: 0.75, ry: Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) })
  }
  // mini slalom down the far flank, cones in the practice corral
  for (let i = 0; i < 7; i++) {
    const p = school(4 + i * 3.4, -8 + (i % 2 ? 2.2 : -2.2))
    put(b, 'minigate', { x: p.x, y: p.y - 0.05, z: p.z, ry: yawDown(p.x, p.z), color: i % 2 ? C.blue : C.red })
  }
  for (let i = 0; i < 12; i++) {
    const p = school(-24 + (i % 4) * 3, -14 - Math.floor(i / 4) * 3.2)
    put(b, 'cone', { x: p.x, y: p.y - 0.02, z: p.z, ry: i })
  }
  // snowman in goggles watching the class, the school hut, kids' skis, sleds and a tube
  {
    const p = school(-14, -19)
    put(b, 'snowman', { x: p.x, y: p.y - 0.15, z: p.z, ry: Math.atan2(-p.x, -p.z) + 0.8 })
    colliders.push({ kind: 'cyl', x: p.x, y: p.y + 1.2, z: p.z, r: 0.7, hh: 1.2 })
  }
  {
    const p = school(18, -22)
    const t = P(SCHOOL.r + 18, 0)
    const yaw = Math.atan2(t.x - p.x, t.z - p.z)
    put(b, 'hut', { x: p.x, y: groundHeight(p.x, p.z) - 0.4, z: p.z, ry: yaw, s: 0.78 })
    colliders.push({ kind: 'box', x: p.x, y: p.y + 2, z: p.z, hx: 2.8, hy: 2, hz: 2.0, ry: yaw })
    const [kx, kz] = frameAt(p.x, p.z, yaw)(-4.6, 1.4)
    put(b, 'skirack', { x: kx, y: groundHeight(kx, kz) - 0.05, z: kz, ry: yaw, s: 0.8 })
    const [sx, sz] = frameAt(p.x, p.z, yaw)(3.8, 2.8)
    put(b, 'sled', { x: sx, y: groundHeight(sx, sz), z: sz, ry: yaw + 0.5 })
    const [ux, uz] = frameAt(p.x, p.z, yaw)(4.6, 1.2)
    put(b, 'tube', { x: ux, y: groundHeight(ux, uz) - 0.05, z: uz, ry: 0.4 })
  }
  // rope line along the path side (with the entrance gap) and the bottom of the school
  {
    const line = (pts: [number, number][]) =>
      postBays(
        b,
        'bunting',
        pts.map(([r, lat]) => {
          const p = P(r, lat)
          return [p.x, p.z] as [number, number]
        }),
        5,
        groundHeight,
      )
    line([
      [216, -50],
      [216, -30],
      [216, -11],
      [236, -11],
    ])
    line([
      [252, -11],
      [272, -11],
    ])
  }
  // the school's sign at the entrance gap, facing the path
  {
    const p = P(244, -10)
    const t = P(244, 0)
    const yaw = Math.atan2(t.x - p.x, t.z - p.z) - 0.35
    put(b, 'signboard', { x: p.x, y: p.y - 0.1, z: p.z, ry: yaw })
    const [tx, tz] = frameAt(p.x, p.z, yaw)(0.35, 0.11)
    texts.push({ text: 'SKI SCHOOL', x: tx, y: p.y - 0.1 + 2.35, z: tz, yaw, size: 0.52, color: '#2f6b4a' })
  }

  // --- the igloo by the path, with its lantern, sleds and spare blocks ---
  {
    const p = P(176, -21)
    const t = P(170, -4)
    const yaw = Math.atan2(t.x - p.x, t.z - p.z)
    put(b, 'igloo', { x: p.x, y: groundHeight(p.x, p.z) - 0.25, z: p.z, ry: yaw })
    colliders.push({ kind: 'cyl', x: p.x, y: p.y + 1, z: p.z, r: 2.4, hh: 1.1 })
    const [bx, bz] = frameAt(p.x, p.z, yaw)(-3.4, 1.0)
    put(b, 'blocks', { x: bx, y: groundHeight(bx, bz) - 0.05, z: bz, ry: yaw + 0.4 })
    const [sx, sz] = frameAt(p.x, p.z, yaw)(2.6, 3.6)
    put(b, 'sled', { x: sx, y: groundHeight(sx, sz), z: sz, ry: yaw - 0.9 })
  }
  // --- the hand-built kicker in the powder, shovel still in it ---
  {
    const p = P(299, -42)
    const yaw = yawDown(p.x, p.z)
    put(b, 'handkicker', { x: p.x, y: p.y - 0.12, z: p.z, ...onSlope(p.x, p.z, yaw, 0.6, 2) })
  }
  return { bag: b, colliders, texts, carpet }
})

