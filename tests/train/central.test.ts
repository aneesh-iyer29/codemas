// Codemas Central's geometry and colliders (src/features/train/central): budgets, the trains' envelope, the stand
// spots, the treetop sightline (train.md §4.7), the old station POI's hiding spots and the spawn plaza, and walkers with
// the game's controller along the concourse's back wall and round the mezzanine stairs.
import '../../src/world/shape.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCentral } from '../../src/features/train/central/index.ts'
import { B, concourseEnds, D, dAtU, FLOOR, G, S, station, toUV, track, type Pt } from '../../src/features/train/central/frame.ts'
import { inside, topAt, type Solid } from '../../src/features/train/central/solids.ts'
import { RAIL_TOP, centralDist, trackCoords, trackPoint } from '../../src/world/rail/route.ts'
import { STOPS } from '../../src/world/rail/timetable.ts'
import { insideSpawnPlaza } from '../../src/lib/spawnLock.ts'
import { CAPSULE_HALF, CAPSULE_R, CENTER_UP } from '../../src/activity/standSpot.ts'

const C = buildCentral()
const TRACKS = [0, 11.5, 21.2]
/** rail's loading gauge (tests/rail/trains.test.ts): 1.6 m either side of a track's centre, from the rail top to 4.4 m
 * over it (heights over the bed) */
const GAUGE = 1.6, Y0 = RAIL_TOP, Y1 = RAIL_TOP + 4.4

function positions(g: { attributes: { position: { array: ArrayLike<number> } } } | null): ArrayLike<number> {
  return g ? g.attributes.position.array : []
}
const meshes = { snow: positions(C.snow), bare: positions(C.bare), glow: positions(C.glow), glass: positions(C.glass), under: positions(C.under) }

test('Central fits its budgets: triangles, colliders, no stray numbers', () => {
  assert.ok(C.tris > 10000, `only ${C.tris} triangles: something didn't build`)
  assert.ok(C.tris <= 250000, `${C.tris} triangles (budget 250k)`)
  assert.ok(C.solids.length <= 110, `${C.solids.length} colliders (budget 110)`)
  for (const [name, a] of Object.entries(meshes)) for (let i = 0; i < a.length; i++) assert.ok(Number.isFinite(a[i]), `${name} has a non-finite coordinate at ${i}`)
  for (const sd of C.solids) {
    const nums = sd.kind === 'box' ? [...sd.pos, ...sd.half, sd.rot[0], sd.rot[1], sd.rot[2]] : [...sd.pos, sd.hh, sd.r]
    for (const n of nums) assert.ok(Number.isFinite(n), `collider ${sd.tag} has a non-finite number`)
    if (sd.kind === 'box') for (const h of sd.half) assert.ok(h > 0, `collider ${sd.tag} has a flat side`)
  }
  console.log(`central: ${C.tris} triangles (snow ${meshes.snow.length / 9}, bare ${meshes.bare.length / 9}, glow ${meshes.glow.length / 9}, glass ${meshes.glass.length / 9}, under ${meshes.under.length / 9}), ${C.solids.length} colliders, ${C.clocks.length} clock faces, ${C.props.length} props`)
})

test('nothing of Central stands in the loading gauge of tracks 1, 2 or 3: no mesh, and no collider, the props’ included', async () => {
  const tc = { s: 0, d: 0 }
  const [s0, s1] = [S.p12[0] - 8, S.p12[1] + 8]
  for (const [name, a] of Object.entries(meshes)) {
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i], y = a[i + 1], z = a[i + 2]
      if (y <= Y0 || y >= Y1) continue
      trackCoords(x, z, tc)
      if (tc.s < s0 || tc.s > s1) continue
      // the copings' edges stand on the gauge itself
      for (const d of TRACKS) assert.ok(Math.abs(tc.d - d) >= GAUGE - 1e-3, `${name} vertex at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) is ${(tc.d - d).toFixed(2)} m off the track at d ${d}`)
    }
  }
  // every collider, sampled over its own reach: across the gauge every 0.1 m and 1 cm inside its edges, up it every 0.2 m
  const { buildProps } = await import('../../src/features/train/central/props.ts')
  const { buildProp } = await import('../../src/world/sectors/scatter.tsx')
  const { FAMILY_PROP } = await import('../../src/world/sectors/station/families.ts')
  const { HORSE, PHONE_BOX, SLEIGH, STALL, bigTree, cartParts } = await import('../../src/world/sectors/station/poi.ts')
  const looks = {
    tree: buildProp(bigTree()), sleigh: buildProp([...HORSE, ...SLEIGH]), lamp: FAMILY_PROP.lamp, bench: FAMILY_PROP.bench, snowman: FAMILY_PROP.snowman,
    'cart-mail': buildProp(cartParts('mail')), 'cart-cases': buildProp(cartParts('cases')), newsstand: buildProp(STALL), phone: buildProp(PHONE_BOX),
  }
  const solids = [...C.solids, ...buildProps(C.props, looks).solids]
  assert.equal(solids.length, 110, 'the building’s colliders and the props’')
  const across: number[] = [-GAUGE + 0.01, GAUGE - 0.01]
  for (let dd = -1.5; dd <= 1.5 + 1e-6; dd += 0.1) across.push(dd)
  const w = { x: 0, z: 0 }
  for (const sd of solids) {
    trackCoords(sd.pos[0], sd.pos[2], tc)
    const reach = sd.kind === 'cyl' ? Math.hypot(sd.r, sd.hh) : Math.hypot(sd.half[0], sd.half[1], sd.half[2])
    for (const d of TRACKS) {
      if (Math.abs(tc.d - d) > GAUGE + reach) continue
      for (let s = tc.s - reach; s <= tc.s + reach; s += 0.25) {
        for (const dd of across) {
          trackPoint(s, d + dd, w)
          for (let y = Y0; y <= Y1 + 1e-6; y += 0.2) assert.ok(!inside(sd, [w.x, y, w.z]), `collider ${sd.tag ?? sd.kind} is in track d ${d}'s gauge at s ${s.toFixed(1)}, ${dd.toFixed(2)} m off it, ${y.toFixed(2)} m up`)
        }
      }
    }
  }
})

