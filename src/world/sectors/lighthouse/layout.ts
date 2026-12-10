/**
 * Where everything on the Frozen Coast goes, in world coordinates: landmarks, trails, every prop family's
 * instances, the vignettes and the colliders. Deterministic (seeded) and built once.
 *
 * Zones (r = distance from the tree, od = degrees off the centre line, + toward 9 o'clock):
 *   entrance 104–170   whalebone arch over the path, snowman sailor, tor, wind-bent pines, cairns
 *   inner    170–260   the boat-shed croft on its knoll (left), drystone wall, tor with a bench (right)
 *   POI      260–420   lighthouse pad; the stone ruin, trails out to the coast, dunes and fences
 *   coast    420–552   cliffs and beaches: the hamlet cove (−6.6°), lookout promontory (0°) with the anchor
 *                      monument and telescope, lifeboat station on the main beach (+3.6°), foghorn point
 *   sea      440–594   shipwreck, sea stacks, sea arch, icebergs, floes, leads, seals, polar bear
 *   backdrop 552–860   the fjord mouth: channel bergs, far islets, a lead-light, cliffs on the headlands
 */
import * as THREE from 'three'
import { groundHeight, pathMask, rng, smoothstep } from '../../shape'
import { blocked, sectorAngle, SECTOR_INNER, SECTOR_OUTER } from '../frame'
import { itemClear, type LocalBox } from '../../rail/clear'
import { railBlocked } from '../../rail/route'
import { scatterDisc, scatterWedge, slopeAt, yawToTree, yawToward, type Item, type Part, type Shape } from '../scatter'
import { arcCross, at, beachAt, distToLine, frontLine, HOUR, polarPath, rayCross, sdAt, seaNormal, SEA_Y, shorePoints, sideLine, xzOf } from './coast'
import { place } from './geo'
import { LIGHT_LAMP } from './props'
import { barrowParts, bottleParts, iceFishParts, laundryParts, MAST, SMOKE_TOP, snowmanParts, telescopeParts } from './landmarks'

export type Placed = { x: number; y: number; z: number; ry: number; rx?: number; rz?: number; s?: number }
export type Circle = { x: number; y: number; z: number; r: number; h: number; speed: number; phase: number }

export type Layout = {
  items: Record<string, Item[]>
  shapes: Shape[]
  trails: [number, number][][]
  plazas: { x: number; z: number; r: number }[]
  boards: { pts: [number, number][]; w: number; lift: number }[]
  leads: [number, number][][]
  vignettes: Part[]
  landmarks: Record<'wreck' | 'mast' | 'foghorn' | 'whaleArch' | 'anchor' | 'seaArch' | 'lifeHouse' | 'lifeboat' | 'smokehouse' | 'beacon' | 'ruin', Placed>
  smoke: [number, number, number][]
  beaconLamp: [number, number, number]
  leadLamp: [number, number, number]
  seals: Placed[]
  puffins: Placed[]
  sheep: Placed[]
  bear: { pts: [number, number][]; y: number }
  bobbers: Placed[]
  gulls: Circle[]
}

const _e = new THREE.Euler()
const _q = new THREE.Quaternion()
/** Yaw first, then pitch (rx) and roll (rz) in the prop's own frame, as the XYZ Euler the instancer uses. */
function tilt(ry: number, rx: number, rz = 0) {
  _e.set(rx, ry, rz, 'YXZ')
  _q.setFromEuler(_e)
  _e.setFromQuaternion(_q, 'XYZ')
  return { rx: _e.x, ry: _e.y, rz: _e.z }
}

const memo = <T,>(f: () => T) => {
  let v: T | undefined
  return () => (v ??= f())
}

export const layout = memo(build)

