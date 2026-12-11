/**
 * The gingerbread backend (gingerbread.md §6.3–§6.4, §9.4; build-gingerbread.md change 3). `gingerbreadApi` picks
 * `supabaseGingerbread(kernel)` (the edition's RPCs from 0007_gingerbread.sql) or `localGingerbread(kernel)` (this
 * browser's storage) by `kernel.mode`, on first use.
 *
 * Local storage (`kernel.kv`, under `codemas:`):
 * - `gb:pool`: every account's house baked in this browser, by user id, so `?as=alice` and `?as=bob` in two tabs see
 *   each other's houses. Always written through `kv.update`, read through `cleanPool` (garbage reads as nothing).
 * - `gb:hearts:<uid>`: the samples this account gave a heart (demo builds only).
 * - `gb:baker:<uid>`: after the account removed its house, the first bake's time and the reports on it, which the next
 *   bake takes back (0007's gingerbread_bakers and gingerbread_reports outlive a removal the same way).
 * - `gb:log:<uid>`: the account's recent bakes, hearts and reports, for the server's rate limits.
 * - `gb:draft:<uid>`: the editor's draft (editor.ts), in both modes.
 *
 * Both backends read every stored body through parseHouse and keepOnShell (surfaces.ts), and bake a body only if
 * those leave it unchanged (BAD_HOUSE), so a hostile house never leaves its plot.
 *
 * The local backend keeps the server's rules: nothing baked, hearted or reported before Day 1 (NOT_RELEASED, by the
 * client clock, so `?asof` opens it early), the name and body checks, one bake per 10 s and 60 a day, 30 heart
 * changes a minute, 10 reports a day (a repeat report costs nothing), no hearts or reports on your own house or a
 * hidden one (taking a heart back from a hidden or missing house answers 0), a house hidden at 3 reporters, and a
 * removal that keeps the first bake's time and the reports for the next bake. Unlike the server's, every local
 * account's report counts.
 * Samples (demo.ts) are never stored: they're made from the clock, `?asof` included.
 */
import { kernel, registerErrorCodes, type Kernel } from '../../activity'
import { releaseAt } from '../../lib/config'
import { now as clockNow } from '../../lib/clock'
import {
  BAKE_COOLDOWN,
  BAKES_PER_DAY,
  HEART_RATE,
  LIMITS,
  REPORT_HIDE,
  REPORT_RATE,
  cleanName,
  cutName,
  parseHouse,
  serializeHouse,
  type HouseBody,
} from './format'
import { pickLane } from './lane'
import { keepOnShell } from './surfaces'
import type { GbGalleryQuery, GbLaneRow, GbPage, GbReportReason, GbRow, GbSaved, GingerbreadApi } from './types'

registerErrorCodes(['NAME_NOT_ALLOWED', 'BAD_NAME', 'BAD_HOUSE', 'OWN_HOUSE', 'BAD_REPORT'])

const DAY = 86_400_000
const SAMPLE_PREFIX = 'sample:'
const isSample = (owner: string) => owner.startsWith(SAMPLE_PREFIX)
/** The client clock (follows `?asof` in demos): bake dates and samples. Rate limits use real time. */
const nowMs = () => clockNow().getTime()
const day1 = () => releaseAt(1).getTime()
const fail = (code: string): never => {
  throw new Error(code)
}

/**
 * A body as both backends accept it for a bake: what parseHouse and keepOnShell leave of it must be exactly what was
 * sent (so the baked house is the one the baker sees, and its hash matches), within the byte limit. Else BAD_HOUSE.
 */
function bakeable(house: HouseBody): HouseBody {
  const text = serializeHouse(house)
  const parsed = parseHouse(text)
  if (!parsed || text.length > LIMITS.bytes) return fail('BAD_HOUSE')
  const body = keepOnShell({ v: 1 as const, shell: parsed.shell, pieces: parsed.pieces })
  if (serializeHouse(body) !== text) return fail('BAD_HOUSE')
  return body
}
/** A stored body as both backends read it: parsed, then kept to its plot. Null if it isn't a house. */
function readBody(raw: unknown): HouseBody | null {
  const parsed = parseHouse(raw)
  return parsed ? keepOnShell({ v: 1, shell: parsed.shell, pieces: parsed.pieces }) : null
}

/** Whether samples take (local) hearts: only the local demo. */
export const sampleHearts = (k: Kernel = kernel) => k.mode === 'local' && k.demo

