/**
 * The steam stair (src/world/sectors/springs/chimney.ts; springs.md §4.3–4.4, build-springs.md 11):
 * - the site passes the brief's checks: every part 6 m from the rail's centreline and out of the halt reserves, r ≤ 272
 *   and |off| ≤ 12.5°, 12.5 m from every pool, mud pot, sulfur vent and rack, and a glide from the Great Geyser
 *   reaches it (but not its summit: the stair is the way up);
 * - and two checks of mine: the footprint keeps off the spoke path's mask and 2 m from the boardwalks;
 * - the frame keeps the design's distances, mirrored;
 * - the columns tile the lattice, sink their feet 1 m and keep their tops; the snow caps; the six colliders;
 * - the stair vents, their targets and steam, and the summit's props;
 * - every hop of the stair flies: a pilot lands on each next ledge (the summit last), clear of every side it passes,
 *   at 30, 60 and 120 fps alike (the apex 11.9 m ± 2%, the landings within 0.3 m of each other).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CHIMNEY,
  CHIMNEY_UV,
  L0,
  LEDGE_COLLIDER_R,
  LEDGE_R,
  LEDGES,
  MIRROR,
  STAIR,
  SUMMIT,
  TARGETS,
  VENT_SCALE,
  chimney,
  chimneyToWorld,
  chimneyYaw,
  nearChimney,
} from '../../src/world/sectors/springs/chimney'
import { layout } from '../../src/world/sectors/springs/layout'
import { toU, toV, uvToXZ } from '../../src/world/sectors/biomes/springs'
import { railClear, shapeClear } from '../../src/world/rail/clear'
import { trackCoords } from '../../src/world/rail/route'
import { groundHeight, pathMask } from '../../src/world/shape'
import { CAPSULE_R } from '../../src/activity/standSpot'
import { blankFlight, FlightSim, PH } from '../../src/features/springs/flight'
import { ascentApex, GLIDE, glideReach, HOP, hopHoldEnd } from '../../src/features/springs/tuning'
import { GREAT, SKIN } from '../../src/features/springs/sites'

const DEG = Math.PI / 180
const L = layout()
const C = chimney()

function within(v: number, want: number, tol: number, what: string) {
  assert.ok(Math.abs(v - want) <= tol, `${what}: ${v} (want ${want} ± ${tol})`)
}
const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const fromCore = (x: number, z: number) => dist(x, z, CHIMNEY.x, CHIMNEY.z)
/** Distance from (x, z) to a boardwalk segment's centreline (`segments` in layout.ts: centre, yaw along it, length). */
function segDist(x: number, z: number, s: { x: number; z: number; ry: number; len: number }) {
  const dx = Math.sin(s.ry), dz = Math.cos(s.ry)
  const t = Math.max(-s.len / 2, Math.min(s.len / 2, (x - s.x) * dx + (z - s.z) * dz))
  return dist(x, z, s.x + dx * t, s.z + dz * t)
}
/** Points round a circle. */
const ring = (x: number, z: number, r: number, n = 12) =>
  Array.from({ length: n }, (_, k) => [x + Math.sin((k * 2 * Math.PI) / n) * r, z + Math.cos((k * 2 * Math.PI) / n) * r] as const)
/** A block's centre: its origin is one end of the prism, which lies along (−cos ry, sin ry) (chimney.ts). */
const blockCentre = (b: { x: number; z: number; ry?: number; sy?: number }) =>
  [b.x - ((b.sy ?? 1) / 2) * Math.cos(b.ry ?? 0), b.z + ((b.sy ?? 1) / 2) * Math.sin(b.ry ?? 0)] as const

