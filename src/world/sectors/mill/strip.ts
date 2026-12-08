/**
 * The sled run's strip behind the Giver house: outward of r 380 and on up the backdrop hill, within ±8° of the
 * centre line (checked here with a margin, to ±9.5°). No building or landmark may stand in it; trees, bales,
 * tufts, lanes and the low plank bridge may (they become the run's obstacles).
 *
 * Not used at run time. `stripViolations(buildLayout())` lists anything that breaks the rule, for a Node check.
 */
import type { Layout } from './layout'

const { sin, cos, atan2, hypot, asin, abs, PI } = Math
const SA = sin(PI / 3), CA = cos(PI / 3)
const DEG = PI / 180

/** Footprint radius (m) of each landmark, sails and all. */
const FOOT: Record<string, number> = {
  windmill: 11, windmill2: 9, church: 10, fieldBarn0: 7, fieldBarn1: 7, fieldBarn2: 7, fortFlag: 8, fold: 8.5, coveredBridge: 9,
}
/** Marks that may stand in the strip: the low plank bridge on the river lane, the fishing hole in the ice and the
 * broken fence (small props the run can use as obstacles). */
const ALLOWED = new Set(['plankBridge', 'fishing', 'brokenFence'])

export function stripViolations(L: Layout, margin = 9.5, r0 = 380) {
  const out: string[] = []
  const test = (name: string, x: number, z: number, foot: number) => {
    const u = x * SA - z * CA, v = x * CA + z * SA
    const r = hypot(u, v)
    if (r + foot < r0) return
    const off = abs(atan2(v, u)) / DEG
    const spread = r > foot ? asin(foot / r) / DEG : 90
    if (off - spread < margin) out.push(`${name} at u ${u.toFixed(1)} v ${v.toFixed(1)} (off ${off.toFixed(2)}°, footprint ${foot} m)`)
  }
  for (const [k, m] of Object.entries(L.marks)) if (!ALLOWED.has(k)) test(k, m.x, m.z, FOOT[k] ?? 4)
  L.cottages.forEach((c, i) => test(`cottage${i}`, c.x, c.z, 6))
  // building-sized colliders (taller than a hedge, wider than a tree or a hay rick)
  for (const s of L.shapes) {
    if (s.kind === 'box' && s.hy * 2 > 2.6 && Math.max(s.hx, s.hz) > 1.5) test('box collider', s.x, s.z, Math.max(s.hx, s.hz))
    if (s.kind === 'cyl' && s.hh * 2 > 2.6 && s.r > 2.5) test('cylinder collider', s.x, s.z, s.r)
  }
  return out
}
