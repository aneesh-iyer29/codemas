/**
 * The pillar line's extras (build-castle.md P1): the climb watch World.tsx runs every frame (src/features/castle/
 * climb.ts) and the sparkles it shows (sparkle.ts). Standing on a top, landing on one, the peak moment's 30 s gap,
 * and the frost hint's ends; the sparkle pool's twinkles, swirls and path, and their budget.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { inSlot } from '../../src/features/castle/landing.ts'
import { type ClimbEvents, ClimbWatch, hintEnds, onPillar, PEAK, PEAK_GAP } from '../../src/features/castle/climb.ts'
import { Extras } from '../../src/features/castle/extras.ts'
import { castleToWorld } from '../../src/features/castle/place.ts'
import { PATH_DOTS, SPARKLE_POOL, Sparkles } from '../../src/features/castle/sparkle.ts'
import { worldNow } from '../../src/lib/worldTime.ts'
import { castleToPile, HALL, pillarCol, PILLARS, type V3 } from '../../src/world/sectors/castle/hall.ts'

// the reduced-motion query, switchable here (node --test runs each file in its own process)
const motion = { matches: false }
;(globalThis as { matchMedia?: unknown }).matchMedia = () => motion

const top = (i: number): V3 => [PILLARS[i].x, pillarCol(i).top + 0.05, PILLARS[i].z]

test('standing on a top: each pillar by its own, not its rim\'s fall or the floor between', () => {
  PILLARS.forEach((_, i) => assert.equal(onPillar(top(i)), i))
  const p = PILLARS[2]
  assert.equal(onPillar([p.x + pillarCol(2).r + 0.35, pillarCol(2).top + 0.05, p.z]), 2, 'riding the rim')
  assert.equal(onPillar([p.x + 1.5, pillarCol(2).top, p.z]), -1, 'past the rim')
  assert.equal(onPillar([p.x + 1.65, pillarCol(2).top, p.z]), -1, 'between two tops')
  assert.equal(onPillar([p.x, 0.05, p.z + 2]), -1, 'the floor')
  assert.equal(onPillar([p.x, pillarCol(2).top - 1, p.z]), -1, 'a top lower down')
})

test('a landing on each top chimes once; the peak fires on reaching P6, then not again for 30 s', () => {
  const w = new ClimbWatch()
  const ev: ClimbEvents = { on: -1, landed: -1, peak: false }
  const landed: number[] = [], peaks: number[] = []
  let t = 0
  const frame = (f: V3, g: boolean) => {
    w.step(f, g, t, ev)
    if (ev.landed >= 0) landed.push(ev.landed)
    if (ev.peak) peaks.push(t)
    t += 1 / 60
  }
  // on the floor, then hop up the line: half a second in the air, a second on each top
  for (let k = 0; k < 30; k++) frame([PILLARS[0].x - 3, 0.05, PILLARS[0].z], true)
  for (let i = 0; i < PILLARS.length; i++) {
    for (let k = 0; k < 30; k++) frame([PILLARS[i].x - 1.6, pillarCol(i).top + 1, PILLARS[i].z], false)
    for (let k = 0; k < 60; k++) frame(top(i), true)
  }
  assert.deepEqual(landed, PILLARS.map((_, i) => i))
  assert.equal(peaks.length, 1)
  // a hop on P6 at once: chimes, no peak; after the gap: the peak again
  for (let k = 0; k < 30; k++) frame([PILLARS[PEAK].x, pillarCol(PEAK).top + 1, PILLARS[PEAK].z], false)
  for (let k = 0; k < 60; k++) frame(top(PEAK), true)
  assert.equal(peaks.length, 1)
  t += PEAK_GAP
  for (let k = 0; k < 30; k++) frame([PILLARS[PEAK].x, pillarCol(PEAK).top + 1, PILLARS[PEAK].z], false)
  for (let k = 0; k < 60; k++) frame(top(PEAK), true)
  assert.equal(peaks.length, 2)
  assert.deepEqual(landed.slice(-2), [PEAK, PEAK])
})

test('the frost hint runs from each top to the next, and from P6 into the hole', () => {
  const a: V3 = [0, 0, 0], b: V3 = [0, 0, 0]
  for (let i = 0; i < PEAK; i++) {
    hintEnds(i, a, b)
    assert.equal(onPillar([a[0], a[1] - 0.2, a[2]]), i)
    assert.equal(onPillar([b[0], b[1] - 0.2, b[2]]), i + 1)
  }
  hintEnds(PEAK, a, b)
  assert.equal(onPillar([a[0], a[1] - 0.2, a[2]]), PEAK)
  assert.ok(inSlot(castleToPile(b[0], b[1], b[2], [0, 0, 0])), `the hint ends in the slot: ${b}`)
})

/** A repeatable random. */
function lcg(seed = 11) {
  let x = seed
  return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296)
}

