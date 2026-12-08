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

export type SubmitResult = { correct: boolean; score?: number; already?: boolean }

export type LeaderRow = {
  user_id: string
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

/** What other players see of you, sent a few times a second. */
export type PlayerState = {
  id: string
  username: string
  avatar: Avatar
  p: [number, number, number]
  yaw: number
  moving: boolean
  t: number
}

export type WorldLink = {
  send(state: PlayerState): void
  leave(): void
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
  joinWorld(me: { id: string; username: string; avatar: Avatar }, onState: (s: PlayerState) => void, onLeave: (id: string) => void): WorldLink
}

export const DEFAULT_AVATAR: Avatar = {
  coat: '#c8324a',
  hat: '#2f6b4f',
  scarf: '#f4c56a',
  skin: '#e8b48f',
  hatStyle: 'beanie',
}
