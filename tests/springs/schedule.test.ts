/**
 * The Great Geyser's schedule (src/world/sectors/springs/schedule.ts, springs.md §3.2): worked out from world seconds
 * alone, so every client agrees; phases, launch strengths and tells at the table's times; and a column that never jumps.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blankGeyserState, GEYSER, geyserState, geyserT } from '../../src/world/sectors/springs/schedule'

const S = blankGeyserState()
const at = (T: number) => ({ ...geyserState(T, S) })

test('T is world seconds mod 24, negative times included', () => {
  assert.equal(geyserT(0), 0)
  assert.equal(geyserT(5.5), 5.5)
  assert.equal(geyserT(24 * 51_337 + 5.5), 5.5)
  assert.equal(geyserT(-1), 23)
  assert.ok(Math.abs(geyserT(-24 * 3 - 0.25) - 23.75) < 1e-9)
  // whole cycles apart, two clients see the same eruption
  const a = at(geyserT(1_000_003.7)), b = at(geyserT(1_000_003.7 + 24 * 400))
  assert.deepEqual(a, b)
})

test('phases and launch strengths follow the table', () => {
  const rows: [number, string, number][] = [
    [0.3, 'burst', 1],
    [1.0, 'full', 1],
    [1.49, 'full', 1],
    [1.5, 'full', 0.85],
    [5.9, 'full', 0.85],
    [6.1, 'decline', 0],
    [12, 'rest', 0],
    [20, 'build', 0],
    [23.99, 'build', 0],
  ]
  for (const [T, phase, launch] of rows) {
    const s = at(T)
    assert.equal(s.phase, phase, `phase at ${T}`)
    assert.equal(s.launch, launch, `launch at ${T}`)
    assert.ok(Math.abs(s.untilBurst - (24 - T)) < 1e-9)
  }
})

test('the column: full through the push, flutters within 4%, burbles at rest', () => {
  assert.ok(at(0).h <= 0.05)
  assert.ok(Math.abs(at(0.6).h - 1) < 1e-6)
  for (let T = 0.6; T < 6; T += 0.01) {
    const h = at(T).h
    assert.ok(h >= 0.96 - 1e-9 && h <= 1.04 + 1e-9, `h ${h} at ${T}`)
  }
  for (let T = 9; T < 18; T += 0.05) {
    const h = at(T).h
    assert.ok(h >= 0.03 - 1e-9 && h <= 0.05 + 1e-9, `rest h ${h} at ${T}`)
  }
  assert.ok(at(9).h <= 0.05)
})

test('the build: pre-splashes, the dome, the glow, the steam and the rumble', () => {
  for (const [t, height] of GEYSER.splashes) {
    const peak = at(t + GEYSER.splashFor / 2)
    assert.ok(Math.abs(peak.splash - height) < 1e-6, `splash at ${t}`)
    assert.ok(Math.abs(peak.h - height / GEYSER.column) < 1e-6)
    assert.equal(at(t - 0.01).splash, 0)
  }
  assert.equal(at(18).dome, 0)
  assert.ok(Math.abs(at(23.6).dome - 0.25) < 1e-9)
  assert.ok(Math.abs(at(23.9).dome - 0.25) < 1e-9)
  assert.ok(at(0.3).dome < 1e-9, 'the dome breaks in the burst')
  assert.ok(at(23.999).glow > 0.99 && Math.abs(at(0).glow - 1) < 1e-9 && at(1.5).glow === 0)
  assert.equal(at(12).steam, 1)
  assert.ok(Math.abs(at(20).steam - 1.5) < 1e-9)
  assert.equal(at(20.9).rumble, 0)
  assert.equal(at(21.6).rumble, 1)
})

test('nothing jumps: the column and the tells move smoothly round the whole cycle, the wrap included', () => {
  let prev = at(23.999)
  for (let T = 0; T < 24; T += 0.001) {
    const s = at(T)
    assert.ok(Math.abs(s.h - prev.h) < 0.01, `h jumps at ${T.toFixed(3)}: ${prev.h} → ${s.h}`)
    assert.ok(Math.abs(s.dome - prev.dome) < 0.01, `dome jumps at ${T.toFixed(3)}`)
    assert.ok(Math.abs(s.glow - prev.glow) < 0.01, `glow jumps at ${T.toFixed(3)}`)
    assert.ok(Math.abs(s.steam - prev.steam) < 0.01, `steam jumps at ${T.toFixed(3)}`)
    prev = s
  }
})
