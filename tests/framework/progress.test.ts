/**
 * Per-player progress (FEATURES.md §2.12, src/lib/progress.ts): waiting for the first sign-in check, the checks, the
 * 2 s debounce, read-your-writes, per-player keys, the send before a sign-out, and the Supabase half's retry against
 * a fake `kernel.rpc`. Timers are mocked. The subtests share one store and run in order: the first one runs while the
 * first sign-in check is still out (the store's phase is 'loading' and nobody is signed in).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { useGame } from '../../src/lib/store.ts'
import { backend, bindBeforeSignOut, kernel } from '../../src/lib/backend.ts'
import { flushProgress, loadProgress, saveProgress, PROGRESS_MAX_BYTES } from '../../src/lib/progress.ts'

/** Signs this "tab" in as id (null signs out): the kernel reads the store. */
const signIn = (id: string | null) => useGame.setState({ user: id ? ({ id } as never) : null, profile: id ? ({ username: id } as never) : null })
/** Lets promise chains run between mocked timer ticks. */
const settle = async () => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r))
}
const stored = (uid: string, feature: string) => localStorage.getItem(`codemas:progress:${uid}:${feature}`)

test('progress', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(console, 'warn', () => {})

  await t.test('before the first sign-in check, loads and saves wait, then count for whoever signs in', async () => {
    assert.equal(useGame.getState().phase, 'loading')
    let loaded: unknown = 'waiting'
    void loadProgress('lake', { n: 0 }).then((v) => (loaded = v))
    const saved = saveProgress('springs', { soaks: 1 })
    t.mock.timers.tick(5000)
    await settle()
    assert.equal(loaded, 'waiting', 'no answer while the check is out: "nothing saved" would be a guess')
    const heard: (string | null)[] = []
    const off = kernel.onUser((id) => heard.push(id))
    signIn('local-zoe')
    await settle()
    assert.deepEqual(loaded, { n: 0 })
    t.mock.timers.tick(2000)
    await settle()
    await saved
    assert.equal(stored('local-zoe', 'springs'), '{"soaks":1}', 'saved under the player who turned out to be signed in')
    signIn('local-yan')
    signIn('local-yan')
    off()
    signIn('local-zoe')
    assert.deepEqual(heard, ['local-zoe', 'local-yan'], 'kernel.onUser hears each change of player once')
  })

  await t.test('signed out: loads give the default, saves are refused', async () => {
    useGame.setState({ user: null, profile: null, phase: 'signed-out' })
    assert.deepEqual(await loadProgress('lake', { n: 0 }), { n: 0 })
    await assert.rejects(saveProgress('lake', { n: 1 }), /NOT_SIGNED_IN/)
  })

  await t.test('unknown features and bad values are refused; 2048 bytes of UTF-8 JSON fit', async () => {
    signIn('local-alice')
    await assert.rejects(saveProgress('nope' as never, 1), /BAD_FEATURE/)
    await assert.rejects(loadProgress('nope' as never, 1), /BAD_FEATURE/)
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    for (const bad of [null, undefined, { toJSON: () => null }, 10n, cyclic]) await assert.rejects(saveProgress('lake', bad), /BAD_PROGRESS/)
    const fits = 'é'.repeat((PROGRESS_MAX_BYTES - 2) / 2) // 2 bytes each, plus the quotes
    await assert.rejects(saveProgress('lake', fits + 'é'), /BAD_PROGRESS/)
    const ok = saveProgress('lake', fits)
    t.mock.timers.tick(2000)
    await settle()
    await ok
    assert.equal(await loadProgress('lake', ''), fits)
  })

  await t.test('sent at most 2 s after the first change; the latest value wins and reads back before it is sent', async () => {
    signIn('local-alice')
    const p1 = saveProgress('sled', { runs: 1 })
    t.mock.timers.tick(1500)
    const p2 = saveProgress('sled', { runs: 2 })
    assert.equal(stored('local-alice', 'sled'), null, 'nothing stored yet')
    assert.deepEqual(await loadProgress('sled', null), { runs: 2 }, 'an unsent value reads back')
    t.mock.timers.tick(500)
    await settle()
    await Promise.all([p1, p2])
    assert.equal(stored('local-alice', 'sled'), '{"runs":2}')
    const p3 = saveProgress('sled', { runs: 3 }) // a change after the send starts a new window
    t.mock.timers.tick(1999)
    await settle()
    assert.equal(stored('local-alice', 'sled'), '{"runs":2}')
    t.mock.timers.tick(1)
    await settle()
    await p3
    assert.equal(stored('local-alice', 'sled'), '{"runs":3}')
  })

  await t.test('per player: switching players sends the last one’s value under their own id', async () => {
    signIn('local-alice')
    const pa = saveProgress('ski', { best: 41 })
    signIn('local-bob')
    assert.equal(await loadProgress('ski', null), null, 'alice’s unsent value is not bob’s')
    const pb = saveProgress('ski', { best: 39 })
    await settle()
    await pa
    assert.equal(stored('local-alice', 'ski'), '{"best":41}')
    t.mock.timers.tick(2000)
    await settle()
    await pb
    assert.equal(stored('local-bob', 'ski'), '{"best":39}')
    signIn('local-alice')
    assert.deepEqual(await loadProgress('ski', null), { best: 41 })
  })

  await t.test('flushProgress sends at once, and signing out sends what is unsent first, as the same player', async () => {
    signIn('local-alice')
    const p = saveProgress('tesseract', { note: 'hi' })
    await flushProgress()
    assert.equal(stored('local-alice', 'tesseract'), '{"note":"hi"}', 'no 2 s wait')
    await p
    // backend.signOut() runs the bound step first (activity/store.ts binds the real one: end the activity, then flush)
    bindBeforeSignOut(() => flushProgress())
    try {
      const q = saveProgress('tesseract', { note: 'bye' })
      await backend.signOut()
      assert.equal(stored('local-alice', 'tesseract'), '{"note":"bye"}')
      await q
    } finally {
      bindBeforeSignOut(async () => {})
    }
  })

  await t.test('supabase: a refused save goes again after 1.1 s, twice refused is RATE_LIMITED, no row is the default', async () => {
    const saved = { mode: kernel.mode, rpc: kernel.rpc }
    const calls: [string, unknown][] = []
    let answers: unknown[] = []
    kernel.mode = 'supabase'
    kernel.rpc = (async (fn: string, args: unknown) => {
      calls.push([fn, args])
      return answers.shift()
    }) as typeof kernel.rpc
    try {
      signIn('0b6f3c2e-0000-4000-8000-000000000001')
      answers = [false, true]
      const p = saveProgress('castle', { peak: true })
      t.mock.timers.tick(2000)
      await settle()
      assert.equal(calls.length, 1)
      t.mock.timers.tick(1100)
      await settle()
      await p
      const call = ['save_activity', { p_feature: 'castle', p_data: { peak: true } }]
      assert.deepEqual(calls, [call, call])
      calls.length = 0
      answers = [false, false]
      const q = saveProgress('castle', { peak: false })
      t.mock.timers.tick(2000)
      await settle()
      t.mock.timers.tick(1100)
      await settle()
      await assert.rejects(q, /RATE_LIMITED/)
      calls.length = 0
      answers = [null, { peak: true }]
      assert.deepEqual(await loadProgress('castle', { peak: false }), { peak: false }, 'no row: the default')
      assert.deepEqual(await loadProgress('castle', null), { peak: true })
      assert.deepEqual(calls, [
        ['load_activity', { p_feature: 'castle' }],
        ['load_activity', { p_feature: 'castle' }],
      ])
    } finally {
      kernel.mode = saved.mode
      kernel.rpc = saved.rpc
    }
  })
})
