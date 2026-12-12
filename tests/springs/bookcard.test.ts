/**
 * The visitors' book card's state, prompt and copy (src/features/springs/book.ts; springs.md §7.1–§7.3) against a
 * stand-in book whose answers the test hands out: what E at the shrine does signed in and signed out, the toast, the
 * refusals that read instead, walking away, answers that come late or for another player, and coming to the shrine.
 * Then where the book lies (sites.ts's BOOK_SITE): at the hokora by the pond, its prompt reaching the front of the
 * plinth and not its back.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { BookApi, BookInfo } from '../../src/features/springs/api.ts'
import { book, BOOK_CLOSE_R, BOOK_RESTING, bookCard, bookLines, shrinePrompt, signedToast } from '../../src/features/springs/book.ts'
import { BOOK_SITE, GREAT, SHRINE_FACE_UV, SHRINE_UV } from '../../src/features/springs/sites.ts'
import { layout, P, yawUV } from '../../src/world/sectors/springs/layout.ts'
import { CAPSULE_R } from '../../src/activity/standSpot.ts'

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
const CLOSE = "Close the visitors' book"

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
  // "here", not the design's "up here": the book lies by the pond until the summit is built
  assert.deepEqual(signedToast(1), { title: "You signed the visitors' book", body: "You're the first to make it here.", tone: 'plain' })
  assert.equal(signedToast(2).body, '2 people have made it here.')
  assert.equal(signedToast(12345).body, '12,345 people have made it here.')
  assert.equal(BOOK_RESTING, 'The book is resting. Try again in a moment.')
  // the page's card: nobody is signed in here
  assert.equal(book.prompt(), READ)
})

test('E at the shrine signs for a signed-in player and toasts once; E again closes; the next E reads', async () => {
  const { card, calls, toasts } = rig()
  assert.equal(card.prompt(), SIGN)
  card.press(SHRINE)
  assert.deepEqual(card.use.getState(), { open: true, status: 'loading', info: null, mine: null, at: SHRINE }, 'the card opens at once')
  assert.equal(card.prompt(), CLOSE)
  assert.deepEqual(kinds(calls), ['sign'])
  const a = info({ total: 4 })
  calls[0].resolve(a)
  await settle()
  assert.deepEqual(card.use.getState(), { open: true, status: 'ready', info: a, mine: true, at: SHRINE })
  assert.deepEqual(toasts, [signedToast(4)])
  assert.equal(card.prompt(), CLOSE, 'while the card is open, E closes it')
  card.press(SHRINE)
  assert.equal(card.use.getState().open, false, 'E again closes it')
  assert.equal(card.prompt(), READ)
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
    card.close()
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
  const out = rig({ signedIn: false })
  out.card.arrive()
  assert.equal(out.calls.length, 0, 'signed out, the prompt says read anyway: no call')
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

test("the book lies at the hokora by the pond: its prompt reaches the plinth's front, not its back", () => {
  const L = layout()
  const at = P(SHRINE_UV[0], SHRINE_UV[1])
  assert.ok(Math.abs(L.shrine.x - at.x) < 1e-9 && Math.abs(L.shrine.z - at.z) < 1e-9, `layout.ts's shrine moved: (${L.shrine.x}, ${L.shrine.z})`)
  assert.ok(Math.abs(L.shrine.ry - yawUV(SHRINE_FACE_UV[0], SHRINE_FACE_UV[1])) < 1e-9, `layout.ts's shrine turned: ${L.shrine.ry}`)
  // shrine-local (x across, z out of its front) to the world, as landmarks.tsx's localToWorld
  const c = Math.cos(L.shrine.ry), s = Math.sin(L.shrine.ry)
  const world = (lx: number, lz: number) => ({ x: L.shrine.x + lx * c + lz * s, z: L.shrine.z - lx * s + lz * c })
  const reach = (lx: number, lz: number) => {
    const p = world(lx, lz)
    return Math.hypot(p.x - BOOK_SITE.x, p.z - BOOK_SITE.z)
  }
  // the plinth's collider: half-widths 1.3 across and 1.0 deep round local z −0.05 (SpringsSector.tsx)
  const front = 0.95 + CAPSULE_R, back = -1.05 - CAPSULE_R, side = 1.3 + CAPSULE_R
  assert.ok(reach(0, 1) < 1e-9, 'the prompt reaches from the front edge of the plinth')
  for (const lx of [-1, 0, 1]) assert.ok(reach(lx, front) < BOOK_SITE.reach, `standing at its front (${lx}): ${reach(lx, front)}`)
  assert.ok(reach(0, front + 1.2) < BOOK_SITE.reach, 'a step back from the front still reads it')
  assert.ok(reach(0, back) > BOOK_SITE.reach + 0.5, `behind it: ${reach(0, back)}`)
  assert.ok(reach(side, -0.5) > BOOK_SITE.reach, `beside its back half: ${reach(side, -0.5)}`)
  // the card stays open within the prompt's reach and closes a step or two past it
  assert.ok(BOOK_CLOSE_R > BOOK_SITE.reach + 1)
  // coming toward the shrine reads the book before the prompt shows, and the springs Hud is mounted by then (entry.ts
  // anchors it 240 m round the geyser)
  assert.ok(BOOK_SITE.near > BOOK_SITE.reach + 5 && BOOK_SITE.far > BOOK_SITE.near + 5)
  assert.ok(Math.hypot(BOOK_SITE.x - GREAT.x, BOOK_SITE.z - GREAT.z) + BOOK_SITE.far < 240)
})
