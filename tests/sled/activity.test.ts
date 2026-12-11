/**
 * The ride's own module (src/features/sled/SledActivity.tsx), driven the way the framework drives it, with a stand-in
 * ctx: the run's paused sheet tells the HUD when it is up and down (so a focused sled button leaves Enter to the
 * sheet's Resume: hudKeys.ts), and the arrival toast says what the door on the porch does, across noon too (review of
 * review-fixes: a rider who had arrived earlier that day, finishing in the last seconds before noon, read "ride the red
 * sled again to open the door" in front of a door the latch kept open), and when noon passes between the push-off and
 * the finish, "best today" is the new day's (review of review-fixes-2: it was the day before's). Against a stand-in
 * server (api.ts, 0004): "Fastest today" asked for as the ride starts, a run token at each push-off, and the arrival
 * with that token, its time (a run from the top only) and the crashes since the last arrival; the arrival only for
 * the player who arrived (none if someone else is signed in when its token comes back), with that player's own
 * crashes (review of the five sled checkpoints). Dev starts part way down (`at`), so no white fade is needed; the scene
 * and the HUD load with the module but nothing renders.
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
    // Day 7's best is 1:39.0, slower than this ride's few seconds; Day 8's is 0:01.5, faster: the toast reads the
    // finish's own day, and only that day's record gives "0:01.5" (the day before's, or a day with no record, gives
    // "your best today": review of corridor-poi-lows)
    kernel.kv.write(dayKey(n), { best: 99000, bestAny: 99000, runs: 1, arrived: true })
    kernel.kv.write(dayKey(n + 1), { best: 1500, bestAny: 1500, runs: 1, arrived: true })
    setNow(new Date(noon - 1000))
    ctx.params = { at: FINISH_S - 30, v: 12 }
    mod.enter(C)
    assert.equal(today(), n)
    assert.equal(loadDay().best, 99000)
    // noon passes on the way down
    setNow(new Date(noon + 1000))
    for (let i = 0; i < 600 && !sledState().finished; i++) frame()
    assert.ok(sledState().finished, 'over the line')
    assert.ok(sledState().finishMs > 1500, `the ride took ${sledState().finishMs} ms`)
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
  assert.match(toasts[0].body ?? '', /^Down in \d:\d\d\.\d\. Your best today is 0:01\.5\.$/, toasts[0].body)
})

test('the server hears after the device: the board as the ride starts, a token at each push-off, the arrival with its time and crashes', async () => {
  type Call = { fn: string; args?: Record<string, unknown> }
  const calls: Call[] = []
  let n = 0
  const tok = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`
  const settle = () => new Promise<void>((r) => setImmediate(r))
  const was = { mode: kernel.mode, rpc: kernel.rpc, userId: kernel.userId, username: kernel.username }
  Object.assign(kernel, {
    mode: 'supabase',
    userId: () => '00000000-0000-4000-8000-0000000000b1',
    username: () => 'Tester1',
    rpc: async (fn: string, args?: Record<string, unknown>) => {
      calls.push({ fn, args })
      if (fn === 'start_sled_run') return tok(++n)
      if (fn === 'sled_board') return [{ username: 'frostbyte', best_ms: 47_900, day: today() }]
      if (fn === 'record_sled_run') return { day: today(), best_ms: args?.p_ms ?? null, runs: 1, timed: args?.p_ms != null, rank: 1 }
      throw new Error('NOT_FOUND')
    },
  })
  const records = () => calls.filter((c) => c.fn === 'record_sled_run')
  try {
    setNow(new Date(releaseAt(5).getTime() + 3_600_000))
    kernel.kv.write(dayKey(5), undefined)
    // a run from the top, the guide bot riding it: the board comes in the entry, a token as the sled moves, the time at the end
    ctx.params = { at: 0, bot: 1 }
    mod.enter(C)
    await settle()
    assert.deepEqual(hudView().board, [{ username: 'frostbyte', best: 47_900 }])
    for (let i = 0; i < 120 && sledState().phase !== 'riding'; i++) frame()
    assert.equal(sledState().phase, 'riding')
    assert.deepEqual(calls.map((c) => c.fn), ['sled_board', 'start_sled_run'])
    for (let i = 0; i < 60 * 90 && !sledState().finished; i++) frame()
    assert.ok(sledState().finished, 'the guide bot reached the bottom')
    assert.ok(sledState().finishMs >= 40_000, `from the top: ${sledState().finishMs} ms, over the server's 40 s floor`)
    await settle()
    assert.deepEqual(records(), [{ fn: 'record_sled_run', args: { p_token: tok(1), p_ms: sledState().finishMs, p_crashes: 0, p_assist: 0 } }])
    assert.equal(loadDay(5).best, sledState().finishMs)
    mod.exit!('button')
    // already moving at the top (a dev start): the guide bot rides it all the way, but there's no time to send
    ctx.params = { at: 0, v: 12, bot: 1 }
    mod.enter(C)
    for (let i = 0; i < 60 * 90 && !sledState().finished; i++) frame()
    assert.ok(sledState().finished, 'the guide bot reached the bottom again')
    await settle()
    assert.deepEqual(records()[1].args, { p_token: tok(2), p_ms: null, p_crashes: 0, p_assist: 0 })
    mod.exit!('button')
    // a crash on one ride, the arrival on the next: the crash goes with it. Both are dev starts part way down and already
    // moving, so neither sends a time; each push-off has its own token
    ctx.params = { at: FINISH_S - 100, v: 12 }
    mod.enter(C)
    for (let i = 0; i < 900 && sledState().phase !== 'crashed'; i++) frame({ moveX: 1 })
    assert.equal(sledState().phase, 'crashed', 'steered off the course')
    mod.exit!('button')
    ctx.params = { at: FINISH_S - 1, v: 12 }
    mod.enter(C)
    for (let i = 0; i < 120 && !sledState().finished; i++) frame()
    assert.ok(sledState().finished, 'over the line')
    await settle()
    assert.equal(records().length, 3)
    assert.deepEqual(records()[2].args, { p_token: tok(4), p_ms: null, p_crashes: 1, p_assist: 0 })
    mod.exit!('button')
    // the next arrival starts the count again
    ctx.params = { at: FINISH_S - 1, v: 12 }
    mod.enter(C)
    for (let i = 0; i < 120 && !sledState().finished; i++) frame()
    await settle()
    assert.deepEqual(records()[3].args, { p_token: tok(5), p_ms: null, p_crashes: 0, p_assist: 0 })
    mod.exit!('button')
    // a dev start 10 m down, sitting still, the guide bot pushing off: a ride long enough for the server's range, but
    // the board times runs from the top only, so no time
    ctx.params = { at: 10, bot: 1 }
    mod.enter(C)
    for (let i = 0; i < 60 * 90 && !sledState().finished; i++) frame()
    assert.ok(sledState().finished, 'the guide bot reached the bottom from 10 m down')
    assert.ok(sledState().finishMs >= 40_000, `${sledState().finishMs} ms: inside the server's range`)
    await settle()
    assert.deepEqual(records()[4].args, { p_token: tok(6), p_ms: null, p_crashes: 0, p_assist: 0 })
    mod.exit!('button')
  } finally {
    Object.assign(kernel, was)
    setNow(new Date())
  }
})

test("the arrival goes to the server for the player who arrived, with their own crashes: nothing for whoever is signed in when its token comes back", async () => {
  type Call = { fn: string; args?: Record<string, unknown> }
  const calls: Call[] = []
  const A = '00000000-0000-4000-8000-0000000000a1', B = '00000000-0000-4000-8000-0000000000b2'
  let user: string | null = A, n = 0, late = false
  let release = () => {}
  const tok = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`
  const settle = () => new Promise<void>((r) => setImmediate(r))
  const was = { mode: kernel.mode, rpc: kernel.rpc, userId: kernel.userId, username: kernel.username }
  Object.assign(kernel, {
    mode: 'supabase',
    userId: () => user,
    username: () => (user ? 'Tester1' : null),
    rpc: (fn: string, args?: Record<string, unknown>) => {
      calls.push({ fn, args })
      if (fn === 'start_sled_run') {
        const t = tok(++n)
        return late ? new Promise((r) => (release = () => r(t))) : Promise.resolve(t)
      }
      if (fn === 'sled_board') return Promise.resolve([])
      if (fn === 'record_sled_run') return Promise.resolve({ day: today(), best_ms: null, runs: 1, timed: false, rank: null })
      return Promise.reject(new Error('NOT_FOUND'))
    },
  })
  const records = () => calls.filter((c) => c.fn === 'record_sled_run')
  // a dev start a metre above the line, already moving: over it within 120 frames, with a push-off (and its token)
  const toFinish = () => {
    ctx.params = { at: FINISH_S - 1, v: 12 }
    mod.enter(C)
    for (let i = 0; i < 120 && !sledState().finished; i++) frame()
    assert.ok(sledState().finished, 'over the line')
  }
  try {
    setNow(new Date(releaseAt(5).getTime() + 3_600_000))
    // A arrives, and their run's token comes back after B has signed in, or after A signed out: no arrival for anyone
    for (const next of [B, null]) {
      user = A
      late = true
      toFinish()
      user = next
      release()
      await settle()
      assert.deepEqual(records(), [], `the token back with ${next === null ? 'nobody' : 'B'} signed in`)
      mod.exit!('button')
    }
    late = false
    // A crashes on a ride; B arrives with none of A's crashes, then A arrives with theirs
    user = A
    ctx.params = { at: FINISH_S - 100, v: 12 }
    mod.enter(C)
    for (let i = 0; i < 900 && sledState().phase !== 'crashed'; i++) frame({ moveX: 1 })
    assert.equal(sledState().phase, 'crashed', 'steered off the course')
    mod.exit!('button')
    user = B
    toFinish()
    await settle()
    assert.equal(records().length, 1)
    assert.equal(records()[0].args!.p_crashes, 0, "B's arrival carries none of A's crashes")
    mod.exit!('button')
    user = A
    toFinish()
    await settle()
    assert.equal(records().length, 2)
    assert.equal(records()[1].args!.p_crashes, 1, "A's arrival carries A's crash")
    mod.exit!('button')
  } finally {
    Object.assign(kernel, was)
    setNow(new Date())
  }
})
