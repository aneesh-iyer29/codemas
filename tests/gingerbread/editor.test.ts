/**
 * The editor store (gingerbread.md §3.6–§3.7, §9.3): every op undoes and redoes to the exact pieces at their exact
 * indices (shell changes too), a move is one op, the stacks hold 200, the draft autosaves after 500 ms and the card
 * asks only when a baked house differs, and Bake checks the body and the name, keeps the cooldown and tells the others.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyOp, createEditor, draftKey, type EditorDeps } from '../../src/features/gingerbread/editor.ts'
import {
  AUTOSAVE_MS,
  BAKE_COOLDOWN,
  K,
  S,
  UNDO_MAX,
  UNIT,
  houseHash,
  parsePiece,
  starter,
  type HouseBody,
  type PieceV1,
} from '../../src/features/gingerbread/format.ts'
import { canPlace, remapPieces, type SurfaceHit } from '../../src/features/gingerbread/surfaces.ts'
import { NAME_BLOCKED, NAME_EMPTY } from '../../src/features/gingerbread/moderation.ts'
import type { GbRow } from '../../src/features/gingerbread/types.ts'
import { localGingerbread } from '../../src/features/gingerbread/api.ts'
import { setNow } from '../../src/lib/clock.ts'
import { releaseAt } from '../../src/lib/config.ts'
import { fakeKernel } from './kernel.ts'

const row = (body: HouseBody, rev: number, name = 'Mint Nook'): GbRow => ({
  owner: 'local-me',
  username: 'me',
  name,
  hearts: 0,
  rev,
  created_at: '2026-12-15T00:00:00Z',
  body,
  mine: true,
  hearted: false,
  hidden: false,
})

/** An editor over a fake kernel, a fake backend, hand-run timers and a hand-moved clock. */
function rig(o: { mine?: GbRow | null; user?: string | null; slow?: boolean } = {}) {
  const { k, store } = fakeKernel({ user: o.user })
  const timers: (() => void)[] = []
  const events: [string, unknown][] = []
  const saves: [string, HouseBody][] = []
  let mine = o.mine ?? null
  let t = 1_000_000
  let release: (() => void) | null = null
  const deps: EditorDeps = {
    userId: () => k.userId(),
    kv: k.kv,
    api: {
      mine: async () => mine,
      save: async (name, body) => {
        if (o.slow) await new Promise<void>((r) => (release = r))
        saves.push([name, body])
        mine = row(body, (mine?.rev ?? 0) + 1, name)
        return { rev: mine.rev, created_at: mine.created_at, hidden: false }
      },
    },
    later: (f) => {
      timers.push(f)
      return () => {
        const i = timers.indexOf(f)
        if (i >= 0) timers.splice(i, 1)
      }
    },
    now: () => t,
    event: (n, p) => void events.push([n, p]),
  }
  const ed = createEditor(deps)
  return {
    ed,
    s: () => ed.getState(),
    store,
    timers,
    events,
    saves,
    draft: () => k.kv.read<unknown>(draftKey('local-me'), null),
    advance: (ms: number) => (t += ms),
    fire: () => timers.splice(0).forEach((f) => f()),
    release: () => release?.(),
  }
}

/** Hits on `surface` where a fresh `kind` fits the house, on the quarter-metre grid. */
function spots(h: HouseBody, kind: number, surface: number, us: number[], vs: number[]): SurfaceHit[] {
  const out: SurfaceHit[] = []
  for (const u of us)
    for (const v of vs) {
      const p = parsePiece(h.shell, [kind, surface, Math.round(u / UNIT), Math.round(v / UNIT), 0, 0])
      if (p && canPlace(h, p).ok) out.push({ surface, u, v, t: 1 })
    }
  return out
}
const grid = (a: number, b: number) => Array.from({ length: Math.round((b - a) / 0.25) + 1 }, (_, i) => a + i * 0.25)
const pieces = (h: HouseBody) => JSON.stringify(h.pieces)