test("the site passes build-springs.md 11's checks", () => {
  const [x, z] = uvToXZ(CHIMNEY_UV.u, CHIMNEY_UV.v)
  within(CHIMNEY.x, x, 1e-9, 'core x')
  within(CHIMNEY.z, z, 1e-9, 'core z')
  within(CHIMNEY.x, -138.39, 0.01, 'core world x')
  within(CHIMNEY.z, 215.7, 0.01, 'core world z')
  const r = Math.hypot(CHIMNEY_UV.u, CHIMNEY_UV.v), off = Math.atan2(CHIMNEY_UV.v, CHIMNEY_UV.u) / DEG
  assert.ok(r <= 272, `r ${r}`)
  assert.ok(Math.abs(off) <= 12.5, `off ${off}°`)

  // the rail survey's test (conflicts(6)): every collider and instance 6 m from the centreline and out of every reserve
  for (const s of C.colliders) assert.ok(shapeClear(s), `a collider at (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) is on the line`)
  for (const c of [...C.columns, ...C.caps]) assert.ok(railClear(c.x, c.z, CHIMNEY.colR), 'a column is on the line')
  for (const v of C.ventProps) assert.ok(railClear(v.x, v.z, 1.65 * VENT_SCALE), 'a vent is on the line')
  for (const b of C.blocks) assert.ok(railClear(b.x, b.z, (b.sy ?? 1) + (b.sx ?? 1)), 'a block is on the line')
  assert.ok(railClear(C.apron.x, C.apron.z, C.apron.r), 'the apron is on the line')
  assert.ok(railClear(C.sign.x, C.sign.z, 1), 'the sign is on the line')
  // and well clear of it
  const tc = { s: 0, d: 0 }
  let gap = Infinity
  for (const s of C.colliders) {
    trackCoords(s.x, s.z, tc)
    gap = Math.min(gap, Math.abs(tc.d) - (s.kind === 'box' ? Math.hypot(s.hx, s.hz) : s.r))
  }
  assert.ok(gap > 19, `the footprint is ${gap.toFixed(2)} m from the line`)

  // 12.5 m from the pools, the mud field (mud pots and sulfur vents) and the racks, centre to centre as §4.3 measures
  const near: [string, { x: number; z: number }[]][] = [['pool', L.pools], ['mud pot', L.mudPots], ['sulfur vent', L.vents], ['rack', L.racks]]
  let closest = Infinity
  for (const [what, list] of near)
    for (const p of list) {
      const d = fromCore(p.x, p.z)
      closest = Math.min(closest, d)
      assert.ok(d >= 12.5, `a ${what} ${d.toFixed(2)} m from the core`)
    }
  assert.ok(closest >= 12.75, `the nearest is ${closest.toFixed(2)} m: the site keeps 0.25 m to spare`)

  // a glide from the Great Geyser's apex reaches L1 and L2, not L3 or the summit: the stair is the way up
  const apexY = GREAT.floor + SKIN + ascentApex(1).y
  const reach = (top: number) => glideReach(apexY - top).d
  const [l1, l2, l3] = C.ledges
  assert.ok(reach(l1.top) > dist(GREAT.x, GREAT.z, l1.x, l1.z) + 20, 'a glide from the geyser reaches L1')
  assert.ok(reach(l2.top) > dist(GREAT.x, GREAT.z, l2.x, l2.z), 'a glide from the geyser reaches L2')
  assert.ok(reach(l3.top) < dist(GREAT.x, GREAT.z, l3.x, l3.z) - LEDGE_R, 'L3 is out of a glide from the geyser')
  assert.ok(reach(CHIMNEY.top) < dist(GREAT.x, GREAT.z, CHIMNEY.x, CHIMNEY.z) - CHIMNEY.walkR, 'the summit is out of a glide from the geyser')

  // the ground under the footprint is near flat, as at the design's site
  let lo = Infinity, hi = -Infinity
  for (const rr of [0, 4, 8, 12]) for (const [px, pz] of ring(CHIMNEY.x, CHIMNEY.z, rr, 24)) {
    const g = groundHeight(px, pz)
    lo = Math.min(lo, g)
    hi = Math.max(hi, g)
  }
  assert.ok(hi - lo < 1, `the ground within 12 m spans ${lo.toFixed(2)} … ${hi.toFixed(2)}`)
})

