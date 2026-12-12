/**
 * The lane's houses (lane3d.ts; gingerbread.md §3.8 "Swapping a plot", §11 "Build cost"): one house per build call,
 * the sink and rise, no swap within 9 m of the player (unless asked for), pieces out while a plot swaps, the pieces'
 * detail by distance, colliders per plot, and no geometry left undisposed after 50 swaps or an unload.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { LaneHouses, LOD1_AT, PIECES_HIDE_AT, QUIET, RISE, SINK } from '../../src/features/gingerbread/lane3d.ts'
import { PLOTS, poiToWorld } from '../../src/features/gingerbread/plots.ts'
import { BOARD_R, LIMITS, starter, sugarOf } from '../../src/features/gingerbread/format.ts'
import { heaviestRows } from '../../src/features/gingerbread/heaviest.ts'
import { canPlace } from '../../src/features/gingerbread/surfaces.ts'
import { SAMPLES } from '../../src/features/gingerbread/demo.ts'
import type { GbLaneRow } from '../../src/features/gingerbread/types.ts'
import type { Shape } from '../../src/world/sectors/scatter.ts'

const mat = () => new THREE.MeshBasicMaterial()
const mats = { plain: mat(), glow: mat(), candy: mat() }
const FAR = poiToWorld(0, -200)
const row = (owner: string, rev = 1, body = starter('cottage')): GbLaneRow => ({
  owner,
  username: owner,
  name: owner,
  hearts: 0,
  rev,
  created_at: '2026-12-14T12:00:00Z',
  body,
  mine: false,
  hearted: false,
  hidden: false,
  reason: 'new',
})
const bodies = SAMPLES.map((s) => s.body)

function make() {
  const cols: Shape[][] = PLOTS.map(() => [])
  const h = new LaneHouses(PLOTS, PLOTS.map(() => 0.5), mats, (i, s) => (cols[i] = s))
  return { h, cols }
}
/** Builds until nothing more may go up, and lets every swap finish. */
function drain(h: LaneHouses, at: readonly [number, number] = FAR) {
  for (let k = 0; k < 200; k++) {
    if (h.buildOne(at[0], at[1]) < 0) {
      h.frame(SINK + RISE + 0.1, at[0], at[1])
      if (h.buildOne(at[0], at[1]) < 0 && !h.busy()) return
    } else h.frame(SINK + RISE + 0.1, at[0], at[1])
  }
}
const owners = (h: LaneHouses) => h.shownRows().map((r) => r?.owner ?? '-')

test('one house per build call, rising in place; pieces only once it stands', () => {
  const { h, cols } = make()
  PLOTS.forEach((_, i) => h.want(i, row(`p${i}`, 1, bodies[i % bodies.length])))
  assert.equal(h.buildOne(FAR[0], FAR[1]), 0)
  assert.equal(h.buildOne(FAR[0], FAR[1]), 1, 'the next plot next time')
  assert.ok(cols[0].length >= 2, 'a house and its board are solid as it rises')
  assert.equal(h.pieceCounts().size, 0, 'no pieces while the houses rise')
  h.frame(RISE * 0.5, FAR[0], FAR[1])
  assert.equal(h.pieceCounts().size, 0)
  h.frame(RISE, FAR[0], FAR[1])
  assert.ok(h.pieceCounts().size > 0, 'pieces once standing')
  drain(h)
  assert.deepEqual(owners(h), PLOTS.map((_, i) => `p${i}`))
  assert.equal(h.busy(), false)
  h.dispose()
})

test('no swap within 9 m of a board, unless forced; an empty plot fills at once', () => {
  const { h } = make()
  const p = PLOTS[0]
  const on = poiToWorld(p.x, p.z)
  h.want(0, row('a'))
  assert.equal(h.buildOne(on[0], on[1]), 0, 'an empty plot fills with the player standing on it')
  drain(h, on)
  const near = poiToWorld(p.x + BOARD_R + QUIET - 0.5, p.z)
  const away = poiToWorld(p.x + BOARD_R + QUIET + 0.5, p.z)
  h.want(0, row('b'))
  assert.equal(h.buildOne(near[0], near[1]), -1, 'a plot with a house waits while the player is within 9 m of its board')
  assert.equal(owners(h)[0], 'a')
  assert.equal(h.buildOne(away[0], away[1]), 0, 'and swaps once they walk away')
  drain(h, away)
  assert.equal(owners(h)[0], 'b')
  h.want(0, row('d'), { force: true })
  assert.equal(h.buildOne(on[0], on[1]), 0, 'a forced want swaps with the player close')
  drain(h, on)
  assert.equal(owners(h)[0], 'd')
  h.dispose()
})

test('a swap sinks then rises; instant and reduced motion swap at once; a re-bake is a new house', () => {
  const { h, cols } = make()
  h.want(0, row('a'))
  drain(h)
  const before = cols[0]
  h.want(0, row('b'))
  assert.equal(h.buildOne(FAR[0], FAR[1]), 0)
  assert.equal(owners(h)[0], 'a', 'the old house sinks first')
  assert.equal(h.pieceCounts().size, 0, 'its pieces leave as it starts to sink')
  h.frame(SINK + 0.01, FAR[0], FAR[1])
  assert.equal(owners(h)[0], 'b', 'then the new one rises')
  assert.notEqual(cols[0], before, 'with its own colliders')
  h.frame(RISE + 0.01, FAR[0], FAR[1])
  assert.equal(h.busy(), false)
  h.want(0, row('c'), { instant: true })
  assert.equal(h.buildOne(FAR[0], FAR[1]), 0)
  assert.equal(owners(h)[0], 'c', 'instant')
  assert.equal(h.busy(), false)
  h.want(0, row('c', 2))
  assert.equal(h.buildOne(FAR[0], FAR[1], true), 0, 'a new rev rebuilds (reduced motion)')
  assert.equal(h.shownRows()[0]?.rev, 2)
  assert.equal(h.busy(), false)
  h.want(0, { ...row('c', 2), hearts: 5 })
  assert.equal(h.buildOne(FAR[0], FAR[1]), -1, 'a new heart count is the same house')
  h.dispose()
})

