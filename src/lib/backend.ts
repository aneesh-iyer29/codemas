import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { now, setNow } from './clock'
import { releaseAt, DAYS, EDITION } from './config'
import { startSpawnLockClock } from './spawnLock'
import type {
  AuthUser, Avatar, Backend, HatStyle, HideSpot, LeaderRow, PlayerState, Profile, Progress, QuestionMeta, Solve,
  SubmitResult, WorldLink,
} from './types'
import { DEFAULT_AVATAR } from './types'
import type { ActPresence } from '../activity/types'
import { isActivityId } from '../activity/registry'
import { kv, type LocalKV } from './kv'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
/**
 * Where this build's edition (config.ts EDITION) keeps its game in the one Supabase project: the schema of its tables
 * and RPCs, the private bucket of its PDFs and its Realtime channel (0003_live_edition.sql). Accounts are shared, so
 * auth, `profiles`, `profile_names` and `server_time` stay in `public` for both.
 */
const EDITION_DB =
  EDITION === 'live'
    ? ({ schema: 'live', bucket: 'live-questions', topic: 'live:world' } as const)
    : ({ schema: 'public', bucket: 'questions', topic: 'world' } as const)
/**
 * The RPCs both editions share, in `public`: every other one is the edition's own. supabase/tests/editions.sql checks
 * this list against the database.
 */
const SHARED_RPCS = new Set(['server_time', 'profile_names'])
const query = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null
/**
 * A demo build: `VITE_DEMO=1`, set on the public site's Vercel project until sign-in opens (delete it at go-live). It
 * behaves like dev for demo content and pins the clock to Day 3, so visitors find Days 1 to 3 open.
 */
const DEMO_BUILD = import.meta.env.VITE_DEMO === '1'
/**
 * Demo content (fake players, names, seeds, board rows and the presence bots): dev and demo builds, or `?demo=1` in any
 * build. In dev and demo builds, `?demo=0` previews production's local mode (`?bots=0` hides only the presence bots).
 */
const DEMO = import.meta.env.DEV || DEMO_BUILD ? query?.get('demo') !== '0' : query?.get('demo') === '1'

/** Every solve earns the base; solving early adds a bonus that starts at BONUS_POINTS and drops 1 point a minute. */
export const BASE_POINTS = 1000
export const BONUS_POINTS = 1500

/**
 * 1000 points for a solve, plus a speed bonus of 1500 at the noon release that drops 1 point a minute and runs
 * out after 25 hours: up to 2500 on the first day, 1000 after that. The same formula as codemas_score() in the
 * migration, which is what really scores a solve; this one runs the local demo and shows what a solve is worth
 * right now.
 */
export function scoreFor(release: Date, solved: Date): number {
  const minutes = Math.floor(Math.max(0, solved.getTime() - release.getTime()) / 60_000)
  return BASE_POINTS + Math.max(0, BONUS_POINTS - minutes)
}

/** Error codes passed through as they are: the server raises them as the exception message. */
const knownCodes = new Set(['USERNAME_NOT_ALLOWED', 'NOT_RELEASED', 'NOT_FOUND', 'RATE_LIMITED', 'NO_PROFILE', 'NOT_SIGNED_IN', 'NO_ANSWER_SET', 'NOT_INVITED'])

/**
 * Adds uppercase error codes (`'BAD_CATCH'`) to the ones `friendlyError` passes through, so `kernel.rpc` and the
 * backend reject with `Error(code)` rather than the server's whole message. A code is matched as a whole token of the
 * message, so `NAME_NOT_ALLOWED` never matches inside `USERNAME_NOT_ALLOWED`.
 */
export function registerErrorCodes(codes: readonly string[]): void {
  for (const c of codes) if (/^[A-Z][A-Z0-9_]*$/.test(c)) knownCodes.add(c)
}
registerErrorCodes(['BAD_FEATURE', 'BAD_PROGRESS', 'TOO_MANY_IDS'])

/**
 * A server error as a code the UI can word: a registered code in the message is that code; SQLSTATE 42501 (a function
 * not granted to anon, or RLS refusing a row) is NOT_SIGNED_IN; anything else keeps its message. A unique violation
 * (23505) keeps its message too: only saving a profile turns it into USERNAME_TAKEN (`saveProfile`).
 */
function friendlyError(e: { message?: string; code?: string } | null): Error {
  const msg = e?.message ?? 'Something went wrong'
  for (const token of msg.match(/[A-Z][A-Z0-9_]+/g) ?? []) {
    if (knownCodes.has(token)) return new Error(token)
  }
  if (e?.code === '42501') return new Error('NOT_SIGNED_IN')
  return new Error(msg)
}

// ---------------------------------------------------------------------------------------------------------
// The presence wire (FEATURES.md §2.9). Both backends send the same compact packets and run the same checks on
// what arrives: every field clamped and validated, unknown activity ids dropped, each sender held to 12 messages a
// second (a flood is ignored for 10 s). Usernames and avatars never ride in packets; each backend keeps a roster.
// ---------------------------------------------------------------------------------------------------------
/** A packet: position in cm, yaw and pitch in 0.01 rad, `v` in 0.1 m/s, `t` in ms. Absent fields are omitted. */
export type WireState = {
  i: string
  p: [number, number, number]
  y: number
  h?: number
  v?: [number, number, number]
  a?: ActPresence
  tp?: number
  w?: number
  f?: { k: string; t0: number }
  t: number
}

/** Sender ids: user ids (uuid), local tab ids (`local-name:abcd1234`). Bots and ghosts never come off the wire. */
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,47}$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9:_.-]{0,31}$/
const HEX_RE = /^#[0-9a-f]{6}$/i
const HATS: readonly HatStyle[] = ['beanie', 'santa', 'earmuffs']
/** Largest activity event payload, as JSON. */
export const EVENT_MAX_BYTES = 1024
/** The flood gate, per sender: bursts of up to RATE_BURST pass (jitter, a tab waking up), then RATE_MAX a second. */
const RATE_MAX = 12
const RATE_BURST = 30
/** A sender still being dropped a second on (MUTE_DROPS drops inside MUTE_WINDOW_MS: a flood, not a backlog) is ignored for MUTE_MS. */
const MUTE_DROPS = 36
const MUTE_WINDOW_MS = 3000
const MUTE_MS = 10_000

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const clampN = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
const r3 = (v: number) => Math.round(v * 1000) / 1000
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const okId = (x: unknown): x is string => typeof x === 'string' && ID_RE.test(x) && !/^(bot|ghost):/.test(x)
const okKey = (x: unknown): x is string => typeof x === 'string' && KEY_RE.test(x)

