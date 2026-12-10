/**
 * The stargazing timeline and the shared shooting-star schedule (skyview.md §3.6–§3.7): the skip mapping reaches the
 * end in 0.4 s and never runs backwards, the caption rises, holds and fades on time, unnamed groups fall back to the
 * default window, the meteor schedule is the same for everyone (a pure function of the slot), and the wink comes after
 * the caption, then has a chance every 40 s, closing and opening over 280 ms.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CAPTION, METEOR_SLOT_S, QUICK, REVEAL, SKIP_S, WINK, captionState, effectiveTime, groupWindow, makeMeteorPath, meteorAt, meteorPath, pathInto, skyDir, slotMeteor, winkCurve, winkSlot, type Dir } from '../../src/features/skyview/reveal.ts'

test('without a skip the timeline is the clock', () => {
  for (const t of [0, 1.5, 7, 11, 30]) assert.equal(effectiveTime(t, REVEAL, null), t)
})

test('a skip reaches the end within 0.4 s, eased and never backwards', () => {
  const skipAt = 3
  assert.equal(effectiveTime(skipAt, REVEAL, skipAt), skipAt)
  assert.ok(effectiveTime(skipAt + SKIP_S, REVEAL, skipAt) >= REVEAL.end)
  let prev = -Infinity
  for (let t = 0; t < 8; t += 0.01) {
    const e = effectiveTime(t, REVEAL, skipAt)
    assert.ok(e >= prev - 1e-9, `backwards at ${t}`)
    prev = e
  }
  // a skip after the end changes nothing
  assert.equal(effectiveTime(15, REVEAL, 12), 15)
})

test('the caption rises over 0.8 s, holds 6 s and fades over 0.6 s', () => {
  const c0 = REVEAL.caption!
  assert.equal(captionState(REVEAL, c0 - 0.01, false), null)
  const rising = captionState(REVEAL, c0 + 0.4, false)
  assert.ok(rising && rising.opacity > 0 && rising.opacity < 1 && rising.rise < 1)
  assert.deepEqual(captionState(REVEAL, c0 + 3, false), { opacity: 1, rise: 1 })
  const fading = captionState(REVEAL, c0 + CAPTION.rise + CAPTION.hold + 0.3, false)
  assert.ok(fading && fading.opacity < 1)
  assert.equal(captionState(REVEAL, c0 + CAPTION.rise + CAPTION.hold + CAPTION.fade + 0.01, false), null)
  // reduced motion: it fades without rising
  assert.equal(captionState(REVEAL, c0 + 0.2, true)?.rise, 1)
  // the quick reveal has none
  assert.equal(captionState(QUICK, 5, false), null)
})

test('line groups draw inside the reveal, and an unknown group uses the default window', () => {
  for (const w of Object.values(REVEAL.groups)) {
    assert.ok(w[0] >= 7 && w[1] <= REVEAL.end && w[0] < w[1])
  }
  assert.deepEqual(groupWindow(REVEAL, 'ears'), REVEAL.groupDefault)
  assert.deepEqual(groupWindow(QUICK, 'jaw'), QUICK.groupDefault)
  assert.equal(QUICK.end, 3)
})

test('the meteor schedule is deterministic, about 35% of slots, and in range', () => {
  let n = 0
  const N = 20000
  for (let k = 0; k < N; k++) {
    const m = slotMeteor(k)
    assert.deepEqual(m, slotMeteor(k))
    if (!m) continue
    n++
    assert.ok(m.start >= k * METEOR_SLOT_S && m.start <= k * METEOR_SLOT_S + 10)
    assert.ok(m.el >= (35 * Math.PI) / 180 - 1e-9 && m.el <= (75 * Math.PI) / 180 + 1e-9)
    assert.ok(m.dur >= 0.6 && m.dur <= 0.9)
  }
  const rate = n / N
  assert.ok(rate > 0.32 && rate < 0.38, `rate ${rate}`)
})

const angle = (a: Dir, b: Dir) => Math.acos(Math.min(1, Math.max(-1, a.x * b.x + a.y * b.y + a.z * b.z)))
const len = (a: Dir) => Math.hypot(a.x, a.y, a.z)
/** The same direction (acos near 0 is only good to about 1e-8, so compare the vectors). */
const same = (a: Dir, b: Dir) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-9
const DEG = Math.PI / 180

test('a slot meteor flies its length from its start, down the sky', () => {
  let checked = 0
  for (let k = 1000; k < 1400; k++) {
    const m = slotMeteor(k)
    if (!m) continue
    const path = meteorPath(m, makeMeteorPath())
    assert.ok(same(path.from, skyDir(m.az, m.el, { x: 0, y: 0, z: 0 })))
    assert.ok(Math.abs(angle(path.from, path.to) - m.len) < 1e-9, `k ${k}`)
    assert.ok(Math.abs(len(path.to) - 1) < 1e-9)
    // within 70° of straight down, so it always ends lower than it starts
    assert.ok(path.to.y < path.from.y, `k ${k}`)
    checked++
  }
  assert.ok(checked > 100)
})

