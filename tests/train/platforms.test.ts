/**
 * Platforms (build-central.md "Tests"; FEATURES.md §4.1's spawn lock): the boarding prompt counts you on a platform
 * exactly when you stand on its top, its reach covers the whole platform, and no platform lies in the spawn plaza, so
 * nothing there offers travel while spawn is locked.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import '../../src/world/shape.ts'
import { STOPS } from '../../src/world/rail/timetable.ts'
import { RAIL_TOP, ringLength, trackPoint } from '../../src/world/rail/route.ts'
import { insideSpawnPlaza } from '../../src/lib/spawnLock.ts'
import { PLATFORM_DY, platformAt, platformMid } from '../../src/features/train/rules.ts'

const L = ringLength()
const mod = (a: number, n: number) => ((a % n) + n) % n
const pt = { x: 0, z: 0 }

/** Points over a platform's rectangle (n along × m across), inset by `inset` metres. */
function* over(j: number, n = 24, m = 5, inset = 0.05) {
  const p = STOPS[j].platform
  const len = mod(p.s1 - p.s0, L)
  for (let a = 0; a <= n; a++)
    for (let b = 0; b <= m; b++) {
      const s = p.s0 + inset + ((len - 2 * inset) * a) / n
      const d = p.d0 + inset + ((p.d1 - p.d0 - 2 * inset) * b) / m
      trackPoint(s, d, pt)
      yield { x: pt.x, z: pt.z, s, d }
    }
}

test('standing anywhere on a platform top counts as that platform, and only that one', () => {
  for (let j = 0; j < STOPS.length; j++) {
    const y = STOPS[j].platform.y
    for (const q of over(j)) {
      assert.equal(platformAt(q.x, y, q.z), j, `${STOPS[j].id} at s ${q.s.toFixed(1)}, d ${q.d.toFixed(2)}`)
      assert.equal(platformAt(q.x, y + PLATFORM_DY - 0.02, q.z), j)
      assert.equal(platformAt(q.x, y + 1.2, q.z), -1, 'a footbridge or a roof over it is not the platform')
    }
  }
})

test('every stand spot by a coach door is on its platform', () => {
  for (let j = 0; j < STOPS.length; j++) for (const st of STOPS[j].stands) assert.equal(platformAt(st[0], st[1], st[2]), j, `${STOPS[j].id} stand ${st.join(', ')}`)
})

test('the track beside a platform is not the platform', () => {
  for (let j = 0; j < STOPS.length; j++) {
    const p = STOPS[j].platform
    const len = mod(p.s1 - p.s0, L)
    for (let a = 0; a <= 10; a++) {
      trackPoint(p.s0 + (len * a) / 10, 0, pt)
      // on the rail top and on the bed, 0.54 and 0.95 m below the platform top
      assert.equal(platformAt(pt.x, p.y - 0.95 + RAIL_TOP, pt.z), -1, `${STOPS[j].id}: the rail top`)
      assert.equal(platformAt(pt.x, p.y - 0.95, pt.z), -1, `${STOPS[j].id}: the bed`)
    }
  }
})

test('the prompt reaches every corner of its platform, and its height band holds there', () => {
  for (let j = 0; j < STOPS.length; j++) {
    const m = platformMid(j)
    for (const q of over(j, 4, 1, 0)) assert.ok(Math.hypot(q.x - m.x, q.z - m.z) <= m.r, `${STOPS[j].id}: corner beyond ${m.r.toFixed(1)} m`)
    assert.ok(Math.abs(m.y - STOPS[j].platform.y) < 1e-9)
  }
})

test('no platform lies in the spawn plaza (nothing there offers travel while spawn is locked)', () => {
  for (let j = 0; j < STOPS.length; j++) for (const q of over(j, 12, 2, 0)) assert.ok(!insideSpawnPlaza(q.x, q.z, 20), `${STOPS[j].id} is within 20 m of the plaza`)
})