test('the footprint keeps off the spoke path and 2 m from the boardwalks', () => {
  const parts: [number, number, number][] = [
    ...C.columns.map((c) => [c.x, c.z, CHIMNEY.colR] as [number, number, number]),
    [C.apron.x, C.apron.z, C.apron.r],
    ...C.blocks.map((b) => [...blockCentre(b), (b.sy ?? 1) / 2 + (b.sx ?? 1)] as [number, number, number]),
  ]
  for (const [x, z, r] of parts) {
    for (const [px, pz] of ring(x, z, r + 1)) assert.equal(pathMask(px, pz), 0, `the path's mask reaches (${px.toFixed(1)}, ${pz.toFixed(1)})`)
    for (const w of L.boardwalks) assert.ok(segDist(x, z, w) - r >= 2, `a boardwalk ${(segDist(x, z, w) - r).toFixed(2)} m from the footprint`)
  }
  // and the scatter filter's circle (§4.7) holds the whole footprint
  for (const [x, z, r] of parts) assert.ok(fromCore(x, z) + r < CHIMNEY.clearR, 'a part outside the cleared circle')
  assert.ok(nearChimney(CHIMNEY.x + 12.4, CHIMNEY.z) && !nearChimney(CHIMNEY.x + 12.6, CHIMNEY.z), 'nearChimney is the 12.5 m circle')
})

test("the frame keeps the design's distances, mirrored", () => {
  const W = (p: { lx: number; lz: number }) => chimneyToWorld(p.lx, p.lz)
  // +z points at the tree along −u; +x runs toward −v
  const [ax, az] = chimneyToWorld(0, 1), [bx, bz] = chimneyToWorld(1, 0)
  within(toU(ax, az) - CHIMNEY_UV.u, -1, 1e-9, '+z along u')
  within(toV(ax, az) - CHIMNEY_UV.v, 0, 1e-9, '+z along v')
  within(toU(bx, bz) - CHIMNEY_UV.u, 0, 1e-9, '+x along u')
  within(toV(bx, bz) - CHIMNEY_UV.v, MIRROR, 1e-9, '+x along v')
  // a prop facing local yaw θ faces chimneyYaw(θ)
  for (const th of [0, 0.7, -2.1, 3]) {
    const [px, pz] = chimneyToWorld(Math.sin(th), Math.cos(th))
    within(wrap(Math.atan2(px - CHIMNEY.x, pz - CHIMNEY.z) - chimneyYaw(th)), 0, 1e-9, `the yaw at θ ${th}`)
  }
  // §4.3's clearances
  const led = LEDGES.map(W)
  for (let i = 0; i + 1 < led.length; i++) {
    const [p, q] = [led[i], led[i + 1]]
    within(dist(p[0], p[1], q[0], q[1]), 9.4, 0.01, `L${i + 1} to L${i + 2}`)
    // the straight line between them passes 6.47 m from the core's centre: 0.49 m outside its columns with the capsule
    const ux = q[0] - p[0], uz = q[1] - p[1], t = ((CHIMNEY.x - p[0]) * ux + (CHIMNEY.z - p[1]) * uz) / (ux * ux + uz * uz)
    const pass = fromCore(p[0] + ux * t, p[1] + uz * t)
    within(pass, 6.47, 0.01, `the line L${i + 1}–L${i + 2} past the core`)
    assert.ok(pass - CAPSULE_R - CHIMNEY.coreR >= 0.48, 'the line clears the core with the capsule')
  }
  const l0 = W(L0)
  within(dist(l0[0], l0[1], led[0][0], led[0][1]), 10.36, 0.01, "L0's vent to L1's centre")
  // each ledge vent 1.2 m from its ledge's centre, toward its target
  for (const s of STAIR) {
    if (s.on < 0) continue
    const [cx, cz] = led[s.on], [vx, vz] = W(s), [tx, tz] = W(TARGETS[s.next])
    within(dist(vx, vz, cx, cz), 1.2, 0.01, `${s.id} from its ledge's centre`)
    const cos = ((vx - cx) * (tx - cx) + (vz - cz) * (tz - cz)) / (dist(vx, vz, cx, cz) * dist(tx, tz, cx, cz))
    assert.ok(cos > 0.999, `${s.id} points at its target (cos ${cos})`)
  }
  // L0 faces the field and the geyser: within 20° of the line from the core to the geyser's vent
  const toGeyser = Math.atan2(GREAT.x - CHIMNEY.x, GREAT.z - CHIMNEY.z), toL0 = Math.atan2(l0[0] - CHIMNEY.x, l0[1] - CHIMNEY.z)
  assert.ok(Math.abs(wrap(toGeyser - toL0)) < 20 * DEG, `L0 is ${(wrap(toGeyser - toL0) / DEG).toFixed(1)}° off the geyser's line`)
})

