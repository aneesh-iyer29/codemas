/**
 * The activity store and lifecycle (FEATURES.md §2.2): start gating, the pending prompt, forced exits and the §2.3
 * interrupt policies. Everything that moves a body (enter, exit, teleports) is queued here and applied by the
 * driver at the top of its next tick (driver.ts).
 */
import { create, type StoreApi, type UseBoundStore } from 'zustand'
import { featureOn } from '../features/flags'
import { bindBeforeSignOut } from '../lib/backend'
import { flushProgress } from '../lib/progress'
import { isChunkError, noteNewVersion, useGame } from '../lib/store'
import { activityDef, loadActivity } from './registry'
import type { ActivityCtx, ActivityDef, ActivityId, ActivityModule, ExitReason, HudPatch, Interrupt } from './types'

export interface ActivityState {
  current: { id: ActivityId; params: unknown; since: number; phase: 'loading' | 'active' | 'exiting'; paused: boolean } | null
  hud: HudPatch
}

export const useActivity: UseBoundStore<StoreApi<ActivityState>> = create<ActivityState>(() => ({ current: null, hud: {} }))

/** The running activity's non-reactive parts. */
export type Running = {
  def: ActivityDef
  mod: ActivityModule
  ctx: ActivityCtx
  params: unknown
  since: number
  token: number
  /** The pointer was locked at some point during this activity ('lock' and 'keep' only lose it if they had it). */
  hadLock: boolean
}
export type QueuedEnter = { def: ActivityDef; mod: ActivityModule; params: unknown; token: number }

let running: Running | null = null
let queuedEnter: QueuedEnter | null = null
let queuedExit: ExitReason | null = null
let pending: { id: ActivityId; promptId: string | null; token: number } | null = null
let seq = 0
let driverBound = false

/** @internal driver */
export const lifecycle = {
  running: () => running,
  setRunning(r: Running | null) {
    running = r
  },
  takeEnter(): QueuedEnter | null {
    const e = queuedEnter
    queuedEnter = null
    return e
  },
  takeExit(): ExitReason | null {
    const e = queuedExit
    queuedExit = null
    return e
  },
  exitQueued: () => queuedExit !== null,
  setBound(b: boolean) {
    driverBound = b
  },
  /** Starts a token for an activity entered now (the driver hands it to the ctx). */
  token: () => ++seq,
}

const safe = <T>(f: () => T, what: string): T | undefined => {
  try {
    return f()
  } catch (e) {
    console.error(`[codemas] activity ${what} threw`, e)
    return undefined
  }
}

/** Whether this def's kill switch is on. */
const switchedOn = (def: ActivityDef) => (def.feature === 'framework' ? import.meta.env.DEV : featureOn(def.feature))

/** The interrupts that are on now (App.tsx and the store subscriptions report them through setInterrupt). */
const interrupts: Record<Interrupt, boolean> = { menu: false, map: false, modal: false, hidden: false, unlock: false }
const INTERRUPTS: Interrupt[] = ['menu', 'map', 'modal', 'hidden', 'unlock']

/**
 * The start gate: phase ready, world ready, playing, no window or menu, no cinematic, the kill switch on, a player to
 * move. (The menu joins the map and the windows: one opened while a module loads abandons the start.)
 */
function canStart(def: ActivityDef | undefined): def is ActivityDef {
  const g = useGame.getState()
  if (!def || !driverBound) return false
  if (g.phase !== 'ready' || !g.worldReady || g.mode !== 'play') return false
  if (g.modal || g.recovering || g.growing || interrupts.menu) return false
  return switchedOn(def)
}

function abandon(token: number, toast: boolean) {
  if (pending?.token !== token) return
  pending = null
  const cur = useActivity.getState().current
  if (cur?.phase === 'loading' && !running) useActivity.setState({ current: null, hud: {} })
  if (toast) useGame.getState().toast({ title: 'That needs a moment', body: 'Try again in a bit.' })
}

/**
 * Starts an activity. Resolves false (and does nothing) unless the world is ready and playing, no window, menu or
 * cinematic is up and the feature is switched on. While the module loads, the prompt that started it shows as pending;
 * after 8 s, or if the load fails, the start is abandoned with a toast (and silently if the gate closed meanwhile, the
 * menu opening say). A running activity ends with 'replaced' once the new one has loaded; both happen at the top of
 * the next frame.
 */
