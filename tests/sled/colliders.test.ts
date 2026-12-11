/**
 * The mill's walker colliders against what the sector draws (src/world/sectors/mill/layout.ts, courseArt.ts). Every
 * wall, fence and hedge segment drawn inside the world's edge wall has a collider along it, out to its drawn ends
 * within its family's overhang, the sled run's margin included: the course review (2026-12-10) found two walls by the
 * run with none, a fence by it 2.4 m bare, and the broken fence's two level boxes 1.25 m out of step with its pieces.
 * And the other way round: within 15 m of the run a collider stands only under something drawn there (in its margin,
 * under a boundary piece). The treeline's walker boxes along the steep, as mounted, follow the drawn ground (they were
 * level boxes 21 m long on a 20–29% grade, buried at one end and an invisible ledge at the other) and shut the drawn
 * row to the top.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { BUILD, familyBoxes } from '../../src/world/sectors/mill/families'
import { buildLayout, FAMILIES, meshH, pastRun, type CShape, type Family } from '../../src/world/sectors/mill/layout'
import { ridgeGeometry } from '../../src/world/sectors/mill/props'
import { buildColliders, buildFirs } from '../../src/world/sectors/mill/courseArt'
import { courseUV, frameAt, halfWidth, SHOULDER, type RunFrame } from '../../src/world/sectors/mill/run'
import type { Item, Prop } from '../../src/world/sectors/scatter'

const props = Object.fromEntries(FAMILIES.map((f) => [f, BUILD[f]()])) as Record<Family, Prop>
const boxes = familyBoxes(props, ridgeGeometry())
const L = buildLayout(boxes)

/** Is a point inside any of the shapes? Boxes turn by ry, then tilt by rx (Euler 'YXZ', as MillSector mounts them). */
function covering(S: readonly CShape[]): (x: number, y: number, z: number) => boolean {
  const m = new THREE.Matrix4(), e = new THREE.Euler(), v = new THREE.Vector3()
  const grid = new Map<string, { sh: CShape; inv: THREE.Matrix4 | null }[]>()
  for (const sh of S) {
    const ext = sh.kind === 'box' ? Math.hypot(sh.hx, sh.hy, sh.hz) : sh.r
    const inv = sh.kind === 'box' ? m.makeRotationFromEuler(e.set(sh.rx ?? 0, sh.ry ?? 0, 0, 'YXZ')).setPosition(sh.x, sh.y, sh.z).clone().invert() : null
    for (let i = Math.floor((sh.x - ext) / 8); i <= Math.floor((sh.x + ext) / 8); i++)
      for (let j = Math.floor((sh.z - ext) / 8); j <= Math.floor((sh.z + ext) / 8); j++) {
        const k = `${i},${j}`, c = grid.get(k)
        if (c) c.push({ sh, inv })
        else grid.set(k, [{ sh, inv }])
      }
  }
  return (x, y, z) =>
    (grid.get(`${Math.floor(x / 8)},${Math.floor(z / 8)}`) ?? []).some(({ sh, inv }) => {
      if (sh.kind === 'box') {
        v.set(x, y, z).applyMatrix4(inv!)
        return Math.abs(v.x) <= sh.hx && Math.abs(v.y) <= sh.hy && Math.abs(v.z) <= sh.hz
      }
      if (sh.kind === 'cyl') return Math.hypot(x - sh.x, z - sh.z) <= sh.r && Math.abs(y - sh.y) <= sh.hh
      return Math.hypot(x - sh.x, y - sh.y, z - sh.z) <= sh.r
    })
}