/** A username for a name tag: trimmed, no control characters, at most 32 characters. */
function cleanName(x: unknown): string {
  // eslint-disable-next-line no-control-regex
  return typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '').trim().slice(0, 32) : ''
}
/** An avatar from presence metadata or a hello: hex colours and a known hat style, each falling back to the default. */
function cleanAvatar(x: unknown): Avatar {
  const a = isObj(x) ? x : {}
  const col = (k: 'coat' | 'hat' | 'scarf' | 'skin') => (typeof a[k] === 'string' && HEX_RE.test(a[k] as string) ? (a[k] as string) : DEFAULT_AVATAR[k])
  const hatStyle = HATS.includes(a.hatStyle as HatStyle) ? (a.hatStyle as HatStyle) : DEFAULT_AVATAR.hatStyle
  return { coat: col('coat'), hat: col('hat'), scarf: col('scarf'), skin: col('skin'), hatStyle }
}
const sameAvatar = (a: Avatar, b: Avatar) =>
  a === b || (a.coat === b.coat && a.hat === b.hat && a.scarf === b.scarf && a.skin === b.skin && a.hatStyle === b.hatStyle)

/** Whether `o` passes the receivers' check: an id (a user id is 36 characters), 40 characters at most. */
const okOwner = (x: unknown): x is string => typeof x === 'string' && x.length <= 40 && ID_RE.test(x)
/** Sender-side slips (an `act.o` or `fx.k` receivers would reject), each warned about once. */
const slips = new Set<string>()
function slip(what: string, value: unknown) {
  const key = `${what}:${String(value).slice(0, 48)}`
  if (slips.has(key)) return
  slips.add(key)
  console.warn(`[codemas] presence: ${what} ${JSON.stringify(value)} isn't sent (receivers would reject it)`)
}

function packAct(a: ActPresence): ActPresence {
  const o: ActPresence = { k: a.k }
  if (finite(a.ph)) o.ph = r3(a.ph)
  if (finite(a.s)) o.s = r3(a.s)
  if (a.o !== undefined) {
    if (okOwner(a.o)) o.o = a.o
    else slip('act.o', a.o)
  }
  if (a.n && a.n.length) o.n = a.n.slice(0, 8).map((v) => (finite(v) ? r3(v) : 0))
  if (finite(a.t0)) o.t0 = Math.round(a.t0)
  return o
}

/** PlayerState → packet. `username`, `avatar` and `moving` stay home. */
export function encodeState(s: PlayerState): WireState {
  const w: WireState = {
    i: s.id,
    p: [Math.round(s.p[0] * 100), Math.round(s.p[1] * 100), Math.round(s.p[2] * 100)],
    y: Math.round(wrapAngle(s.yaw) * 100),
    t: Math.round(s.t),
  }
  const h = s.pitch ? Math.round(s.pitch * 100) : 0
  if (h) w.h = h
  if (s.vel) {
    const v: [number, number, number] = [Math.round(s.vel[0] * 10), Math.round(s.vel[1] * 10), Math.round(s.vel[2] * 10)]
    if (v[0] || v[1] || v[2]) w.v = v
  }
  if (s.act) w.a = packAct(s.act)
  if (s.tp) w.tp = s.tp
  const warm = s.warm ? Math.round(clampN(s.warm, 0, 255)) : 0
  if (warm) w.w = warm
  if (s.fx) {
    if (okKey(s.fx.k) && finite(s.fx.t0)) w.f = { k: s.fx.k, t0: Math.round(s.fx.t0) }
    else slip('fx.k', s.fx.k)
  }
  return w
}

/** A received `act`, or null when it isn't one this build can show (an unknown id, a malformed field). */
function readAct(x: unknown): ActPresence | null {
  if (!isObj(x) || !isActivityId(x.k)) return null
  const a: ActPresence = { k: x.k }
  if (x.ph !== undefined) {
    if (!finite(x.ph)) return null
    a.ph = clampN(x.ph, -1e6, 1e6)
  }
  if (x.s !== undefined) {
    if (!finite(x.s)) return null
    a.s = clampN(x.s, -1e6, 1e6)
  }
  if (x.o !== undefined) {
    // the one longer string: an owner's user id (a uuid is 36 characters)
    if (!okOwner(x.o)) return null
    a.o = x.o
  }
  if (x.n !== undefined) {
    if (!Array.isArray(x.n) || x.n.length > 8 || !x.n.every(finite)) return null
    a.n = (x.n as number[]).map((v) => clampN(v, -1e6, 1e6))
  }
  if (x.t0 !== undefined) {
    if (!finite(x.t0)) return null
    a.t0 = x.t0
  }
  return a
}

type RosterEntry = { username: string; avatar: Avatar }

/**
 * Packet → PlayerState, clamped and validated, with the name and avatar from the roster. Null when the packet
 * isn't one (wrong shape, non-finite numbers, a bad id).
 */
export function decodeState(raw: unknown, roster: (id: string) => RosterEntry | undefined): PlayerState | null {
  if (!isObj(raw)) return null
  const { i, p, y, h, v, a, tp, w, f, t } = raw
  if (!okId(i) || !finite(y) || !finite(t)) return null
  if (!Array.isArray(p) || p.length !== 3 || !p.every(finite)) return null
  const pos: [number, number, number] = [clampN(p[0] / 100, -900, 900), clampN(p[1] / 100, -450, 400), clampN(p[2] / 100, -900, 900)]
  let vel: [number, number, number] | undefined
  if (v !== undefined) {
    if (!Array.isArray(v) || v.length !== 3 || !v.every(finite)) return null
    vel = [clampN(v[0] / 10, -80, 80), clampN(v[1] / 10, -80, 80), clampN(v[2] / 10, -80, 80)]
  }
  if (h !== undefined && !finite(h)) return null
  if (tp !== undefined && !finite(tp)) return null
  if (w !== undefined && !finite(w)) return null
  // a bad effect drops only itself: the position still counts
  const fx: PlayerState['fx'] = isObj(f) && okKey(f.k) && finite(f.t0) ? { k: f.k, t0: f.t0 } : null
  const who = roster(i)
  const st: PlayerState = {
    id: i,
    username: who?.username ?? '',
    avatar: who?.avatar ?? DEFAULT_AVATAR,
    p: pos,
    yaw: wrapAngle(y / 100),
    moving: !!vel && Math.hypot(vel[0], vel[2]) > 0.5,
    t,
    act: a === undefined ? null : readAct(a),
    fx,
  }
  if (h !== undefined) st.pitch = clampN(h / 100, -1.6, 1.6)
  if (vel) st.vel = vel
  if (tp !== undefined) st.tp = Math.max(0, Math.floor(tp))
  if (w !== undefined) st.warm = Math.round(clampN(w, 0, 255))
  return st
}

