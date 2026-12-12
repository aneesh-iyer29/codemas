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
 * one before (6.25 s more for each catch in the file: up to 2000 s are run). That wait runs on the mocked timers
 * (enabled before the gift comes up): they run on until it has asked `n` times in all, which is asserted.
 */
async function passCatchGap(t: TestContext, tree: { asked: () => number }, n = 1) {
  for (let i = 0; i < 400 && tree.asked() < n; i++) {
    t.mock.timers.tick(5000)
    await settle()
  }
  assert.equal(tree.asked(), n, 'the tree was asked')
}

/**
 * Ends the session; a veil, if one runs, takes real time. Progress saved under the mocked clock goes out first: its
 * debounce is a mocked timer, which resetting the clock would drop, and a later test would read without it.
 */
async function stopFishing(t: TestContext) {
  const { endActivity } = await import('../../src/activity/store')
  const { flushProgress } = await import('../../src/lib/progress')
  await flushProgress()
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

type Player = Awaited<ReturnType<typeof newPlayer>>

/**
 * The tree for a cutaway put off: the first catch waits for `answerFirst` (see `putOff`); the ones after it are answered
 * at once, plain, in the slot `slotOf` gives for that call (the player's own drawn slot unless given).
 */
async function owedTree(me: Player, slotOf: (call: number) => number = () => me.gift(false).slot) {
  let answer: ((r: CatchResult) => void) | null = null
  let calls = 0
  const tree = await scriptTree(() =>
    ++calls === 1
      ? new Promise<CatchResult>((r) => (answer = r))
      : Promise.resolve({ gift: { ...me.gift(false), slot: slotOf(calls) }, replaced: null, count: calls }),
  )
  return { ...tree, answerFirst: (r: CatchResult) => answer!(r) }
}

/** A first gift whose answer comes once its card is up, golden: its cutaway is put off. Leaves you seated, card ended. */
async function putOff(t: TestContext, me: Player, tree: Awaited<ReturnType<typeof owedTree>>) {
  const { useFishUi } = await import('../../src/features/lake/run')
  await reelInGift()
  await passCatchGap(t, tree)
  for (let i = 0; i < 200 && run.reveal !== 2; i++) activityTick(DT)
  tree.answerFirst({ gift: me.gift(true), replaced: null, count: 1 })
  await settle()
  for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
  assert.equal(run.reveal, 0, 'the card ended')
  assert.equal(useFishUi.getState().caption, null, 'the cutaway is put off')
}

/** The next gift (a frame with the button up first: the press needs one): its caption as its card ends, then any cutaway ends. */
async function nextGift(t: TestContext, tree: { asked: () => number }, n: number) {
  const { useFishUi } = await import('../../src/features/lake/run')
  activityTick(DT)
  await reelInGift()
  await passCatchGap(t, tree, n)
  for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
  assert.equal(run.reveal, 0, 'the card ended')
  const caption = useFishUi.getState().caption
  for (let i = 0; i < 200 && useFishUi.getState().caption; i++) activityTick(DT)
  assert.equal(useFishUi.getState().caption, null, 'any cutaway ended')
  return caption
}

/** Sits down again at `hole` once fishing has ended: progress saved under the mocked clock goes out before it resets. */
async function sitAgain(t: TestContext, hole: string) {
  const { flushProgress } = await import('../../src/lib/progress')
  await flushProgress()
  t.mock.timers.reset()
  for (let i = 0; i < 400 && current(); i++) activityTick(DT)
  assert.equal(current(), null, 'fishing ended')
  await sitAt(hole)
  t.mock.timers.enable({ apis: ['setTimeout'] })
}

/** `id` has played on this device before: their lake progress is `p`. */
async function savedPlayer(id: string, p: object) {
  const { saveProgress, flushProgress } = await import('../../src/lib/progress')
  const them = await newPlayer(id)
  await saveProgress('lake', p)
  await flushProgress()
  them.done()
}

/** Another tab signs in as `id`, which this one hears. */
async function signInAs(id: string) {
  const { bindIdentity, identityChanged } = await import('../../src/lib/backend')
  bindIdentity(() => ({ id, username: id }))
  identityChanged(true)
}

/** The lake progress saved for whoever is signed in now, once what's waiting has gone out. */
async function savedNow() {
  const { loadProgress, flushProgress } = await import('../../src/lib/progress')
  await settle()
  await flushProgress()
  return loadProgress<{ gifts: number; owed?: true }>('lake', { gifts: -1 })
}

/** A tree whose first catch waits for `refuse`; the ones after it are answered at once, plain. */
async function refusingTree(me: Player) {
  let refuse: ((e: Error) => void) | null = null
  let calls = 0
  const tree = await scriptTree(() =>
    ++calls === 1
      ? new Promise<CatchResult>((_, no) => (refuse = no))
      : Promise.resolve({ gift: me.gift(false), replaced: null, count: calls }),
  )
  return { ...tree, refuseFirst: (code: string) => refuse!(new Error(code)) }
}

/**
 * Two first gifts whose cards end with no answer: the first puts the cutaway off, and the next, which has it, goes
 * without it too. Then `answers` settles them in that order (catch 1 or 2, landed or refused), and the captions of the
 * two gifts after them are returned (the tree answers those at once).
 */
async function twoPutOff(t: TestContext, id: string, answers: [1 | 2, 'landed' | 'refused'][]) {
  const me = await newPlayer(id)
  const held: { ok: (r: CatchResult) => void; no: (e: Error) => void }[] = []
  let calls = 0
  const tree = await scriptTree(() =>
    ++calls <= 2
      ? new Promise<CatchResult>((ok, no) => held.push({ ok, no }))
      : Promise.resolve({ gift: me.gift(false), replaced: null, count: calls }),
  )
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    for (const n of [1, 2]) {
      activityTick(DT)
      await reelInGift()
      await passCatchGap(t, tree, n)
      for (let i = 0; i < 500 && run.reveal; i++) activityTick(DT)
      assert.equal(run.reveal, 0, `card ${n} ended with no answer`)
    }
    for (const [n, how] of answers) {
      if (how === 'landed') held[n - 1].ok({ gift: me.gift(false), replaced: null, count: n })
      else held[n - 1].no(new Error('DAILY_LIMIT'))
      await settle()
    }
    return [await nextGift(t, tree, 3), await nextGift(t, tree, 4)]
  } finally {
    tree.restore()
    me.done()
    await stopFishing(t)
  }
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
    // its card says so, and nothing is called out over it
    const { useFishUi } = await import('../../src/features/lake/run')
    for (let i = 0; i < 200 && run.reveal !== 2; i++) activityTick(DT)
    assert.equal(useFishUi.getState().card?.body, "That's all the tree can take from you today. Keep fishing!")
    assert.equal(useFishUi.getState().callout, null, 'no callout')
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

test('an owed cutaway waits out reduced motion: none plays under it, and the next gift once it is off has it, once', async (t) => {
  const me = await newPlayer('local-owed-still')
  const tree = await owedTree(me)
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await putOff(t, me, tree)
    reducedMotion.matches = true
    assert.equal(await nextGift(t, tree, 2), null, 'none under reduced motion, owed or not')
    reducedMotion.matches = false
    assert.equal(await nextGift(t, tree, 3), 'Your gift is under the tree', 'still owed: it plays now')
    assert.equal(await nextGift(t, tree, 4), null, 'once')
  } finally {
    reducedMotion.matches = false
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('an owed cutaway waits out a slot kept clear: none plays into it, and the next gift in a drawn slot has it', async (t) => {
  const { currentAvoid } = await import('../../src/features/lake/avoid')
  const was = useGame.getState()
  useGame.setState({ questions: [{ day: 1, hide: { poi: 'tree', x: 4, z: 0 } }] as unknown as typeof was.questions, solves: {} })
  const kept = currentAvoid()
  assert.ok(kept.length > 0, 'slots kept clear')
  const me = await newPlayer('local-owed-kept')
  assert.ok(!kept.includes(me.gift(false).slot), "the player's own slot is drawn")
  const tree = await owedTree(me, (call) => (call === 2 ? kept[0] : me.gift(false).slot))
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await putOff(t, me, tree)
    assert.equal(await nextGift(t, tree, 2), null, 'none into a slot kept clear, owed or not')
    assert.equal(await nextGift(t, tree, 3), 'Your gift is under the tree', 'still owed: it plays at the next drawn slot')
    assert.equal(await nextGift(t, tree, 4), null, 'once')
  } finally {
    tree.restore()
    me.done()
    useGame.setState({ questions: was.questions, solves: was.solves })
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('an owed cutaway is kept through standing up: sat at another hole, the next gift has it, once', async (t) => {
  const me = await newPlayer('local-owed-stand')
  const tree = await owedTree(me)
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await putOff(t, me, tree)
    t.mock.timers.reset()
    leaveWithE()
    await sitAgain(t, 'poi-3')
    assert.equal(await nextGift(t, tree, 2), 'Your gift is under the tree', 'the owed cutaway, at the next hole')
    assert.equal(await nextGift(t, tree, 3), null, 'once')
  } finally {
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('an owed cutaway that M cuts short is spent: sat down again, the next gift has none', async (t) => {
  const { useFishUi } = await import('../../src/features/lake/run')
  const me = await newPlayer('local-owed-map')
  const tree = await owedTree(me)
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await putOff(t, me, tree)
    activityTick(DT)
    await reelInGift()
    await passCatchGap(t, tree, 2)
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(useFishUi.getState().caption, 'Your gift is under the tree', 'the owed cutaway is on')
    useGame.setState({ mode: 'map' })
    for (let i = 0; i < 5; i++) activityTick(DT)
    assert.equal(run.active, false, 'the map ended fishing')
    useGame.setState({ mode: 'play' })
    await sitAgain(t, 'poi-3')
    assert.equal(await nextGift(t, tree, 3), null, 'it was spent when it started')
  } finally {
    tree.restore()
    me.done()
    useGame.setState({ mode: 'play' })
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('an owed cutaway is saved with the lake progress: signed out and back in, the next gift has it, once', async (t) => {
  const { flushProgress } = await import('../../src/lib/progress')
  const me = await newPlayer('local-owed-reload')
  const tree = await owedTree(me)
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await putOff(t, me, tree)
    await flushProgress()
    t.mock.timers.reset()
    leaveWithE()
    // another player here, then this one again: their progress is read afresh, as after a reload
    ;(await newPlayer('local-owed-reload-2')).done()
    me.done()
    const back = await newPlayer('local-owed-reload')
    assert.equal(back.gift(false).slot, me.gift(false).slot)
    await sitAgain(t, 'poi-3')
    assert.equal(await nextGift(t, tree, 2), 'Your gift is under the tree', 'still owed')
    assert.equal(await nextGift(t, tree, 3), null, 'once')
  } finally {
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test("another player signing in while a first gift's card is up never has their unread progress saved over", async (t) => {
  // B has caught gifts on this device before
  await savedPlayer('local-switch-b', { v: 1, gifts: 3, boots: 0, fish: 0 })
  const a = await newPlayer('local-switch-a')
  const tree = await owedTree(a)
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    // A's first gift is on its card with no answer yet; B signs in (another tab), and the card ends before B's
    // progress has been read: A's late answer would owe the cutaway, but there's no progress of B's to save it in
    for (let i = 0; i < 200 && run.reveal !== 2; i++) activityTick(DT)
    await signInAs('local-switch-b')
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the card ended')
    const p = await savedNow()
    assert.equal(p?.gifts, 3, "B's progress is as B left it")
    assert.equal(p?.owed, undefined, 'and owes nothing')
  } finally {
    tree.restore()
    a.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test("another player whose progress is read before a first gift's card ends isn't owed its cutaway either", async (t) => {
  await savedPlayer('local-switch-b2', { v: 1, gifts: 3, boots: 0, fish: 0 })
  const a = await newPlayer('local-switch-a2')
  const tree = await owedTree(a)
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    // B signs in with A's first gift on its card, unanswered, and B's progress has been read when the card ends
    for (let i = 0; i < 200 && run.reveal !== 2; i++) activityTick(DT)
    await signInAs('local-switch-b2')
    await settle()
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the card ended')
    const p = await savedNow()
    assert.equal(p?.gifts, 3, "B's progress is as B left it")
    assert.equal(p?.owed, undefined, 'and owes nothing')
  } finally {
    tree.restore()
    a.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test("a first gift answered in time plays no cutaway once another player has signed in, and theirs stays owed", async (t) => {
  const { useFishUi } = await import('../../src/features/lake/run')
  await savedPlayer('local-switch-b3', { v: 1, gifts: 2, boots: 0, fish: 0, owed: true })
  const a = await newPlayer('local-switch-a3')
  const tree = await scriptTree(async () => ({ gift: a.gift(false), replaced: null, count: 1 }))
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 200 && run.reveal !== 2; i++) activityTick(DT)
    await signInAs('local-switch-b3')
    await settle()
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the card ended')
    assert.equal(useFishUi.getState().caption, null, "no cutaway: it was A's")
    const p = await savedNow()
    assert.equal(p?.gifts, 2)
    assert.equal(p?.owed, true, "B's own cutaway is still owed")
  } finally {
    tree.restore()
    a.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test("a first gift's late refusal, heard after another player has signed in, leaves that player's owed cutaway owed", async (t) => {
  await savedPlayer('local-switch-b4', { v: 1, gifts: 2, boots: 0, fish: 0, owed: true })
  const a = await newPlayer('local-switch-a4')
  const tree = await refusingTree(a)
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    // the card ends with no answer, which puts A's cutaway off; then B signs in, and A's catch is refused
    for (let i = 0; i < 500 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the card ended')
    await signInAs('local-switch-b4')
    await settle()
    tree.refuseFirst('DAILY_LIMIT')
    const p = await savedNow()
    assert.equal(p?.owed, true, "B's cutaway is still owed")
  } finally {
    tree.restore()
    a.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('an owed cutaway stays owed through a next gift the tree refuses: the gift after it has it', async (t) => {
  const me = await newPlayer('local-owed-refused-next')
  let answer: ((r: CatchResult) => void) | null = null
  let calls = 0
  const tree = await scriptTree(() => {
    calls++
    if (calls === 1) return new Promise<CatchResult>((r) => (answer = r))
    if (calls === 2) return Promise.reject(new Error('BAD_ANSWER'))
    return Promise.resolve({ gift: me.gift(false), replaced: null, count: calls })
  })
  t.mock.method(console, 'warn', () => {})
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await putOff(t, me, { ...tree, answerFirst: (r: CatchResult) => answer!(r) })
    assert.equal(await nextGift(t, tree, 2), null, 'refused: no cutaway')
    assert.equal(await nextGift(t, tree, 3), 'Your gift is under the tree', 'still owed: it plays now')
    assert.equal(await nextGift(t, tree, 4), null, 'once')
  } finally {
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('a first gift the tree refuses owes no cutaway: only a late answer does', async (t) => {
  const me = await newPlayer('local-owed-refused')
  let calls = 0
  const tree = await scriptTree(() =>
    ++calls === 1 ? Promise.reject(new Error('BAD_ANSWER')) : Promise.resolve({ gift: me.gift(false), replaced: null, count: calls }),
  )
  t.mock.method(console, 'warn', () => {})
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the refusal card ended')
    // the catch counted (progress counts catches), so the next gift isn't a first either
    assert.equal(await nextGift(t, tree, 2), null, 'nothing owed by a refusal')
  } finally {
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('a first gift refused only after its card ended owes no cutaway, and the refusal is called out', async (t) => {
  const { useFishUi } = await import('../../src/features/lake/run')
  const me = await newPlayer('local-owed-refused-late')
  const tree = await refusingTree(me)
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 500 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the card ended with no answer: it said "Off to the tree!"')
    tree.refuseFirst('DAILY_LIMIT')
    await settle()
    assert.equal(useFishUi.getState().callout?.text, "That's all the tree can take from you today", 'put right')
    assert.equal(await nextGift(t, tree, 2), null, 'refused after all: nothing owed')
  } finally {
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('a first gift refused while its card is up owes no cutaway, and the refusal is called out over the card', async (t) => {
  const { useFishUi } = await import('../../src/features/lake/run')
  const me = await newPlayer('local-owed-refused-card')
  const tree = await refusingTree(me)
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 200 && run.reveal !== 2; i++) activityTick(DT)
    assert.equal(run.reveal, 2, 'the card is up')
    tree.refuseFirst('NOT_RELEASED')
    await settle()
    assert.equal(useFishUi.getState().callout?.text, 'The tree takes gifts from Day 1')
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the card ended')
    assert.equal(await nextGift(t, tree, 2), null, 'nothing owed')
  } finally {
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('an owed cutaway stays owed through a next gift refused only after its card ended: the gift after it has it', async (t) => {
  const me = await newPlayer('local-owed-refused-late-next')
  let answer: ((r: CatchResult) => void) | null = null
  let refuse: ((e: Error) => void) | null = null
  let calls = 0
  const tree = await scriptTree(() => {
    calls++
    if (calls === 1) return new Promise<CatchResult>((r) => (answer = r))
    if (calls === 2) return new Promise<CatchResult>((_, no) => (refuse = no))
    return Promise.resolve({ gift: me.gift(false), replaced: null, count: calls })
  })
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await putOff(t, me, { ...tree, answerFirst: (r: CatchResult) => answer!(r) })
    // the next gift, which has the cutaway, has no answer when its card ends; then the tree refuses it
    activityTick(DT)
    await reelInGift()
    await passCatchGap(t, tree, 2)
    for (let i = 0; i < 500 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'its card ended')
    refuse!(new Error('DAILY_LIMIT'))
    await settle()
    assert.equal(await nextGift(t, tree, 3), 'Your gift is under the tree', 'still owed: it plays now')
    assert.equal(await nextGift(t, tree, 4), null, 'once')
  } finally {
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test("two first gifts put off, the second landing before the first is refused: the cutaway stays owed for the next", async (t) => {
  const caps = await twoPutOff(t, 'local-putoff-2landed-1refused', [[2, 'landed'], [1, 'refused']])
  assert.deepEqual(caps, ['Your gift is under the tree', null], 'the second landed without it: the next has it, once')
  assert.equal(current(), null)
})

test('two first gifts put off, the first refused before the second lands: the cutaway stays owed for the next', async (t) => {
  const caps = await twoPutOff(t, 'local-putoff-1refused-2landed', [[1, 'refused'], [2, 'landed']])
  assert.deepEqual(caps, ['Your gift is under the tree', null], 'the second was still out when the first was refused')
  assert.equal(current(), null)
})

test('two first gifts put off, the second refused before the first lands: the cutaway stays owed for the next', async (t) => {
  const caps = await twoPutOff(t, 'local-putoff-2refused-1landed', [[2, 'refused'], [1, 'landed']])
  assert.deepEqual(caps, ['Your gift is under the tree', null], 'the first was still out when the second was refused')
  assert.equal(current(), null)
})

test('two first gifts put off and both refused, in either order: nothing is owed', async (t) => {
  assert.deepEqual(await twoPutOff(t, 'local-putoff-both-refused-a', [[2, 'refused'], [1, 'refused']]), [null, null])
  assert.deepEqual(await twoPutOff(t, 'local-putoff-both-refused-b', [[1, 'refused'], [2, 'refused']]), [null, null])
  assert.equal(current(), null)
})

test('a first gift put off, the next refused in time, then the first refused too: nothing is owed', async (t) => {
  const me = await newPlayer('local-putoff-next-refused-in-time')
  let refuse: ((e: Error) => void) | null = null
  let calls = 0
  const tree = await scriptTree(() => {
    calls++
    if (calls === 1) return new Promise<CatchResult>((_, no) => (refuse = no))
    if (calls === 2) return Promise.reject(new Error('BAD_ANSWER'))
    return Promise.resolve({ gift: me.gift(false), replaced: null, count: calls })
  })
  t.mock.method(console, 'warn', () => {})
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 500 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the first card ended with no answer')
    assert.equal(await nextGift(t, tree, 2), null, 'the next, which has the cutaway, is refused in time')
    refuse!(new Error('DAILY_LIMIT'))
    await settle()
    assert.equal(await nextGift(t, tree, 3), null, 'both refused: nothing owed')
  } finally {
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test("another player's own first gift, put off and refused, owes nothing, though the last player's is still out", async (t) => {
  const a = await newPlayer('local-putoff-switch-a')
  let refuse: ((e: Error) => void) | null = null
  let calls = 0
  const tree = await scriptTree(() => {
    calls++
    // A's first gift is never answered; B's is refused later
    if (calls === 1) return new Promise<CatchResult>(() => {})
    if (calls === 2) return new Promise<CatchResult>((_, no) => (refuse = no))
    return Promise.resolve({ gift: a.gift(false), replaced: null, count: calls })
  })
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 500 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, "A's card ended with no answer")
    // B signs in on this tab, and B's first gift is put off too, then refused
    await signInAs('local-putoff-switch-b')
    await settle()
    activityTick(DT)
    await reelInGift()
    await passCatchGap(t, tree, 2)
    for (let i = 0; i < 500 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, "B's card ended with no answer")
    refuse!(new Error('DAILY_LIMIT'))
    await settle()
    assert.equal(await nextGift(t, tree, 3), null, "B's own refused: nothing owed")
  } finally {
    tree.restore()
    a.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('an owed cutaway that a gift lands without, under reduced motion, stays owed when the gift that put it off is refused', async (t) => {
  const me = await newPlayer('local-putoff-rm-landed')
  const tree = await refusingTree(me)
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 500 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the first card ended with no answer')
    // under reduced motion the next gift, which has the cutaway, lands without it
    reducedMotion.matches = true
    assert.equal(await nextGift(t, tree, 2), null, 'none under reduced motion')
    reducedMotion.matches = false
    // then the first is refused: a gift that went without the cutaway has landed, so it stays owed
    tree.refuseFirst('DAILY_LIMIT')
    await settle()
    assert.equal(await nextGift(t, tree, 3), 'Your gift is under the tree', 'still owed: it plays now')
    assert.equal(await nextGift(t, tree, 4), null, 'once')
  } finally {
    reducedMotion.matches = false
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('an owed cutaway read back with the progress stays owed through a gift that has it and is refused after its card', async (t) => {
  await savedPlayer('local-owed-read-back', { v: 1, gifts: 1, boots: 0, fish: 0, owed: true })
  ;(await newPlayer('local-owed-read-back-other')).done()
  const me = await newPlayer('local-owed-read-back')
  const tree = await refusingTree(me)
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 500 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'its card ended with no answer')
    tree.refuseFirst('DAILY_LIMIT')
    await settle()
    // whatever earned it before the reload, no refusal heard here takes it back
    assert.equal(await nextGift(t, tree, 2), 'Your gift is under the tree', 'still owed: it plays now')
    assert.equal(await nextGift(t, tree, 3), null, 'once')
  } finally {
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('a first gift whose answer comes only after its card ended owes its cutaway: the next gift has it, once', async (t) => {
  const me = await newPlayer('local-owed-silent')
  const tree = await owedTree(me)
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 500 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the card ended with no answer')
    // the answer comes now, plain: too late for this gift's cutaway, which goes to the next
    tree.answerFirst({ gift: me.gift(false), replaced: null, count: 1 })
    await settle()
    assert.equal(await nextGift(t, tree, 2), 'Your gift is under the tree', 'put off by the late answer')
    assert.equal(await nextGift(t, tree, 3), null, 'once')
  } finally {
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('a first gift under reduced motion owes no cutaway: with it off again, the next gift has none', async (t) => {
  const me = await newPlayer('local-owed-still-first')
  const tree = await scriptTree(async () => ({ gift: me.gift(false), replaced: null, count: 1 }))
  reducedMotion.matches = true
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the card ended')
    reducedMotion.matches = false
    assert.equal(await nextGift(t, tree, 2), null, 'not owed')
  } finally {
    reducedMotion.matches = false
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('a late golden first gift that reduced motion would have kept from its cutaway anyway owes none', async (t) => {
  const me = await newPlayer('local-owed-still-gold')
  const tree = await owedTree(me)
  reducedMotion.matches = true
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await putOff(t, me, tree)
    reducedMotion.matches = false
    assert.equal(await nextGift(t, tree, 2), null, 'nothing owed: reduced motion stopped it as well')
  } finally {
    reducedMotion.matches = false
    tree.restore()
    me.done()
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('a late golden first gift in a slot kept clear owes no cutaway: the next gift, in a drawn slot, has none', async (t) => {
  const { useFishUi } = await import('../../src/features/lake/run')
  const { currentAvoid } = await import('../../src/features/lake/avoid')
  const was = useGame.getState()
  useGame.setState({ questions: [{ day: 1, hide: { poi: 'tree', x: 4, z: 0 } }] as unknown as typeof was.questions, solves: {} })
  const kept = currentAvoid()
  assert.ok(kept.length > 0, 'slots kept clear')
  const me = await newPlayer('local-owed-kept-gold')
  const tree = await owedTree(me)
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    // the first catch's late answer is golden and lands in a slot kept clear
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 200 && run.reveal !== 2; i++) activityTick(DT)
    tree.answerFirst({ gift: { ...me.gift(true), slot: kept[0] }, replaced: null, count: 120 })
    await settle()
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the card ended')
    assert.equal(useFishUi.getState().caption, null, 'no cutaway')
    assert.equal(await nextGift(t, tree, 2), null, 'nothing owed: the slot kept clear stopped it as well')
  } finally {
    tree.restore()
    me.done()
    useGame.setState({ questions: was.questions, solves: was.solves })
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
  // a full pile's replacement lands in one of them; the next catch lands in a drawn slot
  let calls = 0
  const tree = await scriptTree(async () => ({ gift: { ...me.gift(false), slot: ++calls === 1 ? kept[0] : me.gift(false).slot }, replaced: null, count: 120 }))
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the card ended')
    assert.equal(useFishUi.getState().caption, null, 'no cutaway')
    // nor is it owed: the next gift, in a drawn slot, has none
    assert.equal(await nextGift(t, tree, 2), null, 'not owed')
  } finally {
    tree.restore()
    me.done()
    useGame.setState({ questions: was.questions, solves: was.solves })
    await stopFishing(t)
  }
  assert.equal(current(), null)
})

test('with the same hide unsolved, a first gift in a slot that is drawn still gets its cutaway: only the kept slots skip it', async (t) => {
  const { useFishUi } = await import('../../src/features/lake/run')
  const { currentAvoid } = await import('../../src/features/lake/avoid')
  const was = useGame.getState()
  useGame.setState({ questions: [{ day: 1, hide: { poi: 'tree', x: 4, z: 0 } }] as unknown as typeof was.questions, solves: {} })
  const kept = currentAvoid()
  assert.ok(kept.length > 0, 'slots kept clear')
  const me = await newPlayer('local-drawn')
  const gift = me.gift(false)
  assert.ok(!kept.includes(gift.slot), 'the gift lands in a slot that is drawn')
  const tree = await scriptTree(async () => ({ gift, replaced: null, count: 1 }))
  try {
    await sitAt('poi-2')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await reelInGift()
    await passCatchGap(t, tree)
    for (let i = 0; i < 300 && run.reveal; i++) activityTick(DT)
    assert.equal(run.reveal, 0, 'the card ended')
    assert.notEqual(useFishUi.getState().caption, null, 'the cutaway is on')
    // it ends by itself after 2 s, so standing up after it needs no veil
    for (let i = 0; i < 150 && useFishUi.getState().caption; i++) activityTick(DT)
    assert.equal(useFishUi.getState().caption, null, 'the cutaway ended')
  } finally {
    tree.restore()
    me.done()
    useGame.setState({ questions: was.questions, solves: was.solves })
    await stopFishing(t)
  }
  assert.equal(current(), null)
})