test('a meteor is dark outside its flight; its head leads and its tail trails', () => {
  const path = meteorPath({ start: 100, az: 90 * DEG, el: 50 * DEG, heading: 20 * DEG, len: 12 * DEG, dur: 0.8 }, makeMeteorPath())
  const head = { x: 9, y: 9, z: 9 }
  const tail = { x: 9, y: 9, z: 9 }
  assert.equal(meteorAt(path, 99.9, head, tail), 0)
  assert.equal(meteorAt(path, 100, head, tail), 0)
  assert.equal(meteorAt(path, 100 + 0.8 * 1.25, head, tail), 0)
  assert.deepEqual(head, { x: 9, y: 9, z: 9 }, 'nothing written while dark')
  // halfway: full brightness, the head halfway along, the tail 0.45 of the flight behind it
  assert.equal(meteorAt(path, 100.4, head, tail), 1)
  assert.ok(Math.abs(angle(path.from, head) - 6 * DEG) < 1e-6)
  assert.ok(Math.abs(angle(path.from, tail) - 0.05 * 12 * DEG) < 1e-6)
  // past the end the head rests at the end while the trail fades and shortens
  const i = meteorAt(path, 100 + 0.8 * 1.1, head, tail)
  assert.ok(i > 0 && i < 1)
  assert.ok(angle(head, path.to) < 1e-6)
  assert.ok(angle(tail, path.to) < 12 * DEG * 0.4)
})

test('the scripted meteor is in the first reveal only, and arrives at its end from the side asked for', () => {
  assert.deepEqual(REVEAL.meteor, [6.5, 7.3])
  assert.equal(QUICK.meteor, null)
  // the crown, due east at 68°; in from up the sky (its local up) and the left (north, −Z), as NightSky asks
  const end = skyDir(90 * DEG, 68 * DEG, { x: 0, y: 0, z: 0 })
  const up = { x: -Math.sin(68 * DEG), y: Math.cos(68 * DEG), z: 0 }
  const toward = { x: end.x + 0.55 * up.x, y: end.y + 0.55 * up.y, z: end.z - 0.83 }
  const path = pathInto(end, toward, 13 * DEG, 6.5, 0.8, makeMeteorPath())
  assert.ok(same(path.to, end))
  assert.ok(Math.abs(angle(path.from, end) - 13 * DEG) < 1e-6)
  assert.ok(path.from.y > end.y, 'starts higher')
  assert.ok(path.from.z < end.z, 'starts to the north')
  const head = { x: 0, y: 0, z: 0 }
  meteorAt(path, 7.3, head, { x: 0, y: 0, z: 0 })
  assert.ok(same(head, end))
})

test('the wink comes after the caption (or after a quick reveal\'s lines), then has a chance every 40 s', () => {
  assert.ok(REVEAL.caption !== null && REVEAL.wink > REVEAL.caption && REVEAL.wink > REVEAL.end)
  assert.equal(REVEAL.winkOdds, 1)
  assert.ok(QUICK.wink > QUICK.end)
  assert.equal(QUICK.winkOdds, 0.25)
  assert.equal(WINK.chance, 0.25)
  assert.equal(winkSlot(REVEAL, 0), -1)
  assert.equal(winkSlot(REVEAL, 12.49), -1)
  assert.equal(winkSlot(REVEAL, 12.5), 0)
  assert.equal(winkSlot(REVEAL, 52.49), 0)
  assert.equal(winkSlot(REVEAL, 52.5), 1)
  // a jump (a skip, a 'done' shot) lands on the latest chance, not on each one it passed
  assert.equal(winkSlot(REVEAL, 12.5 + 130), 3)
  assert.equal(winkSlot(QUICK, 3.5), 0)
})

test('a wink closes and opens again over 280 ms, eased at both ends', () => {
  assert.equal(WINK.dur, 0.28)
  assert.equal(winkCurve(-0.1), 0)
  assert.equal(winkCurve(0), 0)
  assert.equal(winkCurve(WINK.dur / 2), 1)
  assert.equal(winkCurve(WINK.dur), 0)
  assert.equal(winkCurve(1), 0)
  assert.ok(winkCurve(0.01) < 0.02, 'eased in')
  for (const e of [0.02, 0.05, 0.1, 0.13]) assert.ok(Math.abs(winkCurve(e) - winkCurve(WINK.dur - e)) < 1e-12)
  let last = 0
  for (let e = 0.01; e < 0.14; e += 0.01) {
    assert.ok(winkCurve(e) > last, `closing at ${e}`)
    last = winkCurve(e)
  }
})