export async function startActivity<P>(id: ActivityId, params: P): Promise<boolean> {
  const def = activityDef(id)
  if (!canStart(def)) return false
  const token = ++seq
  if (pending) abandon(pending.token, false)
  queuedEnter = null
  pending = { id, promptId: useGame.getState().prompt?.id ?? null, token }
  if (!running) useActivity.setState({ current: { id, params, since: performance.now(), phase: 'loading', paused: false }, hud: {} })
  let mod: ActivityModule
  let timer = 0
  try {
    const timeout = new Promise<null>((resolve) => {
      timer = window.setTimeout(() => resolve(null), 8000)
    })
    const m = await Promise.race([loadActivity(id), timeout])
    if (!m) throw new Error('timed out')
    mod = m
  } catch (e) {
    console.warn(`[codemas] activity ${id} did not load`, e)
    // a chunk a deploy replaced: "A new version is ready" rather than "try again" (trying again can't help)
    const chunk = isChunkError(e)
    const current = pending?.token === token
    abandon(token, !chunk)
    if (chunk && current) noteNewVersion()
    return false
  } finally {
    clearTimeout(timer)
  }
  if (pending?.token !== token) return false // replaced by a newer start, or cancelled
  pending = null
  if (!canStart(activityDef(id))) {
    abandon(token, false)
    const cur = useActivity.getState().current
    if (cur?.phase === 'loading' && !running) useActivity.setState({ current: null, hud: {} })
    return false
  }
  if (running && !queuedExit) queuedExit = 'replaced'
  queuedEnter = { def: def!, mod, params, token }
  return true
}

/** Ends the running activity (default 'done'), or abandons one that is still loading. Applied at the next tick. */
export function endActivity(reason: ExitReason = 'done'): void {
  if (pending) abandon(pending.token, false)
  if (queuedEnter) {
    queuedEnter = null
    const cur = useActivity.getState().current
    if (cur?.phase === 'loading' && !running) useActivity.setState({ current: null, hud: {} })
  }
  if (running && !queuedExit) {
    queuedExit = reason
    const cur = useActivity.getState().current
    if (cur && cur.phase === 'active') useActivity.setState({ current: { ...cur, phase: 'exiting' } })
  }
}

/** The running activity's id (also while its exit is queued), else null. Cheap, for per-frame code. */
export function activeId(): ActivityId | null {
  return running ? running.def.id : null
}

/** The running activity's def, else null. Cheap. */
export function activeDef(): ActivityDef | null {
  return running ? running.def : null
}

/** The prompt id that started a still-loading activity (its prompt shows as pending). */
export function pendingPromptId(): string | null {
  return pending?.promptId ?? null
}

/** Merges a HUD patch for the running activity (token-checked, so a stale ctx can't write). */
export function patchHud(token: number, patch: HudPatch) {
  if (!running || running.token !== token) return
  useActivity.setState((s) => ({ hud: { ...s.hud, ...patch } }))
}

// ---- interrupts and pausing ------------------------------------------------------------------------------------
/** What holds the current pause: interrupts under a 'pause' policy, or 'sheet' (waiting for Resume). */
const pausedBy = new Set<string>()

function setPaused(on: boolean) {
  const cur = useActivity.getState().current
  if (!running || !cur || cur.paused === on) return
  useActivity.setState({ current: { ...cur, paused: on } })
  const r = running
  safe(() => r.mod.pause?.(on), 'pause')
}

/**
 * Resume from the paused sheet (or anywhere): clears every pause and the activity's own paused sheet. The module
 * hears `pause(false)` either way, also when only its own sheet was up (it raised that one itself and kept updating).
 */
export function resumeActivity() {
  pausedBy.clear()
  const a = useActivity.getState()
  const own = !!a.hud.paused
  if (own) useActivity.setState({ hud: { ...a.hud, paused: null } })
  if (a.current?.paused) setPaused(false)
  else if (own && running) {
    const r = running
    safe(() => r.mod.pause?.(false), 'pause')
  }
}

/** Menu, map and window pauses lift on their own when they close (and a lost lock when it comes back); a hidden tab waits for Resume. */
const AUTO_RESUME: Interrupt[] = ['menu', 'map', 'modal', 'unlock']

/** App.tsx and the store subscriptions report interrupts here; the running def's policy decides (default 'exit'). */
export function setInterrupt(kind: Interrupt, on: boolean) {
  if (interrupts[kind] === on) return
  interrupts[kind] = on
  if (!running || queuedExit) return
  const policy = running.def.policy?.[kind] ?? 'exit'
  if (on) {
    if (policy === 'exit') endActivity(kind)
    else if (policy === 'pause') {
      pausedBy.add(kind)
      setPaused(true)
    }
  } else if (policy === 'pause' && pausedBy.delete(kind)) {
    // a hidden tab waits for Resume (the player was away), and so does a sheet the activity raised itself: it stays
    // up, so pause(false) only ever comes once no sheet is left
    if (!AUTO_RESUME.includes(kind) || useActivity.getState().hud.paused) pausedBy.add('sheet')
    if (pausedBy.size === 0) setPaused(false)
  }
}