/** The samples baked by `now`, in their fixed order: bakers' names only in the demo, hearts only in the local demo. */
async function sampleRows(k: Kernel, hearted: ReadonlySet<string>): Promise<GbRow[]> {
  const { SAMPLES, sampleBakedAt, sampleHearts: heartsAt } = await import('./demo')
  const t = nowMs()
  const d1 = day1()
  const withHearts = sampleHearts(k)
  const out: GbRow[] = []
  SAMPLES.forEach((s, i) => {
    const at = sampleBakedAt(i, d1, t)
    if (at > t) return
    const owner = `${SAMPLE_PREFIX}${i + 1}`
    const mineHeart = withHearts && hearted.has(owner)
    out.push({
      owner,
      username: k.demo ? s.baker : '',
      name: s.name,
      hearts: withHearts ? heartsAt(i, t, d1) + (mineHeart ? 1 : 0) : 0,
      rev: 1,
      created_at: new Date(at).toISOString(),
      body: s.body,
      mine: false,
      hearted: mineHeart,
      hidden: false,
      demo: true,
    })
  })
  return out
}

function galleryOrder(rows: GbRow[], q: GbGalleryQuery): GbPage {
  const s = (q.query ?? '').trim().toLowerCase().slice(0, 40)
  let list = rows.filter((r) => !r.hidden || r.mine)
  if (q.sort === 'hearted') list = list.filter((r) => r.hearted)
  if (s) list = list.filter((r) => r.name.toLowerCase().includes(s) || r.username.toLowerCase().includes(s))
  const t = (r: GbRow) => Date.parse(r.created_at) || 0
  list.sort((a, b) => (q.sort === 'loved' ? b.hearts - a.hearts : 0) || t(b) - t(a) || (a.owner < b.owner ? -1 : 1))
  const limit = Math.min(48, Math.max(1, q.limit ?? 24))
  const offset = Math.max(0, q.offset ?? 0)
  return { rows: list.slice(offset, offset + limit), total: list.length }
}

// ---- local ---------------------------------------------------------------------------------------------------------

interface PoolRec {
  username: string
  name: string
  body: HouseBody
  rev: number
  created_at: string
  updated_at: string
  hidden: boolean
  reports: Report[]
  hearts: string[]
}
type Report = { by: string; reason: GbReportReason; at: number }
/** What a removal leaves for the next bake: the first bake's time, and the reports on the removed house. */
type Baker = { first: string; reports: Report[] }
/** By owner id, with no prototype: ids like '__proto__' or 'constructor' are only ever keys. */
type Pool = Record<string, PoolRec>
type Log = { bake: number[]; heart: number[]; report: number[] }

const POOL = 'gb:pool'
const REPORT_REASONS: ReadonlySet<string> = new Set<GbReportReason>(['name', 'design', 'other'])
const heartsKey = (uid: string) => `gb:hearts:${uid}`
const logKey = (uid: string) => `gb:log:${uid}`
const bakerKey = (uid: string) => `gb:baker:${uid}`
/** How many players reported a house: the hiding rule counts reporters, not reports. */
const reporters = (reports: readonly Report[]) => new Set(reports.map((r) => r.by)).size
const isStrArr = (x: unknown): x is string[] => Array.isArray(x) && x.every((s) => typeof s === 'string')
/** The pool's record for an owner, never one inherited from a prototype. */
const own = (pool: Pool, id: string): PoolRec | undefined => (Object.hasOwn(pool, id) ? pool[id] : undefined)

/** Whatever is stored under `gb:pool` → only well-formed records (a bad one is dropped, never thrown on). */
export function cleanPool(raw: unknown): Pool {
  const out: Pool = Object.create(null)
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  for (const [id, r] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof r !== 'object' || r === null) continue
    const x = r as Record<string, unknown>
    const body = readBody(x.body)
    if (!body || typeof x.name !== 'string' || typeof x.created_at !== 'string' || !Number.isFinite(Date.parse(x.created_at))) continue
    const name = cutName(cleanName(x.name))
    if (!name) continue
    out[id] = {
      username: typeof x.username === 'string' && x.username ? x.username : id,
      name,
      body,
      rev: Number.isInteger(x.rev) && (x.rev as number) > 0 ? (x.rev as number) : 1,
      created_at: x.created_at,
      updated_at: typeof x.updated_at === 'string' ? x.updated_at : x.created_at,
      hidden: x.hidden === true,
      reports: cleanReports(x.reports),
      hearts: isStrArr(x.hearts) ? [...new Set(x.hearts)] : [],
    }
  }
  return out
}