test('add, remove and set undo and redo to the exact pieces at their exact indices', async () => {
  const r = rig()
  await r.s().open(1)
  assert.equal(r.s().status, 'new')
  r.s().setKind(K.gumdrop)
  const board = spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))
  assert.ok(board.length > 20, `${board.length} board spots`)
  const states = [pieces(r.s().house)]
  for (const hit of [board[0], board[5], board[10]]) {
    assert.deepEqual(r.s().place(hit), { ok: true })
    states.push(pieces(r.s().house))
  }
  assert.equal(r.s().house.pieces.length, 3)
  assert.equal(r.s().status, 'draft')
  // the middle one goes, then the first is recoloured
  const middle = r.s().house.pieces[1]
  r.s().select(2)
  r.s().remove(1)
  assert.equal(r.s().selected, 1, 'the selection follows its piece')
  states.push(pieces(r.s().house))
  r.s().select(0)
  r.s().recolor(5)
  states.push(pieces(r.s().house))
  assert.equal(r.s().house.pieces[0][5], 5)
  assert.equal(r.s().undo.length, 5)
  for (let i = states.length - 2; i >= 0; i--) {
    r.s().undoOp()
    assert.equal(pieces(r.s().house), states[i], `undo to state ${i}`)
  }
  assert.equal(r.s().status, 'new', 'back to the starter')
  for (let i = 1; i < states.length; i++) {
    r.s().redoOp()
    assert.equal(pieces(r.s().house), states[i], `redo to state ${i}`)
  }
  r.s().undoOp()
  r.s().undoOp()
  assert.deepEqual(r.s().house.pieces[1], middle, 'the removed piece is back at its index')
  // a new op empties redo
  r.s().place(board[15])
  assert.equal(r.s().redo.length, 0)
})

test('the rules refuse a piece without an op, and Esc closes a sheet before it ends anything', async () => {
  const r = rig()
  await r.s().open(1)
  r.s().setKind(K.door)
  assert.deepEqual(r.s().place({ surface: S.board, u: 0, v: 2.5, t: 1 }), { ok: false, reason: 'surface' })
  r.s().setKind(K.gumdrop)
  const [hit] = spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))
  assert.deepEqual(r.s().place(hit), { ok: true })
  assert.deepEqual(r.s().place(hit), { ok: false, reason: 'dup' })
  assert.equal(r.s().undo.length, 1)
  assert.equal(r.s().escape(), false)
  r.s().setSheet('startOver')
  assert.equal(r.s().escape(), true)
  assert.equal(r.s().sheet, null)
  assert.equal(r.s().escape(), false)
})

test('a move is one set, committed on release; a cancelled move leaves nothing', async () => {
  const r = rig()
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  const board = spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))
  r.s().place(board[0])
  const before = r.s().house.pieces[0]
  for (const hit of [board[3], board[4], board[6]]) assert.deepEqual(r.s().move(0, hit), { ok: true })
  assert.equal(r.s().undo.length, 1, 'no op while the pointer is down')
  r.s().commitMove()
  assert.equal(r.s().undo.length, 2)
  const op = r.s().undo[1]
  assert.ok(op.t === 'set' && op.i === 0)
  assert.deepEqual(op.before, before)
  r.s().undoOp()
  assert.deepEqual(r.s().house.pieces[0], before)
  r.s().move(0, board[8])
  r.s().cancelMove()
  assert.deepEqual(r.s().house.pieces[0], before)
  assert.equal(r.s().undo.length, 1)
  // an op during a move commits the move first
  r.s().move(0, board[8])
  r.s().select(0)
  r.s().recolor(3)
  assert.deepEqual(r.s().undo.map((o) => o.t), ['add', 'set', 'set'])
})

test('rotate and recolour change the selected piece, or the next one when nothing is selected', async () => {
  const r = rig()
  await r.s().open(1)
  r.s().setKind(K.cane)
  r.s().rotate(-1)
  r.s().recolor(4)
  assert.equal(r.s().rot, 7)
  assert.equal(r.s().color, 4)
  const [hit] = spots(r.s().house, K.cane, S.board, grid(-3, 3), grid(-3, 3))
  r.s().place(hit)
  assert.equal(r.s().house.pieces[0][4], 7)
  assert.equal(r.s().house.pieces[0][5], 4)
  r.s().select(0)
  r.s().rotate(1)
  assert.equal(r.s().house.pieces[0][4], 0)
  r.s().recolor(4)
  assert.equal(r.s().undo.length, 2, 'the same colour is no op')
})

