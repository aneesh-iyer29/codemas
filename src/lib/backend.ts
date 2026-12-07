import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { now, setNow } from './clock'
import { releaseAt, DAYS } from './config'
import type {
  AuthUser, Avatar, Backend, LeaderRow, PlayerState, Profile, Progress, Question, QuestionMeta, Solve,
  SubmitResult, WorldLink,
} from './types'
import { DEFAULT_AVATAR } from './types'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Same placeholder formula as codemas_score() in the migration; only used by the local demo. */
export function scoreFor(release: Date, solved: Date): number {
  const ms = solved.getTime() - release.getTime()
  const base = ms > 24 * 3600_000 ? 500 : 1000
  return base + Math.max(0, 1000 - Math.floor(ms / 60_000))
}

function friendlyError(e: { message?: string; code?: string } | null): Error {
  const msg = e?.message ?? 'Something went wrong'
  if (e?.code === '23505' || /duplicate key/.test(msg)) return new Error('USERNAME_TAKEN')
  for (const known of ['USERNAME_NOT_ALLOWED', 'NOT_RELEASED', 'NOT_VISITED', 'RATE_LIMITED', 'NO_PROFILE', 'NOT_SIGNED_IN', 'NO_ANSWER_SET']) {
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
      const { data, error } = await sb.from('questions').select('day, title, present_text, poi, release_at').order('day')
      if (error) throw friendlyError(error)
      return data as QuestionMeta[]
    },
    async getQuestion(day) {
      const { data, error } = await sb.rpc('get_question', { p_day: day })
      if (error) throw friendlyError(error)
      return data as Question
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
const DEMO_QUESTIONS: Record<number, { title: string; present: string; poi: string | null; prompt?: string; answer: string }> = {
  1: {
    title: 'Day 1: First Light',
    present:
      'Every Codebuster starts somewhere. Decode this Caesar shift to begin:\n\nPHUUB FRGHPDV',
    poi: null,
    answer: 'MERRY CODEMAS',
  },
  2: {
    title: 'Day 2: Carved in Stone',
    present:
      'This present only holds a note: "Four faces keep watch at twelve o\'clock. Look at their feet."',
    poi: 'rushmore',
    prompt: 'Atbash, like the faces looking back at you:\n\nHMLDUOZPV',
    answer: 'SNOWFLAKE',
  },
  3: {
    title: 'Day 3: Bacon for Breakfast',
    present: 'Baconian, letters A and B:\n\nAABBB AABAA ABABA ABABA ABBBA',
    poi: null,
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
  const meta = (day: number): QuestionMeta => {
    const q = DEMO_QUESTIONS[day]
    return {
      day,
      title: q?.title ?? `Day ${day}`,
      present_text: q?.present ?? 'This present is still being wrapped. Check back at noon!',
      poi: q?.poi ?? null,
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
    async signIn() {
      const id = read<string | null>('uid', null) ?? crypto.randomUUID()
      write('uid', id)
      const u = { id, name: 'Demo Player', email: 'demo@example.com' }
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
      const q = DEMO_QUESTIONS[day]
      const m = meta(day)
      if (m.poi) {
        const visits = read<string[]>('visits:' + user()?.id, [])
        if (!visits.includes(m.poi)) throw new Error('NOT_VISITED')
        return { day, title: m.title, prompt: q?.prompt ?? m.present_text }
      }
      return { day, title: m.title, prompt: m.present_text }
    },
    async submitAnswer(day, guess) {
      const u = user()
      if (!u) throw new Error('NOT_SIGNED_IN')
      if (!released(day)) throw new Error('NOT_RELEASED')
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
        fake('frostbyte', '#3b6fb6', [1958, 1871, 1702], 3, [1, 2]),
        fake('vigenere_vibes', '#7a4fb0', [1903, 1612], 1, [3]),
        fake('patristocrat', '#2f8f6f', [1720, 0, 1544], 0, []),
        fake('mistletoe_hill', '#d0743c', [1490], 0, []),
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

export const backend: Backend =
  SUPABASE_URL && SUPABASE_ANON_KEY ? supabaseBackend(createClient(SUPABASE_URL, SUPABASE_ANON_KEY)) : localBackend()
