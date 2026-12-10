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
