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
import { test, type TestContext } from 'node:test'
import type { CatchResult, LakeGift } from '../../src/features/lake/types'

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
// the veil steps on requestAnimationFrame, and prefersReducedMotion reads matchMedia's answer each time (the tests
// below turn it on)
g.requestAnimationFrame ??= (f: (t: number) => void) => setTimeout(() => f(performance.now()), 16)
const reducedMotion = { matches: false, addEventListener: noop, removeEventListener: noop }
g.matchMedia ??= (q: string) => (q === '(prefers-reduced-motion: reduce)' ? reducedMotion : { matches: false, addEventListener: noop, removeEventListener: noop })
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

// ---- the tree's answer and what it shows: LANDED never waits forever, and the first-gift cutaway ----

const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r))
}

/** Sits down at `hole`. */
async function sitAt(hole: string) {
  for (let i = 0; i < 3; i++) activityTick(DT)
  assert.equal(await startActivity('fish', { hole }), true)
  for (let i = 0; i < 3; i++) activityTick(DT)
}

/** Hooked on a gift with 0.2 m of line left: reels it in until it comes up. */
async function reelInGift() {
  const { KIND, PH } = await import('../../src/features/lake/sim')
  Object.assign(run.sim!, { phase: PH.REEL, kind: KIND.GIFT, depth: 7, line: 0.2, tension: 0.3, red: 0, redTotal: 0, t: 0, tugAt: Infinity, tugEnd: Infinity, warned: false, tugging: false, strength: 1, events: 0 })
  keyDown('Space', false)
  for (let i = 0; i < 60 && !run.reveal; i++) activityTick(DT)
  keyUp('Space')
  assert.equal(run.reveal, 1, 'the gift came up')
}

/** The tree's answers, scripted: lakeApi().catchGift replaced until `restore`. */
async function scriptTree(answer: () => Promise<CatchResult>) {
  const { lakeApi } = await import('../../src/features/lake/api')
  const api = lakeApi()
  const was = api.catchGift
  let asked = 0
  api.catchGift = () => {
    asked++
    return answer()
  }
  return { asked: () => asked, restore: () => (api.catchGift = was) }
}

/**
 * The session spaces its catches 6.25 s apart from the last on the real clock, so each test here waits longer than the
 * one before. That wait runs on the mocked timers (enabled before the gift comes up): they run on until it has asked
 * `n` times in all.
 */
async function passCatchGap(t: TestContext, tree: { asked: () => number }, n = 1) {
  for (let i = 0; i < 40 && tree.asked() < n; i++) {
    t.mock.timers.tick(5000)
    await settle()
  }
}

/** Ends the session; a veil, if one runs, takes real time. */
async function stopFishing(t: TestContext) {
  const { endActivity } = await import('../../src/activity/store')
  t.mock.timers.reset()
  if (current()) endActivity('done')
  for (let i = 0; i < 400 && current(); i++) {
    activityTick(DT)
    if (i % 10 === 9) await new Promise((r) => setTimeout(r, 20))
  }
}

/** A player who has never caught a gift, so the next one is their first, with pile heights for the cutaway to aim at. */
async function newPlayer(id: string) {
  const { bindIdentity, identityChanged } = await import('../../src/lib/backend')
  const { pileView } = await import('../../src/features/lake/pileView')
  const { currentAvoid } = await import('../../src/features/lake/avoid')
  const { PILE_CAP } = await import('../../src/features/lake/lakePile')
  bindIdentity(() => ({ id, username: id }))
  identityChanged(true)
  await settle()
  pileView.heights = new Float32Array(PILE_CAP)
  const slot = Array.from({ length: PILE_CAP }, (_, i) => i).find((i) => !currentAvoid().includes(i))!
  const gift = (golden: boolean): LakeGift => ({ slot, userId: id, username: id, coat: '#aa3344', wrap: 5, golden, hole: 'poi-2', caughtAt: Date.now() })
  return { gift, done: () => (pileView.heights = null) }
}

