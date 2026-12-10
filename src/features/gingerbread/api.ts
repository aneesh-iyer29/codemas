/**
 * The gingerbread backend (gingerbread.md §6.3–§6.4, §9.4; build-gingerbread.md change 3). `gingerbreadApi` picks
 * `supabaseGingerbread(kernel)` (the edition's RPCs from 0007_gingerbread.sql) or `localGingerbread(kernel)` (this
 * browser's storage) by `kernel.mode`, on first use.
 *
 * Local storage (`kernel.kv`, under `codemas:`):
 * - `gb:pool`: every account's house baked in this browser, by user id, so `?as=alice` and `?as=bob` in two tabs see
 *   each other's houses. Always written through `kv.update`, read through `cleanPool` (garbage reads as nothing).
 * - `gb:hearts:<uid>`: the samples this account gave a heart (demo builds only).
 * - `gb:log:<uid>`: the account's recent bakes, hearts and reports, for the server's rate limits.
 * - `gb:draft:<uid>`: the editor's draft (editor.ts), in both modes.
 *
 * The local backend keeps the server's rules: the name and body checks, one bake per 10 s and 60 a day, 30 heart
 * changes a minute, 10 reports a day, no hearts or reports on your own house, and a house hidden at 3 reporters (every
 * local account counts). Samples (demo.ts) are never stored: they're made from the clock, `?asof` included.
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
  parseHouse,
  serializeHouse,
  type HouseBody,
} from './format'
import { pickLane } from './lane'
import { houseNameProblem } from './moderation'
import type { GbGalleryQuery, GbLaneRow, GbPage, GbReportReason, GbRow, GbSaved, GingerbreadApi } from './types'

registerErrorCodes(['NAME_NOT_ALLOWED', 'BAD_NAME', 'BAD_HOUSE', 'OWN_HOUSE'])

const DAY = 86_400_000
const SAMPLE_PREFIX = 'sample:'
const isSample = (owner: string) => owner.startsWith(SAMPLE_PREFIX)
/** The client clock (follows `?asof` in demos): bake dates and samples. Rate limits use real time. */
const nowMs = () => clockNow().getTime()
const day1 = () => releaseAt(1).getTime()
const fail = (code: string): never => {
  throw new Error(code)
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
  reports: { by: string; reason: GbReportReason; at: number }[]
  hearts: string[]
}
type Pool = Record<string, PoolRec>
type Log = { bake: number[]; heart: number[]; report: number[] }

const POOL = 'gb:pool'
const heartsKey = (uid: string) => `gb:hearts:${uid}`
const logKey = (uid: string) => `gb:log:${uid}`
const isStrArr = (x: unknown): x is string[] => Array.isArray(x) && x.every((s) => typeof s === 'string')

/** Whatever is stored under `gb:pool` → only well-formed records (a bad one is dropped, never thrown on). */
export function cleanPool(raw: unknown): Pool {
  const out: Pool = {}
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  for (const [id, r] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof r !== 'object' || r === null) continue
    const x = r as Record<string, unknown>
    const body = parseHouse(x.body)
    if (!body || typeof x.name !== 'string' || typeof x.created_at !== 'string' || !Number.isFinite(Date.parse(x.created_at))) continue
    const name = cleanName(x.name).slice(0, LIMITS.name)
    if (!name) continue
    out[id] = {
      username: typeof x.username === 'string' && x.username ? x.username : id,
      name,
      body: { v: 1, shell: body.shell, pieces: body.pieces },
      rev: Number.isInteger(x.rev) && (x.rev as number) > 0 ? (x.rev as number) : 1,
      created_at: x.created_at,
      updated_at: typeof x.updated_at === 'string' ? x.updated_at : x.created_at,
      hidden: x.hidden === true,
      reports: Array.isArray(x.reports)
        ? (x.reports as unknown[]).filter(
            (e): e is PoolRec['reports'][number] =>
              typeof e === 'object' && e !== null && typeof (e as { by?: unknown }).by === 'string',
          )
        : [],
      hearts: isStrArr(x.hearts) ? [...new Set(x.hearts)] : [],
    }
  }
  return out
}

function cleanLog(raw: unknown): Log {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const nums = (x: unknown) => (Array.isArray(x) ? x.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)) : [])
  return { bake: nums(r.bake), heart: nums(r.heart), report: nums(r.report) }
}