test('50 swaps and an unload leave no house geometry undisposed', () => {
  const { h, cols } = make()
  const disposed = new Set<THREE.BufferGeometry>()
  const made = new Set<THREE.BufferGeometry>()
  const track = () => {
    h.group.traverse((o) => {
      const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined
      if (!g || made.has(g) || (o as THREE.InstancedMesh).isInstancedMesh) return
      made.add(g)
      g.addEventListener('dispose', () => disposed.add(g))
    })
  }
  for (let k = 0; k < 50; k++) {
    const i = k % PLOTS.length
    h.want(i, row(`h${k}`, 1, bodies[k % bodies.length]))
    drain(h)
    track()
  }
  const standing = h.shownRows().filter(Boolean).length
  assert.equal(standing, PLOTS.length)
  assert.ok(made.size >= 50, `every swap made geometry (${made.size})`)
  assert.equal(h.liveGeometries(), made.size - disposed.size, 'the live count matches the disposals')
  for (const g of made) {
    const inUse = h.group.getObjectsByProperty('geometry', g).length > 0
    assert.equal(disposed.has(g), !inUse, inUse ? 'a standing house keeps its geometry' : 'a gone house was disposed')
  }
  h.unload()
  assert.equal(h.liveGeometries(), 0, 'unload disposes every house')
  assert.equal(disposed.size, made.size)
  assert.ok(cols.every((c) => c.length === 0), 'and drops every plot collider')
  assert.equal(h.pieceCounts().size, 0)
  h.dispose()
})

test('pieces: LOD0 near, LOD1 beyond 45 m, hidden beyond 90 m', () => {
  const { h } = make()
  h.want(0, row('a', 1, bodies[3]))
  drain(h)
  const p = PLOTS[0]
  const solids = () => {
    const out: THREE.InstancedMesh[] = []
    h.group.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh && !o.name.endsWith('~glow')) out.push(o as THREE.InstancedMesh)
    })
    return out
  }
  const at = (d: number) => poiToWorld(p.x + BOARD_R + d, p.z)
  const near = at(5)
  h.frame(0, near[0], near[1])
  const g0 = solids().map((m) => m.geometry)
  const mid = at(LOD1_AT + 1)
  h.frame(0, mid[0], mid[1])
  const g1 = solids().map((m) => m.geometry)
  assert.ok(g0.some((g, k) => g !== g1[k]), 'LOD1 geometry beyond 45 m')
  assert.ok(solids().some((m) => m.visible))
  const far = at(PIECES_HIDE_AT + 1)
  h.frame(0, far[0], far[1])
  assert.ok(solids().every((m) => !m.visible), 'hidden beyond 90 m')
  h.frame(0, near[0], near[1])
  assert.ok(solids().some((m) => m.visible), 'back near')
  assert.deepEqual(solids().map((m) => m.geometry), g0)
  const gone = poiToWorld(0, 70 + 200)
  h.frame(0, gone[0], gone[1])
  assert.equal(h.group.visible, false, 'the lane hides far away')
  h.dispose()
})

test('a lane of the heaviest legal houses keeps to the budgets: 260k triangles at LOD0, 14 piece draws', () => {
  const rows = heaviestRows(PLOTS.length)
  for (const r of rows) {
    assert.equal(sugarOf(r.body), LIMITS.sugar, `${r.owner} spends all its sugar`)
    r.body.pieces.forEach((p, i) => assert.ok(canPlace({ ...r.body, pieces: r.body.pieces.filter((_, j) => j !== i) }, p).ok, `${r.owner} piece ${i} is legal`))
  }
  const { h } = make()
  rows.forEach((r, i) => h.want(i, { ...r, reason: 'demo' }))
  drain(h)
  // counted from the middle of the lane, where every piece is at LOD0
  const mid = poiToWorld(0, 70)
  h.frame(0, mid[0], mid[1])
  let tris = 0
  let shells = 0
  let pieces = 0
  h.group.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || !m.visible) return
    const t = m.geometry.getAttribute('position').count / 3
    const im = o as THREE.InstancedMesh
    if (im.isInstancedMesh) {
      if (!im.count) return
      tris += t * im.count
      pieces++
    } else {
      tris += t
      shells++
    }
  })
  assert.ok(tris <= 260_000, `${tris} triangles`)
  assert.ok(tris >= 150_000, `${tris} triangles: the worst case should be near the budget, not a light lane`)
  assert.ok(shells <= 2 * PLOTS.length, `${shells} shell draws`)
  assert.ok(pieces <= 14, `${pieces} piece draws`)
  assert.ok(pieces >= 12, `${pieces} piece draws: the worst case draws (nearly) every template`)
  h.dispose()
})