test('58 columns tile the lattice, sink their feet 1 m and keep their tops; snow on all but the warm ones', () => {
  assert.equal(C.columns.length, 37 + 3 * 7)
  const clusters = [
    { cols: C.columns.slice(0, 37), x: CHIMNEY.x, z: CHIMNEY.z, top: CHIMNEY.top, tol: 0.1, reach: CHIMNEY.coreR },
    ...LEDGES.map((l, i) => {
      const [x, z] = chimneyToWorld(l.lx, l.lz)
      return { cols: C.columns.slice(37 + i * 7, 44 + i * 7), x, z, top: l.top, tol: 0.12, reach: LEDGE_R }
    }),
  ]
  for (const k of clusters) {
    let lo = Infinity, hi = -Infinity
    for (const c of k.cols) {
      within(c.y, groundHeight(c.x, c.z) - 1, 1e-9, 'a foot 1 m down')
      const top = c.y + (c.sy ?? 1)
      within(top, k.top, k.tol, 'a top')
      lo = Math.min(lo, top)
      hi = Math.max(hi, top)
      assert.ok(dist(c.x, c.z, k.x, k.z) + CHIMNEY.colR <= k.reach + 0.01, 'a column outside its cluster')
      assert.equal(c.sx, CHIMNEY.colR)
      assert.equal(c.sz, CHIMNEY.colR)
      // yaws step by 60° from the frame's, with at most 4° of twist
      const r = wrap(((c.ry ?? 0) - CHIMNEY.yaw) * 6) / 6
      assert.ok(Math.abs(r) <= 4 * DEG + 1e-9, `a twist of ${(r / DEG).toFixed(2)}°`)
      // packed: the nearest neighbour 1.56 m away
      const nn = Math.min(...k.cols.filter((o) => o !== c).map((o) => dist(c.x, c.z, o.x, o.z)))
      within(nn, CHIMNEY.spacing, 1e-6, 'the nearest neighbour')
    }
    assert.ok(hi - lo <= 0.24, `a cluster's tops span ${(hi - lo).toFixed(2)} m (autostep 0.7)`)
  }
  // caps sit on their columns' tops, on all but the columns round the bath and under the stair vents
  const [bx, bz] = chimneyToWorld(SUMMIT.bath.lx, SUMMIT.bath.lz)
  const warm = (c: { x: number; z: number }, i: number) =>
    i < 37 ? dist(c.x, c.z, bx, bz) < SUMMIT.bare : C.vents.some((v) => v.on >= 0 && dist(c.x, c.z, v.x, v.z) < 1.3)
  const want = C.columns.filter((c, i) => !warm(c, i))
  assert.equal(C.caps.length, want.length)
  // 12 bare round the bath, 2 or 3 under each ledge vent
  assert.ok(C.caps.length >= 36 && C.caps.length <= 40, `${C.caps.length} caps`)
  C.caps.forEach((cap, i) => {
    const c = want[i]
    assert.ok(cap.x === c.x && cap.z === c.z && cap.ry === c.ry, 'a cap off its column')
    within(cap.y, c.y + (c.sy ?? 1), 1e-9, "a cap at its column's top")
  })
  // no cap round the bath, so its warm patch reads as melted
  for (const cap of C.caps) assert.ok(cap.y < 25 || dist(cap.x, cap.z, bx, bz) >= SUMMIT.bare, 'snow by the bath')
})