test('every stand spot at Central is on a floor collider at the platform top, with headroom', () => {
  const c = STOPS[0]
  assert.equal(c.id, 'central')
  for (const [x, y, z] of c.stands) {
    const top = Math.max(...C.solids.map((sd: Solid) => topAt(sd, x, z)).filter((t) => t <= y + 0.05))
    assert.ok(Math.abs(top - y) < 0.03, `stand (${x.toFixed(1)}, ${z.toFixed(1)}): floor top ${top.toFixed(3)}, stand y ${y}`)
    for (const h of [0.3, 1.0, 1.7]) for (const sd of C.solids) assert.ok(!inside(sd, [x, y + h, z], 0.2), `stand (${x.toFixed(1)}, ${z.toFixed(1)}) is inside collider ${sd.tag}`)
  }
})

test('every drawn floor has a collider top at the platform height, with no hole a player could drop into: concourse and P1, P2, P3, hall, portico', () => {
  const p: Pt = [0, 0, 0]
  const misses: string[] = []
  // a point counts with a floor top at it or within half the capsule's radius: the chord boxes leave slivers of a few
  // cm along curved edges, and the 0.76 m capsule rests across anything narrower than twice that reach
  const R = CAPSULE_R / 2
  const floorAt = (x: number, z: number) => C.solids.some((sd) => Math.abs(topAt(sd, x, z) - FLOOR) <= 0.03)
  const around = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4) * R, Math.sin((i * Math.PI) / 4) * R])
  const at = (where: string, q: Pt) => {
    if (floorAt(q[0], q[2]) || around.some(([dx, dz]) => floorAt(q[0] + dx, q[2] + dz))) return
    const uv = toUV(q[0], q[2])
    misses.push(`${where} at u ${uv.u.toFixed(2)}, v ${uv.v.toFixed(2)}`)
  }
  const [a, b] = S.p12
  for (let s = a + 0.03; s <= b - 0.03; s += 0.2) {
    for (let d = dAtU(s, B.concourse.u0) + 0.02; d <= D.p1[1] - 0.02; d += 0.2) at('the concourse or P1', track(d, 0, s, p))
    for (let d = D.p2[0] + 0.02; d <= D.p2[1] - 0.02; d += 0.25) at('P2', track(d, 0, s, p))
  }
  for (let s = S.p3[0] + 0.03; s <= S.p3[1] - 0.03; s += 0.25) for (let d = D.p3[0] + 0.02; d <= D.p3[1] - 0.02; d += 0.25) at('P3', track(d, 0, s, p))
  // the portico, then the hall from the front wall to the concourse wall (their doorways included) inside its end walls
  const H = B.hall, P = B.portico
  for (let u = P.u0 + 0.02; u <= H.u1 - 0.02; u += 0.2) {
    const half = u < H.u0 ? P.v : H.v - H.wall
    for (let v = -half + 0.02; v <= half - 0.02; v += 0.25) at(u < H.u0 ? 'the portico' : 'the hall', station(u, 0, v, p))
  }
  // where the review found the player dropping waist-deep, behind the bench at the concourse's south end: a floor top
  // right there
  station(261.5, 0, -22.5, p)
  assert.ok(floorAt(p[0], p[2]), 'no floor collider behind the bench at u 261.5, v -22.5')
  assert.deepEqual(misses.slice(0, 6), [], `${misses.length} floor points with no collider top at ${FLOOR}`)
})

