/**
 * The gallery's state (galleryState.ts; gingerbread.md §2 "Gallery", §3.9, §7 "Gallery panel"): segments, search
 * after 250 ms of quiet, pages and Show more, failed and stale reads, optimistic hearts, reports and the look-up after
 * one, removing your own house, and what Esc closes.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGallery, PAGE, SEARCH_DEBOUNCE, type GalleryDeps } from '../../src/features/gingerbread/galleryState.ts'
import { starter } from '../../src/features/gingerbread/format.ts'
import type { GbGalleryQuery, GbPage, GbRow } from '../../src/features/gingerbread/types.ts'

const row = (owner: string, hearts = 0, o: Partial<GbRow> = {}): GbRow => ({
  owner,
  username: `baker-${owner}`,
  name: `House ${owner}`,
  hearts,
  rev: 1,
  created_at: '2026-12-15T10:00:00.000Z',
  body: starter('cottage'),
  mine: false,
  hearted: false,
  hidden: false,
  ...o,
})

/** An API whose reads wait until the test answers them, timers on a fake clock, and a record of calls. */
function rig() {
  const reads: { q: GbGalleryQuery; ok: (p: GbPage) => void; fail: (e: Error) => void }[] = []
  const timers: { at: number; f: () => void }[] = []
  let now = 0
  const calls = {
    heart: [] as [string, boolean][],
    report: [] as [string, string][],
    noted: [] as [string, boolean, number][],
    gone: [] as string[],
    remove: 0,
    removed: [] as string[],
  }
  const answers = {
    heart: null as null | ((owner: string, on: boolean) => Promise<number>),
    report: null as null | (() => Promise<void>),
    remove: null as null | (() => Promise<void>),
  }
  const deps: GalleryDeps = {
    api: {
      gallery: (q) => new Promise<GbPage>((ok, fail) => reads.push({ q, ok, fail })),
      heart: (owner, on) => {
        calls.heart.push([owner, on])
        return answers.heart ? answers.heart(owner, on) : Promise.resolve(on ? 1 : 0)
      },
      report: (owner, reason) => {
        calls.report.push([owner, reason])
        return answers.report ? answers.report() : Promise.resolve()
      },
      remove: () => {
        calls.remove++
        return answers.remove ? answers.remove() : Promise.resolve()
      },
    },
    later: (f, ms) => {
      const t = { at: now + ms, f }
      timers.push(t)
      return () => {
        const i = timers.indexOf(t)
        if (i >= 0) timers.splice(i, 1)
      }
    },
    sampleHearts: () => false,
    onHeart: (o, h, n) => calls.noted.push([o, h, n]),
    onGone: (o) => calls.gone.push(o),
    onRemoved: (r) => calls.removed.push(r.owner),
  }
  const g = createGallery(deps)
  const advance = (ms: number) => {
    now += ms
    for (const t of [...timers].sort((a, b) => a.at - b.at))
      if (t.at <= now) {
        timers.splice(timers.indexOf(t), 1)
        t.f()
      }
  }
  /** Answers the latest read with houses `from`..`from+n-1` of `total`. */
  const answer = (n: number, total: number, from = 0, make = (i: number) => row(`h${i}`, i)) => {
    const r = reads.at(-1)!
    r.ok({ rows: Array.from({ length: n }, (_, i) => make(from + i)), total })
  }
  return { g, reads, calls, answers, advance, answer }
}
const flush = () => new Promise<void>((r) => setTimeout(r, 0))