test('six colliders: the core, the three ledges, the shrine and the lantern', () => {
  assert.equal(C.colliders.length, 6)
  const [core, ...rest] = C.colliders
  assert.ok(core.kind === 'cyl')
  within(core.x, CHIMNEY.x, 1e-9, 'core x')
  within(core.z, CHIMNEY.z, 1e-9, 'core z')
  within(core.r, 5.5, 1e-9, 'core r')
  within(core.y + core.hh, 28, 1e-9, "the core's top")
  // from y −1 (§4.3), or its deepest foot if the ground dips under 0
  const feet = Math.min(...C.columns.slice(0, 37).map((c) => c.y))
  within(core.y - core.hh, Math.min(-1, feet), 1e-9, "the core's bottom")
  LEDGES.forEach((l, i) => {
    const s = rest[i]
    assert.ok(s.kind === 'cyl')
    const [x, z] = chimneyToWorld(l.lx, l.lz)
    within(s.x, x, 1e-9, `${l.id} x`)
    within(s.z, z, 1e-9, `${l.id} z`)
    within(s.r, LEDGE_COLLIDER_R, 1e-9, `${l.id} r`)
    within(s.y + s.hh, l.top, 1e-9, `${l.id}'s top`)
    assert.ok(s.y - s.hh < groundHeight(x, z) - 0.9, `${l.id} starts below the ground`)
  })
  const [shrine, lantern] = rest.slice(3)
  assert.ok(shrine.kind === 'box' && lantern.kind === 'cyl')
  const [sx, sz] = chimneyToWorld(SUMMIT.shrine.lx, SUMMIT.shrine.lz), [lx, lz] = chimneyToWorld(SUMMIT.lantern.lx, SUMMIT.lantern.lz)
  within(dist(shrine.x, shrine.z, sx, sz), 0, 1e-9, 'the shrine')
  within(shrine.y - shrine.hy, 28, 1e-9, "the shrine's foot")
  within(2 * shrine.hy, 1.1, 1e-9, "the shrine's height")
  within(2 * shrine.hx, 0.9, 1e-9, "the shrine's width")
  within(2 * shrine.hz, 0.7, 1e-9, "the shrine's depth")
  // it faces the bath
  const [bx, bz] = chimneyToWorld(SUMMIT.bath.lx, SUMMIT.bath.lz)
  within(wrap((shrine.ry ?? 0) - Math.atan2(bx - sx, bz - sz)), 0, 1e-9, 'the shrine faces the bath')
  within(dist(lantern.x, lantern.z, lx, lz), 0, 1e-9, 'the lantern')
  within(lantern.y - lantern.hh, 28, 1e-9, "the lantern's foot")
  for (const s of [shrine, lantern]) assert.ok(fromCore(s.x, s.z) < CHIMNEY.walkR, 'a summit prop off the walkable top')
})

