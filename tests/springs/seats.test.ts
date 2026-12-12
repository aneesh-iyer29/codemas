/**
 * The soaking seats and races (src/world/sectors/springs/seats.ts, src/features/springs/seating.ts; springs.md §3.8,
 * §4.5): the table lands where the design puts it, every seat sits well inside its water and clear of the POI's own
 * soaking monkeys, faces its way, and lets you out past the rim; the earlier t0 keeps a seat (a tie: the lower id);
 * the nearest free seat; the soaker's view.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { SOAK_POOLS, SOAK_SEATS, ellipseRadius, rimDistance, seatOf, seatsIn } from '../../src/world/sectors/springs/seats'
import { poiToWorld } from '../../src/world/sectors/springs/poi'
import { keepsSeat, nearestFreeSeat, satFirst } from '../../src/features/springs/seating'
import { soakEyeY, soakView } from '../../src/features/springs/presence'
import { SOAK } from '../../src/features/springs/tuning'
import type { RemotePose } from '../../src/activity'
import type { Remote } from '../../src/lib/runtime'

/** springs.md §4.5's world column. */
const DESIGN: Record<string, [number, number]> = {
  'poi-lower-a': [-160.16, 280.61],
  'poi-lower-b': [-163.63, 278.61],
  'poi-lower-c': [-159.68, 283.78],
  'poi-lower-d': [-168.1, 279.15],
  'poi-middle-a': [-165.99, 285.91],
  'poi-middle-b': [-162.56, 289.97],
  'poi-upper-a': [-166.42, 293.05],
  'poi-upper-b': [-170.55, 290.21],
  'poi-monkey-a': [-169.97, 277.61],
  'poi-monkey-b': [-172.52, 275.21],
  'poi-tub': [-156.24, 296.62],
}
/** The POI's soaking monkeys (places/HotSprings.tsx, `monkeys()`), POI-local. */
const STATIC_SOAKERS: [number, number][] = [
  [-1.6, -8.4],
  [1.9, -7.3],
  [-2.6, -1.8],
  [9.6, 3.2],
  [11.5, 4.3],
  [10.4, 2.2],
  [3.4, 5.2],
]

test('the seats land where springs.md §4.5 puts them, in their pools, with the water at their pool levels', () => {
  assert.equal(SOAK_SEATS.length, 11)
  for (const s of SOAK_SEATS) {
    const [x, z] = DESIGN[s.id]
    assert.ok(Math.hypot(s.x - x, s.z - z) < 0.01, `${s.id} at (${s.x.toFixed(2)}, ${s.z.toFixed(2)})`)
    assert.equal(s.water, SOAK_POOLS[s.pool].water)
    assert.ok(s.id.startsWith(SOAK_POOLS[s.pool].key), `${s.id} in ${SOAK_POOLS[s.pool].key}`)
  }
  const want = [1.6, 0.95, 0.32, 0.34, 1.15]
  SOAK_POOLS.forEach((p, i) => assert.ok(Math.abs(p.water - want[i]) < 1e-9, `${p.key} water ${p.water}`))
})

test('every seat sits inside its water at no more than 90% of the radius, and 0.9 m or more from a static monkey', () => {
  let closest = Infinity
  for (const s of SOAK_SEATS) {
    const r = ellipseRadius(SOAK_POOLS[s.pool], s.x, s.z)
    assert.ok(r <= 0.9, `${s.id} at ${(r * 100).toFixed(0)}% of its radius`)
    for (const [X, Z] of STATIC_SOAKERS) {
      const [x, z] = poiToWorld(X, Z)
      closest = Math.min(closest, Math.hypot(s.x - x, s.z - z))
    }
  }
  assert.ok(closest >= 0.9, `closest ${closest.toFixed(2)} m`)
})

test('each seat faces its way, and lets you out 0.7 m past the rim', () => {
  const facing = (id: string) => {
    const s = seatOf(id)!
    return [-Math.sin(s.yaw), -Math.cos(s.yaw)] as const
  }
  const toward = (id: string, X: number, Z: number) => {
    const s = seatOf(id)!
    const [x, z] = poiToWorld(X, Z)
    const d = Math.hypot(x - s.x, z - s.z)
    const [fx, fz] = facing(id)
    return (fx * (x - s.x) + fz * (z - s.z)) / d
  }
  assert.ok(toward('poi-lower-a', 0, -12) > 0.999)
  assert.ok(toward('poi-lower-c', 6, 4) > 0.999)
  assert.ok(toward('poi-monkey-b', 10.5, 3.5) > 0.999)
  assert.ok(toward('poi-tub', 0, -3) > 0.999)
  // "the tree" is the POI's +Z
  const [ux, uz] = poiToWorld(0, 1)
  const [ox, oz] = poiToWorld(0, 0)
  const [fx, fz] = facing('poi-upper-b')
  assert.ok(fx * (ux - ox) + fz * (uz - oz) > 0.999)
  for (const s of SOAK_SEATS) {
    const d = rimDistance(SOAK_POOLS[s.pool], s.exit.x, s.exit.z)
    assert.ok(Math.abs(d - 0.7) < 0.01, `${s.id}'s exit ${d.toFixed(2)} m past the rim`)
  }
})