function build(): Layout {
  const rand = rng(80808)
  const gy = groundHeight
  const items: Record<string, Item[]> = {}
  // (each item with the number of shapes there were when it came: the railway pass below takes an item's colliders
  // with it, the ones made for it right after it)
  const added: [Item, number][] = []
  const add = (name: string, it: Item) => {
    added.push([it, shapes.length])
    ;(items[name] ??= []).push(it)
    solid(name, it)
  }
  const shapes: Shape[] = []
  // props whose drawn top stands 0.8 m or more over the ground are solid: shapes fitted inside each family's mesh, in
  // its own frame (scaled by s, turned by ry). cyl [x, z, r, y0, y1]; box [x, z, hx, hz, turn, y0, y1]; top = the
  // drawn top; pad = how far the shapes reach (none inside the rail's keep-out). Thin planks get thin boxes: the
  // capsule is stopped as surely, and nothing solid hangs under a seat or a board.
  type Cyl = [number, number, number, number, number]
  type Box = [number, number, number, number, number, number, number]
  const SOLID: Record<string, { top: number; pad: number; cyl?: Cyl[]; box?: Box[] }> = {
    cairns: { top: 1.7, pad: 0.24, cyl: [[0, 0, 0.24, -0.05, 1.3]] },
    lanterns: { top: 2.6, pad: 0.07, cyl: [[0, 0, 0.07, 0, 2.5]] },
    // the post and the lower board, which is at head height (the upper one is overhead)
    signposts: { top: 2.35, pad: 0.75, cyl: [[0, 0, 0.065, 0, 2.25]], box: [[-0.32, 0.05, 0.4, 0.02, 0.35, 1.51, 1.69]] },
    barrels: { top: 0.91, pad: 0.29, cyl: [[0, 0, 0.29, 0, 0.86]] },
    // the seat and the back
    benches: { top: 0.93, pad: 0.85, box: [[0, 0.01, 0.8, 0.19, 0, 0.42, 0.48], [0, -0.23, 0.8, 0.025, 0, 0.62, 0.9]] },
    // the pots stacked highest (the row beside them is a step)
    potstacks: { top: 1.21, pad: 0.9, box: [[0.02, 0.04, 0.4, 0.22, 0.14, 0, 0.97]] },
    // two barrels with a third on them (too tall to step onto from the two), and the crates
    'clutter-a': { top: 1.82, pad: 1.25, cyl: [[0.36, 0.06, 0.27, 0.87, 1.72]], box: [[0.35, 0.05, 0.49, 0.24, -0.14, 0, 0.87], [-0.95, 0.16, 0.27, 0.22, -0.21, 0, 0.97]] },
    // the crates stacked highest (the row beside them is a step)
    'clutter-b': { top: 1.2, pad: 1.25, box: [[0.4, 0.02, 0.37, 0.27, -0.14, 0, 1.17]] },
    // the upturned hull: one box under its crown, from under the gunwales (the trestles leave it open lower down) to
    // just under the hull's top there, so it stands 0.9 m or more over the ground beside it and is not stepped onto
    // across the beam or along the keel (a wider box would have to be lower, under the hull's fall to the gunwales)
    dories: { top: 1.35, pad: 1.95, box: [[0, -0.2, 0.3, 1.2, 0, 0.45, 1.02]] },
    // the board (the post under it is slimmer than a player)
    liferings: { top: 1.78, pad: 0.43, box: [[0, 0.07, 0.42, 0.035, 0, 0.82, 1.68]] },
  }
  const solid = (name: string, it: Item) => {
    const f = SOLID[name]
    if (!f) return
    const s = it.s ?? 1, ry = it.ry ?? 0, c = Math.cos(ry), sn = Math.sin(ry)
    if (Math.hypot(it.x, it.z) >= 594 || it.y + f.top * s - gy(it.x, it.z) < 0.8 || railBlocked(it.x, it.z, f.pad * s)) return
    const px = (lx: number, lz: number) => it.x + (c * lx + sn * lz) * s
    const pz = (lx: number, lz: number) => it.z + (c * lz - sn * lx) * s
    // a leaning item (the wreck's barrels lean up to 0.25 rad): each cylinder is stood upright inside the leaning one,
    // round its leaning centre, narrower and shorter as the lean grows (r' + h' tan a <= r, and h' under the tipped lid)
    const euler = it.rx || it.rz ? new THREE.Euler(it.rx ?? 0, ry, it.rz ?? 0) : null
    const a = euler ? Math.acos(Math.min(1, new THREE.Vector3(0, 1, 0).applyEuler(euler).y)) : 0
    for (const [lx, lz, r, y0, y1] of f.cyl ?? []) {
      if (!euler) {
        shapes.push({ kind: 'cyl', x: px(lx, lz), y: it.y + ((y0 + y1) / 2) * s, z: pz(lx, lz), r: r * s, hh: ((y1 - y0) / 2) * s })
        continue
      }
      const m = new THREE.Vector3(lx, (y0 + y1) / 2, lz).multiplyScalar(s).applyEuler(euler)
      const hh = (((y1 - y0) / 2) * s - r * s * Math.sin(a)) * Math.cos(a) / Math.cos(2 * a), rr = r * s - hh * Math.tan(a)
      if (hh > 0 && rr > 0) shapes.push({ kind: 'cyl', x: it.x + m.x, y: it.y + m.y, z: it.z + m.z, r: rr, hh })
    }
    for (const [lx, lz, hx, hz, turn, y0, y1] of f.box ?? []) shapes.push({ kind: 'box', x: px(lx, lz), y: it.y + ((y0 + y1) / 2) * s, z: pz(lx, lz), hx: hx * s, hy: ((y1 - y0) / 2) * s, hz: hz * s, ry: ry + turn })
  }
  const keep: { x: number; z: number; r: number }[] = []
  const hold = (x: number, z: number, r: number) => keep.push({ x, z, r })
  const trails: [number, number][][] = []
  // two lookout knolls kept clear of trees so the views across the moor open up
  hold(-176, 57, 12)
  hold(-137, 124, 10)
  // on the right-hand one, a bench facing the view across the moor, a cairn and a few cushions of heather
  {
    const fx = -0.433, fz = 0.901 // the view's heading; screen-right is (−fz, fx)
    const P = (a: number, r: number) => ({ x: -176 + fx * a - fz * r, z: 57 + fz * a + fx * r })
    const b = P(9, 3.5)
    add('benches', { x: b.x, y: gy(b.x, b.z) - 0.05, z: b.z, ry: Math.atan2(fx, fz) })
    const c = P(13.5, 6.5)
    add('cairns', { x: c.x, y: gy(c.x, c.z) - 0.05, z: c.z, ry: 0.7, s: 1.15 })
    for (const [a, r, kind] of [[8, 5.4, 'junipers'], [10.5, 1.6, 'heathers'], [12.5, 4.2, 'heathers'], [15, 8.4, 'junipers']] as const) {
      const q = P(a, r)
      add(kind, { x: q.x, y: gy(q.x, q.z) - 0.08, z: q.z, s: 1.1, ry: a })
    }
  }
  const vign: Part[] = []
  const smoke: [number, number, number][] = []
  const nearTrail = (x: number, z: number, d: number) => trails.some((t) => distToLine(x, z, t) < d)
  const kept = (x: number, z: number, pad: number) => keep.some((k) => (x - k.x) ** 2 + (z - k.z) ** 2 < (k.r + pad) ** 2)
  const free = (x: number, z: number, pad = 0) => !blocked(x, z, pad) && !kept(x, z, pad) && !nearTrail(x, z, 2.2 + pad)
  const yawSea = (x: number, z: number) => {
    const n = seaNormal(x, z)
    return Math.atan2(n.nx, n.nz)
  }
  const colCyl = (x: number, z: number, r: number, h: number, y0 = gy(x, z)) => {
    if (Math.hypot(x, z) < 598) shapes.push({ kind: 'cyl', x, y: y0 + h / 2, z, r, hh: h / 2 })
  }
  const colBox = (x: number, y: number, z: number, hx: number, hy: number, hz: number, ry = 0) => {
    if (Math.hypot(x, z) < 598) shapes.push({ kind: 'box', x, y, z, hx, hy, hz, ry })
  }
  /** Local (lx, lz) of a frame at (x, z) with yaw ry → world. */
  const loc = (x: number, z: number, ry: number, lx: number, lz: number) => ({ x: x + Math.cos(ry) * lx + Math.sin(ry) * lz, z: z - Math.sin(ry) * lx + Math.cos(ry) * lz })
  /** The terrain collider's height: Ground.tsx lays groundHeight on a 4 m grid of triangles (a, b, d), (b, c, d), so
   * between the grid's corners it runs straight where groundHeight curves (on a steep bank, a metre or more off). */
  const meshY = (x: number, z: number) => {
    const i = Math.floor(x / 4), k = Math.floor(z / 4), u = x / 4 - i, v = z / 4 - k
    const a = gy(i * 4, k * 4), b = gy(i * 4, k * 4 + 4), c = gy(i * 4 + 4, k * 4 + 4), d = gy(i * 4 + 4, k * 4)
    return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v)
  }
  // The boulder (props.ts) is a squat lump with a broad top: by the top height t of an upright shape inside it (in s
  // over its origin), the widest cylinder round (-0.09, -0.1) and the widest box round (-0.05, 0) along its long axis
  // that stay under its top. [t, cylinder r, box hx, box hz]
  const BOULDER: [number, number, number, number][] = [
    [0.58, 0.84, 0.8, 0.5], [0.6, 0.76, 0.8, 0.5], [0.62, 0.74, 0.8, 0.5], [0.64, 0.74, 0.8, 0.45], [0.66, 0.68, 0.8, 0.45],
    [0.68, 0.68, 0.775, 0.425], [0.7, 0.6, 0.775, 0.425], [0.72, 0.59, 0.775, 0.4], [0.74, 0.59, 0.775, 0.375],
  ]
  /** A rock whose drawn top stands 0.8 m or more over the ground round it is solid, with upright sides from under the
   * ground (the terrain collider's own) to under its top, lowered by its tilt: a cylinder inside a boulder (0.84 s
   * across its top at 0.55 s), a box inside a block. A big boulder (s 2.1 and up, 1.4 m or more high) stops a player:
   * on each side where it stands 1.2 m or more over the ground its cylinder rises to 0.9 m over that ground, narrowing
   * to stay under the falling dome, with a box along it at the same height (one level: nothing to step up by). The
   * smaller ones (faces 0.4-0.8 m) are stepped onto. */
  const rock = (kind: string, x: number, y: number, z: number, s: number, ry: number, ground: number, rz = 0) => {
    const boulder = kind === 'boulders'
    if (Math.hypot(x, z) >= 594 || y + (boulder ? 0.94 : 0.91) * s - ground < 0.8 || railBlocked(x, z, 0.86 * s)) return
    const ring = Array.from({ length: 16 }, (_, k) => meshY(x + Math.cos((k * Math.PI) / 8) * (s + 0.4), z + Math.sin((k * Math.PI) / 8) * (s + 0.4)))
    const top = y + 0.863 * s, y0 = Math.min(y - 0.2 * s, Math.min(ground, ...ring) - 0.5)
    if (!boulder) {
      const y1 = y + (0.82 - Math.abs(rz) * 0.7) * s
      shapes.push({ kind: 'box', x, y: (y0 + y1) / 2, z, hx: 0.7 * s, hy: (y1 - y0) / 2, hz: 0.55 * s, ry })
      return
    }
    const tall = s >= 2.1 ? ring.filter((g) => top - g >= 1.2) : [], drop = Math.abs(rz) * 0.93
    const t = tall.length ? Math.min(Math.max(0.55, (Math.max(...tall) + 0.9 - y) / s + drop), 0.74) : 0.55
    const [, r, hx, hz] = BOULDER.find(([tt]) => t <= tt + 1e-9) ?? BOULDER[BOULDER.length - 1]
    const y1 = y + (t - drop) * s, c = loc(x, z, ry, -0.09 * s, -0.1 * s)
    shapes.push({ kind: 'cyl', x: c.x, y: (y0 + y1) / 2, z: c.z, r: r * s, hh: (y1 - y0) / 2 })
    if (t > 0.55) {
      const b = loc(x, z, ry, -0.05 * s, 0)
      shapes.push({ kind: 'box', x: b.x, y: (y0 + y1) / 2, z: b.z, hx: hx * s, hy: (y1 - y0) / 2, hz: hz * s, ry })
    }
  }
  const vig = (parts: Part[], x: number, z: number, ry: number, lift = 0, s = 1) => vign.push(...place(parts, x, gy(x, z) + lift, z, ry, s))

  // ---------------------------------------------------------------------------------------------------
  // Trails (also keep-outs for scatter)
  const T_LOOK = polarPath([[371, 0.3], [386, -0.2], [400, 0.2], [414, -0.3], [425, -0.5]])
  const T_HAMLET = polarPath([[398, 0.1], [402, -2.0], [404, -4.0], [402, -5.6], [398, -6.5]])
  const T_BEACH = polarPath([[392, 0.2], [395, 1.8], [398, 3.0], [400, 3.6]])
  const T_FOG = polarPath([[401, 4.2], [410, 7.0], [421, 10.2], [438, 12.2], [458, 12.6], [476, 11.9], [487, 10.6]])
  const T_CROFT = polarPath([[190, 0.2], [186, -2.4], [180, -5.0], [174, -7.0]])
  const T_TOR = polarPath([[232, 0.2], [228, 3.6], [221, 6.6], [216, 7.9]])
  trails.push(T_LOOK, T_HAMLET, T_BEACH, T_FOG, T_CROFT, T_TOR)
  const plazas: { x: number; z: number; r: number }[] = []

  // ---------------------------------------------------------------------------------------------------
  // Landmarks
  const pathYaw = Math.atan2(xzOf(1, 0).x, xzOf(1, 0).z) // local +Z pointing out along the spoke

  const wa = at(133, 0)
  const whaleArch: Placed = { x: wa.x, y: wa.y - 0.15, z: wa.z, ry: pathYaw }
  for (const s of [-1, 1]) {
    const f = loc(wa.x, wa.z, pathYaw, s * 3.7, 0)
    colCyl(f.x, f.z, 0.9, 2.4)
    hold(f.x, f.z, 1.6)
  }

  // the lookout promontory: plaza, anchor monument, telescope aimed at the wreck, bench, life ring
  const wreckP = at(510, -4)
  const lookC = at(rayCross(-0.4, -13) ?? 432, -0.4)
  plazas.push({ x: lookC.x, z: lookC.z, r: 5.5 })
  hold(lookC.x, lookC.z, 7)
  const an = at(rayCross(-1.5, -16) ?? 428, -1.5)
  const anchor: Placed = { x: an.x, y: an.y - 0.1, z: an.z, ry: yawSea(an.x, an.z) + 0.5 }
  colBox(an.x, an.y + 0.9, an.z, 1.25, 0.9, 1.25, anchor.ry)
  colCyl(an.x, an.z, 0.35, 6.5)
  const tel = at(rayCross(-0.1, -5.5) ?? 440, -0.1)
  vig(telescopeParts(), tel.x, tel.z, yawToward(tel.x, tel.z, wreckP.x, wreckP.z), -0.05)
  const bn = at(rayCross(0.75, -7.5) ?? 432, 0.75)
  add('benches', { x: bn.x, y: bn.y - 0.05, z: bn.z, ry: yawSea(bn.x, bn.z) + Math.PI })
  const lr = at(rayCross(-1.9, -5) ?? 432, -1.9)
  add('liferings', { x: lr.x, y: lr.y - 0.1, z: lr.z, ry: yawSea(lr.x, lr.z) + Math.PI })

  // the hamlet in its cove
  const hamletOd = [-9.3, -8.1, -5.0, -3.85]
  hamletOd.forEach((od, i) => {
    const r = rayCross(od, -8) ?? 410
    const p = at(r, od)
    const ry = yawSea(p.x, p.z)
    // built into the bank: the back wall dug in a little, the front on short stilts over the shore
    const mid = loc(p.x, p.z, ry, 0, 3.1)
    const floor = Math.max(Math.min(p.y + 0.25, gy(mid.x, mid.z) + 0.85), p.y - 2.3)
    add(i % 2 ? 'boathouses-ochre' : 'boathouses-red', { x: p.x, y: floor, z: p.z, ry })
    colBox(mid.x, floor + 1.6, mid.z, 2.35, 1.9, 3.2, ry)
    hold(mid.x, mid.z, 5.2)
    // gear piled behind each house
    const b = loc(p.x, p.z, ry, (i % 2 ? -1 : 1) * 2.0, -1.8)
    if (free(b.x, b.z, 0)) add(i % 2 ? 'potstacks' : 'clutter-a', { x: b.x, y: gy(b.x, b.z) - 0.05, z: b.z, ry: ry + (i % 2 ? 0.3 : -0.4) })
    // a gull on the ridge of every other house
    if (i % 2 === 0) {
      const g = loc(p.x, p.z, ry, 0, 1.2 + i)
      add('air-gulls-perched', { x: g.x, y: floor + 4.68, z: g.z, ry: ry + 1.2 })
    }
  })
  // slipway down the middle of the cove, with a dory on it
  const slipTop = at(rayCross(-6.6, -24) ?? 396, -6.6)
  const slipEnd = at(rayCross(-6.6, 6) ?? 424, -6.6)
  const boards: Layout['boards'] = [{ pts: [[slipTop.x, slipTop.z], [slipEnd.x, slipEnd.z]], w: 3.2, lift: 0.14 }]
  {
    const m = at(rayCross(-6.6, -6) ?? 412, -6.6)
    const ry = yawSea(m.x, m.z)
    const sl = Math.atan2(gy(slipTop.x, slipTop.z) - gy(slipEnd.x, slipEnd.z), Math.hypot(slipTop.x - slipEnd.x, slipTop.z - slipEnd.z))
    add('rowboats-red', { x: m.x, y: m.y + 0.12, z: m.z, ...tilt(ry + Math.PI, -sl) })
  }
  // the pier out over the ice, bollards, a life ring at its head
  {
    const o = at(rayCross(-5.75, 1) ?? 420, -5.75)
    const ry = yawSea(o.x, o.z)
    for (let k = 0; k < 5; k++) {
      const c = loc(o.x, o.z, ry, 0, 2 + k * 4)
      add('piers', { x: c.x, y: SEA_Y + 0.5, z: c.z, ry })
      if (k % 2 === 1) {
        for (const s of [-1, 1]) {
          const bp = loc(c.x, c.z, ry, s * 0.95, 0)
          add('bollards', { x: bp.x, y: SEA_Y + 0.55, z: bp.z, ry })
          if (s > 0 && k === 3) add('air-gulls-perched', { x: bp.x, y: SEA_Y + 1.22, z: bp.z, ry: ry - 0.8 })
        }
      }
    }
    const mid = loc(o.x, o.z, ry, 0, 10)
    colBox(mid.x, SEA_Y + 0.25, mid.z, 1.25, 0.3, 10, ry)
    const head = loc(o.x, o.z, ry, 1.0, 21.4)
    add('liferings', { x: head.x, y: SEA_Y + 0.55, z: head.z, ry: ry + Math.PI })
    for (let k = 0; k < 6; k++) hold(loc(o.x, o.z, ry, 0, 2 + k * 4).x, loc(o.x, o.z, ry, 0, 2 + k * 4).z, 3)
    // two rowboats tied alongside, frozen in
    const rb1 = loc(o.x, o.z, ry, 2.6, 9)
    add('rowboats-teal', { x: rb1.x, y: SEA_Y - 0.12, z: rb1.z, ry: ry + 0.12 })
    const rb2 = loc(o.x, o.z, ry, -2.7, 14.5)
    add('rowboats-red', { x: rb2.x, y: SEA_Y - 0.14, z: rb2.z, ry: ry - 0.1 })
    hold(rb1.x, rb1.z, 2.4)
    hold(rb2.x, rb2.z, 2.4)
  }
  // a short jetty at the cove's far side
  {
    const o = at(rayCross(-8.9, 1.5) ?? 418, -8.9)
    const ry = yawSea(o.x, o.z)
    for (let k = 0; k < 2; k++) {
      const c = loc(o.x, o.z, ry, 0, 2 + k * 4)
      add('piers', { x: c.x, y: SEA_Y + 0.5, z: c.z, ry })
      hold(c.x, c.z, 3)
    }
    const mid = loc(o.x, o.z, ry, 0, 4)
    colBox(mid.x, SEA_Y + 0.25, mid.z, 1.25, 0.3, 4, ry)
  }
  // the smokehouse above the cove: smoke, a hung lantern
  const sm = at(rayCross(-6.0, -34) ?? 388, -6.0)
  const smokehouse: Placed = { x: sm.x, y: sm.y - 0.05, z: sm.z, ry: yawSea(sm.x, sm.z) }
  {
    const c = loc(sm.x, sm.z, smokehouse.ry, SMOKE_TOP[0], SMOKE_TOP[2])
    smoke.push([c.x, sm.y + SMOKE_TOP[1], c.z])
    colBox(sm.x, sm.y + 1.5, sm.z, 2.2, 1.6, 1.8, smokehouse.ry)
    hold(sm.x, sm.z, 5)
  }

  // the lifeboat station at the top of the main beach, its slip and boat
  const lh = at(rayCross(3.6, -33) ?? 396, 3.6)
  const lifeHouse: Placed = { x: lh.x, y: lh.y - 0.15, z: lh.z, ry: yawSea(lh.x, lh.z) }
  colBox(lh.x, lh.y + 3, lh.z, 3.4, 3.2, 4.7, lifeHouse.ry)
  hold(lh.x, lh.z, 7)
  const door = loc(lh.x, lh.z, lifeHouse.ry, 0, 4.8)
  const slipBot = at(rayCross(3.6, 7) ?? 432, 3.6)
  boards.push({ pts: [[door.x, door.z], [slipBot.x, slipBot.z]], w: 3.4, lift: 0.14 })
  for (const s of [-1, 1]) {
    const a = loc(door.x, door.z, lifeHouse.ry, s * 1.1, 0), b = loc(slipBot.x, slipBot.z, lifeHouse.ry, s * 1.1, 0)
    boards.push({ pts: [[a.x, a.z], [b.x, b.z]], w: 0.22, lift: 0.3 })
  }
  let lifeboat: Placed
  {
    const p = at(rayCross(3.6, -9) ?? 418, 3.6)
    const q = at(rayCross(3.6, -3) ?? 424, 3.6)
    const sl = Math.atan2(p.y - q.y, Math.hypot(p.x - q.x, p.z - q.z))
    lifeboat = { x: p.x, y: p.y + 0.35, z: p.z, ry: lifeHouse.ry, rx: sl }
    colBox(p.x, p.y + 1.1, p.z, 1.2, 1.0, 3.5, lifeHouse.ry)
    hold(p.x, p.z, 4.5)
  }
  // the rowboat with its oars dragged up the beach, a message in a bottle at the tide line
  {
    const p = at(rayCross(2.55, -10) ?? 418, 2.55)
    const ry = yawSea(p.x, p.z) + Math.PI - 0.5
    add('rowboats-teal', { x: p.x, y: p.y + 0.05, z: p.z, ...tilt(ry, 0.12, 0.08) })
    hold(p.x, p.z, 2.5)
    const b = at(rayCross(4.7, -2.5) ?? 426, 4.7)
    vig(bottleParts(), b.x, b.z, 0.7, -0.02)
    hold(b.x, b.z, 1)
  }

  // the foghorn station on its point
  const fhOd = arcCross(495, -10.5, 1) ?? 8.5
  const fh = at(495, fhOd)
  const foghorn: Placed = { x: fh.x, y: fh.y - 0.1, z: fh.z, ry: yawSea(fh.x, fh.z) }
  colBox(fh.x, fh.y + 1.6, fh.z, 5.3, 2.4, 4.3, foghorn.ry)
  hold(fh.x, fh.z, 9)
  const mastW = loc(fh.x, fh.z, foghorn.ry, MAST.x, MAST.z)
  const beaconLamp: [number, number, number] = [mastW.x, fh.y - 0.1 + 0.7 + MAST.h + 3.4, mastW.z]
  colCyl(mastW.x, mastW.z, 0.7, 12, fh.y)
  add('benches', { ...(() => {
    const b = loc(fh.x, fh.z, foghorn.ry, 5.8, 1.5)
    return { x: b.x, y: gy(b.x, b.z) - 0.05, z: b.z }
  })(), ry: foghorn.ry + Math.PI })

  // the shipwreck, its fallen topmast and spilled cargo
  const wreckYaw = yawToward(wreckP.x, wreckP.z, xzOf(560, -11).x, xzOf(560, -11).z)
  const wreck: Placed = { x: wreckP.x, y: SEA_Y - 0.85, z: wreckP.z, ry: wreckYaw, rz: 0.36 }
  {
    const c = loc(wreckP.x, wreckP.z, wreckYaw, -0.6, 0)
    colBox(c.x, SEA_Y + 1.6, c.z, 3.6, 3.4, 12.5, wreckYaw)
    hold(wreckP.x, wreckP.z, 17)
  }
  const fm = loc(wreckP.x, wreckP.z, wreckYaw, -9.5, -3)
  const mast: Placed = { x: fm.x, y: SEA_Y, z: fm.z, ry: wreckYaw + 0.5 }
  colBox(fm.x, SEA_Y + 0.3, fm.z, 6, 0.35, 0.4, mast.ry - Math.PI / 2)
  hold(fm.x, fm.z, 6.5)
  for (let k = 0; k < 9; k++) {
    const a = rand() * Math.PI * 2, d = 15 + rand() * 9
    const x = wreckP.x + Math.cos(a) * d, z = wreckP.z + Math.sin(a) * d
    if (sdAt(x, z) < 8) continue
    const sink = rand() * 0.3
    add(k % 3 === 0 ? 'barrels' : 'crates', { x, y: SEA_Y - sink, z, ry: rand() * 6, rx: (rand() - 0.5) * 0.4, rz: (rand() - 0.5) * 0.3 })
  }

  // the sea arch, the stacks
  const sa = at(542, -6.6)
  const seaArch: Placed = { x: sa.x, y: sa.y - 0.6, z: sa.z, ry: yawToward(sa.x, sa.z, lookC.x, lookC.z) }
  for (const s of [-1, 1]) {
    const f = loc(sa.x, sa.z, seaArch.ry, s * 9.2, 0)
    colCyl(f.x, f.z, 4.0, 16, sa.y - 1)
  }
  hold(sa.x, sa.z, 16)
  for (const [r, od, h, w] of [[522, 5.0, 19, 5.5], [536, 6.9, 25, 6.5], [511, 7.9, 13, 4.6]] as const) {
    const p = at(r, od)
    add('seastacks', { x: p.x, y: p.y - 1.2, z: p.z, sx: w * 0.8, sy: h, sz: w * 0.7, ry: r * 0.1 })
    colCyl(p.x, p.z, w * 0.8, h, p.y - 1)
    hold(p.x, p.z, w + 3)
    add('air-gulls-perched', { x: p.x + 0.4, y: p.y - 1.2 + h - 0.25, z: p.z, ry: r })
  }

  // icebergs: three in the bay (one tabular with a seal colony), more out along the channel
  const bergs: [number, number, number, 'a' | 'b', number][] = [
    [566, 2.6, 8.5, 'b', 0.4],
    [533, -0.6, 6.0, 'a', 1.1],
    [583, -6.4, 7.5, 'a', 2.3],
    [626, 1.2, 10, 'b', 0.9],
    [668, -4.2, 9.5, 'a', 2.0],
    [712, 3.6, 12, 'a', 0.3],
    [760, -2.4, 11, 'b', 1.6],
    [806, 4.6, 10, 'a', 2.8],
    [848, -1.2, 15, 'a', 0.8],
    [842, 6.4, 9, 'b', 2.2],
  ]
  for (const [r, od, s, kind, ry] of bergs) {
    const p = at(r, od)
    add(kind === 'a' ? 'bergs-a' : 'bergs-b', { x: p.x, y: SEA_Y - (kind === 'a' ? 0.25 : 0.4), z: p.z, s, ry })
    if (kind === 'a') {
      // the peaked berg: four drums along its foot, each inside the faces from the ice up, under the faces round
      // it and over 2.3 m high, so the steep faces stay unclimbable
      for (const [lx, lz, r, top] of [[-0.01, -0.17, 0.62, 0.61], [0.71, 0.25, 0.43, 0.65], [-0.61, -0.17, 0.43, 0.59], [1.07, 0.43, 0.34, 0.67]]) {
        const c = loc(p.x, p.z, ry, lx * s, lz * s)
        colCyl(c.x, c.z, r * s, top * s + 0.25, SEA_Y - 0.5)
      }
    } else {
      // the tabular berg: a box inside the slab, under its flat top
      const c = loc(p.x, p.z, ry, -0.013 * s, 0.017 * s)
      colBox(c.x, SEA_Y - 0.4 + 0.205 * s, c.z, 0.93 * s, 0.505 * s, 0.72 * s, ry)
    }
    hold(p.x, p.z, s * (kind === 'a' ? 1.2 : 1.7))
  }

  // far islets in the fjord mouth, one with a lead-light
  for (const [r, od, s] of [[690, -5.6, 1.0], [832, -4.2, 1.1], [652, 5.8, 0.7]] as const) {
    const p = at(r, od)
    add('islets', { x: p.x, y: SEA_Y - 0.6, z: p.z, s, ry: r * 0.37 })
    hold(p.x, p.z, 12 * s)
  }
  const bt = at(772, 5.2)
  const beacon: Placed = { x: bt.x, y: SEA_Y - 0.6, z: bt.z, ry: 0.4, s: 1.25 }
  hold(bt.x, bt.z, 15)
  const lightLamp = loc(bt.x, bt.z, beacon.ry, LIGHT_LAMP[0] * 1.25, LIGHT_LAMP[2] * 1.25)
  const leadLamp: [number, number, number] = [lightLamp.x, beacon.y + LIGHT_LAMP[1] * 1.25, lightLamp.z]

  // ice-fishing hole far out, with a bucket and a stool
  {
    const p = at(559, -2.4)
    vig(iceFishParts(), p.x, p.z, 0.8, 0)
    hold(p.x, p.z, 3.5)
  }

  // the croft: three upturned-boat sheds round a yard on the knoll
  const croft = at(168, -8.8)
  hold(croft.x, croft.z, 3)
  for (const [r, od, face] of [[176, -10.4, 0.9], [161, -10.9, -0.3], [168, -12.6, 2.0]] as const) {
    const p = at(r, od)
    const ry = yawToward(p.x, p.z, croft.x, croft.z) + Math.PI
    add('boatsheds', { x: p.x, y: p.y - 0.1, z: p.z, ry: ry + face * 0.05 })
    colBox(p.x, p.y + 1.2, p.z, 1.8, 1.3, 3.6, ry)
    hold(p.x, p.z, 4.8)
    const st = loc(p.x, p.z, ry, 0.6, 1.2)
    smoke.push([st.x, p.y + 3.5, st.z])
  }
  {
    const l = at(165, -6.6)
    vig(laundryParts(), l.x, l.z, yawToward(l.x, l.z, croft.x, croft.z) + Math.PI / 2, -0.05)
    hold(l.x, l.z, 3)
    const b = at(171, -7.2)
    vig(barrowParts(), b.x, b.z, 2.3, -0.02)
    hold(b.x, b.z, 1.2)
    const fr = at(180, -12.8)
    add('fishracks', { x: fr.x, y: fr.y - 0.05, z: fr.z, ry: yawToTree(fr.x, fr.z) + 1.3 })
    colBox(fr.x, fr.y + 1.2, fr.z, 2.6, 1.2, 0.3, yawToTree(fr.x, fr.z) + 1.3)
    hold(fr.x, fr.z, 3.5)
    const dr = at(158, -6.4)
    add('dories', { x: dr.x, y: dr.y - 0.05, z: dr.z, ry: 0.4 })
    hold(dr.x, dr.z, 2.6)
    const lp = at(176, -7.2)
    add('lanterns', { x: lp.x, y: lp.y - 0.05, z: lp.z, ry: yawToward(lp.x, lp.z, croft.x, croft.z) })
    hold(lp.x, lp.z, 1)
    const ps = at(163, -8.0)
    add('potstacks', { x: ps.x, y: ps.y - 0.05, z: ps.z, ry: 1.1 })
    hold(ps.x, ps.z, 1.6)
  }

  // snowman sailor by the path
  {
    const p = at(151, 3.8)
    vig(snowmanParts(), p.x, p.z, yawToward(p.x, p.z, at(151, 0).x, at(151, 0).z), -0.15)
    colCyl(p.x, p.z, 0.75, 2.2)
    hold(p.x, p.z, 2)
  }

  // ---------------------------------------------------------------------------------------------------
  // Tors (granite outcrops on the knolls and headlands)
  for (const [r, od, s, ry] of [[214, 8.8, 2.0, 0.3], [146, 10.5, 1.5, 1.4], [240, -12, 1.7, 2.6], [300, 12.6, 1.6, 0.9], [474, -12.6, 2.1, 1.8], [458, 13.2, 1.8, 2.9], [528, -12.2, 2.4, 0.7], [118, -9.5, 1.2, 3.3]] as const) {
    const p = at(r, od)
    add('tors', { x: p.x, y: p.y - 0.3, z: p.z, s, ry })
    // a box in the bottom slab, the block on its right, the outer part of the low block on its left (none of its top is
    // left standable under the bottom slab) and the slab on top of the bottom one, from under the ground to just below
    // that slab's top: each reaches to within the roughened faces' bumps (0.4 m), so the faces stop a player where
    // they are drawn. The two small slabs higher up are out of reach. [x, z, hx, hz, turn, top, drawn top]
    for (const [lx, lz, hx, hz, turn, top, drawn] of [[0.072, 0.005, 1.6, 1.31, 0.052, 1.16, 1.3], [2.1, 0.62, 0.9, 0.8, 0.043, 1.38, 1.7], [-2.186, -0.851, 0.29, 0.515, -0.348, 0.76, 0.85], [0.17, 0, 1.29, 1.11, 0.35, 2.28, 2.48]]) {
      const c = loc(p.x, p.z, ry, lx * s, lz * s)
      if (p.y - 0.3 + drawn * s - gy(c.x, c.z) < 0.8 || railBlocked(c.x, c.z, Math.hypot(hx, hz) * s)) continue
      colBox(c.x, p.y - 0.3 + ((top - 0.5) / 2) * s, c.z, hx * s, ((top + 0.5) / 2) * s, hz * s, ry + turn)
    }
    hold(p.x, p.z, 3.2 * s)
    add('cairns', { ...(() => {
      const c = loc(p.x, p.z, ry, 3.3 * s, 1.0 * s)
      return { x: c.x, y: gy(c.x, c.z) - 0.05, z: c.z }
    })(), ry, s: 0.8 })
  }
  {
    const t = at(214, 8.8)
    const b = loc(t.x, t.z, 0.3, -1.5, -5.2)
    add('benches', { x: b.x, y: gy(b.x, b.z) - 0.05, z: b.z, ry: yawToward(b.x, b.z, at(330, 0).x, at(330, 0).z) })
  }

  // the stone ruin of an old crofter's cottage on the right
  const ru = at(262, 9.6)
  const ruin: Placed = { x: ru.x, y: ru.y - 0.1, z: ru.z, ry: yawToTree(ru.x, ru.z) + 0.35 }
  for (const [lx, lz, hx, hz] of [[0, -2.6, 3.4, 0.4], [-3.2, 0, 0.4, 2.8], [3.2, 0.4, 0.4, 2.0]] as const) {
    const c = loc(ru.x, ru.z, ruin.ry, lx, lz)
    colBox(c.x, ru.y + 1.2, c.z, hx, 1.3, hz, ruin.ry)
  }
  hold(ru.x, ru.z, 6.5)

  // drystone walls across the moor (gap at the path), with big end stones
  const wallRuns = [polarPath([[207, -14.2], [204, -10], [201.5, -6], [200.5, -2.1]], 2.35), polarPath([[200.5, 2.1], [200, 6], [203, 10], [206.5, 14.2]], 2.35)]
  for (const run of wallRuns) {
    for (let i = 0; i < run.length - 1; i++) {
      const [ax, az] = run[i], [bx, bz] = run[i + 1]
      const x = (ax + bx) / 2, z = (az + bz) / 2
      if (blocked(x, z, 0.5) || kept(x, z, 0.5)) continue
      if (nearTrail(x, z, 1.8)) continue
      const ry = Math.atan2(bx - ax, bz - az) + Math.PI / 2
      add('walls', { x, y: gy(x, z) - 0.12, z, ry, sx: Math.hypot(bx - ax, bz - az) / 2.35 })
    }
    for (let i = 0; i < run.length - 3; i += 3) {
      const [ax, az] = run[i], [bx, bz] = run[i + 3]
      const x = (ax + bx) / 2, z = (az + bz) / 2
      if (blocked(x, z, 0) || nearTrail(x, z, 1.5)) continue
      colBox(x, gy(x, z) + 0.5, z, Math.hypot(bx - ax, bz - az) / 2, 0.55, 0.42, Math.atan2(bx - ax, bz - az) + Math.PI / 2)
    }
    for (const k of [0, run.length - 1]) {
      const [x, z] = run[k]
      if (Math.hypot(x, z) > 0 && !blocked(x, z, 0)) add('boulders', { x, y: gy(x, z) - 0.25, z, s: 1.1, ry: x })
    }
  }

  // cairns along the path, signposts at the forks
  for (let r = 150, i = 0; r <= 298; r += 25, i++) {
    const p = at(r, ((i % 2 ? 1 : -1) * 4.6 * 180) / Math.PI / r)
    if (kept(p.x, p.z, 0.5)) continue
    add('cairns', { x: p.x, y: p.y - 0.05, z: p.z, ry: r })
  }
  for (const [r, od, face] of [[118, -1.6, 0], [192, 1.4, 0], [384, 1.4, 1], [403, 5.2, 1]] as const) {
    const p = at(r, od)
    add('signposts', { x: p.x, y: p.y - 0.05, z: p.z, ry: yawToTree(p.x, p.z) + Math.PI + face * 0.6 })
    hold(p.x, p.z, 1)
  }

  // lantern posts along the coastal trails and in the hamlet
  for (const t of [T_LOOK, T_HAMLET, T_BEACH]) {
    for (let i = 3; i < t.length; i += 5) {
      const [x, z] = t[i]
      const [nx, nz] = t[Math.min(t.length - 1, i + 1)]
      const dx = nx - x, dz = nz - z
      const l = Math.hypot(dx, dz) || 1
      const side = i % 2 ? 1 : -1
      const px = x - (dz / l) * 1.9 * side, pz = z + (dx / l) * 1.9 * side
      if (kept(px, pz, 0.6)) continue
      add('lanterns', { x: px, y: gy(px, pz) - 0.05, z: pz, ry: Math.atan2(dx, dz) + (side > 0 ? -Math.PI / 2 : Math.PI / 2) })
      hold(px, pz, 0.8)
    }
  }

  // ---------------------------------------------------------------------------------------------------
  // Sea cliffs: stepped granite blocks hung from the cliff top down to the ice, along every cliffy stretch
  // of the shore; taller walls at the foot of the hills along the fjord mouth
  const cliffTops: { x: number; z: number; y: number; ry: number; nx: number; nz: number }[] = []
  /** Distance along (nx, nz)·dir from (x, z) until test(groundHeight) holds (0.5 m steps), or max. */
  const march = (x: number, z: number, nx: number, nz: number, dir: number, test: (h: number, d: number) => boolean, max: number) => {
    for (let d = 0; d <= max; d += 0.5) if (test(gy(x + nx * d * dir, z + nz * d * dir), d)) return d
    return max
  }
  const cliff = (sp: { x: number; z: number; nx: number; nz: number; r: number }, far: boolean) => {
    const yaw = Math.atan2(sp.nx, sp.nz)
    const foot = march(sp.x, sp.z, sp.nx, sp.nz, 1, (h) => h <= SEA_Y + 0.3, 40)
    let top: number
    if (far) {
      const H = 9 + rand() * 5
      top = march(sp.x, sp.z, sp.nx, sp.nz, -1, (h) => h >= SEA_Y + H, 46)
    } else {
      // the cliff-top edge: where the ground stops climbing steeply
      top = march(sp.x, sp.z, sp.nx, sp.nz, -1, (h, d) => d > 0 && gy(sp.x - sp.nx * (d + 1), sp.z - sp.nz * (d + 1)) - h < 0.3, 16) + 0.7
    }
    const ox = sp.x - sp.nx * top, oz = sp.z - sp.nz * top
    const oy = gy(ox, oz) - 0.3
    const sy = oy - SEA_Y + 1.3
    const sz = top + foot + 0.7 + rand() * 1.3
    const sx = far ? 12 + rand() * 6 : 6.4 + rand() * 3
    const ry = yaw + (rand() - 0.5) * 0.36
    add('cliffrocks', { x: ox, y: oy, z: oz, sx, sy, sz, ry, rz: (rand() - 0.5) * 0.07 })
    if (!far && Math.hypot(ox, oz) < 596) {
      const c = loc(ox, oz, ry, 0, sz / 2)
      // its top a hair under the columns' (which step down at most 3.5% of the height toward the sea)
      colBox(c.x, oy - 0.505 * sy, c.z, sx * 0.47, 0.495 * sy, sz / 2, ry)
    }
    return { ox, oz, oy, yaw, sz, foot }
  }
  for (const sp of shorePoints(0, 5.6, 405, 598)) {
    if (sp.beach > 0.33) continue
    const c = cliff(sp, false)
    cliffTops.push({ x: c.ox, z: c.oz, y: c.oy, ry: c.yaw, nx: sp.nx, nz: sp.nz })
    if (rand() < 0.5) {
      const d = c.sz + 0.3 + rand() * 2.5
      const t = { x: c.ox + sp.nx * d, z: c.oz + sp.nz * d }
      const s = 0.8 + rand() * 1.4, ry = rand() * 6
      add('boulders', { x: t.x, y: SEA_Y - 0.3, z: t.z, s, ry })
      rock('boulders', t.x, SEA_Y - 0.3, t.z, s, ry, SEA_Y)
    }
  }
  for (const sp of shorePoints(0, 12, 598, 880)) cliff(sp, true)

  // cliff-top fences: along the promontory between the two beaches, and round the foghorn point
  const fenceRuns = [frontLine(-3.9, 2.35, -3.0, 0.3), sideLine(468, 512, -3.2, 1, 2.0)]
  for (const run of fenceRuns) {
    const posts: [number, number][] = []
    let acc = 99
    for (let i = 0; i < run.length; i++) {
      if (i > 0) acc += Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1])
      if (acc < 2.6) continue
      acc = 0
      const [x, z] = run[i]
      if (kept(x, z, 0.3)) continue
      posts.push([x, z])
    }
    for (let i = 0; i < posts.length; i++) {
      const [x, z] = posts[i]
      add('fenceposts', { x, y: gy(x, z) - 0.08, z, ry: x })
      if (i === 0) continue
      const [px, pz] = posts[i - 1]
      const len = Math.hypot(x - px, z - pz)
      if (len > 4.2) continue
      const mx = (x + px) / 2, mz = (z + pz) / 2
      const y0 = gy(px, pz), y1 = gy(x, z)
      add('fenceropes', { x: mx, y: (y0 + y1) / 2 - 0.08, z: mz, sx: len, ry: Math.atan2(-(z - pz), x - px), rz: Math.atan2(y1 - y0, len) })
      colBox(mx, (y0 + y1) / 2 + 0.6, mz, len / 2, 0.6, 0.1, Math.atan2(-(z - pz), x - px))
    }
  }

  // puffins along the cliff edges by the lookout and the right headland; boulders on the rims
  const puffins: Placed[] = []
  for (const c of cliffTops) {
    const r = Math.hypot(c.x, c.z)
    const odd = ((Math.atan2(c.x, -c.z) * 180) / Math.PI + 360 - 240 + 540) % 360 - 180
    const nearLook = odd > -4 && odd < 1.5 && r < 470
    const rightHead = odd > 7.5 && r > 445 && r < 560
    const leftHead = odd < -8.8 && r > 450 && r < 560
    if (nearLook || rightHead || leftHead) {
      const n = 1 + Math.floor(rand() * 3)
      for (let k = 0; k < n; k++) {
        const e = 2.2 + rand() * 1.4
        const x = c.x + c.nx * e + (rand() - 0.5) * 2.5, z = c.z + c.nz * e + (rand() - 0.5) * 2.5
        if (sdAt(x, z) > -1.2) continue
        puffins.push({ x, y: gy(x, z) - 0.02, z, ry: c.ry + (rand() - 0.5) * 1.2, s: 1.7 })
      }
    }
    if (!nearLook && rand() < 0.4) {
      const x = c.x - c.nx * (1 + rand() * 4), z = c.z - c.nz * (1 + rand() * 4)
      if (free(x, z, 0.5)) {
        const s = 0.6 + rand() * 1.1
        const kind = rand() < 0.5 ? 'boulders' : 'blocks', y = gy(x, z) - 0.2 * s, ry = rand() * 6
        add(kind, { x, y, z, s, ry })
        rock(kind, x, y, z, s, ry, gy(x, z))
      }
    }
  }

  // ---------------------------------------------------------------------------------------------------
  // The sea ice: leads, pressure ridges, floes, slabs at the beaches and round the wreck and bergs
  const leads = [
    polarPath([[451, 1.2], [470, -0.6], [490, 0.6], [507, 2.2], [526, 2.2], [545, 3.6]], 3),
    polarPath([[468, 6.0], [482, 4.2], [494, 4.9]], 3),
    polarPath([[602, -3.6], [640, -0.4], [690, -2.2], [740, 1.2], [790, -0.8], [850, 1.6]], 4),
  ]
  const bobbers: Placed[] = []
  for (const t of [0.35, 0.62]) {
    const L = leads[0]
    const [x, z] = L[Math.floor(t * (L.length - 1))]
    bobbers.push({ x, y: SEA_Y + 0.02, z, ry: t * 9 })
    hold(x, z, 1.5)
  }
  const ridges = [polarPath([[476, 4.2], [492, 6.0], [503, 5.0]], 1.3), polarPath([[548, -1.8], [561, 0.4], [574, -0.6], [588, 1.8]], 1.3), polarPath([[462, -6.4], [474, -7.4], [488, -7.0]], 1.3)]
  for (const rdg of ridges)
    for (const [x, z] of rdg) {
      if (kept(x, z, 0.5) || sdAt(x, z) < 4 || gy(x, z) > SEA_Y + 0.3) continue
      for (let k = 0; k < 2; k++) add('iceslabs', { x: x + (rand() - 0.5) * 1.6, y: SEA_Y + 0.1 + rand() * 0.35, z: z + (rand() - 0.5) * 1.6, sx: 1.4 + rand() * 1.6, sy: 1 + rand() * 0.8, sz: 1.1 + rand() * 1.2, ry: rand() * 6.28, rx: (rand() - 0.5) * 1.1, rz: (rand() - 0.5) * 1.2 })
    }
  // stacked slabs along the waterline of the beaches, rubble along the cliff feet
  for (const sp of shorePoints(2.2, 2.2, 405, 600)) {
    const n = sp.beach > 0.4 ? 3 : rand() < 0.35 ? 1 : 0
    for (let k = 0; k < n; k++) {
      const d = 0.5 + rand() * 4
      const x = sp.x + sp.nx * d + (rand() - 0.5) * 2, z = sp.z + sp.nz * d + (rand() - 0.5) * 2
      if (kept(x, z, 0.3)) continue
      add('iceslabs', { x, y: gy(x, z) + 0.05 + rand() * 0.3, z, sx: 1.2 + rand() * 1.6, sy: 0.9 + rand() * 0.7, sz: 1 + rand() * 1.2, ry: rand() * 6.28, rx: (rand() - 0.5) * 1.3, rz: (rand() - 0.5) * 1.3 })
    }
  }
  // a pressure rim round the wreck and round each berg's foot
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * Math.PI * 2
    const l = loc(wreckP.x, wreckP.z, wreckYaw, Math.cos(a) * 5.5, Math.sin(a) * 15)
    add('iceslabs', { x: l.x, y: SEA_Y + 0.15, z: l.z, sx: 1.8 + rand(), sy: 1.2, sz: 1.4, ry: a + rand(), rx: (rand() - 0.5) * 1.4, rz: (rand() - 0.5) * 1.4 })
  }
  for (const [r, od, s, kind] of bergs) {
    if (r > 600) continue
    const p = xzOf(r, od)
    const rr = s * (kind === 'a' ? 1.0 : 1.45)
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + rand() * 0.4
      add('iceslabs', { x: p.x + Math.cos(a) * rr, y: SEA_Y + 0.12, z: p.z + Math.sin(a) * rr, sx: 1.6 + rand() * 1.4, sy: 1.2, sz: 1.3 + rand(), ry: a, rx: (rand() - 0.5) * 1.2, rz: (rand() - 0.5) * 1.2 })
    }
  }
  // floes over the whole sea
  // floes: broken pack ice in bands along the leads and the outer bay, sparse elsewhere
  const pack = (x: number, z: number) => Math.min(...leads.map((l) => distToLine(x, z, l)))
  const floeSpots = scatterWedge(8, 8101, 300, {
    r0: 440,
    r1: 870,
    edge: 0.72,
    spacing: 5.5,
    ignoreBlocked: true,
    density: (x, z) => {
      const d = pack(x, z)
      return 0.12 + 0.75 * (1 - smoothstep(5, 22, d)) + 0.3 * Math.max(0, Math.sin(x * 0.05 + 1.1) * Math.cos(z * 0.043 - 0.4))
    },
    filter: (x, z) => gy(x, z) < SEA_Y + 0.2 && sdAt(x, z) > 4 && !kept(x, z, 2.5) && pack(x, z) > 4,
  })
  for (const f of floeSpots) {
    const s = 1.6 + f.t * f.t * 5.5 + (f.r > 600 ? 1.5 : 0)
    add(f.u < 0.6 ? 'floes-a' : 'floes-b', { x: f.x, y: SEA_Y, z: f.z, sx: s * (0.75 + f.u * 0.6), sy: 1, sz: s, ry: f.t * 40 })
  }

  // seals: a colony by the tabular berg, a pair by the wreck, some on the beach ice and by the stacks
  const seals: Placed[] = []
  const sealAt = (r: number, od: number, ry: number) => {
    const p = xzOf(r, od)
    seals.push({ x: p.x, y: Math.max(gy(p.x, p.z), SEA_Y) + 0.1, z: p.z, ry })
    hold(p.x, p.z, 1.6)
  }
  for (const [r, od, ry] of [
    [555, 0.6, 0.5], [557, 1.6, 2.2], [553, 2.5, 4.0], [576, 1.0, 1.0], [575, 4.6, 5.1], [559, 4.9, 3.0],
    [496, -2.0, 1.2], [499, -1.0, 4.4],
    [436, 2.4, 2.6], [438, 4.6, 0.3],
    [517, 3.2, 5.6], [530, 5.4, 0.9],
    [470, -4.4, 2.0],
  ] as const)
    sealAt(r, od, ry)

  // gulls wheeling: over the hamlet, the lookout cliffs, the wreck and the stacks
  const gulls: Circle[] = []
  for (const [r, od, n, rad, h] of [[425, -6.6, 5, 16, 16], [450, -0.5, 3, 12, 20], [512, -4, 4, 18, 24], [528, 6.2, 3, 12, 30]] as const) {
    const c = xzOf(r, od)
    for (let k = 0; k < n; k++) gulls.push({ x: c.x, y: 0, z: c.z, r: rad * (0.7 + rand() * 0.6), h: h + rand() * 7, speed: (0.18 + rand() * 0.14) * (k % 2 ? 1 : -1), phase: rand() * 6.28 })
  }
  // the polar bear's beat along the far edge of the bay ice
  const bear = { pts: polarPath([[586, -3.2], [588, 0.5], [585, 3.6], [589, 7.2]], 2), y: SEA_Y }

  // ---------------------------------------------------------------------------------------------------
  // The approach to the lighthouse: lamp posts along the last stretch of the spoke path, broken drystone walls
  // and junipers either side, leading up to the POI's gateway arch (local +X of a pathYaw prop points at −off)
  for (const [r, side] of [[258, 1], [266, -1], [274, 1], [282, -1]] as const) {
    const p = xzOf(r, ((side * 3.4) / r) * (180 / Math.PI))
    add('lanterns', { x: p.x, y: gy(p.x, p.z) - 0.05, z: p.z, ry: side > 0 ? pathYaw : pathYaw + Math.PI })
    hold(p.x, p.z, 1.2)
  }
  for (const [r0, n, side] of [[265, 4, -1], [274, 4, 1]] as const) {
    for (let k = 0; k < n; k++) {
      if (k === 2 && side > 0) continue // a gap in the wall
      const r = r0 + k * 2.5
      const p = xzOf(r, ((side * 6.4) / r) * (180 / Math.PI))
      const ry = pathYaw - Math.PI / 2
      add('walls', { x: p.x, y: gy(p.x, p.z) - 0.08, z: p.z, ry: ry + (rand() - 0.5) * 0.06 })
      colBox(p.x, gy(p.x, p.z) + 0.5, p.z, 1.22, 0.5, 0.38, ry)
      hold(p.x, p.z, 1.8)
    }
  }
  for (const [r, lat, s] of [[263, -8.4, 1.0], [270, 8.6, 1.2], [277, -9.2, 0.9], [284, 8.0, 1.1], [287, -8.0, 1.0], [268, 11.5, 0.8]] as const) {
    const p = xzOf(r, (lat / r) * (180 / Math.PI))
    add('junipers', { x: p.x, y: gy(p.x, p.z) - 0.1, z: p.z, s, ry: rand() * 6.28 })
    hold(p.x, p.z, 1.6 * s)
  }

  // the threshold where the spoke path leaves the village: a lantern either side, a finger post pointing out
  // along the path to the coast, a couple of rocks and cushions of heather
  for (const side of [-1, 1]) {
    const p = xzOf(107, ((side * 3.3) / 107) * (180 / Math.PI))
    add('lanterns', { x: p.x, y: gy(p.x, p.z) - 0.05, z: p.z, ry: side > 0 ? pathYaw : pathYaw + Math.PI })
    hold(p.x, p.z, 1.2)
  }
  {
    const p = xzOf(111.5, (4.6 / 111.5) * (180 / Math.PI))
    add('signposts', { x: p.x, y: gy(p.x, p.z) - 0.05, z: p.z, ry: pathYaw - Math.PI / 2 })
    hold(p.x, p.z, 1.2)
  }
  for (const [r, lat, kind, s] of [[106, -7.6, 'boulders', 1.05], [110, 8.8, 'boulders', 0.8], [114, -10.4, 'junipers', 1.1], [108, 11.2, 'heathers', 1.0], [116, 6.6, 'heathers', 0.9], [111, -5.8, 'heathers', 0.85]] as const) {
    const p = xzOf(r, (lat / r) * (180 / Math.PI))
    add(kind, { x: p.x, y: gy(p.x, p.z) - (kind === 'boulders' ? 0.18 * s : 0.08), z: p.z, s, ry: r * 1.7 })
    hold(p.x, p.z, 1.4 * s)
  }

  // ---------------------------------------------------------------------------------------------------
  // Plants, rocks and driftwood over the land
  const isLand = (x: number, z: number, m = 4) => sdAt(x, z) < -m
  const poiC = at(330, 0)
  // three gulls riding the wind round the lighthouse tower (POI-local (4, −13); local +Z points at the tree)
  {
    const zx = -poiC.x / Math.hypot(poiC.x, poiC.z), zz = -poiC.z / Math.hypot(poiC.x, poiC.z)
    const tx = poiC.x + 4 * zz - 13 * zx, tz = poiC.z - 4 * zx - 13 * zz
    for (let k = 0; k < 3; k++) gulls.push({ x: tx, y: 0, z: tz, r: 8 + k * 2.2, h: 30 + rand() * 6, speed: (0.2 + rand() * 0.1) * (k % 2 ? 1 : -1), phase: rand() * 6.28 })
  }
  /** Open land for scatter: off the spoke path, trails and keep-outs, and outside the lighthouse's own pad. */
  const landFree = (x: number, z: number, pad = 0) =>
    Math.hypot(x, z) > 106 + Math.max(0, pad) && pathMask(x, z) <= 0.25 && Math.hypot(x - poiC.x, z - poiC.z) > 46 + pad && !kept(x, z, pad) && !nearTrail(x, z, 2.2 + pad)
  const grove = (x: number, z: number) => 0.5 + 0.5 * Math.sin(x * 0.045 + 1.2) * Math.cos(z * 0.05 - 0.7) + 0.25 * Math.sin(x * 0.11 - z * 0.09)
  // wind-bent pines: groves on the moor, lines on the headlands, a scattering on the backdrop hills
  const pineSpots = [
    ...scatterWedge(8, 8201, 170, { r0: 108, r1: 420, spacing: 7, ignoreBlocked: true, density: (x, z, r) => (grove(x, z) - 0.35) * (r > 380 ? 0.5 : 1.3), filter: (x, z) => isLand(x, z, 22) && landFree(x, z, 2.5) && slopeAt(x, z) < 24 }),
    ...scatterWedge(8, 8202, 60, { r0: 420, r1: 590, edge: 0.96, spacing: 8, density: (x, z) => grove(x, z) * 0.9, filter: (x, z, _r, off) => Math.abs(off) > 0.17 && isLand(x, z, 14) && free(x, z, 2.5) && slopeAt(x, z) < 26 }),
    ...scatterWedge(8, 8203, 90, { r0: 595, r1: 840, edge: 0.96, spacing: 12, ignoreBlocked: true, filter: (x, z) => isLand(x, z, 22) && slopeAt(x, z) < 32 }),
  ]
  for (const p of pineSpots) {
    const tall = p.u < 0.62
    const s = (tall ? 0.85 : 0.9) + p.t * 0.6 + (p.r > 595 ? 0.6 : 0)
    const ry = yawToTree(p.x, p.z) + (p.t - 0.5) * 0.6
    add(tall ? 'bentpines-a' : 'bentpines-b', { x: p.x, y: p.y - 0.25, z: p.z, s, ry, color: p.t < 0.3 ? '#e4ecdf' : p.t > 0.8 ? '#f4f6ee' : '#ffffff' })
    if (p.r < 560 && (tall || s > 1.1)) colCyl(p.x, p.z, 0.32 * s, 3.2 * s)
  }
  // flag pines: lone wind-bent pines flanking the moor walk every 30 m, alternating sides, so the line of the
  // walk reads from the tree and from the knolls (the biome keeps the forest thin along it)
  for (let r = 128, i = 0; r <= 248; r += 30, i++) {
    const side = i % 2 ? 1 : -1
    const p = at(r, ((side * 9.5) / r) * (180 / Math.PI))
    if (kept(p.x, p.z, 1) || blocked(p.x, p.z, 1) || nearTrail(p.x, p.z, 2)) continue
    const s = 1.05 + (i % 3) * 0.12
    add('bentpines-a', { x: p.x, y: p.y - 0.25, z: p.z, s, ry: yawToTree(p.x, p.z) + side * 0.25, color: '#ffffff' })
    colCyl(p.x, p.z, 0.32 * s, 3.2 * s)
  }
  // rowans: a scarlet accent here and there on the moor, by the walls and the ruin
  for (const p of scatterWedge(8, 8211, 26, { r0: 112, r1: 470, edge: 0.94, spacing: 22, ignoreBlocked: true, filter: (x, z) => isLand(x, z, 18) && landFree(x, z, 2) && slopeAt(x, z) < 22 })) {
    add('rowans', { x: p.x, y: p.y - 0.1, z: p.z, s: 0.85 + p.t * 0.5, ry: p.u * 6.28 })
    colCyl(p.x, p.z, 0.18, 2.4)
    hold(p.x, p.z, 1.5)
  }
  // juniper and heather: low cushions everywhere the snow is thin, thickest on the knolls and by the walls
  const scrub = (x: number, z: number) => 0.5 + 0.5 * Math.sin(x * 0.083 + 0.7) * Math.cos(z * 0.071 - 1.9) + 0.3 * Math.sin(x * 0.21 + z * 0.17)
  for (const p of scatterWedge(8, 8221, 420, { r0: 106, r1: 590, edge: 0.95, spacing: 3.6, ignoreBlocked: true, density: (x, z) => Math.max(0, scrub(x, z) - 0.25) * 1.1, filter: (x, z) => isLand(x, z, 5) && landFree(x, z, 0.4) && slopeAt(x, z) < 30 })) {
    const jun = p.u < 0.42
    add(jun ? 'junipers' : 'heathers', { x: p.x, y: p.y - 0.08, z: p.z, s: (jun ? 0.8 : 0.85) + p.t * 0.7, ry: p.u * 40, color: p.t > 0.7 ? '#e9ddd2' : '#ffffff' })
  }
  // boulders, blocks and flat granite outcrops: clusters inland, a few big ones
  for (const p of scatterWedge(8, 8301, 190, { r0: 106, r1: 590, edge: 0.95, spacing: 5, ignoreBlocked: true, density: (x, z) => 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(x * 0.07 + 2) * Math.sin(z * 0.06 - 1)), filter: (x, z) => isLand(x, z, 3) && landFree(x, z, 1) })) {
    const big = p.t > 0.86
    if (p.u > 0.82) {
      // a low whaleback of granite breaking the snow, tilted so one edge stands proud
      // (bare rock, scoured clean by the wind: a snow-capped slab this flat reads as a white plate)
      const w = 1.5 + p.t * 1.5
      const h = 0.95 + (p.u - 0.82) * 3
      if ([[w * 1.2, 0], [-w * 1.2, 0], [0, w], [0, -w]].some(([dx, dz]) => pathMask(p.x + dx, p.z + dz) > 0.05)) continue
      add('slabs', { x: p.x, y: p.y - 0.4 * h, z: p.z, sx: w, sy: h, sz: w * 0.72, ry: p.t * 30, rz: (p.t - 0.5) * 0.3 })
      continue
    }
    const s = big ? 1.5 + p.u * 1.6 : 0.45 + p.u * 0.9
    // big rocks keep their whole footprint off the spoke path
    if (s > 0.9 && [[s, 0], [-s, 0], [0, s], [0, -s]].some(([dx, dz]) => pathMask(p.x + dx, p.z + dz) > 0.05)) continue
    const kind = p.u < 0.62 ? 'boulders' : 'blocks'
    add(kind, { x: p.x, y: p.y - 0.18 * s, z: p.z, s, ry: p.t * 30, rz: (p.u - 0.5) * 0.25 })
    rock(kind, p.x, p.y - 0.18 * s, p.z, s, p.t * 30, p.y, (p.u - 0.5) * 0.25)
  }
  // small stones everywhere (and on the beaches)
  for (const p of scatterWedge(8, 8302, 520, { r0: 104, r1: 594, edge: 0.95, spacing: 4.5, ignoreBlocked: true, filter: (x, z) => sdAt(x, z) < 1.5 && landFree(x, z, 0) })) {
    add('stones', { x: p.x, y: p.y - 0.06, z: p.z, s: 0.18 + p.t * 0.3, ry: p.u * 20 })
  }
  // dune grass: thick along the shore and the beaches, tufts across the moor
  for (const p of scatterWedge(8, 8401, 1700, { r0: 104, r1: 594, edge: 0.95, spacing: 2.6, ignoreBlocked: true, density: (x, z, r) => {
    const sd = sdAt(x, z)
    if (sd > -1.5) return 0
    const shore = sd > -70 ? 1 - Math.max(0, (-sd - 25) / 45) : 0
    const tuft = 0.5 + 0.5 * Math.sin(x * 0.13 + 0.4) * Math.cos(z * 0.11 + 2.1)
    return Math.max(shore * (0.65 + 0.35 * tuft), (r < 400 ? 0.2 : 0.1) * tuft * tuft)
  }, filter: (x, z) => landFree(x, z, -0.6) })) {
    add('dunegrass', { x: p.x, y: p.y - 0.05, z: p.z, s: 0.75 + p.t * 0.7, ry: p.u * 30 })
  }
  // a flock of sheep grazing round the croft, and a few by the ruin
  const sheep: Placed[] = []
  for (const [cr, cod, n, rad, seed] of [[182, -9.5, 8, 16, 8701], [272, 11.6, 4, 9, 8702], [128, 7.5, 3, 7, 8703]] as const) {
    const c = at(cr, cod)
    const bush = [...(items.junipers ?? []), ...(items.heathers ?? []), ...(items.boulders ?? []), ...(items.slabs ?? [])]
    const clear = (x: number, z: number) => !bush.some((b) => Math.abs(b.x - x) < 6 && (b.x - x) ** 2 + (b.z - z) ** 2 < (1.3 + 1.1 * (b.sx ?? b.s ?? 1)) ** 2)
    for (const p of scatterDisc(c.x, c.z, rad, seed, n, { spacing: 2.4, ignoreBlocked: true, filter: (x, z) => landFree(x, z, 0.8) && slopeAt(x, z) < 20 && clear(x, z) }))
      sheep.push({ x: p.x, y: p.y - 0.04, z: p.z, ry: p.t * 6.28, s: 0.95 + p.u * 0.2 })
  }
  // driftwood on the beaches and among the dunes, a few on the moor
  for (const p of scatterWedge(8, 8501, 90, { r0: 300, r1: 594, edge: 0.95, spacing: 7, density: (x, z) => {
    const sd = sdAt(x, z)
    return sd > 3 ? 0 : sd > -14 ? (beachAt(((Math.atan2(x, -z) * 180) / Math.PI + 360 - 240 + 540) % 360 - 180) > 0.2 ? 1 : 0.25) : sd > -55 ? 0.35 : 0.05
  }, filter: (x, z) => free(x, z, 0.4) })) {
    add('driftwood', { x: p.x, y: p.y + 0.02, z: p.z, s: 0.7 + p.t * 0.7, ry: p.u * 20, rz: (p.t - 0.5) * 0.1 })
  }
  // cairns and benches dotted on the coast; buoys, coils and pots spilt round the hamlet and the beach
  for (const p of scatterWedge(8, 8601, 10, { r0: 380, r1: 560, spacing: 25, filter: (x, z) => sdAt(x, z) < -8 && free(x, z, 1) })) add('cairns', { x: p.x, y: p.y - 0.05, z: p.z, ry: p.t * 9, s: 0.8 + p.u * 0.4 })
  const hamletC = at(410, -6.6)
  for (const [name, n, rad] of [['buoys', 10, 26], ['coils', 6, 22], ['barrels', 7, 24], ['crates', 6, 22], ['potstacks', 3, 26], ['clutter-b', 3, 24], ['dories', 2, 24], ['netracks', 3, 30]] as const) {
    let made = 0
    for (let k = 0; k < n * 14 && made < n; k++) {
      const a = rand() * Math.PI * 2, d = 6 + rand() * rad
      const x = hamletC.x + Math.cos(a) * d, z = hamletC.z + Math.sin(a) * d
      const sd = sdAt(x, z)
      const big = name === 'netracks' || name === 'dories' || name === 'clutter-b' || name === 'potstacks'
      if (sd > (big ? -3 : 3) || !free(x, z, big ? 1.5 : 0.3) || slopeAt(x, z) > (big ? 16 : 30)) continue
      const ry = name === 'netracks' ? yawSea(x, z) + Math.PI / 2 : rand() * 6.28
      add(name, { x, y: gy(x, z) - 0.04, z, ry, rz: name === 'buoys' ? (rand() - 0.5) * 0.6 : 0 })
      if (big) {
        hold(x, z, name === 'netracks' ? 2.8 : 1.8)
        if (name === 'netracks') colBox(x, gy(x, z) + 1.1, z, 2.2, 1.1, 0.4, ry)
      }
      made++
    }
  }
  // the main beach: a pot stack, buoys and a coil by the lifeboat house, a bench and a lantern
  for (const [od, sd, name] of [[2.2, -24, 'potstacks'], [5.2, -26, 'clutter-a'], [4.9, -16, 'buoys'], [2.6, -18, 'coils'], [5.6, -12, 'buoys'], [1.6, -27, 'benches'], [5.4, -30, 'lanterns'], [2.0, -33, 'lanterns']] as const) {
    const r = rayCross(od, sd)
    if (r === null) continue
    const p = at(r, od)
    if (kept(p.x, p.z, 0.4)) continue
    add(name, { x: p.x, y: p.y - 0.04, z: p.z, ry: name === 'benches' ? yawSea(p.x, p.z) + Math.PI : yawSea(p.x, p.z) + (od - 3.6) })
    hold(p.x, p.z, 1.2)
  }
  // lantern posts at the foghorn trail's end and the pier root
  for (const t of [T_FOG]) {
    for (let i = 6; i < t.length; i += 7) {
      const [x, z] = t[i]
      const px = x + 1.9, pz = z
      if (kept(px, pz, 0.5)) continue
      add('lanterns', { x: px, y: gy(px, pz) - 0.05, z: pz, ry: 0 })
    }
  }
  // fish racks and a net rack near the smokehouse
  for (const [od, sd] of [[-8.2, -44], [-4.6, -46]] as const) {
    const r = rayCross(od, sd)
    if (r === null) continue
    const p = at(r, od)
    if (!free(p.x, p.z, 1)) continue
    const ry = yawSea(p.x, p.z) + Math.PI / 2
    add('fishracks', { x: p.x, y: p.y - 0.05, z: p.z, ry })
    colBox(p.x, p.y + 1.2, p.z, 2.6, 1.2, 0.3, ry)
    hold(p.x, p.z, 3.5)
  }

  // ---------------------------------------------------------------------------------------------------
  // Gap filler: every 15 m cell of the wedge (the census grid: rows outward from the inner edge, columns
  // clockwise) that still holds nothing gets one quiet thing: a floe on the sea ice, a granite stone ashore
  {
    const A = sectorAngle(HOUR)
    const ux = Math.sin(A), uz = -Math.cos(A), vx = Math.cos(A), vz = Math.sin(A)
    const CELL = 15, COLS = 20, HALF = (COLS * CELL) / 2
    const cellOf = (x: number, z: number) => {
      const row = Math.floor((x * ux + z * uz - SECTOR_INNER) / CELL)
      const col = Math.floor((x * vx + z * vz + HALF) / CELL)
      return row * COLS + col
    }
    const full = new Set<number>()
    for (const list of Object.values(items)) for (const it of list) full.add(cellOf(it.x, it.z))
    for (const list of [seals, puffins, sheep, bobbers]) for (const it of list) full.add(cellOf(it.x, it.z))
    for (const it of Object.values({ wreck, mast, foghorn, whaleArch, anchor, seaArch, lifeHouse, lifeboat, smokehouse, beacon, ruin })) full.add(cellOf(it.x, it.z))
    const rows = Math.ceil((SECTOR_OUTER - SECTOR_INNER) / CELL)
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < COLS; col++) {
        if (full.has(row * COLS + col)) continue
        const u0 = SECTOR_INNER + row * CELL, v0 = -HALF + col * CELL
        const cu = u0 + CELL / 2, cv = v0 + CELL / 2
        const cx = cu * ux + cv * vx, cz = cu * uz + cv * vz
        if (Math.abs(Math.atan2(cv, cu)) >= (15 * Math.PI) / 180 || Math.hypot(cx, cz) > SECTOR_OUTER) continue
        if (Math.hypot(cx - poiC.x, cz - poiC.z) < 54 || pathMask(cx, cz) > 0.25) continue
        // a second round may lay a floe inside a keep-out on the sea ice (floes are flat; nothing pokes through)
        for (let k = 0; k < 48; k++) {
          const u = u0 + 1.5 + rand() * (CELL - 3), v = v0 + 1.5 + rand() * (CELL - 3)
          const x = u * ux + v * vx, z = u * uz + v * vz
          if (Math.hypot(x, z) > SECTOR_OUTER - 1 || pathMask(x, z) > 0.2 || nearTrail(x, z, 2.4) || Math.hypot(x - poiC.x, z - poiC.z) < 50) continue
          const h = gy(x, z), sd = sdAt(x, z)
          if (kept(x, z, 1) && (k < 24 || !(h < SEA_Y + 0.2 && sd > 4))) continue
          if (h < SEA_Y + 0.2 && sd > 4) {
            if (pack(x, z) < 4.5) continue
            const s = 2.2 + rand() * 2.6
            add(rand() < 0.6 ? 'floes-a' : 'floes-b', { x, y: SEA_Y, z, sx: s * (0.8 + rand() * 0.4), sy: 1, sz: s, ry: rand() * 6.28 })
          } else if (h > SEA_Y + 0.2) {
            // ashore (or on a cliff face): a granite stone, sunk deeper on a slope
            const s = 0.45 + rand() * 0.4
            add('blocks', { x, y: h - (0.12 + Math.min(0.5, slopeAt(x, z) / 90)) * s, z, sx: s * (1 + rand() * 0.5), sy: s * 0.7, sz: s, ry: rand() * 6.28 })
          } else continue
          break
        }
      }
  }

  // ---- the railway (train.md §4.8): the ring line crosses the spoke path at θ 240 and Beacon Point halt stands
  // clockwise of it (θ 240.88–248.02). Everything above is laid out as it stood before the line came, so that nothing
  // else moves; here whatever stands within 6 m of the line or in the halt's reserve goes, with its colliders (on the
  // approach, the lamp post at r 282 and the walls past r 276 on the halt side; on the moor, the bent pines, junipers
  // and rocks along the line). The families' geometry boxes (local x0, x1, z0, z1 at scale 1, from props.ts):
  {
    const BOX: Record<string, LocalBox> = {
      barrels: [-0.37, 0.37, -0.35, 0.36], benches: [-0.85, 0.85, -0.27, 0.22], 'bentpines-a': [-2.1, 1.61, -0.37, 2.93],
      'bentpines-b': [-0.82, 1.14, -0.24, 1.64], blocks: [-0.81, 0.84, -0.65, 0.63], boulders: [-1.27, 1.13, -1.23, 0.96],
      cairns: [-0.58, 0.58, -0.49, 0.49], 'clutter-a': [-1.44, 1.09, -0.35, 1.31], 'clutter-b': [-1.25, 1.45, -0.38, 1.6],
      driftwood: [-1.9, 1.6, -0.61, 0.67], dunegrass: [-0.45, 0.65, -0.54, 0.58], heathers: [-1.07, 1.1, -0.88, 0.99],
      junipers: [-1.15, 1.39, -1.06, 1.16], lanterns: [-0.08, 0.72, -0.14, 0.14], potstacks: [-1.48, 1.42, -0.35, 1.19],
      rowans: [-1.17, 1.36, -0.65, 1.07], signposts: [-0.73, 1.04, -0.12, 0.22], slabs: [-1.27, 1.13, -1.23, 0.96],
      stones: [-1.27, 1.13, -1.23, 0.96], tors: [-2.63, 3.2, -1.81, 1.75], walls: [-1.29, 1.3, -0.4, 0.4],
    }
    const gone = new Set<Item>()
    for (const [name, list] of Object.entries(items)) {
      const b = BOX[name]
      if (b) items[name] = list.filter((it) => itemClear(it, b) || (gone.add(it), false))
    }
    const owner = new Map<Shape, Item>()
    added.forEach(([it, n0], k) => {
      const n1 = k + 1 < added.length ? added[k + 1][1] : shapes.length
      for (let i = n0; i < n1; i++) if (Math.hypot(shapes[i].x - it.x, shapes[i].z - it.z) < 2) owner.set(shapes[i], it)
    })
    // (a collider goes with its item: the landmarks' own stay with them)
    const solidKept = shapes.filter((sh) => !gone.has(owner.get(sh)!))
    shapes.splice(0, shapes.length, ...solidKept)
    const sheepKept = sheep.filter((it) => itemClear(it, [-0.54, 0.55, -0.85, 0.96]))
    sheep.splice(0, sheep.length, ...sheepKept)
  }

  return {
    items,
    shapes,
    trails,
    plazas,
    boards,
    leads,
    vignettes: vign,
    landmarks: { wreck, mast, foghorn, whaleArch, anchor, seaArch, lifeHouse, lifeboat, smokehouse, beacon, ruin },
    smoke,
    beaconLamp,
    leadLamp,
    seals,
    puffins,
    sheep,
    bear,
    bobbers,
    gulls,
  }
}