/** A drawn segment's axis 0.6 m up, every 2 cm from one end of its mesh to the other: what's bare at each end and inside. */
const o = new THREE.Object3D(), p = new THREE.Vector3()
type Profile = { len: number; lead: number; tail: number; inner: number; none: boolean; tipA: THREE.Vector3; tipB: THREE.Vector3 }
function profile(f: Family, it: Item, cov: ReturnType<typeof covering>): Profile {
  o.position.set(it.x, it.y, it.z)
  o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
  const s = it.s ?? 1, sx = it.sx ?? s
  o.scale.set(sx, it.sy ?? s, it.sz ?? s)
  o.updateMatrix()
  const a = boxes[f]!.min.x, b = boxes[f]!.max.x, len = (b - a) * sx, n = Math.max(2, Math.ceil(len / 0.02)), step = len / n
  const c: boolean[] = []
  for (let k = 0; k <= n; k++) {
    p.set(a + ((b - a) * k) / n, 0.6, 0).applyMatrix4(o.matrix)
    c.push(cov(p.x, p.y, p.z))
  }
  let lead = 0
  while (lead <= n && !c[lead]) lead++
  let tail = 0
  while (tail <= n && !c[n - tail]) tail++
  const inner = c.slice(lead, n + 1 - tail).filter((x) => !x).length
  return {
    len,
    lead: Math.min(lead, n + 1) * step,
    tail: Math.min(tail, n + 1) * step,
    inner: inner * step,
    none: !c.some(Boolean),
    tipA: new THREE.Vector3(a, 0.6, 0).applyMatrix4(o.matrix),
    tipB: new THREE.Vector3(b, 0.6, 0).applyMatrix4(o.matrix),
  }
}

const EDGE_WALL = 594
const SEGS = ['hedge', 'hedgeFar', 'wall', 'fence'] as const
const cov = covering(L.shapes)
const all = SEGS.flatMap((f) => L.items[f].map((it) => ({ f, it, q: profile(f, it, cov) })))
// the segments a walker can reach: their inner end inside the edge wall
const walked = all.filter(({ it, q }) => Math.hypot(it.x, it.z) - q.len / 2 < EDGE_WALL)
const at = (f: Family, it: Item) => `${f} (${it.x.toFixed(1)}, ${it.z.toFixed(1)})`

test('every wall, fence and hedge segment drawn inside the edge wall has a collider along it', () => {
  const bare = walked.filter(({ q }) => q.none).map(({ f, it }) => at(f, it))
  assert.ok(walked.length > 400, `${walked.length} segments inside the edge wall`)
  assert.equal(walked.length - bare.length, walked.length, `drawn ${walked.length}, collided ${walked.length - bare.length}; none along ${bare.join(', ')}`)
})

// what a drawn segment's mesh may run on past its collider at a free end: a hedge's foliage and the far hedges' end
// bushes overhang by up to 0.56 m wherever they stand (RUN_COL's overhang is 0.28 m), walls' and fences' caps 0.12 m
const TIP: Record<(typeof SEGS)[number], number> = { hedge: 0.6, hedgeFar: 0.6, wall: 0.15, fence: 0.15 }

test('drawn segments are collided out to their drawn ends, by the sled run as anywhere: no bare end or gap a walker passes through', () => {
  const over: string[] = []
  for (const { f, it, q } of walked) {
    if (q.none) continue
    for (const [len, tip] of [[q.lead, q.tipA], [q.tail, q.tipB]] as const) {
      // the one far hedge whose last bush stands at the edge wall's foot (r 590), where the wall stops a walker anyway
      if (f === 'hedgeFar' && Math.hypot(tip.x, tip.z) > 589 && len <= 1) continue
      // by the run a hedge's end is its run box's, which carries on RUN_COL's 0.28 m past it
      const tol = f === 'hedge' && pastRun(tip.x, tip.z) < 15 ? 0.3 : TIP[f]
      if (len > tol) over.push(`${at(f, it)} bare ${len.toFixed(2)} m at (${tip.x.toFixed(1)}, ${tip.z.toFixed(1)})`)
    }
    // inner gaps where two boxes meet are narrower than a walker (capsule radius 0.38 m)
    if (q.inner > 0.3) over.push(`${at(f, it)} a gap of ${q.inner.toFixed(2)} m inside`)
  }
  assert.deepEqual(over, [])
})