test("the floor strip along the concourse's back wall stays on the concourse: no ledge past either platform end", () => {
  const strip = C.solids.filter((sd) => sd.tag === 'concourse-strip')
  assert.equal(strip.length, 1)
  const [vLo, vHi] = concourseEnds()
  assert.ok(vLo < -30 && vHi > 30, `the back wall's ends at v ${vLo.toFixed(2)} and ${vHi.toFixed(2)}`)
  const tc = { s: 0, d: 0 }, p: Pt = [0, 0, 0]
  let n = 0
  for (let v = vLo - 1; v <= vHi + 1; v += 0.05) {
    for (let u = B.concourse.u0; u <= B.concourse.u0 + 2.7; u += 0.05) {
      station(u, 0, v, p)
      if (topAt(strip[0], p[0], p[2]) === -Infinity) continue
      n++
      trackCoords(p[0], p[2], tc)
      assert.ok(tc.s >= S.p12[0] - 0.02 && tc.s <= S.p12[1] + 0.02, `the strip at u ${u.toFixed(2)}, v ${v.toFixed(2)} stands past the platform's end`)
    }
  }
  assert.ok(n > 1000, `only ${n} samples on the strip`)
})

test('from the mezzanine nobody walks through the concourse wall over its doors, and the doors below still pass', () => {
  const H = B.hall, p: Pt = [0, 0, 0]
  // the wall over the doorways, across the mezzanine: solid wherever a player on the deck could reach
  for (let v = -G.mezz.v; v <= G.mezz.v; v += 0.1) {
    for (const u of [H.u1 - H.wall + 0.1, H.u1 - H.wall / 2, H.u1 - 0.1]) {
      for (let y = G.deck + 0.1; y <= G.deck + 1.9; y += 0.3) {
        station(u, y, v, p)
        assert.ok(C.solids.some((sd) => inside(sd, p)), `nothing solid in the concourse wall at u ${u.toFixed(2)}, v ${v.toFixed(1)}, y ${y.toFixed(1)}`)
      }
    }
  }
  // the three doorways at their middles, from the floor to a jumping head (4.27): clear by a capsule's radius
  for (const vc of [0, -10.4, 10.4]) {
    for (let u = H.u1 - H.wall - 0.4; u <= H.u1 + 0.4; u += 0.1) {
      for (let y = FLOOR + 0.35; y <= 4.27 - 0.3; y += 0.3) {
        station(u, y, vc, p)
        for (const sd of C.solids) assert.ok(!inside(sd, p, 0.3), `${sd.tag} blocks the doorway at v ${vc}, u ${u.toFixed(1)}, y ${y.toFixed(1)}`)
      }
    }
  }
})

/** The parameter along p + t·d where the ray meets a triangle that faces it (the game's materials cull back faces), or −1. */
function hitFront(p: number[], d: number[], a: ArrayLike<number>, i: number): number {
  const ax = a[i], ay = a[i + 1], az = a[i + 2]
  const e1x = a[i + 3] - ax, e1y = a[i + 4] - ay, e1z = a[i + 5] - az
  const e2x = a[i + 6] - ax, e2y = a[i + 7] - ay, e2z = a[i + 8] - az
  const hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x
  const det = e1x * hx + e1y * hy + e1z * hz
  if (det < 1e-12) return -1
  const f = 1 / det
  const sx = p[0] - ax, sy = p[1] - ay, sz = p[2] - az
  const u = f * (sx * hx + sy * hy + sz * hz)
  if (u < 0 || u > 1) return -1
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x
  const v = f * (d[0] * qx + d[1] * qy + d[2] * qz)
  if (v < 0 || u + v > 1) return -1
  return f * (e2x * qx + e2y * qy + e2z * qz)
}

test('the vault meets both arched windows with no slit to the sky, seen from the waiting room', () => {
  const H = B.hall
  for (const [name, wallU, r, eyeU] of [['the thermal window', H.u1 - H.wall, B.thermal.r, 255], ['the lunette', H.u0 + H.wall, B.lunette.r, 245]] as const) {
    // the faces within a few metres of this window
    const near: [ArrayLike<number>, number][] = []
    for (const a of [meshes.snow, meshes.bare]) {
      for (let i = 0; i < a.length; i += 9) {
        for (let k = 0; k < 9; k += 3) {
          const uv = toUV(a[i + k], a[i + k + 2]), y = a[i + k + 1]
          if (Math.abs(uv.u - wallU) < 3 && y > H.spring - 1 && y < H.spring + r + 3 && Math.abs(uv.v) < r + 2) {
            near.push([a, i])
            break
          }
        }
      }
    }
    // every ray at the inner face round the arch, just inside the soffit's edge out to well past it, meets a face that
    // faces it there or in front: the vault, the wall or the band round the arch (inside the edge is the opening)
    const eye = station(eyeU, 9, 0, [0, 0, 0])
    const rhos = [...[-0.015, -0.01, -0.005, 0, 0.005, 0.01, 0.015].map((x) => r + x), ...Array.from({ length: 35 }, (_, i) => r + 0.02 * (i + 1))]
    let slits = 0, first = ''
    for (let th = 0.002; th < Math.PI - 0.002; th += 0.005) {
      for (const rho of rhos) {
        const t = station(wallU, H.spring + rho * Math.sin(th), rho * Math.cos(th), [0, 0, 0])
        const d = [t[0] - eye[0], t[1] - eye[1], t[2] - eye[2]]
        let hit = false
        for (let j = 0; j < near.length && !hit; j++) {
          const tt = hitFront(eye, d, near[j][0], near[j][1])
          hit = tt > 0 && tt < 1.002
        }
        if (!hit && slits++ === 0) first = `angle ${th.toFixed(3)}, radius ${rho.toFixed(3)}`
      }
    }
    assert.equal(slits, 0, `${name}: ${slits} rays go through a slit (the first at ${first})`)
  }
})