test('open reads the newest first page; a segment reads again; an answer overtaken by a newer read is dropped', async () => {
  const { g, reads, answer } = rig()
  g.getState().open()
  assert.equal(g.getState().status, 'loading')
  assert.deepEqual(reads[0].q, { sort: 'new', query: undefined, limit: PAGE, offset: 0 })
  answer(3, 3)
  await flush()
  assert.equal(g.getState().status, 'idle')
  assert.deepEqual(
    g.getState().rows.map((r) => r.owner),
    ['h0', 'h1', 'h2'],
  )
  assert.equal(g.getState().total, 3)
  g.getState().setSort('loved')
  const loved = reads.at(-1)!
  g.getState().setSort('hearted')
  assert.equal(reads.at(-1)!.q.sort, 'hearted')
  answer(1, 1, 0, () => row('mine-hearted', 2, { hearted: true }))
  loved.ok({ rows: [row('late')], total: 1 })
  await flush()
  assert.deepEqual(
    g.getState().rows.map((r) => r.owner),
    ['mine-hearted'],
    'the late Most loved answer is dropped',
  )
  g.getState().setSort('hearted')
  assert.equal(reads.length, 3, 'the same segment reads nothing')
})

test('search follows the field after 250 ms of quiet, trimmed, once; the empty field reads everything again', async () => {
  const { g, reads, advance, answer } = rig()
  g.getState().open()
  answer(5, 5)
  await flush()
  g.getState().select('h1')
  for (const t of ['p', 'pe', 'pep ', ' pep ']) {
    g.getState().setQuery(t)
    advance(SEARCH_DEBOUNCE - 50)
  }
  assert.equal(reads.length, 1, 'nothing while typing')
  advance(50)
  assert.equal(reads.length, 2)
  assert.equal(reads[1].q.query, 'pep')
  assert.equal(g.getState().selected, null, 'a new search closes the detail')
  answer(0, 0)
  await flush()
  assert.equal(g.getState().shown, 'pep', 'the panel names the query: No houses match “pep”')
  assert.equal(g.getState().rows.length, 0)
  g.getState().setQuery('pep  ')
  advance(SEARCH_DEBOUNCE)
  assert.equal(reads.length, 2, 'the same query (trimmed) reads nothing')
  g.getState().setQuery('')
  advance(SEARCH_DEBOUNCE)
  assert.equal(reads.length, 3)
  assert.equal(reads[2].q.query, undefined)
})

test('Show more reads the next page after the rows; it never lists a house twice; the end has no more', async () => {
  const { g, reads, answer } = rig()
  g.getState().open()
  answer(PAGE, PAGE + 5)
  await flush()
  g.getState().more()
  assert.equal(g.getState().status, 'more')
  assert.deepEqual(reads[1].q, { sort: 'new', query: undefined, limit: PAGE, offset: PAGE })
  g.getState().more()
  assert.equal(reads.length, 2, 'one page at a time')
  // a house moved down meanwhile and comes again
  answer(6, PAGE + 6, PAGE - 1)
  await flush()
  const owners = g.getState().rows.map((r) => r.owner)
  assert.equal(new Set(owners).size, owners.length)
  assert.equal(owners.length, PAGE + 5)
  assert.equal(g.getState().total, PAGE + 6)
  g.getState().more()
  answer(1, PAGE + 6, PAGE + 5)
  await flush()
  g.getState().more()
  assert.equal(reads.length, 3, 'all read: no more')
})

test('a failed first page shows the error alone; a failed next page keeps the rows; Try again repeats the read', async () => {
  const { g, reads, answer } = rig()
  g.getState().open()
  reads[0].fail(new Error('NETWORK'))
  await flush()
  assert.equal(g.getState().status, 'failed')
  assert.equal(g.getState().rows.length, 0)
  g.getState().retry()
  assert.equal(reads[1].q.offset, 0)
  answer(PAGE, PAGE * 2)
  await flush()
  g.getState().more()
  reads[2].fail(new Error('NETWORK'))
  await flush()
  assert.equal(g.getState().status, 'failed')
  assert.equal(g.getState().rows.length, PAGE, 'the rows stay')
  g.getState().retry()
  assert.equal(reads[3].q.offset, PAGE, 'the next page again')
  answer(PAGE, PAGE * 2, PAGE)
  await flush()
  assert.equal(g.getState().rows.length, PAGE * 2)
  g.getState().retry()
  assert.equal(reads.length, 4, 'nothing to retry')
})

