import type { ActPresence } from '../activity/types'

export type HatStyle = 'beanie' | 'santa' | 'earmuffs'

export type Avatar = {
  coat: string
  hat: string
  scarf: string
  skin: string
  hatStyle: HatStyle
}

export type Profile = {
  id: string
  full_name: string
  username: string
  avatar: Avatar
}

export type AuthUser = { id: string; email?: string; name?: string }

/** Where a day's envelope lies, in metres in the frame of a POI ("spawn", "tree", or an id from config). */
/**
 * Where a day's locked gift is hidden. `poi` is a POI id, 'spawn' or 'tree'. Prefer a named `spot` from
 * that POI's list (see README); x/y/z then nudge it. Without `spot`, x/y/z are POI-local coordinates.
 */
export type HideSpot = { poi: string; spot?: string; x?: number; y?: number; z?: number; top?: boolean }

export type QuestionMeta = {
  day: number
  title: string
  clue: string
  hide: HideSpot
  release_at: string
}

/** Handed out once the envelope is found. `pdf` is a ready-to-open link to the printable version, if any. */
export type Question = { day: number; title: string; prompt: string; pdf: string | null }

export type Solve = { day: number; solved_at: string; score: number }

/** first: no one solved the day before this player, so score includes FIRST_SOLVE_POINTS. */
export type SubmitResult = { correct: boolean; score?: number; already?: boolean; first?: boolean }

export type LeaderRow = {
  /** Only on the caller's own row (the server fills no one else's); key rows by `user_id ?? username`. */
  user_id: string | null
  username: string
  avatar: Avatar
  scores: Record<string, number>
  total: number
  solved: number
  visits: number
  first_solves: number[]
  early: number
}

export type Progress = { solves: number; solvers: number; players: number }

/**
 * What other players see of you (FEATURES.md §2.9). The backend encodes it for the wire (centimetres, 0.01 rad, absent
 * fields omitted) and decodes, clamps and validates what arrives. `username` and `avatar` never travel in packets:
 * the receiving backend fills them from its roster (Supabase: presence metadata and `profile_names`; local: hellos).
 */
export type PlayerState = {
  id: string
  username: string
  avatar: Avatar
  /** The avatar root + 1.6 m (the `player.pos` convention). */
  p: [number, number, number]
  yaw: number
  /** Derived from `vel` on receive. */
  moving: boolean
  /** Sender's clock, ms: `worldNow()`, the shared world clock (never ?asof). */
  t: number
  pitch?: number
  act?: ActPresence | null
  /** m/s, for dead reckoning. */
  vel?: [number, number, number]
  /** Increments on teleports: remotes snap instead of lerping. */
  tp?: number
  /** Springs "toasty": whole seconds left (0–255), never a timestamp. */
  warm?: number
  /** One-shot effects (the castle peak); t0 is `worldNow()` ms when it fired. */
  fx?: { k: string; t0: number } | null
}

export type WorldLink = {
  /** Dropped until the link is joined (Supabase: the channel is subscribed), so nothing falls back to REST. */
  send(state: PlayerState): void
  leave(): void
  /**
   * A new username or avatar, said once: Supabase re-tracks the channel's presence metadata, local mode sends a hello.
   * The link stays joined (the user id never changes on a link).
   */
  setMe(me: { username: string; avatar: Avatar }): void
  /** An activity event (≤ 1 KB JSON) to everyone else: Supabase broadcast `'act'`, local `{type: 'act', n, p, f}`. */
  emit(name: string, payload: unknown): void
  /** Validated activity events from others. Returns the unsubscribe. */
  onEvent(cb: (name: string, payload: unknown, from: string) => void): () => void
}

export interface Backend {
  mode: 'supabase' | 'local'
  getUser(): Promise<AuthUser | null>
  onAuthChange(cb: (user: AuthUser | null) => void): () => void
  /** Supabase: Google OAuth. Local: signs in as the named test player (each name is its own account). */
  signIn(name?: string): Promise<void>
  signOut(): Promise<void>
  getProfile(): Promise<Profile | null>
  saveProfile(p: Omit<Profile, 'id'>): Promise<Profile>
  listQuestions(): Promise<QuestionMeta[]>
  getQuestion(day: number): Promise<Question>
  findQuestion(day: number): Promise<void>
  myFinds(): Promise<number[]>
  submitAnswer(day: number, guess: string): Promise<SubmitResult>
  mySolves(): Promise<Solve[]>
  myVisits(): Promise<string[]>
  markVisited(poi: string): Promise<void>
  leaderboard(): Promise<LeaderRow[]>
  globalProgress(): Promise<Progress>
  /** The server clock in epoch ms, for the world clock's skew (worldTime.ts). Local: this machine's clock. */
  serverTime(): Promise<number>
  joinWorld(me: { id: string; username: string; avatar: Avatar }, onState: (s: PlayerState) => void, onLeave: (id: string) => void): WorldLink
}

export const DEFAULT_AVATAR: Avatar = {
  coat: '#c8324a',
  hat: '#2f6b4f',
  scarf: '#f4c56a',
  skin: '#e8b48f',
  hatStyle: 'beanie',
}
