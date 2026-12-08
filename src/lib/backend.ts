import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { now, setNow } from './clock'
import { releaseAt, DAYS } from './config'
import type {
  AuthUser, Avatar, Backend, HideSpot, LeaderRow, PlayerState, Profile, Progress, QuestionMeta, Solve,
  SubmitResult, WorldLink,
} from './types'
import { DEFAULT_AVATAR } from './types'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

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

function friendlyError(e: { message?: string; code?: string } | null): Error {
  const msg = e?.message ?? 'Something went wrong'
  if (e?.code === '23505' || /duplicate key/.test(msg)) return new Error('USERNAME_TAKEN')
  for (const known of ['USERNAME_NOT_ALLOWED', 'NOT_RELEASED', 'NOT_FOUND', 'RATE_LIMITED', 'NO_PROFILE', 'NOT_SIGNED_IN', 'NO_ANSWER_SET']) {
    if (msg.includes(known)) return new Error(known)
  }
  return new Error(msg)
}

// ---------------------------------------------------------------------------------------------------------
// Supabase (production)
// ---------------------------------------------------------------------------------------------------------
function supabaseBackend(sb: SupabaseClient): Backend {
  const toUser = (u: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null | undefined): AuthUser | null =>
    u ? { id: u.id, email: u.email, name: (u.user_metadata?.full_name as string) ?? (u.user_metadata?.name as string) } : null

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
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
      if (error) throw friendlyError(error)
    },
    async signOut() {
      await sb.auth.signOut()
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
      if (error) throw friendlyError(error)
      return data as Profile
    },
    async listQuestions() {
      const { data, error } = await sb.from('questions').select('day, title, clue, hide, release_at').order('day')
      if (error) throw friendlyError(error)
      return data as QuestionMeta[]
    },
    async getQuestion(day) {
      const { data, error } = await sb.rpc('get_question', { p_day: day })
      if (error) throw friendlyError(error)
      const q = data as { day: number; title: string; prompt: string; pdf_path: string | null }
      let pdf: string | null = null
      if (q.pdf_path) {
        // the bucket is private: storage only signs this after a find (see can_read_question_file)
        const { data: signed } = await sb.storage.from('questions').createSignedUrl(q.pdf_path, 3600, { download: `codemas-day-${day}.pdf` })
        pdf = signed?.signedUrl ?? null
      }
      return { day: q.day, title: q.title, prompt: q.prompt, pdf }
    },
    async findQuestion(day) {
      const { error } = await sb.rpc('find_question', { p_day: day })
      if (error) throw friendlyError(error)
    },
    async myFinds() {
      const { data, error } = await sb.rpc('my_finds')
      if (error) throw friendlyError(error)
      return ((data ?? []) as number[]).map(Number)
    },
    async submitAnswer(day, guess) {
      const { data, error } = await sb.rpc('submit_answer', { p_day: day, p_guess: guess })
      if (error) throw friendlyError(error)
      return data as SubmitResult
    },
    async mySolves() {
      const { data, error } = await sb.rpc('my_solves')
      if (error) throw friendlyError(error)
      return (data ?? []) as Solve[]
    },
    async myVisits() {
      const { data, error } = await sb.from('visits').select('poi')
      if (error) throw friendlyError(error)
      return (data ?? []).map((r) => r.poi as string)
    },
    async markVisited(poi) {
      const { data: s } = await sb.auth.getSession()
      if (!s.session) return
      await sb.from('visits').upsert({ user_id: s.session.user.id, poi }, { onConflict: 'user_id,poi', ignoreDuplicates: true })
    },
    async leaderboard() {
      const { data, error } = await sb.rpc('leaderboard')
      if (error) throw friendlyError(error)
      return ((data ?? []) as LeaderRow[]).map((r) => ({ ...r, avatar: { ...DEFAULT_AVATAR, ...r.avatar } }))
    },
    async globalProgress() {
      const { data, error } = await sb.rpc('global_progress')
      if (error) throw friendlyError(error)
      return data as Progress
    },
    joinWorld(me, onState, onLeave) {
      const ch = sb.channel('world', { config: { broadcast: { self: false }, presence: { key: me.id } } })
      ch.on('broadcast', { event: 'pos' }, ({ payload }) => onState(payload as PlayerState))
      ch.on('presence', { event: 'leave' }, ({ key }) => onLeave(key))
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') void ch.track({ username: me.username })
      })
      return {
        send(state) {
          void ch.send({ type: 'broadcast', event: 'pos', payload: state })
        },
        leave() {
          void sb.removeChannel(ch)
        },
      }
    },
  }
}

