/**
 * Your own skier, driven through the activity module (as lift-seat.test drives the lift): its avatar's root sits
 * SNOW_TO_ROOT − rootDrop over the snow under its skis, so in a lean it comes down onto the skis drawn there (gear.ts),
 * the drop remoteGear adds back to find another skier's snow.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import ski from '../../src/features/ski/SkiActivity.ts'
import { rig } from '../../src/features/ski/SkiRig.tsx'
import { rootDrop, SNOW_TO_ROOT } from '../../src/features/ski/gear.ts'
import type { ActivityCtx, ActivityInput, PoseOut } from '../../src/activity/types.ts'
import type { SkiParams } from '../../src/features/ski/entry.ts'
import { useGame } from '../../src/lib/store.ts'

useGame.setState({ profile: { id: 'me' }, modal: null, mode: 'play' } as never)

test("your skier's avatar comes down by rootDrop in a lean, onto the skis drawn under it", () => {
  const ctx = {
    params: { run: 'summit', at: 150, v: 12 },
    setHud: () => {},
    setRing: () => {},
    end: () => {},
    transition: async (t: { mid?: () => unknown }) => {
      await t.mid?.()
    },
  } as unknown as ActivityCtx<SkiParams>
  const idle: ActivityInput = {
    moveX: 0, moveY: 0, lookDX: 0, lookDY: 0, zoom: 0, primary: false, primaryPressed: false, secondary: false,
    secondaryPressed: false, boost: false, brake: false, crouch: false, cyclePressed: false, confirmPressed: false,
    buttons: {}, pressed: {}, tap: null, touch: false, pointerLocked: false,
  }
  const out: PoseOut = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, pose: 'stand', lean: 0, crouch: 0, vel: new THREE.Vector3(), prop: null }
  ski.enter(ctx)
  // a hard right turn for 1.5 s, then a straight tuck
  let leaned = 0, tucked = 0
  for (let t = 0; t < 150; t++) {
    ski.update!(ctx, 1 / 60, { ...idle, moveX: t < 90 ? 1 : 0, moveY: t > 100 ? 1 : 0 })
    ski.pose!(out)
    assert.equal(out.pose, 'ski')
    // the pose is the eye, 1.6 m over the root (as remoteGear reads it)
    const root = out.pos.y - 1.6 - rig.y, want = SNOW_TO_ROOT - rootDrop(out.lean, out.crouch)
    assert.ok(Math.abs(root - want) < 1e-9, `#${t}, lean ${out.lean.toFixed(2)}, crouch ${out.crouch.toFixed(2)}: the root ${root.toFixed(4)} m over the snow, want ${want.toFixed(4)}`)
    if (Math.abs(out.lean) > 0.95) leaned++
    if (out.crouch > 0.8 && Math.abs(out.lean) < 0.1) tucked++
  }
  assert.ok(leaned > 20, `${leaned} frames at a full lean`)
  assert.ok(tucked > 10, `${tucked} frames tucked and straight`)
  assert.ok(rootDrop(1, 0) > 0.05, 'a full lean brings the root down')
  ski.exit!('done')
})