/** An activity event as it arrives: `{n, p, f}`, the name and sender checked and the payload at most 1 KB. */
function readEvent(raw: unknown): { n: string; p: unknown; f: string } | null {
  if (!isObj(raw) || !okKey(raw.n) || !okId(raw.f)) return null
  let size = 0
  try {
    size = JSON.stringify(raw.p ?? null).length
  } catch {
    return null
  }
  return size <= EVENT_MAX_BYTES ? { n: raw.n, p: raw.p ?? null, f: raw.f } : null
}

/**
 * The flood gate (FEATURES.md §2.9): true while `id` stays at 12 messages a second or under, with bursts of up to 30
 * let through so a jittery link or a backlog after a stall never mutes anyone. A sender that keeps flooding (36 drops
 * inside 3 s, spread over a second or more) is ignored for 10 s.
 */
function rateGate() {
  const seen = new Map<string, { tokens: number; at: number; drops: number; dropsAt: number; mute: number; last: number }>()
  let swept = 0
  const gate = (id: string, now: number): boolean => {
    if (now - swept > 60_000) {
      swept = now
      seen.forEach((s, k) => {
        if (now - s.last > 60_000 && now > s.mute) seen.delete(k)
      })
    }
    let s = seen.get(id)
    if (!s) seen.set(id, (s = { tokens: RATE_BURST, at: now, drops: 0, dropsAt: now, mute: 0, last: now }))
    s.last = now
    if (now < s.mute) return false
    s.tokens = Math.min(RATE_BURST, s.tokens + ((now - s.at) / 1000) * RATE_MAX)
    s.at = now
    if (s.tokens >= 1) {
      s.tokens -= 1
      return true
    }
    if (!s.drops || now - s.dropsAt > MUTE_WINDOW_MS) {
      s.drops = 0
      s.dropsAt = now
    }
    if (++s.drops >= MUTE_DROPS && now - s.dropsAt >= 1000) {
      s.mute = now + MUTE_MS
      s.drops = 0
    }
    return false
  }
  gate.forget = (id: string) => seen.delete(id)
  return gate
}

/** Event listeners for one link. */
function eventHub() {
  const subs = new Set<(name: string, payload: unknown, from: string) => void>()
  return {
    on(cb: (name: string, payload: unknown, from: string) => void) {
      subs.add(cb)
      return () => {
        subs.delete(cb)
      }
    },
    fire(name: string, payload: unknown, from: string) {
      subs.forEach((cb) => {
        try {
          cb(name, payload, from)
        } catch (e) {
          console.error('[codemas] activity event handler threw', e)
        }
      })
    },
  }
}

