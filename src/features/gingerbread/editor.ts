/**
 * The decorating editor (gingerbread.md §3.6–§3.7, §9.3): the house on the table, its operations, undo and redo (200
 * each), the draft autosave (kv `gb:draft:<uid>`, 500 ms after the last change), the draft card's choice, and Bake.
 * A zustand store with no React or three.js in it: `createEditor(deps)` makes one (tests pass their own), and
 * `gameEditor()` is the game's, made on first use over the kernel, the backend and the activity events.
 *
 * Every edit is one Op. `applyOp` applies it, and undo applies it backwards:
 * - add, remove: one piece at its index;
 * - set: one piece before and after (a move, a rotation or a recolour; a move is one set, committed on release);
 * - shell: the shell before and after, with every piece before and after (remapPieces keeps, nudges or removes each
 *   one), so undo puts back the exact pieces at their exact indices;
 * - replace: the whole house before and after (start over, a starter, or the draft from last time).
 *
 * The table holds one player's house, the one open() loaded for them. A change of player while it is open (the first
 * sign-in check finishing, or another account) reopens it for the new player, and until then Bake refuses and nothing
 * is written. A bake outlives a close or a reopen: its result changes the table only while the table still holds that
 * player's house, and a reopen whose read went out before it landed loads the baked house, not what it read.
 */
import { create, type StoreApi, type UseBoundStore } from 'zustand'
import { kernel, sendActivityEvent } from '../../activity'
import type { LocalKV } from '../../lib/kv'
import { gingerbreadApi } from './api'
import { bakedHere } from './bakes'
import {
  AUTOSAVE_MS,
  BAKE_COOLDOWN,
  CANDY,
  EXTRA_MAX,
  GRID,
  UNDO_MAX,
  cleanName,
  cloneBody,
  draftKey,
  houseHash,
  isLine,
  parseHouse,
  parsePiece,
  parseShell,
  serializeHouse,
  starter,
  type HouseBody,
  type PieceV1,
  type ShellV1,
  type StarterKind,
} from './format'
import { houseNameProblem, NAME_BLOCKED } from './moderation'
import {
  canPlace,
  keepOnShell,
  lineDir,
  remapPieces,
  snap,
  wrapSpan,
  type PlaceCheck,
  type SurfaceHit,
} from './surfaces'
import type { GbRow, GingerbreadApi } from './types'

export type Tool = 'place' | 'erase'
export type Sheet = null | 'name' | 'draft' | 'startOver' | 'colour'
export type Status = 'new' | 'draft' | 'baking' | 'baked'
export type Op =
  | { t: 'add'; i: number; p: PieceV1 }
  | { t: 'remove'; i: number; p: PieceV1 }
  | { t: 'set'; i: number; before: PieceV1; after: PieceV1 }
  | { t: 'shell'; before: ShellV1; after: ShellV1; prev: PieceV1[]; next: PieceV1[]; removed: [number, PieceV1][] }
  | { t: 'replace'; before: HouseBody; after: HouseBody }
export type BakeResult = { ok: true; rev: number; hidden: boolean } | { ok: false; error: string; message?: string }

/** What the editor needs from the game, so tests can give it their own. */
export interface EditorDeps {
  /** The signed-in player's id, or null. */
  userId(): string | null
  /** Device storage, for the draft. */
  kv: Pick<LocalKV, 'read' | 'write'>
  api: Pick<GingerbreadApi, 'mine' | 'save'>
  /** Runs `f` once after `ms` and returns the cancel. */
  later(f: () => void, ms: number): () => void
  /** Epoch ms, for the bake cooldown. */
  now(): number
  /** An activity event to everyone else (sendActivityEvent). */
  event(name: string, payload: unknown): void
  /** Calls `cb` whenever the signed-in player changes (kernel.onUser); returns the unsubscribe. */
  onUser(cb: (id: string | null) => void): () => void
}