/** Möller–Trumbore: does the segment p→q cross the triangle? */
function crosses(p: number[], q: number[], a: ArrayLike<number>, i: number): boolean {
  const ax = a[i], ay = a[i + 1], az = a[i + 2]
  const e1x = a[i + 3] - ax, e1y = a[i + 4] - ay, e1z = a[i + 5] - az
  const e2x = a[i + 6] - ax, e2y = a[i + 7] - ay, e2z = a[i + 8] - az
  const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]
  const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x
  const det = e1x * hx + e1y * hy + e1z * hz
  if (Math.abs(det) < 1e-12) return false
  const f = 1 / det
  const sx = p[0] - ax, sy = p[1] - ay, sz = p[2] - az
  const u = f * (sx * hx + sy * hy + sz * hz)
  if (u < 0 || u > 1) return false
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x
  const v = f * (dx * qx + dy * qy + dz * qz)
  if (v < 0 || u + v > 1) return false
  const t = f * (e2x * qx + e2y * qy + e2z * qz)
  return t > 0 && t < 1
}

test('the treetop and the star stay in view from the heritage platform: only glass on the spoke axis (§4.7)', () => {
  for (const top of [58, 60]) {
    for (const v of [-0.3, 0, 0.3]) {
      const eye = station(320, 2.55, v, [0, 0, 0])
      // stop the ray at the forecourt's edge: what lies beyond Central isn't ours
      const t = (320 - 200) / 320
      const end = [eye[0] * (1 - t), 2.55 + (top - 2.55) * t, eye[2] * (1 - t)]
      for (const name of ['snow', 'bare'] as const) {
        const a = meshes[name]
        for (let i = 0; i < a.length; i += 9) {
          if (crosses(eye, end, a, i)) {
            const uv = toUV(a[i], a[i + 2])
            assert.fail(`the ray to y ${top} (v ${v}) is blocked by ${name} near u ${uv.u.toFixed(1)}, v ${uv.v.toFixed(1)}, y ${a[i + 1].toFixed(1)}`)
          }
        }
      }
    }
  }
})

test("Central keeps clear of the old station POI's hiding spots and the spawn plaza, and stays on its pad", async () => {
  // the station POI's spots (the luggage cart and the cab), placed as the game places them (HiddenGifts.tsx
  // hideWorld): turned by the POI's yaw about its centre, heights from the POI's pad
  const { SPOTS } = await import('../../src/world/places/Station.tsx')
  const { clockPos, faceTreeYaw, poiById } = await import('../../src/lib/config.ts')
  const { groundHeight } = await import('../../src/world/shape.ts')
  const poi = poiById('station')!
  const [cx, cz] = clockPos(poi.hour), yaw = faceTreeYaw(poi.hour), cy = groundHeight(cx, cz)
  assert.ok(SPOTS.length >= 2)
  const spots = SPOTS.map((sp) => [cx + sp.x * Math.cos(yaw) + sp.z * Math.sin(yaw), cy + sp.y, cz - sp.x * Math.sin(yaw) + sp.z * Math.cos(yaw)])
  let far = 0
  for (const a of Object.values(meshes)) {
    for (let i = 0; i < a.length; i += 3) {
      for (const s of spots) assert.ok(Math.hypot(a[i] - s[0], a[i + 1] - s[1], a[i + 2] - s[2]) > 2, 'a Central vertex is within 2 m of a hiding spot')
      assert.ok(!insideSpawnPlaza(a[i], a[i + 2], 20), 'Central reaches into the spawn plaza')
      far = Math.max(far, centralDist(a[i], a[i + 2]))
    }
  }
  for (const sd of C.solids) for (const s of spots) assert.ok(!inside(sd, s, 2), `collider ${sd.tag} is within 2 m of a hiding spot`)
  assert.ok(far < 12, `a vertex is ${far.toFixed(1)} m outside Central's pad (its blend is 12 m)`)
  console.log(`central: furthest vertex ${far.toFixed(1)} m outside the footprint`)
})