function cleanReports(raw: unknown): Report[] {
  if (!Array.isArray(raw)) return []
  return (raw as unknown[]).filter(
    (e): e is Report => typeof e === 'object' && e !== null && typeof (e as { by?: unknown }).by === 'string',
  )
}

/** Whatever is stored under `gb:baker:<uid>` → the record, or null. */
function cleanBaker(raw: unknown): Baker | null {
  if (typeof raw !== 'object' || raw === null) return null
  const x = raw as Record<string, unknown>
  if (typeof x.first !== 'string' || !Number.isFinite(Date.parse(x.first))) return null
  return { first: x.first, reports: cleanReports(x.reports) }
}

function cleanLog(raw: unknown): Log {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const nums = (x: unknown) => (Array.isArray(x) ? x.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)) : [])
  return { bake: nums(r.bake), heart: nums(r.heart), report: nums(r.report) }
}

export function localGingerbread(k: Kernel): GingerbreadApi {
  const me = () => k.userId() ?? fail('NOT_SIGNED_IN')
  /** As the server's current_day() < 1: bakes, hearts and reports wait for Day 1 (the client clock's). */
  const requireDay1 = () => {
    if (nowMs() < day1()) fail('NOT_RELEASED')
  }
  const pool = () => cleanPool(k.kv.read<unknown>(POOL, {}))
  const heartedSamples = (uid: string | null): Set<string> => {
    const raw = uid ? k.kv.read<unknown>(heartsKey(uid), []) : []
    return new Set(isStrArr(raw) ? raw : [])
  }
  const toRow = (id: string, r: PoolRec, uid: string | null): GbRow => ({
    owner: id,
    username: r.username,
    name: r.name,
    hearts: r.hearts.length,
    rev: r.rev,
    created_at: r.created_at,
    body: r.body,
    mine: id === uid,
    hearted: !!uid && r.hearts.includes(uid),
    hidden: r.hidden,
  })
  /** One rate-limited action, recorded in `gb:log:<uid>` (real time). Throws RATE_LIMITED. */
  const limit = async (uid: string, kind: keyof Log, within: number, max: number, gap = 0) => {
    const t = Date.now()
    await k.kv.update<unknown>(logKey(uid), {}, (raw) => {
      const log = cleanLog(raw)
      const recent = log[kind].filter((x) => x > t - Math.max(within, DAY))
      const inWindow = recent.filter((x) => x > t - within)
      if (inWindow.length >= max || (gap > 0 && recent.some((x) => x > t - gap))) throw new Error('RATE_LIMITED')
      return { ...log, [kind]: [...recent, t] }
    })
  }

  return {
    async mine() {
      const uid = k.userId()
      if (!uid) return null
      const r = own(pool(), uid)
      return r ? toRow(uid, r, uid) : null
    },
    async lane() {
      const uid = k.userId()
      const rows = Object.entries(pool()).map(([id, r]) => toRow(id, r, uid))
      return pickLane(rows, nowMs())
    },
    async gallery(q) {
      const uid = k.userId()
      const rows = Object.entries(pool()).map(([id, r]) => toRow(id, r, uid))
      return galleryOrder([...rows, ...(await sampleRows(k, heartedSamples(uid)))], q)
    },
    async get(owner) {
      const uid = k.userId()
      if (isSample(owner)) return (await sampleRows(k, heartedSamples(uid))).find((r) => r.owner === owner) ?? null
      const r = own(pool(), owner)
      if (!r || (r.hidden && owner !== uid)) return null
      return toRow(owner, r, uid)
    },
    async save(name, house) {
      const uid = me()
      requireDay1()
      const nm = cleanName(name)
      // the server's codes: BAD_NAME for the length, the characters and no letter, NAME_NOT_ALLOWED for links and words
      // (loaded here, so the word lists stay out of this module's chunk)
      const m = await import('./moderation')
      const problem = m.houseNameProblem(nm)
      if (problem === m.NAME_EMPTY || problem === m.NAME_LONG || problem === m.NAME_CHARS || problem === m.NAME_LETTER) fail('BAD_NAME')
      if (problem) fail('NAME_NOT_ALLOWED')
      const body = bakeable(house)
      await limit(uid, 'bake', DAY, BAKES_PER_DAY, BAKE_COOLDOWN)
      const at = new Date(nowMs()).toISOString()
      const kept = cleanBaker(k.kv.read<unknown>(bakerKey(uid), null))
      let saved: GbSaved = { rev: 1, created_at: at, hidden: false }
      let fresh = false
      await k.kv.update<unknown>(POOL, {}, (raw) => {
        const all = cleanPool(raw)
        const prev = own(all, uid)
        fresh = !prev
        const reports = kept?.reports ?? []
        const rec: PoolRec = prev
          ? { ...prev, name: nm, body, rev: prev.rev + 1, updated_at: at, username: k.username() ?? prev.username }
          : {
              username: k.username() ?? uid,
              name: nm,
              body,
              rev: 1,
              created_at: kept?.first ?? at,
              updated_at: at,
              hidden: reporters(reports) >= REPORT_HIDE,
              reports,
              hearts: [],
            }
        saved = { rev: rec.rev, created_at: rec.created_at, hidden: rec.hidden }
        all[uid] = rec
        return all
      })
      // the new house holds what the removal kept now
      if (fresh && kept) k.kv.write(bakerKey(uid), undefined)
      return saved
    },
    async remove() {
      const uid = me()
      let gone = undefined as PoolRec | undefined
      await k.kv.update<unknown>(POOL, {}, (raw) => {
        const all = cleanPool(raw)
        gone = own(all, uid)
        delete all[uid]
        return all
      })
      const g = gone
      if (g) {
        await k.kv.update<unknown>(bakerKey(uid), null, (raw) => ({
          first: cleanBaker(raw)?.first ?? g.created_at,
          reports: g.reports,
        }))
      }
    },
    async heart(owner, on) {
      const uid = me()
      requireDay1()
      if (owner === uid) fail('OWN_HOUSE')
      if (isSample(owner)) {
        if (!sampleHearts(k)) return on ? fail('NOT_FOUND') : 0
        // a sample not baked yet (or none such) is a missing house: no heart, nothing spent, and a take-back answers 0
        if (!(await sampleRows(k, heartedSamples(uid))).some((r) => r.owner === owner)) return on ? fail('NOT_FOUND') : 0
        await limit(uid, 'heart', 60_000, HEART_RATE)
        await k.kv.update<unknown>(heartsKey(uid), [], (raw) => {
          const set = new Set(isStrArr(raw) ? raw : [])
          if (on) set.add(owner)
          else set.delete(owner)
          return [...set]
        })
        return (await sampleRows(k, heartedSamples(uid))).find((r) => r.owner === owner)?.hearts ?? 0
      }
      const target = own(pool(), owner)
      if (on && (!target || target.hidden)) fail('NOT_FOUND')
      await limit(uid, 'heart', 60_000, HEART_RATE)
      let n = 0
      await k.kv.update<unknown>(POOL, {}, (raw) => {
        const all = cleanPool(raw)
        const rec = own(all, owner)
        if (!rec) return all
        const set = new Set(rec.hearts)
        if (on && !rec.hidden) set.add(uid)
        if (!on) set.delete(uid)
        rec.hearts = [...set]
        // a hidden house's count stays its own, as on the server
        n = rec.hidden ? 0 : rec.hearts.length
        return all
      })
      return n
    },
    async report(owner, reason) {
      const uid = me()
      requireDay1()
      if (!REPORT_REASONS.has(reason)) fail('BAD_REPORT')
      if (owner === uid) fail('OWN_HOUSE')
      const target = own(pool(), owner)
      if (isSample(owner) || !target || target.hidden) return fail('NOT_FOUND')
      // a repeat changes nothing and isn't one of the day's 10
      if (target.reports.some((r) => r.by === uid)) return
      await limit(uid, 'report', DAY, REPORT_RATE)
      await k.kv.update<unknown>(POOL, {}, (raw) => {
        const all = cleanPool(raw)
        const rec = own(all, owner)
        if (!rec) return all
        if (!rec.reports.some((r) => r.by === uid)) rec.reports.push({ by: uid, reason, at: Date.now() })
        if (reporters(rec.reports) >= REPORT_HIDE) rec.hidden = true
        return all
      })
    },
    samples: () => sampleRows(k, heartedSamples(k.userId())),
    subscribe: (cb) => k.kv.subscribe(POOL, cb),
  }
}