test('a gift whose answer never comes still lands for onlookers, once its card is up', async (t) => {
  const { activityPresence } = await import('../../src/activity/driver')
  const { PH } = await import('../../src/features/lake/sim')
  const tree = await scriptTree(() => new Promise<never>(() => {}))
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    assert.equal(tree.asked(), 1, 'the tree was asked')
    const out = { k: 'fish' } as Parameters<typeof activityPresence>[0]
    activityPresence(out)
    assert.equal(out.ph, PH.REEL, 'no answer: still the reel')
    // without an answer the card goes up 2.5 s after the landing; from then on the gift has landed, in the card's paper
    for (let i = 0; i < 200 && run.reveal !== 2; i++) activityTick(DT)
    assert.equal(run.reveal, 2, 'the card is up')
    activityPresence(out)
    assert.equal(out.ph, PH.LANDED)
    assert.equal(out.n?.[0], run.wrap)
  } finally {
    tree.restore()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('a gift the tree refuses lands for onlookers as soon as the refusal is in, before its card', async (t) => {
  const { activityPresence } = await import('../../src/activity/driver')
  const { PH } = await import('../../src/features/lake/sim')
  let refuse!: (e: Error) => void
  const tree = await scriptTree(() => new Promise<never>((_, reject) => (refuse = reject)))
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    assert.equal(tree.asked(), 1, 'the tree was asked')
    const out = { k: 'fish' } as Parameters<typeof activityPresence>[0]
    activityPresence(out)
    assert.equal(out.ph, PH.REEL)
    refuse(new Error('DAILY_LIMIT'))
    await settle()
    assert.equal(run.reveal, 1, 'the card is not up yet')
    activityPresence(out)
    assert.equal(out.ph, PH.LANDED)
    assert.equal(out.n?.[0], run.wrap)
  } finally {
    tree.restore()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test("a first gift that the tree's late answer makes golden gets no cutaway (its card named it plain): the next gift has it, once", async (t) => {
  const { useFishUi } = await import('../../src/features/lake/run')
  const me = await newPlayer('local-gold')
  let answer!: (r: CatchResult) => void
  // the first catch waits for the answer below; the ones after it are answered at once, plain
  let calls = 0
  const tree = await scriptTree(() =>
    ++calls === 1 ? new Promise((r) => (answer = r)) : Promise.resolve({ gift: me.gift(false), replaced: null, count: calls }),
  )
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    // no answer yet: the card goes up plain at 2.5 s; then the tree answers, golden
    for (let i = 0; i < 200 && run.reveal !== 2; i++) activityTick(DT)
    assert.equal(useFishUi.getState().card?.tone, 'gift')
    answer({ gift: me.gift(true), replaced: null, count: 1 })
    await settle()
    // the card ends on its own 2.8 s on, and the cut that would show it golden doesn't play
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the card ended')
    assert.equal(useFishUi.getState().caption, null, 'no cutaway')
    // the next gift has it (a frame with the button up first: the next press needs one)
    activityTick(DT)
    await reelInGift()
    await passCatchGap(t, tree, 2)
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(useFishUi.getState().caption, 'Your gift is under the tree', 'the cutaway the first gift put off')
    for (let i = 0; i < 200 && useFishUi.getState().caption; i++) activityTick(DT)
    assert.equal(useFishUi.getState().caption, null, 'the cutaway ended')
    // and only that one: the gift after it has none
    activityTick(DT)
    await reelInGift()
    await passCatchGap(t, tree, 3)
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the third card ended')
    assert.equal(useFishUi.getState().caption, null, 'no second cutaway')
  } finally {
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test("a cutaway put off is that player's own: the next to sign in, who has caught gifts before, doesn't get it", async (t) => {
  const { useFishUi } = await import('../../src/features/lake/run')
  const { saveProgress } = await import('../../src/lib/progress')
  // B has caught gifts on this device before
  const b0 = await newPlayer('local-owed-b')
  await saveProgress('lake', { v: 1, gifts: 3, boots: 0, fish: 0 })
  b0.done()
  const a = await newPlayer('local-owed-a')
  let answer!: (r: CatchResult) => void
  let calls = 0
  const tree = await scriptTree(() =>
    ++calls === 1 ? new Promise((r) => (answer = r)) : Promise.resolve({ gift: a.gift(false), replaced: null, count: calls }),
  )
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 200 && run.reveal !== 2; i++) activityTick(DT)
    answer({ gift: a.gift(true), replaced: null, count: 1 })
    await settle()
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(useFishUi.getState().caption, null, "A's cutaway is put off")
    // B signs in meanwhile (another tab switched accounts) and catches one: not B's first, and A's cutaway isn't B's
    await newPlayer('local-owed-b')
    activityTick(DT)
    await reelInGift()
    await passCatchGap(t, tree, 2)
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, "B's card ended")
    assert.equal(useFishUi.getState().caption, null, 'no cutaway for B')
  } finally {
    tree.restore()
    a.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('M during the first-gift cutaway ends fishing without the veil: under the map, nothing holds a view', async (t) => {
  const { useFishUi } = await import('../../src/features/lake/run')
  const { useVeil } = await import('../../src/activity/transitions')
  const me = await newPlayer('local-map')
  const tree = await scriptTree(async () => ({ gift: me.gift(false), replaced: null, count: 1 }))
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    // the answer is in: the card goes up at 0.6 s, ends 2.8 s later, and the cutaway starts
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.notEqual(useFishUi.getState().caption, null, 'the cutaway is on')
    useGame.setState({ mode: 'map' })
    for (let i = 0; i < 5; i++) activityTick(DT)
    assert.equal(run.active, false, 'the map ended fishing')
    assert.equal(useVeil.getState().on, false, 'no veil over the map')
  } finally {
    tree.restore()
    me.done()
    useGame.setState({ mode: 'play' })
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('Esc during the first-gift cutaway ends fishing behind the veil, which then lifts', async (t) => {
  const { useFishUi } = await import('../../src/features/lake/run')
  const { useVeil } = await import('../../src/activity/transitions')
  const { escapeActivity } = await import('../../src/activity/driver')
  const me = await newPlayer('local-esc')
  const tree = await scriptTree(async () => ({ gift: me.gift(false), replaced: null, count: 1 }))
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.notEqual(useFishUi.getState().caption, null, 'the cutaway is on')
    // the veil runs on the real clock
    t.mock.timers.reset()
    escapeActivity()
    activityTick(DT)
    assert.equal(run.active, false, 'Esc ended fishing')
    assert.equal(useVeil.getState().on, true, 'behind the veil')
    for (let i = 0; i < 100 && useVeil.getState().on; i++) await new Promise((r) => setTimeout(r, 20))
    assert.equal(useVeil.getState().on, false, 'the veil lifts')
  } finally {
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('a first gift under reduced motion gets no cutaway', async (t) => {
  const { useFishUi } = await import('../../src/features/lake/run')
  const me = await newPlayer('local-still')
  const tree = await scriptTree(async () => ({ gift: me.gift(false), replaced: null, count: 1 }))
  reducedMotion.matches = true
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the card ended')
    assert.equal(useFishUi.getState().caption, null, 'no cutaway')
  } finally {
    reducedMotion.matches = false
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('a first gift that lands in a slot kept clear of an unsolved hide gets no cutaway: nothing is drawn there', async (t) => {
  const { useFishUi } = await import('../../src/features/lake/run')
  const { currentAvoid } = await import('../../src/features/lake/avoid')
  const was = useGame.getState()
  // an unsolved day hidden among the gifts, 4 m from the trunk: the slots around it are kept clear
  useGame.setState({ questions: [{ day: 1, hide: { poi: 'tree', x: 4, z: 0 } }] as unknown as typeof was.questions, solves: {} })
  const kept = currentAvoid()
  assert.ok(kept.length > 0, 'slots kept clear')
  const me = await newPlayer('local-avoid')
  // a full pile's replacement lands in one of them
  const tree = await scriptTree(async () => ({ gift: { ...me.gift(false), slot: kept[0] }, replaced: null, count: 120 }))
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the card ended')
    assert.equal(useFishUi.getState().caption, null, 'no cutaway')
  } finally {
    tree.restore()
    me.done()
    useGame.setState({ questions: was.questions, solves: was.solves })
    await stopFishing(t)
  }
  assert.equal(current(), null)
})