test('the walkable slopes: the front steps, the platform stairs and the platform ends', () => {
  const mid = station(231.5, 0, 0, [0, 0, 0])
  const steps = C.solids.find((s) => s.tag === 'steps')!
  assert.ok(Math.abs(topAt(steps, mid[0], mid[2]) - 0.475) < 0.02, 'the steps ramp is half way up at its middle')
  for (const tag of ['platform-stair', 'mezzanine-stair', 'tower-stair', 'p1-ramp', 'p2-ramp', 'p3-ramp']) {
    const list = C.solids.filter((s) => s.tag === tag)
    assert.ok(list.length >= 1, `no ${tag}`)
    for (const r of list) {
      assert.equal(r.kind, 'box')
      if (r.kind !== 'box') continue
      const slope = Math.abs(r.rot[0]) * (180 / Math.PI)
      assert.ok(slope < 33, `${tag} is ${slope.toFixed(1)}° steep`)
    }
  }
})

test('each sign sits just proud of a surface, facing its readers, with nothing in front of it', () => {
  assert.ok(C.signs.length >= 3)
  for (const sg of C.signs) {
    const [a, b, , d] = sg.pts
    const ctr = [0, 1, 2].map((k) => sg.pts.reduce((s, p) => s + p[k], 0) / 4)
    // corners run counter-clockwise as read, so (right × up) points at the reader
    const r = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], up = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    let n = [r[1] * up[2] - r[2] * up[1], r[2] * up[0] - r[0] * up[2], r[0] * up[1] - r[1] * up[0]]
    const l = Math.hypot(n[0], n[1], n[2])
    n = n.map((x) => x / l)
    const at = (t: number) => [ctr[0] + n[0] * t, ctr[1] + n[1] * t, ctr[2] + n[2] * t]
    let behind = false, front = false
    for (const name of ['snow', 'bare'] as const) {
      const m = meshes[name]
      for (let i = 0; i < m.length; i += 9) {
        if (crosses(at(0), at(-0.1), m, i)) behind = true
        if (crosses(at(0.005), at(1.5), m, i)) front = true
      }
    }
    assert.ok(behind, `"${sg.text}" has no surface within 10 cm behind it`)
    assert.ok(!front, `something stands in front of "${sg.text}"`)
  }
})

test('the props stand on their floors, in the open, and merge in by roof with colliders inside the budget', async () => {
  const { buildProps, colliderCount, join, underRoof } = await import('../../src/features/train/central/props.ts')
  const { BENCH, LAMP_POST } = await import('../../src/world/sectors/station/props.ts')
  const { SNOWMAN } = await import('../../src/world/sectors/station/more.ts')
  // the budget counts every prop that collides (a group once), whatever looks the sector hands over
  const wanted = colliderCount(C.props)
  assert.ok(C.solids.length + wanted <= 110, `${C.solids.length} + ${wanted} prop colliders > 110`)
  for (const p of C.props) {
    const [x, y, z] = p.pos
    const { u } = toUV(x, z)
    const floor = Math.max(-Infinity, ...C.solids.map((sd) => (sd.pos[1] - (sd.kind === 'box' ? sd.half[1] : sd.hh) < y + 0.3 ? topAt(sd, x, z) : -Infinity)))
    if (u < 233) {
      assert.ok(Math.abs(y - 0.06) < 1e-6, `${p.kind} at u ${u.toFixed(1)} stands on the forecourt's paving`)
      assert.ok(!underRoof(x, z), `${p.kind} at u ${u.toFixed(1)} is out in the snow`)
    } else assert.ok(Math.abs(floor - y) < 0.05, `${p.kind} at u ${u.toFixed(1)} stands at ${y.toFixed(2)} on a floor at ${floor.toFixed(2)}`)
    for (const sd of C.solids) assert.ok(!inside(sd, [x, y + 0.3, z]), `${p.kind} at u ${u.toFixed(1)} stands inside ${sd.tag}`)
  }
  for (const p of C.props) if (p.kind === 'newsstand' || p.kind === 'phone' || p.kind.startsWith('cart')) assert.ok(underRoof(p.pos[0], p.pos[2]), `${p.kind} is under a roof`)
  const looks = { bench: BENCH, lamp: LAMP_POST, snowman: SNOWMAN }
  const r = buildProps(C.props, looks)
  const used = C.props.filter((p) => p.kind in looks)
  assert.equal(r.solids.length, colliderCount(used))
  for (const sd of r.solids) {
    const near = Math.min(...used.map((p) => Math.hypot(p.pos[0] - sd.pos[0], p.pos[2] - sd.pos[2])))
    assert.ok(near < 1, `the ${sd.tag} collider is ${near.toFixed(2)} m from its prop`)
  }
  const tris = (g: { index: { count: number } | null; attributes: { position: { count: number } } } | null) => (g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0)
  let bare = 0, snow = 0, glow = 0
  for (const p of used) {
    const look = looks[p.kind as keyof typeof looks]
    if (underRoof(p.pos[0], p.pos[2])) bare += tris(look.solid)
    else snow += tris(look.solid)
    glow += tris(look.glow)
  }
  assert.equal(tris(r.bare), bare)
  assert.equal(tris(r.snow), snow)
  assert.equal(tris(r.glow), glow)
  // and each joins Central's mesh of the same kind (the same attributes), so props cost no draws
  assert.equal(tris(join(C.bare, r.bare)), tris(C.bare) + bare)
  assert.equal(tris(join(C.snow, r.snow)), tris(C.snow) + snow)
  assert.equal(tris(join(C.glow, r.glow)), tris(C.glow) + glow)
})