test('the review\'s segments by the run, and the broken fence, are collided end to end', () => {
  const named: [Family, number, number][] = [
    // by the run: two walls that had no collider, and a fence 2.4 m of 2.7 m bare
    ['wall', 407.3, -270.0],
    ['wall', 408.4, -267.4],
    ['fence', 377.2, -233.0],
    // the broken fence's pieces at its ends, 0.4–1.9 m bare beside its two level boxes
    ['fence', 381.9, -146.6],
    ['fence', 390.1, -140.8],
    ['fence', 394.2, -137.9],
  ]
  for (const [f, x, z] of named) {
    const hit = all.find((g) => g.f === f && Math.hypot(g.it.x - x, g.it.z - z) < 0.2)
    assert.ok(hit, `${f} (${x}, ${z}) is drawn`)
    assert.ok(!hit.q.none && hit.q.lead <= 0.1 && hit.q.tail <= 0.1 && hit.q.inner <= 0.1, `${f} (${x}, ${z}): bare ${hit.q.lead.toFixed(2)} / ${hit.q.tail.toFixed(2)} m at its ends, ${hit.q.inner.toFixed(2)} m inside`)
  }
})

test('by the sled run, a collider stands within 15 m of it only under something drawn there: no invisible wall beside the run', () => {
  // the margin: within SHOULDER + 2 of the run's edge, where only boundary pieces drawn by their middles reach; past it,
  // to 15 m, anything drawn (a wall's run box ran on 0.44 m past its drawn end there, and a far hedge's stood where
  // none of its segments is drawn)
  const bound = SHOULDER + 2
  const BOUNDARY = new Set<Family>(['hedge', 'hedgeFar', 'wall', 'fence', 'gate', 'stile', 'hurdle'])
  const feet = FAMILIES.filter((f) => boxes[f]).flatMap((f) =>
    L.items[f].map((it) => {
      o.position.set(it.x, it.y, it.z)
      o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
      const s = it.s ?? 1
      o.scale.set(it.sx ?? s, it.sy ?? s, it.sz ?? s)
      o.updateMatrix()
      return { inv: o.matrix.clone().invert(), box: boxes[f]!, it, edge: BOUNDARY.has(f) }
    }),
  )
  const under = (x: number, z: number, margin: boolean) =>
    feet.some(({ inv, box, it, edge }) => {
      if ((margin && !edge) || Math.hypot(x - it.x, z - it.z) > 6) return false
      p.set(x, meshH(x, z) + 0.6, z).applyMatrix4(inv)
      return p.x >= box.min.x - 0.1 && p.x <= box.max.x + 0.1 && p.z >= box.min.z - 0.1 && p.z <= box.max.z + 0.1
    })
  const e = new THREE.Euler(), m = new THREE.Matrix4(), v = new THREE.Vector3()
  const stray: string[] = []
  let inMargin = 0
  for (const sh of L.shapes) {
    const pts: [number, number][] = []
    if (sh.kind === 'box') {
      m.makeRotationFromEuler(e.set(sh.rx ?? 0, sh.ry ?? 0, 0, 'YXZ')).setPosition(sh.x, sh.y, sh.z)
      const n = Math.ceil(Math.max(sh.hx, sh.hz) / 0.1)
      for (let k = -n; k <= n; k++)
        for (const w of [-1, 0, 1]) {
          v.set(sh.hz >= sh.hx ? w * sh.hx : (k / n) * sh.hx, 0, sh.hz >= sh.hx ? (k / n) * sh.hz : w * sh.hz).applyMatrix4(m)
          pts.push([v.x, v.z])
        }
    } else pts.push([sh.x, sh.z])
    for (const [x, z] of pts) {
      const past = pastRun(x, z)
      if (past >= 15) continue
      if (past < bound) inMargin++
      if (!under(x, z, past < bound)) {
        stray.push(`${sh.kind} at (${sh.x.toFixed(1)}, ${sh.z.toFixed(1)}): (${x.toFixed(1)}, ${z.toFixed(1)}) is ${pastRun(x, z).toFixed(2)} m past the run's edge`)
        break
      }
    }
  }
  assert.ok(inMargin > 0)
  assert.deepEqual(stray, [])
})