test('seats by id or index; the rim distance is negative inside', () => {
  assert.equal(seatOf('poi-tub')?.id, 'poi-tub')
  assert.equal(seatOf(3)?.id, 'poi-lower-d')
  assert.equal(seatOf('poi-3')?.id, 'poi-lower-d')
  assert.equal(seatOf('7')?.id, 'poi-upper-b')
  assert.equal(seatOf('poi-99'), null)
  assert.equal(seatOf('nope'), null)
  assert.equal(seatOf(undefined), null)
  const p = SOAK_POOLS[2]
  assert.ok(rimDistance(p, p.x, p.z) < 0)
  assert.ok(rimDistance(p, p.x + 50, p.z) > 40)
  assert.deepEqual(
    seatsIn(2).map((s) => s.id),
    ['poi-lower-a', 'poi-lower-b', 'poi-lower-c', 'poi-lower-d'],
  )
})

test('seat races: the earlier t0 keeps the seat, a tie goes to the lower id; the nearest free seat, or none', () => {
  const me = { id: 'm', seat: 'poi-lower-a', t0: 1000 }
  assert.equal(keepsSeat(me, [{ id: 'x', seat: 'poi-lower-a', t0: 1001 }]), true)
  assert.equal(keepsSeat(me, [{ id: 'x', seat: 'poi-lower-a', t0: 999 }]), false)
  assert.equal(keepsSeat(me, [{ id: 'a', seat: 'poi-lower-a', t0: 1000 }]), false)
  assert.equal(keepsSeat(me, [{ id: 'z', seat: 'poi-lower-a', t0: 1000 }]), true)
  assert.equal(keepsSeat(me, [{ id: 'x', seat: 'poi-lower-b', t0: 1 }]), true)
  assert.equal(satFirst({ id: 'a', seat: '', t0: 5 }, { id: 'b', seat: '', t0: 5 }), true)
  const a = seatOf('poi-lower-a')!
  assert.equal(nearestFreeSeat(2, a.x, a.z, new Set())?.id, 'poi-lower-a')
  assert.equal(nearestFreeSeat(2, a.x, a.z, new Set(['poi-lower-a']))?.id, 'poi-lower-c')
  assert.equal(nearestFreeSeat(2, a.x, a.z, new Set(['poi-lower-a', 'poi-lower-b', 'poi-lower-c', 'poi-lower-d'])), null)
})

test('a soaker sits at the seat, sunk to the shoulders, facing its way, the head turned with their look within ±40°', () => {
  const s = seatOf('poi-middle-b')!
  const out = { pos: new THREE.Vector3(0, 50, 0), yaw: 0, pitch: 0, pose: 'walk', lean: 0.3, crouch: 0.2, headYaw: 0, hide: false, prop: null } as unknown as RemotePose
  const r = (o: unknown, yaw: number) => ({ state: { act: { k: 'soak', o, t0: 1 } }, yaw }) as unknown as Readonly<Remote>
  soakView.pose(r('poi-middle-b', s.yaw + 1.2), out, 0.016)
  assert.equal(out.pose, 'soak')
  assert.equal(out.hide, true)
  assert.ok(Math.abs(out.pos.x - s.x) < 1e-9 && Math.abs(out.pos.z - s.z) < 1e-9)
  // the hips 0.55 under the water: root = water − 1.15, the eye convention point root + 1.6
  assert.ok(Math.abs(out.pos.y - (s.water + 0.45)) < 1e-9)
  assert.equal(soakEyeY(s.water), s.water - SOAK.hips - 0.6 + 1.6)
  assert.equal(out.yaw, s.yaw)
  assert.ok(Math.abs(out.headYaw - (40 * Math.PI) / 180) < 1e-9)
  soakView.pose(r('poi-middle-b', s.yaw - 0.3), out, 0.016)
  assert.ok(Math.abs(out.headYaw + 0.3) < 1e-9)
  // an unknown seat leaves the packet's position
  out.pos.set(1, 2, 3)
  soakView.pose(r('nowhere', 0), out, 0.016)
  assert.deepEqual(out.pos.toArray(), [1, 2, 3])
})
