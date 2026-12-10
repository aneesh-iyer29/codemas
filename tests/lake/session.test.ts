/**
 * The fishing session through the real activity driver, started the way the game starts it (the review's e-start).
 * App.tsx records the E press, then the prompt starts the activity. The next frame runs enter and update together,
 * with that E still in the input.
 *
 * The setup: a production build with `lake` on (a load hook gives flags.ts VITE_FEATURES=lake), CSS loaded as
 * nothing, and stubs for the window and document the driver touches. The hook has to be in place before src loads,
 * so src is imported after it.
 */
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true }
    const out = nextLoad(url, context)
    if (url.endsWith('/src/features/flags.ts') && out.source != null) {
      const text = typeof out.source === 'string' ? out.source : new TextDecoder().decode(out.source)
      return { ...out, source: text.replace('import.meta.env ??= {};', 'import.meta.env ??= {VITE_FEATURES: "lake"};') }
    }
    return out
  },
})
const noop = () => {}
const g = globalThis as Record<string, unknown>
g.window ??= {
  setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
  clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  addEventListener: noop,
  removeEventListener: noop,
  navigator: globalThis.navigator,
  location: { search: '', href: 'http://localhost/', hostname: 'localhost' },
  matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
  requestAnimationFrame: (f: (t: number) => void) => setTimeout(() => f(performance.now()), 16),
  cancelAnimationFrame: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  devicePixelRatio: 1,
}
g.document ??= {
  querySelector: () => null,
  pointerLockElement: null,
  activeElement: null,
  documentElement: { hasAttribute: () => false },
  addEventListener: noop,
  removeEventListener: noop,
  visibilityState: 'visible',
}

const { useGame } = await import('../../src/lib/store')
const { startActivity, useActivity, lifecycle } = await import('../../src/activity/store')
const { activityTick } = await import('../../src/activity/driver')
const { keyDown, keyUp } = await import('../../src/activity/input')
const { registerActivity, prefetchActivity } = await import('../../src/activity/registry')
const { fishDef } = await import('../../src/features/lake/entry')
const { run } = await import('../../src/features/lake/run')

const DT = 1 / 60
const current = () => useActivity.getState().current

useGame.setState({ phase: 'ready', worldReady: true, mode: 'play', toast: noop })
lifecycle.setBound(true)
registerActivity(fishDef)

/** A fresh E tap (down and up between two frames) stands you up, and the session ends. */
function leaveWithE() {
  keyDown('KeyE', false)
  keyUp('KeyE')
  activityTick(DT)
  assert.equal(current()?.phase, 'exiting')
  for (let i = 0; i < 90; i++) activityTick(DT)
  assert.equal(current(), null)
  assert.equal(run.active, false)
}

test('E at "Fish for gifts" sits you down and you stay; only a new E press stands you up', async () => {
  // the chunk is already loaded by the time you reach a seat (prefetched within 60 m)
  await prefetchActivity('fish')
  for (let i = 0; i < 3; i++) activityTick(DT)
  keyDown('KeyE', false)
  assert.equal(await startActivity('fish', { hole: 'poi-1' }), true)
  // the first frame runs enter and update with E still down, its edge in the input
  activityTick(DT)
  assert.equal(current()?.id, 'fish')
  assert.equal(current()?.phase, 'active')
  assert.equal(run.active, true)
  activityTick(DT)
  keyUp('KeyE')
  activityTick(DT)
  assert.equal(current()?.phase, 'active')
  leaveWithE()
})

test('an E tapped and let go before the first frame does not stand you up either', async () => {
  for (let i = 0; i < 3; i++) activityTick(DT)
  keyDown('KeyE', false)
  keyUp('KeyE')
  assert.equal(await startActivity('fish', { hole: 'long-2' }), true)
  activityTick(DT)
  activityTick(DT)
  assert.equal(current()?.phase, 'active')
  assert.equal(run.hole?.id, 'long-2')
  leaveWithE()
})

test('a gift lands for onlookers once the tree has answered, so a golden one is golden from the start', async () => {
  const { activityPresence } = await import('../../src/activity/driver')
  const { endActivity } = await import('../../src/activity/store')
  const { bindIdentity, identityChanged } = await import('../../src/lib/backend')
  const { KIND, PH } = await import('../../src/features/lake/sim')
  const { REVEAL_CODE } = await import('../../src/features/lake/lakePile')
  // signed in, so the local pile takes the catch; it rolls golden with Math.random() as it answers, 120 ms on
  bindIdentity(() => ({ id: 'local-tester', username: 'tester' }))
  identityChanged(true)
  const random = Math.random
  Math.random = () => 0.001
  try {
    for (let i = 0; i < 3; i++) activityTick(DT)
    assert.equal(await startActivity('fish', { hole: 'poi-2' }), true)
    // the reel button seen up first, as the session wants before it reels
    for (let i = 0; i < 3; i++) activityTick(DT)
    // hooked on a gift with 0.2 m of line left; reel it in
    Object.assign(run.sim!, { phase: PH.REEL, kind: KIND.GIFT, depth: 7, line: 0.2, tension: 0.3, red: 0, redTotal: 0, t: 0, tugAt: Infinity, tugEnd: Infinity, warned: false, tugging: false, strength: 1, events: 0 })
    keyDown('Space', false)
    for (let i = 0; i < 60 && !run.reveal; i++) activityTick(DT)
    keyUp('Space')
    assert.equal(run.reveal, 1, 'the gift came up')
    const out = { k: 'fish' } as Parameters<typeof activityPresence>[0]
    // before the tree answers, onlookers still see the reel
    assert.equal(activityPresence(out), true)
    assert.equal(out.ph, PH.REEL)
    for (let i = 0; i < 100 && !run.golden; i++) await new Promise((r) => setTimeout(r, 10))
    assert.equal(run.golden, true, 'the tree made it golden')
    // then it lands for them, golden in its first LANDED packet
    activityPresence(out)
    assert.equal(out.ph, PH.LANDED)
    assert.equal(out.n?.[0], REVEAL_CODE.GOLDEN)
  } finally {
    Math.random = random
    endActivity('done')
    for (let i = 0; i < 120 && current(); i++) activityTick(DT)
  }
  assert.equal(current(), null)
})

test("each refusal code has its card, and anything else is the tree's error card", async () => {
  const { refusalFor } = await import('../../src/features/lake/session')
  assert.deepEqual(refusalFor(new Error('NOT_SIGNED_IN')), { card: 'Sign in to put your gifts under the tree.', tone: 'plain', callout: 'Sign in to put gifts under the tree' })
  assert.deepEqual(refusalFor(new Error('NOT_RELEASED')), { card: 'The tree takes gifts from Day 1. Keep fishing!', tone: 'plain', callout: 'The tree takes gifts from Day 1' })
  assert.deepEqual(refusalFor(new Error('DAILY_LIMIT')), {
    card: "That's all the tree can take from you today. Keep fishing!",
    tone: 'plain',
    callout: "That's all the tree can take from you today",
  })
  // other codes, and errors that aren't an Error
  for (const e of [new Error('RATE_LIMITED'), new Error('BAD_CATCH'), new Error('NO_PROFILE'), new Error('BAD_ANSWER'), 'DAILY_LIMIT', null, undefined]) {
    assert.deepEqual(refusalFor(e), { card: "The tree couldn't take it just now. Keep fishing.", tone: 'error', callout: "The tree couldn't take it just now" }, String(e))
  }
})