export interface EditorState {
  station: number
  house: HouseBody
  /** The baked house's name ('' before the first bake). */
  name: string
  baked: { rev: number; hash: string } | null
  status: Status
  tool: Tool
  /** The kind, extra, colour and rotation new pieces get. */
  kind: number
  extra: number
  color: number
  rot: number
  selected: number | null
  undo: Op[]
  redo: Op[]
  sheet: Sheet
  /**
   * The draft from last time while the draft card asks about it, and only then: any way off the card but its answers
   * (another sheet, a starter) forgets the question, and the autosave resumes.
   */
  pending: HouseBody | null
  /** open() is reading the player's house: the table on show is about to be replaced (the view drops a drag). */
  loading: boolean
  /** open() couldn't read the player's house: the table waits for another open(). */
  failed: boolean
  /**
   * Loads the signed-in player's baked house and draft, and decides whether the draft card shows. Until close(), a
   * change of player opens it again for the new one. A failed read sets `failed` instead of throwing.
   */
  open(station: number): Promise<void>
  /** Cancels a move, writes a waiting draft at once and stops following the player. */
  close(): void
  select(i: number | null): void
  setTool(t: Tool): void
  /** The kind for new pieces, with its extra (a line's length in quarter metres, a size or a style; clamped). */
  setKind(kind: number, extra?: number): void
  setSheet(s: Sheet): void
  /**
   * The piece place() would add for this hit, and whether the rules allow it, without adding it (the ghost). With a
   * line tool, `to` is where a drag on the same surface ended: the line runs toward it (8 ways), as long as the drag.
   */
  preview(hit: SurfaceHit, fine?: boolean, to?: SurfaceHit): { piece: PieceV1 | null; check: PlaceCheck }
  /** A new piece where the ray hit, snapped (`fine`: the eighth-metre grid), if the rules allow it (`to`: preview). */
  place(hit: SurfaceHit, fine?: boolean, to?: SurfaceHit): PlaceCheck
  /** Moves piece `i` to the hit while the pointer is down (a preview): `commitMove` makes it one set. */
  move(i: number, hit: SurfaceHit, fine?: boolean): PlaceCheck
  commitMove(): void
  cancelMove(): void
  /** Turns the selected piece by an eighth (or, with none selected, the rotation for new pieces). */
  rotate(dir: 1 | -1): PlaceCheck
  /** Recolours the selected piece (or, with none selected, sets the colour for new pieces). */
  recolor(color: number): void
  remove(i: number): void
  /** A shell change (clamped as parseShell does) and its effect on the pieces; how many came off. */
  setShell(patch: Partial<ShellV1>): { removed: number }
  applyStarter(kind: StarterKind): void
  /** The draft card: go on with the draft (one undoable replace), or keep the baked house and forget the draft. */
  keepDraft(): void
  dropDraft(): void
  undoOp(): void
  redoOp(): void
  /**
   * Saves the house on the table under `name`. NOT_LOADED: open() hasn't landed (or failed); PLAYER_CHANGED: the house
   * isn't the signed-in player's.
   */
  bake(name: string): Promise<BakeResult>
  /**
   * Esc: closes the open sheet or popover and returns true (the draft card answers Keep editing), else false (the
   * framework then ends the activity).
   */
  escape(): boolean
}

export { draftKey }

const copy = (p: PieceV1) => [...p] as PieceV1
const samePiece = (a: PieceV1, b: PieceV1) => a.length === b.length && a.every((x, i) => x === b[i])
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** `op` applied to `h`, or undone when `back`, as a new house. Neither `h` nor `op` changes. */
export function applyOp(h: HouseBody, op: Op, back = false): HouseBody {
  const pieces = h.pieces.slice()
  switch (op.t) {
    case 'add':
    case 'remove':
      if ((op.t === 'add') !== back) pieces.splice(op.i, 0, copy(op.p))
      else pieces.splice(op.i, 1)
      return { v: 1, shell: h.shell, pieces }
    case 'set':
      pieces[op.i] = copy(back ? op.before : op.after)
      return { v: 1, shell: h.shell, pieces }
    case 'shell':
      return { v: 1, shell: { ...(back ? op.before : op.after) }, pieces: (back ? op.prev : op.next).map(copy) }
    case 'replace':
      return cloneBody(back ? op.before : op.after)
  }
}

/** A piece of kind `kind` at (surface, u, v) as the server would take it, or null where that kind can't go. */
function makePiece(sh: ShellV1, kind: number, s: number, u: number, v: number, rot: number, color: number, extra: number) {
  return parsePiece(sh, EXTRA_MAX[kind] < 0 ? [kind, s, u, v, rot, color] : [kind, s, u, v, rot, color, extra])
}

