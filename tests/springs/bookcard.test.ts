/**
 * The visitors' book card's state, prompt and copy (src/features/springs/book.ts; springs.md §7.1–§7.3) against a
 * stand-in book whose answers the test hands out: what E at the shrine does signed in and signed out, the toast, the
 * refusals that read instead, walking away, answers that come late or for another player, and the summit arrival.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { BookApi, BookInfo } from '../../src/features/springs/api.ts'
import { book, BOOK_CLOSE_R, BOOK_RESTING, bookCard, bookLines, shrinePrompt, signedToast } from '../../src/features/springs/book.ts'

type Call = { kind: 'read' | 'sign'; resolve: (i: BookInfo) => void; reject: (e: Error) => void }
/** A card on a book whose calls wait until the test answers them (`calls[i].resolve` or `.reject`). */
function rig(o: { signedIn?: boolean } = {}) {
  const calls: Call[] = []
  const toasts: unknown[] = []
  const warns: string[] = []
  const who = { signedIn: o.signedIn ?? true }
  const api: BookApi = {
    read: () => new Promise((resolve, reject) => void calls.push({ kind: 'read', resolve, reject })),
    sign: () => new Promise((resolve, reject) => void calls.push({ kind: 'sign', resolve, reject })),
  }
  const card = bookCard({ api: () => api, signedIn: () => who.signedIn, toast: (t) => void toasts.push(t), warn: (m) => void warns.push(m) })
  return { card, calls, toasts, warns, who }
}
/** Lets every answer handed out so far run its course. */
const settle = () => new Promise<void>((r) => setImmediate(r))
const SHRINE = { x: -140.06, z: 213.92 }
const info = (o: Partial<BookInfo> = {}): BookInfo => ({ today: 1, total: 4, mine: true, recent: ['tester1', 'frostbyte'], ...o })
const kinds = (calls: Call[]) => calls.map((c) => c.kind)
const SIGN = "Sign the visitors' book"
const READ = "Read the visitors' book"

test("the prompt, the card's lines and the toast say what springs.md §7.2 says", () => {
  assert.equal(shrinePrompt(true, null), SIGN)
  assert.equal(shrinePrompt(true, false), SIGN)
  assert.equal(shrinePrompt(true, true), READ)
  assert.equal(shrinePrompt(false, null), READ)
  assert.deepEqual(bookLines({ today: 3, total: 1234, mine: true, recent: ['frostbyte', 'patristocrat', 'mistletoe_hill'] }), [
    'Signed today: 3',
    'All time: 1,234',
    'Recent visitors: frostbyte, patristocrat, mistletoe_hill',
  ])
  assert.deepEqual(bookLines({ today: 0, total: 7, mine: false, recent: [] }), ['Signed today: 0', 'All time: 7'], 'no names, no line')
  assert.deepEqual(signedToast(1), { title: "You signed the visitors' book", body: "You're the first to make it up here.", tone: 'plain' })
  assert.equal(signedToast(2).body, '2 people have made it up here.')
  assert.equal(signedToast(12345).body, '12,345 people have made it up here.')
  assert.equal(BOOK_RESTING, 'The book is resting. Try again in a moment.')
  // the page's card: nobody is signed in here
  assert.equal(book.prompt(), READ)
})

test('E at the shrine signs for a signed-in player and toasts once; E again closes; the next E reads', async () => {
  const { card, calls, toasts } = rig()
  assert.equal(card.prompt(), SIGN)
  card.press(SHRINE)
  assert.deepEqual(card.use.getState(), { open: true, status: 'loading', info: null, mine: null, at: SHRINE }, 'the card opens at once')
  assert.deepEqual(kinds(calls), ['sign'])
  const a = info({ total: 4 })
  calls[0].resolve(a)
  await settle()
  assert.deepEqual(card.use.getState(), { open: true, status: 'ready', info: a, mine: true, at: SHRINE })
  assert.deepEqual(toasts, [signedToast(4)])
  assert.equal(card.prompt(), READ)
  card.press(SHRINE)
  assert.equal(card.use.getState().open, false, 'E again closes it')
  card.press(SHRINE)
  assert.deepEqual(kinds(calls), ['sign', 'read'])
  assert.equal(card.use.getState().info, a, 'the last answer shows while the next comes')
  calls[1].resolve(info({ total: 5 }))
  await settle()
  assert.equal(card.use.getState().info?.total, 5)
  assert.equal(toasts.length, 1, 'reading never toasts')
})

test('E again while the signature is on its way waits for it: one call, one toast', async () => {
  const { card, calls, toasts } = rig()
  card.press(SHRINE)
  card.press(SHRINE)
  card.press(SHRINE)
  assert.deepEqual(kinds(calls), ['sign'])
  assert.deepEqual(card.use.getState().status, 'loading')
  calls[0].resolve(info({ total: 2 }))
  await settle()
  assert.deepEqual(toasts, [signedToast(2)])
  assert.deepEqual(card.use.getState().status, 'ready')
})

test('signed out, E reads the book: the counts, no names, no toast', async () => {
  const { card, calls, toasts } = rig({ signedIn: false })
  assert.equal(card.prompt(), READ)
  card.press(SHRINE)
  assert.deepEqual(kinds(calls), ['read'])
  calls[0].resolve(info({ mine: false, recent: [] }))
  await settle()
  assert.deepEqual(bookLines(card.use.getState().info!), ['Signed today: 1', 'All time: 4'])
  assert.equal(toasts.length, 0)
})

