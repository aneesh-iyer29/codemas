/**
 * The ride's own module (src/features/sled/SledActivity.tsx), driven the way the framework drives it, with a stand-in
 * ctx: the run's paused sheet tells the HUD when it is up and down (so a focused sled button leaves Enter to the
 * sheet's Resume: hudKeys.ts), and the arrival toast says what the door on the porch does, across noon too (review of
 * review-fixes: a rider who had arrived earlier that day, finishing in the last seconds before noon, read "ride the red
 * sled again to open the door" in front of a door the latch kept open), and when noon passes between the push-off and
 * the finish, "best today" is the new day's (review of review-fixes-2: it was the day before's). Dev starts part way
 * down (`at`), so no white fade is needed; the scene and the HUD load with the module but nothing renders.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import mod, { sledState } from '../../src/features/sled/SledActivity'
import { door } from '../../src/features/sled/door'
import { dayKey, hudView, loadDay, today } from '../../src/features/sled/state'
import { kernel } from '../../src/activity'
import { setNow } from '../../src/lib/clock'
import { releaseAt } from '../../src/lib/config'
import { useGame } from '../../src/lib/store'
import { FINISH_S } from '../../src/world/sectors/mill/run'

// a window for the run's blur listener, installed after the imports (src/lib/progress.ts takes a window to mean a page)
type L = () => void
const listeners = new Map<string, Set<L>>()
;(globalThis as unknown as { window: unknown }).window = {
  addEventListener: (t: string, f: L) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
  removeEventListener: (t: string, f: L) => void listeners.get(t)?.delete(f),
}
const fire = (t: string) => [...(listeners.get(t) ?? [])].forEach((f) => f())

const huds: Record<string, unknown>[] = []
const ctx = {
  params: {} as Record<string, unknown>,
  paused: false,
  setHud: (h: Record<string, unknown>) => void huds.push(h),
  teleport: () => {},
  transition: () => Promise.resolve(),
  end: () => {},
}
const C = ctx as never
const idle = {
  moveX: 0, moveY: 0, lookDX: 0, lookDY: 0, zoom: 0, primary: false, primaryPressed: false, secondary: false,
  secondaryPressed: false, boost: false, brake: false, crouch: false, cyclePressed: false, confirmPressed: false,
  buttons: {}, pressed: {}, tap: null, touch: false, pointerLocked: false, pos: new THREE.Vector3(),
  quat: new THREE.Quaternion(), fov: 60, near: 0.1, fogScale: 1,
}
const frame = (over: Partial<typeof idle> = {}) => mod.update!(C, 1 / 60, { ...idle, ...over } as never)
const lastPaused = () => [...huds].reverse().find((h) => 'paused' in h)?.paused

test("the run's paused sheet tells the HUD it is up and down: Esc, the window's blur, Enter, Resume, the end", () => {
  ctx.params = { at: 40 }
  mod.enter(C)
  assert.equal(sledState().phase, 'ready')
  assert.equal(hudView().sheet, false)
  // the first Esc raises it
  assert.equal(mod.requestExit!(C), false)
  assert.equal(hudView().sheet, true)
  assert.ok(lastPaused())
  // Enter on it: the run's own Resume
  frame({ confirmPressed: true })
  assert.equal(hudView().sheet, false)
  assert.equal(lastPaused(), null)
  // the window losing focus raises it; the sheet's Resume button (pause(false)) takes it down
  fire('blur')
  assert.equal(hudView().sheet, true)
  mod.pause!(true)
  mod.pause!(false)
  assert.equal(hudView().sheet, false)
  // up again, and the run ends: down with it
  mod.requestExit!(C)
  assert.equal(hudView().sheet, true)
  mod.exit!('button')
  assert.equal(hudView().sheet, false)
  assert.equal(listeners.get('blur')?.size ?? 0, 0, 'the blur listener goes with the run')
  // a run entered again with its sheet still up (no exit between) starts with it down: pushing off works at once
  mod.enter(C)
  mod.requestExit!(C)
  assert.equal(hudView().sheet, true)
  mod.enter(C)
  assert.equal(hudView().sheet, false)
  frame({ primaryPressed: true })
  assert.equal(sledState().phase, 'riding')
  mod.exit!('button')
})

/** A ride from 1 m above the finish line at `when`, and the hand-back on the porch at `back`, the door as given. */
function rideDown(when: number, back: number, doorShut: boolean): { title: string; body?: string } {
  const toasts: { title: string; body?: string }[] = []
  const was = useGame.getState().toast
  useGame.setState({ toast: (t: { title: string; body?: string }) => void toasts.push(t) } as never)
  try {
    setNow(new Date(when))
    ctx.params = { at: FINISH_S - 1, v: 12 }
    mod.enter(C)
    for (let i = 0; i < 120 && !sledState().finished; i++) frame()
    assert.ok(sledState().finished, 'over the line')
    setNow(new Date(back))
    Object.assign(door, { mounted: true, force: null, shut: doorShut })
    mod.exit!('button')
  } finally {
    useGame.setState({ toast: was } as never)
  }
  assert.equal(toasts.length, 1)
  return toasts[0]
}