test("the stair vents, their targets and steam, and the summit's props", () => {
  assert.deepEqual(C.vents.map((v) => v.id), ['stair-0', 'stair-1', 'stair-2', 'stair-3'])
  const [v0, ...up] = C.vents
  within(v0.y, groundHeight(v0.x, v0.z) + 0.15, 1e-9, 'stair-0 on the apron')
  within(dist(v0.x, v0.z, C.apron.x, C.apron.z), 0, 1e-9, "stair-0 at the apron's centre")
  within(C.apron.y + C.apron.h, v0.y, 1e-9, "the apron's top")
  up.forEach((v, i) => {
    const l = C.ledges[i]
    within(v.y, l.top, 1e-9, `${v.id} on ${l.id}`)
    // the whole trigger disc (HOP.radius) stands on the ledge
    assert.ok(dist(v.x, v.z, l.x, l.z) + HOP.radius <= LEDGE_COLLIDER_R, `${v.id}'s trigger off ${l.id}`)
  })
  C.vents.forEach((v, i) => {
    const t = i < 3 ? C.ledges[i] : { x: CHIMNEY.x, z: CHIMNEY.z, top: CHIMNEY.top }
    within(dist(v.tx, v.tz, t.x, t.z), 0, 1e-9, `${v.id}'s target`)
    within(v.ty, t.top, 1e-9, `${v.id}'s target height`)
    const p = C.ventProps[i]
    assert.ok(p.x === v.x && p.y === v.y && p.z === v.z && p.s === VENT_SCALE, `${v.id}'s cone`)
  })
  within(VENT_SCALE * 0.55, 0.38, 1e-9, 'the cones stand 0.38 m')

  // steam: L0's apron, each ledge vent, and two plumes over the sky bath
  assert.equal(C.steam.length, 6)
  assert.deepEqual(C.steam.map((s) => [s.size, s.rise, s.n]), [[1.6, 3, undefined], [1.2, 3, 1], [1.2, 3, 1], [1.2, 3, 1], [3, 6, undefined], [3, 6, undefined]])
  C.vents.forEach((v, i) => assert.ok(C.steam[i].x === v.x && C.steam[i].y === v.y && C.steam[i].z === v.z, `${v.id}'s steam`))
  const S = C.summit
  for (const s of C.steam.slice(4)) {
    within(s.y, SUMMIT.bath.water, 1e-9, 'a plume on the water')
    assert.ok(dist(s.x, s.z, S.bath.x, S.bath.z) < S.bath.r, 'a plume off the bath')
  }

  // the summit: the bath on the top, the seats in it facing the tree, the props on the walkable top
  assert.ok(fromCore(S.bath.x, S.bath.z) + S.bath.rimR < CHIMNEY.walkR, 'the bath off the top')
  assert.deepEqual(S.seats.map((s) => s.id), ['sky-a', 'sky-b'])
  const toTree = Math.atan2(-CHIMNEY.x, -CHIMNEY.z)
  for (const s of S.seats) {
    assert.ok(dist(s.x, s.z, S.bath.x, S.bath.z) < S.bath.r, `${s.id} out of the water`)
    assert.ok(Math.abs(wrap(s.yaw - toTree)) < 5 * DEG, `${s.id} faces ${(wrap(s.yaw - toTree) / DEG).toFixed(1)}° off the tree`)
  }
  assert.ok(dist(S.elder.x, S.elder.z, S.bath.x, S.bath.z) < S.bath.r, 'the elder out of the water')
  for (const p of [S.spout, S.shrine, S.lantern]) assert.ok(fromCore(p.x, p.z) < CHIMNEY.walkR, 'a prop off the top')
})

test('10 fallen blocks at the foot: r 6–11, behind the apron, clear of the ledges, low enough to need no collider', () => {
  assert.equal(C.blocks.length, 10)
  const centres = C.blocks.map((b) => blockCentre(b))
  C.blocks.forEach((b, i) => {
    const [x, z] = centres[i]
    const r = fromCore(x, z)
    assert.ok(r >= 6 && r <= 11, `a block at r ${r.toFixed(2)}`)
    const reach = (b.sy ?? 1) / 2 + (b.sx ?? 1)
    for (const l of C.ledges) assert.ok(dist(x, z, l.x, l.z) >= LEDGE_R + reach, 'a block in a ledge')
    // behind the apron's line: in front of it (local z ≥ 6.5) the walks in from the field and the path stay open
    const lz = (x - CHIMNEY.x) * Math.sin(CHIMNEY.yaw) + (z - CHIMNEY.z) * Math.cos(CHIMNEY.yaw)
    assert.ok(lz + reach <= 6.5 + 1e-9, `a block in front of the apron's line (local z ${lz.toFixed(2)})`)
    // a corner up, the axis 0.35·rad above the ground: under 0.7 m
    assert.ok(b.y + (b.sx ?? 1) - groundHeight(x, z) < 0.7, 'a block over 0.7 m')
    assert.equal(b.rz, Math.PI / 2)
    for (let j = 0; j < i; j++) assert.ok(dist(x, z, centres[j][0], centres[j][1]) > 0.3, 'blocks on each other')
  })
})

/** Ground the flight lands on: the terrain, the ledges' tops and the core's top (each within its collider). */
const PILLARS = [
  { x: CHIMNEY.x, z: CHIMNEY.z, r: CHIMNEY.colliderR, top: CHIMNEY.top },
  ...C.ledges.map((l) => ({ x: l.x, z: l.z, r: LEDGE_COLLIDER_R, top: l.top })),
]
/** What a flight must not run into below its top: the pillars, and the summit's lantern and shrine (as circles). */
const SIDES = [
  ...PILLARS,
  { x: C.summit.lantern.x, z: C.summit.lantern.z, r: 0.48 * SUMMIT.lantern.s, top: CHIMNEY.top + 1.95 * SUMMIT.lantern.s },
  { x: C.summit.shrine.x, z: C.summit.shrine.z, r: Math.hypot(SUMMIT.shrine.w, SUMMIT.shrine.d) / 2, top: CHIMNEY.top + SUMMIT.shrine.h },
]
function surface(x: number, z: number) {
  let y = groundHeight(x, z)
  for (const p of PILLARS) if (dist(x, z, p.x, p.z) <= p.r) y = Math.max(y, p.top)
  return y
}

