/**
 * The chairlift among riders (LiftRide.tsx, build-ski changes 14 and 15), driven through the activity module with a
 * stub ctx and other riders through presence's acceptState:
 * - two riders who chose the same seat before seeing each other settle it by id: the smaller keeps it, and the other
 *   takes the chair's free seat, or the following chair when both seats are gone;
 * - a rider standing on the deck at the top (a skip with a window up) sends no chair or seat (ph 2), and nobody
 *   counts such a rider as sitting;
 * - stepping off the mat calls the wait off, but a key still held from walking up doesn't, until it has been let go.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import lift, { liftState } from '../../src/features/ski/LiftRide.tsx'
import { acceptState, removeRemote } from '../../src/activity/presence.ts'
import type { ActivityCtx, ActivityInput, ActPresence } from '../../src/activity/types.ts'
import type { LiftParams } from '../../src/features/ski/entry.ts'
import { useGame } from '../../src/lib/store.ts'
import { DEFAULT_AVATAR, type PlayerState } from '../../src/lib/types.ts'

const ME = 'm-rider'
useGame.setState({ profile: { id: ME }, modal: null, mode: 'play' } as never)

const hints: string[] = []
const ends: string[] = []
function makeCtx(params: LiftParams): ActivityCtx<LiftParams> {
  return {
    params,
    setHud: (h: { hint?: { text?: string } | null }) => {
      if (h.hint?.text) hints.push(h.hint.text)
    },
    setRing: () => {},
    end: (reason: string) => void ends.push(reason),
    // the fade's middle runs at once (a skip unloads there)
    transition: async (t: { mid?: () => unknown }) => {
      await t.mid?.()
    },
  } as unknown as ActivityCtx<LiftParams>
}
const idle: ActivityInput = {
  moveX: 0, moveY: 0, lookDX: 0, lookDY: 0, zoom: 0, primary: false, primaryPressed: false, secondary: false,
  secondaryPressed: false, boost: false, brake: false, crouch: false, cyclePressed: false, confirmPressed: false,
  buttons: {}, pressed: {}, tap: null, touch: false, pointerLocked: false,
}
const step = (ctx: ActivityCtx<LiftParams>, i: Partial<ActivityInput> = {}) => lift.update!(ctx, 1 / 60, { ...idle, ...i })

const ids = new Set<string>()
/** Another rider's presence: waiting for or on chair `chair` in seat 0 or 1, or standing at the top (2, no chair). */
function rider(id: string, chair: number, ph: 0 | 1 | 2) {
  removeRemote(id)
  const s: PlayerState = { id, username: id, avatar: DEFAULT_AVATAR, p: [340, 2, 10], yaw: 0, moving: false, t: 0, act: ph === 2 ? { k: 'lift', ph } : { k: 'lift', s: chair, ph } }
  acceptState(s, true)
  ids.add(id)
}
function clear() {
  for (const id of ids) removeRemote(id)
  ids.clear()
  hints.length = ends.length = 0
}
/** What the driver sends for us (driver.ts activityPresence clears the fields first). */
function sent(): ActPresence {
  const out = { k: 'lift' } as ActPresence
  lift.presence!(out)
  return out
}

test('two riders who chose the same seat settle it by id: the smaller keeps it', () => {
  clear()
  const ctx = makeCtx({})
  lift.enter(ctx)
  const c = liftState().chair
  assert.equal(liftState().phase, 'wait')
  assert.equal(liftState().slot, 0, 'nobody else here: seat 0')
  assert.deepEqual(sent(), { k: 'lift', s: c, ph: 0 })

  // someone standing at the top doesn't count, whatever chair it rode
  rider('a-top', c, 2)
  step(ctx)
  assert.equal(liftState().slot, 0, 'a rider at the top takes no seat')

  // a larger id chose our seat too: it's ours (they move)
  rider('z-late', c, 0)
  step(ctx)
  assert.equal(liftState().slot, 0, 'a larger id leaves us our seat')

  // a smaller id has it: theirs, and we take the free one on the same chair
  rider('b-first', c, 0)
  step(ctx)
  assert.deepEqual([liftState().chair, liftState().slot], [c, 1], 'a smaller id keeps seat 0; we move to seat 1')
  assert.deepEqual(sent(), { k: 'lift', s: c, ph: 1 })

  // the larger one moves over to seat 1 as well: still ours
  rider('z-late', c, 1)
  step(ctx)
  assert.deepEqual([liftState().chair, liftState().slot], [c, 1], 'a larger id on seat 1 leaves it to us')
  assert.equal(hints.includes('That chair is full. Taking the next one'), false)

  // a smaller id on seat 1 too: the chair is full, and we wait for a following one
  rider('c-second', c, 1)
  step(ctx)
  assert.equal(liftState().phase, 'wait')
  assert.notEqual(liftState().chair, c, 'both seats gone: the following chair')
  assert.equal(liftState().slot, 0)
  assert.ok(hints.includes('That chair is full. Taking the next one'), hints.join(' | '))
  lift.exit!('done')
  clear()
})

test('standing on the deck at the top (a skip with a window up), we send no chair or seat', () => {
  clear()
  const ctx = makeCtx({ chair: -1 })
  lift.enter(ctx)
  const st = liftState()
  assert.equal(st.phase, 'ride', 'the dev chair puts us straight on a chair')
  assert.deepEqual(sent(), { k: 'lift', s: st.chair, ph: st.slot })

  // Skip (from 2 s after sitting down) with a window up: off the chair and onto the deck, where we stand until it closes
  useGame.setState({ modal: 'settings' } as never)
  const realNow = performance.now.bind(performance)
  performance.now = () => realNow() + 2500
  try {
    step(ctx, { primaryPressed: true })
  } finally {
    performance.now = realNow
  }
  assert.equal(liftState().phase, 'off')
  const out = sent()
  assert.equal(out.k, 'lift')
  assert.equal(out.ph, 2, 'ph 2: at the top')
  assert.equal(out.s, undefined, 'no chair, so nobody counts our seat as taken')
  useGame.setState({ modal: null } as never)
  lift.exit!('replaced')
  clear()
})

test('stepping off the mat calls the wait off, but not with a key still held from walking up', () => {
  clear()
  const ctx = makeCtx({})
  lift.enter(ctx)
  step(ctx, { moveY: 1 })
  step(ctx, { moveY: 1 })
  assert.deepEqual(ends, [], 'the key that walked us onto the mat is still down')
  step(ctx)
  assert.deepEqual(ends, [])
  step(ctx, { moveY: 1 })
  assert.deepEqual(ends, ['done'], 'let go, then pushed again: off the mat')
  lift.exit!('done')
  clear()
})