test('the treeline walker boxes along the steep follow the drawn ground and cover the row from s 273 to 315 on both sides', () => {
  // as course.tsx mounts them: buildColliders' tilted boxes (the obstacles' boxes only turn)
  const defs = buildColliders().filter((b) => (b.rotation as readonly unknown[] | undefined)?.[3] === 'YXZ')
  assert.ok(defs.length > 10, `${defs.length} treeline boxes`)
  const e = new THREE.Euler(), m = new THREE.Matrix4(), v = new THREE.Vector3()
  const mats = defs.map((b) => {
    assert.equal(b.shape, 'cuboid')
    const r = b.rotation as readonly [number, number, number, THREE.EulerOrder]
    assert.equal(r[3], 'YXZ')
    const [x, y, z] = b.position as readonly [number, number, number]
    m.makeRotationFromEuler(e.set(r[0], r[1], r[2], r[3])).setPosition(x, y, z)
    return { args: b.args as readonly [number, number, number], mat: m.clone(), inv: m.clone().invert() }
  })
  // each box's bottom 0.2 m under the drawn ground (within 5 cm) and its top at least 3.7 m over it, all along it
  const off: string[] = []
  for (const { args: [, hy, hz], mat } of mats)
    for (let t = -hz; t <= hz + 1e-9; t += 0.1) {
      const lo = v.set(0, -hy, t).applyMatrix4(mat), depth = meshH(lo.x, lo.z) - lo.y
      if (Math.abs(depth - 0.2) > 0.05) off.push(`bottom ${depth.toFixed(2)} m under the ground at (${lo.x.toFixed(1)}, ${lo.z.toFixed(1)})`)
      const hi = v.set(0, hy, t).applyMatrix4(mat), over = hi.y - meshH(hi.x, hi.z)
      if (over < 3.7) off.push(`top ${over.toFixed(2)} m over the ground at (${hi.x.toFixed(1)}, ${hi.z.toFixed(1)})`)
    }
  assert.deepEqual(off, [])
  const inside = (x: number, y: number, z: number) =>
    mats.some(({ args: [hx, hy, hz], inv }) => {
      v.set(x, y, z).applyMatrix4(inv)
      return Math.abs(v.x) <= hx && Math.abs(v.y) <= hy && Math.abs(v.z) <= hz
    })
  // the row as drawn (buildFirs: the inner row 3.1 m past the edge), inside a box every 25 cm from 0.3 m up to 3.6 m:
  // where the grade changes, two boxes' end faces lean apart above the ground, and their joint stays shut to the top.
  // The uphill end (s 273) is shut to 2 m, over a walker's 1.76 m: above that, the first box's end face leans down
  // the slope.
  const F: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }
  const gaps: string[] = []
  for (const side of [-1, 1])
    for (let s = 273; s <= 315; s += 0.25) {
      frameAt(s, F)
      const d = side * (halfWidth(s) + 3.1), x = F.x + F.rx * d, z = F.z + F.rz * d
      for (const up of [0.3, 1, 2, 3, 3.6])
        if ((up <= 2 || s >= 274) && !inside(x, meshH(x, z) + up, z)) gaps.push(`s ${s} side ${side}, ${up} m up`)
    }
  assert.deepEqual(gaps, [])
  // and every fir drawn on that row along the steep stands in a box, 1 m up its trunk
  const { matrices, count } = buildFirs({ cy: 0, r: 1 }, '#ffffff'), uv = { s: 0, d: 0 }
  let firs = 0
  const out: string[] = []
  for (let i = 0; i < count; i++) {
    const x = matrices[i * 16 + 12], z = matrices[i * 16 + 14]
    if (!courseUV(x, z, uv) || uv.s < 273 || uv.s > 315 || Math.abs(pastRun(x, z) - 3.1) > 0.3) continue
    firs++
    if (!inside(x, meshH(x, z) + 1, z)) out.push(`the fir at (${x.toFixed(1)}, ${z.toFixed(1)}), s ${uv.s.toFixed(1)}`)
  }
  assert.ok(firs >= 10, `${firs} firs on the row along the steep`)
  assert.deepEqual(out, [])
})