test('close drops a read under way; open starts again with the detail closed', async () => {
  const { g, reads, answer } = rig()
  g.getState().open()
  answer(2, 2)
  await flush()
  g.getState().select('h0')
  g.getState().setSort('loved')
  g.getState().close()
  reads.at(-1)!.ok({ rows: [row('late')], total: 1 })
  await flush()
  assert.notEqual(g.getState().rows[0]?.owner, 'late')
  g.getState().select('h0')
  g.getState().open()
  assert.equal(g.getState().selected, null)
  assert.equal(reads.at(-1)!.q.sort, 'loved', 'the segment is kept')
})

test('hearts: at once, then the server count; put back on refusal; one at a time; never your own or a sample', async () => {
  const { g, calls, answers, answer } = rig()
  g.getState().open()
  answer(3, 3, 0, (i) => [row('a', 4), row('me', 2, { mine: true }), row('sample:1', 0, { demo: true, username: '' })][i])
  await flush()
  let ok!: (n: number) => void
  let no!: (e: Error) => void
  answers.heart = () => new Promise<number>((res, rej) => ((ok = res), (no = rej)))
  const p = g.getState().heart('a')
  const a = () => g.getState().rows.find((r) => r.owner === 'a')!
  assert.equal(a().hearted, true)
  assert.equal(a().hearts, 5)
  await g.getState().heart('a')
  assert.equal(calls.heart.length, 1, 'a second press while one is on its way does nothing')
  ok(11)
  await p
  assert.equal(a().hearts, 11, "the server's count")
  assert.deepEqual(calls.noted, [['a', true, 11]], 'the lane hears it')
  const q = g.getState().heart('a')
  assert.equal(a().hearted, false)
  assert.equal(a().hearts, 10)
  no(new Error('RATE_LIMITED'))
  await q
  assert.equal(a().hearted, true, 'put back')
  assert.equal(a().hearts, 11)
  await g.getState().heart('me')
  await g.getState().heart('sample:1')
  assert.equal(calls.heart.length, 2, 'not your own, not a sample outside the demo')
})

test('report: the open house, once sent the sheet closes; the error comes back; never your own or a sample', async () => {
  const { g, calls, answers, answer } = rig()
  g.getState().open()
  answer(2, 2, 0, (i) => [row('a'), row('me', 0, { mine: true })][i])
  await flush()
  assert.equal(await g.getState().report('name'), 'NOT_FOUND', 'no house open')
  g.getState().select('a')
  g.getState().setSheet('report')
  answers.report = () => Promise.reject(new Error('RATE_LIMITED'))
  assert.equal(await g.getState().report('design'), 'RATE_LIMITED')
  assert.equal(g.getState().sheet, 'report', 'the sheet stays to say so')
  answers.report = null
  assert.equal(await g.getState().report('design'), null)
  assert.equal(g.getState().sheet, null)
  assert.deepEqual(calls.report.at(-1), ['a', 'design'])
  g.getState().select('me')
  assert.equal(await g.getState().report('other'), 'NOT_FOUND')
  assert.equal(calls.report.length, 2)
})

