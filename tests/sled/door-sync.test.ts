/**
 * When the door asks the server for the player's day (src/features/sled/api.ts `watchMine`, mounted by SledDoor), and
 * what a late answer does: the door asks as it mounts, when the player changes and when the page comes back to view,
 * never while hidden or after it unmounts; an answer that comes back after the player changed joins nobody's record
 * (the record it would join is keyed by whoever is signed in when it lands). An arrival goes to the server only while
 * its rider is signed in, and a refused time isn't sent again untimed once they've gone: the rider's token, under the
 * next player, would give them an arrival they never rode (review of the five sled checkpoints). The ready card's
 * "Fastest today" as markup: the rider's own line where their time puts it, nothing without a board (production's
 * local mode), and the card's rule that hides the list on screens under 500 px tall. build-sled.md item 9, sled.md §7.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createKV } from '../../src/lib/kv.ts'
import type { Kernel } from '../../src/lib/backend.ts'
import { DEMO_RIDERS, fastestRows, localSled, supabaseSled, watchMine } from '../../src/features/sled/api.ts'
import { dayKey, EMPTY_DAY, type SledDay } from '../../src/features/sled/state.ts'
import { FastestList, HUD_CSS } from '../../src/features/sled/SledHud.tsx'

/** A document stand-in: its visibility, and the listeners added. */
function fakeDoc() {
  const ls = new Set<() => void>()
  return {
    visibilityState: 'visible' as DocumentVisibilityState,
    addEventListener: (t: string, f: () => void) => void (t === 'visibilitychange' && ls.add(f)),
    removeEventListener: (t: string, f: () => void) => void (t === 'visibilitychange' && ls.delete(f)),
    fire() {
      for (const f of [...ls]) f()
    },
    get listeners() {
      return ls.size
    },
  }
}

test('the door asks for the day as it mounts, when the player changes and when the page comes back, and stops when it goes', () => {
  const doc = fakeDoc()
  const users = new Set<() => void>()
  const k = { onUser: (cb: () => void) => (users.add(cb), () => void users.delete(cb)) }
  let asks = 0
  const stop = watchMine(doc, k, () => void asks++)
  assert.equal(asks, 1, 'once on mount')
  for (const cb of users) cb()
  assert.equal(asks, 2, 'again for a new player')
  doc.visibilityState = 'hidden'
  doc.fire()
  assert.equal(asks, 2, 'not while hidden')
  doc.visibilityState = 'visible'
  doc.fire()
  assert.equal(asks, 3, 'again when the page comes back')
  stop()
  assert.equal(doc.listeners, 0)
  assert.equal(users.size, 0)
  doc.fire()
  assert.equal(asks, 3, 'nothing after it unmounts')
})

const A = '00000000-0000-4000-8000-0000000000a1', B = '00000000-0000-4000-8000-0000000000b2'
/** A kernel whose player can change, and whose rpc answers (or refuses) when the test says; its calls, in order. */
function lateKernel() {
  const store = new Map<string, string>()
  const kv = createKV({
    storage: () => ({ getItem: (x) => store.get(x) ?? null, setItem: (x, v) => void store.set(x, v), removeItem: (x) => void store.delete(x) }),
    locks: () => null,
    listen: () => () => {},
  })
  const s = { user: A as string | null, calls: [] as { fn: string; args?: Record<string, unknown> }[], answer: (_v: unknown) => {}, fail: (_e: Error) => {} }
  const k: Kernel = {
    mode: 'supabase',
    demo: false,
    sb: null,
    schema: 'public',
    db: null,
    topic: (n) => n,
    rpc: <T,>(fn: string, args?: Record<string, unknown>) =>
      new Promise<T>((r, j) => {
        s.calls.push({ fn, args })
        s.answer = r as (v: unknown) => void
        s.fail = j
      }),
    userId: () => s.user,
    username: () => (s.user ? 'Tester1' : null),
    onUser: () => () => {},
    kv,
    serverTime: () => Promise.resolve(Date.now()),
  }
  // the day as the given player's record holds it
  const dayOf = (u: string | null, d: number): SledDay => {
    const was = s.user
    s.user = u
    try {
      return { ...EMPTY_DAY, ...(kv.read<Partial<SledDay> | null>(dayKey(d, k), null) ?? {}) }
    } finally {
      s.user = was
    }
  }
  return { k, s, dayOf }
}

test("a my_sled answer that lands after the player changed joins nobody's record", async () => {
  for (const next of [B, null]) {
    const { k, s, dayOf } = lateKernel()
    const p = supabaseSled(k).mine()
    s.user = next
    s.answer({ day: 3, best_ms: 51_000, runs: 2, arrived: true })
    assert.equal(await p, null, 'the answer is about someone else now')
    assert.deepEqual(dayOf(A, 3), EMPTY_DAY)
    assert.deepEqual(dayOf(next, 3), EMPTY_DAY)
  }
  // the same answer for the same player joins their record
  const { k, s, dayOf } = lateKernel()
  const p = supabaseSled(k).mine()
  s.answer({ day: 3, best_ms: 51_000, runs: 2, arrived: true })
  assert.equal((await p)?.best, 51_000)
  assert.equal(dayOf(A, 3).arrived, true)
  assert.equal(dayOf(A, 3).best, 51_000)
})