/** Whether a payload fits an activity event (≤ 1 KB of JSON). */
function eventFits(payload: unknown): boolean {
  try {
    return JSON.stringify(payload ?? null).length <= EVENT_MAX_BYTES
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------------------------------------
// Supabase (production)
// ---------------------------------------------------------------------------------------------------------
/**
 * The id → username cache for name tags in Supabase mode, filled by the `profile_names(p_ids uuid[])` RPC (0002):
 * names that passed the username checks, never what a packet says. Unknown ids are batched (64 a call, about once a
 * second); ids in a failed call wait 30 s before they're asked for again.
 */
function profileNames(sb: SupabaseClient) {
  const names = new Map<string, string>()
  const wanted = new Set<string>()
  const asked = new Set<string>()
  const retries = new Set<ReturnType<typeof setTimeout>>()
  let timer: ReturnType<typeof setTimeout> | null = null
  let stopped = false
  const failed = (ids: string[]) => {
    // they stay asked (so packets don't re-queue them) until the retry (0002 may not be applied yet)
    const t = setTimeout(() => {
      retries.delete(t)
      ids.forEach((id) => {
        asked.delete(id)
        want(id)
      })
    }, 30_000)
    retries.add(t)
  }
  const flush = () => {
    timer = null
    if (stopped) return
    const ids = [...wanted].slice(0, 64)
    if (!ids.length) return
    ids.forEach((id) => {
      wanted.delete(id)
      asked.add(id)
    })
    void Promise.resolve(sb.rpc('profile_names', { p_ids: ids })).then(
      ({ data, error }) => {
        if (stopped) return
        if (error) return failed(ids)
        for (const row of (data ?? []) as { id?: unknown; username?: unknown }[]) {
          if (typeof row.id === 'string') names.set(row.id, cleanName(row.username))
        }
        if (wanted.size && !timer) timer = setTimeout(flush, 1000)
      },
      () => {
        if (!stopped) failed(ids)
      },
    )
  }
  const want = (id: string) => {
    if (stopped || names.has(id) || asked.has(id) || wanted.has(id) || !UUID_RE.test(id)) return
    wanted.add(id)
    if (!timer) timer = setTimeout(flush, 250)
  }
  return {
    get: (id: string) => names.get(id),
    want,
    stop() {
      stopped = true
      if (timer) clearTimeout(timer)
      retries.forEach(clearTimeout)
      retries.clear()
    },
  }
}

/** Whether the Supabase `world` channel is joined now (the subscribe callback writes it), for the UI. */
let worldUp = false
const worldSubs = new Set<() => void>()
function noteWorld(up: boolean) {
  if (worldUp === up) return
  worldUp = up
  worldSubs.forEach((cb) => cb())
}
/**
 * Whether other players can be seen: false while the Supabase `world` channel isn't joined (still connecting, dropped
 * and rejoining, refused, or left), so the Menu can say "Other players are hidden for now." Always true in local mode.
 * With SHOW_OTHER_PLAYERS off nothing joins, so this stays false with Supabase, and the Menu doesn't show it.
 */
export function worldJoined(): boolean {
  return !client || worldUp
}
/** Calls `cb` when `worldJoined()` changes (use with `useSyncExternalStore`). Returns the unsubscribe. */
export function onWorldJoined(cb: () => void): () => void {
  worldSubs.add(cb)
  return () => {
    worldSubs.delete(cb)
  }
}

/** What runs before a sign-out reaches the backend; activity/store.ts binds it. */
let beforeSignOut: () => Promise<void> = async () => {}
/**
 * @internal activity/store.ts: work that needs the session, done before it goes (the running activity ends with
 * 'signout' and unsent progress is sent).
 */
export function bindBeforeSignOut(f: () => Promise<void>): void {
  beforeSignOut = f
}
/** Runs `beforeSignOut`, for at most 3 s: signing out never waits on a stuck network. Never rejects. */
async function prepareSignOut(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      Promise.resolve()
        .then(() => beforeSignOut())
        .catch((e) => console.warn('[codemas] before sign-out', e)),
      new Promise<void>((r) => {
        timer = setTimeout(r, 3000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

function supabaseBackend(sb: SupabaseClient): Backend {
  const toUser = (u: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null | undefined): AuthUser | null =>
    u ? { id: u.id, email: u.email, name: (u.user_metadata?.full_name as string) ?? (u.user_metadata?.name as string) } : null
  /**
   * The last world channel's removal. A new join waits for the old channel's leave to finish, so the server never
   * holds two joins from one player at once.
   */
  let leaving: Promise<unknown> = Promise.resolve()
  /** The edition's tables and RPCs (EDITION_DB); `sb` itself for the shared ones. */
  const db = sb.schema(EDITION_DB.schema)

  return {
    mode: 'supabase',
    async getUser() {
      const { data } = await sb.auth.getSession()
      return toUser(data.session?.user)
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, session) => cb(toUser(session?.user)))
      return () => data.subscription.unsubscribe()
    },
    async signIn() {
      // select_account: Google always asks which account, so someone signed in to a school or family account can pick
      // their own (signing out of Codemas doesn't sign them out of Google)
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } },
      })
      if (error) throw friendlyError(error)
    },
    async signOut() {
      await prepareSignOut()
      // the server ends this account's sessions everywhere; if it can't be reached, this device still signs out
      // ('local' drops the stored session before it calls the server)
      const { error } = await sb.auth.signOut()
      if (error) await sb.auth.signOut({ scope: 'local' })
    },
    async getProfile() {
      const { data: s } = await sb.auth.getSession()
      if (!s.session) return null
      const { data, error } = await sb.from('profiles').select('id, full_name, username, avatar').eq('id', s.session.user.id).maybeSingle()
      if (error) throw friendlyError(error)
      return data ? { ...data, avatar: { ...DEFAULT_AVATAR, ...(data.avatar as Avatar) } } : null
    },
    async saveProfile(p) {
      const { data: s } = await sb.auth.getSession()
      if (!s.session) throw new Error('NOT_SIGNED_IN')
      const row = { id: s.session.user.id, full_name: p.full_name.trim(), username: p.username, avatar: p.avatar }
      const { data, error } = await sb.from('profiles').upsert(row).select('id, full_name, username, avatar').single()
      // the upsert conflicts on the id, so the one unique key it can break is profiles.username
      if (error?.code === '23505' || /duplicate key/.test(error?.message ?? '')) throw new Error('USERNAME_TAKEN')
      if (error) throw friendlyError(error)
      return data as Profile
    },
    async listQuestions() {
      const { data, error } = await db.from('questions').select('day, title, clue, hide, release_at').order('day')
      if (error) throw friendlyError(error)
      return data as QuestionMeta[]
    },
    async getQuestion(day) {
      const { data, error } = await db.rpc('get_question', { p_day: day })
      if (error) throw friendlyError(error)
      const q = data as { day: number; title: string; prompt: string; pdf_path: string | null }
      let pdf: string | null = null
      if (q.pdf_path) {
        // the bucket is private: storage only signs this after a find (see can_read_question_file)
        const { data: signed } = await sb.storage.from(EDITION_DB.bucket).createSignedUrl(q.pdf_path, 3600, { download: `codemas-day-${day}.pdf` })
        pdf = signed?.signedUrl ?? null
      }
      return { day: q.day, title: q.title, prompt: q.prompt, pdf }
    },
    async findQuestion(day) {
      const { error } = await db.rpc('find_question', { p_day: day })
      if (error) throw friendlyError(error)
    },
    async myFinds() {
      const { data, error } = await db.rpc('my_finds')
      if (error) throw friendlyError(error)
      return ((data ?? []) as number[]).map(Number)
    },
    async submitAnswer(day, guess) {
      const { data, error } = await db.rpc('submit_answer', { p_day: day, p_guess: guess })
      if (error) throw friendlyError(error)
      return data as SubmitResult
    },
    async mySolves() {
      const { data, error } = await db.rpc('my_solves')
      if (error) throw friendlyError(error)
      return (data ?? []) as Solve[]
    },
    async myVisits() {
      const { data, error } = await db.from('visits').select('poi')
      if (error) throw friendlyError(error)
      return (data ?? []).map((r) => r.poi as string)
    },
    async markVisited(poi) {
      const { data: s } = await sb.auth.getSession()
      if (!s.session) return
      await db.from('visits').upsert({ user_id: s.session.user.id, poi }, { onConflict: 'user_id,poi', ignoreDuplicates: true })
    },
    async leaderboard() {
      const { data, error } = await db.rpc('leaderboard')
      if (error) throw friendlyError(error)
      // user_id is filled on the caller's own row only (0001); avatars through the same check as presence metadata
      return ((data ?? []) as LeaderRow[]).map((r) => ({ ...r, user_id: r.user_id ?? null, avatar: cleanAvatar(r.avatar) }))
    },
    async globalProgress() {
      const { data, error } = await db.rpc('global_progress')
      if (error) throw friendlyError(error)
      return data as Progress
    },
    async serverTime() {
      // straight to PostgREST, as a signed-out client would call it: supabase-js waits for its session before every
      // call, and with an expired token (a device clock set ahead, or a laptop opened after a long sleep) it refreshes
      // first, two round trips that it retries for up to 30 s while offline. That wait would count as the reading's
      // round trip and skew the clocks built on it (spawnLock.ts, worldTime.ts). server_time is granted to anon.
      const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/server_time`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY!,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
          'Content-Profile': 'public',
        },
        body: '{}',
      })
      if (!res.ok) throw new Error(`server_time answered ${res.status}`)
      const t = Number(await res.json())
      if (!Number.isFinite(t)) throw new Error('server_time sent no time')
      return t
    },
    joinWorld(me, onState, onLeave) {
      const gate = rateGate()
      const hub = eventHub()
      /** Who's in the channel's presence: packets and events count only from them (a rotating fake id gets nowhere). */
      const members = new Set<string>()
      /** Avatars from presence metadata; names only from profile_names, never from what a client says. */
      const avatars = new Map<string, Avatar>()
      const names = profileNames(sb)
      const roster = (id: string): RosterEntry | undefined => {
        const avatar = avatars.get(id)
        const username = names.get(id)
        return avatar || username ? { username: username ?? '', avatar: avatar ?? DEFAULT_AVATAR } : undefined
      }
      const from = (id: unknown): id is string => okId(id) && id !== me.id && members.has(id)
      let meta = { username: me.username, avatar: me.avatar }
      let ch: ReturnType<SupabaseClient['channel']> | null = null
      /** Subscribed: sends go over the socket. Before that (and after a drop) they're skipped, never sent over REST. */
      let joined = false
      let left = false
      /**
       * The wait before the next fresh channel: doubles per failure up to 32 s, back to 2 s once a join holds 30 s. The
       * cap keeps every wait (jitter included, at most 40 s) under realtime-js's idle disconnect, 50 s after the last
       * channel goes: a join that lands while that socket is closing would sit unsent for good.
       */
      let retryMs = 2000
      /** When the current channel joined (0 if it hasn't), so a server that closes every join can't loop us at 2 s. */
      let upAt = 0
      /** Drops a channel the server closed or refused and opens a fresh one after a jittered, growing wait. */
      const reopen = (c: ReturnType<SupabaseClient['channel']>) => {
        ch = null // first: removing a closed channel can fire CLOSED again, and the `ch !== c` guard drops that
        leaving = sb.removeChannel(c).catch(() => {})
        if (upAt && performance.now() - upAt > 30_000) retryMs = 2000
        upAt = 0
        const wait = retryMs * (0.75 + Math.random() / 2)
        retryMs = Math.min(retryMs * 2, 32_000)
        setTimeout(() => {
          if (!left) void leaving.then(open, open)
        }, wait)
      }
      const open = () => {
        if (left) return
        // Private: only signed-in players may join, send and receive (the realtime.messages policies in 0002).
        const c = sb.channel(EDITION_DB.topic, { config: { private: true, broadcast: { self: false }, presence: { key: me.id } } })
        ch = c
        c.on('presence', { event: 'sync' }, () => {
          const state = c.presenceState() as unknown as Record<string, { avatar?: unknown }[]>
          members.clear()
          for (const key of Object.keys(state)) {
            if (!okId(key) || key === me.id) continue
            members.add(key)
            avatars.set(key, cleanAvatar(state[key][0]?.avatar))
            names.want(key)
          }
        })
        c.on('presence', { event: 'leave' }, ({ key, currentPresences }) => {
          // a re-track (a new avatar) or a second tab under the same account leaves the key present
          if (!okId(key) || key === me.id || currentPresences?.length) return
          members.delete(key)
          avatars.delete(key)
          gate.forget(key)
          onLeave(key)
        })
        c.on('broadcast', { event: 'pos' }, ({ payload }) => {
          const id = isObj(payload) ? payload.i : null
          if (!from(id) || !gate(id, performance.now())) return
          const st = decodeState(payload, roster)
          if (st) onState(st)
        })
        c.on('broadcast', { event: 'act' }, ({ payload }) => {
          const ev = readEvent(payload)
          if (!ev || !from(ev.f) || !gate(ev.f, performance.now())) return
          hub.fire(ev.n, ev.p, ev.f)
        })
        // Phoenix rejoins by itself after a join timeout or a channel error (1, 2, 5, 10 s, then every 10 s) and when
        // the socket reopens, so those statuses need nothing here. It never rejoins a channel the server closed (an
        // expired token, a rate limit), and a refused join it would retry every 10 s for good: both get a fresh channel
        // after a growing wait (reopen). Every status but SUBSCRIBED clears `joined`: send() on an unjoined channel
        // would fall back to a billed REST POST.
        c.subscribe((status, err) => {
          if (left || ch !== c) return
          joined = status === 'SUBSCRIBED'
          noteWorld(joined)
          if (joined) {
            upAt = performance.now()
            // presence metadata: on join (and rejoin) and when the name or avatar changes, never per move. A track the
            // server didn't answer in time goes once more a second later (until then nobody counts our packets).
            void c.track(meta).then((r) => {
              if (r === 'timed out')
                setTimeout(() => {
                  if (joined && ch === c) void c.track(meta)
                }, 1000)
            })
          } else if (status === 'CHANNEL_ERROR' && /unauthori[sz]ed|permission/i.test(err?.message ?? '')) {
            // refused (an anonymous token, no profile yet, or 0002 isn't applied). An expired token is an InvalidJWTToken
            // error instead, which Phoenix retries by itself with the token the heartbeat refreshes.
            console.warn('[codemas] presence: the world channel refused this player, so other players stay hidden for now:', err?.message)
            reopen(c)
          } else if (status === 'CLOSED') reopen(c)
        })
      }
      void leaving.then(open, open)
      return {
        send(state) {
          if (joined && ch) void ch.send({ type: 'broadcast', event: 'pos', payload: encodeState({ ...state, id: me.id }) })
        },
        emit(name, payload) {
          if (!joined || !ch || !okKey(name) || !eventFits(payload)) return
          void ch.send({ type: 'broadcast', event: 'act', payload: { n: name, p: payload ?? null, f: me.id } })
        },
        onEvent: (cb) => hub.on(cb),
        setMe(m) {
          if (m.username === meta.username && sameAvatar(m.avatar, meta.avatar)) return
          meta = { username: m.username, avatar: m.avatar }
          if (joined && ch) void ch.track(meta)
        },
        leave() {
          if (left) return
          left = true
          joined = false
          noteWorld(false)
          names.stop()
          const c = ch
          ch = null
          if (c) leaving = sb.removeChannel(c).catch(() => {})
        },
      }
    },
  }
}

// ---------------------------------------------------------------------------------------------------------
// Local demo: no server needed. Progress lives in localStorage, and while SHOW_OTHER_PLAYERS is on, other browser
// tabs show up as other players (BroadcastChannel), so the whole world can be tried before Supabase is set up.
// Dev builds pretend it's another day with ?asof=2026-12-18T18:00:00Z (the demo defaults to Day 3, Dec 16 1pm ET;
// ?demo=0 keeps the real date); demo builds (VITE_DEMO=1) pin Day 3 too, and other production builds keep the real
// clock.
// Each tab is one player, captured at boot: ?as=name (kept in sessionStorage, so a reload stays that player), else this
// tab's player from before a reload, else the last player signed in on this device.
// ---------------------------------------------------------------------------------------------------------
const DEMO_QUESTIONS: Record<number, { title: string; clue: string; hide: HideSpot; prompt: string; pdf?: string; answer: string }> = {
  1: {
    title: 'Day 1: First Light',
    clue: 'Before you go anywhere, check in at town hall. Someone left a letter on the doorstep.',
    hide: { poi: 'spawn', x: 16.6, y: 0, z: 25.5 }, // on the town hall's doorstep, 2 m out from the doors
    prompt: 'Every Codebuster starts somewhere. Decode this Caesar shift to begin:\n\nPHUUB FRGHPDV',
    answer: 'MERRY CODEMAS',
  },
  2: {
    title: 'Day 2: Carved in Stone',
    clue: 'Four faces keep watch at twelve o\'clock. Look around their feet.',
    hide: { poi: 'rushmore', spot: 'plaque' },
    prompt: 'Atbash, like the faces looking back at you:\n\nHMLDUOZPV',
    answer: 'SNOWFLAKE',
  },
  3: {
    title: 'Day 3: Bacon for Breakfast',
    clue: 'Not every present is under the tree. Walk around it and look between the boxes.',
    hide: { poi: 'tree', x: -7, y: 0, z: 11.5 },
    prompt: 'Baconian, letters A and B:\n\nAABBB AABAA ABABA ABABA ABBAB',
    answer: 'HELLO',
  },
}

function localBackend(): Backend {
  // dev builds: ?asof pins the clock. Dev and demo builds pin Day 3 for the demo; ?demo=0 keeps the real date, as
  // production does
  const asof = import.meta.env.DEV ? query?.get('asof') : null
  if (asof) setNow(new Date(asof))
  // an hour after Day 3 opens, read from the schedule, so a stray VITE_SCHEDULE_SHIFT_DAYS can't move the demo off Day 3
  else if (DEMO && (import.meta.env.DEV || DEMO_BUILD)) setNow(new Date(releaseAt(3).getTime() + 3_600_000))

  const read = <T,>(k: string, d: T): T => kv.read<T>(k, d)
  const write = (k: string, v: unknown) => kv.write(k, v)
  const authListeners = new Set<(u: AuthUser | null) => void>()

  /** A local test account: the same name always maps to the same player (and its saved progress). */
  const localUser = (raw: string): AuthUser => {
    const name = raw.trim().slice(0, 24) || 'tester'
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tester'
    return { id: `local-${slug}`, name, email: `${slug}@localhost.test` }
  }
  /** This tab's player, kept across reloads of this tab only. */
  const TAB_KEY = 'codemas:tab-user'
  const tabRead = (): AuthUser | null => {
    try {
      const s = sessionStorage.getItem(TAB_KEY)
      const u = s ? (JSON.parse(s) as AuthUser | null) : null
      return u && typeof u.id === 'string' ? u : null
    } catch {
      return null
    }
  }
  const tabWrite = (u: AuthUser | null) => {
    try {
      if (u) sessionStorage.setItem(TAB_KEY, JSON.stringify(u))
      else sessionStorage.removeItem(TAB_KEY)
    } catch {
      /* this tab keeps its player in memory only */
    }
  }
  // ?as=name signs this tab straight in as that test player (two players in two tabs); it never changes other tabs
  const as = query?.get('as')
  let me: AuthUser | null = as ? localUser(as) : (tabRead() ?? read<AuthUser | null>('user', null))
  if (as && me) write('lastName', me.name)
  tabWrite(me)
  const user = (): AuthUser | null => me
  const meta = (day: number): QuestionMeta => {
    const q = DEMO_QUESTIONS[day]
    return {
      day,
      title: q?.title ?? `Day ${day}`,
      clue: q?.clue ?? 'This present is still being wrapped. Check back at noon!',
      hide: q?.hide ?? (day === 12 ? { poi: 'tree', x: 0, y: 0, z: 2.6, top: true } : { poi: 'tree', x: 0, y: 0, z: 14 }),
      release_at: releaseAt(day).toISOString(),
    }
  }
  const released = (day: number) => releaseAt(day).getTime() <= now().getTime()

  return {
    mode: 'local',
    async getUser() {
      return user()
    },
    onAuthChange(cb) {
      authListeners.add(cb)
      return () => authListeners.delete(cb)
    },
    async signIn(name?: string) {
      const u = localUser(name ?? read<string>('lastName', 'tester'))
      me = u
      tabWrite(u)
      write('lastName', u.name)
      write('user', u) // new tabs open as this player
      authListeners.forEach((cb) => cb(u))
    },
    async signOut() {
      await prepareSignOut()
      me = null
      tabWrite(null)
      write('user', null)
      authListeners.forEach((cb) => cb(null))
    },
    async getProfile() {
      const u = user()
      if (!u) return null
      return read<Profile | null>('profile:' + u.id, null)
    },
    async saveProfile(p) {
      const u = user()
      if (!u) throw new Error('NOT_SIGNED_IN')
      if (p.username.toLowerCase() === 'taken') throw new Error('USERNAME_TAKEN')
      const prof: Profile = { id: u.id, ...p, full_name: p.full_name.trim() }
      write('profile:' + u.id, prof)
      return prof
    },
    async listQuestions() {
      return DAYS.filter(released).map(meta)
    },
    async getQuestion(day) {
      if (!released(day)) throw new Error('NOT_RELEASED')
      if (!read<number[]>('finds:' + user()?.id, []).includes(day)) throw new Error('NOT_FOUND')
      const q = DEMO_QUESTIONS[day]
      return { day, title: meta(day).title, prompt: q?.prompt ?? 'This puzzle hasn’t been written yet.', pdf: q?.pdf ?? null }
    },
    async findQuestion(day) {
      if (!released(day)) throw new Error('NOT_RELEASED')
      const k = 'finds:' + user()?.id
      const f = read<number[]>(k, [])
      if (!f.includes(day)) write(k, [...f, day])
    },
    async myFinds() {
      return read<number[]>('finds:' + user()?.id, [])
    },
    async submitAnswer(day, guess) {
      const u = user()
      if (!u) throw new Error('NOT_SIGNED_IN')
      if (!released(day)) throw new Error('NOT_RELEASED')
      if (!read<number[]>('finds:' + u.id, []).includes(day)) throw new Error('NOT_FOUND')
      const solves = read<Solve[]>('solves:' + u.id, [])
      const prior = solves.find((s) => s.day === day)
      if (prior) return { correct: true, already: true, score: prior.score }
      // as the server does it: accents dropped (NFKD, then no combining marks), then letters and digits only
      const norm = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '')
      // days without a written answer: the demo takes PLACEHOLDER<day>; elsewhere they aren't ready, as on the server
      const answer = DEMO_QUESTIONS[day]?.answer ?? (DEMO ? `PLACEHOLDER${day}` : null)
      if (answer === null) throw new Error('NO_ANSWER_SET')
      await new Promise((r) => setTimeout(r, 350))
      if (norm(guess) !== norm(answer)) return { correct: false }
      const at = now()
      const solve = { day, solved_at: at.toISOString(), score: scoreFor(releaseAt(day), at) }
      write('solves:' + u.id, [...solves, solve])
      return { correct: true, score: solve.score }
    },
    async mySolves() {
      return read<Solve[]>('solves:' + user()?.id, [])
    },
    async myVisits() {
      return read<string[]>('visits:' + user()?.id, [])
    },
    async markVisited(poi) {
      const k = 'visits:' + user()?.id
      const v = read<string[]>(k, [])
      if (!v.includes(poi)) write(k, [...v, poi])
    },
    async leaderboard() {
      const u = user()
      const prof = u ? read<Profile | null>('profile:' + u.id, null) : null
      const solves = u ? read<Solve[]>('solves:' + u.id, []) : []
      // invented players exist only in the demo (dev builds or ?demo=1); like the server's rows, theirs carry no id
      const fake = (username: string, coat: string, scores: number[], early: number, first: number[]): LeaderRow => ({
        user_id: null,
        username,
        avatar: { ...DEFAULT_AVATAR, coat },
        scores: Object.fromEntries(scores.map((s, i) => [String(i + 1), s]).filter(([, s]) => (s as number) > 0)),
        total: scores.reduce((a, b) => a + b, 0),
        solved: scores.filter((s) => s > 0).length,
        visits: 3,
        first_solves: first,
        early,
      })
      const rows: LeaderRow[] = DEMO
        ? [
            // solved 13, 38 and 55 minutes after release; 29 and 21; 80, a day late and 149; 194
            fake('frostbyte', '#3b6fb6', [2487, 2462, 2445], 3, [1, 3]),
            fake('vigenere_vibes', '#7a4fb0', [2471, 2479], 2, [2]),
            fake('patristocrat', '#2f8f6f', [2420, 1000, 2351], 0, []),
            fake('mistletoe_hill', '#d0743c', [2306], 0, []),
          ]
        : []
      // like the server: your own row always, solves or not
      if (prof) {
        rows.push({
          user_id: prof.id,
          username: prof.username,
          avatar: prof.avatar,
          scores: Object.fromEntries(solves.map((s) => [String(s.day), s.score])),
          total: solves.reduce((a, s) => a + s.score, 0),
          solved: solves.length,
          visits: read<string[]>('visits:' + prof.id, []).length,
          first_solves: [],
          early: solves.filter((s) => new Date(s.solved_at).getTime() - releaseAt(s.day).getTime() < 3600_000).length,
        })
      }
      return rows.sort((a, b) => b.total - a.total)
    },
    async globalProgress() {
      const u = user()
      const mine = u ? read<Solve[]>('solves:' + u.id, []).length : 0
      if (DEMO) return { solves: 140 + mine, solvers: 61, players: 88 }
      // outside the demo nobody is invented: this device's player is everyone there is
      return { solves: mine, solvers: mine ? 1 : 0, players: u && read<Profile | null>('profile:' + u.id, null) ? 1 : 0 }
    },
    async serverTime() {
      return Date.now() // every tab is on this machine
    },
    joinWorld(me, onState, onLeave) {
      // Every tab shares one demo account, so each tab gets its own id to appear as a separate player.
      const tabId = `${me.id}:${crypto.randomUUID().slice(0, 8)}`
      const bc = new BroadcastChannel('codemas-world')
      const gate = rateGate()
      const hub = eventHub()
      /** Names and avatars from hellos: each tab says who it is on join and every 10 s. */
      const roster = new Map<string, RosterEntry>()
      let lastHello = 0
      let meta = { username: me.username, avatar: me.avatar }
      const hello = () => {
        lastHello = performance.now()
        bc.postMessage({ type: 'hello', i: tabId, u: meta.username, a: meta.avatar })
      }
      bc.onmessage = (e) => {
        const m = e.data as unknown
        if (!isObj(m)) return
        if (m.type === 'leave') {
          if (!okId(m.id)) return
          roster.delete(m.id)
          gate.forget(m.id)
          onLeave(m.id)
          return
        }
        if (m.type === 'hello') {
          if (!okId(m.i) || m.i === tabId) return
          const known = roster.has(m.i)
          roster.set(m.i, { username: cleanName(m.u), avatar: cleanAvatar(m.a) })
          // a newcomer hears back at once instead of waiting up to 10 s for the names
          if (!known && performance.now() - lastHello > 2000) hello()
          return
        }
        if (m.type === 'pos') {
          const id = isObj(m.s) ? m.s.i : null
          if (!okId(id) || id === tabId || !gate(id, performance.now())) return
          const st = decodeState(m.s, (k) => roster.get(k))
          if (st) onState(st)
          return
        }
        if (m.type === 'act') {
          const ev = readEvent(m)
          if (!ev || ev.f === tabId || !gate(ev.f, performance.now())) return
          hub.fire(ev.n, ev.p, ev.f)
        }
      }
      hello()
      const helloTimer = setInterval(hello, 10_000)
      const bye = () => bc.postMessage({ type: 'leave', id: tabId })
      window.addEventListener('beforeunload', bye)
      return {
        send: (state) => bc.postMessage({ type: 'pos', s: encodeState({ ...state, id: tabId }) }),
        emit(name, payload) {
          if (!okKey(name) || !eventFits(payload)) return
          bc.postMessage({ type: 'act', n: name, p: payload ?? null, f: tabId })
        },
        onEvent: (cb) => hub.on(cb),
        setMe(m) {
          if (m.username === meta.username && sameAvatar(m.avatar, meta.avatar)) return
          meta = { username: m.username, avatar: m.avatar }
          hello()
        },
        leave() {
          clearInterval(helloTimer)
          bye()
          window.removeEventListener('beforeunload', bye)
          bc.close()
        },
      } satisfies WorldLink
    },
  }
}

/**
 * Localhost always gets its own login (the local backend: no Google, progress in localStorage), even when
 * Supabase keys are present, unless VITE_LOCAL_SUPABASE=1 opts back in to the real backend.
 */
export const IS_LOCALHOST =
  typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/.test(location.hostname)
const useSupabase = !!(SUPABASE_URL && SUPABASE_ANON_KEY) && (!IS_LOCALHOST || import.meta.env.VITE_LOCAL_SUPABASE === '1')
// PKCE: Google sends back a one-time ?code= that only this browser can exchange (it holds the verifier), so tokens
// never sit in the address bar or the history, and a crafted link can't sign someone into another account.
const client: SupabaseClient | null = useSupabase
  ? createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, { auth: { flowType: 'pkce' } })
  : null

export const backend: Backend = client ? supabaseBackend(client) : localBackend()

// the pre-launch spawn lock goes by the server's clock: start measuring it now, before the world loads (spawnLock.ts)
if (client) startSpawnLockClock(() => backend.serverTime())

// ---------------------------------------------------------------------------------------------------------
// The kernel (FEATURES.md §2.12): what feature api.ts files build on, choosing their half by `kernel.mode`.
// ---------------------------------------------------------------------------------------------------------
export interface Kernel {
  mode: 'supabase' | 'local'
  /** Dev and demo builds, or `?demo=1`: fake players, names, seeds and board rows. Production's local mode invents nobody. */
  demo: boolean
  /**
   * The Supabase client (null in local mode), for channels and storage. Its tables are `public`'s, the beta's: read a
   * feature's own tables with `db` and call its functions with `rpc`, which both follow the edition.
   */
  sb: SupabaseClient | null
  /** This build's edition's schema (EDITION_DB): `'live'` for the real event, `'public'` for the beta. */
  schema: 'public' | 'live'
  /** The edition's tables for direct reads, `db.from('lake_gifts').select()` (null in local mode). Write through `rpc`. */
  db: ReturnType<SupabaseClient['schema']> | null
  /**
   * A Realtime topic in this edition: `name` for the beta, `live:name` for the real event. A channel on it is private
   * and needs a policy per edition on `realtime.messages`; for `postgres_changes`, filter on `schema` too.
   */
  topic(name: string): string
  /**
   * Calls a Postgres function: the edition's own (`live.` for the real event, `public.` for the beta: EDITION_DB, so a
   * migration gives a feature's RPCs to both schemas), or one of the SHARED_RPCS, which only `public` has. Rejects with
   * friendlyError codes (`Error('NOT_SIGNED_IN')`, registered codes; any other error, a unique violation included,
   * keeps its message); in local mode with `Error('LOCAL_MODE')`.
   */
  rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T>
  /**
   * The signed-in player's id (a uuid, or `local-<name>` in local mode), or null. Null too until the first sign-in check
   * finishes, a moment after load: `onUser` hears when it changes.
   */
  userId(): string | null
  /** Their username once they have a profile, else null. */
  username(): string | null
  /**
   * Calls `cb(id)` whenever `userId()` changes: the first sign-in check finishing, signing in or out, another account.
   * Per-player state you hold (loaded progress, kv values keyed by the id) is the old player's then: load it again.
   * Returns the unsubscribe.
   */
  onUser(cb: (id: string | null) => void): () => void
  /** Device storage under `codemas:` (src/lib/kv.ts). Put the player's id in per-player keys. */
  kv: LocalKV
  /** Server time in epoch ms (local mode: this machine's clock). Most code wants `worldNow()` instead. */
  serverTime(): Promise<number>
}

type Identity = { id: string | null; username: string | null }
let identity: () => Identity = () => ({ id: null, username: null })
/** @internal store.ts binds the signed-in player here (this file can't import the store, which imports it). */
export function bindIdentity(get: () => Identity): void {
  identity = get
}
/** The first sign-in check has finished (store.ts says so): until then `userId()` is null whoever is signed in. */
let known = false
let knownWaiters: (() => void)[] = []
let lastId: string | null = null
const userSubs = new Set<(id: string | null) => void>()
/**
 * @internal store.ts, whenever the player or the phase changes: `isKnown` once the first sign-in check has finished.
 * Tells `kernel.onUser` listeners when the id changed.
 */
export function identityChanged(isKnown: boolean): void {
  if (isKnown && !known) {
    known = true
    const w = knownWaiters
    knownWaiters = []
    w.forEach((f) => f())
  }
  const id = identity().id
  if (id === lastId) return
  lastId = id
  userSubs.forEach((cb) => {
    try {
      cb(id)
    } catch (e) {
      console.error('[codemas] a kernel.onUser listener threw', e)
    }
  })
}
/** @internal progress.ts: whether the first sign-in check has finished. */
export function identityKnown(): boolean {
  return known
}
/** @internal progress.ts: resolves once the first sign-in check has finished. */
export function identityReady(): Promise<void> {
  return known ? Promise.resolve() : new Promise((resolve) => knownWaiters.push(resolve))
}

export const kernel: Kernel = {
  mode: backend.mode,
  demo: DEMO,
  sb: client,
  schema: EDITION_DB.schema,
  db: client ? client.schema(EDITION_DB.schema) : null,
  topic: (name) => (EDITION === 'live' ? `live:${name}` : name),
  async rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    if (!client) throw new Error('LOCAL_MODE')
    const { data, error } = SHARED_RPCS.has(fn)
      ? await client.rpc(fn, args)
      : await client.schema(EDITION_DB.schema).rpc(fn, args)
    if (error) throw friendlyError(error)
    return data as T
  },
  userId: () => identity().id,
  username: () => identity().username,
  onUser(cb) {
    userSubs.add(cb)
    return () => {
      userSubs.delete(cb)
    }
  },
  kv,
  serverTime: () => backend.serverTime(),
}