test('after a report the house is looked up by name; only a full answer without it takes it off the list', async () => {
  const { g, reads, calls, answer } = rig()
  g.getState().open()
  answer(3, 3, 0, (i) => [row('a'), row('b'), row('me', 0, { mine: true })][i])
  await flush()
  const report = async () => {
    g.getState().select('a')
    g.getState().setSheet('report')
    assert.equal(await g.getState().report('name'), null)
    await flush()
    return reads.at(-1)!
  }
  const still = (why: string) => {
    const s = g.getState()
    assert.deepEqual([s.rows.map((r) => r.owner), s.total, s.selected, calls.gone], [['a', 'b', 'me'], 3, 'a', []], why)
  }
  let look = await report()
  assert.deepEqual(look.q, { sort: 'new', query: 'House a', limit: 48, offset: 0 })
  look.ok({ rows: [row('x', 0, { name: 'House a2' }), row('a')], total: 2 })
  await flush()
  still('it is still listed')
  look = await report()
  look.ok({ rows: [row('x', 0, { name: 'House a2' })], total: 60 })
  await flush()
  still('a partial answer proves nothing')
  look = await report()
  look.fail(new Error('NETWORK'))
  await flush()
  still('a failed look-up changes nothing')
  look = await report()
  g.getState().setMenu(true)
  look.ok({ rows: [row('x', 0, { name: 'House a2' })], total: 1 })
  await flush()
  const s = g.getState()
  assert.deepEqual([s.rows.map((r) => r.owner), s.total, s.selected, s.sheet, s.menu], [['b', 'me'], 2, null, null, false])
  assert.deepEqual(calls.gone, ['a'])
  // a look-up that lands after another segment's read began leaves the list to that read, but the lane still hears
  g.getState().select('b')
  g.getState().setSheet('report')
  assert.equal(await g.getState().report('other'), null)
  await flush()
  const late = reads.at(-1)!
  g.getState().setSort('loved')
  late.ok({ rows: [], total: 0 })
  await flush()
  assert.deepEqual(g.getState().rows.map((r) => r.owner), ['b', 'me'], 'the segment read decides the list')
  assert.deepEqual(calls.gone, ['a', 'b'])
})

test('remove: your own open house only; the confirm stays while it is sent, then the house leaves the list', async () => {
  const { g, calls, answers, answer } = rig()
  g.getState().open()
  answer(2, 2, 0, (i) => [row('a'), row('me', 0, { mine: true })][i])
  await flush()
  assert.equal(await g.getState().remove(), 'NOT_FOUND', 'no house open')
  g.getState().select('a')
  assert.equal(await g.getState().remove(), 'NOT_FOUND', 'not yours')
  assert.equal(calls.remove, 0)
  g.getState().select('me')
  g.getState().setSheet('remove')
  answers.remove = () => Promise.reject(new Error('NETWORK'))
  assert.equal(await g.getState().remove(), 'NETWORK')
  assert.equal(g.getState().sheet, 'remove', 'the confirm stays to say so')
  assert.equal(g.getState().rows.length, 2)
  assert.deepEqual(calls.removed, [])
  // on its way: a second press sends nothing, and Esc leaves the confirm up until it lands
  let land: () => void = () => {}
  answers.remove = () =>
    new Promise<void>((ok) => {
      land = () => ok()
    })
  const sent = g.getState().remove()
  assert.equal(await g.getState().remove(), 'BUSY')
  assert.equal(g.getState().escape(), true)
  assert.equal(g.getState().sheet, 'remove')
  land()
  assert.equal(await sent, null)
  assert.deepEqual(g.getState().rows.map((r) => r.owner), ['a'])
  assert.equal(g.getState().total, 1)
  assert.equal(g.getState().selected, null)
  assert.equal(g.getState().sheet, null)
  assert.deepEqual(calls.removed, ['me'])
  assert.equal(calls.remove, 2)
  assert.equal(g.getState().escape(), false, 'nothing left open')
})

test('Esc closes the menu, then the sheet, then the detail, and only then leaves', async () => {
  const { g, answer } = rig()
  g.getState().open()
  answer(1, 1)
  await flush()
  g.getState().select('h0')
  g.getState().setMenu(true)
  g.getState().setSheet('report')
  assert.equal(g.getState().menu, false, 'opening the sheet closes the menu')
  g.getState().setMenu(true)
  assert.equal(g.getState().escape(), true)
  assert.equal(g.getState().menu, false)
  assert.equal(g.getState().sheet, 'report')
  assert.equal(g.getState().escape(), true)
  assert.equal(g.getState().sheet, null)
  assert.equal(g.getState().selected, 'h0')
  assert.equal(g.getState().escape(), true)
  assert.equal(g.getState().selected, null)
  assert.equal(g.getState().escape(), false)
})