/** Whether input is withheld from a 'continue' activity: the menu, the map or a window has the keyboard. */
export function inputSilenced(): boolean {
  return interrupts.menu || interrupts.map || interrupts.modal
}

/** App.tsx's pointerlockchange: a 'lock' or 'keep' activity that had the lock and lost it gets the 'unlock' interrupt. */
export function noteLock(locked: boolean) {
  // a 'free' activity frees the pointer itself on entry: that is never an interrupt
  if (!running || (running.def.pointer !== 'lock' && running.def.pointer !== 'keep')) return
  if (locked) running.hadLock = true
  else if (!running.hadLock) return
  setInterrupt('unlock', !locked)
}

/** @internal driver: a fresh activity starts with no pauses and only the interrupts that are still on. */
export function resetPauses() {
  pausedBy.clear()
  interrupts.unlock = false
}

/**
 * @internal driver, right after enter: the new def's policy for every interrupt that is already on (a menu or a
 * hidden tab that came while the module loaded). setInterrupt only reacts to changes, so it would never apply them.
 */
export function applyStandingInterrupts() {
  for (const kind of INTERRUPTS) {
    if (!running || queuedExit) return
    if (!interrupts[kind]) continue
    const policy = running.def.policy?.[kind] ?? 'exit'
    if (policy === 'exit') endActivity(kind)
    else if (policy === 'pause') {
      pausedBy.add(kind)
      setPaused(true)
    }
  }
}

let failedToken = -1
/**
 * @internal driver: a module method (update, pose, motor, camera, late) threw. The first throw of a run is logged,
 * shows the boundary's toast and ends the run with 'error'; later ones in the frame or two before the exit lands are
 * dropped.
 */
export function failActivity(token: number, what: string, e: unknown) {
  if (!running || running.token !== token || failedToken === token) return
  failedToken = token
  console.error(`[codemas] activity ${running.def.id} ${what} threw`, e)
  useGame.getState().toast({ title: `${running.def.title} needs a moment`, body: 'Try again in a bit.' })
  endActivity('error')
}

/**
 * @internal registry.ts: a feature failed. Its running activity ends with 'error', and a start of one of its
 * activities that is still loading is abandoned (silently: the registry shows the feature's one toast).
 */
export function abandonFeature(feature: string) {
  if (running?.def.feature === feature) return endActivity('error')
  if (pending && activityDef(pending.id)?.feature === feature) abandon(pending.token, false)
  if (queuedEnter?.def.feature === feature) {
    queuedEnter = null
    const cur = useActivity.getState().current
    if (cur?.phase === 'loading' && !running) useActivity.setState({ current: null, hud: {} })
  }
}

// ---- forced exits ---------------------------------------------------------------------------------------------
/**
 * Before a sign-out reaches the backend, while the session still holds (backend.ts runs this for at most 3 s): the
 * running activity ends with 'signout' and its exit lands (the next tick), then every unsent progress value goes out,
 * so a feature's exit-time `saveProgress` and its debounced values are stored under the player who made them.
 */
bindBeforeSignOut(async () => {
  if (running || pending || queuedEnter) endActivity('signout')
  if (running) {
    await new Promise<void>((resolve) => {
      let off = () => {}
      const done = () => {
        clearTimeout(timer)
        off()
        resolve()
      }
      // a hidden tab draws no frames, so the exit may not land: go on after a second
      const timer = setTimeout(done, 1000)
      off = useActivity.subscribe((s) => {
        if (!s.current) done()
      })
    })
  }
  await flushProgress()
})

const unsubGame = useGame.subscribe((s, p) => {
  if (s.mode !== p.mode) setInterrupt('map', s.mode === 'map')
  if (!!s.modal !== !!p.modal) setInterrupt('modal', !!s.modal)
  if (!running && !pending && !queuedEnter) return
  if (p.user && (!s.user || s.user.id !== p.user.id)) return endActivity('signout')
  if (p.phase === 'ready' && s.phase !== 'ready') return endActivity('phase')
  if ((s.mode === 'cinematic' && p.mode !== 'cinematic') || (s.recovering && !p.recovering)) return endActivity('cinematic')
})
if (import.meta.hot) import.meta.hot.dispose(() => unsubGame())