test('the arrival toast says what the door on the porch does, before noon and across it', () => {
  const n = 4
  const wasDoor = { ...door }
  try {
    const noon = releaseAt(n + 1).getTime()
    // no arrival earlier that day, so the door was shut through the ride; noon passed on the glide
    let t = rideDown(noon - 20_000, noon + 5_000, true)
    assert.equal(t.title, 'A new day began on your way down')
    assert.match(t.body ?? '', /^Ride the red sled again to open the door for today\. Down in \d:\d\d\.\d\.$/)
    // they had arrived earlier that day, so the door stood open through the ride, and stays open with them on the porch
    t = rideDown(noon - 20_000, noon + 5_000, false)
    assert.equal(t.title, 'The door is open')
    assert.match(t.body ?? '', /^Down in \d:\d\d\.\d\.$/, 'the time alone: "best today" would be the day before\'s')
    // the same day: open by the run's own arrival (its record lands a moment later), with the day's best
    t = rideDown(noon - 3_600_000, noon - 3_590_000, true)
    assert.equal(today(), n)
    assert.equal(t.title, 'The door is open')
    assert.match(t.body ?? '', /^Down in \d:\d\d\.\d(, your best today\.|\. Your best today is \d:\d\d\.\d\.)$/)
  } finally {
    Object.assign(door, wasDoor)
    setNow(new Date())
  }
})

test('noon passing between the push-off and the finish: "best today" is the new day\'s, not the day before\'s', () => {
  const n = 7
  const noon = releaseAt(n + 1).getTime()
  const wasDoor = { ...door }
  const toasts: { title: string; body?: string }[] = []
  const was = useGame.getState().toast
  useGame.setState({ toast: (t: { title: string; body?: string }) => void toasts.push(t) } as never)
  try {
    // Day 7's best is 0:01.0, faster than this ride's few seconds; Day 8 has no record yet
    kernel.kv.write(dayKey(n), { best: 1000, bestAny: 1000, runs: 1, arrived: true })
    kernel.kv.write(dayKey(n + 1), undefined)
    setNow(new Date(noon - 1000))
    ctx.params = { at: FINISH_S - 30, v: 12 }
    mod.enter(C)
    assert.equal(today(), n)
    assert.equal(loadDay().best, 1000)
    // noon passes on the way down
    setNow(new Date(noon + 1000))
    for (let i = 0; i < 600 && !sledState().finished; i++) frame()
    assert.ok(sledState().finished, 'over the line')
    assert.ok(sledState().finishMs > 1000, `the ride took ${sledState().finishMs} ms`)
    setNow(new Date(noon + 9000))
    Object.assign(door, { mounted: true, force: null, shut: true })
    mod.exit!('button')
  } finally {
    useGame.setState({ toast: was } as never)
    Object.assign(door, wasDoor)
    setNow(new Date())
  }
  assert.equal(toasts.length, 1)
  assert.equal(toasts[0].title, 'The door is open')
  assert.match(toasts[0].body ?? '', /^Down in \d:\d\d\.\d, your best today\.$/, toasts[0].body)
})