test("a refusal to sign that is part of play reads the book instead; any other failure rests it, and E tries again", async () => {
  for (const code of ['NOT_RELEASED', 'NO_PROFILE', 'NOT_SIGNED_IN']) {
    const { card, calls, toasts, warns } = rig()
    card.press(SHRINE)
    calls[0].reject(new Error(code))
    await settle()
    assert.deepEqual(kinds(calls), ['sign', 'read'], code)
    calls[1].resolve(info({ mine: false }))
    await settle()
    assert.equal(card.use.getState().status, 'ready', code)
    assert.equal(toasts.length + warns.length, 0, `${code}: no toast, no warning`)
    assert.equal(card.prompt(), SIGN, `${code}: still not signed`)
  }
  const { card, calls, toasts, warns } = rig()
  card.press(SHRINE)
  calls[0].reject(new Error('Failed to fetch'))
  await settle()
  assert.equal(calls.length, 1, 'no read after a failure that is no refusal')
  assert.equal(card.use.getState().status, 'resting')
  assert.equal(toasts.length, 0)
  assert.equal(warns.length, 1)
  assert.match(warns[0], /didn't take the signature \(Failed to fetch\)/)
  card.press(SHRINE)
  card.press(SHRINE)
  assert.deepEqual(kinds(calls), ['sign', 'sign'], 'closed and opened again: it signs again')
  calls[1].resolve(info())
  await settle()
  assert.equal(card.use.getState().status, 'ready')
  // the read behind a refusal failing too rests the book
  const r = rig()
  r.card.press(SHRINE)
  r.calls[0].reject(new Error('NO_PROFILE'))
  await settle()
  r.calls[1].reject(new Error('Failed to fetch'))
  await settle()
  assert.equal(r.card.use.getState().status, 'resting')
  assert.equal(r.warns.length, 1)
})

test('the card closes past 3 m from the shrine; a signature on its way still lands, with the card shut', async () => {
  const { card, calls, toasts } = rig()
  card.press(SHRINE)
  card.away(SHRINE.x + BOOK_CLOSE_R - 0.01, SHRINE.z)
  assert.equal(card.use.getState().open, true, 'just inside 3 m')
  card.away(SHRINE.x + 2.2, SHRINE.z + 2.2)
  assert.equal(card.use.getState().open, false, '3.11 m away')
  card.away(SHRINE.x, SHRINE.z)
  assert.equal(card.use.getState().open, false, 'walking back opens nothing')
  const a = info()
  calls[0].resolve(a)
  await settle()
  assert.deepEqual(card.use.getState(), { open: false, status: 'ready', info: a, mine: true, at: null })
  assert.equal(toasts.length, 1)
  card.close()
  assert.equal(card.use.getState().open, false, 'closing a shut card is nothing')
})

test('an answer for a player who has since changed is dropped, and a newer call wins over an older one', async () => {
  const { card, calls, toasts } = rig()
  card.press(SHRINE)
  card.reset()
  const blank = { open: false, status: 'ready', info: null, mine: null, at: null }
  assert.deepEqual(card.use.getState(), blank)
  calls[0].resolve(info())
  await settle()
  assert.deepEqual(card.use.getState(), blank, "the last player's signature is nobody's now")
  assert.equal(toasts.length, 0)
  // after the change, the new player's E signs anew
  card.press(SHRINE)
  assert.deepEqual(kinds(calls), ['sign', 'sign'])

  const r = rig({ signedIn: false })
  r.card.press(SHRINE)
  r.card.press(SHRINE)
  r.card.press(SHRINE)
  assert.deepEqual(kinds(r.calls), ['read', 'read'])
  r.calls[1].resolve(info({ total: 9, mine: false, recent: [] }))
  await settle()
  r.calls[0].resolve(info({ total: 8, mine: false, recent: [] }))
  await settle()
  assert.equal(r.card.use.getState().info?.total, 9, 'the older answer, coming last, changes nothing')
})

test('arriving reads the book in the background, so the prompt knows; never while the card is open or a call is out', async () => {
  const { card, calls, toasts } = rig()
  card.arrive()
  assert.deepEqual(kinds(calls), ['read'])
  assert.equal(card.use.getState().open, false)
  card.arrive()
  assert.equal(calls.length, 1, 'one call at a time')
  calls[0].resolve(info({ mine: true }))
  await settle()
  assert.equal(card.prompt(), READ, 'signed before: the prompt says read')
  assert.equal(card.use.getState().open, false, 'nothing shows')
  card.press(SHRINE)
  assert.deepEqual(kinds(calls), ['read', 'read'], 'E reads for a player who has signed')
  card.arrive()
  assert.equal(calls.length, 2, 'not while the card is open')
  assert.equal(toasts.length, 0)
  // E at the shrine while an arrival's read is out: a player who hasn't signed signs, and the read's answer is old news
  const r = rig()
  r.card.arrive()
  r.card.press(SHRINE)
  assert.deepEqual(kinds(r.calls), ['read', 'sign'])
  r.calls[1].resolve(info({ total: 6 }))
  await settle()
  r.calls[0].resolve(info({ total: 5, mine: false }))
  await settle()
  assert.equal(r.card.use.getState().info?.total, 6)
  assert.equal(r.card.use.getState().mine, true)
  assert.deepEqual(r.toasts, [signedToast(6)])
})