test('a shell change is one op: undo puts back every removed and nudged piece at its index', async () => {
  const r = rig()
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  const wall = spots(r.s().house, K.gumdrop, S.front, grid(-1.75, 1.75), [1.0])
  assert.ok(wall.length >= 10, `${wall.length} wall spots`)
  for (const hit of wall) r.s().place(hit)
  r.s().setKind(K.cane)
  for (const hit of spots(r.s().house, K.cane, S.board, [-2.5, 2.5], [2.0])) r.s().place(hit)
  const before = r.s().house
  const want = remapPieces(before.shell, { ...before.shell, w: 5 }, before.pieces)
  assert.ok(want.removed.length > 0 && want.moved > 0, `removed ${want.removed.length}, moved ${want.moved}`)
  assert.deepEqual(r.s().setShell({ w: 5 }), { removed: want.removed.length })
  assert.equal(r.s().house.shell.w, 5)
  assert.equal(pieces(r.s().house), JSON.stringify(want.pieces))
  r.s().undoOp()
  assert.equal(JSON.stringify(r.s().house), JSON.stringify(before))
  r.s().redoOp()
  assert.equal(pieces(r.s().house), JSON.stringify(want.pieces))
  // the same shell again is no op; a round plan takes a round roof
  const n = r.s().undo.length
  assert.deepEqual(r.s().setShell({ w: 5 }), { removed: 0 })
  assert.equal(r.s().undo.length, n)
  r.s().setShell({ plan: 'round' })
  assert.ok(['cone', 'dome'].includes(r.s().house.shell.roof))
})

test('starters and start over are undoable replaces; applyOp never changes its arguments', async () => {
  const r = rig()
  await r.s().open(1)
  r.s().applyStarter('tower')
  assert.equal(r.s().house.shell.plan, 'round')
  r.s().applyStarter('blank')
  r.s().undoOp()
  assert.equal(r.s().house.shell.plan, 'round')
  r.s().undoOp()
  assert.equal(houseHash(r.s().house), houseHash(starter('blank')))
  const h = starter('cottage')
  const frozen = JSON.stringify(h)
  const p: PieceV1 = [K.gumdrop, S.board, 0, 20, 0, 1]
  const op = { t: 'add' as const, i: 0, p }
  const after = applyOp(h, op)
  after.pieces[0][5] = 9
  assert.equal(JSON.stringify(h), frozen)
  assert.deepEqual(op.p, [K.gumdrop, S.board, 0, 20, 0, 1])
  assert.equal(JSON.stringify(applyOp(applyOp(h, op), op, true)), frozen)
})

test('the stacks hold 200 operations', async () => {
  const r = rig()
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  const [hit] = spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))
  r.s().place(hit)
  r.s().select(0)
  for (let i = 0; i < 260; i++) r.s().recolor(i % 2 ? 1 : 2)
  assert.equal(r.s().undo.length, UNDO_MAX)
  for (let i = 0; i < 300; i++) r.s().undoOp()
  assert.equal(r.s().redo.length, UNDO_MAX)
  assert.equal(r.s().house.pieces.length, 1, 'the oldest ops are gone, so the piece stays')
})

test('the draft autosaves 500 ms after the last change, and close writes it at once', async () => {
  const r = rig()
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  const board = spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))
  r.s().place(board[0])
  r.s().place(board[1])
  assert.equal(r.timers.length, 1, 'one save waiting, moved on by each change')
  assert.equal(r.draft(), null)
  r.fire()
  const d = r.draft() as { house: HouseBody; baseRev: number }
  assert.equal(d.baseRev, 0)
  assert.equal(JSON.stringify(d.house.pieces), pieces(r.s().house))
  r.s().place(board[2])
  r.s().close()
  assert.equal(r.timers.length, 0)
  assert.equal((r.draft() as { house: HouseBody }).house.pieces.length, 3)
  assert.equal(AUTOSAVE_MS, 500)
})