test("a record_sled_run answer that lands after the player changed or signed out joins nobody's record", async () => {
  for (const next of [B, null]) {
    const { k, s, dayOf } = lateKernel()
    const p = supabaseSled(k).record({ token: null, ms: 52_000, crashes: 0, assist: 0, user: A })
    s.user = next
    s.answer({ day: 3, best_ms: 52_000, runs: 1, timed: true, rank: 4 })
    await p
    assert.deepEqual(dayOf(A, 3), EMPTY_DAY)
    assert.deepEqual(dayOf(next, 3), EMPTY_DAY)
  }
})

const TOKEN = '6f9619ff-8b86-4011-b42d-00c04fc964ff'
/** Lets the promises in flight move on: the calls are checked before anything is awaited that a call may hold up. */
const settle = () => new Promise<void>((r) => setImmediate(r))

test('an arrival goes to the server only while its rider is signed in: nothing once they have changed or signed out', async () => {
  for (const now of [B, null]) {
    const { k, s } = lateKernel()
    s.user = now
    const p = supabaseSled(k).record({ token: TOKEN, ms: 52_000, crashes: 0, assist: 0, user: A })
    await settle()
    assert.deepEqual(s.calls, [], 'no call')
    assert.equal(await p, null)
  }
})

test("a refused time (BAD_TIME) isn't sent again untimed once its rider has changed or signed out", async () => {
  for (const next of [B, null]) {
    const { k, s, dayOf } = lateKernel()
    const p = supabaseSled(k).record({ token: TOKEN, ms: 52_000, crashes: 0, assist: 0, user: A })
    s.user = next
    s.fail(new Error('BAD_TIME'))
    await settle()
    assert.deepEqual(s.calls.map((c) => [c.args?.p_token, c.args?.p_ms]), [[TOKEN, 52_000]], 'the timed arrival alone')
    assert.equal(await p, null)
    assert.deepEqual(dayOf(A, 3), EMPTY_DAY)
    assert.deepEqual(dayOf(next, 3), EMPTY_DAY)
  }
  // the rider still signed in: again untimed, the token sent to be used up (its warning kept out of the test's output)
  const { k, s, dayOf } = lateKernel()
  const warn = console.warn
  console.warn = () => {}
  try {
    const p = supabaseSled(k).record({ token: TOKEN, ms: 52_000, crashes: 0, assist: 0, user: A })
    s.fail(new Error('BAD_TIME'))
    await settle()
    assert.deepEqual(s.calls.map((c) => [c.args?.p_token, c.args?.p_ms]), [[TOKEN, 52_000], [TOKEN, null]])
    s.answer({ day: 3, best_ms: null, runs: 1, timed: false, rank: null })
    assert.equal((await p)?.timed, false)
    assert.equal(dayOf(A, 3).arrived, true)
  } finally {
    console.warn = warn
  }
})

test('"Fastest today" as markup: the rider\'s line where their time puts it, and nothing without a board', () => {
  const rows = [
    { name: 'frostbyte', time: '0:47.9', you: false },
    { name: 'You', time: '0:50.1', you: true },
    { name: 'vigenere_vibes', time: '0:50.3', you: false },
  ]
  const html = renderToStaticMarkup(createElement(FastestList, { rows }))
  assert.match(html, /^<section class="sled-fast" aria-labelledby="sled-fast-title"><h3 id="sled-fast-title">Fastest today<\/h3><ol>/)
  const items = [...html.matchAll(/<li( class="you")?><span>([^<]*)<\/span><span class="sled-time">([^<]*)<\/span><\/li>/g)].map((m) => [m[2], m[3], !!m[1]])
  assert.deepEqual(items, [['frostbyte', '0:47.9', false], ['You', '0:50.1', true], ['vigenere_vibes', '0:50.3', false]])
  assert.equal(renderToStaticMarkup(createElement(FastestList, { rows: [] })), '', 'no board, no list')
})

test('the ready card hides "Fastest today" on screens under 500 px tall', () => {
  assert.match(HUD_CSS, /@media \(max-height: 500px\) \{ \.sled-fast \{ display: none; \} \}/)
})

test('"Fastest today" shows the demo names only in demo builds, and nothing in production\'s local mode', async () => {
  const { k } = lateKernel()
  const local = { ...k, mode: 'local' as const }
  const none = await localSled({ ...local, demo: false }).board()
  assert.equal(renderToStaticMarkup(createElement(FastestList, { rows: fastestRows(none, 'Tester1', 52_000) })), '')
  const demo = await localSled({ ...local, demo: true }).board()
  assert.ok(demo.length > 0)
  const rows = fastestRows(demo, 'Tester1', 52_000)
  const html = renderToStaticMarkup(createElement(FastestList, { rows }))
  const items = [...html.matchAll(/<li( class="you")?><span>([^<]*)<\/span><span class="sled-time">([^<]*)<\/span><\/li>/g)].map((m) => [m[2], m[3], !!m[1]])
  assert.deepEqual(items, rows.map((r) => [r.name, r.time, r.you]))
  assert.ok(items.some(([n]) => (DEMO_RIDERS as readonly unknown[]).includes(n)), 'the demo names')
})