test('the two phone boxes share one collider that covers both and stops short of the end wall', async () => {
  const THREE = await import('three')
  const { buildProps, colliderCount } = await import('../../src/features/train/central/props.ts')
  const phones = C.props.filter((p) => p.kind === 'phone')
  assert.equal(phones.length, 2)
  assert.equal(colliderCount(phones), 1)
  // a stand-in for the old station's kiosk: its 1.0 x 2.78 x 1.0 bounds, standing on its origin
  const look = { solid: new THREE.BoxGeometry(1, 2.78, 1).translate(0, 1.39, 0), glow: null }
  const r = buildProps(phones, { phone: look })
  assert.equal(r.solids.length, 1)
  const box = r.solids[0]
  for (const p of phones) {
    for (const [dx, dz] of [[0, 0], [0.45, 0.45], [-0.45, 0.45], [0.45, -0.45], [-0.45, -0.45]]) {
      for (const h of [0.1, 1.4, 2.7]) {
        const q = new THREE.Vector3(dx, h, dz).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw)
        assert.ok(inside(box, [p.pos[0] + q.x, p.pos[1] + q.y, p.pos[2] + q.z]), `a corner of the phone box at ${p.pos.map((n) => n.toFixed(1))} pokes out of the shared collider`)
      }
    }
  }
  // the box is no bigger than the two kiosks and the slot between them, and clear of the end wall's inner face
  assert.ok(box.kind === 'box' && Math.abs(box.half[0] - 1.4) < 0.02 && Math.abs(box.half[2] - 0.5) < 0.02, `half extents ${box.kind === 'box' ? box.half.map((n) => n.toFixed(2)) : ''}`)
  for (let u = 240; u <= 247; u += 0.1) for (let v = B.hall.v - B.hall.wall; v <= B.hall.v; v += 0.1) assert.ok(!inside(box, station(u, 2, v, [0, 0, 0])), `the phones' collider reaches the end wall at u ${u.toFixed(1)}`)
})

// ---- walkers ---------------------------------------------------------------------------------------------------------

type Walk = { u: number; v: number; feet: number; moved: number; grounded: boolean }
type Walker = { step: (du: number, dv: number, speed: number, dt: number, jump?: boolean) => Walk; dispose: () => void }
let walkWorld: Promise<(u: number, v: number, feet: number) => Walker> | null = null

/**
 * Central's colliders and the colliding props that the station's looks make (benches, snowmen) in a bare Rapier world
 * over flat ground, and walkers with the game's controller and step (src/world/Player.tsx: capsule, offset 0.05, step
 * 0.7 / 0.25, snap 0.6, climb 52°, slide 60°, gravity 26, jump 9, frames clamped to 1/15 s, grounded falls reset to
 * -1, a bumped head stops the rise). The direction (du, dv) is in the station frame.
 */