test('open: the draft card asks only when a baked house differs; keep it (undoable) or drop it', async () => {
  // nothing baked: the draft is the house
  const a = rig()
  await a.s().open(1)
  a.s().setKind(K.gumdrop)
  a.s().place(spots(a.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  a.s().close()
  const drafted = a.s().house
  const b = rig()
  b.store.clear()
  for (const [key, v] of a.store) b.store.set(key, v)
  await b.s().open(2)
  assert.equal(b.s().sheet, null)
  assert.equal(b.s().status, 'draft')
  assert.equal(houseHash(b.s().house), houseHash(drafted))
  // a baked house and a different draft: the card, with the baked house under it
  const baked = starter('chalet')
  const c = rig({ mine: row(baked, 3) })
  for (const [key, v] of a.store) c.store.set(key, v)
  await c.s().open(1)
  assert.equal(c.s().sheet, 'draft')
  assert.equal(houseHash(c.s().house), houseHash(baked))
  assert.equal(c.s().status, 'baked')
  assert.equal(c.s().name, 'Mint Nook')
  c.s().keepDraft()
  assert.equal(houseHash(c.s().house), houseHash(drafted))
  assert.equal(c.s().status, 'draft')
  c.s().undoOp()
  assert.equal(houseHash(c.s().house), houseHash(baked))
  // dropping it forgets it, so the card doesn't come back
  const d = rig({ mine: row(baked, 3) })
  for (const [key, v] of a.store) d.store.set(key, v)
  await d.s().open(1)
  d.s().dropDraft()
  assert.equal(d.s().sheet, null)
  assert.equal(d.draft(), null)
  await d.s().open(1)
  assert.equal(d.s().sheet, null)
  // a draft that is the baked house asks nothing
  const e = rig({ mine: row(drafted, 1) })
  for (const [key, v] of a.store) e.store.set(key, v)
  await e.s().open(1)
  assert.equal(e.s().sheet, null)
  assert.equal(e.s().status, 'baked')
})

test('bake: the name checks, then the save; the cooldown, the event, and the draft goes', async () => {
  const r = rig()
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  const board = spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))
  r.s().place(board[0])
  r.fire()
  assert.ok(r.draft())
  assert.deepEqual(await r.s().bake('   '), { ok: false, error: 'BAD_NAME', message: NAME_EMPTY })
  assert.deepEqual(await r.s().bake('www.mint.com'), { ok: false, error: 'NAME_NOT_ALLOWED', message: NAME_BLOCKED })
  assert.equal(r.saves.length, 0)
  assert.deepEqual(await r.s().bake('  Mint   Nook '), { ok: true, rev: 1, hidden: false })
  assert.equal(r.s().status, 'baked')
  assert.equal(r.s().name, 'Mint Nook')
  assert.deepEqual(r.events, [['gb', { o: 'local-me', r: 1 }]])
  assert.equal(r.draft(), null, 'a baked house needs no draft')
  // one bake per 10 s, without asking the server
  r.s().place(board[1])
  assert.deepEqual(await r.s().bake('Mint Nook'), { ok: false, error: 'RATE_LIMITED' })
  assert.equal(r.saves.length, 1)
  r.advance(BAKE_COOLDOWN)
  assert.deepEqual(await r.s().bake('Mint Nook'), { ok: true, rev: 2, hidden: false })
  // signed out: nothing to bake as
  const out = rig({ user: null })
  await out.s().open(1)
  assert.deepEqual(await out.s().bake('Mint Nook'), { ok: false, error: 'NOT_SIGNED_IN' })
})

test('edits made while it bakes stay a draft, and a second bake waits its turn', async () => {
  const r = rig({ slow: true })
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  const board = spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))
  r.s().place(board[0])
  const baking = r.s().bake('Mint Nook')
  assert.equal(r.s().status, 'baking')
  // an edit before anything else runs: the bake keeps the house as it was when pressed
  r.s().place(board[1])
  assert.equal(r.s().status, 'baking')
  assert.deepEqual(await r.s().bake('Mint Nook'), { ok: false, error: 'BUSY' })
  await new Promise((res) => setImmediate(res))
  r.release()
  assert.deepEqual(await baking, { ok: true, rev: 1, hidden: false })
  assert.equal(r.saves[0][1].pieces.length, 1, 'the house as it was when Bake was pressed')
  assert.equal(r.s().status, 'draft')
  r.fire()
  assert.equal((r.draft() as { baseRev: number }).baseRev, 1)
})

test('over the local backend: a bake reads back as the baked house, and opening again asks nothing', async () => {
  const { k } = fakeKernel()
  const timers: (() => void)[] = []
  const deps: EditorDeps = {
    userId: () => k.userId(),
    kv: k.kv,
    api: localGingerbread(k),
    later: (f) => (timers.push(f), () => {}),
    now: () => 1_000_000,
    event: () => {},
  }
  setNow(new Date(releaseAt(1).getTime() - 60_000))
  try {
    const ed = createEditor(deps)
    await ed.getState().open(1)
    ed.getState().setKind(K.gumdrop)
    ed.getState().place(spots(ed.getState().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
    assert.deepEqual(await ed.getState().bake('Mint Nook'), { ok: false, error: 'NOT_RELEASED' }, 'the server says when')
    assert.equal(ed.getState().status, 'draft')
    setNow(new Date(releaseAt(1).getTime() + 3_600_000))
    assert.deepEqual(await ed.getState().bake('Mint Nook'), { ok: true, rev: 1, hidden: false })
    const mine = await deps.api.mine()
    assert.equal(mine?.name, 'Mint Nook')
    assert.equal(houseHash(mine!.body), houseHash(ed.getState().house))
    const again = createEditor(deps)
    await again.getState().open(1)
    assert.equal(again.getState().sheet, null)
    assert.equal(again.getState().status, 'baked')
    assert.deepEqual(again.getState().baked, { rev: 1, hash: houseHash(mine!.body) })
  } finally {
    setNow(new Date())
  }
})
