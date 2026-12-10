/**
 * The lake sector's layout follows the fishing switch: with lake off (production until it ships) the camps are as they
 * always were, a tip-up beside each hole and no stations, buckets or seat keep-outs; with it on, each camp hole has
 * its station and its solid bucket instead.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildLayout, type Layout } from '../../src/world/sectors/lake/layout.ts'
import { camps } from '../../src/world/sectors/lake/camps.ts'
import { featureOn } from '../../src/features/flags.ts'

/** The camps' tip-ups before the camps became fishing camps (git e313ea2^'s layout.ts): x, z and turn, Long Lake first. */
const TIPUPS: [number, number, number][] = [
  [92.159998, -214.777079, 2.661001],
  [86.429777, -218.108979, 4.093354],
  [88.80185, -226.986759, 5.76261],
  [96.566435, -227.648221, 3.007407],
  [100.026474, -220.125075, 4.551835],
  [229.006139, -401.949553, 3.904599],
  [232.767183, -411.899635, 5.46253],
  [238.25277, -403.413253, 3.955384],
]
/** A family's items within 4 m of a camp's ring of shanties. */
const atCamps = (L: Layout, fam: string) =>
  (L.items[fam] ?? []).filter((it) => camps().some((c) => Math.hypot(it.x - c.fire.x, it.z - c.fire.z) < c.radius + 4))

const off = buildLayout(false)
const on = buildLayout(true)

test("with fishing off, the camps are main's: a tip-up beside each hole and no stations", () => {
  // main's layout had 677 colliders (the stations add a bucket each)
  assert.equal(off.colliders.length, 677)
  assert.equal((off.items['fish-stations'] ?? []).length, 0)
  const tips = atCamps(off, 'tipups')
  // the camps' 8, and the lonely hole's that stands within reach of the Long Lake camp
  assert.equal(tips.length, 9)
  for (const [x, z, ry] of TIPUPS) {
    const near = (a: number, b: number) => Math.abs(a - b) < 1e-5
    assert.ok(tips.some((t) => near(t.x, x) && near(t.z, z) && near(t.ry ?? NaN, ry)), `the tip-up at ${x}, ${z} is missing`)
  }
})

test('with fishing on, each camp hole has its station and solid bucket where its tip-up stood', () => {
  assert.equal((on.items['fish-stations'] ?? []).length, 8)
  assert.equal(on.colliders.length, off.colliders.length + 8)
  assert.equal(atCamps(on, 'tipups').length, 1)
  // nothing else moves, bar a trapped-bubble decal a seat's keep-out turns away
  for (const fam of Object.keys(off.items)) {
    if (fam === 'tipups' || fam === 'bubbles') continue
    assert.deepEqual(on.items[fam], off.items[fam], fam)
  }
  for (const k of ['smoke', 'marks', 'labels', 'tracks'] as const) assert.deepEqual(on[k], off[k], k)
})

test("the app's call, buildLayout() with no argument, follows the switch: off here, as in production", () => {
  // the test loader's import.meta.env is empty, as a production build's is while lake isn't in VITE_FEATURES: a default
  // that ignored the switch would ship the stations and pass every test above
  assert.equal(featureOn('lake'), false)
  assert.deepEqual(buildLayout(), off)
})
