/**
 * The ski routes (routes.ts) that `?activity=ski&run=…&at=…`, recoveries and the sim walk: every route is a clean
 * polyline, a point found by distance is found again by position, and every run ends on Glide home's last point
 * by the clearing (the Ridge Road excepted: it ends on the summit shelf's road).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nearestOnRoute, route, ROUTE_IDS, routePoint } from '../../src/features/ski/routes.ts'

test('every route is a finite polyline of some length', () => {
  for (const id of ROUTE_IDS) {
    const r = route(id)
    assert.ok(r.len > 50, `${id}: ${r.len.toFixed(1)} m long`)
    for (let i = 0; i < r.x.length; i++) assert.ok(Number.isFinite(r.x[i]) && Number.isFinite(r.z[i]), `${id}: point ${i} is finite`)
  }
})

test('a point found by distance along a route is found again by position', () => {
  const p = { x: 0, z: 0, yaw: 0 }
  const n = { s: 0, d: 0 }
  for (const id of ROUTE_IDS) {
    const r = route(id)
    for (let k = 1; k < 8; k++) {
      const s = (r.len * k) / 8
      routePoint(r, s, p)
      nearestOnRoute(r, p.x, p.z, n)
      assert.ok(n.d < 0.05, `${id} at ${s.toFixed(0)} m: ${n.d.toFixed(3)} m off the route`)
      assert.ok(Math.abs(n.s - s) < 0.5, `${id} at ${s.toFixed(0)} m: found again at ${n.s.toFixed(1)} m`)
    }
  }
})

test('the runs and Glide home end by the clearing', () => {
  const p = { x: 0, z: 0, yaw: 0 }
  for (const id of ROUTE_IDS) {
    if (id === 'ridge') continue
    const r = route(id)
    routePoint(r, r.len, p)
    assert.ok(Math.hypot(p.x - 30, p.z) < 0.01, `${id} ends at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`)
  }
})