// ---------------------------------------------------------------------------------------------------------
// Local demo: no server needed. Progress lives in localStorage, and other browser tabs show up as other
// players (BroadcastChannel), so the whole world can be tried before Supabase is set up.
// Pretend it's another day with ?asof=2026-12-18T18:00:00Z (defaults to Day 3, Dec 16 1pm ET).
// ---------------------------------------------------------------------------------------------------------
const DEMO_QUESTIONS: Record<number, { title: string; clue: string; hide: HideSpot; prompt: string; pdf?: string; answer: string }> = {
  1: {
    title: 'Day 1: First Light',
    clue: 'Before you go anywhere, check in at town hall. Someone left a letter on the doorstep.',
    hide: { poi: 'spawn', x: -12.6, y: 0, z: -24.4 },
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
    prompt: 'Baconian, letters A and B:\n\nAABBB AABAA ABABA ABABA ABBBA',
    answer: 'HELLO',
  },
}

function localBackend(): Backend {
  const asof = new URLSearchParams(location.search).get('asof')
  setNow(asof ? new Date(asof) : new Date('2026-12-16T18:00:00Z'))

  const read = <T,>(k: string, d: T): T => {
    try {
      const v = localStorage.getItem('codemas:' + k)
      return v ? (JSON.parse(v) as T) : d
    } catch {
      return d
    }
  }
  const write = (k: string, v: unknown) => localStorage.setItem('codemas:' + k, JSON.stringify(v))
  const authListeners = new Set<(u: AuthUser | null) => void>()

  const user = (): AuthUser | null => read<AuthUser | null>('user', null)
  /** A local test account: the same name always maps to the same player (and its saved progress). */
  const localUser = (raw: string): AuthUser => {
    const name = raw.trim().slice(0, 24) || 'tester'
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tester'
    return { id: `local-${slug}`, name, email: `${slug}@localhost.test` }
  }
  // ?as=name signs straight in as that test player (handy for testing two players in two tabs)
  const as = new URLSearchParams(location.search).get('as')
  if (as) {
    const u = localUser(as)
    write('lastName', u.name)
    write('user', u)
  }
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
      write('lastName', u.name)
      write('user', u)
      authListeners.forEach((cb) => cb(u))
    },
    async signOut() {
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
      const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
      const answer = DEMO_QUESTIONS[day]?.answer ?? `PLACEHOLDER${day}`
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
      const fake = (username: string, coat: string, scores: number[], early: number, first: number[]): LeaderRow => ({
        user_id: username,
        username,
        avatar: { ...DEFAULT_AVATAR, coat },
        scores: Object.fromEntries(scores.map((s, i) => [String(i + 1), s]).filter(([, s]) => (s as number) > 0)),
        total: scores.reduce((a, b) => a + b, 0),
        solved: scores.filter((s) => s > 0).length,
        visits: 3,
        first_solves: first,
        early,
      })
      const rows: LeaderRow[] = [
        // solved 13, 38 and 55 minutes after release; 29 and 21; 80, a day late and 149; 194
        fake('frostbyte', '#3b6fb6', [2487, 2462, 2445], 3, [1, 3]),
        fake('vigenere_vibes', '#7a4fb0', [2471, 2479], 2, [2]),
        fake('patristocrat', '#2f8f6f', [2420, 1000, 2351], 0, []),
        fake('mistletoe_hill', '#d0743c', [2306], 0, []),
      ]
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
      const mine = read<Solve[]>('solves:' + user()?.id, []).length
      return { solves: 140 + mine, solvers: 61, players: 88 }
    },
    joinWorld(me, onState, onLeave) {
      // Every tab shares one demo account, so each tab gets its own id to appear as a separate player.
      const tabId = `${me.id}:${crypto.randomUUID().slice(0, 8)}`
      const bc = new BroadcastChannel('codemas-world')
      bc.onmessage = (e) => {
        const m = e.data as { type: 'pos'; state: PlayerState } | { type: 'leave'; id: string }
        if (m.type === 'pos' && m.state.id !== tabId) onState(m.state)
        if (m.type === 'leave') onLeave(m.id)
      }
      const bye = () => bc.postMessage({ type: 'leave', id: tabId })
      window.addEventListener('beforeunload', bye)
      return {
        send: (state) => bc.postMessage({ type: 'pos', state: { ...state, id: tabId } }),
        leave() {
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

export const backend: Backend = useSupabase ? supabaseBackend(createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!)) : localBackend()
