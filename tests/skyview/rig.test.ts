/**
 * The aim-and-zoom rig (skyview.md §3.1, §3.4): fov(z), the eight winds, the zoom text, clamping to the window, the
 * eased view converging on its target, a glide landing exactly where it was sent (a nudge of look moves its end, more
 * look or any zoom takes over), and a zoom that isn't a positive number keeping the current one.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEG, GLIDE_SLOP, easeRig, fovForZoom, glideRig, heading, makeRig, rigZoom, setRig, steerRig, zoomText, type RigLimits } from '../../src/features/skyview/rig.ts'
import type { ActivityInput } from '../../src/activity/types.ts'

const LIM: RigLimits = { centre: -Math.PI / 2, yawLimit: 100 * DEG, pitchMin: -25 * DEG, pitchMax: 35 * DEG, zMin: 1, zMax: 6, aimTau: 0.07, zoomTau: 0.12 }

const input = (patch: Partial<ActivityInput> = {}): ActivityInput => ({
  moveX: 0, moveY: 0, lookDX: 0, lookDY: 0, zoom: 0,
  primary: false, primaryPressed: false, secondary: false, secondaryPressed: false,
  boost: false, brake: false, crouch: false, cyclePressed: false, confirmPressed: false,
  buttons: {}, pressed: {}, tap: null, touch: false, pointerLocked: true,
  ...patch,
})

test('fov(z) = 2 atan(tan 36° / z)', () => {
  assert.ok(Math.abs(fovForZoom(1) - 72) < 1e-9)
  assert.ok(Math.abs(fovForZoom(2.5) - 32.4) < 0.05)
  assert.ok(Math.abs(fovForZoom(6) - 13.8) < 0.1)
})

test('headings use eight winds from the camera bearing', () => {
  assert.equal(heading(0), 'north')
  assert.equal(heading(-Math.PI / 2), 'east')
  assert.equal(heading(Math.PI / 2), 'west')
  assert.equal(heading(Math.PI), 'south')
  assert.equal(heading(-Math.PI / 4), 'north-east')
  assert.equal(heading(Math.PI / 4), 'north-west')
  assert.equal(heading(-3 * Math.PI / 4), 'south-east')
})

test('zoom text drops a trailing .0', () => {
  assert.equal(zoomText(2.2), '2.2×')
  assert.equal(zoomText(6), '6×')
  assert.equal(zoomText(1.04), '1×')
})

test('steering clamps yaw, pitch and zoom to the window', () => {
  const r = makeRig(LIM)
  setRig(r, 0, 0, 2)
  steerRig(r, input({ lookDX: -10, lookDY: 10, zoom: 10 }), 1 / 60)
  assert.ok(Math.abs(r.ty - LIM.yawLimit) < 1e-9)
  assert.ok(Math.abs(r.tp - LIM.pitchMin) < 1e-9)
  assert.ok(Math.abs(Math.exp(r.tz) - 6) < 1e-9)
  steerRig(r, input({ zoom: -20 }), 1 / 60)
  assert.ok(Math.abs(Math.exp(r.tz) - 1) < 1e-9)
})

test('mouse right turns right; a touch drag drags the world with the finger', () => {
  const r = makeRig(LIM)
  setRig(r, 0, 0, 1)
  steerRig(r, input({ lookDX: 0.1 }), 1 / 60)
  assert.ok(r.ty < 0, 'mouse right lowers the camera yaw (turns right)')
  setRig(r, 0, 0, 1)
  steerRig(r, input({ lookDX: 0.1, touch: true }), 1 / 60)
  assert.ok(r.ty > 0, 'a drag to the right turns the view left')
})

test('the view eases onto its target', () => {
  const r = makeRig(LIM)
  setRig(r, 0, 0, 1)
  r.ty = 0.5
  r.tz = Math.log(4)
  for (let i = 0; i < 120; i++) easeRig(r, 1 / 60)
  assert.ok(Math.abs(r.y - 0.5) < 1e-4)
  assert.ok(Math.abs(rigZoom(r) - 4) < 1e-3)
})

test('a glide lands exactly where it was sent', () => {
  const r = makeRig(LIM)
  setRig(r, 0, 0, 2)
  glideRig(r, 0.3, 0.05, 5, 0.7)
  for (let i = 0; i < 60; i++) easeRig(r, 1 / 60)
  assert.equal(r.glide, null)
  assert.ok(Math.abs(r.y - 0.3) < 1e-9 && Math.abs(r.p - 0.05) < 1e-9 && Math.abs(rigZoom(r) - 5) < 1e-9)
})

test('a pixel of look moves a glide\'s end; look past 0.5° or any zoom takes over', () => {
  const r = makeRig(LIM)
  setRig(r, 0, 0, 5)
  // the click's own frame, or a hand resting on the mouse: the glide carries on to a slightly moved end
  glideRig(r, -0.3, 0, 2, 0.7)
  steerRig(r, input({ lookDX: 0.002, lookDY: 0.001 }), 1 / 60)
  easeRig(r, 0.1)
  steerRig(r, input({ lookDX: 0.001 }), 1 / 60)
  assert.notEqual(r.glide, null)
  const end = r.glide!.to[0]
  assert.ok(end < -0.3 && end > -0.3 - GLIDE_SLOP, `mouse right turns the end right a little: ${end}`)
  for (let i = 0; i < 60; i++) easeRig(r, 1 / 60)
  assert.equal(r.glide, null)
  assert.ok(Math.abs(r.y - end) < 1e-9 && Math.abs(rigZoom(r) - 2) < 1e-9)
  // a deliberate turn: once the look adds up past 0.5°, the player has the view where it is
  glideRig(r, 0.3, 0, 5, 0.7)
  easeRig(r, 0.1)
  let frames = 0
  while (r.glide && frames < 100) {
    steerRig(r, input({ lookDX: 0.004 }), 1 / 60)
    frames++
  }
  assert.equal(r.glide, null)
  assert.ok(frames > 1, 'not on the first small step')
  // the wheel or a pinch takes over at once
  glideRig(r, 0, 0, 5, 0.7)
  easeRig(r, 0.1)
  steerRig(r, input({ zoom: 0.01 }), 1 / 60)
  assert.equal(r.glide, null)
})

test('a zoom that isn\'t a positive number keeps the current one', () => {
  const r = makeRig(LIM)
  setRig(r, 0, 0, 2.5)
  setRig(r, 0.1, 0, -1)
  assert.ok(Math.abs(rigZoom(r) - 2.5) < 1e-9 && Math.abs(r.y - 0.1) < 1e-9)
  setRig(r, 0, 0, NaN)
  assert.ok(Math.abs(rigZoom(r) - 2.5) < 1e-9)
  glideRig(r, 0, 0, 0, 0.7)
  for (let i = 0; i < 60; i++) easeRig(r, 1 / 60)
  assert.ok(Number.isFinite(r.z) && Math.abs(rigZoom(r) - 2.5) < 1e-9)
})
