/**
 * The puzzles page's data: each released day's title, prompt and PDF, read straight from the edition's
 * `released_questions()` (0013_puzzles_page.sql), so a day appears here when the database says it is released, the
 * same moment the game unlocks it, without the find the game asks for. Nothing here loads the 3D world.
 * Localhost reads the local demo's made-up puzzles instead, on the game's local clock rules.
 */
import { createClient } from '@supabase/supabase-js'
import { now, setNow } from '../lib/clock'
import { EDITION, releaseAt } from '../lib/config'
import { DEMO_QUESTIONS } from '../lib/demoQuestions'

export type Puzzle = { day: number; title: string; prompt: string; pdf: string | null }

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const EDITION_DB = EDITION === 'live' ? { schema: 'live', bucket: 'live-questions' } : { schema: 'public', bucket: 'questions' }
/** The same rule as backend.ts: localhost plays the local demo unless VITE_LOCAL_SUPABASE=1. */
const IS_LOCALHOST = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/.test(location.hostname)
const REMOTE = !!(SUPABASE_URL && SUPABASE_ANON_KEY) && (!IS_LOCALHOST || import.meta.env.VITE_LOCAL_SUPABASE === '1')

/**
 * The signed-in player's token, read from where the page's backend client keeps it (backend.ts, which also refreshes
 * it): the beta shows its puzzles to its testers only. The real event is open to everyone, signed in or not.
 */
function signedInToken(): string | null {
  try {
    const ref = new URL(SUPABASE_URL!).hostname.split('.')[0]
    const s = JSON.parse(localStorage.getItem(`sb-${ref}-auth-token`) ?? 'null') as { access_token?: string; expires_at?: number } | null
    return s?.access_token && (s.expires_at ?? 0) * 1000 > Date.now() + 30_000 ? s.access_token : null
  } catch {
    return null
  }
}

/** A plain client for one read, as the reader is right now: it keeps no session of its own. */
function db() {
  const token = signedInToken()
  return createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
    db: { schema: EDITION_DB.schema },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
  })
}

/** Sets the page's clock from the server's, so countdowns hold on a device whose clock is off. Best effort. */
export async function syncClock(): Promise<void> {
  if (!REMOTE) {
    // dev: ?asof pins the clock; otherwise an hour after Day 3 opens, as the game's local demo does
    const asof = import.meta.env.DEV ? new URLSearchParams(location.search).get('asof') : null
    if (asof) setNow(new Date(asof))
    else if (import.meta.env.DEV) setNow(new Date(releaseAt(3).getTime() + 3_600_000))
    return
  }
  try {
    const sent = Date.now()
    const { data, error } = await db().schema('public').rpc('server_time')
    const t = Number(data)
    if (!error && Number.isFinite(t)) setNow(new Date(t + (Date.now() - sent) / 2))
  } catch {
    // the device clock stands
  }
}

/** Every day released so far, in day order. */
export async function loadPuzzles(): Promise<Puzzle[]> {
  if (!REMOTE) {
    return Object.entries(DEMO_QUESTIONS)
      .map(([d, q]) => ({ day: Number(d), title: q.title, prompt: q.prompt, pdf: q.pdf ?? null }))
      .filter((q) => releaseAt(q.day) <= now())
      .sort((a, b) => a.day - b.day)
  }
  const sb = db()
  const { data, error } = await sb.rpc('released_questions')
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as { day: number; title: string; prompt: string; pdf_path: string | null }[]
  const paths = rows.flatMap((r) => (r.pdf_path ? [r.pdf_path] : []))
  const signed = new Map<string, string>()
  if (paths.length) {
    // the bucket is private: storage signs a released day's file for anyone the edition lets in (0013)
    const { data: urls } = await sb.storage.from(EDITION_DB.bucket).createSignedUrls(paths, 6 * 3600)
    for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl)
  }
  return rows.map((r) => ({ day: r.day, title: r.title, prompt: r.prompt, pdf: r.pdf_path ? (signed.get(r.pdf_path) ?? null) : null }))
}