test('the sparkles: twinkles and swirls run out, the path fades in and out, all in one small draw', () => {
  const sp = new Sparkles(new THREE.MeshBasicMaterial(), lcg())
  const tris = sp.mesh.geometry.getAttribute('position').count / 3
  assert.ok(tris * (SPARKLE_POOL + PATH_DOTS) <= 1000, `${tris * (SPARKLE_POOL + PATH_DOTS)} triangles`)
  assert.equal(sp.live, 0)
  assert.equal(sp.mesh.visible, false, 'hidden between uses: no draw')
  sp.twinkle(0, 5, 0)
  sp.swirl(3, 5, 0)
  sp.step(1 / 60)
  assert.equal(sp.live, 10 + 36)
  assert.equal(sp.mesh.visible, true)
  let t = 0
  while (sp.live > 0 && t < 4) {
    sp.step(1 / 60)
    t += 1 / 60
  }
  assert.equal(sp.live, 0, `still ${sp.live} at ${t}`)
  assert.equal(sp.mesh.visible, false)
  assert.ok(t <= 1.9, `ran ${t.toFixed(2)} s`)
  // reduced motion: fewer
  sp.twinkle(0, 5, 0, { reduced: true })
  sp.swirl(3, 5, 0, { reduced: true })
  sp.step(1 / 60)
  assert.equal(sp.live, 4 + 12)
  for (let k = 0; k < 240; k++) sp.step(1 / 60)
  // the path: in over 0.4 s, all its dots drawn (a hop's 3.4 m: 13; the 7.4 m into the hole: the most), out over 0.3 s
  sp.path(new THREE.Vector3(0, 5, 0), new THREE.Vector3(6.2, 0.9, 0.65))
  assert.equal(sp.pathDots, PATH_DOTS)
  sp.path(new THREE.Vector3(0, 5, 0), new THREE.Vector3(3.3, 6, 0))
  assert.equal(sp.pathDots, 13)
  for (let k = 0; k < 30; k++) sp.step(1 / 60)
  assert.equal(sp.pathShown, 1)
  assert.equal(sp.live, 13)
  sp.path(null)
  for (let k = 0; k < 24; k++) sp.step(1 / 60)
  assert.equal(sp.pathShown, 0)
  assert.equal(sp.live, 0)
  // a full pool gives way to new flakes rather than refusing them
  for (let k = 0; k < 6; k++) sp.swirl(0, 5, 0)
  sp.step(1 / 60)
  assert.equal(sp.live, SPARKLE_POOL)
})

test('the glue: a chime per top and one peak; others\' peaks once each, fresh and near only; no hint under reduced motion', () => {
  type Fake = { id: string; pos: THREE.Vector3; fx: { k: string; t0: number } | null }
  const fakes: Fake[] = []
  const each = (cb: (id: string, pose: never, r: never) => void) => {
    for (const f of fakes) cb(f.id, { pos: f.pos } as never, { state: { fx: f.fx }, pos: f.pos } as never)
  }
  const x = new Extras(each, new THREE.MeshBasicMaterial())
  const eye = new THREE.Vector3()
  // the feet over pillar i's top (castle-local, over the hall floor), and player.pos to match
  const at = (i: number, air: boolean): V3 => {
    const f: V3 = [PILLARS[i].x, pillarCol(i).top + 0.05 + (air ? 1 : 0), PILLARS[i].z]
    castleToWorld(f[0], f[1] + HALL.F, f[2], eye)
    eye.y += 1.6
    return f
  }
  const dt = 1 / 60
  for (let i = 0; i < PILLARS.length; i++) {
    for (let k = 0; k < 20; k++) x.step(dt, at(i, true), false, eye)
    for (let k = 0; k < 40; k++) x.step(dt, at(i, false), true, eye)
    assert.equal(x.sparkles.pathShown, 1, `the hint shows on P${i + 1}`)
  }
  assert.deepEqual(x.counts, { chimes: 6, peaks: 1, others: 0 })
  // another player on P6: their peak swirls once, however many packets carry it, and their next one again
  const p6 = castleToWorld(PILLARS[PEAK].x, pillarCol(PEAK).top + 0.05 + HALL.F + 1.6, PILLARS[PEAK].z, new THREE.Vector3())
  fakes.push({ id: 'bot:a', pos: p6, fx: { k: 'peak', t0: worldNow() } })
  for (let k = 0; k < 30; k++) x.step(dt, at(PEAK, false), true, eye)
  assert.equal(x.counts.others, 1)
  fakes[0].fx = { k: 'peak', t0: worldNow() + 1 }
  x.step(dt, at(PEAK, false), true, eye)
  assert.equal(x.counts.others, 2)
  // not: an old packet, one far off, another feature's fx
  fakes.push({ id: 'bot:b', pos: p6, fx: { k: 'peak', t0: worldNow() - 10_000 } })
  fakes.push({ id: 'bot:c', pos: p6.clone().add(new THREE.Vector3(500, 0, 0)), fx: { k: 'peak', t0: worldNow() } })
  fakes.push({ id: 'bot:d', pos: p6, fx: { k: 'wave', t0: worldNow() } })
  for (let k = 0; k < 10; k++) x.step(dt, at(PEAK, false), true, eye)
  assert.equal(x.counts.others, 2)
  // out of range: the hint goes and others aren't watched; back in range, a peak still fresh shows
  fakes[0].fx = { k: 'peak', t0: worldNow() + 2 }
  for (let k = 0; k < 30; k++) x.step(dt, null, false, eye)
  assert.equal(x.sparkles.pathShown, 0)
  assert.equal(x.counts.others, 2)
  // reduced motion: a landing still chimes and sparkles (fewer), the hint stays off
  motion.matches = true
  for (let k = 0; k < 20; k++) x.step(dt, at(2, true), false, eye)
  for (let k = 0; k < 40; k++) x.step(dt, at(2, false), true, eye)
  assert.equal(x.counts.chimes, 7)
  assert.equal(x.counts.others, 3)
  assert.equal(x.sparkles.pathShown, 0)
  motion.matches = false
  // the dev hold: the sparkles stop where they are, then move again with the next burst
  x.hold = 0.2
  for (let k = 0; k < 20; k++) x.step(dt, at(3, true), false, eye)
  x.step(dt, at(3, false), true, eye)
  for (let k = 0; k < 60; k++) x.step(dt, at(3, false), true, eye)
  const held = x.sparkles.live
  assert.ok(held >= 10, `held ${held}`)
  for (let k = 0; k < 120; k++) x.step(dt, at(3, false), true, eye)
  assert.equal(x.sparkles.live, held, 'still held')
  x.dispose()
})
