/**
 * The editor store (gingerbread.md §3.6–§3.7, §9.3): every op undoes and redoes to the exact pieces at their exact
 * indices (shell changes too), a move is one op, the stacks hold 200, the draft autosaves after 500 ms and the card
 * asks only when a baked house differs, and Bake checks the body and the name, keeps the cooldown and tells the others.
 * The table holds one player's house: a change of player reopens it (edits still waiting for their autosave go to the
 * player who made them), and a bake that lands late changes only its own player's table. What was begun on the table
 * while open() read goes with the house it replaces, and a reopen whose read went out before a bake landed loads the
 * baked house.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyOp, createEditor, draftKey, lineShape, type EditorDeps } from '../../src/features/gingerbread/editor.ts'
import {
  AUTOSAVE_MS,
  BAKE_COOLDOWN,
  K,
  S,
  UNDO_MAX,
  UNIT,
  houseHash,
  parsePiece,
  parseHouse,
  starter,
  type HouseBody,
  type PieceV1,
} from '../../src/features/gingerbread/format.ts'
import {
  canPlace,
  lineEnd,
  lineLength,
  remapPieces,
  surfaceSpan,
  wrapSpan,
  type SurfaceHit,
} from '../../src/features/gingerbread/surfaces.ts'
import { NAME_BLOCKED, NAME_EMPTY } from '../../src/features/gingerbread/moderation.ts'
import type { GbRow } from '../../src/features/gingerbread/types.ts'
import { localGingerbread } from '../../src/features/gingerbread/api.ts'
import { setNow } from '../../src/lib/clock.ts'
import { releaseAt } from '../../src/lib/config.ts'
import { fakeKernel } from './kernel.ts'

const row = (body: HouseBody, rev: number, name = 'Mint Nook', owner = 'local-me'): GbRow => ({
  owner,
  username: owner.replace(/^local-/, ''),
  name,
  hearts: 0,
  rev,
  created_at: '2026-12-15T00:00:00Z',
  body,
  mine: true,
  hearted: false,
  hidden: false,
})

/**
 * An editor over a fake kernel, a fake backend, hand-run timers and a hand-moved clock. The backend holds each
 * player's baked house and saves for the player signed in when the save was sent; `become` changes the player, and
 * `tell` is kernel.onUser hearing it.
 */