function walkers() {
  walkWorld ??= (async () => {
    const THREE = await import('three')
    const R = (await import('@dimforge/rapier3d-compat')).default
    await R.init()
    const { buildProps } = await import('../../src/features/train/central/props.ts')
    const { BENCH, LAMP_POST } = await import('../../src/world/sectors/station/props.ts')
    const { SNOWMAN } = await import('../../src/world/sectors/station/more.ts')
    const world = new R.World({ x: 0, y: -9.81, z: 0 })
    const fixed = world.createRigidBody(R.RigidBodyDesc.fixed())
    const q = new THREE.Quaternion(), e = new THREE.Euler()
    for (const s of [...C.solids, ...buildProps(C.props, { bench: BENCH, lamp: LAMP_POST, snowman: SNOWMAN }).solids]) {
      let d
      if (s.kind === 'box') {
        q.setFromEuler(e.set(s.rot[0], s.rot[1], s.rot[2], s.rot[3]))
        d = R.ColliderDesc.cuboid(s.half[0], s.half[1], s.half[2]).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      } else d = R.ColliderDesc.cylinder(s.hh, s.r)
      world.createCollider(d.setTranslation(s.pos[0], s.pos[1], s.pos[2]), fixed)
    }
    world.createCollider(R.ColliderDesc.cuboid(3000, 0.5, 3000).setTranslation(0, -0.5, 0), fixed)
    world.step()
    return (u: number, v: number, feet: number): Walker => {
      const p = station(u, feet + CENTER_UP, v, [0, 0, 0])
      const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p[0], p[1], p[2]))
      const col = world.createCollider(R.ColliderDesc.capsule(CAPSULE_HALF, CAPSULE_R), body)
      const ctl = world.createCharacterController(0.05)
      ctl.enableAutostep(0.7, 0.25, true)
      ctl.enableSnapToGround(0.6)
      ctl.setMaxSlopeClimbAngle((52 * Math.PI) / 180)
      ctl.setMinSlopeSlideAngle((60 * Math.PI) / 180)
      ctl.setApplyImpulsesToDynamicBodies(false)
      world.step()
      let vy = 0
      const step = (du: number, dv: number, speed: number, dt: number, jump = false): Walk => {
        dt = Math.min(dt, 1 / 15)
        const a = station(du, 0, dv, [0, 0, 0]), len = Math.hypot(a[0], a[2])
        const vx = len > 1e-9 ? (a[0] / len) * speed : 0, vz = len > 1e-9 ? (a[2] / len) * speed : 0
        const grounded = ctl.computedGrounded()
        if (grounded && vy < 0) vy = -1
        if (grounded && jump) vy = 9
        const vy0 = vy
        vy -= 26 * dt
        const t = body.translation()
        const want = { x: vx * dt, y: ((vy0 + vy) / 2) * dt, z: vz * dt }
        ctl.computeColliderMovement(col, want)
        const m = ctl.computedMovement()
        body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z })
        if (m.y > want.y + 1e-4 && vy > 0) vy = Math.min(vy, m.y / dt)
        world.step()
        const n = body.translation(), uv = toUV(n.x, n.z)
        return { u: uv.u, v: uv.v, feet: n.y - CENTER_UP, moved: Math.hypot(m.x, m.z), grounded: ctl.computedGrounded() }
      }
      const dispose = () => {
        world.removeCharacterController(ctl)
        world.removeRigidBody(body)
      }
      return { step, dispose }
    }
  })()
  return walkWorld
}

test("walking +v along the concourse's back wall, pushed into it, nobody stops dead before the platform's end", async () => {
  // the review's case: the p1 chord boxes' inner top edges lay level with the strip within the capsule's reach of the
  // wall, and a player pushing into the wall wedged between an edge and the wall (walking −v never stalls, so +v)
  const walk = await walkers()
  const stops: string[] = []
  for (const u0 of [261.43, 261.5]) {
    for (const ang of [0, 1, 2, 3, 4, 5, 7, 10]) {
      const w = walk(u0, 21.2, FLOOR + 0.02)
      try {
        for (let i = 0; i < 6; i++) w.step(0, 0, 0, 1 / 60)
        const k = Math.tan((ang * Math.PI) / 180)
        let still = 0, r: Walk | null = null
        for (let i = 0; i < 120 && (!r || r.v < 31.6); i++) {
          r = w.step(-k, 1, 9, 1 / 60)
          still = r.moved < 0.2 * 9 * (1 / 60) ? still + 1 : 0
          if (still > 24) {
            stops.push(`from u ${u0} pushing ${ang}°: stopped at u ${r.u.toFixed(2)}, v ${r.v.toFixed(2)}`)
            break
          }
        }
        if (r && r.v < 31.6 && still <= 24) stops.push(`from u ${u0} pushing ${ang}°: only reached v ${r.v.toFixed(2)} in 2 s`)
      } finally {
        w.dispose()
      }
    }
  }
  assert.deepEqual(stops, [])
})