// ---- Supabase ------------------------------------------------------------------------------------------------------

type DbRow = {
  user_id: string
  username: string | null
  name: string
  hearts: number
  rev: number
  created_at: string
  body: unknown
  mine?: boolean
  hearted?: boolean
  hidden?: boolean
  reason?: string
  total?: number
}

function fromDb(r: DbRow, uid: string | null): GbRow | null {
  const body = readBody(r.body)
  const name = cutName(cleanName(typeof r.name === 'string' ? r.name : ''))
  if (!body || !name || typeof r.user_id !== 'string') return null
  return {
    owner: r.user_id,
    username: r.username ?? '',
    name,
    hearts: Number(r.hearts) || 0,
    rev: Number(r.rev) || 1,
    created_at: r.created_at,
    body,
    mine: r.mine ?? r.user_id === uid,
    hearted: !!r.hearted,
    hidden: !!r.hidden,
  }
}

const REASONS = new Set(['loved', 'new', 'spotlight'])

export function supabaseGingerbread(k: Kernel): GingerbreadApi {
  const one = async (owner: string): Promise<GbRow | null> => {
    const rows = await k.rpc<DbRow[]>('gingerbread_house', { p_user: owner })
    return rows?.[0] ? fromDb(rows[0], k.userId()) : null
  }
  return {
    async mine() {
      const uid = k.userId()
      return uid ? one(uid) : null
    },
    async lane() {
      const uid = k.userId()
      const rows = (await k.rpc<DbRow[]>('gingerbread_lane')) ?? []
      const out: GbLaneRow[] = []
      for (const r of rows) {
        const row = fromDb(r, uid)
        if (row) out.push({ ...row, reason: REASONS.has(r.reason ?? '') ? (r.reason as GbLaneRow['reason']) : 'spotlight' })
      }
      return out
    },
    async gallery(q) {
      const uid = k.userId()
      const page = (offset: number, limit: number) =>
        k.rpc<DbRow[]>('gingerbread_gallery', { p_sort: q.sort, p_query: q.query?.trim() || null, p_limit: limit, p_offset: offset })
      const offset = Math.max(0, q.offset ?? 0)
      const rows = (await page(offset, Math.min(48, Math.max(1, q.limit ?? 24)))) ?? []
      const list = rows.map((r) => fromDb(r, uid)).filter((r): r is GbRow => !!r)
      // each row carries the total; a page past the end has none, so ask the first page for it
      const head = rows.length || offset === 0 ? rows : ((await page(0, 1)) ?? [])
      return { rows: list, total: Number(head[0]?.total ?? 0) || 0 }
    },
    async get(owner) {
      if (isSample(owner)) return (await sampleRows(k, new Set())).find((r) => r.owner === owner) ?? null
      return one(owner)
    },
    async save(name, house) {
      const body = bakeable(house)
      const r = await k.rpc<GbSaved>('save_gingerbread', { p_name: cleanName(name), p_body: JSON.parse(serializeHouse(body)) })
      return { rev: Number(r?.rev) || 1, created_at: String(r?.created_at ?? new Date().toISOString()), hidden: !!r?.hidden }
    },
    async remove() {
      await k.rpc('delete_gingerbread')
    },
    async heart(owner, on) {
      if (isSample(owner)) return on ? fail('NOT_FOUND') : 0
      return Number(await k.rpc<number>('heart_gingerbread', { p_house: owner, p_on: on })) || 0
    },
    async report(owner, reason) {
      if (isSample(owner)) fail('NOT_FOUND')
      await k.rpc('report_gingerbread', { p_house: owner, p_reason: reason })
    },
    samples: () => sampleRows(k, new Set()),
    subscribe: () => () => {},
  }
}

// ---- the chosen one ------------------------------------------------------------------------------------------------

let impl: GingerbreadApi | null = null
const api = () => (impl ??= kernel.mode === 'supabase' ? supabaseGingerbread(kernel) : localGingerbread(kernel))

/** This build's backend, made on first use. */
export const gingerbreadApi: GingerbreadApi = {
  mine: () => api().mine(),
  lane: () => api().lane(),
  gallery: (q) => api().gallery(q),
  get: (o) => api().get(o),
  save: (n, h) => api().save(n, h),
  remove: () => api().remove(),
  heart: (o, on) => api().heart(o, on),
  report: (o, r) => api().report(o, r),
  samples: () => api().samples(),
  subscribe: (cb) => api().subscribe(cb),
}