type RigOptions = {
  mine?: GbRow | null
  rows?: GbRow[]
  user?: string | null
  slow?: boolean
  slowMine?: boolean
  // a slow load reads the row when it answers, as a server that took the request late would
  lateRead?: boolean
}
function rig(o: RigOptions = {}) {
  const { k, store, setUser } = fakeKernel({ user: o.user })
  const timers: (() => void)[] = []
  const events: [string, unknown][] = []
  const saves: [string, HouseBody, string][] = []
  const rows = new Map<string, GbRow>((o.rows ?? []).map((r) => [r.owner, r]))
  if (o.mine) rows.set('local-me', o.mine)
  const subs = new Set<(id: string | null) => void>()
  // slow saves waiting for release(), slow loads waiting for letMine()
  const held: (() => void)[] = []
  const gates: (() => void)[] = []
  let mineCalls = 0
  // the next load fails (after its gate, with slowMine)
  let failNext = false
  let t = 1_000_000
  const deps: EditorDeps = {
    userId: () => k.userId(),
    kv: k.kv,
    api: {
      mine: async () => {
        mineCalls++
        const who = k.userId()
        // read when the request goes out, as the server does
        const snap = who ? (rows.get(who) ?? null) : null
        const fail = failNext
        failNext = false
        if (o.slowMine) await new Promise<void>((r) => gates.push(r))
        if (fail) throw new Error('offline')
        return o.lateRead && who ? (rows.get(who) ?? null) : snap
      },
      save: async (name, body) => {
        const who = k.userId()!
        if (o.slow) await new Promise<void>((r) => held.push(r))
        saves.push([name, body, who])
        const r = row(body, (rows.get(who)?.rev ?? 0) + 1, name, who)
        rows.set(who, r)
        return { rev: r.rev, created_at: r.created_at, hidden: false }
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
    onUser: (cb) => {
      subs.add(cb)
      return () => void subs.delete(cb)
    },
  }
  const ed = createEditor(deps)
  return {
    ed,
    s: () => ed.getState(),
    store,
    kv: k.kv,
    timers,
    events,
    saves,
    rows,
    draft: (uid = 'local-me') => k.kv.read<unknown>(draftKey(uid), null),
    advance: (ms: number) => (t += ms),
    fire: () => timers.splice(0).forEach((f) => f()),
    release: () => held.shift()?.(),
    letMine: (i = 0) => gates.splice(i, 1)[0]?.(),
    mineCalls: () => mineCalls,
    failNext: () => void (failNext = true),
    become: (u: string | null) => setUser(u),
    tell: () => subs.forEach((cb) => cb(k.userId())),
    listening: () => subs.size,
  }
}
const tick = () => new Promise((res) => setImmediate(res))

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

test('over localGingerbread (in memory, not Supabase): a bake reads back, and opening again asks nothing', async () => {
  const { k } = fakeKernel()
  const timers: (() => void)[] = []
  const deps: EditorDeps = {
    userId: () => k.userId(),
    kv: k.kv,
    api: localGingerbread(k),
    later: (f) => (timers.push(f), () => {}),
    now: () => 1_000_000,
    event: () => {},
    onUser: () => () => {},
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

test("a change of player reopens the table, and Bake never saves one player's house as another's", async () => {
  const tower = starter('tower')
  // A decorates, then B is signed in: until the table hears it, Bake refuses and nothing is written for anyone
  const r = rig({ user: 'local-a', rows: [row(tower, 7, 'Bee House', 'local-b')] })
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  r.s().place(spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  r.become('local-b')
  assert.deepEqual(await r.s().bake('Mint Nook'), { ok: false, error: 'PLAYER_CHANGED' })
  r.fire()
  assert.equal(r.draft('local-a'), null, 'no draft once the player changed')
  assert.equal(r.draft('local-b'), null)
  // it hears it: B's house, at the same station
  r.tell()
  await tick()
  assert.equal(houseHash(r.s().house), houseHash(tower))
  assert.equal(r.s().name, 'Bee House')
  assert.equal(r.s().station, 1)
  assert.equal(r.s().undo.length, 0)
  r.s().place(spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  assert.deepEqual(await r.s().bake('Bee House'), { ok: true, rev: 8, hidden: false })
  const saved = r.saves.map(([, b, who]) => [who, b.shell, b.pieces.length])
  assert.deepEqual(saved, [['local-b', tower.shell, tower.pieces.length + 1]])
  // opened before the first sign-in check: the starter is nobody's, and A's real house loads
  const chalet = starter('chalet')
  const n = rig({ user: null, rows: [row(chalet, 4, 'Old', 'local-a')] })
  await n.s().open(2)
  n.s().setKind(K.gumdrop)
  n.s().place(spots(n.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  n.become('local-a')
  assert.deepEqual(await n.s().bake('Mint Nook'), { ok: false, error: 'PLAYER_CHANGED' })
  n.tell()
  await tick()
  assert.equal(houseHash(n.s().house), houseHash(chalet))
  assert.deepEqual(n.s().baked, { rev: 4, hash: houseHash(chalet) })
  assert.equal(n.s().name, 'Old')
  assert.equal(n.s().status, 'baked')
  assert.equal(n.s().station, 2)
  assert.equal(n.saves.length, 0)
  // a notice for the player it already holds changes nothing (the undo history stays)
  n.s().place(spots(n.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  const calls = n.mineCalls()
  n.tell()
  await tick()
  assert.equal(n.mineCalls(), calls)
  assert.equal(n.s().undo.length, 1)
  // closed, it stops following the player
  assert.equal(n.listening(), 1)
  n.s().close()
  assert.equal(n.listening(), 0)
})

test('a change of player heard before the autosave: the edits waiting for it go to the player who made them', async () => {
  const r = rig({ user: 'local-a' })
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  r.s().place(spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  const edited = pieces(r.s().house)
  assert.equal(r.draft('local-a'), null, 'not written yet')
  r.become('local-b')
  r.tell()
  await tick()
  const d = r.draft('local-a') as { house: HouseBody; baseRev: number }
  assert.equal(JSON.stringify(d.house.pieces), edited, "A's last edits are A's draft")
  assert.equal(d.baseRev, 0)
  assert.equal(r.draft('local-b'), null, 'nothing for B')
  assert.equal(r.timers.length, 0, 'no autosave left over')
  assert.equal(houseHash(r.s().house), houseHash(starter('blank')), "B's table")
  // signed out (an expired session): the same
  r.s().place(spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  const b = pieces(r.s().house)
  r.become(null)
  r.tell()
  await tick()
  assert.equal(JSON.stringify((r.draft('local-b') as { house: HouseBody }).house.pieces), b)
  assert.equal(r.timers.length, 0)
})

test("a bake landing after a close or a reopen changes only its own player's table", async () => {
  // A bakes and closes, B opens, then A's bake lands
  const tower = starter('tower')
  const r = rig({ user: 'local-a', slow: true, rows: [row(tower, 7, 'Bee House', 'local-b')] })
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  r.s().place(spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  const a = r.s().bake('Ay Nook')
  r.s().close()
  r.become('local-b')
  await r.s().open(1)
  assert.equal(r.s().status, 'baked', "B's table isn't baking A's house")
  assert.deepEqual(await r.s().bake('Bee House'), { ok: false, error: 'BUSY' }, 'one bake at a time on a device')
  r.release()
  assert.deepEqual(await a, { ok: true, rev: 1, hidden: false })
  assert.equal(r.rows.get('local-a')?.name, 'Ay Nook', "A's bake is A's")
  assert.deepEqual(r.s().baked, { rev: 7, hash: houseHash(tower) })
  assert.equal(r.s().name, 'Bee House')
  assert.equal(r.s().status, 'baked')
  r.s().setKind(K.gumdrop)
  r.s().place(spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  r.fire()
  assert.equal((r.draft('local-b') as { baseRev: number }).baseRev, 7, "B's draft is based on B's rev")
  // the same player closes and opens again while their bake is under way: still theirs, still baking
  const q = rig({ slow: true })
  await q.s().open(1)
  q.s().setKind(K.gumdrop)
  q.s().place(spots(q.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  const first = q.s().bake('Mint Nook')
  q.s().close()
  await q.s().open(1)
  assert.equal(q.s().status, 'baking')
  assert.deepEqual(await q.s().bake('Mint Nook'), { ok: false, error: 'BUSY' })
  q.release()
  assert.deepEqual(await first, { ok: true, rev: 1, hidden: false })
  assert.equal(q.saves.length, 1)
  assert.deepEqual(q.s().baked, { rev: 1, hash: houseHash(q.saves[0][1]) })
  assert.equal(houseHash(q.s().house), houseHash(q.saves[0][1]))
  assert.equal(q.s().status, 'baked')
  assert.equal(q.s().sheet, null)
  assert.equal(q.draft(), null)
})

test('opened again before its bake landed, the card about the draft it baked closes when it lands', async () => {
  const chalet = starter('chalet')
  const reopen = async (edit: boolean) => {
    const r = rig({ slow: true, mine: row(chalet, 3) })
    await r.s().open(1)
    r.s().setKind(K.gumdrop)
    r.s().place(spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
    const body = r.s().house
    const baking = r.s().bake('Mint Nook')
    r.s().close()
    await r.s().open(1)
    assert.equal(r.s().sheet, 'draft', 'the server still has rev 3, so the card asks about the draft')
    assert.equal(houseHash(r.s().house), houseHash(chalet))
    if (edit) r.s().setShell({ w: r.s().house.shell.w + 1 })
    r.release()
    assert.deepEqual(await baking, { ok: true, rev: 4, hidden: false })
    return { r, body }
  }
  const { r, body } = await reopen(false)
  assert.equal(r.s().sheet, null)
  assert.equal(r.s().pending, null)
  assert.equal(houseHash(r.s().house), houseHash(body))
  assert.deepEqual(r.s().baked, { rev: 4, hash: houseHash(body) })
  assert.equal(r.s().status, 'baked')
  assert.equal(r.draft(), null)
  // something done on the table since it opened: the card stays for the player to answer
  const kept = await reopen(true)
  assert.equal(kept.r.s().sheet, 'draft')
  assert.equal(houseHash(kept.r.s().pending!), houseHash(kept.body))
  assert.equal(kept.r.s().status, 'draft')
})

test('the autosave never keeps a move preview, and close cancels a move', async () => {
  const r = rig()
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  const board = spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))
  r.s().place(board[0])
  const placed = r.s().house.pieces[0]
  assert.deepEqual(r.s().move(0, board[20]), { ok: true })
  assert.notDeepEqual(r.s().house.pieces[0], placed, 'the preview')
  r.fire()
  assert.deepEqual((r.draft() as { house: HouseBody }).house.pieces[0], placed, 'the autosave falls due mid-move')
  r.s().cancelMove()
  r.s().close()
  const again = rig()
  for (const [key, v] of r.store) again.store.set(key, v)
  await again.s().open(1)
  assert.deepEqual(again.s().house.pieces[0], placed)
  // closing during a move puts the piece back, with nothing added to undo
  await r.s().open(1)
  r.s().move(0, board[20])
  r.s().close()
  assert.deepEqual(r.s().house.pieces[0], placed)
  assert.equal(r.s().undo.length, 0)
})

test('Esc on the draft card keeps editing the draft; unanswered, the card lets nothing write over it', async () => {
  const a = rig()
  await a.s().open(1)
  a.s().setKind(K.gumdrop)
  a.s().place(spots(a.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  a.s().close()
  const drafted = a.s().house
  const baked = starter('chalet')
  // Esc answers Keep editing: the draft goes on the table (undoable), and the autosave then writes it
  const b = rig({ mine: row(baked, 3) })
  for (const [key, v] of a.store) b.store.set(key, v)
  await b.s().open(1)
  assert.equal(b.s().sheet, 'draft')
  assert.equal(b.s().escape(), true)
  assert.equal(b.s().sheet, null)
  assert.equal(b.s().pending, null)
  assert.equal(houseHash(b.s().house), houseHash(drafted))
  b.fire()
  assert.equal(houseHash(parseHouse((b.draft() as { house: unknown }).house)!), houseHash(drafted))
  assert.equal(b.s().escape(), false, 'the next Esc leaves')
  // with the card up, an edit (an undo, a key) and leaving keep last visit's draft as it was
  const c = rig({ mine: row(baked, 3) })
  for (const [key, v] of a.store) c.store.set(key, v)
  const stored = JSON.stringify(c.draft())
  await c.s().open(1)
  assert.equal(c.s().sheet, 'draft')
  c.s().setKind(K.gumdrop)
  c.s().place(spots(c.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[1])
  c.fire()
  assert.equal(JSON.stringify(c.draft()), stored, 'the autosave writes nothing while the card asks')
  c.s().close()
  assert.equal(JSON.stringify(c.draft()), stored, 'nor does leaving')
  await c.s().open(1)
  assert.equal(c.s().sheet, 'draft', 'next time the card asks again')
})

test('under the card an undo back to the baked house deletes no draft; the question goes with the card', async () => {
  const a = rig()
  await a.s().open(1)
  a.s().setKind(K.gumdrop)
  a.s().place(spots(a.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  a.s().close()
  const baked = starter('chalet')
  const again = () => {
    const r = rig({ mine: row(baked, 3) })
    for (const [key, v] of a.store) r.store.set(key, v)
    return r
  }
  // with the card up, a piece placed and taken back leaves the baked house on the table: the draft must outlive the
  // autosave and leaving (the delete that clears a draft equal to the baked house must not run under the card)
  const b = again()
  const stored = JSON.stringify(b.draft())
  await b.s().open(1)
  assert.equal(b.s().sheet, 'draft')
  b.s().setKind(K.gumdrop)
  b.s().place(spots(b.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[1])
  b.s().undoOp()
  assert.equal(houseHash(b.s().house), houseHash(baked))
  b.fire()
  assert.equal(JSON.stringify(b.draft()), stored, 'the autosave deleted the draft under the card')
  b.s().close()
  assert.equal(JSON.stringify(b.draft()), stored, 'leaving deleted it')
  // another sheet or a starter takes the card away: its question goes too, and the autosave writes again
  for (const off of [(s: ReturnType<typeof b.s>) => s.setSheet('name'), (s: ReturnType<typeof b.s>) => s.applyStarter('cottage')]) {
    const c = again()
    await c.s().open(1)
    assert.equal(c.s().sheet, 'draft')
    off(c.s())
    assert.equal(c.s().pending, null, 'the card went, its question stayed')
    c.s().setKind(K.gumdrop)
    c.s().place(spots(c.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[2])
    c.fire()
    assert.equal(houseHash(parseHouse((c.draft() as { house: unknown }).house)!), houseHash(c.s().house), 'the autosave stayed off')
  }
})

test('the draft card never forgets the draft of a player it was not opened for', async () => {
  const r = rig({ user: 'local-a', rows: [row(starter('chalet'), 3, 'Mint Nook', 'local-a')] })
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  r.s().place(spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  r.s().close()
  await r.s().open(1)
  assert.equal(r.s().sheet, 'draft')
  r.become('local-b')
  r.s().dropDraft()
  assert.equal(r.s().sheet, null)
  assert.ok(r.draft('local-a'), "A's draft stays")
})

test('a move commits as one set that empties redo, and moving another piece commits the first', async () => {
  const r = rig()
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  const board = spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))
  r.s().place(board[0])
  r.s().place(board[1])
  r.s().undoOp()
  assert.equal(r.s().redo.length, 1)
  r.s().move(0, board[20])
  r.s().commitMove()
  assert.equal(r.s().redo.length, 0)
  assert.deepEqual(r.s().undo.map((op) => op.t), ['add', 'set'])
  assert.deepEqual(r.s().place(board[1]), { ok: true })
  r.s().move(0, board[30])
  r.s().move(1, board[40])
  assert.deepEqual(r.s().undo.map((op) => op.t), ['add', 'set', 'add', 'set'], 'the first move is its own set')
  r.s().commitMove()
  assert.deepEqual(r.s().undo.map((op) => op.t), ['add', 'set', 'add', 'set', 'set'])
  const last = r.s().undo[4]
  assert.ok(last.t === 'set' && last.i === 1)
})

test('open writes a waiting draft first, reads drafts as the backends do, and an older open never wins', async () => {
  const r = rig()
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  r.s().place(spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  assert.equal(r.draft(), null)
  const reopening = r.s().open(2)
  assert.equal((r.draft() as { house: HouseBody }).house.pieces.length, 1, 'written before anything loads')
  assert.equal(r.timers.length, 0)
  await reopening
  assert.equal(r.s().house.pieces.length, 1)
  // through keepOnShell, as both backends read a body: two windows in one place keep the first
  const blank = starter('blank')
  const w = spots(blank, K.window, S.front, grid(-3, 3), grid(-3, 3))[0]
  const win = parsePiece(blank.shell, [K.window, S.front, Math.round(w.u / UNIT), Math.round(w.v / UNIT), 0, 0])!
  const two = { v: 1, shell: blank.shell, pieces: [win, win] }
  assert.equal(parseHouse(two)?.pieces.length, 2, 'parseHouse alone keeps both')
  const d = rig()
  d.kv.write(draftKey('local-me'), { house: two, baseRev: 0 })
  await d.s().open(1)
  assert.deepEqual(d.s().house.pieces, [win])
  // A's load comes back after B's: B's table stays
  const rows = [row(starter('tower'), 7, 'Bee House', 'local-b'), row(starter('chalet'), 2, 'Ay Nook', 'local-a')]
  const o = rig({ user: 'local-a', slowMine: true, rows })
  const opening = o.s().open(1)
  o.become('local-b')
  const later = o.s().open(2)
  o.letMine(1)
  await later
  o.letMine(0)
  await opening
  assert.equal(o.s().name, 'Bee House')
  assert.equal(o.s().station, 2)
})

test("the bake cooldown is each player's own", async () => {
  const r = rig({ user: 'local-a' })
  const decorate = () => r.s().place(spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[0])
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  decorate()
  assert.deepEqual(await r.s().bake('Ay Nook'), { ok: true, rev: 1, hidden: false })
  r.become('local-b')
  r.tell()
  await tick()
  decorate()
  assert.deepEqual(await r.s().bake('Bee House'), { ok: true, rev: 1, hidden: false }, "A's cooldown isn't B's")
  r.become('local-a')
  r.tell()
  await tick()
  decorate()
  assert.deepEqual(await r.s().bake('Ay Nook'), { ok: false, error: 'RATE_LIMITED' })
  r.advance(BAKE_COOLDOWN)
  assert.deepEqual(await r.s().bake('Ay Nook'), { ok: true, rev: 2, hidden: false })
})

const gumdrop = (r: ReturnType<typeof rig>, n: number) => {
  r.s().setKind(K.gumdrop)
  return r.s().place(spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))[n]).ok
}

test('an edit made while open() reads goes with the old house, so the draft the card asks about stays', async () => {
  const r = rig({ mine: row(starter('chalet'), 3), slowMine: true })
  r.kv.write(draftKey('local-me'), { house: starter('tower'), baseRev: 3 })
  const first = r.s().open(1)
  r.letMine()
  await first
  assert.equal(r.s().sheet, 'draft')
  r.s().close()
  const again = r.s().open(1)
  // an edit on the table still shown while the read is out (the sign-in check finishing mid-edit, say)
  assert.equal(gumdrop(r, 0), true)
  assert.equal(r.timers.length, 1)
  r.letMine()
  await again
  assert.equal(r.s().sheet, 'draft')
  assert.equal(r.timers.length, 0, 'its autosave went with it')
  r.fire()
  assert.ok(r.draft(), 'the draft the card asks about')
  assert.equal(r.s().undo.length, 0)
})

test('a reopen whose read went out before a bake landed loads the baked house; a later read wins', async () => {
  const r = rig({ mine: row(starter('chalet'), 3), slow: true, slowMine: true })
  const first = r.s().open(1)
  r.letMine()
  await first
  assert.equal(gumdrop(r, 0), true)
  const edited = houseHash(r.s().house)
  const baking = r.s().bake(' Mint  Nook ')
  await tick()
  r.s().close()
  // the reopen's read goes out now, before the save lands, and comes back with rev 3 after it
  const again = r.s().open(1)
  r.release()
  assert.deepEqual(await baking, { ok: true, rev: 4, hidden: false })
  r.letMine()
  await again
  assert.equal(r.s().baked?.rev, 4)
  assert.equal(houseHash(r.s().house), edited)
  assert.equal(r.s().status, 'baked')
  assert.equal(r.s().name, 'Mint Nook')
  assert.equal(r.s().sheet, null)
  assert.equal(r.draft(), null)
  // a read sent after it landed is the server's word: a house removed meanwhile stays removed
  r.rows.delete('local-me')
  const third = r.s().open(1)
  r.letMine()
  await third
  assert.equal(r.s().baked, null)
  assert.equal(r.s().status, 'new')
})

test('a read sent before a bake landed that comes back newer (another window baked since) wins', async () => {
  const r = rig({ mine: row(starter('chalet'), 3), slow: true, slowMine: true, lateRead: true })
  const first = r.s().open(1)
  r.letMine()
  await first
  assert.equal(gumdrop(r, 0), true)
  const baking = r.s().bake('Mint Nook')
  await tick()
  r.s().close()
  const again = r.s().open(1)
  r.release()
  assert.equal((await baking).ok, true)
  // another window bakes the tower after it, before the reopen's read is answered
  r.rows.set('local-me', row(starter('tower'), 5, 'Tall Nook'))
  r.letMine()
  await again
  assert.equal(r.s().baked?.rev, 5)
  assert.equal(houseHash(r.s().house), houseHash(starter('tower')))
  assert.equal(r.s().name, 'Tall Nook')
})

test("a bake landing on another player's table leaves their draft and its card alone", async () => {
  const r = rig({ rows: [row(starter('chalet'), 3), row(starter('tower'), 2, 'Bee House', 'local-b')], slow: true })
  r.kv.write(draftKey('local-b'), { house: starter('cottage'), baseRev: 2 })
  await r.s().open(1)
  assert.equal(gumdrop(r, 0), true)
  const baking = r.s().bake('Mint Nook')
  await tick()
  r.become('local-b')
  r.tell()
  await tick()
  assert.equal(r.s().sheet, 'draft')
  r.release()
  assert.equal((await baking).ok, true)
  r.fire()
  assert.ok(r.draft('local-b'), "B's draft")
  assert.equal(r.s().sheet, 'draft')
  assert.equal(r.s().baked?.rev, 2)
})

test('close drops an open still reading: the table stays as it was', async () => {
  const r = rig({ mine: row(starter('chalet'), 3), slowMine: true })
  const first = r.s().open(1)
  r.letMine()
  await first
  const second = r.s().open(2)
  r.s().close()
  r.letMine()
  await second
  assert.equal(r.s().station, 1)
  assert.equal(r.listening(), 0)
})

test('open puts a move under way back at once, and drops a move begun while it reads', async () => {
  const r = rig({ slowMine: true })
  const first = r.s().open(1)
  r.letMine()
  await first
  assert.equal(gumdrop(r, 0), true)
  assert.equal(gumdrop(r, 10), true)
  const board = spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))
  const placed = r.s().house.pieces.map((p) => JSON.stringify(p))
  const ops = r.s().undo.length
  // meanwhile the server took another house from this player (another window): one gumdrop, somewhere else
  const hit = board[20]
  const sh = r.s().house.shell
  const other = parsePiece(sh, [K.gumdrop, hit.surface, Math.round(hit.u / UNIT), Math.round(hit.v / UNIT), 0, 0])!
  r.rows.set('local-me', row({ v: 1, shell: sh, pieces: [other] }, 1))
  assert.equal(r.s().move(1, board[5]).ok, true)
  const again = r.s().open(1)
  assert.equal(JSON.stringify(r.s().house.pieces[1]), placed[1], 'the piece is back where it was')
  r.s().commitMove()
  assert.equal(r.s().undo.length, ops, 'and its move is no op')
  // a move begun on the old table while the read is out
  assert.equal(r.s().move(0, board[15]).ok, true)
  r.letMine()
  await again
  assert.equal(JSON.stringify(r.s().house.pieces), JSON.stringify([other]))
  r.s().commitMove()
  assert.equal(r.s().undo.length, 0, 'a move begun on the house open() replaced is no op on the new one')
  assert.equal(JSON.stringify(r.s().house.pieces), JSON.stringify([other]))
})

test('loading while open() reads; a failed read says so, keeps the table and waits for another open', async (t) => {
  const logged = t.mock.method(console, 'error', () => {})
  const r = rig({ mine: row(starter('chalet'), 3), slowMine: true })
  assert.equal(r.s().loading, false)
  const first = r.s().open(1)
  assert.equal(r.s().loading, true)
  r.letMine()
  await first
  assert.deepEqual([r.s().loading, r.s().failed], [false, false])
  r.failNext()
  const second = r.s().open(1)
  r.letMine()
  await second
  assert.deepEqual([r.s().loading, r.s().failed], [false, true])
  assert.equal(r.s().baked?.rev, 3, 'the table keeps what it had')
  assert.equal(logged.mock.callCount(), 1)
  const third = r.s().open(1)
  assert.deepEqual([r.s().loading, r.s().failed], [true, false])
  r.letMine()
  await third
  assert.deepEqual([r.s().loading, r.s().failed], [false, false])
  // a failed read that a newer open overtook says nothing
  r.failNext()
  const fourth = r.s().open(1)
  const fifth = r.s().open(1)
  r.letMine(0)
  await fourth
  assert.deepEqual([r.s().loading, r.s().failed], [true, false])
  r.letMine(0)
  await fifth
  assert.deepEqual([r.s().loading, r.s().failed], [false, false])
  // close while it reads: not loading any more, and what it read is dropped
  const sixth = r.s().open(2)
  r.s().close()
  assert.equal(r.s().loading, false)
  r.letMine()
  await sixth
  assert.deepEqual([r.s().loading, r.s().station], [false, 1])
  assert.equal(logged.mock.callCount(), 1)
})

test('preview shows the piece place would add and whether it may go, and changes nothing', async () => {
  const r = rig()
  await r.s().open(1)
  r.s().setKind(K.gumdrop)
  const [hit] = spots(r.s().house, K.gumdrop, S.board, grid(-3, 3), grid(-3, 3))
  const before = r.s().house
  const seen = r.s().preview(hit)
  assert.deepEqual(seen.check, { ok: true })
  assert.ok(seen.piece)
  assert.equal(r.s().house, before)
  assert.deepEqual([r.s().undo.length, r.s().status, r.timers.length], [0, 'new', 0])
  assert.deepEqual(r.s().place(hit), { ok: true })
  assert.deepEqual(r.s().house.pieces.at(-1), seen.piece)
  assert.deepEqual(r.s().preview(hit), { piece: seen.piece, check: { ok: false, reason: 'dup' } })
  // the fine grid, and a kind that can't go on that surface
  const off = { surface: S.board, u: hit.u + 0.13, v: hit.v, t: 1 }
  assert.equal(r.s().preview(off).piece?.[2], Math.round(hit.u / UNIT) + 2)
  assert.equal(r.s().preview(off, true).piece?.[2], Math.round(hit.u / UNIT) + 1)
  r.s().setKind(K.door)
  const nowhere = r.s().preview({ surface: S.board, u: 0, v: 2.5, t: 1 })
  assert.deepEqual(nowhere, { piece: null, check: { ok: false, reason: 'surface' } })
})

test('a line tool draws toward where the drag ended, as long as the drag; other tools ignore the drag', async () => {
  const r = rig()
  await r.s().open(1)
  r.s().setKind(K.piping)
  const at = (h: SurfaceHit, du: number, dv: number, surface = h.surface): SurfaceHit => ({
    surface,
    u: h.u + du,
    v: h.v + dv,
    t: 1,
  })
  const a: SurfaceHit = { surface: S.board, u: -2, v: 2.5, t: 1 }
  /** The drawn line's far end, from its start, in metres. */
  const reach = (to: SurfaceHit | undefined, from = a) => {
    const p = r.s().preview(from, false, to).piece!
    const [u, v] = lineEnd(p)
    return [+(u - p[2] * UNIT).toFixed(3), +(v - p[3] * UNIT).toFixed(3), p[4], p[6]]
  }
  assert.deepEqual(reach(at(a, 1.5, 0)), [1.5, 0, 0, 6])
  assert.deepEqual(reach(at(a, -0.75, 0)).slice(0, 2), [-0.75, 0])
  assert.deepEqual(reach(at(a, 0, 1)).slice(0, 2), [0, 1])
  assert.deepEqual(reach(at(a, 0, -1)).slice(0, 2), [0, -1])
  // a diagonal is 45°, its length to the nearest quarter metre; a drag 16° off +u snaps to +u
  const [du, dv, , ex] = reach(at(a, 1, 1))
  assert.deepEqual([du, ex], [dv, 6])
  assert.ok(Math.abs(Math.hypot(du, dv) - 1.5) < 1e-3)
  assert.deepEqual(reach(at(a, 1, 0.3)), [1, 0, 0, 4])
  // walls too: up the front wall is up, whichever way its frame turns
  const w: SurfaceHit = { surface: S.front, u: 0.5, v: 0.5, t: 1 }
  assert.deepEqual(reach(at(w, 0, 1), w).slice(0, 2), [0, 1])
  assert.deepEqual(reach(at(w, -1, 0), w).slice(0, 2), [-1, 0])
  // too short to point anywhere, or off the surface: the tool's own direction and length
  const own = [lineLength(r.s().extra), 0, r.s().rot, r.s().extra]
  assert.deepEqual(reach(at(a, 0.05, 0)), own)
  assert.deepEqual(reach(at(a, 0, 2, S.front)), own)
  assert.deepEqual(reach(undefined), own)
  const sh = r.s().house.shell
  assert.equal(lineShape(sh, a, at(a, 0, 2, S.front)), null)
  // a drag shorter than half a quarter metre points nowhere; from there on it draws at least a quarter metre
  assert.equal(lineShape(sh, a, at(a, 0.1, 0)), null)
  assert.equal(lineShape(sh, a, at(a, 0, -0.12)), null)
  assert.deepEqual(lineShape(sh, a, at(a, 0.2, 0)), { rot: 0, extra: 1 })
  assert.deepEqual(reach(at(a, 0.2, 0)), [0.25, 0, 0, 1])
  assert.deepEqual(reach(at(a, -0.14, 0)), [-0.25, 0, 4, 1])
  // 16 quarter metres at most
  assert.deepEqual(lineShape(sh, a, at(a, 6, 0)), { rot: 0, extra: 16 })
  // place adds what preview drew, and undo takes it off
  const drawn = r.s().preview(a, false, at(a, 1.5, 0))
  assert.deepEqual(drawn.check, { ok: true })
  assert.deepEqual(r.s().place(a, false, at(a, 1.5, 0)), { ok: true })
  assert.deepEqual(r.s().house.pieces.at(-1), drawn.piece)
  r.s().undoOp()
  assert.equal(r.s().house.pieces.length, 0)
  // a gumdrop ignores the drag
  r.s().setKind(K.gumdrop)
  assert.deepEqual(r.s().preview(a, false, at(a, 1.5, 1.5)), r.s().preview(a))
})

test('a line dragged across the seam at the back of a round wall or roof goes the short way round', async () => {
  const r = rig()
  await r.s().open(1)
  r.s().applyStarter('tower')
  r.s().setKind(K.piping)
  const sh = r.s().house.shell
  // the round wall and the cone wrap at ±half their girth; flat surfaces and the board don't wrap
  const wall = wrapSpan(sh, S.front)
  assert.ok(Math.abs(wall - surfaceSpan(sh, S.front)!.u) < 1e-9 && wall > 4)
  assert.ok(wrapSpan(sh, S.roofA) > 5)
  assert.equal(wrapSpan(sh, S.board), 0)
  const cottage = starter('cottage').shell
  for (let f = 0; f <= 9; f++) assert.equal(wrapSpan(cottage, f), 0, `cottage surface ${f}`)
  const hit = (surface: number, u: number, v: number): SurfaceHit => ({ surface, u, v, t: 1 })
  // 1 m to the right across the seam (u jumps from +girth/2 to −girth/2), and back
  const a = hit(S.front, wall - 0.4, 1)
  const b = hit(S.front, -wall + 0.6, 1)
  assert.deepEqual(lineShape(sh, a, b), { rot: 0, extra: 4 })
  assert.deepEqual(lineShape(sh, b, a), { rot: 4, extra: 4 })
  // a diagonal across it, and a drag that doesn't cross it is unchanged
  assert.deepEqual(lineShape(sh, a, hit(S.front, -wall + 0.6, 2)), lineShape(sh, a, hit(S.front, wall + 0.6, 2)))
  assert.deepEqual(lineShape(sh, hit(S.front, 0, 1), hit(S.front, 1, 1)), { rot: 0, extra: 4 })
  // the cone too
  const roof = wrapSpan(sh, S.roofA)
  assert.deepEqual(lineShape(sh, hit(S.roofA, -roof + 0.2, 1), hit(S.roofA, roof - 0.55, 1)), { rot: 4, extra: 3 })
  // the piece preview draws runs 1 m from its start
  const p = r.s().preview(a, false, b).piece!
  assert.deepEqual([p[4], p[6]], [0, 4])
  assert.ok(Math.abs(lineEnd(p)[0] - p[2] * UNIT - 1) < 1e-9)
})

test('Bake answers NOT_LOADED while open() reads and after a failed read, and sends nothing', async (t) => {
  t.mock.method(console, 'error', () => {})
  const r = rig({ mine: row(starter('chalet'), 3), slowMine: true })
  const first = r.s().open(1)
  assert.deepEqual(await r.s().bake('Mint Nook'), { ok: false, error: 'NOT_LOADED' })
  r.letMine()
  await first
  assert.equal(gumdrop(r, 0), true)
  // a reopen that fails leaves last visit's table on show: still not this visit's to bake
  r.failNext()
  const second = r.s().open(2)
  assert.deepEqual(await r.s().bake('Mint Nook'), { ok: false, error: 'NOT_LOADED' })
  r.letMine()
  await second
  assert.equal(r.s().failed, true)
  assert.deepEqual(await r.s().bake('Mint Nook'), { ok: false, error: 'NOT_LOADED' })
  assert.equal(r.saves.length, 0)
  assert.equal(r.s().status, 'draft')
  // a first open that fails after a change of player: NOT_LOADED, not PLAYER_CHANGED
  r.become('local-other')
  r.failNext()
  const third = r.s().open(2)
  r.letMine()
  await third
  assert.deepEqual(await r.s().bake('Mint Nook'), { ok: false, error: 'NOT_LOADED' })
  // loaded again, it bakes
  const fourth = r.s().open(2)
  r.letMine()
  await fourth
  assert.equal(gumdrop(r, 1), true)
  assert.deepEqual(await r.s().bake('Ay Nook'), { ok: true, rev: 1, hidden: false })
  assert.deepEqual(r.saves.map(([n, , who]) => [n, who]), [['Ay Nook', 'local-other']])
})

test("a first bake landing while a reopen reads goes on the table, though the read found nothing", async () => {
  const r = rig({ slow: true, slowMine: true })
  const first = r.s().open(1)
  r.letMine()
  await first
  assert.equal(gumdrop(r, 0), true)
  const edited = houseHash(r.s().house)
  const baking = r.s().bake('Ay Nook')
  await tick()
  r.s().close()
  const again = r.s().open(1)
  r.release()
  assert.deepEqual(await baking, { ok: true, rev: 1, hidden: false })
  r.letMine()
  await again
  assert.equal(r.s().baked?.rev, 1)
  assert.equal(houseHash(r.s().house), edited)
  assert.deepEqual([r.s().status, r.s().name, r.s().sheet], ['baked', 'Ay Nook', null])
})

test('a reopen read that comes back empty after a bake over a baked house landed means it was removed', async () => {
  const r = rig({ mine: row(starter('chalet'), 3), slow: true, slowMine: true, lateRead: true })
  const first = r.s().open(1)
  r.letMine()
  await first
  assert.equal(gumdrop(r, 0), true)
  const baking = r.s().bake('Mint Nook')
  await tick()
  r.s().close()
  // the reopen's read goes out before the bake lands; the house is removed after it lands, before the read is answered
  const again = r.s().open(1)
  r.release()
  assert.equal((await baking).ok, true)
  r.rows.delete('local-me')
  r.letMine()
  await again
  assert.equal(r.s().baked, null)
  assert.deepEqual([r.s().status, r.s().name], ['new', ''])
})