/**
 * One hop of the stair as a player flies it: standing on the vent's centre, a hop with the nudge toward the target and
 * the stick held at it; once gliding, a speed that can still stop at 4 m/s² (the glide brakes at 7), none within
 * 0.15 m. Ends at touchdown: coming down onto a top, or onto what it ran into from the side (then `gap` is −1). `gap`
 * is the closest the capsule came to a side it was below the top of.
 */
function fly(v: (typeof C.vents)[number], fps: number) {
  const sim = new FlightSim()
  const d0 = dist(v.tx, v.tz, v.x, v.z)
  Object.assign(sim.f, blankFlight(), {
    ph: PH.hop,
    vs: HOP.vs,
    t2: hopHoldEnd(),
    baseY: v.y,
    x: v.x,
    y: v.y,
    z: v.z,
    nx: (HOP.nudge * (v.tx - v.x)) / d0,
    nz: (HOP.nudge * (v.tz - v.z)) / d0,
  })
  const f = sim.f, dt = 1 / fps
  let apex = v.y, gap = Infinity, t = 0
  for (let n = 0; n < fps * 30; n++) {
    const dx = v.tx - f.x, dz = v.tz - f.z, d = Math.hypot(dx, dz)
    const m = f.ph === PH.hop ? 1 : d > 0.15 ? Math.min(1, Math.sqrt(2 * 4 * d) / GLIDE.speed) : 0
    const inp = { sx: d > 1e-9 ? (dx / d) * m : 0, sz: d > 1e-9 ? (dz / d) * m : 0, sink: GLIDE.sink, clear: f.y - surface(f.x, f.z) }
    const prevY = f.y
    t += dt
    sim.frame(dt, inp, f.ph === PH.hop ? t : undefined)
    apex = Math.max(apex, f.y)
    const on = surface(f.x, f.z)
    if (f.ph !== PH.hop && f.vy < 0 && f.y <= on) return { x: f.x, z: f.z, on, apex, gap: prevY < on - 1e-6 ? -1 : gap, t }
    for (const s of SIDES) if (f.y < s.top - 1e-6) gap = Math.min(gap, dist(f.x, f.z, s.x, s.z) - s.r - CAPSULE_R)
  }
  return null
}

test('every hop of the stair flies: a pilot lands on the next ledge and the summit, clear of every side, at 30, 60 and 120 fps', () => {
  for (const v of C.vents) {
    const runs = [30, 60, 120].map((fps) => ({ fps, r: fly(v, fps) }))
    const target = v.ty === CHIMNEY.top ? CHIMNEY.walkR : LEDGE_COLLIDER_R
    for (const { fps, r } of runs) {
      assert.ok(r, `${v.id} at ${fps} fps never landed`)
      within(r.apex - v.y, 11.9, 11.9 * 0.02, `${v.id}'s apex at ${fps} fps`)
      within(r.on, v.ty, 1e-9, `${v.id} at ${fps} fps landed on y ${r.on.toFixed(2)}`)
      assert.ok(dist(r.x, r.z, v.tx, v.tz) <= target - CAPSULE_R, `${v.id} at ${fps} fps landed ${dist(r.x, r.z, v.tx, v.tz).toFixed(2)} m from its target`)
      assert.ok(r.gap >= 0, `${v.id} at ${fps} fps ran ${(-r.gap).toFixed(2)} m into a side`)
    }
    for (const a of runs) for (const b of runs) {
      const d = dist(a.r!.x, a.r!.z, b.r!.x, b.r!.z)
      assert.ok(d < 0.3, `${v.id} lands ${d.toFixed(2)} m apart at ${a.fps} and ${b.fps} fps`)
    }
  }
})
