import { create } from 'zustand'
import { backend } from './backend'
import { poiById } from './config'
import { chime } from './audio'
import { poiActivityLine } from '../features/flags'
import type { AuthUser, Profile, Progress, QuestionMeta, Solve } from './types'

export type Mode = 'play' | 'map' | 'cinematic'
export type Modal =
  | null
  | { kind: 'present'; day: number }
  | { kind: 'question'; day: number }
  | { kind: 'leaderboard' }
  | { kind: 'board' }
  | { kind: 'profile' }

/** The "press E" prompt on screen: its text, its key (E unless said), a ring, and a disabled or pending look. */
export type Prompt = { id: string; label: string; key?: string; ring?: boolean; disabled?: boolean; pending?: boolean } | null
export type Toast = { id: number; title: string; body?: string; tone?: 'gold' | 'green' | 'plain' }

type State = {
  phase: 'loading' | 'signed-out' | 'onboarding' | 'ready'
  user: AuthUser | null
  profile: Profile | null
  questions: QuestionMeta[]
  solves: Record<number, Solve>
  visited: string[]
  /** Days whose hidden envelope this player has picked up. */
  finds: number[]
  progress: Progress
  mode: Mode
  modal: Modal
  prompt: Prompt
  locked: boolean
  muted: boolean
  toasts: Toast[]
  /** Branch segment currently growing in the cinematic, with its start time (performance.now()). */
  growing: { segment: number; start: number } | null
  /** A just-solved day's gift flying home to the tree, with its start time (performance.now()). */
  recovering: { day: number; start: number } | null
  /** Branch to grow once the gift has landed. */
  pendingSegment: number | null
  remoteCount: number
  worldReady: boolean
  /** The loader has finished fading out: until then the HUD stays inert and hidden underneath it. */
  loaderGone: boolean

  boot(): Promise<void>
  setUser(u: AuthUser | null): Promise<void>
  setProfile(p: Profile): void
  refresh(): Promise<void>
  setMode(m: Mode): void
  openModal(m: Modal): void
  closeModal(): void
  setPrompt(p: Prompt): void
  setLocked(l: boolean): void
  toggleMute(): void
  toast(t: Omit<Toast, 'id'>): void
  visit(poi: string): void
  find(day: number): Promise<void>
  recordSolve(day: number, score: number): void
  finishGrowing(): void
  finishRecovering(): void
}

let toastId = 0

export const useGame = create<State>((set, get) => ({
  phase: 'loading',
  user: null,
  profile: null,
  questions: [],
  solves: {},
  visited: [],
  finds: [],
  progress: { solves: 0, solvers: 0, players: 0 },
  mode: 'play',
  modal: null,
  prompt: null,
  locked: false,
  muted: localStorage.getItem('codemas:muted') === '1',
  toasts: [],
  growing: null,
  recovering: null,
  pendingSegment: null,
  remoteCount: 0,
  worldReady: false,
  loaderGone: false,

  async boot() {
    backend.onAuthChange((u) => void get().setUser(u))
    await get().setUser(await backend.getUser())
  },

  async setUser(user) {
    if (!user) {
      set({ user: null, profile: null, phase: 'signed-out', solves: {}, visited: [], finds: [] })
      void backend.globalProgress().then((progress) => set({ progress })).catch(() => {})
      return
    }
    if (get().user?.id === user.id && get().phase === 'ready') return
    set({ user })
    const profile = await backend.getProfile().catch(() => null)
    set({ profile, phase: profile ? 'ready' : 'onboarding' })
    await get().refresh()
  },

  setProfile(profile) {
    set({ profile, phase: 'ready' })
    void get().refresh()
  },

  async refresh() {
    const [questions, solves, visited, progress, finds] = await Promise.all([
      backend.listQuestions().catch(() => get().questions),
      get().profile ? backend.mySolves().catch(() => []) : Promise.resolve([] as Solve[]),
      get().profile ? backend.myVisits().catch(() => get().visited) : Promise.resolve([] as string[]),
      backend.globalProgress().catch(() => get().progress),
      get().profile ? backend.myFinds().catch(() => get().finds) : Promise.resolve([] as number[]),
    ])
    set({ questions, solves: Object.fromEntries(solves.map((s) => [s.day, s])), visited, progress, finds })
  },

  setMode(mode) {
    set({ mode })
  },
  openModal(modal) {
    if (document.pointerLockElement) document.exitPointerLock()
    set({ modal })
  },
  closeModal() {
    set({ modal: null })
  },
  setPrompt(prompt) {
    const cur = get().prompt
    if (cur === prompt) return
    if (
      cur &&
      prompt &&
      cur.id === prompt.id &&
      cur.label === prompt.label &&
      cur.key === prompt.key &&
      !!cur.ring === !!prompt.ring &&
      !!cur.disabled === !!prompt.disabled &&
      !!cur.pending === !!prompt.pending
    )
      return
    set({ prompt })
  },
  setLocked(locked) {
    set({ locked })
  },
  toggleMute() {
    const muted = !get().muted
    localStorage.setItem('codemas:muted', muted ? '1' : '0')
    set({ muted })
  },
  toast(t) {
    const id = ++toastId
    set({ toasts: [...get().toasts, { ...t, id }] })
    setTimeout(() => set({ toasts: get().toasts.filter((x) => x.id !== id) }), 5200)
  },

  visit(poi) {
    if (get().visited.includes(poi) || !get().profile) return
    set({ visited: [...get().visited, poi] })
    void backend.markVisited(poi)
    const p = poiById(poi)
    chime('discover')
    const line = poiActivityLine(poi)
    if (p) get().toast({ title: `Discovered: ${p.name}`, body: line ? `Added to your map. ${line}.` : 'Added to your map.', tone: 'green' })
  },

  async find(day) {
    if (!get().finds.includes(day)) {
      await backend.findQuestion(day)
      set({ finds: [...get().finds, day] })
      chime('discover')
      get().toast({ title: `Found the Day ${day} question`, body: 'Solve it any time from its present, too.', tone: 'gold' })
    }
    get().openModal({ kind: 'question', day })
  },

  recordSolve(day, score) {
    const solves = { ...get().solves, [day]: { day, score, solved_at: new Date().toISOString() } }
    const grownBefore = Object.keys(get().solves).filter((d) => Number(d) <= 11).length
    // First the gift is carried home to the tree; then (days 1-11) the next branch in this player's order grows.
    const segment = day <= 11 ? growthOrder(get().profile?.id ?? '')[grownBefore] : undefined
    set({
      solves,
      progress: { ...get().progress, solves: get().progress.solves + 1 },
      recovering: { day, start: performance.now() },
      pendingSegment: segment ?? null,
      mode: 'cinematic',
      modal: null,
    })
  },

  finishRecovering() {
    const segment = get().pendingSegment
    if (segment !== null) set({ recovering: null, pendingSegment: null, growing: { segment, start: performance.now() } })
    else set({ recovering: null, mode: 'play' })
  },

  finishGrowing() {
    set({ growing: null, mode: 'play' })
  },
}))

/** A stable shuffle of the 11 branch segments for each player, so branches grow in a different order for everyone. */
export function growthOrder(seed: string): number[] {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
  const order = Array.from({ length: 11 }, (_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

/** Which branch segments this player has grown (one per solved day among days 1-11). */
export function grownSegments(seed: string, solvedCount: number, growing: number | null): Set<number> {
  const order = growthOrder(seed).slice(0, solvedCount)
  const s = new Set(order)
  if (growing !== null) s.add(growing)
  return s
}