test('nobody gets under a mezzanine stair: not from its open side, along the wall into its top, by a jump, or off a hall bench', async () => {
  const walk = await walkers()
  const run = (u: number, v: number, feet: number, frames: number, input: (i: number) => [number, number, number, boolean?]) => {
    const w = walk(u, v, feet)
    try {
      for (let i = 0; i < 6; i++) w.step(0, 0, 0, 1 / 60)
      let r: Walk = w.step(0, 0, 0, 1 / 60), lowest = Infinity
      const seen: Walk[] = []
      for (let i = 0; i < frames; i++) {
        const [du, dv, speed, jump] = input(i)
        r = w.step(du, dv, speed, 1 / 60, jump)
        seen.push(r)
        lowest = Math.min(lowest, r.u)
      }
      return { r, lowest, seen }
    } finally {
      w.dispose()
    }
  }
  const { deck, mezz } = G
  const su1 = mezz.u0 + 2.2
  const surface = (v: number) => FLOOR + Math.max(0, Math.min(1, (mezz.stairTo - Math.abs(v)) / (mezz.stairTo - mezz.v))) * (deck - FLOOR)
  for (const s of [-1, 1]) {
    // from the concourse at the floor, straight at the flight's open side: stopped at its face (the capsule's top may
    // graze 0.15 m under the slab past the masonry's end, where the slab is too low to stand under)
    for (const av of [12.3, 13, 14, 15, 16, 16.5, 17, 18, 19]) {
      const { lowest } = run(264.6, s * av, FLOOR + 0.02, 90, () => [-1, 0, 9])
      assert.ok(lowest > su1 + CAPSULE_R - 0.15, `at v ${s * av} a walker got to u ${lowest.toFixed(2)}, under the flight (its side at u ${su1})`)
    }
    // along the wall, under the mezzanine, into the flight's top end: stopped at its end face
    for (const u of [261.45, 262.2, 263.0]) {
      const { r } = run(u, s * 9.5, FLOOR + 0.02, 90, () => [0, s, 9])
      assert.ok(Math.abs(r.v) < mezz.v - CAPSULE_R + 0.02, `along the wall at u ${u} a walker got to v ${r.v.toFixed(2)}, past the flight's top end`)
    }
    // jumps at the flight from its open side and from under the mezzanine, walking and running: nobody lands on
    // anything under the flight's walking surface
    for (const speed of [9, 26]) {
      for (const [u, v, du, dv] of [[263.8, 12.2, -1, 0], [264.2, 12.6, -1, 0], [264.2, 13.5, -1, 0], [261.45, 10.5, 0, 1], [262.2, 10.5, 0, 1], [263.0, 10.5, 0, 1]] as const) {
        const { seen } = run(u, s * v, FLOOR + 0.02, 90, (i) => [du, s * dv, speed, i < 3])
        const under = seen.find((r) => r.grounded && r.u < su1 && Math.abs(r.v) > mezz.v && Math.abs(r.v) < mezz.stairTo && r.feet > FLOOR + 0.3 && r.feet < surface(r.v) - 0.4)
        assert.ok(!under, `a jump from u ${u}, v ${s * v} at ${speed} m/s lands under the flight at u ${under?.u.toFixed(2)}, v ${under?.v.toFixed(2)}, feet ${under?.feet.toFixed(2)}`)
      }
    }
    // the review's bench jump: a running jump (26 m/s) off the hall's nearest bench row, through the side door, steering
    // round onto the flight's masonry. With a 0.5 m slab, 320 of 8,640 such runs landed on the masonry at the flight's
    // top end, with room for a capsule under the slab and the eye inside the steps
    const benchTop = 2.2 // building.ts: each hall bench's collider, from the floor to 2.2
    for (const u of [252.9, 253.4])
      for (const v of [8.8, 9.4, 10])
        for (const jump of [0, 2])
          for (const turn of [6, 9, 12, 15, 22])
            for (const [du, dv] of [[1, 0.5], [1, 1], [0.4, 1]] as const) {
              const { seen } = run(u, s * v, benchTop + 0.02, 100, (i) => (i < turn ? [1, 0, 26, i === jump] : [du, s * dv, 26]))
              const under = seen.find((r) => r.grounded && r.u > mezz.u0 - 0.2 && r.u < su1 && Math.abs(r.v) > mezz.v && Math.abs(r.v) < mezz.stairTo && r.feet > FLOOR + 0.3 && r.feet < surface(r.v) - 0.4)
              assert.ok(!under, `off the bench at u ${u}, v ${s * v} (jump at frame ${jump}, turning (${du}, ${dv}) at ${turn}): landed under the flight at u ${under?.u.toFixed(2)}, v ${under?.v.toFixed(2)}, feet ${under?.feet.toFixed(2)}`)
            }
    // and the flight still walks both ways between the floor and the deck, with no bench end in the way at its foot
    for (const u of [261.7, 262.2, 262.7]) {
      const down = run(u, s * 11, deck + 0.02, 150, () => [0, s, 9]).seen.find((r) => Math.abs(r.v) > mezz.stairTo + 0.8)
      assert.ok(down && Math.abs(down.feet - FLOOR) < 0.1, `down the flight at u ${u}: ${down ? `feet ${down.feet.toFixed(2)} past its foot` : 'never got past its foot'}`)
    }
    const up = run(262.2, s * 22, FLOOR + 0.02, 150, () => [0, -s, 9]).seen.find((r) => Math.abs(r.v) < mezz.v - 0.8)
    assert.ok(up && Math.abs(up.feet - deck) < 0.1, `up the flight: ${up ? `feet ${up.feet.toFixed(2)} on the deck` : 'never reached the deck'}`)
  }
})