const OFF: PlaceCheck = { ok: false, reason: 'surface' }

/**
 * A line drawn by a drag from `a` to `b` on one surface of `sh`: the nearest of its 8 directions and the drag's length
 * in quarter metres (1 to 16). Null when the drag left the surface, or when it is too short to point anywhere. On a
 * round wall or roof a drag across the seam at the back goes the short way round.
 */
export function lineShape(sh: ShellV1, a: SurfaceHit, b: SurfaceHit): { rot: number; extra: number } | null {
  if (a.surface !== b.surface) return null
  let du = b.u - a.u
  const dv = b.v - a.v
  const w = wrapSpan(sh, a.surface)
  if (w) du -= 2 * w * Math.round(du / (2 * w))
  const L = Math.hypot(du, dv)
  if (L < GRID / 2) return null
  let rot = 0
  let best = -Infinity
  for (let r = 0; r < 8; r++) {
    const [x, y] = lineDir(a.surface, r)
    const d = x * du + y * dv
    if (d > best) [best, rot] = [d, r]
  }
  return { rot, extra: Math.max(1, Math.min(16, Math.round(L / GRID))) }
}

export function createEditor(deps: EditorDeps): UseBoundStore<StoreApi<EditorState>> {
  // the player open() loaded for: drafts are written, and bakes made, for them only
  let owner: string | null = null
  // the house a player with nothing baked starts from: 'new' until it changes
  let startHash = ''
  // bumped by open() and close(): an open() that finds it moved on drops what it loaded
  let session = 0
  // the station open() was last asked for, for a reopen
  let stationAt = 0
  let unUser: (() => void) | null = null
  // the player whose bake is under way (it outlives a close and a reopen)
  let baking: string | null = null
  // each player's next bake, by epoch ms
  const nextBake = new Map<string, number>()
  // each player's last bake that landed, numbered by `landings`: a read sent before it landed may come back without
  // it, and one sent after has it (or knows better: the house was removed meanwhile). `over` is the rev it replaced
  // (0: none), so an empty read can only be from before it when it was a first bake
  let landings = 0
  const landed = new Map<string, { rev: number; body: HouseBody; name: string; n: number; over: number }>()
  let moving: { i: number; before: PieceV1 } | null = null
  let cancelSave: (() => void) | null = null

  return create<EditorState>()((set, get) => {
    const statusOf = (h: HouseBody, baked = get().baked): Status => {
      if (baking !== null && baking === owner) return 'baking'
      const hash = houseHash(h)
      if (baked) return hash === baked.hash ? 'baked' : 'draft'
      return hash === startHash ? 'new' : 'draft'
    }

    /** The house without a move still under way: the moving piece where it was when the move began. */
    const committed = (): HouseBody => {
      const h = get().house
      if (!moving || !h.pieces[moving.i]) return h
      const pieces = h.pieces.slice()
      pieces[moving.i] = copy(moving.before)
      return { v: 1, shell: h.shell, pieces }
    }
    /**
     * Writes the draft now: the house and the rev it was based on, or nothing once it's the baked house. Only for the
     * player the table holds while they're signed in, or (`handover`) as the table hears another player come in, for
     * the one it still holds: edits waiting for their autosave are theirs.
     */
    const flush = (handover = false) => {
      cancelSave?.()
      cancelSave = null
      if (!owner || (!handover && deps.userId() !== owner)) return
      const { baked, pending } = get()
      // the draft card still asks about last visit's draft: nothing is written over it until the player chooses
      if (pending) return
      const house = committed()
      if (baked && houseHash(house) === baked.hash) deps.kv.write(draftKey(owner), undefined)
      else deps.kv.write(draftKey(owner), { house: JSON.parse(serializeHouse(house)), baseRev: baked?.rev ?? 0 })
    }
    const changed = (house: HouseBody, more: Partial<EditorState> = {}) => {
      set({ house, status: statusOf(house), ...more })
      cancelSave?.()
      cancelSave = deps.later(flush, AUTOSAVE_MS)
    }
    /** Applies a new op: undo grows (200 at most), redo empties, the selection goes where indices moved. */
    const push = (op: Op, more: Partial<EditorState> = {}) => {
      settle()
      const s = get()
      changed(applyOp(s.house, op), { undo: [...s.undo, op].slice(-UNDO_MAX), redo: [], ...more })
    }
    /** A move still under way becomes its set first, so an op never lands on a preview. */
    const settle = () => {
      if (!moving) return
      const { i, before } = moving
      moving = null
      const s = get()
      const after = s.house.pieces[i]
      if (!after || samePiece(after, before)) return
      changed(s.house, { undo: [...s.undo, { t: 'set', i, before, after } as Op].slice(-UNDO_MAX), redo: [] })
    }
    const reopenFailed = (e: unknown) => console.error('[codemas] gingerbread: reopening the table failed', e)
    const readDraft = (uid: string): HouseBody | null => {
      const raw = deps.kv.read<unknown>(draftKey(uid), null)
      if (!isObj(raw)) return null
      const h = parseHouse(raw.house)
      return h ? keepOnShell({ v: 1, shell: h.shell, pieces: h.pieces }) : null
    }

    return {
      station: 0,
      house: starter('blank'),
      name: '',
      baked: null,
      status: 'new',
      tool: 'place',
      kind: 0,
      extra: 0,
      color: 0,
      rot: 0,
      selected: null,
      undo: [],
      redo: [],
      sheet: null,
      pending: null,
      loading: false,
      failed: false,

      async open(station) {
        const my = ++session
        stationAt = station
        get().cancelMove()
        if (cancelSave) flush()
        unUser ??= deps.onUser((id) => {
          if (id === owner) return
          // a switch made elsewhere (another tab, an expired session): the last edits go to the player who made them
          if (cancelSave) flush(true)
          get().open(stationAt).catch(reopenFailed)
        })
        set({ loading: true, failed: false })
        const uid = deps.userId()
        const sent = landings
        let read: GbRow | null = null
        try {
          read = uid ? await deps.api.mine() : null
        } catch (e) {
          if (my !== session) return
          console.error('[codemas] gingerbread: loading the house failed', e)
          set({ loading: false, failed: true })
          return
        }
        if (my !== session) return
        // what was begun on the table while it read belongs to the house it is about to replace: an autosave would
        // write that house over the draft the card asks about, and a move's index points into it
        cancelSave?.()
        cancelSave = null
        moving = null
        owner = uid
        const last = uid ? landed.get(uid) : undefined
        // a read that went out before the last bake landed: an older house loses to it, and so does no house when that
        // bake was a first (an empty read after a bake over a baked house means the house was removed since)
        const mine = last && last.n > sent && (read ? last.rev > read.rev : !last.over) ? last : read
        const fresh = starter('blank')
        startHash = houseHash(fresh)
        const baked = mine ? { rev: mine.rev, hash: houseHash(mine.body) } : null
        const base = mine ? cloneBody(mine.body) : fresh
        const draft = uid ? readDraft(uid) : null
        const differs = !!draft && houseHash(draft) !== houseHash(base)
        // with a baked house, the card asks; with none, the draft is simply the house
        const house = differs && !baked ? draft! : base
        const ask = differs && !!baked
        set({
          station,
          house,
          name: mine?.name ?? '',
          baked,
          status: statusOf(house, baked),
          tool: 'place',
          selected: null,
          undo: [],
          redo: [],
          sheet: ask ? 'draft' : null,
          pending: ask ? draft : null,
          loading: false,
        })
      },

      close() {
        session++
        unUser?.()
        unUser = null
        get().cancelMove()
        if (cancelSave) flush()
        set({ loading: false })
      },

      select(i) {
        set({ selected: i !== null && i >= 0 && i < get().house.pieces.length ? i : null })
      },
      setTool(tool) {
        set({ tool, selected: tool === 'erase' ? null : get().selected })
      },
      setKind(kind, extra) {
        const max = EXTRA_MAX[kind] ?? -1
        const lo = isLine(kind) ? 1 : 0
        const ex = max < 0 ? 0 : Math.min(max, Math.max(lo, extra ?? (isLine(kind) ? 4 : 0)))
        set({ kind, extra: ex })
      },
      setSheet(sheet) {
        set(sheet === 'draft' ? { sheet } : { sheet, pending: null })
      },

      preview(hit, fine = false, to) {
        const s = get()
        const drawn = to && isLine(s.kind) ? lineShape(s.house.shell, hit, to) : null
        const rot = drawn?.rot ?? s.rot
        const extra = drawn?.extra ?? s.extra
        const [u, v] = snap(s.house.shell, hit, s.kind, fine, extra)
        const piece = makePiece(s.house.shell, s.kind, hit.surface, u, v, rot, s.color, extra)
        return { piece, check: piece ? canPlace(s.house, piece) : OFF }
      },
      place(hit, fine = false, to) {
        const { piece, check } = get().preview(hit, fine, to)
        if (piece && check.ok) push({ t: 'add', i: get().house.pieces.length, p: piece })
        return check
      },
      move(i, hit, fine = false) {
        const s = get()
        const cur = s.house.pieces[i]
        if (!cur) return OFF
        if (moving && moving.i !== i) settle()
        if (!moving) moving = { i, before: cur }
        const [u, v] = snap(s.house.shell, hit, cur[0], fine, cur[6] ?? 0)
        const q = makePiece(s.house.shell, cur[0], hit.surface, u, v, cur[4], cur[5], cur[6] ?? 0)
        if (!q) return OFF
        const check = canPlace(s.house, q, i)
        if (check.ok && !samePiece(q, cur)) {
          const pieces = s.house.pieces.slice()
          pieces[i] = q
          set({ house: { v: 1, shell: s.house.shell, pieces } })
        }
        return check
      },
      commitMove() {
        settle()
      },
      cancelMove() {
        if (!moving) return
        const { i, before } = moving
        moving = null
        const s = get()
        if (!s.house.pieces[i]) return
        const pieces = s.house.pieces.slice()
        pieces[i] = copy(before)
        set({ house: { v: 1, shell: s.house.shell, pieces } })
      },

      rotate(dir) {
        settle()
        const s = get()
        if (s.selected === null) {
          set({ rot: (s.rot + dir + 8) % 8 })
          return { ok: true }
        }
        const p = s.house.pieces[s.selected]
        const q = copy(p)
        q[4] = (p[4] + dir + 8) % 8
        const check = canPlace(s.house, q, s.selected)
        if (check.ok) push({ t: 'set', i: s.selected, before: p, after: q })
        return check
      },
      recolor(color) {
        settle()
        const c = Math.max(0, Math.min(CANDY.length - 1, Math.round(color)))
        const s = get()
        if (s.selected === null) return set({ color: c })
        const p = s.house.pieces[s.selected]
        if (p[5] === c) return
        const q = copy(p)
        q[5] = c
        push({ t: 'set', i: s.selected, before: p, after: q })
      },
      remove(i) {
        settle()
        const s = get()
        const p = s.house.pieces[i]
        if (!p) return
        const sel = s.selected
        push({ t: 'remove', i, p }, { selected: sel === null || sel === i ? null : sel > i ? sel - 1 : sel })
      },
      setShell(patch) {
        settle()
        const s = get()
        const next = parseShell({ ...s.house.shell, ...patch })
        const cur = s.house.shell as unknown as Record<string, unknown>
        if (Object.entries(next).every(([k, x]) => cur[k] === x)) return { removed: 0 }
        const r = remapPieces(s.house.shell, next, s.house.pieces)
        const op: Op = { t: 'shell', before: { ...s.house.shell }, after: next, prev: s.house.pieces, next: r.pieces, removed: r.removed }
        push(op, { selected: null })
        return { removed: r.removed.length }
      },
      applyStarter(kind) {
        push({ t: 'replace', before: get().house, after: starter(kind) }, { selected: null, sheet: null, pending: null })
      },

      keepDraft() {
        const { pending, house } = get()
        if (!pending) return set({ sheet: null })
        push({ t: 'replace', before: house, after: pending }, { pending: null, sheet: null, selected: null })
      },
      dropDraft() {
        set({ pending: null, sheet: null })
        if (owner && deps.userId() === owner) deps.kv.write(draftKey(owner), undefined)
      },

      undoOp() {
        settle()
        const s = get()
        const op = s.undo[s.undo.length - 1]
        if (!op) return
        const redo = [...s.redo, op].slice(-UNDO_MAX)
        changed(applyOp(s.house, op, true), { undo: s.undo.slice(0, -1), redo, selected: null })
      },
      redoOp() {
        settle()
        const s = get()
        const op = s.redo[s.redo.length - 1]
        if (!op) return
        const undo = [...s.undo, op].slice(-UNDO_MAX)
        changed(applyOp(s.house, op), { redo: s.redo.slice(0, -1), undo, selected: null })
      },

      async bake(raw) {
        settle()
        // the table is last visit's (or the last player's) until open() lands: nothing on it is theirs to bake
        if (get().loading || get().failed) return { ok: false, error: 'NOT_LOADED' }
        if (baking !== null) return { ok: false, error: 'BUSY' }
        const uid = deps.userId()
        if (!uid) return { ok: false, error: 'NOT_SIGNED_IN' }
        // the house on the table is the player's open() loaded for: after a change of player, until it reopens
        if (uid !== owner) return { ok: false, error: 'PLAYER_CHANGED' }
        if (deps.now() < (nextBake.get(uid) ?? 0)) return { ok: false, error: 'RATE_LIMITED' }
        const body = get().house
        const text = serializeHouse(body)
        // the round trip, and keepOnShell as both backends run it (they refuse a body it changes)
        const round = parseHouse(text)
        if (!round || serializeHouse(round) !== text || serializeHouse(keepOnShell(round)) !== text) {
          return { ok: false, error: 'BAD_HOUSE' }
        }
        const problem = houseNameProblem(raw)
        if (problem) return { ok: false, error: problem === NAME_BLOCKED ? 'NAME_NOT_ALLOWED' : 'BAD_NAME', message: problem }
        baking = uid
        const over = get().baked?.rev ?? 0
        set({ status: 'baking' })
        try {
          const r = await deps.api.save(raw, body)
          nextBake.set(uid, deps.now() + BAKE_COOLDOWN)
          landed.set(uid, { rev: r.rev, body: cloneBody(body), name: cleanName(raw), n: ++landings, over })
          baking = null
          // the table may have closed and reopened meanwhile: only while it holds this player's house does the
          // result change it (edits made while it baked stay a draft)
          if (owner === uid) {
            const baked = { rev: r.rev, hash: houseHash(body) }
            const s = get()
            // reopened before it landed, with the card asking about the draft it baked: nothing left to ask, so
            // (with nothing done on the table since) that house goes on the table
            if (s.pending && houseHash(s.pending) === baked.hash && !s.undo.length && !s.redo.length && !moving) {
              const sheet = s.sheet === 'draft' ? null : s.sheet
              set({ house: cloneBody(s.pending), pending: null, sheet, selected: null })
            }
            set({ baked, name: cleanName(raw), status: statusOf(get().house, baked) })
            flush()
          }
          deps.event('gb', { o: uid, r: r.rev })
          return { ok: true, rev: r.rev, hidden: r.hidden }
        } catch (e) {
          baking = null
          set({ status: statusOf(get().house) })
          return { ok: false, error: e instanceof Error ? e.message : 'ERROR' }
        }
      },

      escape() {
        const { sheet } = get()
        if (!sheet) return false
        // Esc on the draft card is its primary answer, Keep editing: closing it alone would leave the draft unchosen
        if (sheet === 'draft') get().keepDraft()
        else set({ sheet: null })
        return true
      },
    }
  })
}

let game: UseBoundStore<StoreApi<EditorState>> | null = null

/** The game's editor, over the kernel's storage and player, the edition's backend and the activity events. */
export function gameEditor(): UseBoundStore<StoreApi<EditorState>> {
  return (game ??= createEditor({
    userId: () => kernel.userId(),
    kv: kernel.kv,
    api: gingerbreadApi,
    later: (f, ms) => {
      const t = setTimeout(f, ms)
      return () => clearTimeout(t)
    },
    now: () => Date.now(),
    event: (name, payload) => {
      sendActivityEvent(name, payload)
      // the lane in this tab reads again at once (other players hear the event)
      if (name === 'gb') bakedHere()
    },
    onUser: (cb) => kernel.onUser(cb),
  }))
}