export function localGingerbread(k: Kernel): GingerbreadApi {
  const me = () => k.userId() ?? fail('NOT_SIGNED_IN')
  const pool = () => cleanPool(k.kv.read<unknown>(POOL, {}))
  const heartedSamples = (uid: string | null) => new Set(uid ? (k.kv.read<unknown>(heartsKey(uid), []) as string[]).filter((s) => typeof s === 'string') : [])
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
      const r = pool()[uid]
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
      const r = pool()[owner]
      if (!r || (r.hidden && owner !== uid)) return null
      return toRow(owner, r, uid)
    },
    async save(name, house) {
      const uid = me()
      const nm = cleanName(name)
      if (!nm || [...nm].length > LIMITS.name) fail('BAD_NAME')
      if (houseNameProblem(nm)) fail('NAME_NOT_ALLOWED')
      const text = serializeHouse(house)
      const parsed = parseHouse(text)
      if (!parsed || serializeHouse(parsed) !== text || text.length > LIMITS.bytes) fail('BAD_HOUSE')
      await limit(uid, 'bake', DAY, BAKES_PER_DAY, BAKE_COOLDOWN)
      const at = new Date(nowMs()).toISOString()
      let saved: GbSaved = { rev: 1, created_at: at, hidden: false }
      await k.kv.update<unknown>(POOL, {}, (raw) => {
        const all = cleanPool(raw)
        const prev = all[uid]
        const rec: PoolRec = prev
          ? { ...prev, name: nm, body: { v: 1, shell: parsed!.shell, pieces: parsed!.pieces }, rev: prev.rev + 1, updated_at: at, username: k.username() ?? prev.username }
          : {
              username: k.username() ?? uid,
              name: nm,
              body: { v: 1, shell: parsed!.shell, pieces: parsed!.pieces },
              rev: 1,
              created_at: at,
              updated_at: at,
              hidden: false,
              reports: [],
              hearts: [],
            }
        saved = { rev: rec.rev, created_at: rec.created_at, hidden: rec.hidden }
        return { ...all, [uid]: rec }
      })
      return saved
    },
    async remove() {
      const uid = me()
      await k.kv.update<unknown>(POOL, {}, (raw) => {
        const all = cleanPool(raw)
        delete all[uid]
        return all
      })
    },
    async heart(owner, on) {
      const uid = me()
      if (owner === uid) fail('OWN_HOUSE')
      if (isSample(owner)) {
        if (!sampleHearts(k)) fail('NOT_FOUND')
        await limit(uid, 'heart', 60_000, HEART_RATE)
        await k.kv.update<unknown>(heartsKey(uid), [], (raw) => {
          const set = new Set(isStrArr(raw) ? raw : [])
          if (on) set.add(owner)
          else set.delete(owner)
          return [...set]
        })
        const row = (await sampleRows(k, heartedSamples(uid))).find((r) => r.owner === owner)
        return row ? row.hearts : fail('NOT_FOUND')
      }
      if (!pool()[owner]) fail('NOT_FOUND')
      await limit(uid, 'heart', 60_000, HEART_RATE)
      let n = 0
      await k.kv.update<unknown>(POOL, {}, (raw) => {
        const all = cleanPool(raw)
        const rec = all[owner]
        if (!rec) return all
        const set = new Set(rec.hearts)
        if (on && !rec.hidden) set.add(uid)
        if (!on) set.delete(uid)
        rec.hearts = [...set]
        n = rec.hearts.length
        return all
      })
      return n
    },
    async report(owner, reason) {
      const uid = me()
      if (owner === uid) fail('OWN_HOUSE')
      if (isSample(owner) || !pool()[owner]) fail('NOT_FOUND')
      await limit(uid, 'report', DAY, REPORT_RATE)
      await k.kv.update<unknown>(POOL, {}, (raw) => {
        const all = cleanPool(raw)
        const rec = all[owner]
        if (!rec) return all
        if (!rec.reports.some((r) => r.by === uid)) rec.reports.push({ by: uid, reason, at: Date.now() })
        if (new Set(rec.reports.map((r) => r.by)).size >= REPORT_HIDE) rec.hidden = true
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
  const body = parseHouse(r.body, r.name)
  if (!body || typeof r.user_id !== 'string') return null
  return {
    owner: r.user_id,
    username: r.username ?? '',
    name: body.name || r.name,
    hearts: Number(r.hearts) || 0,
    rev: Number(r.rev) || 1,
    created_at: r.created_at,
    body: { v: 1, shell: body.shell, pieces: body.pieces },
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
      const rows =
        (await k.rpc<DbRow[]>('gingerbread_gallery', {
          p_sort: q.sort,
          p_query: q.query?.trim() || null,
          p_limit: Math.min(48, Math.max(1, q.limit ?? 24)),
          p_offset: Math.max(0, q.offset ?? 0),
        })) ?? []
      const list = rows.map((r) => fromDb(r, uid)).filter((r): r is GbRow => !!r)
      return { rows: list, total: Number(rows[0]?.total ?? 0) || 0 }
    },
    async get(owner) {
      if (isSample(owner)) return (await sampleRows(k, new Set())).find((r) => r.owner === owner) ?? null
      return one(owner)
    },
    async save(name, house) {
      const r = await k.rpc<GbSaved>('save_gingerbread', { p_name: cleanName(name), p_body: JSON.parse(serializeHouse(house)) })
      return { rev: Number(r?.rev) || 1, created_at: String(r?.created_at ?? new Date().toISOString()), hidden: !!r?.hidden }
    },
    async remove() {
      await k.rpc('delete_gingerbread')
    },
    async heart(owner, on) {
      if (isSample(owner)) fail('NOT_FOUND')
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
